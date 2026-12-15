import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

export interface TelemetryRegistry {
  registry: Registry;
  httpRequestDurationMs: Histogram<'method' | 'route' | 'status_code'>;
  timetableCalcDurationMs: Histogram;
  intelligenceCallDurationMs: Histogram<'outcome'>;
  providerCallDurationMs: Histogram<'mode' | 'outcome'>;
  cacheOperationsTotal: Counter<'cache' | 'result'>;
  dbPoolConnections: Gauge<'state'>;
}

export function createTelemetry(): TelemetryRegistry {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry, prefix: 'bell2bite_node_' });

  const httpRequestDurationMs = new Histogram({
    name: 'bell2bite_http_request_duration_ms',
    help: 'Core API internal HTTP request duration in ms',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [2, 5, 10, 25, 50, 100, 150, 200, 500, 1000],
    registers: [registry],
  });

  const timetableCalcDurationMs = new Histogram({
    name: 'bell2bite_timetable_calc_duration_ms',
    help: 'Timetable meal-window calculation latency in ms (target p95 < 50ms)',
    buckets: [0.5, 1, 2, 5, 10, 25, 50, 100],
    registers: [registry],
  });

  const intelligenceCallDurationMs = new Histogram({
    name: 'bell2bite_intelligence_call_duration_ms',
    help: 'Downstream FastAPI intelligence call latency in ms (separated from internal API latency)',
    labelNames: ['outcome'],
    buckets: [10, 25, 50, 100, 250, 500, 800, 1200, 2000],
    registers: [registry],
  });

  const providerCallDurationMs = new Histogram({
    name: 'bell2bite_provider_call_duration_ms',
    help: 'Food discovery / MCP provider boundary latency in ms (separated from internal API latency)',
    labelNames: ['mode', 'outcome'],
    buckets: [10, 25, 50, 100, 250, 500, 1000, 1500, 3000],
    registers: [registry],
  });

  const cacheOperationsTotal = new Counter({
    name: 'bell2bite_cache_operations_total',
    help: 'Redis cache operations count',
    labelNames: ['cache', 'result'],
    registers: [registry],
  });

  const dbPoolConnections = new Gauge({
    name: 'bell2bite_db_pool_connections',
    help: 'PostgreSQL connection pool saturation metrics',
    labelNames: ['state'],
    registers: [registry],
  });

  return {
    registry,
    httpRequestDurationMs,
    timetableCalcDurationMs,
    intelligenceCallDurationMs,
    providerCallDurationMs,
    cacheOperationsTotal,
    dbPoolConnections,
  };
}
