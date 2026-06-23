# LeaguePay — Launch Handoff & QA Plan

**Status:** Production-hardened, builds clean, runs locally. **One blocker before real money moves:
Stripe is not wired** (see §3). Everything else is implemented and verified.
**Goal:** ship-ready. This doc is the single place to (a) understand current state, (b) run a
pre-launch QA pass, and (c) know exactly what's still open.

**Companion docs:** `IMPROVEMENTS.md` (full 6-round engineering changelog) · `COMPLIANCE.md`
(legal/geo brief) · `REPLIT_HANDOFF.md` (Stripe-wiring instructions for the Replit agent).

---

## 1. What LeaguePay is

A fantasy-sports **league dues & payouts** platform. Commissioners collect real-money dues and pay
out winners; integrates **Sleeper** (and supports manual / non-Sleeper leagues). Also ships **Super
Bowl Squares**, a **marketplace** (leagues / orphan teams), and a free public **Profit Tracker**.

**Custody model (decided):** LeaguePay holds **no funds** — **Stripe** holds everything via Connect
destination charges. Dues settle into the commissioner's connected Stripe account; the wallet
*reflects* the user's Stripe balance. This sidesteps money-transmitter licensing.

## 2. What's done & verified (don't redo)

All verified by: clean `vite build`, `tsc` steady at ~97 pre-existing errors (esbuild ships
transpile-only; zero *new* errors introduced), server boots, and browser smoke-tests.

- **Money safety:** atomic wallet ledger (`adjustWalletBalance`), 49 DB indexes, webhook
  idempotency + fail-closed signature check, scheduler re-entrancy guards.
- **Security/trust:** IDOR + mass-assignment fixes, session regeneration, **email verification**
  (gates withdrawals), **2FA/TOTP** (step-up on withdrawal), secret hygiene, **chargeback/dispute**
  handling (admin queue + withdrawal freeze), centralized **PII-redacted error capture**
  (Sentry-ready).
- **Payments plumbing:** Stripe Connect **destination charges** + 3.99% fee capture (gated),
  **ACH/e-check** pay-in with async settlement, real-payout scaffold, the **wallet reflects Stripe's
  balance**.
- **Compliance:** **geo-gating** (paid fantasy blocked in 10 states; squares adds UT/HI), **state
  required at signup**, **tax/1099-K** visibility card (Stripe collects W-9/TIN, not us).
- **Product focus:** removed the peer-to-peer **side-bet/wagering subsystem** (unlicensed-sportsbook
  risk) and **de-routed commodity tools** (dynasty valuation/portfolio, trade calc, power rankings,
  playoff odds, draft lottery).
- **Polish:** 81 nested-anchor a11y fixes, query `isError` states, payout tracker, profit-tracker
  trust ledger, dynasty escrow surface, perf (N+1 + Sleeper-poll + Monte-Carlo), league-detail
  broken into sub-components, **Terms/Privacy rewritten**, onboarding QoL (email-verify banner,
  "can't find your name", guest payment lookup, de-conflicted popups).

## 3. ⚠️ The Stripe caveat — how to QA & launch around it

Stripe + Resend resolve credentials from **Replit connectors** that don't exist locally. Locally:
- The server **boots fine**; `initStripe()` logs `X_REPLIT_TOKEN not found` and continues.
- **`ENABLE_REAL_PAYOUTS=false`** (in `.env`) — so all real money paths are gated off. Deposits and
  pay-from-wallet fall back to the **local mirror** wallet; the wallet shows `source: "local"`.
- **Anything that calls Stripe will fail** if invoked: real dues checkout, deposits (checkout
  session), real payouts, the live Connect balance read. This is expected.

**QA without Stripe:** test every non-Stripe surface (auth, signup, leagues, members, geo, admin,
profit tracker, squares grid setup, marketplace browse, all UI/UX). For payment *flows*, verify the
**UI up to the Stripe redirect** (the "Pay" button, the identity step, fee display) — don't expect
the redirect to complete.

**To launch:** on Replit, attach the **Stripe + Resend connectors**, run `npm run db:push`, validate
real money in **Stripe TEST mode** (see `REPLIT_HANDOFF.md`), then flip `ENABLE_REAL_PAYOUTS=true`.
**Do not enable real payouts before test-mode validation.**

## 4. Pre-launch QA checklist

Run logged-out and logged-in. Test accounts (local DB): `test@local.dev` (unverified),
`verifytest@local.dev` (verified + 2FA on) — password `testpass123`.

### Auth & onboarding
- [ ] Register: **State selector is required** (submit without → error), password ≥ 8, confirm-match,
      Terms checkbox gates the button, caps-lock warning shows.
- [ ] Login, logout, forgot-password → reset-password (token flow), session persists on reload.
- [ ] **Email-verification banner** shows app-wide for unverified users; "Resend" works; verifying
      clears it.
- [ ] Profile → **Security**: enable 2FA (secret + code → recovery codes shown once), disable;
      change email; change password; State selector saves.
- [ ] Account export + delete.

