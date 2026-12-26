# Orava – a money coach for S-mobiili

Junction 2026, S-Bank challenge "Personal Economic Trainer".
Orava is a squirrel that lives on the S-mobiili home screen and shows, through its mood,
how your money is doing this month.

This repo is a clickable prototype with three screens:

- **Home**: account balance, money in/out this month, transactions by day, and a
  "New transaction" button.
- **New transaction**: expense or income, amount, category grid, optional description.
- **Money health**: Orava's verdict on the month and a 0–100 score (tap ⓘ to see how it's
  calculated), the one thing to do next, where the money went (each category against its usual),
  what stands out (findings with a chart), regular payments, and the next three months. Ask Orava
  is pinned to the bottom and can answer with a chart.

Orava's card on Home shows the month's verdict and the one thing to do next; tap it to open
Money health. Its mood follows the score, so it changes when a new transaction does.
The sign-in screen opens one of five demo profiles in one tap, or takes an email and password.
Demo profiles are read-only: what a visitor adds or deletes stays in their browser. There is no
built-in or generated data.

## Run it

You need **Node.js** (LTS, from nodejs.org) and **git**. That's all.

```bash
git clone https://github.com/mililika/Orava.git
cd Orava
npm install          # first time only: installs every workspace and builds packages/
```

Every command below runs from the repo root. Stop any of them with **Ctrl+C**.

| Command              | What it does                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `npm run web`        | Opens the app in your browser and rebuilds `packages/` when you change them.             |
| `npm start`          | Same, but opens Expo's dev menu first instead of the browser.                            |
| `npm run dev:server` | Runs the API (`apps/server`) with reload, plus the package watchers.                     |
| `npm run build`      | Builds `packages/core` and `packages/contracts` (`dist/`), then the web app and the API. |

### Run it locally (web app + API)

