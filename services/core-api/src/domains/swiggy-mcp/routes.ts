import type { FastifyInstance } from 'fastify';
import { StartSwiggyOAuthRequestSchema } from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { TelemetryRegistry } from '../../telemetry.js';
import {
  completeSwiggyOAuthCallback,
  disconnectSwiggyAccount,
  getSwiggyConnectionStatus,
  startSwiggyOAuthFlow,
} from './service.js';

function resolvePublicCallbackUrl(request: any, config: AppConfig): string {
  if (config.SWIGGY_MCP_PUBLIC_BASE_URL.trim()) {
    return `${config.SWIGGY_MCP_PUBLIC_BASE_URL.replace(/\/+$/, '')}/v1/swiggy-mcp/oauth/callback`;
  }
  const protoHeader = request.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.trim()
      ? protoHeader.split(',')[0].trim()
      : 'https';
  const host = request.headers['x-forwarded-host'] || request.headers.host || 'localhost:4000';
  return `${proto}://${host}/v1/swiggy-mcp/oauth/callback`;
}

export function registerSwiggyMcpRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    telemetry: TelemetryRegistry;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/swiggy-mcp/status',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Swiggy MCP'], summary: 'Inspect user Swiggy MCP connection state' },
    },
    async (request) => {
      return getSwiggyConnectionStatus(deps.db, deps.config, request.authUser!.id);
    }
  );

  app.post(
    '/v1/swiggy-mcp/oauth/start',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Swiggy MCP'], summary: 'Initiate OAuth 2.1 PKCE link to Swiggy MCP' },
    },
    async (request) => {
      const input = StartSwiggyOAuthRequestSchema.parse(request.body ?? {});
      const callbackUri = resolvePublicCallbackUrl(request, deps.config);
      return startSwiggyOAuthFlow(deps.db, deps.config, deps.telemetry, {
        userId: request.authUser!.id,
        callbackUri,
        returnTo: input.return_to,
        clientPlatform: input.client_platform,
      });
    }
  );

  app.get(
    '/v1/swiggy-mcp/oauth/callback',
    {
      schema: { tags: ['Swiggy MCP'], summary: 'OAuth 2.1 PKCE callback from Swiggy Auth' },
    },
    async (request, reply) => {
      const query = (request.query ?? {}) as Record<string, string | undefined>;
      if (query.error || !query.code || !query.state) {
        const msg = query.error_description || query.error || 'Swiggy authorization cancelled.';
        return reply
          .type('text/html')
          .status(400)
          .send(
            `<!doctype html><html><body style="font-family:sans-serif;padding:24px;"><h2>Could not connect Swiggy</h2><p>${msg.replace(/</g, '&lt;')}</p><p><a href="/preferences">Return to Bell2Bite</a></p></body></html>`
          );
      }

      try {
        const { returnTo } = await completeSwiggyOAuthCallback(
          deps.db,
          deps.config,
          deps.telemetry,
          { code: query.code, state: query.state }
        );
        return reply.redirect(returnTo);
      } catch (err: any) {
        return reply
          .type('text/html')
          .status(400)
          .send(
            `<!doctype html><html><body style="font-family:sans-serif;padding:24px;"><h2>Swiggy Connection Issue</h2><p>${String(err?.message || 'Retry from Bell2Bite Preferences').replace(/</g, '&lt;')}</p><p><a href="/preferences">Return to Bell2Bite</a></p></body></html>`
          );
      }
    }
  );

  app.delete(
    '/v1/swiggy-mcp/connection',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['Swiggy MCP'], summary: 'Disconnect user Swiggy MCP OAuth session' },
    },
    async (request) => {
      return disconnectSwiggyAccount(deps.db, request.authUser!.id);
    }
  );
}
