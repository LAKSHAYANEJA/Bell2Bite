import crypto from 'node:crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { AppConfig } from './config.js';

export interface SpanContext {
  traceId: string;
  spanId: string;
  traceparent: string;
  startHr: bigint;
}

const REG_TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/i;

export function startTraceSpan(incomingHeader?: string | string[]): SpanContext {
  const headerStr = Array.isArray(incomingHeader) ? incomingHeader[0] : incomingHeader;
  const match = headerStr ? REG_TRACEPARENT.exec(headerStr.trim()) : null;
  const traceId = match ? match[1].toLowerCase() : crypto.randomBytes(16).toString('hex');
  const spanId = crypto.randomBytes(8).toString('hex');
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`,
    startHr: process.hrtime.bigint(),
  };
}

export function attachTraceHeaders(request: FastifyRequest, reply: FastifyReply): SpanContext {
  const span = startTraceSpan(request.headers.traceparent);
  (request as any).__traceSpan = span;
  reply.header('x-trace-id', span.traceId);
  reply.header('traceparent', span.traceparent);
  return span;
}

/**
 * Lightweight zero-overhead OTLP HTTP/JSON span exporter when OTEL_EXPORTER_OTLP_ENDPOINT is set.
 * Keeps Always-Free Cloud Run at ~0MB extra idle RAM when unset.
 */
export function exportSpanAsync(
  config: AppConfig,
  params: {
    span: SpanContext;
    name: string;
    method: string;
    route: string;
    statusCode: number;
  }
): void {
  const endpoint = config.OTEL_EXPORTER_OTLP_ENDPOINT.trim();
  if (!endpoint) return;

  const endNs = BigInt(Date.now()) * 1_000_000n;
  const durationNs = process.hrtime.bigint() - params.span.startHr;
  const startNs = endNs > durationNs ? endNs - durationNs : endNs;

  const otlpUrl = endpoint.endsWith('/v1/traces')
    ? endpoint
    : `${endpoint.replace(/\/+$/, '')}/v1/traces`;

  const body = {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: config.OTEL_SERVICE_NAME } },
            { key: 'deployment.environment', value: { stringValue: config.NODE_ENV } },
          ],
        },
        scopeSpans: [
          {
            scope: { name: 'bell2bite-core-api', version: '1.0.0' },
            spans: [
              {
                traceId: params.span.traceId,
                spanId: params.span.spanId,
                name: `${params.method} ${params.route}`,
                kind: 2,
                startTimeUnixNano: startNs.toString(),
                endTimeUnixNano: endNs.toString(),
                attributes: [
                  { key: 'http.request.method', value: { stringValue: params.method } },
                  { key: 'http.route', value: { stringValue: params.route } },
                  { key: 'http.response.status_code', value: { intValue: params.statusCode } },
                ],
                status: { code: params.statusCode >= 500 ? 2 : 1 },
              },
            ],
          },
        ],
      },
    ],
  };

  void fetch(otlpUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1000),
  }).catch(() => undefined);
}