1. Copy `apps/server/.env.example` to `apps/server/.env` and set `DATABASE_URL` to the Supabase
   Postgres connection string and `SUPABASE_URL` to the project URL (see [Database](#database)).
   Copy `apps/web/.env.example` to `apps/web/.env` and set the Supabase URL and publishable key
   (used only for sign-in). Never commit `.env`.
2. Start the API: `npm run dev:server`. It listens on http://localhost:8080; check it with
   `curl localhost:8080/api/health` (→ `{"ok":true}`, or 503 if the database can't be reached). It refuses to start if a var in `.env`
   is missing or invalid, and names it.
3. In a second terminal, start the web app: `npm run web` (http://localhost:8081). Pick a
   demo profile (needs `DEMO_TOKEN_SECRET` in `apps/server/.env`, see `.env.example`). The web app calls the API at http://localhost:8080
   unless `EXPO_PUBLIC_API_URL` says otherwise.

`npm run docker:server` builds the API's Docker image and runs it with the same `.env` on port 8080.

While the app is running, the terminal also takes keys: **`w`** browser, **`r`** reload.
Saving a file reloads the app automatically, including files in `packages/`.

## Database

The data lives in a Supabase project's Postgres, and login is Supabase Auth. Only the API connects
to the database (Drizzle ORM + postgres.js, `apps/server/src/db/`); the web app never gets a
connection string or secret key. It uses the Supabase client only to sign in
(`apps/web/src/lib/auth.ts`) and sends the access token to our API, which verifies it.

- **Connection string:** Supabase dashboard → **Connect → Session pooler**, into `DATABASE_URL` in
  `apps/server/.env`. Local development uses the same database, so writes are real.
- **Schema:** documented in [`todo/03-database.md`](todo/03-database.md). The tables were created
  once in the Supabase SQL Editor; the repo has no migrations, and `src/db/schema.ts` only mirrors
  them for typed queries.

## Editor

Any editor works. VS Code and Cursor will offer the recommended extensions
(ESLint, Prettier, Expo Tools) when you open the repo, and format on save.

```bash
npm run lint          # ESLint
npm run format        # Prettier, rewrites files
npm run typecheck     # TypeScript check (every workspace)
```

## Where things are

npm workspaces: two apps and two shared packages.

```
apps/
  web/                          the Expo app (web only), @orava/web
    App.tsx                     app entry, phone-sized frame on web
    src/
      orava/
        Mascot.tsx              the squirrel in 4 moods (SVG + animations)
        moods.ts                mood colors (the names come from @orava/core)
        overview.ts             ← the month overview: from the API, else the built-in one
      data/
        categories.ts           category icons and tints (the names come from @orava/core)
      screens/
        MainScreen.tsx          tabs, added and hidden transactions
        HomeScreen.tsx          balance + transaction list
        AddTransactionScreen.tsx  new expense / income
        HealthScreen.tsx        Money health
        LoginScreen.tsx         sign-in: demo profiles, email and password
      components/               Orava's card, chat, charts, spending, lists, header, nav
      lib/                      API calls, sign-in, the AI limit events
      theme.ts                  S-mobiili colors, euro formatting
    public/                     index.html and the Public Sans font
  server/                       the NestJS API, @orava/server (everything under /api)
    src/
      main.ts                   bootstrap: prefix, helmet, CORS, body limit
      config/                   env schema (zod) and the typed AppConfig
      common/                   ZodValidationPipe, the ApiErrorBody exception filter
      health/                   GET /api/health (checks the database)
      db/                       Drizzle schema, connection pool, repositories
      transactions/             the account and adding transactions (deleting is browser-only)
      ai/                       ← Gemini: coach prompt, month overviews, the chat (SSE), limits
    Dockerfile                  multi-stage image, built from the repo root
packages/
  core/                         @orava/core: the Money health engine, pure TypeScript
    src/
      months.ts                 transactions → monthly totals per basket
      baskets.ts                which basket each category belongs to
      score.ts                  ← the 5-pillar Money health score
      logic.ts                  ← Orava's mood and sentence from the score
      health.ts                 ← everything Money health shows (buildHealth, reportForMonth)
      overview.ts               ← the overview's shape, and the built-in one without AI
      spending.ts               this month's totals, and each category against its usual
      charts.ts                 ← the charts the AI can pick from, built from real transactions
      recurring.ts              regular payments detection
      ahead.ts                  coming up: what the next 3 months leave to spend (keep aside / free)
      growth.ts                 idle money (the built-in overview and the chat)
      categories.ts             category names, money in/out, transaction types
      moods.ts                  mood names
      signature.ts              fingerprint of a month's data (overview cache key)
      format.ts                 euro formatting
      types.ts                  Transaction, Account, Mood, OravaState
      benchmarks.json           static aggregate data from the S-Bank dataset analysis
      benchmarks.ts             typed access to benchmarks.json
  contracts/                    @orava/contracts: the API's request/response shapes (zod)
todo/                           the post-hackathon plan
```

Both packages are compiled with `tsup` into `dist/` (ESM + CJS + types); the web app imports
them as `@orava/core` and `@orava/contracts`. `npm install` builds them once, and `npm run web`
keeps them rebuilding while you work.

### How data flows

```
transactions ──monthlyTotals()──▶ MonthTotals[] ──scoreOf()──▶ Score ──evaluateOrava()──▶ OravaState
 (lib/api.ts)                    (months.ts)      (score.ts)            (logic.ts)
                                         └── buildHealth() (health.ts) ──▶ HealthReport ──▶ HealthScreen
                                             (all in packages/core)
```

- **Want smarter moods or metrics?** Edit `packages/core/` only. Every file there is pure (no UI,
  network or storage), and the server will use the same code.
- **Where does the data come from?** After sign-in, `apps/web/src/lib/api.ts` loads the account
  (`GET /api/account`) from the server, which reads it from Postgres.
- **Want a new screen or card?** Add it under `apps/web/src/components/` and use the colors in `theme.ts`.

### Money health score and moods

The score (0–100) adds five pillars, measured over the last 3 months. Each anchor is cited
and checked against the whole dataset (`pillars` in `packages/core/src/benchmarks.json`):

| Pillar                 | Points | Full at          | Zero at | Why                                                                  |
| ---------------------- | ------ | ---------------- | ------- | -------------------------------------------------------------------- |
| Fixed costs            | 30     | ≤ 30% of income  | ≥ 60%   | 30% housing rule; > 40% overburdened (Eurostat); median customer 37% |
| Left over              | 20     | ≥ 20% of income  | ≤ 0%    | Classic savings target; Finns keep ~2–5%                             |
| Discretionary spending | 20     | ≤ 20% of income  | ≥ 30%   | 50/30/20 wants ceiling; median customer 20%                          |
| Piggy bank             | 20     | ≥ 2 months       | 0       | Finnish expert advice: 2 months of expenses                          |
| Never below zero       | 10     | 0 months dipping | 2       | Earliest sign of money stress                                        |

| Mood    | Score  | Share of customer-months |
| ------- | ------ | ------------------------ |
| Happy   | 85–100 | 25%                      |
| Okay    | 60–84  | 37%                      |
| Worried | 35–59  | 32%                      |
| Alert   | 0–34   | 6% (also: balance < 0)   |

Investment deposits count as left over.

**Spending accounts.** When the salary moves on to another bank and no rent is paid here, the
account is scored as a spending account (`variant: 'pocket'`): within what stays (35), never
below zero (25), cushion of 2 months of this account's spending (20), money at work (20, idle
money ≤ 2 months full, ≥ 12 months none). Same 0–100 scale and moods.

**Idle money** (everyone, `packages/core/src/growth.ts`): the lowest balance of the last 3 months above
a 2-month spending cushion. The built-in overview suggests moving it when nothing is more urgent; Ask Orava ("Is my money
working?") gives a 10-year comparison in today's euros: current account 0.37%, savings deposit
2.57% (Bank of Finland), world equities 3.5% after inflation (UBS Yearbook 2025), inflation 2.5%
(Statistics Finland).

### Orava's words come from Gemini (`apps/server/src/ai/`)

The Orava card on Home and the top of Money health show Gemini's read of the month: a headline, what
caused it, one action, 2 or 3 findings and a few questions to ask next. Gemini sees the whole state
(score, each category against its usual, the last 6 months of transactions, peers and Finnish
benchmarks). It never sends chart numbers: it picks a chart by id from a list, and
`packages/core/src/charts.ts` draws it from the real transactions, in the chat too. The server builds
that context from its own data and calls Gemini; the browser only sends a month and the chat messages,
and never sees the key or the prompt. Overviews are cached on the server per month, so a month is
only asked again when its transactions change. Only the newest 3 months get one (`OVERVIEW_MONTHS`);
older months show the built-in overview (`packages/core/src/overview.ts`), so stepping back doesn't use
AI requests. So does a month with changes that exist only in the browser (demo profiles). Ask Orava (the chat at the bottom of Money health)
streams its answers from the same context. Each signed-in user gets 30 AI requests an hour by
default (`users.ai_hourly_limit` overrides it). A demo visitor gets 15 a day
(`AI_DEMO_VISITOR_LIMIT`), and all demo visitors together 150 a day (`AI_DEMO_DAILY_LIMIT`). Every
request is a row in `ai_requests`, with its model and token counts; the limits count those rows. The model is Gemini 3.8 Flash; when it's rate-limited
or overloaded, the request goes to Gemini 3.5 Flash Lite instead. Set `GEMINI_API_KEY` in `apps/server/.env` (see
`.env.example`); without it, Orava uses the built-in overview and the chat input is grayed out with a
"No Gemini connection" warning (the same as when the AI limit is reached).

"Discretionary spending" = restaurants, fast food, lifestyle, entertainment, travel.
