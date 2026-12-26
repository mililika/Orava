// Sign-in with Supabase Auth: the only place in the web app that uses the Supabase client, and
// only for auth. Supabase checks the password and keeps the session (in localStorage, refreshed
// automatically); our API gets the access token on every request (lib/api.ts) and checks it.
// A demo visitor has no Supabase session: our API gives them a token of its own, kept here. Only one
// of the two is kept at a time: signing in ends the demo, and opening a demo ends the sign-in.
// The publishable key is meant to be public: it can't read our tables (RLS on, API roles revoked).

import type { DemoSessionResponse } from '@orava/contracts';
import { createClient, isAuthError } from '@supabase/supabase-js';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const supabase =
  URL && KEY
    ? createClient(URL, KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;

function client() {
  if (!supabase) {
    throw new Error('Sign-in is not configured. Fill in apps/web/.env and restart Expo.');
  }
  return supabase;
}

const DEMO_SESSION = 'orava.demoSession';
const DEMO_VISITOR = 'orava.demoVisitor';
/** Undefined where there's no localStorage. */
const storage = globalThis.localStorage as Storage | undefined;
const signedOutHandlers = new Set<() => void>();

/**
 * The demo visitor's token, or undefined when no demo is open. An expired one is still returned:
 * the API answers 401, which signs out, so an open demo never turns into another login.
 */
function demoToken(): string | undefined {
  try {
    const saved = JSON.parse(
      storage?.getItem(DEMO_SESSION) ?? 'null',
    ) as DemoSessionResponse | null;
    return saved?.token;
  } catch {
    return undefined;
  }
}

/** Whether a demo profile is open: read-only, so changes stay in this browser. */
export const isDemo = () => demoToken() !== undefined;

/** This browser's demo visitor id, kept after signing out so the AI count carries over. */
export const demoVisitorId = () => storage?.getItem(DEMO_VISITOR) ?? undefined;

/** Switches this browser to a demo profile, ending a Supabase session if there is one. */
export async function saveDemoSession(session: DemoSessionResponse): Promise<void> {
  await endSupabaseSession();
  storage?.setItem(DEMO_SESSION, JSON.stringify(session));
  storage?.setItem(DEMO_VISITOR, session.visitorId);
}

/** Signs in with Supabase Auth. Throws an Error with a message safe to show. */
export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (!error) {
    storage?.removeItem(DEMO_SESSION);
    return;
  }
  if (isAuthError(error)) {
    if (error.code === 'invalid_credentials') throw new Error('Wrong email or password.');
    if (error.status === 429) {
      throw new Error('Too many sign-in attempts. Try again in a few minutes.');
    }
  }
  throw new Error('Cannot sign in right now. Check your connection and try again.');
}

/** Never throws: the session is removed from this browser even if Supabase can't be reached. */
async function endSupabaseSession(): Promise<void> {
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined);
}

/** Ends the session in this browser. Never throws: the local session is cleared either way. */
export async function signOut(): Promise<void> {
  storage?.removeItem(DEMO_SESSION);
  await endSupabaseSession();
  signedOutHandlers.forEach((handler) => handler());
}

/** The current access token (refreshed if needed), or undefined when signed out. */
export async function accessToken(): Promise<string | undefined> {
  return demoToken() ?? (await supabase?.auth.getSession())?.data.session?.access_token;
}

/**
 * Calls `handler` when the session ends (signed out here or in another tab, or refresh failed), or
 * when another tab opens, changes or ends a demo.
 * It can be called twice for one sign-out.
 */
export function onSignedOut(handler: () => void): () => void {
  signedOutHandlers.add(handler);
  const sub = supabase?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') handler();
  });
  // Fires only for changes made in other tabs; `key` is null when the whole storage is cleared.
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEMO_SESSION || e.key === null) handler();
  };
  globalThis.addEventListener?.('storage', onStorage);
  return () => {
    signedOutHandlers.delete(handler);
    globalThis.removeEventListener?.('storage', onStorage);
    sub?.data.subscription.unsubscribe();
  };
}
