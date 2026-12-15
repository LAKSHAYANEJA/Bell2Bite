import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { UserRole } from '@bell2bite/contracts';
import type { AppConfig } from './config.js';
import type { DbHandle } from './db.js';
import type { CacheHandle } from './cache.js';
import { forbiddenError, unauthenticatedError } from './errors.js';

export interface JwtClaims {
  sub: string;
  role: UserRole;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface AuthUser {
  id: string;
  display_name: string;
  role: UserRole;
  campus_zone_id: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signJwt(
  payload: { sub: string; role: UserRole },
  config: AppConfig,
  ttlSeconds = 86400
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const claims: JwtClaims = {
    sub: payload.sub,
    role: payload.role,
    iss: config.JWT_ISSUER,
    aud: config.JWT_AUDIENCE,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerEnc = base64UrlEncode(JSON.stringify(header));
  const claimsEnc = base64UrlEncode(JSON.stringify(claims));
  const data = `${headerEnc}.${claimsEnc}`;
  const sig = crypto
    .createHmac('sha256', config.JWT_SECRET)
    .update(data)
    .digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyJwt(token: string, config: AppConfig): JwtClaims {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw unauthenticatedError('Malformed JWT token.');
  }
  const [headerEnc, claimsEnc, sigEnc] = parts;
  const data = `${headerEnc}.${claimsEnc}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', config.JWT_SECRET).update(data).digest()
  );

  const a = Buffer.from(sigEnc);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw unauthenticatedError('Invalid JWT signature.');
  }

  let claims: JwtClaims;
  try {
    const header = JSON.parse(base64UrlDecode(headerEnc)) as { alg?: string };
    if (header.alg !== 'HS256') {
      throw unauthenticatedError('Unsupported JWT algorithm.');
    }
    claims = JSON.parse(base64UrlDecode(claimsEnc)) as JwtClaims;
  } catch (err) {
    if (err instanceof Error && err.name === 'AppError') throw err;
    throw unauthenticatedError('Invalid JWT payload.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !claims.sub ||
    claims.iss !== config.JWT_ISSUER ||
    claims.aud !== config.JWT_AUDIENCE ||
    typeof claims.exp !== 'number' ||
    claims.exp <= nowSec
  ) {
    throw unauthenticatedError('Expired or invalid JWT claims.');
  }

  return claims;
}

export function createAuthMiddleware(
  config: AppConfig,
  db: DbHandle,
  cache?: CacheHandle
) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw unauthenticatedError('Authorization Bearer token is required.');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw unauthenticatedError('Empty Bearer token.');
    }

    const claims = verifyJwt(token, config);
    const cacheKey = `auth:user:${claims.sub}`;
    let row = cache
      ? await cache.getJson<{
          id: string;
          display_name: string;
          role: UserRole;
          status: string;
          campus_zone_id: string | null;
        }>('auth_user', cacheKey)
      : null;

    if (!row) {
      const userRes = await db.query<{
        id: string;
        display_name: string;
        role: UserRole;
        status: string;
        campus_zone_id: string | null;
      }>(
        `SELECT id, display_name, role, status, campus_zone_id
         FROM users
         WHERE id = $1`,
        [claims.sub]
      );
      row = userRes.rows[0] ?? null;
      if (row && cache) {
        await cache.setJson('auth_user', cacheKey, row, 30);
      }
    }

    if (!row) {
      throw unauthenticatedError('Authenticated user does not exist.');
    }
    if (row.status !== 'active') {
      throw forbiddenError('Account is suspended or deleted.');
    }

    request.authUser = {
      id: row.id,
      display_name: row.display_name,
      role: row.role,
      campus_zone_id: row.campus_zone_id,
    };
  };
}

export function requireRoles(...roles: UserRole[]) {
  return async function enforceRole(request: FastifyRequest): Promise<void> {
    if (!request.authUser) {
      throw unauthenticatedError();
    }
    if (!roles.includes(request.authUser.role)) {
      throw forbiddenError('Your role does not permit this operation.');
    }
  };
}
