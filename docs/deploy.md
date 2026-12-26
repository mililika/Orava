# Deployment (API on Google Cloud Run, web app on Vercel)

How the app gets from this repo to the internet, and the exact commands to rebuild the setup.

## Environments

| Branch    | Cloud Run service   | URL                                                            | Max instances | `AI_DAILY_LIMIT` |
| --------- | ------------------- | -------------------------------------------------------------- | ------------- | ---------------- |
| `staging` | `orava-api-staging` | `https://orava-api-staging-263854815290.europe-north1.run.app` | 1             | 200              |
| `main`    | `orava-api`         | `https://orava-api-263854815290.europe-north1.run.app`         | 2             | 2000 (default)   |

Both use the same Supabase database, the same secrets and the same runtime identity.
Both use `GEMINI_MODEL=gemini-3.5-flash-lite` and `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite`
(cheapest models that fit; change with `--update-env-vars`, no rebuild, try on staging first).

The AI limits count rows in the shared `ai_requests` table, so staging and production use up the
same daily counts, each against its own limit.

**Flow:** feature branch → PR into `staging` → merge deploys staging → test → PR `staging` →
`main` → merge deploys production.

`WEB_ORIGIN` (CORS allow-list) is the Vercel address of the same environment: production
`https://orava-theta.vercel.app,https://orava-mililikas-projects.vercel.app`, staging
`https://orava-git-staging-mililikas-projects.vercel.app`. The browser calls `/api` on its own
origin through Vercel's rewrite, so CORS is only a second line here. A comma inside the value
needs gcloud's `^|^` prefix: `--update-env-vars '^|^WEB_ORIGIN=https://a,https://b'`.

## How a deploy works (CD)

```
merge into staging/main
  └─ GitHub Actions: .github/workflows/ci.yml
       ├─ checks, docker        (must pass)
       └─ deploy
            1. server files changed since the last push? no → stop
            2. GitHub OIDC token ──► Google (Workload Identity Federation) ──► 1-hour login as github-deployer
            3. docker build + push  →  orava/<service>:<commit sha>
            4. gcloud run deploy    →  new revision, /api/health must pass, then traffic moves
```

- **Which service** comes from the branch name (`github.ref_name`).
- **Only the image changes** on a deploy. Env vars, secrets and scaling are set once per service
  (commands below) and kept.
- **"Server files"** = `apps/server`, `packages`, `package.json`, `package-lock.json`. A web-only
  change doesn't redeploy the API.
- **Manual redeploy:** Actions tab → CI → Run workflow → pick the branch. Always deploys.
- **Concurrency:** on `main`/`staging` a newer run waits for the running one (never cut off); on
  PRs it cancels it. Deploys of the same service never overlap.
- **A failed deploy** leaves the previous revision serving; the run turns red.

### Why no keys are stored (Workload Identity Federation)

GitHub signs a short-lived token saying which repo and branch the run belongs to. Google's
provider `github-orava` (pool `github`) accepts it only if `repository_id == 1457506315` (this
repo, by permanent ID) and the branch is `main` or `staging`. The token is exchanged for a 1-hour
login as `github-deployer`. PRs, forks and other branches can't deploy.

## The pieces

| Piece            | Name                                                  | Role                                                                                    |
| ---------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Project          | `gen-lang-client-0416495995` ("Orava Junction 2026")  | Holds everything below, plus the Gemini API key                                         |
| Region           | `europe-north1` (Finland)                             | Close to the Supabase database                                                          |
| Registry         | `orava` (Artifact Registry)                           | Images `orava-api` and `orava-api-staging`; keeps the newest 5 of each                  |
| Runtime identity | `orava-api@…`                                         | What the running API acts as; can only read the three secrets                           |
| Deploy identity  | `github-deployer@…`                                   | What GitHub acts as; can push images and deploy the two services, no more               |
| Identity pool    | `github` / provider `github-orava`                    | Lets GitHub Actions (this repo, main/staging) log in as `github-deployer`               |
| Secrets          | `database-url`, `gemini-api-key`, `demo-token-secret` | Injected as `DATABASE_URL`, `GEMINI_API_KEY` and `DEMO_TOKEN_SECRET` at container start |

Who may do what:

| Who                          | Role                           | On                                                    |
| ---------------------------- | ------------------------------ | ----------------------------------------------------- |
| GitHub (this repo, via pool) | `iam.workloadIdentityUser`     | `github-deployer`                                     |
| `github-deployer`            | `artifactregistry.writer`      | registry `orava`                                      |
| `github-deployer`            | `run.developer`                | `orava-api`, `orava-api-staging`                      |
| `github-deployer`            | `iam.serviceAccountUser`       | `orava-api` (to launch as it)                         |
| `orava-api`                  | `secretmanager.secretAccessor` | `database-url`, `gemini-api-key`, `demo-token-secret` |

