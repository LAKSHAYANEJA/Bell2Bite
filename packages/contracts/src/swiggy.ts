import { z } from 'zod';
import { IsoTimestampWithOffsetSchema } from './common.js';

export const SwiggyConnectionStateEnum = z.enum([
  'connected',
  'expired',
  'disconnected',
]);
export type SwiggyConnectionState = z.infer<typeof SwiggyConnectionStateEnum>;

export const SwiggyMcpConnectionStatusSchema = z.object({
  connected: z.boolean(),
  status: SwiggyConnectionStateEnum,
  mcp_endpoint: z.string(),
  scopes: z.string(),
  expires_at: IsoTimestampWithOffsetSchema.nullable(),
  last_used_at: IsoTimestampWithOffsetSchema.nullable(),
});
export type SwiggyMcpConnectionStatus = z.infer<
  typeof SwiggyMcpConnectionStatusSchema
>;

export const StartSwiggyOAuthRequestSchema = z.object({
  return_to: z.string().trim().max(260).optional(),
  client_platform: z.enum(['web', 'mobile']).default('web'),
});
export type StartSwiggyOAuthRequest = z.infer<
  typeof StartSwiggyOAuthRequestSchema
>;

export const StartSwiggyOAuthResponseSchema = z.object({
  authorize_url: z.string().url(),
  state: z.string().min(8),
  expires_in_seconds: z.number().int().positive(),
});
export type StartSwiggyOAuthResponse = z.infer<
  typeof StartSwiggyOAuthResponseSchema
>;

export const WebVitalMetricEnum = z.enum([
  'LCP',
  'INP',
  'CLS',
  'FCP',
  'TTFB',
  'APP_BOOT',
]);
export type WebVitalMetric = z.infer<typeof WebVitalMetricEnum>;

export const ClientMetricIngestRequestSchema = z.object({
  surface: z.enum(['web', 'partner_web', 'mobile']),
  metric: WebVitalMetricEnum,
  value_ms: z.number().min(0).max(120000),
  route: z
    .string()
    .trim()
    .max(80)
    .regex(/^\/[a-zA-Z0-9/_-]*$/, 'Route must be sanitized static path')
    .default('/'),
});
export type ClientMetricIngestRequest = z.infer<
  typeof ClientMetricIngestRequestSchema
>;

export const DeleteAccountResponseSchema = z.object({
  deleted: z.boolean(),
  user_id: z.string().uuid(),
  message: z.string(),
});
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponseSchema>;
