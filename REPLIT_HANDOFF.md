# LeaguePay — Handoff for the Replit Agent

This project was cloned from Replit and hardened locally across four work sessions. This doc tells you
(the Replit agent) **the custody decision, what's already done, and the specific work left to take it
live.** Read `IMPROVEMENTS.md` (engineering changelog) and `COMPLIANCE.md` (legal/geo brief) alongside
this.

---

## 0. CUSTODY DECISION — read first

**LeaguePay does NOT hold user funds. Stripe holds all funds via Stripe Connect destination charges.**

- Every dues payment must be a **destination charge**: the buy-in settles directly into the
  **commissioner's connected Stripe account**, and LeaguePay's 3.99% is taken as the
  `application_fee_amount`. The platform balance never holds the pot.
- This is the posture that **sidesteps state money-transmitter licensing** (we're not transmitting
  money — Stripe is). It's already scaffolded: `server/routes.ts` adds `application_fee_amount` +
  `transfer_data.destination` when a connected account exists (gated by `ENABLE_REAL_PAYOUTS`).
- **The WALLET now REFLECTS Stripe, it does not custody funds.** `GET /api/wallet` reads the user's
  live **Stripe Connect balance** (`stripe.balance.retrieve({ stripeAccount })` via
  `getConnectBalance` in `server/payouts.ts`) and returns `{ balance, available, pending, source:
  "stripe" }` when real money is on + the account is connected; otherwise it returns the local mirror
  (`source: "local"`) for dev. The wallet UI shows "Held securely by Stripe" + available/pending. The
  **custodial actions are disabled under real money**: `POST /api/wallet/deposit` and
  `pay-with-wallet` return 400 when `ENABLE_REAL_PAYOUTS` is on (you don't top up or pay from a
  payout balance — buy-ins are paid directly via card/ACH destination charge; winnings settle into
  the Stripe account and are withdrawn to bank). **Remaining action:** confirm winnings are paid as
  Stripe **transfers** to the winner's connected account (so they appear in the reflected balance),
  and that "withdraw" creates a Stripe **payout** from that account — wire/verify in test mode.

---

## 1. What's already done (don't redo)

- **Money-bug fixes + atomic wallet ledger** (`adjustWalletBalance`), **49 DB indexes**, **webhook
  idempotency + fail-closed signature check** (`processed_webhook_events` table), **authz fixes**
  (IDOR, mass-assignment, session regeneration), **scheduler re-entrancy guards**, **PII-redacted
  error capture** (`server/observability.ts`).
- **ACH/e-check pay-in** (`us_bank_account`) with async-settlement webhooks.
- **Non-Sleeper manual leagues** (nullable `sleeperId`, `POST /api/leagues/:id/members`).
- **Trust/compliance layer**: chargeback/dispute handling (`disputes` table, admin queue, withdrawal
  freeze while a dispute is open), **email verification** (gates withdrawals), **2FA/TOTP**
  (`server/totp.ts`, step-up on withdrawal), secret hygiene (`sanitizeUser`).
- **Scope cut**: removed the **peer-to-peer side-bet subsystem** (it's an unlicensed-sportsbook
  function — criminal exposure; see COMPLIANCE.md) and **de-routed commodity tools** (dynasty
  valuation/portfolio, trade calc, power rankings, playoff odds, draft lottery).
- **Tax**: `GET /api/wallet/tax-summary` + a wallet card (no in-app SSN/TIN collection — Stripe Connect
  gathers it).
- **Geo-gating**: `server/geo.ts` blocks restricted states at dues checkout + squares purchase;
  `GET /api/geo/eligibility`; a State selector on the profile.

## 2. Database — run this first

New columns/tables were added locally. On Replit, after pulling, run:

```bash
npm run db:push
```

This creates/updates: `users.state`, `users.emailVerified` + verification-token cols,
`users.totpSecret/totpEnabled/totpRecoveryCodes`, `disputes`, `processed_webhook_events`, the 49
indexes, and makes `leagues.sleeperId` / `members.sleeperId` nullable. The dropped `player_values` /
`pick_values` tables and the betting tables are noted below.

