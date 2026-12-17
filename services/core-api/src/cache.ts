import { Redis } from 'ioredis';
import type { AppConfig } from './config.js';
import type { TelemetryRegistry } from './telemetry.js';

export interface CacheHandle {
  enabled?: boolean;
  getJson: <T>(cacheName: string, key: string) => Promise<T | null>;
  setJson: (cacheName: string, key: string, value: unknown, ttlSeconds: number) => Promise<void>;
  del: (...keys: string[]) => Promise<void>;
  delPrefix: (prefix: string) => Promise<void>;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
  rawClient: Redis | null;
}

export function createCache(
  config: AppConfig,
  telemetry: TelemetryRegistry
): CacheHandle {
  const normalizedUrl = config.REDIS_URL.trim().toLowerCase();
  if (!config.REDIS_ENABLED || !normalizedUrl || normalizedUrl === 'disabled') {
    return createNoopCache();
  }
  let connected = false;
  const client = new Redis(config.REDIS_URL, {
    keyPrefix: config.REDIS_KEY_PREFIX,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    retryStrategy: (times: number) => (times <= 3 ? Math.min(times * 200, 1000) : null),
  });

  client.on('ready', () => {
    connected = true;
  });
  client.on('error', () => {
    connected = false;
  });
  client.on('close', () => {
    connected = false;
  });

  // Attempt background connect without crashing if Redis starts slightly later
  client.connect().catch(() => {
    connected = false;
  });

  return {
    enabled: true,
    rawClient: client,
    async getJson<T>(cacheName: string, key: string): Promise<T | null> {
      if (!connected) {
        telemetry.cacheOperationsTotal.inc({ cache: cacheName, result: 'miss' });
        return null;
      }
      try {
        const raw = await client.get(key);
        if (!raw) {
          telemetry.cacheOperationsTotal.inc({ cache: cacheName, result: 'miss' });
          return null;
        }
        telemetry.cacheOperationsTotal.inc({ cache: cacheName, result: 'hit' });
        return JSON.parse(raw) as T;
      } catch {
        telemetry.cacheOperationsTotal.inc({ cache: cacheName, result: 'error' });
        return null;
      }
    },
    async setJson(cacheName: string, key: string, value: unknown, ttlSeconds: number) {
      if (!connected) return;
      try {
        await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      } catch {
        telemetry.cacheOperationsTotal.inc({ cache: cacheName, result: 'error' });
      }
    },
    async del(...keys: string[]) {
      if (!connected || keys.length === 0) return;
      try {
        await client.del(...keys);
      } catch {
        // Best effort invalidation
      }
    },
    async delPrefix(prefix: string) {
      if (!connected) return;
      try {
        const fullPrefix = `${config.REDIS_KEY_PREFIX}${prefix}*`;
        let cursor = '0';
        do {
          const [nextCursor, foundKeys] = await client.scan(
            cursor,
            'MATCH',
            fullPrefix,
            'COUNT',
            100
          );
          cursor = nextCursor;
          if (foundKeys.length > 0) {
            const stripped = foundKeys.map((k: string) =>
              k.startsWith(config.REDIS_KEY_PREFIX)
                ? k.slice(config.REDIS_KEY_PREFIX.length)
                : k
            );
            await client.del(...stripped);
          }
        } while (cursor !== '0');
      } catch {
        // Best effort invalidation
      }
    },
    async ping() {
      const res = await client.ping();
      connected = res === 'PONG';
      return connected;
    },
    async close() {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    },
  };
}

export function createNoopCache(): CacheHandle {
  return {
    enabled: false,
    rawClient: null,
    async getJson() {
      return null;
    },
    async setJson() {},
    async del() {},
    async delPrefix() {},
    async ping() {
      return true;
    },
    async close() {},
  };
}
