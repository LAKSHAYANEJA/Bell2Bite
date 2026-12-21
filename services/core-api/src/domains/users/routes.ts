import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import { deleteUserAccount, getMe, updateConsent, updatePreferences } from './service.js';

export function registerUserRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.get(
    '/v1/me',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['User & Consent'], summary: 'Get current user profile, preferences, and consent flags' },
    },
    async (request) => {
      return getMe(deps.db, request.authUser!.id);
    }
  );

  app.put(
    '/v1/me/preferences',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['User & Consent'], summary: 'Update cuisine, budget, dietary, and buffer preferences' },
    },
    async (request) => {
      return updatePreferences(deps.db, deps.cache, request.authUser!.id, request.body);
    }
  );

  app.patch(
    '/v1/me/consent',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['User & Consent'], summary: 'Grant or revoke purpose-specific consent flags' },
    },
    async (request) => {
      return updateConsent(deps.db, request.authUser!.id, request.body);
    }
  );

  app.delete(
    '/v1/me',
    {
      preHandler: [deps.authenticate],
      schema: { tags: ['User & Consent'], summary: 'Permanently delete user account & PII (Store compliance)' },
    },
    async (request) => {
      return deleteUserAccount(deps.db, deps.cache, request.authUser!.id);
    }
  );
}
