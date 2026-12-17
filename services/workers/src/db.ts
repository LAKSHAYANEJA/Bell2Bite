import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import type { WorkerConfig } from './config.js';

export interface WorkerDbHandle {
  pool: Pool;
  query: <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ) => Promise<QueryResult<T>>;
  withTransaction: <T>(fn: (client: PoolClient) => Promise<T>) => Promise<T>;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
}

export function resolveWorkerPgSslOption(
  connectionString: string,
  mode: 'auto' | 'require' | 'no-verify' | 'disable' = 'auto'
): false | { rejectUnauthorized: boolean } | undefined {
  if (mode === 'disable') return false;
  if (mode === 'require') return { rejectUnauthorized: true };
  if (mode === 'no-verify') return { rejectUnauthorized: false };
  const lower = connectionString.toLowerCase();
  if (
    lower.includes('sslmode=require') ||
    lower.includes('sslmode=verify-full') ||
    lower.includes('sslmode=verify-ca') ||
    lower.includes('.neon.tech') ||
    lower.includes('.supabase.')
  ) {
    return { rejectUnauthorized: true };
  }
  if (lower.includes('sslmode=no-verify')) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

export function createWorkerDb(config: WorkerConfig): WorkerDbHandle {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    ssl: resolveWorkerPgSslOption(config.DATABASE_URL, config.DB_SSL),
    min: config.PG_POOL_MIN,
    max: config.PG_POOL_MAX,
    idleTimeoutMillis: config.PG_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: config.PG_CONNECTION_TIMEOUT_MS,
    statement_timeout: config.PG_STATEMENT_TIMEOUT_MS,
  });

  return {
    pool,
    query: (text, params) => pool.query(text, params),
    async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async ping() {
      await pool.query('SELECT 1');
      return true;
    },
    async close() {
      await pool.end();
    },
  };
}