## 3. Reconnect the Replit integrations

The Stripe + Resend (email) clients read credentials from Replit connectors
(`REPLIT_CONNECTORS_HOSTNAME` / `REPL_IDENTITY`) — these only exist on Replit. Locally they no-op
(the server boots fine; payments/emails are inert). On Replit, ensure the **Stripe** and **Resend**
connectors are attached so `server/stripeClient.ts` and `server/email.ts` resolve.

## 4. Open work to go live (in priority order)

1. **Honor the custody decision (§0).** Make destination charges the *only* dues flow; resolve the
   wallet-custody tension (migrate to Stripe Treasury or remove the held wallet). This is the gate.
2. **Enable real payouts — carefully.** Provision Connect Express onboarding for commissioners/winners,
   validate transfers + payouts in **Stripe TEST mode**, add reconciliation for `payout.paid/failed`
   (handlers already stubbed in `webhookHandlers.ts`), then set `ENABLE_REAL_PAYOUTS=true`. Never flip
   it before test-mode validation.
3. **Money-transmitter / escrow legal read.** Even with Stripe custody, get counsel to confirm the
   destination-charge + "agent of the payee" posture for your states. (COMPLIANCE.md §5.)
4. **Finish geo-gating enforcement.** `server/geo.ts#ipRegionFromHeaders` currently reads CDN region
   headers (works behind Cloudflare/Vercel) — back it with a real IP-geo lookup (**MaxMind GeoLite2**
   or **ipinfo/ipgeolocation API**) for reliable IP-level blocking, and **require `state` at signup**
   so the self-declared signal is always present. Block list lives in `server/geo.ts`
   (`FANTASY_RESTRICTED_STATES` = AZ/CT/DE/IA/LA/ME/MI/MT/VT/WA; squares adds UT/HI).
5. **Switch the Squares fee to a flat fee (or $0).** Per COMPLIANCE.md §3, a percentage rake on a
   pure-chance pool likely breaks the social-gambling exemption. Change `SQUARES_FEE_PERCENT` handling
   to a small flat platform fee, and cap pool size.
6. **Tax filing.** With destination charges *you* (not Stripe) file the 1099-K. Enable Stripe Connect
   tax reporting + W-9/TIN collection during onboarding (no in-app SSN forms). Note the 2025 OBBBA
   threshold reverted to **>$20k AND >200 txns** federally, but **24% backup withholding applies from
   $1 without a valid TIN** — so TIN-before-payout is mandatory. (COMPLIANCE.md §6.)
7. **Add email verification + 2FA + state to the registration flow UI** (backends are done; only the
   profile surfaces them today). Require email-verify before first payout (already enforced
   server-side).
8. **Add email-verification deliverability** — register hits `issueEmailVerification`; confirm the
   Resend connector sends and the verify link domain is correct in production.
9. **(Cleanup) Drop the dormant betting schema.** The betting tables (`weeklyChallenges` betting
   columns, `userBettingPreferences/Volume/Stats`) and the unused `autoSettleSideBets` function are
   no longer reachable — safe to remove + `db:push` when convenient.

## 5. How to run

- **Local (Windows):** `npm run dev` → http://localhost:5000 (uses `.env` via `--env-file`; local
  Postgres 16). `reusePort` is guarded to Linux-only in `server/index.ts`.
- **Replit:** the original `npm run dev` workflow; ensure `DATABASE_URL`, `SESSION_SECRET`, and the
  connectors are set. `ENABLE_REAL_PAYOUTS` defaults off.

## 6. Reference

- `IMPROVEMENTS.md` — full engineering changelog (4 rounds).
- `COMPLIANCE.md` — sourced legal brief + recommended geo-gating posture.
- Test accounts (local DB): `test@local.dev`, `verifytest@local.dev` (email-verified + 2FA on) —
  password `testpass123`.
