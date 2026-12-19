import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { CacheHandle } from '../../cache.js';
import {
  completeOnboarding,
  forgotPassword,
  loginWithPassword,
  registerAccount,
  resendOtpCode,
  resetPasswordWithOtp,
  verifyEmailOtp,
} from './service.js';

export function registerRealAuthRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    db: DbHandle;
    cache: CacheHandle;
    authenticate: (req: any) => Promise<void>;
  }
) {
  app.post(
    '/v1/auth/register',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Register a new user or partner with Name, Email, Password and send verification OTP',
      },
    },
    async (request, reply) => {
      const res = await registerAccount(deps.db, deps.config, request.body);
      return reply.status(201).send(res);
    }
  );

  app.post(
    '/v1/auth/resend-otp',
    { schema: { tags: ['Auth'], summary: 'Resend 6-digit verification or reset OTP to email' } },
    async (request) => {
      return resendOtpCode(deps.db, deps.config, request.body);
    }
  );

  app.post(
    '/v1/auth/verify-email',
    { schema: { tags: ['Auth'], summary: 'Verify email with 6-digit OTP and establish session' } },
    async (request) => {
      return verifyEmailOtp(deps.db, deps.config, deps.cache, request.body);
    }
  );

  app.post(
    '/v1/auth/login',
    { schema: { tags: ['Auth'], summary: 'Sign in with verified email and password' } },
    async (request) => {
      return loginWithPassword(deps.db, deps.config, request.body);
    }
  );

  app.post(
    '/v1/auth/forgot-password',
    { schema: { tags: ['Auth'], summary: 'Send password reset 6-digit OTP to email' } },
    async (request) => {
      return forgotPassword(deps.db, deps.config, request.body);
    }
  );

  app.post(
    '/v1/auth/reset-password',
    { schema: { tags: ['Auth'], summary: 'Verify reset OTP and set new password' } },
    async (request) => {
      return resetPasswordWithOtp(deps.db, deps.config, deps.cache, request.body);
    }
  );

  app.post(
    '/v1/me/onboarding',
    {
      preHandler: [deps.authenticate],
      schema: {
        tags: ['User & Consent'],
        summary: 'Complete post-verification profile setup for a newly registered user',
      },
    },
    async (request) => {
      return completeOnboarding(deps.db, deps.cache, request.authUser!.id, request.body);
    }
  );
}
