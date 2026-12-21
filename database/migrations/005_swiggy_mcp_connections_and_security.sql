-- ============================================================================
-- BELL2BITE Migration 005: Per-User Swiggy MCP OAuth 2.1 Connections & Audit
-- Stores AES-256-GCM encrypted OAuth tokens and ephemeral PKCE state cleanly.
-- Zero plaintext tokens stored; zero PII exposed in telemetry.
-- ============================================================================

CREATE TABLE IF NOT EXISTS swiggy_mcp_oauth_states (
  state TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_verifier TEXT NOT NULL,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_swiggy_oauth_states_expires
  ON swiggy_mcp_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS swiggy_mcp_connections (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT,
  scopes TEXT NOT NULL DEFAULT 'mcp:tools',
  mcp_endpoint TEXT NOT NULL DEFAULT 'https://mcp.swiggy.com/food',
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'connected'
    CHECK (status IN ('connected', 'expired', 'disconnected')),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_swiggy_mcp_connections_status
  ON swiggy_mcp_connections (status, updated_at DESC);
