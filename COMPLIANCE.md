# LeaguePay — Compliance & Geo-Gating Brief

**This is research, not legal advice.** Gambling and money-transmission law is state-specific,
fact-sensitive, and changes often. Engage gaming/fintech counsel before launch. Sources are linked
inline; where the law is uncertain it's flagged.

---

## 1. Paid season-long private fantasy (LeaguePay's core dues product)

Federal **UIGEA (2006)** exempts fantasy contests from its payment-processing ban *only if* prizes
are fixed/disclosed in advance (not based on entrant count) and outcomes reflect participants'
**skill**. **UIGEA does not preempt state gambling law** — each state applies its own
consideration + chance + prize test.

- **States that prohibit/materially restrict pay-to-play fantasy** (the operator-consensus list):
  **Arizona, Connecticut, Delaware, Iowa, Louisiana, Maine, Michigan, Montana, Vermont, Washington.**
  Montana has an express statute barring internet entry-fee fantasy. Sometimes added: FL, TN, AR.
- **The rake question is the single most important nuance.** Many states' **"social gambling" / no-rake
  exemption** legalizes a private contest *only if no operator profits from running it.* A pure
  pass-through dues collector sits inside the exemption; **the moment the platform takes a percentage
  cut of the prize pool, it can lose the exemption and look like a commercial operator.** → **Strongly
  prefer a flat, disclosed service/processing fee over a % of the pot.**

Sources: [robertreeveslaw](https://www.robertreeveslaw.com/blog/fantasy-football-legal-sports-gambling/),
[gamblingandthelaw](https://www.gamblingandthelaw.com/are-daily-fantasy-sports-legal/),
[velawood](https://velawood.com/why-playing-fantasy-sports-is-legal-for-the-most-part/),
[verrill-law](https://www.verrill-law.com/blog/isnt-fantasy-football-illegal-gambling/).

## 2. Incumbent benchmark — LeagueSafe

LeagueSafe (since 2008) **geo-blocks cash/prize leagues for users physically located in**:
**AZ, CT, DE, IA, LA, ME, MI, MT, VT, WA** (10 states) + **Ontario, Canada**. It gates on
**physical location**, not just billing address.
Source: [LeagueSafe official rules](https://help.leaguesafe.com/hc/en-us/articles/28464345347085-Football-Guys-Home-Leagues-Official-Rules)
*(verify the live page before hard-coding — it couldn't be fetched verbatim).*

## 3. Super Bowl Squares for money — riskier than fantasy

Squares is **pure chance** (random number assignment) → no skill defense, no UIGEA fantasy exemption.
It relies entirely on the **social-gambling carve-out (private, no organizer profit, low stakes).**
**A platform taking a 5% rake is the worst case** — organizer profit likely breaks the only exemption
it has. Hard caps exist even where allowed (e.g., WA: one board, max $1/square). Most restrictive:
**Utah, Hawaii** (near-total bans), plus CT, WA.
→ **Recommendation: drop the squares rake to a flat fee or zero, cap pool size, and gate squares at
least as tightly as fantasy (superset + UT, HI).**
Sources: [littler](https://www.littler.com/news-analysis/asap/what-issues-do-super-bowl-squares-present-workplace),
[playfootballsquares](https://playfootballsquares.com/are-football-squares-illegal/).

## 4. Peer-to-peer side-bets — REMOVED (correct)

A spread/over-under/money-line wager between two members, with the platform taking a fee, is
functionally **bookmaking**. No skill exemption, no social-pool framing. Taking a cut = vigorish →
exposure under the federal **Illegal Gambling Business Act (18 U.S.C. §1955)** and **Wire Act**, plus
state bookmaking statutes — **criminal**, not just regulatory. This converts LeaguePay from a
UIGEA-exempt fantasy/escrow business into an **unlicensed sportsbook**. **It is a category change in
risk, not an increment.** → **Eliminated, not gated.** (Done — see the scope cut.)
Sources: [swlaw](https://www.swlaw.com/publication/event-contracts-versus-sportsbooks-charting-the-legal-divide-in-u-s-gambling-law/),
[Stateline (Kalshi/Polymarket enforcement)](https://stateline.org/2026/03/06/kalshi-and-polymarket-are-skirting-laws-on-sports-betting-states-say/).

## 5. Money transmission / holding the pot

Pooling dues and paying winners later can trigger **state money-transmitter licensing**. Mitigations:
**don't take custody** — use **Stripe Connect destination charges / separate charges + transfers** so
funds settle into the connected account and Stripe (the licensed party) holds them; **segregate
funds**; the **"agent of the payee"** pass-through theory may exempt you but is state-specific. *This
section most needs bespoke counsel.* Sources: [Stripe Connect charges](https://docs.stripe.com/connect/charges).

## 6. 1099-K / tax reporting (2025/2026) — **premise correction**

The scheduled phase-down to a **$600** threshold was **REPEALED** by the **One Big Beautiful Bill
(OBBBA, 2025)**. Current federal 1099-K threshold (2025+): **> $20,000 gross AND > 200 transactions**
(reverted to pre-2021). Catches:
1. **Several states keep a $600 threshold** regardless of count → you'll issue forms there anyway.
2. **Backup withholding has NO threshold (2025+)** — without a valid TIN, the payer must **withhold
   24% from the first dollar.** → **collecting a W-9/TIN before any payout is essential.**
- **With destination charges (platform controls pricing), the PLATFORM files the 1099-K** to connected
  accounts (not Stripe).
Sources: [IRS OBBBA FAQ](https://www.irs.gov/newsroom/irs-issues-faqs-on-form-1099-k-threshold-under-the-one-big-beautiful-bill-dollar-limit-reverts-to-20000),
[Stripe Connect tax reporting](https://docs.stripe.com/connect/tax-reporting).

**What LeaguePay built (round 4):** a `GET /api/wallet/tax-summary` endpoint + a **Tax & 1099-K** card
on the wallet showing YTD gross payouts, threshold status (federal $20k/200 + state $600 flag), and a
W-9 nudge. It deliberately **does NOT collect SSN/TIN in-app** — that's gathered by Stripe Connect
onboarding (which also enforces backup withholding). This is visibility + the correct gating posture,
not a tax engine.

---

## Recommended geo-gating posture (opinionated)

- **(a) Paid fantasy dues — block:** **AZ, CT, DE, IA, LA, ME, MI, MT, VT, WA** (mirror LeagueSafe).
  Consider a soft-review tier for FL/TN/AR. **Prefer a flat service fee over a % rake** to keep the
  no-rake exemption.
- **(b) Squares for money — block a SUPERSET:** all of the above **+ Utah + Hawaii**; drop the rake to
  a flat fee or zero and cap pool size.
- **(c) P2P side-bets:** eliminated (done).
- **Implementation:** gate on **both IP geolocation (at signup) AND billing/card state (at payment)** —
  block if *either* resolves to a restricted state; store the determination; re-check at each
  money-movement event; **collect W-9/TIN (via Stripe Connect) before any payout** to avoid 24% backup
  withholding. (Not yet implemented — this brief is the input for that work.)
