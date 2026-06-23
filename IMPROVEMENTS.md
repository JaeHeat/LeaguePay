# LeaguePay — Improvements & Findings

## Launch-readiness cleanup (round 6)

A batch of finish-work items (others — flat squares fee, fake social-proof, real-Stripe wiring,
legal — were deferred to the Replit agent / counsel):

- **Require state at signup** — registration now requires a valid US state (validated via `geo.ts`),
  so the geo self-declared signal is always present. Added an **IP-geo hook** (`ipStateFromService`
  via ipinfo when `IPINFO_TOKEN` is set) wired into an async geo evaluation at all enforcement points.
- **Dropped the dormant betting schema** — removed `weeklyChallenges` + `userBetting*` tables, the
  tier-fee constants/helpers, the `autoSettleSideBets` function, and all betting imports/types. Net
  **−14 tsc errors** (the dead code carried some of the pre-existing ones); DB tables dropped.
- **Email-verification onboarding banner** — a global, app-wide banner prompts unverified users to
  verify (with resend), since verification gates withdrawals.
- **Observability sink is now real** — `captureError` forwards to **Sentry** via dynamic import when
  `SENTRY_DSN` is set and `@sentry/node` is installed (graceful no-op otherwise).
- **Perf** — the global leaderboard's per-user winnings loop → one grouped query (N+1 removed);
  `pollSleeperTrades` now fetches rosters/users/seasons **once per league** instead of per-trade/pick;
  the 10k-iteration Monte Carlo now **yields to the event loop** (and its only live caller is the
  guarded 6 AM job — the user-facing sim route was de-routed).
- **Broke up the league-detail mega-component** — extracted 5 inline components (VoteActions,
  LockCountdown, PendingMemberCard, MemberRow, LeagueDetailSkeleton) into `components/league-detail/`
  (~5037 → ~4515 lines), shrinking re-render scope.
- **Terms of Service + Privacy Policy rewritten** for the real product: Stripe-custody (no platform
  custody, not a bank/money-transmitter/escrow/sportsbook), state restrictions, dues/squares/marketplace,
  tax (1099-K via Stripe), 2FA/email-verify; removed all stale wagering/AI references. (Template —
  counsel review required.)
- **QoL** (guest payment-status lookup, "can't find your name → notify commissioner," onboarding
  popup de-confliction) — in progress.

## Custody model + geo-gating (round 5)

