// Trying the app without a login: `POST /api/demo/session` gives a visitor a token for one of the
// demo profiles. Read-only: a demo visitor's changes stay in the browser.

import { z } from 'zod';

/** The demo profiles, one per Money health level; the user in the database is `demo_<profile>`. */
export const DemoProfile = z.enum(['thriving', 'solid', 'steady', 'tight', 'critical']);
export type DemoProfile = z.infer<typeof DemoProfile>;

export const DemoSessionRequest = z.object({
  profile: DemoProfile,
  /** The id from an earlier session in this browser, so switching profiles keeps the AI count. */
  visitorId: z.uuid().optional(),
});
export type DemoSessionRequest = z.infer<typeof DemoSessionRequest>;

export const DemoSessionResponse = z.object({
  /** Sent as `Authorization: Bearer …`, like a Supabase access token. */
  token: z.string(),
  /** ms since epoch. */
  expiresAt: z.number(),
  visitorId: z.uuid(),
});
export type DemoSessionResponse = z.infer<typeof DemoSessionResponse>;
