import crypto from 'node:crypto';
import {
  buildSwiggyAuthorizeUrl,
  exchangeSwiggyAuthCode,
  generatePkcePair,
  refreshSwiggyAccessToken,
  registerSwiggyOAuthClient,
  SwiggyMcpJsonRpcClient,
} from '@bell2bite/swiggy-mcp';
import type { BudgetBand, CampusZone, RestaurantCandidate, SwiggyMcpConnectionStatus } from '@bell2bite/contracts';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import type { TelemetryRegistry } from '../../telemetry.js';

interface ConnectionRow {
  user_id: string;
  client_id: string;
  access_token_enc: string;
  refresh_token_enc: string | null;
  scopes: string;
  mcp_endpoint: string;
  expires_at: Date | null;
  status: 'connected' | 'expired' | 'disconnected';
  last_used_at: Date | null;
}

function deriveEncryptionKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`b2b_swiggy_mcp:${secret}`).digest();
}

export function encryptToken(plaintext: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncryptionKey(secret), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptToken(encoded: string, secret: string): string {
  const [ivB64, tagB64, dataB64] = encoded.split('.');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Invalid encrypted token format');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveEncryptionKey(secret),
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

export function sanitizeReturnTarget(
  raw: string | undefined,
  platform: 'web' | 'mobile',
  config?: Pick<AppConfig, 'WEB_PUBLIC_BASE_URL' | 'CORS_ALLOWED_ORIGINS'>
): string {
  const webBase = config?.WEB_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || '';
  const defaultWeb = webBase
    ? `${webBase}/preferences?swiggy=connected`
    : '/preferences?swiggy=connected';
  const fallback = platform === 'mobile' ? 'bell2bite:///profile?swiggy=connected' : defaultWeb;

  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith('bell2bite://')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return platform === 'web' && webBase ? `${webBase}${trimmed}` : trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const allowed = new Set<string>(
      (config?.CORS_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    if (webBase) allowed.add(new URL(webBase).origin);
    const isLocalLoopback =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    const isTrustedBell2BiteRun =
      parsed.protocol === 'https:' &&
      parsed.hostname.startsWith('bell2bite-web') &&
      parsed.hostname.endsWith('.a.run.app');
    if (allowed.has(parsed.origin) || isLocalLoopback || isTrustedBell2BiteRun) {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }

  return fallback;
}

export async function getSwiggyConnectionStatus(
  db: DbHandle,
  config: AppConfig,
  userId: string
): Promise<SwiggyMcpConnectionStatus> {
  const res = await db.query<ConnectionRow>(
    `SELECT * FROM swiggy_mcp_connections WHERE user_id = $1`,
    [userId]
  );
  const row = res.rows[0];
  if (!row || row.status === 'disconnected') {
    return {
      connected: false,
      status: 'disconnected',
      mcp_endpoint: config.SWIGGY_MCP_DEFAULT_ENDPOINT,
      scopes: 'mcp:tools',
      expires_at: null,
      last_used_at: null,
    };
  }
  const expired =
    row.expires_at !== null &&
    row.expires_at.getTime() <= Date.now() &&
    !row.refresh_token_enc;

  return {
    connected: !expired && row.status === 'connected',
    status: expired ? 'expired' : row.status,
    mcp_endpoint: row.mcp_endpoint,
    scopes: row.scopes,
    expires_at: row.expires_at ? row.expires_at.toISOString() : null,
    last_used_at: row.last_used_at ? row.last_used_at.toISOString() : null,
  };
}

export async function startSwiggyOAuthFlow(
  db: DbHandle,
  config: AppConfig,
  telemetry: TelemetryRegistry,
  params: {
    userId: string;
    callbackUri: string;
    returnTo?: string;
    clientPlatform: 'web' | 'mobile';
  }
): Promise<{ authorize_url: string; state: string; expires_in_seconds: number }> {
  const pkce = generatePkcePair();
  const safeReturnTo = sanitizeReturnTarget(params.returnTo, params.clientPlatform, config);
  const registered = await registerSwiggyOAuthClient({
    redirectUri: params.callbackUri,
    mcpBaseUrl: config.SWIGGY_MCP_DEFAULT_ENDPOINT,
  });

  const expiresInSeconds = 600;
  await db.query(
    `DELETE FROM swiggy_mcp_oauth_states WHERE expires_at < now() OR user_id = $1`,
    [params.userId]
  );
  await db.query(
    `INSERT INTO swiggy_mcp_oauth_states (state, user_id, code_verifier, client_id, redirect_uri, return_to, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, now() + interval '10 minutes')`,
    [pkce.state, params.userId, pkce.codeVerifier, registered.client_id, params.callbackUri, safeReturnTo]
  );

  const authorize_url = await buildSwiggyAuthorizeUrl({
    clientId: registered.client_id,
    redirectUri: params.callbackUri,
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
    mcpBaseUrl: config.SWIGGY_MCP_DEFAULT_ENDPOINT,
    resource: config.SWIGGY_MCP_DEFAULT_ENDPOINT,
  });

  telemetry.authEventsTotal.inc({ action: 'swiggy_oauth_start', outcome: 'success' });
  return { authorize_url, state: pkce.state, expires_in_seconds: expiresInSeconds };
}

export async function completeSwiggyOAuthCallback(
  db: DbHandle,
  config: AppConfig,
  telemetry: TelemetryRegistry,
  params: { code: string; state: string }
): Promise<{ returnTo: string; userId: string }> {
  const stateRes = await db.query<{
    user_id: string;
    code_verifier: string;
    client_id: string;
    redirect_uri: string;
    return_to: string;
    expires_at: Date;
  }>(
    `DELETE FROM swiggy_mcp_oauth_states
     WHERE state = $1
     RETURNING user_id, code_verifier, client_id, redirect_uri, return_to, expires_at`,
    [params.state]
  );

  const row = stateRes.rows[0];
  if (!row || row.expires_at.getTime() < Date.now()) {
    telemetry.authEventsTotal.inc({ action: 'swiggy_oauth_callback', outcome: 'expired_state' });
    throw new Error('Swiggy login session expired. Please retry connecting.');
  }

  const tokens = await exchangeSwiggyAuthCode({
    code: params.code,
    codeVerifier: row.code_verifier,
    clientId: row.client_id,
    redirectUri: row.redirect_uri,
    mcpBaseUrl: config.SWIGGY_MCP_DEFAULT_ENDPOINT,
  });

  const accessEnc = encryptToken(tokens.access_token, config.JWT_SECRET);
  const refreshEnc = tokens.refresh_token ? encryptToken(tokens.refresh_token, config.JWT_SECRET) : null;
  const expiresAt = tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null;

  await db.query(
    `INSERT INTO swiggy_mcp_connections (
       user_id, client_id, access_token_enc, refresh_token_enc, scopes, mcp_endpoint, expires_at, status, last_used_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'connected', now(), now())
     ON CONFLICT (user_id) DO UPDATE SET
       client_id = EXCLUDED.client_id,
       access_token_enc = EXCLUDED.access_token_enc,
       refresh_token_enc = COALESCE(EXCLUDED.refresh_token_enc, swiggy_mcp_connections.refresh_token_enc),
       scopes = EXCLUDED.scopes,
       mcp_endpoint = EXCLUDED.mcp_endpoint,
       expires_at = EXCLUDED.expires_at,
       status = 'connected',
       last_used_at = now(),
       updated_at = now()`,
    [
      row.user_id,
      row.client_id,
      accessEnc,
      refreshEnc,
      tokens.scope ?? 'mcp:tools',
      config.SWIGGY_MCP_DEFAULT_ENDPOINT,
      expiresAt,
    ]
  );

  telemetry.authEventsTotal.inc({ action: 'swiggy_oauth_callback', outcome: 'success' });
  return { returnTo: row.return_to, userId: row.user_id };
}

export async function disconnectSwiggyAccount(
  db: DbHandle,
  userId: string
): Promise<{ ok: boolean }> {
  await db.query(`DELETE FROM swiggy_mcp_connections WHERE user_id = $1`, [userId]);
  return { ok: true };
}

export async function fetchLiveSwiggyMcpForUser(
  db: DbHandle,
  config: AppConfig,
  telemetry: TelemetryRegistry,
  params: {
    userId: string;
    locationLabel?: string;
    areaId?: CampusZone | null;
    cuisine?: string | null;
    budgetBand?: BudgetBand | null;
    lat?: number;
    lng?: number;
  }
): Promise<{
  candidates: RestaurantCandidate[];
  usedLiveMcp: boolean;
}> {
  // Prefer user OAuth token; fall back to optional static SWIGGY_MCP_TOKEN ONLY if configured
  const rowRes = await db.query<ConnectionRow>(
    `SELECT * FROM swiggy_mcp_connections WHERE user_id = $1 AND status = 'connected'`,
    [params.userId]
  );
  const row = rowRes.rows[0];
  let accessToken: string | null = null;
  let endpoint = config.SWIGGY_MCP_DEFAULT_ENDPOINT;

  if (row) {
    endpoint = row.mcp_endpoint || config.SWIGGY_MCP_DEFAULT_ENDPOINT;
    const isExpired = row.expires_at !== null && row.expires_at.getTime() <= Date.now() + 30_000;
    if (isExpired && row.refresh_token_enc) {
      try {
        const refreshed = await refreshSwiggyAccessToken({
          refreshToken: decryptToken(row.refresh_token_enc, config.JWT_SECRET),
          clientId: row.client_id,
          mcpBaseUrl: endpoint,
        });
        accessToken = refreshed.access_token;
        const nextAccessEnc = encryptToken(refreshed.access_token, config.JWT_SECRET);
        const nextRefreshEnc = refreshed.refresh_token
          ? encryptToken(refreshed.refresh_token, config.JWT_SECRET)
          : row.refresh_token_enc;
        const nextExpires = refreshed.expires_in
          ? new Date(Date.now() + refreshed.expires_in * 1000)
          : null;
        await db.query(
          `UPDATE swiggy_mcp_connections
           SET access_token_enc = $2, refresh_token_enc = $3, expires_at = $4, updated_at = now()
           WHERE user_id = $1`,
          [params.userId, nextAccessEnc, nextRefreshEnc, nextExpires]
        );
      } catch {
        await db.query(
          `UPDATE swiggy_mcp_connections SET status = 'expired', updated_at = now() WHERE user_id = $1`,
          [params.userId]
        );
        accessToken = null;
      }
    } else if (!isExpired) {
      try {
        accessToken = decryptToken(row.access_token_enc, config.JWT_SECRET);
      } catch {
        accessToken = null;
      }
    }
  } else if (config.SWIGGY_MCP_URL.trim() && config.SWIGGY_MCP_TOKEN.trim()) {
    // Only invoke remote JSON-RPC directly if SWIGGY_MCP_URL points at an MCP server with token
    if (config.SWIGGY_MCP_URL.includes('mcp.swiggy.com')) {
      endpoint = config.SWIGGY_MCP_URL.trim();
      accessToken = config.SWIGGY_MCP_TOKEN.trim();
    }
  }

  if (!accessToken) {
    return { candidates: [], usedLiveMcp: false };
  }

  const startHr = process.hrtime.bigint();
  const mcpClient = new SwiggyMcpJsonRpcClient({
    endpointUrl: endpoint,
    accessToken,
    timeoutMs: Math.max(config.FOOD_PROVIDER_TIMEOUT_MS, 2500),
  });
  const result = await mcpClient.searchFoodCandidates({
    query: params.cuisine ? `${params.cuisine} lunch` : 'quick lunch meals',
    locationLabel: params.locationLabel,
    areaId: params.areaId,
    cuisine: params.cuisine,
    lat: params.lat,
    lng: params.lng,
  });
  const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;

  if (result.error_code === 'unauthorised' && row) {
    await db.query(
      `UPDATE swiggy_mcp_connections SET status = 'expired', updated_at = now() WHERE user_id = $1`,
      [params.userId]
    );
  } else if (result.provider_mode === 'live_mcp' && row) {
    void db.query(`UPDATE swiggy_mcp_connections SET last_used_at = now() WHERE user_id = $1`, [
      params.userId,
    ]);
  }

  telemetry.providerCallDurationMs.observe(
    { mode: 'live_mcp', outcome: result.error_code ?? 'success' },
    elapsedMs
  );

  return {
    candidates: result.candidates,
    usedLiveMcp: result.provider_mode === 'live_mcp' && result.candidates.length > 0,
  };
}