**Custody decision: Stripe holds all funds; LeaguePay takes no custody.** Dues flow as Stripe Connect
**destination charges** (buy-in → commissioner's connected account, 3.99% as the application fee), so
the platform never holds the pot — the posture that sidesteps money-transmitter licensing. Documented
in `REPLIT_HANDOFF.md` §0, which also flags the **in-app wallet as the open custody tension** (holding
`walletBalance` on our books *is* custody → migrate to Stripe Treasury or remove the held wallet).

**Geo-gating built** (`server/geo.ts`): restricted-state lists (fantasy = AZ/CT/DE/IA/LA/ME/MI/MT/VT/WA;
squares = superset + UT/HI), enforced server-side at **dues checkout** and **squares purchase** (403
`geo_restricted`), using the user's self-declared `state` + IP region from CDN headers. Added a
`users.state` column, a `GET /api/geo/eligibility` endpoint, and a **State selector on the profile**.
Verified: state=WA → blocked for both products; state=CA → allowed. *Open: back the IP resolver with a
real geo service (MaxMind/ipinfo) and require state at signup — see REPLIT_HANDOFF.md.*

**Replit handoff (`REPLIT_HANDOFF.md`).** Instructs the Replit agent on the custody decision, what's
done, `db:push`, reconnecting the Stripe/Resend connectors, and the prioritized path to launch (enable
real payouts after test-mode validation, finish geo enforcement, flat squares fee, legal read, tax
filing, drop dormant betting schema).

## Scope cut + tax + compliance research (round 4)

**Cut the wagering subsystem (regulatory risk).** Removed the peer-to-peer side-bet feature
entirely: the league "Bets & Games" tab + 5 betting components, all 14 server routes
(challenges/settle, betting tiers/preferences, sidebet leaderboards), and the side-bet
auto-settlement job. Rationale (see `COMPLIANCE.md`): P2P sports wagering for a fee is an
**unlicensed-sportsbook** function with **criminal** exposure (18 U.S.C. §1955 + Wire Act + state
bookmaking) — a *category change* from UIGEA-exempt fantasy, not an increment. The championship
pot-split negotiation (legitimate, about the real payout pool) was preserved (moved to the overview
tab). *Dormant follow-up: the empty betting schema tables + the now-unused `autoSettleSideBets`
function can be dropped — left in place to avoid a destabilizing cascade; no longer reachable.*

**De-routed the commodity tools** (playoff odds, draft lottery/randomizer, dynasty
valuation/portfolio, trade calculator, power rankings) — removed their routes from `App.tsx` and the
nav entry points. They're commodity features every Sleeper add-on gives free; cutting them focuses
the product on the dues→payout core + marketplace + profit tracker and shrinks the active surface.
Pages remain in the codebase, just unreachable.

**Tax / 1099-K.** New `GET /api/wallet/tax-summary` + a **Tax & 1099-K** card on the wallet (YTD gross
payouts, threshold status, W-9 nudge). Research corrected the premise: the federal 1099-K threshold
**reverted to >$20k AND >200 txns** (OBBBA 2025), but **24% backup withholding now applies from dollar
one without a valid TIN** — so collecting W-9/TIN before payout is the real requirement, and with
destination charges **the platform files the 1099-K**. Deliberately does **not** collect SSN/TIN
in-app (safety + liability) — Stripe Connect gathers it during onboarding.

**Compliance research (`COMPLIANCE.md`).** Sourced brief on state-by-state paid-fantasy legality
(block list mirrors LeagueSafe's 10 states), squares risk (pure chance — the 5% rake likely breaks
the social-gambling exemption; recommend flat fee + UT/HI block), the side-bet rationale, money
transmission, and 1099-K. Includes a recommended geo-gating posture (not yet implemented — it's the
input for that work).

## Trust / compliance layer (round 3) — the launch blockers

The real gate to taking money. All four pillars built and **verified end-to-end via API + browser**
(server boots, `vite build` green, `tsc` zero net-new errors).

- **Chargebacks / disputes + refunds.** New `disputes` table + webhook handlers for
  `charge.dispute.created/updated/closed`, `charge.refunded`, `payout.paid/failed`. On a chargeback:
  records it, marks the payment `disputed`, **alerts all admins**, and — critically — **freezes that
  user's withdrawals** while the dispute is open (verified: withdraw → 403 with an open dispute).
  Admin **Disputes** tab + an admin/platform **refund endpoint** (reverses member-paid status, Stripe
  refund gated behind `ENABLE_REAL_PAYOUTS`, audited).
- **Email verification.** New `emailVerified` + hashed-token fields; verification email on signup
  (non-blocking), `GET /api/auth/verify-email`, `POST /api/auth/resend-verification`. **Withdrawals
  are gated on a verified email.** Verified end-to-end (register → 403 `email_unverified` → verify →
  gate lifts). A **Security** panel on the profile surfaces status + resend.
- **2FA (TOTP).** Dependency-free RFC-6238 implementation (`server/totp.ts`). Enroll → confirm code →
  one-time recovery codes; disable with a code. **Step-up on every withdrawal** when 2FA is on
  (verified: withdraw blocked without a code, passes with a fresh code or a single-use recovery code).
  Profile Security panel has the full enable/disable UI; the payout flow prompts for the code.
- **Secret hygiene.** Central `sanitizeUser` / hardened `stripPasswordHash` strip `passwordHash`,
  reset/verification tokens, and TOTP secret/recovery codes from every user payload (verified: login
  response carries no `totpSecret`).
- **Observability.** `server/observability.ts` — one structured, **PII-redacted**, Sentry-ready
  capture point; wired into the global error handler + `unhandledRejection`/`uncaughtException`
  guards. 5xx responses no longer leak internal error text.

**Still open (next):** money-transmitter / escrow legal read; 1099-K / W-9 tax reporting; state
geo-gating for the wagering features (or cut them); real Stripe payouts validated in test mode.

## Feature & QoL pass (round 2)

Shipped on top of the security/hardening pass below. Server boots + `vite build` passes + `tsc`
introduced **zero net new errors** after each batch.

**Bug fixes**
- **Reminders actually send now.** `SmartReminders` / `BulkActions` callbacks only fired a toast and
  sent nothing — wired to the real per-member `/remind` endpoint (`league-detail.tsx`).
- **Bulk "Mark as Paid" reachable** (was dead code — `onMarkPaid` never passed). For cash/Venmo leagues.
- **Dashboard activity feed un-broken.** Two `/api/commissioner/activity-feed` registrations existed;
  the simpler one shadowed the richer one whose `{title, description, timestamp}` shape the client
  expects — removed the shadow so the feed renders real data.

**Dead-code removal**
- Removed fabricated landing testimonials → honest **trust-pillar** section (funds locked/auditable,
  fast transparent payouts, approve-to-pay-by-vote).
- Consolidated two playoff simulators: the nightly job now delegates to the real `simulation.ts`
  engine instead of a cruder duplicate that clobbered the same `team_probabilities` table.
- Dropped unused `player_values` / `pick_values` tables (dynasty tools use `shared/dynasty-values.ts`).

**New capabilities (the 3 strategic bets)**
- **ACH / e-check pay-in** (`us_bank_account`) on dues, season, and deposit checkouts — near-free vs
  ~3% card, matching LeagueSafe's free pay-in. ACH settles asynchronously, handled via new
  `checkout.session.async_payment_succeeded` / `async_payment_failed` webhook handling (a member is
  marked paid only once the debit clears). *(Requires ACH enabled on the Stripe account.)*
- **Non-Sleeper / manual leagues.** `sleeperId` is now nullable on leagues + members; `POST /api/leagues`
  accepts no-Sleeper leagues, and new `POST /api/leagues/:id/members` bulk-adds members (paste
  "Name, email"). An **Add Members** dialog on the league page surfaces it. All Sleeper-only endpoints
  now guard manual leagues with a clean 400.
- **Fastest/most-transparent-payout brand.** Real **Payout Tracker** on the wallet (Requested →
  Processing → Paid with real timestamps, ETA, and a Failed→refunded state) driven by actual
  withdrawal records, plus an "in progress" highlight, plus landing brand pillars. Replaced a fake
  time-inferred status.
- **Profit Tracker → trust ledger + growth loop.** "Verified" badges on LeaguePay-settled entries, a
  **Verified Ledger** card (verified winnings/dues/net, backed by real payments) on the public share
  view, and a stronger dual CTA ("Track free" + "Collect dues").
- **Dynasty/empire escrow surfaced.** The member "paid up" banner now shows "Paid through {year} · $X
  held in escrow" for multi-year dynasty leagues (the `paidYearsRemaining`/`escrowAmount` fields were
  never surfaced before).

