# LeaguePay — Deploy via GitHub + Railway (no Replit)

This is the host-agnostic deploy path. The app no longer depends on Replit to run: the Stripe and
email clients read standard env vars (`STRIPE_SECRET_KEY`, `RESEND_API_KEY`, ...) and only fall back
to Replit connectors when those aren't set. Day-to-day flow is **push to GitHub `main` → Railway
auto-deploys**.

> Companion docs: `.env.example` (every env var) · `LAUNCH_HANDOFF.md` (QA checklist + known issues)
> · `REPLIT_HANDOFF.md` (the Stripe-activation *steps* — still valid; just do them on Railway).

---

## What's already wired (in the repo)

- **Replit-free credentials** — `server/stripeClient.ts` + `server/email.ts` are env-var-first.
- **`Dockerfile`** — multi-stage (full-deps build → slim prod runtime). Verified: builds, boots,
  serves the SPA + API against a real DB.
- **`railway.json`** — tells Railway to build from the Dockerfile, start `node dist/index.cjs`,
  and health-check `/healthz`.
- **`/healthz`** — DB-independent liveness endpoint (in `server/index.ts`).
- **`.github/workflows/ci.yml`** — builds on every push/PR (deploy is Railway's job, not CI's).
- **`.env.example`** — the complete env-var surface.

## Division of labor

**Done in code (me):** everything above. **Yours (account/secret/click actions I can't do):**
create the Railway account, create the Stripe + Resend accounts/keys, paste secrets into Railway,
and click Deploy. Steps below.

---

## One-time setup

### 1. Get the code on GitHub
The repo is `github.com/JaeHeat/LeaguePay`. This session's work lands via a PR — **merge it to `main`**
so Railway builds the hardened version (not the original `Push LeaguePay project from Replit` commit).

### 2. Create the Railway project
1. Go to **railway.app** → sign in with GitHub → **New Project → Deploy from GitHub repo** → pick
   `LeaguePay`. Railway detects the `Dockerfile` + `railway.json` automatically.
2. **Add Postgres**: in the project, **New → Database → Add PostgreSQL**.

### 3. Set environment variables
In the LeaguePay service → **Variables**, add (see `.env.example` for the full list):

| Variable | Value |
|---|---|
| `DATABASE_URL` | reference the Postgres plugin: `${{Postgres.DATABASE_URL}}` |
| `SESSION_SECRET` | a long random string (`openssl rand -base64 48`) |
| `NODE_ENV` | `production` |
| `ENABLE_REAL_PAYOUTS` | `false` (until Stripe test-mode validation passes) |
| `STRIPE_SECRET_KEY` / `STRIPE_PUBLISHABLE_KEY` | from Stripe (test keys first) |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | from Resend |

`PORT` is injected by Railway — don't set it. Stripe/Resend can be added later; the app boots without
them (those features stay dark).

### 4. Create the database schema
The schema is applied with Drizzle's `db:push` (no SQL migration files). Run it **once** (and after
any schema change) against the Railway DB. Easiest path — Railway CLI from your machine:

```bash
npm i -g @railway/cli
railway login
railway link            # pick the LeaguePay project
railway run npm run db:push   # runs locally, targets Railway's DATABASE_URL
```

(Alternatively run `npm run db:push` anywhere with `DATABASE_URL` set to the Railway Postgres URL.)

### 5. Deploy
Railway builds + deploys on project creation and on every push to `main` thereafter. Watch the
**Deployments** log; when green, open the generated URL → you should hit the landing page, and
`/healthz` should return `{"status":"ok"}`.

### 6. Custom domain (optional)
Service → **Settings → Networking → Custom Domain** → add yours → set the CNAME at your registrar.

---

## Day-to-day

- **Ship a change:** `git push` to `main` → Railway auto-builds + deploys. CI builds in parallel as a
  safety net.
- **Roll back:** Railway **Deployments** → pick a previous green deploy → **Redeploy**.
- **Logs / shell:** Railway service → **Deployments → View Logs**, or the CLI `railway logs`.

## Activating real payments (still the one open task — now on Railway)

Hosting is solved; **moving real money is the separate, still-pending task.** The steps in
`REPLIT_HANDOFF.md` are host-agnostic — apply them on Railway instead of Replit:
1. Real **Stripe** account + **Connect** enabled; set live/test keys in Railway Variables.
2. The **Stripe webhook** (`/api/stripe/webhook`) **self-registers** on boot when `PUBLIC_URL`
   (or Railway's `RAILWAY_PUBLIC_DOMAIN`) is set — the managed-sync layer creates the endpoint with
   Stripe and stores its signing secret. Set `PUBLIC_URL` to your deployed URL. Webhooks **fail
   closed** until that secret exists (by design — no unverified payload is ever processed).
3. Validate end-to-end in **Stripe TEST mode** (dues destination charge + fee, ACH, a payout, a
   refund, a simulated dispute).
4. Only then flip `ENABLE_REAL_PAYOUTS=true` and smoke-test one low-value live transaction.

## Other hosts
The `Dockerfile` is portable. **Render:** New → Web Service → from repo → Docker → add a Postgres →
same env vars → set health check path `/healthz`. **Fly.io:** `fly launch` (it'll use the Dockerfile)
→ `fly postgres create` + `fly postgres attach` → `fly secrets set ...` → `fly deploy`.
