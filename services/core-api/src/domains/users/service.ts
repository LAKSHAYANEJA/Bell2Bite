import {
  UpdateConsentRequestSchema,
  UpdatePreferencesRequestSchema,
  type MeResponse,
  type UpdateConsentRequest,
  type UpdatePreferencesRequest,
} from '@bell2bite/contracts';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { notFoundError } from '../../errors.js';

interface MeRow {
  id: string;
  display_name: string;
  email: string | null;
  email_verified: boolean;
  onboarding_completed: boolean;
  campus_name: string | null;
  department_or_batch: string | null;
  phone: string | null;
  campus_zone_id: string | null;
  role: MeResponse['user']['role'];
  status: MeResponse['user']['status'];
  created_at: Date;
  cuisine_preferences: string[];
  budget_band: MeResponse['preferences']['budget_band'];
  max_budget_minor: number | null;
  currency: 'INR';
  dietary_preferences: string[];
  default_safety_buffer_minutes: number;
  default_min_window_minutes: number;
  analytics_consent: boolean;
  analytics_consent_updated_at: Date | null;
  social_visibility_opt_in: boolean;
  ai_assist_consent: boolean;
  consent_version: string;
}

function mapMeRow(row: MeRow): MeResponse {
  return {
    user: {
      id: row.id,
      display_name: row.display_name,
      email: row.email ?? null,
      email_verified: row.email_verified,
      onboarding_completed: row.onboarding_completed,
      campus_name: row.campus_name ?? null,
      department_or_batch: row.department_or_batch ?? null,
      phone: row.phone ?? null,
      campus_zone_id: row.campus_zone_id as MeResponse['user']['campus_zone_id'],
      role: row.role,
      status: row.status,
      created_at: row.created_at.toISOString(),
    },
    preferences: {
      cuisine_preferences: row.cuisine_preferences ?? [],
      budget_band: row.budget_band,
      max_budget_minor: row.max_budget_minor,
      currency: 'INR',
      dietary_preferences: row.dietary_preferences ?? [],
      default_safety_buffer_minutes: row.default_safety_buffer_minutes,
      default_min_window_minutes: row.default_min_window_minutes,
    },
    consent: {
      analytics_consent: row.analytics_consent,
      analytics_consent_updated_at: row.analytics_consent_updated_at
        ? row.analytics_consent_updated_at.toISOString()
        : null,
      social_visibility_opt_in: row.social_visibility_opt_in,
      ai_assist_consent: row.ai_assist_consent,
      consent_version: row.consent_version,
    },
  };
}

export async function getMe(db: DbHandle, userId: string): Promise<MeResponse> {
  const res = await db.query<MeRow>(
    `
    SELECT
      u.id, u.display_name, u.email, u.email_verified, u.onboarding_completed,
      u.campus_name, u.department_or_batch, u.phone,
      u.campus_zone_id, u.role, u.status, u.created_at,
      p.cuisine_preferences, p.budget_band, p.max_budget_minor, p.currency,
      p.dietary_preferences, p.default_safety_buffer_minutes, p.default_min_window_minutes,
      p.analytics_consent, p.analytics_consent_updated_at,
      p.social_visibility_opt_in, p.ai_assist_consent, p.consent_version
    FROM users u
    JOIN user_preferences p ON p.user_id = u.id
    WHERE u.id = $1
  `,
    [userId]
  );
  if (!res.rows[0]) {
    throw notFoundError('User profile not found.');
  }
  return mapMeRow(res.rows[0]);
}

export async function updatePreferences(
  db: DbHandle,
  cache: CacheHandle,
  userId: string,
  rawInput: unknown
): Promise<MeResponse> {
  const input: UpdatePreferencesRequest = UpdatePreferencesRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    if (input.display_name !== undefined || input.campus_zone_id !== undefined) {
      await client.query(
        `
        UPDATE users
        SET
          display_name = COALESCE($2, display_name),
          campus_zone_id = CASE WHEN $3::boolean THEN $4 ELSE campus_zone_id END,
          updated_at = now()
        WHERE id = $1
      `,
        [
          userId,
          input.display_name ?? null,
          input.campus_zone_id !== undefined,
          input.campus_zone_id ?? null,
        ]
      );
    }

    await client.query(
      `
      UPDATE user_preferences
      SET
        cuisine_preferences = COALESCE($2, cuisine_preferences),
        budget_band = COALESCE($3, budget_band),
        max_budget_minor = CASE WHEN $4::boolean THEN $5 ELSE max_budget_minor END,
        dietary_preferences = COALESCE($6, dietary_preferences),
        default_safety_buffer_minutes = COALESCE($7, default_safety_buffer_minutes),
        default_min_window_minutes = COALESCE($8, default_min_window_minutes),
        updated_at = now()
      WHERE user_id = $1
    `,
      [
        userId,
        input.cuisine_preferences ?? null,
        input.budget_band ?? null,
        input.max_budget_minor !== undefined,
        input.max_budget_minor ?? null,
        input.dietary_preferences ?? null,
        input.default_safety_buffer_minutes ?? null,
        input.default_min_window_minutes ?? null,
      ]
    );
  });

  await cache.del(`auth:user:${userId}`);
  await cache.delPrefix(`meal_windows:${userId}:`);
  return getMe(db, userId);
}

export async function updateConsent(
  db: DbHandle,
  userId: string,
  rawInput: unknown
): Promise<MeResponse> {
  const input: UpdateConsentRequest = UpdateConsentRequestSchema.parse(rawInput);

  await db.withTransaction(async (client) => {
    await client.query(
      `
      UPDATE user_preferences
      SET
        analytics_consent = COALESCE($2, analytics_consent),
        analytics_consent_updated_at = CASE WHEN $2 IS NOT NULL THEN now() ELSE analytics_consent_updated_at END,
        social_visibility_opt_in = COALESCE($3, social_visibility_opt_in),
        ai_assist_consent = COALESCE($4, ai_assist_consent),
        updated_at = now()
      WHERE user_id = $1
    `,
      [
        userId,
        input.analytics_consent ?? null,
        input.social_visibility_opt_in ?? null,
        input.ai_assist_consent ?? null,
      ]
    );

    const consentTypes: Array<['analytics_consent' | 'social_visibility_opt_in' | 'ai_assist_consent', boolean | undefined]> = [
      ['analytics_consent', input.analytics_consent],
      ['social_visibility_opt_in', input.social_visibility_opt_in],
      ['ai_assist_consent', input.ai_assist_consent],
    ];

    for (const [ctype, val] of consentTypes) {
      if (val !== undefined) {
        await client.query(
          `
          INSERT INTO consent_audit_log (user_id, consent_type, granted, consent_version)
          VALUES ($1, $2, $3, 'v1')
        `,
          [userId, ctype, val]
        );
      }
    }
  });

  return getMe(db, userId);
}