---

# (original) Improvements & Findings

A prioritized audit of the codebase (security, money-handling, performance, frontend, product)
plus the fixes applied in this pass. Items marked **✅ Done** are implemented and the server was
verified to boot and serve after each batch. Items marked **🟡 Scaffolded** exist in code but are
gated off and cannot be validated without external credentials. Items marked **⬜ Recommended**
are not yet done.

---

## 0. The headline: the money loop was a mock, and the fee was wired backwards

This is the single most important finding and gates a real launch.

- **Payouts were simulated.** The withdraw route literally `// Simulate processing (in production, would call Stripe)` and flipped a DB row — no `stripe.transfers.create` / `payouts.create` anywhere. Money flowed *in* (dues, deposits, squares, marketplace) but no code path paid it *out*.
- **The platform fee was never taken.** The dues Checkout (`server/routes.ts`) had no `application_fee_amount` / `transfer_data.destination`. The advertised 3.99% was a receipt line-item + a DB number; 100% of every buy-in landed in LeaguePay's own Stripe balance.
- **Custody/licensing risk.** Pooling members' dues in the platform balance and promising to pay winners later is the pattern that triggers **money-transmitter licensing** in many US states.

**🟡 Scaffolded in this pass** (`server/payouts.ts`, gated by `ENABLE_REAL_PAYOUTS`, default **off**):
- Real Connect payout path (`sendStripePayout`) with a KYC/`payouts_enabled` gate and **refund-on-failure** (a failed payout re-credits the wallet so users never lose funds).
- **Destination-charge fee capture** on dues checkout: when enabled and the commissioner has a connected account, the buy-in lands in the *commissioner's* account and the 3.99% auto-captures as the application fee — the platform never holds the pot.

