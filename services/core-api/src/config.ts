import { z } from 'zod';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CORE_API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORE_API_HOST: z.string().default('0.0.0.0'),
  DB_SSL: z.enum(['auto', 'require', 'no-verify', 'disable']).default('auto'),
  REDIS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .default('change-me-dev-only-jwt-secret-min-32-chars'),
  JWT_ISSUER: z.string().default('bell2bite-core-api'),
  JWT_AUDIENCE: z.string().default('bell2bite-clients'),
  AUTH_MODE: z.enum(['jwt', 'demo_enabled']).default('demo_enabled'),
  ALLOW_DEMO_AUTH: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  DATABASE_URL: z
    .string()
    .default('postgresql://bell2bite:bell2bite_dev@localhost:5432/bell2bite'),
  PG_POOL_MIN: z.coerce.number().int().min(0).max(50).default(2),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  PG_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  PG_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
  PG_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  REDIS_KEY_PREFIX: z.string().default('b2b:dev:'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  DEFAULT_SAFETY_BUFFER_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
  MIN_USABLE_MEAL_WINDOW_MINUTES: z.coerce.number().int().min(10).max(120).default(15),
  CRAVEGRAPH_MIN_COHORT_THRESHOLD: z.coerce.number().int().min(10).default(10),
  CRAVEGRAPH_AGGREGATION_SALT: z
    .string()
    .min(16)
    .default('change-me-cohort-hmac-salt-min-32-chars'),
  EVENT_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  OPEN_TABLE_EXPIRY_GRACE_HOURS: z.coerce.number().int().min(1).max(24).default(2),
  INTELLIGENCE_BASE_URL: z.string().default('http://localhost:8000'),
  INTELLIGENCE_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(800),
  INTELLIGENCE_CIRCUIT_BREAKER_THRESHOLD: z.coerce.number().int().min(1).default(5),
  INTELLIGENCE_CIRCUIT_BREAKER_RESET_MS: z.coerce.number().int().min(1000).default(30000),
  FOOD_PROVIDER_ADAPTER_URL: z.string().optional().default(''),
  FOOD_PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(1200),
  SWIGGY_MCP_URL: z.string().optional().default(''),
  SWIGGY_MCP_TOKEN: z.string().optional().default(''),
  SWIGGY_MCP_DEFAULT_ENDPOINT: z.string().default('https://mcp.swiggy.com/food'),
  SWIGGY_MCP_PUBLIC_BASE_URL: z.string().optional().default(''),
  WEB_PUBLIC_BASE_URL: z.string().optional().default(''),
  CORS_ALLOWED_ORIGINS: z.string().optional().default(''),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional().default(''),
  OTEL_SERVICE_NAME: z.string().default('bell2bite-core-api'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_USER: z.string().optional().default(''),
  SMTP_APP_PASSWORD: z.string().optional().default(''),
  SMTP_FROM_NAME: z.string().default('Bell2Bite'),
  OTP_TTL_MINUTES: z.coerce.number().int().min(3).max(30).default(10),
  ALLOW_OTP_PREVIEW_FALLBACK: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  ELASTICSEARCH_URL: z.string().optional().default(''),
  ELASTICSEARCH_API_KEY: z.string().optional().default(''),
  ELASTICSEARCH_INDEX: z.string().default('bell2bite_places'),
  PHOTON_BASE_URL: z.string().default('https://photon.komoot.io'),
  NOMINATIM_BASE_URL: z.string().default('https://nominatim.openstreetmap.org'),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const normalizedEnv: NodeJS.ProcessEnv = {
    ...env,
    CORE_API_PORT: env.CORE_API_PORT ?? env.PORT,
  };
  const parsed = ConfigSchema.parse(normalizedEnv);
  if (
    parsed.NODE_ENV === 'production' &&
    parsed.JWT_SECRET.startsWith('change-me')
  ) {
    throw new Error('Refusing to start in production with default JWT_SECRET');
  }
  return parsed;
}