Nothing secret is in the image, the repo or the workflow: `.dockerignore` excludes `.env` files,
and the deployer can't read secrets (Cloud Run reads them as the runtime identity).

## Commands

```bash
P=gen-lang-client-0416495995; N=263854815290; R=europe-north1
REG=$R-docker.pkg.dev/$P/orava
D=github-deployer@$P.iam.gserviceaccount.com
RT=orava-api@$P.iam.gserviceaccount.com
```

### One-time setup (already done)

```bash
gcloud config set project $P
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iamcredentials.googleapis.com

# Registry, with cleanup: keep the newest 5 per image, delete older ones after 1 day
gcloud artifacts repositories create orava --repository-format=docker --location=$R
cat > /tmp/cleanup.json <<'EOF'
[{"name":"keep-latest-5","action":{"type":"Keep"},"mostRecentVersions":{"packageNamePrefixes":["orava-api"],"keepCount":5}},
 {"name":"delete-older","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}}]
EOF
gcloud artifacts repositories set-cleanup-policies orava --location=$R --no-dry-run --policy=/tmp/cleanup.json

# Runtime identity + secrets (values are added separately, see below)
gcloud iam service-accounts create orava-api --display-name="Orava API runtime"
for s in database-url gemini-api-key demo-token-secret; do
  gcloud secrets create $s --replication-policy=automatic
  gcloud secrets add-iam-policy-binding $s --member="serviceAccount:$RT" \
    --role=roles/secretmanager.secretAccessor
done

# GitHub → Google trust (Workload Identity Federation)
gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc github-orava --location=global \
  --workload-identity-pool=github --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository_id == '1457506315' && assertion.ref in ['refs/heads/main', 'refs/heads/staging']"

# Deploy identity and its permissions
gcloud iam service-accounts create github-deployer --display-name="GitHub Actions deployer"
gcloud iam service-accounts add-iam-policy-binding $D --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository_id/1457506315"
gcloud artifacts repositories add-iam-policy-binding orava --location=$R \
  --role=roles/artifactregistry.writer --member="serviceAccount:$D"
gcloud iam service-accounts add-iam-policy-binding $RT --role=roles/iam.serviceAccountUser \
  --member="serviceAccount:$D"
for svc in orava-api orava-api-staging; do   # after the services exist
  gcloud run services add-iam-policy-binding $svc --region=$R --role=roles/run.developer \
    --member="serviceAccount:$D"
done
```

### Create a service (first deploy, by hand)

GitHub Actions can only deploy to a service that exists. Production was created like this;
staging the same with `orava-api-staging`, `--max-instances 1` and `AI_DAILY_LIMIT=200`.

```bash
gcloud run deploy orava-api --image $REG/orava-api:<tag> --region $R \
  --service-account $RT --allow-unauthenticated \
  --min-instances 0 --max-instances 2 \
  --set-secrets DATABASE_URL=database-url:latest,GEMINI_API_KEY=gemini-api-key:latest,DEMO_TOKEN_SECRET=demo-token-secret:latest \
  --set-env-vars NODE_ENV=production,SUPABASE_URL=https://<project-ref>.supabase.co,WEB_ORIGIN=<web app URL> \
  --startup-probe httpGet.path=/api/health
```

`--allow-unauthenticated` makes the URL public; login is enforced inside the API (Supabase access
token on every request). `WEB_ORIGIN` = the web app's URL(s), comma-separated.

A local build on a Mac needs `--platform linux/amd64` (Cloud Run runs x86) and is slow because
it's emulated; prefer the GitHub Actions build.

### Change config (no rebuild)

```bash
# Env var: creates a new revision with the same image
gcloud run services update orava-api --region $R --update-env-vars WEB_ORIGIN=https://…

# Secret: copy the value to the clipboard first, so it never shows on screen or in shell history
pbpaste | gcloud secrets versions add database-url --data-file=-
gcloud run services update orava-api --region $R   # new revision reads the new value
```

### Turn on the demo profiles (once)

`DEMO_TOKEN_SECRET` signs the demo visitors' tokens; without it the picker says the demo isn't
available. Changing it ends every open demo session. The `ai_requests` table must exist first
(`apps/server/sql/ai_requests.sql`).

```bash
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create demo-token-secret --replication-policy=automatic --data-file=-
gcloud secrets add-iam-policy-binding demo-token-secret --member="serviceAccount:$RT" --role=roles/secretmanager.secretAccessor
gcloud run services update orava-api-staging --region $R --update-secrets DEMO_TOKEN_SECRET=demo-token-secret:latest
gcloud run services update orava-api --region $R --update-secrets DEMO_TOKEN_SECRET=demo-token-secret:latest
```

### Check, inspect, roll back

```bash
URL=$(gcloud run services describe orava-api --region $R --format='value(status.url)')
curl $URL/api/health                                  # {"ok":true} = running and DB reachable
gcloud run services logs read orava-api --region $R --limit 50
gcloud run revisions list --service orava-api --region $R
gcloud run services update-traffic orava-api --region $R --to-revisions <revision>=100   # rollback
```