**⬜ Before turning `ENABLE_REAL_PAYOUTS` on, you MUST:**
1. Provision Stripe keys + Connect (Express) onboarding for every payee/commissioner.
2. Get a **money-transmitter / escrow legal read** (this is a go/no-go gate, not polish).
3. Validate end-to-end in **Stripe TEST mode** (test transfers/payouts) before going live.
4. Add **webhook handling for transfer/payout failure + reconciliation**, and a real **dispute/refund** flow (chargebacks are guaranteed with 12 strangers per league).

---

## 1. Money-handling bugs (Critical) — ✅ Done

`updateWalletBalance(userId, amount)` does an absolute `SET wallet_balance = amount`, but several
callers passed a **delta**, so a single transaction **overwrote the entire wallet**.

| Bug | Location | Effect | Status |
|---|---|---|---|
| Squares purchase passed `-totalCost` | `routes.ts` squares buy | $500 user buying $10 square → **−$10** | ✅ Fixed (atomic debit) |
| Squares win/reverse/refund passed the delta | `routes.ts`, `live-sports.ts` | winner balance overwritten with just the payout | ✅ Fixed (atomic credit) |
| Marketplace seller credit passed `sellerAmount` | `routes.ts` ×2, `webhookHandlers.ts` | seller's balance wiped to one sale's value | ✅ Fixed (atomic credit + idempotency guard) |
| Non-atomic read-check-write everywhere | withdraw, pay-with-wallet, payout jobs | concurrent debits → **double-spend** | ✅ Fixed (atomic) |

**Fix:** added `storage.adjustWalletBalance(userId, delta, { allowNegative })` — a single
`UPDATE … SET wallet_balance = wallet_balance + delta WHERE … AND wallet_balance + delta >= 0`
so concurrent callers cannot lose updates or double-spend; debits are rejected (returns `null`) if
they'd go negative. All money mutations were converted to it. Also removed phantom
`referenceId`/`referenceType` fields that didn't exist on the table (would have errored at insert).

---

## 2. Stripe webhook hardening — ✅ Done

- **Signature could be silently skipped** when the webhook secret was missing (`return` after the
  sync had already run) → a forged POST could mint wallet balance. **Now fails closed** (throws).
- **Handlers were not idempotent** → Stripe retries/replays double-credited wallets. Added a
  `processed_webhook_events` table + `markWebhookEventProcessed` (atomic `INSERT … ON CONFLICT DO
  NOTHING`); the handler claims each event id once and no-ops on duplicates. On handler failure the
  claim is **released** so Stripe's retry can reprocess.
- Marketplace seller-credit now guarded on `!claim.sellerPaidAt` and marks paid **before** crediting.

---

## 3. Authorization gaps — ✅ Done

- **IDOR on lottery mutations** (`/teams`, `/start`, `/complete`, `/reveal-state`, `/schedule`):
  these had no `isAuthenticated` middleware, so their ownership checks (which read `req.user`)
  never had `req.user` populated. Added `isAuthenticated` + `event.createdByUserId` ownership
  checks — anyone could otherwise rig draft-lottery outcomes.
- **IDOR on fantasy-stats / dynasty CRUD**: unauthenticated POST/PATCH/DELETE let anyone edit or
  delete any user's records. Added `assertProfileWritable` — claimed (logged-in) profiles may only
  be modified by their owner; guest profiles stay open (the intended no-signup design).
- **Mass-assignment on listing update** (`{ ...req.body }`): a seller could rewrite
  `price`/`sellerId`/`commissionerId`/`status`. Now Zod-whitelisted to editable fields only.
