import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(__dirname, '..', '..');

export function loadDotEnv() {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

export async function createPgPool() {
  loadDotEnv();
  const { Pool } = await import('pg');
  const connectionString =
    process.env.DATABASE_URL ||
    'postgresql://bell2bite:bell2bite_dev@localhost:5432/bell2bite';
  const dbSsl = (process.env.DB_SSL ?? 'auto').toLowerCase();
  const lowerUrl = connectionString.toLowerCase();
  let ssl;
  if (dbSsl === 'disable') {
    ssl = false;
  } else if (dbSsl === 'no-verify' || lowerUrl.includes('sslmode=no-verify')) {
    ssl = { rejectUnauthorized: false };
  } else if (
    dbSsl === 'require' ||
    lowerUrl.includes('sslmode=require') ||
    lowerUrl.includes('sslmode=verify-full') ||
    lowerUrl.includes('sslmode=verify-ca') ||
    lowerUrl.includes('.neon.tech') ||
    lowerUrl.includes('.supabase.')
  ) {
    ssl = { rejectUnauthorized: true };
  }
  return new Pool({
    connectionString,
    ssl,
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS ?? 30000),
    connectionTimeoutMillis: Number(process.env.PG_CONNECTION_TIMEOUT_MS ?? 5000),
  });
}

export function computeActorBucketHash(actorKey, eventDate, salt) {
  return crypto
    .createHmac('sha256', salt)
    .update(`${eventDate}:${actorKey}`)
    .digest('hex');
}

export function toCountBand(count, minThreshold = 10) {
  if (count < minThreshold) return 'suppressed';
  if (count <= 24) return '10-24';
  if (count <= 49) return '25-49';
  if (count <= 99) return '50-99';
  return '100+';
}

export const AREA_LABELS = {
  north_quad: 'North Quad',
  south_gate: 'South Gate',
  central_canteen: 'Central Canteen',
  engineering_block: 'Engineering Block',
  hostel_zone: 'Hostel Zone',
  library_plaza: 'Library Plaza',
};