Rollback works for the last 5 images of each environment (older ones are cleaned up).

## Web app (Vercel)

One Vercel project, `orava`, built from `apps/web`. Vercel deploys it itself from GitHub (its own
GitHub app), separately from the API workflow above.

| Branch    | Vercel deployment | URL                                                       | `/api` goes to      |
| --------- | ----------------- | --------------------------------------------------------- | ------------------- |
| `main`    | Production        | `https://orava-theta.vercel.app`                          | `orava-api`         |
| `staging` | Preview           | `https://orava-git-staging-mililikas-projects.vercel.app` | `orava-api-staging` |

- **Only `main` and `staging` deploy** (`git.deploymentEnabled`): `"**": false` turns off every
  branch, and the two `true` rules win for those branches (Vercel: any matching `true` wins).
  Feature branches and PRs get no preview; test on staging.
- **One origin for the browser.** The app calls `/api/...` on its own address; Vercel forwards it
  to Cloud Run (`rewrites` in `apps/web/vercel.json`). So no CORS and no API URL in the bundle.
- **Which API:** a request on a production host (`orava-theta.vercel.app`, and the
  team alias `orava-mililikas-projects.vercel.app`) goes to production; every other host
  (staging, a deployment's own URL) goes to staging. A custom domain later needs its
  own production rule.
- **Build** (all in `apps/web/vercel.json`): `npm ci` at the repo root (its `postinstall` builds
  the shared packages), then `npm run build:checked` = Expo web export + the leak guard on the
  real bundle. Output `dist`.
- **Skipped build:** `ignoreCommand` compares with the last successful deployment of that branch
  (`VERCEL_GIT_PREVIOUS_SHA`); nothing changed in `apps/web`, `packages`, `scripts` or the root
  package files → no new deployment. Exit 0 = skip, anything else = build.
- **Staging is private** (Vercel Deployment Protection): only people logged in to the
  Vercel team can open it. Production is public.

Project settings (dashboard): Root Directory `apps/web`, Node.js 24.x, production branch `main`,
domain `orava-theta.vercel.app` (`orava.vercel.app` was taken). Environment variables, for Production and Preview (public values,
they end up in the bundle):

| Name                                   | Value                                      |
| -------------------------------------- | ------------------------------------------ |
| `EXPO_PUBLIC_SUPABASE_URL`             | `https://<project-ref>.supabase.co`        |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key (`sb_publishable_...`) |
| `EXPO_PUBLIC_CONTACT_EMAIL`            | optional, shown in the AI-limit popup      |

`EXPO_PUBLIC_API_URL` stays unset (same origin). Changing an env var needs a redeploy, since the
values are baked in at build time.

## Web and API versions can differ (version skew)

The web app (Vercel) and the API (Cloud Run) deploy separately, so for a while they run different
versions: a new web app usually goes live minutes before its API, and a browser tab opened before
a release keeps running the old web app against the new API for hours. Deploy order can't fix the
second case, so **every change must work with the previous version on the other side**:

- **Safe in one release:** adding a response field, adding an optional request field, adding an
  endpoint (the web app starts calling it in a later release). Contracts aren't `.strict()`, so
  zod drops fields it doesn't know.
- **Takes two releases** (expand, then contract): making a request field required (optional
  first), renaming or removing a response field (send both, switch the web app, then drop the
  old one), removing an endpoint (stop calling it first).

Before each `staging` → `main` PR, ask: would the old web app work with the new API, and the new
web app with the old API? If not, split the change. (Not chosen for now: making Vercel deploy
only after the API job, via a Deploy Hook called from `ci.yml`.)

## Costs

At near-zero traffic this is €0: Cloud Run scales to 0 and has a monthly free allowance; Workload
Identity Federation and service accounts are free; the first 6 secret versions and ~0.5 GB of
registry storage are free (the cleanup rule keeps it there); Vercel Hobby is free. Things that
cost money: Gemini, raising `--min-instances` above 0, and heavy traffic (capped by
`--max-instances`).

Cost guards, strongest first:

- **Spend cap** (Billing → Budgets & caps): €5/month on the project, enforced. Over the cap,
  Google pauses the project's paid services (the API goes offline, the Vercel site loads but `/api`
  fails) instead of billing more. Costs are recorded up to ~24 h late, so it can overshoot a
  little. Resets on the 1st of the month; can be lifted by hand.
- **Gemini prepaid credits** (AI Studio → Billing), auto-reload off: at €0 Gemini answers 402 and
  the app shows AI as unavailable. Top up there, not in the Cloud billing account.
- **App limits:** `AI_DAILY_LIMIT`, the per-user hourly AI limit, `--max-instances`.
- Budget e-mails at 50/80/100% only warn.

The Cloud billing account itself is postpay (charges the card after use); the cap is what stops
it.
