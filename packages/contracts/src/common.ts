// Shapes used by every area of the API: the error body, the error codes, and a month.

import { z } from 'zod';

/** Every error code the API sends. The web app switches on these, never on messages. */
export const ERROR_CODES = [
  'validation_failed',
  'unauthorized',
  /** 401: a valid Supabase login with no Orava user linked to it (`users.auth_user_id`). */
  'account_not_linked',
  /** 403: a demo visitor tried to save something. */
  'demo_read_only',
  'not_found',
  'rate_limited',
  'ai_limit',
  'ai_unavailable',
  'conflict',
  'internal',
] as const;

export const ErrorCode = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** The body of every non-2xx response: `{ error: { code, message, details? } }`. */
export const ApiErrorBody = z.object({
  error: z.object({
    code: ErrorCode,
    /** Plain-language message, safe to show to the user. */
    message: z.string(),
    /** Extra machine-readable info, e.g. the zod issues for `validation_failed`. */
    details: z.unknown().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/** YYYY-MM with a real month (01–12): `2025-13` would otherwise read as January 2026. */
export const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected a month as YYYY-MM');
export type Month = z.infer<typeof Month>;

export const HealthResponse = z.object({ ok: z.literal(true) });
export type HealthResponse = z.infer<typeof HealthResponse>;
