import { z } from 'zod';
import { BudgetBandEnum, ErrorCodeEnum, type BudgetBand } from './enums.js';

/**
 * ISO 8601 timestamp with explicit UTC 'Z' or numeric offset (+HH:MM / -HH:MM).
 * Naive timestamps without offset are rejected per Contract Rule 6.4.
 */
export const IsoTimestampWithOffsetSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/,
    'Timestamp must be ISO 8601 with explicit UTC Z or ±HH:MM offset'
  );

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD');

export const LocalTimeHHMMSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be formatted as HH:MM (24-hour)');

export const CurrencyCodeSchema = z.literal('INR');

/**
 * Integer minor currency units (paise for INR). Never mix decimal rupees and paise.
 */
export const MinorCurrencyUnitsSchema = z
  .number()
  .int('Monetary values must use integer minor currency units (paise)')
  .nonnegative();

export const PaginationMetaSchema = z.object({
  limit: z.number().int().min(1).max(100),
  offset: z.number().int().min(0),
  total: z.number().int().min(0),
  has_more: z.boolean(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const ErrorDetailSchema = z.object({
  field: z.string().min(1).optional(),
  issue: z.string().min(1),
});

export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ErrorCodeEnum,
    message: z.string().min(1),
    request_id: z.string().min(1),
    details: z.array(ErrorDetailSchema).default([]),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export function paiseToBudgetBand(paise: number): BudgetBand {
  if (paise <= 10000) return 'under_100';
  if (paise <= 20000) return '100_200';
  if (paise <= 35000) return '200_350';
  return '350_plus';
}

export function isValidBudgetBand(value: string): value is BudgetBand {
  return BudgetBandEnum.safeParse(value).success;
}