- **Session fixation**: login/register now call `req.session.regenerate()` before setting `userId`.
- **Withdraw rate limit**: added a strict per-IP `moneyMovementLimiter` (10/min) on top of the
  global limiter and the new atomic guard.

---

## 4. Performance — ✅ Partly done, ⬜ Partly recommended

- **Database indexes were entirely missing** (Drizzle `.references()` doesn't create one) — every
  `.where(eq(...))` was a full table scan. **✅ Added 49 indexes** in `shared/schema.ts` on all hot
  FKs + status/token columns and composite `(userId, createdAt)` / `(leagueId, status)` keys, and
  pushed them.
- **Scheduler re-entrancy**: the 30s live-score and 30-min payout/trade jobs could overrun their
  interval and pile up duplicate work. **✅ Added `isRunning` guards** to all of them.
- **Request logger** serialized the full JSON response body for every `/api` call (PII + CPU on the
  hot path). **✅ Now redacts** auth/user/wallet paths and truncates the rest.
- **⬜ N+1 / unbounded queries remain** (lower urgency now that indexes exist): the global
  leaderboard loops all users with a per-user query (`routes.ts`); `pollSleeperTrades` refetches
  rosters/users inside the per-trade loop; the daily Monte Carlo is `O(sims×weeks×teams²)` and runs
  synchronously on the main thread; wallet/notifications/audit queries have no `LIMIT`/pagination.
  *Recommended:* aggregate the leaderboard in one query; hoist Sleeper fetches out of inner loops;
  move the Monte Carlo to a worker thread; add cursor pagination to the long lists.
- **⬜ Client:** no list virtualization; `refetchOnWindowFocus: true` with short `gcTime` multiplies
  load. Route-level code splitting is already in place. *Recommended:* virtualize long lists, raise
  `gcTime`, disable focus-refetch on heavy pages.

---

## 5. Frontend / UX — ✅ Done in this pass (see git diff in `client/`)

- **Nested interactive elements** (`<Link><Button>` → invalid `<a><button>`, the wouter-v3 bug):
  ~76 sites converted to `<Button asChild><Link>…</Link></Button>`; internal `<a href>` switched to
  `<Link>` to stop full-page reloads.
- **Query error states**: the core pages (dashboard, marketplace, league-detail, wallet) treated a
  failed fetch the same as "no data" (an outage looked like data loss). Added `isError` + retry UI.
- **⬜ Remaining (recommended):** a few mega-components carry the app (`league-detail.tsx` ~5k lines,
  `dashboard.tsx`, `payment.tsx`) — extract/memoize; audit every payment/payout mutation button for
  `disabled={mutation.isPending}` (double-submit); centralize the duplicated nav config.

---

## 6. Product / monetization — ⬜ Recommended

- **Cut to the wedge.** The schema has 50+ tables including an entire **user-betting subsystem**
  unrelated to the core loop (and a regulatory liability). Dynasty valuation/portfolio, trade
  calculator, power rankings, draft lottery, playoff machine, AI recaps are commodity tools every
  Sleeper add-on gives away free. **Keep:** dues→payout + Sleeper sync + the **Marketplace** (real
  5% fee, the genuine moat vs LeagueSafe) + the **Profit Tracker** (`/year-in-review`) growth loop.
- **Trust-bar the landing page.** It leans on fabricated testimonials ("Mike R.", "Sarah K.") and
  social-proof counters seeded from `/api/stats/public` (reads 0 on day one). For a "route real
  money to strangers" product, fake proof is a *negative* signal — replace with concrete custody
  mechanics.
- **Defer Connect/KYC until first payout** to cut the biggest commissioner onboarding drop-off.
- **Exploit the growth loops**: per-member payment link (one commissioner → 12 payers) and the
  shareable profit-tracker PNG are the natural K-factor — instrument them and add hard "create your
  own league" CTAs on payment-success and the shared-recap view.

---

## How to run locally

```
cd LeaguePay
npm run dev      # → http://localhost:5000  (uses .env via Node --env-file)
```

Local Postgres 16, schema via `npm run db:push`. Stripe/Resend run through Replit connectors and
no-op locally (the server boots fine without them). `ENABLE_REAL_PAYOUTS` is **off**; see §0 before
ever enabling it.
