import type { FastifyInstance } from 'fastify';
import { DateTime } from 'luxon';
import { z } from 'zod';
import {
  AssistantInterpretRequestSchema,
  BudgetBandEnum,
  CampusZoneEnum,
  IsoDateSchema,
} from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { forbiddenError } from '../../errors.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import { getMe } from '../users/service.js';
import { getMealWindows } from '../timetable/service.js';
import { fetchLiveSwiggyMcpForUser } from '../swiggy-mcp/service.js';
import { fetchLiveVendorCandidates } from '../vendor/service.js';
import {
  mergeDiscoveryResults,
  type BoundedDownstreamClient,
} from './client.js';

const DiscoveryQuerySchema = z.object({
  date: IsoDateSchema.optional(),
  window_id: z.string().optional(),
  cuisine: z.string().trim().toLowerCase().optional(),
  budget_band: BudgetBandEnum.optional(),
  area_id: CampusZoneEnum.optional(),
  college_id: z.string().uuid().optional(),
});

export function registerDiscoveryRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    telemetry: TelemetryRegistry;
    downstream: BoundedDownstreamClient;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/discovery/restaurants',
    {
      preHandler: [deps.authenticate],
      schema: {
        tags: ['BELL2BITE Discovery'],
        summary: 'Time-aware food discovery integrating meal window, provider boundary, and bounded ranking',
      },
    },
    async (request) => {
      const query = DiscoveryQuerySchema.parse(request.query);
      const userId = request.authUser!.id;
      const me = await getMe(deps.db, userId);
      const userFlags = await deps.db.query<{ is_demo: boolean; auth_subject: string }>(
        `SELECT is_demo, auth_subject FROM users WHERE id = $1`,
        [userId]
      );
      const isDemoUser =
        Boolean(userFlags.rows[0]?.is_demo) ||
        Boolean(userFlags.rows[0]?.auth_subject?.startsWith('demo:'));
      const liveMcpConfigured = Boolean(deps.config.SWIGGY_MCP_URL.trim());

      const windowsRes = await getMealWindows(
        deps.db,
        deps.cache,
        deps.telemetry,
        deps.config,
        userId,
        {
          date:
            query.date ??
            DateTime.now().setZone(deps.config.DEFAULT_TIMEZONE).toISODate()!,
        }
      );

      const selectedWindow =
        (query.window_id
          ? windowsRes.windows.find((w) => w.id === query.window_id)
          : windowsRes.windows[0]) ?? null;

      const selectedCollegeIds = Array.from(
        new Set(
          [
            query.college_id,
            me.user.primary_college_id,
            ...(me.user.selected_locations ?? []).map((l) => l.college_id),
          ].filter((x): x is string => Boolean(x))
        )
      );

      const [providerRes, swiggyMcpRes, liveVendorCandidates] = await Promise.all([
        isDemoUser || (liveMcpConfigured && !deps.config.SWIGGY_MCP_URL.includes('mcp.swiggy.com'))
          ? deps.downstream.fetchCandidates({
              area_id: query.area_id ?? me.user.campus_zone_id,
              cuisine: query.cuisine ?? null,
              budget_band: query.budget_band ?? me.preferences.budget_band,
            })
          : Promise.resolve({
              candidates: [],
              provider_mode: 'live_mcp' as const,
              freshness: 'provider_live' as const,
            }),
        fetchLiveSwiggyMcpForUser(deps.db, deps.config, deps.telemetry, {
          userId,
          locationLabel: me.user.selected_locations?.[0]?.label ?? me.user.campus_name ?? undefined,
          areaId: query.area_id ?? me.user.campus_zone_id,
          cuisine: query.cuisine ?? null,
          budgetBand: query.budget_band ?? me.preferences.budget_band,
          lat: me.user.selected_locations?.[0]?.lat,
          lng: me.user.selected_locations?.[0]?.lng,
        }),
        fetchLiveVendorCandidates(deps.db, {
          area_id: query.area_id ?? me.user.campus_zone_id,
          cuisine: query.cuisine ?? null,
          budget_band: query.budget_band ?? me.preferences.budget_band,
          college_ids: selectedCollegeIds,
          selected_locations: me.user.selected_locations ?? [],
        }),
      ]);

      const mergedCandidates = [
        ...liveVendorCandidates,
        ...swiggyMcpRes.candidates,
        ...providerRes.candidates,
      ];
      const hasRealSources =
        liveVendorCandidates.length > 0 || swiggyMcpRes.usedLiveMcp || !isDemoUser;
      const effectiveMode = hasRealSources ? 'live_mcp' : providerRes.provider_mode;
      const effectiveFreshness = hasRealSources ? 'provider_live' : providerRes.freshness;

      if (!selectedWindow) {
        return mergeDiscoveryResults({
          date: windowsRes.date,
          mealWindow: null,
          candidates: mergedCandidates,
          ranked: null,
          providerMode: effectiveMode,
          freshness: effectiveFreshness,
        });
      }

      const ranked = await deps.downstream.rankWithIntelligence({
        mealWindow: selectedWindow,
        filters: {
          budget_band: query.budget_band ?? me.preferences.budget_band,
          max_budget_minor: me.preferences.max_budget_minor,
          cuisines: query.cuisine
            ? [query.cuisine]
            : me.preferences.cuisine_preferences,
          dietary_tags: me.preferences.dietary_preferences,
          area_id: query.area_id ?? me.user.campus_zone_id,
        },
        candidates: mergedCandidates,
        providerMode: effectiveMode,
      });

      return mergeDiscoveryResults({
        date: windowsRes.date,
        mealWindow: selectedWindow,
        candidates: mergedCandidates,
        ranked,
        providerMode: effectiveMode,
        freshness: effectiveFreshness,
      });
    }
  );

  app.post(
    '/v1/assistant/interpret',
    {
      preHandler: [deps.authenticate],
      schema: {
        tags: ['BELL2BITE Discovery'],
        summary: 'Consent-gated natural-language discovery filter interpreter (zero transaction mutation)',
      },
    },
    async (request) => {
      const me = await getMe(deps.db, request.authUser!.id);
      if (!me.consent.ai_assist_consent) {
        throw forbiddenError(
          'AI Assist consent is disabled. Enable ai_assist_consent in Preferences to use natural-language search.'
        );
      }
      const parsed = AssistantInterpretRequestSchema.parse(request.body);
      return deps.downstream.interpretWithIntelligence({
        ...parsed,
        allowed_context: {
          available_minutes: parsed.allowed_context.available_minutes,
          campus_zone: parsed.allowed_context.campus_zone ?? me.user.campus_zone_id,
        },
      });
    }
  );
}
