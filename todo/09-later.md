# 09 · Later

Ideas that came up while planning but aren't needed for a working production web app. Each one is
independent. Move one into its own numbered file when it's picked up.

- **Public sign-up.** `POST /api/auth/register` with username and password; a new user starts with
  a copy of `demo_solid`'s transactions (labelled as sample data in the UI) since there's no bank connection.
  Needs CAPTCHA or stricter throttling, and a way to delete your own account.
- **Password change and account deletion** from the app.
- **PWA.** Web app manifest, icons and a service worker so the site can be added to a phone's home
  screen and feels like an app. Check the Expo docs for SDK 58 on PWA support.
- **Expo Router.** `apps/web/AGENTS.md` asks for it; the app uses a `useState` screen switch.
  Real URLs (`/health`, `/add`) would make the browser back button and deep links work.
- **Vertex AI instead of an API key.** On Cloud Run, call Gemini through Vertex AI with the
  service account's identity, so there's no AI key to store or leak at all.
- **Observability.** Error tracking (e.g. Sentry) for web and server; Cloud Run logs-based
  metrics for AI usage and 5xx rates; an uptime check on `/api/health`.
- **Real "today".** Use the real date instead of the newest transaction date, once the data is live
  rather than a fixed historical dataset.
- **Staging environment.** A second Cloud Run service and database (a second Supabase project) for PR
  previews.
- **Chat history** stored on the server, so a conversation survives a reload.
- **Typed routes, not just typed bodies.** `@orava/contracts` shares the shapes, but paths and
  methods are still strings on both sides. A contract library such as ts-rest or oRPC (both have
  NestJS integrations) would also share the routes and generate the client. Worth it once the API
  grows past a dozen endpoints. It can also generate an OpenAPI spec.
- **Persist AI usage in Postgres (`ai_requests`).** *Ticket, needs the owner's OK and a SQL file.*
  Today the per-user hourly and the global daily AI limits live in the server's memory
  (`apps/server/src/ai/ai-limits.service.ts`). A restart, a deploy or Cloud Run scaling to zero
  resets them, and every instance counts on its own (with two instances the real caps are up to
  double). A file on the container doesn't help: its disk is temporary and not shared. Keep the
  counts in the existing Supabase database instead, so every instance sees the same numbers and
  the owner can read and change the limits.
  The overview cache can stay in memory (losing it costs one extra Gemini call).

  Suggested schema (the owner runs it in the Supabase SQL Editor; don't commit the SQL):

  ```sql
  create table ai_requests (
    id            bigint generated always as identity primary key,
    user_id       uuid not null references users (id) on delete cascade,
    kind          text not null check (kind in ('overview', 'chat')),
    -- 'started' when the slot is taken; set to 'ok' or 'error' when Gemini answers.
    status        text not null default 'started' check (status in ('started', 'ok', 'error')),
    model         text,                -- the model that answered (shows when the fallback was used)
    input_tokens  integer,             -- optional, for cost reporting
    output_tokens integer,
    created_at    timestamptz not null default now()
  );
  -- Per-user hourly count: where user_id = $1 and created_at > now() - interval '1 hour'.
  create index ai_requests_user_time_idx on ai_requests (user_id, created_at desc);
  -- Global daily count and cost reports.
  create index ai_requests_time_idx on ai_requests (created_at);
  -- Same lock-down as the other tables: the server (table owner) is the only reader and writer.
  alter table ai_requests enable row level security;
  ```

  Controls:
  - **Per user:** keep `users.ai_hourly_limit` (null = the server default). Optionally add
    `users.ai_daily_limit integer check (ai_daily_limit >= 0)` for a per-user daily cap.
  - **Global:** the daily cap stays `AI_DAILY_LIMIT` in the server's env, or moves to a one-row
    `app_settings (key text primary key, value integer not null)` table so it can change without a
    deploy.
  - **Where the limits are checked:** insert the row only if the user is under the limit, in one
    step (e.g. `pg_advisory_xact_lock(hashtext(user_id::text))`, count, insert), so parallel requests can't both
    take the last slot.
  - **Decide:** whether a failed Gemini call still counts (today it does, because the slot is
    taken before the call).
  - **Retention:** delete rows older than ~30 days (a Supabase scheduled job, or on server start).
  - **Also:** set a hard quota and budget alert on the Gemini key itself, so a bug here can't run
    up a bill.
- **Review CORS and production defaults.** *Ticket; check once deployed (section 08).*
  How it works today (`apps/server/src/config/env.ts`, `apps/server/src/main.ts`):
  - `WEB_ORIGIN` is a comma-separated list of URLs. Unset in development it defaults to
    `http://localhost:8081`; in production (`NODE_ENV=production`, set in the Dockerfile) it is
    **required** and the server refuses to start without it.
  - `app.enableCors({ origin: [...] })` answers only requests whose `Origin` is exactly in that
    list. Credentials aren't enabled, because auth is a bearer token in a header, not a cookie.
  - With the Vercel rewrite (`/api/*` to Cloud Run) the browser sees one origin, so CORS isn't
    used at all in production. `WEB_ORIGIN` then only matters for the fallback (a separate
    `api.<domain>`) and for local development.
  - `helmet()` with its defaults, `Cache-Control: no-store` on every response, JSON bodies capped
    at 256 KB.

  To check (curl with different `Origin` headers, against the deployed API and locally):
  - a listed origin gets `Access-Control-Allow-Origin` echoed, and an unlisted one doesn't;
  - there is no `*` and no reflected arbitrary origin anywhere, and `Vary: Origin` is present;
  - a preflight (`OPTIONS`) works for the headers the web app sends (`Authorization`,
    `Content-Type`) and isn't blocked by the auth guard;
  - Vercel preview deployments have changing URLs: they work through the rewrite (same origin),
    but would be blocked if the web app called the API directly;
  - the server fails loudly when `WEB_ORIGIN` is missing or malformed in production;
  - a forgotten `NODE_ENV` falls back to `development` and `http://localhost:8081`: confirm Cloud
    Run sets `NODE_ENV=production` explicitly;
  - other defaults worth a second look: `AI_HOURLY_LIMIT=30`, `AI_DAILY_LIMIT=2000`,
    `LOG_LEVEL=info` (no tokens or headers in logs), the server listening on `0.0.0.0`, and
    whether Cloud Run's proxy needs `trust proxy` for client IPs (nothing uses IPs today).
- **Read-only or self-resetting `demo_solid`.** The public `demo_solid` login is shared by everyone. Either make
  it read-only (no add/delete), or reset its `user` transactions nightly (a Cloud Scheduler job
  calling a protected endpoint that runs the reset SQL from `08-deployment.md`).
- **Separate development database.** A second Supabase project for local development, so testing
  doesn't write to the production data. Create it with the schema from section 03 and whatever data the owner wants.