### Leagues (Sleeper + manual)
- [ ] Create league from **Sleeper** import; create a **manual** league (no Sleeper).
- [ ] **Add Members** dialog (paste "Name, email"); dedup skips duplicates.
- [ ] Commissioner tools: **reminders actually send** (toast + per-member), **bulk Mark-Paid**,
      copy payment link, payout proposals + voting, transfer commissioner, announcements.
- [ ] Member "you're paid up / outstanding" banner; **multi-year escrow** line for dynasty.
- [ ] Sleeper-only features (playoff/lottery) correctly **404/guard** on manual leagues.

### Payments / wallet (UI only — no Stripe)
- [ ] `/pay/:id` identity step: member grid, **"Don't see your name? Notify commissioner"** opens
      the mailto dialog; **geo-restricted state → blocked** with a clear message.
- [ ] Fee breakdown, card-brand row, ACH option shown; "Pay" reaches the Stripe redirect.
- [ ] Wallet: balance card ("local" source), **Tax & 1099-K** card, **Payout Tracker** states,
      withdraw UI gates (email-unverified, 2FA code prompt, dispute-freeze).
- [ ] Payment-success + pending-success: receipt details, **guest "find this payment" lookup**,
      bookmark hint.

### Other surfaces
- [ ] **Squares**: create grid, the geo-gate blocks restricted states; the board renders.
- [ ] **Marketplace**: browse, filters, listing detail, sell-spot / list-league forms, claims.
- [ ] **Profit Tracker** (`/year-in-review`): guest + logged-in, add/edit entries, **Verified
      Ledger**, shareable recap card downloads, share view CTAs.
- [ ] **Admin** (`isAdmin` user): overview, revenue, users, leagues, **Disputes tab**, audit log,
      support tickets, refund a payment.
- [ ] **Landing**: trust pillars (no fake testimonials), LeagueSafe comparison, FAQ search, no
      stale "side bets / AI Jarvis" copy.
- [ ] **Terms** + **Privacy** read correctly (Stripe-custody, state restrictions, tax).

### Cross-cutting
- [ ] **Responsive / mobile** (≤ 380px): nav, payment flow, dashboard, wallet, dialogs.
- [ ] **Dark mode** toggle across pages.
- [ ] **Error states**: kill the API (or hit a bad ID) → pages show a retry card, not a blank/"data
      vanished" screen, on dashboard / marketplace / league-detail / wallet.
- [ ] **404** page; deep links / refresh on sub-routes.
- [ ] No console errors beyond the known pre-existing Radix `DialogTitle` a11y warnings.

## 5. Known issues / things to decide before launch

| Item | Status | Action |
|---|---|---|
| Stripe + Resend not wired | gated off locally | Replit connectors + test-mode (REPLIT_HANDOFF.md) |
| Money-transmitter / gambling **legal read** | open | Counsel sign-off (go/no-go) — COMPLIANCE.md |
| Geo IP enforcement | header + self-declared only | Add MaxMind/ipinfo (`IPINFO_TOKEN` hook exists) |
| Squares 5% rake | unchanged | COMPLIANCE.md recommends a **flat fee** (chance-game exemption) |
| Fabricated social-proof counters on landing | still present | Replace with real numbers or remove before launch |
| "Notify commissioner" | **mailto** fallback | No unauthenticated support endpoint exists; fine for v1 |
| ~97 pre-existing `tsc` errors | unchanged | Ships via esbuild (transpile-only); not launch-blocking |
| Radix `DialogContent` a11y warnings | pre-existing | Add `DialogTitle`/VisuallyHidden (cosmetic, a11y) |
| Observability sink | Sentry-ready, no DSN | `npm i @sentry/node` + set `SENTRY_DSN` in prod |
| Deferred | — | Mobile app, load/security test (post-launch) |

## 6. How to run

```bash
# Local (Windows) — Postgres 16 local, .env via Node --env-file
cd "C:\Users\jaehe\Tradingview AI\LeaguePay"
npm run dev            # → http://localhost:5000
npm run build          # production bundle (client + esbuild server)
npx vite build         # client-only build check
npx tsc --noEmit       # type-check (expect ~97 pre-existing)
```
- DB: local PostgreSQL 16, schema via `npm run db:push`.
- `reusePort` is guarded to Linux-only in `server/index.ts` (Windows ENOTSUP fix).
- On Replit: original `npm run dev` workflow; set `DATABASE_URL`, `SESSION_SECRET`, attach
  connectors; `ENABLE_REAL_PAYOUTS` defaults off.

## 7. Launch-day sequence (suggested)

1. Run the §4 QA checklist locally; fix any findings.
2. Deploy to Replit; attach Stripe + Resend connectors; `db:push`.
3. **Stripe TEST mode** end-to-end: dues destination charge + fee, ACH, a winner transfer, a
   withdrawal payout, a refund, a simulated dispute → confirm the disputes tab + freeze.
4. Replace fake landing stats; confirm Terms/Privacy reviewed by counsel.
5. Flip `ENABLE_REAL_PAYOUTS=true`; smoke-test one real low-value transaction.
6. Go live.
