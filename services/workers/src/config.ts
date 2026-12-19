import { z } from 'zod';

const WorkerConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  WORKER_PORT: z.coerce.number().int().min(1).max(65535).default(4020),
  WORKER_HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z
    .string()
    .default('postgresql://bell2bite:bell2bite_dev@localhost:5432/bell2bite'),
  DB_SSL: z.enum(['auto', 'require', 'no-verify', 'disable']).default('auto'),
  PG_POOL_MIN: z.coerce.number().int().min(0).max(20).default(1),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  PG_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  PG_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).default(10000),
  PG_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).default(10000),
  GCP_PROJECT_ID: z.string().optional().default(''),
  PUBSUB_TOPIC: z.string().min(1).default('bell2bite-domain-events'),
  PUBSUB_MODE: z.enum(['dry_run', 'gcp']).optional(),
  PUBSUB_PUBLISH_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(8000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
  OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(10),
  WORKER_AUTH_TOKEN: z.string().optional().default(''),
  CRAVEGRAPH_MIN_COHORT_THRESHOLD: z.coerce.number().int().min(10).default(10),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
});

export type WorkerConfig = z.infer<typeof WorkerConfigSchema> & {
  PUBSUB_MODE: 'dry_run' | 'gcp';
};

export function loadWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = WorkerConfigSchema.parse({
    ...env,
    WORKER_PORT: env.WORKER_PORT ?? env.PORT,
  });

  const resolvedMode: 'dry_run' | 'gcp' =
    parsed.PUBSUB_MODE ?? (parsed.GCP_PROJECT_ID.trim() ? 'gcp' : 'dry_run');

  if (resolvedMode === 'gcp' && !parsed.GCP_PROJECT_ID.trim()) {
    throw new Error('GCP_PROJECT_ID is required when PUBSUB_MODE=gcp');
  }

  return {
    ...parsed,
    PUBSUB_MODE: resolvedMode,
  };
}
