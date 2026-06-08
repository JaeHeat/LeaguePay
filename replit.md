# LeaguePay

## Overview
LeaguePay is a fantasy sports payment platform designed to automate and simplify the management of league dues and payouts for commissioners. It integrates with the Sleeper API to streamline financial operations within fantasy leagues. The platform aims to create a transparent and comprehensive financial ecosystem for fantasy sports, supporting various league formats, including advanced features for dynasty leagues. Its core capabilities include automated fee collection, prize distribution, multi-year tracking, and robust commissioner tools.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Core Functionality
LeaguePay integrates with the Sleeper API for all league-related data, enabling automated payment tracking and payouts. It supports flexible payout structures, multi-year tracking for dynasty leagues, and comprehensive commissioner tools with audit trails and configurable payout approvals. Key features include a user wallet system, a "My Dues" dashboard, and a guided payment onboarding process.

The platform also includes advanced features such as a Draft Pick Trade Tracker, Hall of Fame & Leaderboards, Multi-Currency Support, Weekly Challenges/Side Bets, Championship Pot Split negotiations, Super Bowl Squares management, Playoff Probability Machine, Draft Lottery System, Dynasty Team Valuation Tool, Dynasty Portfolio, League Power Rankings, and a Trade Calculator. A Marketplace feature facilitates listing and claiming new leagues, open spots, and orphan teams with application management.

### Technical Stack
The frontend is built with React, TypeScript, Vite, Wouter, TanStack React Query, shadcn/ui, and Tailwind CSS. The backend uses Node.js with Express and TypeScript, exposing a RESTful API. PostgreSQL is used as the database, managed with Drizzle ORM. Authentication is handled via custom email/password authentication using bcrypt for password hashing.

### System Design
Security is enforced with Helmet for HTTP headers, rate limiting on authentication endpoints, and generic error messages to prevent data leakage. Session security utilizes httpOnly and secure cookies with a PostgreSQL session store. Performance is optimized through code splitting for client-side rendering, gzip/brotli compression for server responses, database indexing, and data caching using TanStack Query.

The system incorporates an admin panel for platform oversight, revenue tracking, user/league management, support ticket management, and an audit log. Background jobs handle automated tasks such as payment deadline checks, abandoned checkout recovery, auto-reminders, trade enforcement, and auto-payout scheduling.

### Dynasty Team P&L Tracker
New section within the Fantasy Profit Tracker (`/year-in-review`) — a dedicated tab for dynasty team investments:
- **Data model**: `dynasty_investments` table (id, profileId, leagueName, platform, yearJoined, entryFeeCents, annualDuesCents, yearsHeld, salePriceCents, estCurrentValueCents, status, notes)
- **P&L calculation**: Total Invested = entry cost + (annual dues × years held); Net P&L = sale price or est. value − total invested; ROI %
- **Two statuses**: Active (still holding, shows paper gains using est. value) and Sold (shows realized P&L)
- **Tab switcher**: "Season P&L" (existing) and "Dynasty P&L" (new) tabs below the all-time summary stats
- **Investment cards**: Shows league/team name, platform, years held, cost breakdown grid, net P&L badge, ROI %, and quick-action buttons (Edit, Mark as Sold/Active, Remove)
- **Summary stats row**: Total Invested, Realized P&L (sold only), Paper Gains (active with est. value), Overall ROI
- **CRUD API**: GET/POST/PATCH/DELETE `/api/fantasy-stats/dynasty?profileId=xxx` — works for both auth and guest profiles
- **Explainer card**: Inline note clarifying how each metric is computed

### Round 13 QoL Features (Fresh-Eyes Audit — Final Launch Polish)
- **Auth — autofocus + Caps Lock + Terms checkbox**: Email field auto-focuses in login mode; First Name auto-focuses in register mode; live "Caps Lock is on" warning shows under password field while typing; required Terms of Service / Privacy Policy checkbox added to register form (button disabled until checked, also enforced in submit handler with toast)
- **Reset password — autofocus + dynamic disabled reason**: New password field auto-focuses on load; helper text under submit button explains exactly why it's disabled ("Enter a new password" / "Password must be at least 8 characters" / "Confirm your new password" / "Passwords don't match")
- **Dashboard — always-visible search + sort dropdown**: Removed the 4-leagues gate so search input and Sort dropdown are always visible (disabled when 0 leagues); Sort options: Most urgent first, Name (A–Z), Buy-in High to Low, Buy-in Low to High
- **Payment page — card brand row + safe-to-leave reassurance**: Six-pill row (VISA / MASTERCARD / AMEX / DISCOVER / APPLE PAY / GOOGLE PAY) below Pay button; "Safe to close this page — your spot won't be charged until you complete checkout" reassurance text added
- **Marketplace — Save Search**: localStorage-persisted saved searches (key `lp_saved_searches`, max 10); "Save this search" button appears when filters are active; saved-search chips with clearly separated Apply / Remove buttons (proper a11y, no nested interactive elements)
- **Profile — Completion meter**: New card above Personal Info showing progress bar + 4 checks (Profile photo / Full name / Sleeper account linked / Stripe payouts enabled); auto-hides when profile is 100% complete
- **Pending success — receipt parity**: Print Receipt and Email Me a Copy buttons added to match payment-success page (mailto: prefilled with league name and view link)

### Round 12 QoL Features (Fresh-Eyes Audit — Final Launch Polish)
- **Landing — "How It Works" section**: New 4-step visual walkthrough (Create League → Share Link → Members Pay → Winners Get Paid) inserted between the hero visual and Social Proof Stats — the single biggest conversion trust signal missing from the landing page
- **Payment page — IdentityStep "all paid" empty state**: When every member has already paid, the identity step now shows a friendly green "Everyone's Paid Up!" card with a "I'm New to This League" escape hatch and a dashboard return link instead of an empty member grid
- **Payment success — register CTA pre-fills sign-up form**: The "Create Free Account" button on the payment success page now links to `/auth?mode=register` so guests land directly on the registration form (Round 11 fixed other CTAs but missed this high-conversion moment)
- **Wallet — withdrawal minimum shown**: Withdraw dialog now shows "Minimum withdrawal: $1.00" next to the Available balance hint — removes guesswork for first-time withdrawers
- **What's New v12**: Dialog updated with all Round 12 features; localStorage version key bumped to `v12`

### Round 11 QoL Features (Fresh-Eyes Audit — Final Launch Polish)
- **Register pre-selection**: All "Get Started Free" CTAs on landing page now link to `/auth?mode=register` — auth page reads the param and defaults to sign-up form immediately, removing a friction step
- **Leaderboard guest preview**: Instead of a blank "please log in" card, non-authenticated users see a blurred 3-column leaderboard preview with a centered "See Where You Rank" sign-in CTA card
- **Career Stats guest preview**: Hall of Fame page now shows a blurred stats grid + league history teaser with a "Build Your Legacy" sign-in CTA, replacing the empty prompt
- **Reset password enhancements**: Live password strength indicator (Weak/Fair/Good/Strong) added below the new password field; confirm password field now has its own independent eye-toggle button; real-time match/mismatch feedback shown under confirm field
- **Inline email change**: Profile page "Email" row replaced "Submit a support ticket" link with a collapsible inline form (new email + current password verification) → `PATCH /api/user/change-email` backend route added
- **League card copy link**: Every league card in the "Your Leagues" dashboard grid now has a small clipboard icon button (top-right, next to favorite star) that copies the payment link with a toast — previously only available in the "Unpaid Members" section

### Round 10 QoL Features (Fresh-Eyes Audit — Launch Polish)
- **What's New badge**: Red dot now disappears after the user opens the dialog — persisted in localStorage with a version key (`lp_whats_new_seen = v10`); auto-reappears for future release rounds
- **What's New content**: Dialog updated with all Round 7–9 features (Dynasty P&L, per-member links, withdraw application, report listing, sell-spot expiry, profit tracker auto-sync, created celebration banner, confirm password, marketplace waitlist position)
- **Landing page URL**: Profit Tracker mockup card now shows `leaguepay.com` instead of `leaguepay.replit.app`
- **League Detail page title**: Dynamic — now shows `{League Name} | LeaguePay` instead of generic "League Details" — improves SEO and tab readability; uses the already-fetched league query via `select`
- **Pay All Dues confirmation**: Two-step confirm flow (click → "Pay all outstanding dues now?" → Yes / Cancel) prevents accidental wallet drain across all leagues
- **Dashboard icon tooltips**: All 5 header icon buttons (Career Stats, Leaderboard, Super Bowl Squares, Marketplace, Admin Panel) now have `<Tooltip>` labels via shadcn TooltipProvider
- **Manual league option**: Create-league wizard now shows an "or" divider below the Sleeper import card with a dashed "Not on Sleeper?" card linking to `/support` for manual setup — addresses FAQ gap
- **Payment success email member name**: Receipt email now uses `member_name` URL param or the logged-in user's actual name instead of hardcoded "League Member"
- **Landing mobile icon fix**: Valuation link in mobile tools bar now uses `BarChart3` icon instead of `TrendingUp` — was visually identical to Profit Tracker's icon

### Round 9 QoL Features (Fresh-Eyes Audit — Final Polish)
- **Auth**: Confirm Password field on registration form — prevents typo lockouts; animated in/out with mode toggle; Zod `.refine()` validates passwords match before submit
- **League Detail — MemberRow**: Commissioner "Copy payment link" button now generates a member-pre-filled URL (`/pay/:id?member=:memberId`) so the link opens directly to that member — also shows a toast confirmation with member name
- **Wallet**: Instant withdrawal fee display corrected from "$1.50 fee" to "1.5% fee" (consistent with `PAYOUT_FEES.instantFeePercent: 1.5` in schema)
- **Profit Tracker**: Platform dropdown expanded — added DraftKings, Underdog Fantasy, Fleaflicker, and MyFantasyLeague alongside existing Sleeper/ESPN/Yahoo/NFL.com/CBS Sports
- **Sell-Spot**: Listing expiry date field added to the sell-spot form — optional date picker (`expiresAt`) passed to the marketplace API; min date is tomorrow; description text explains auto-removal behavior

### Round 8 QoL Features (Launch Readiness — Final Sweep)
- **Backend**: Individual member remind endpoint `POST /api/leagues/:id/members/:memberId/remind` (commissioner sends targeted nudge); user-side ticket resolve `PATCH /api/tickets/:ticketId/resolve`; profile avatar upload support added to `PATCH /api/user/profile` (accepts `profileImageUrl` base64)
- **Support Page**: "Mark Resolved" button in ticket detail view — lets users close their own tickets without waiting for admin
- **Dashboard**: First-run onboarding banner for new users with no leagues (3-step guide: Create → Share → Pay Out); dismissible via localStorage; payout "Vote Needed" badge updated to amber for clearer urgency
- **Payment**: "Don't see your name? Contact your commissioner" hint below member selection grid
- **Marketplace Cards**: Expiry countdown shown on listing cards when `expiresAt` is set (amber ≤3 days, destructive color if urgent)
- **Profit Tracker Share View**: Contextual banner on shared profiles ("You're viewing [Name]'s recap · Track your own →")
- **Landing FAQ**: Searchable/filterable FAQ section — real-time text filter across questions and answers with empty state
- **Profile**: Clickable avatar for photo upload (hidden file input, converts to base64, max 2MB, PATCH to server); email change helper link points to support page
- **Wallet**: Visual 4-step progress stepper on Stripe Connect onboarding card (Start Setup → Submit Info → Verifying → Live) with filled/active/inactive states

### Round 7 QoL Features (Launch Readiness)
- **Marketplace**: "Report this listing" button on every listing detail page — opens a dialog with a reason field and submits as a support ticket; requires sign-in
- **Mobile Nav**: Active tab indicator bar at top of selected tab + icon scale animation for clearer active state
- **Dashboard (My Claims)**: Application queue position shown on pending claims ("_#1 of 3_") — backend computes position via `getListingClaimsByListing`; new API field `queuePosition`/`queueTotal`
- **Profit Tracker**: Auto-syncs LeaguePay payment history for logged-in users — `GET /api/fantasy-stats/entries` merges stored entries with live LP payment data as virtual entries (source: "leaguepay"); shown with "auto-synced" badge; edit/delete buttons hidden for virtual entries; deduplication prevents doubles if user already manually tracked the same league+year
- **League Detail**: Post-creation celebration banner ("Your league is live! 🎉") with one-click "Copy Payment Link" CTA appears when landing from create-league (`?created=true` query param)
- **Not-Found Page**: Fixed logo color to match brand standard (League=primary green, Pay=foreground white)

### Round 6 QoL Features (Pre-Launch Polish)
- **Payment Success**: "Add to Calendar" (Google Calendar) button appears when league has upcoming draft date; draft_date passed through Stripe success_url and wallet-pay navigation
- **Dashboard**: Draft date displayed on league cards when draft is upcoming (Calendar icon + "Draft Aug 15"); auto-reminder schedule shown on unpaid nudge cards ("Auto-reminder in 3 days")
- **Marketplace**: Empty state replaced with actionable CTA — "Sign In to List a League" for guests, "List Your League" + "Clear Filters" for authenticated users
- **League Detail**: Member's own payment status banner in overview tab (green "You're all paid up ✓" or amber "Your dues are outstanding" with Pay Now CTA)

### Round 5 QoL Features (38 improvements)
- **Onboarding**: Replay welcome modal via sidebar "Getting Started" button, persistent Sleeper ID help link, step indicator on league creation
- **Commissioner Tools**: Season-end checklist wizard, auto-fill payout proposals, sync rosters from Sleeper, read-only audit trail for members, searchable/collapsible member list, league announcements
- **Payment & Checkout**: Downloadable payment receipt, guest payment status lookup, refund policy FAQ dialog, high buy-in installment note
- **Marketplace**: Similar leagues suggestions, OG meta tags for social sharing, low-stock notifications for saved listings, application status stepper
- **Dynasty Tools**: Portfolio/valuation → Trade Calculator deep links, server-persisted rankings history, player watchlist with value tracking
- **Games**: What-If playoff probability mode, shareable draft lottery results, squares batch assign, quarter-end notifications for squares
- **Wallet**: Spending trends chart, withdrawal fee comparison, auto-deposit reminder preferences
- **Navigation**: Breadcrumbs on marketplace/squares, Cmd+K command palette, recently visited/favorite leagues, mobile nav reorganization, sidebar with Playoff Odds and Draft Lottery
- **Notifications**: Category-based notification preferences, browser push notification opt-in
- **Account**: Profile settings with connected accounts overview (Sleeper/Stripe), account export/deletion

### Fantasy Profit Tracker (Standalone Public Feature)
A fully public, no-signup-required tool at `/year-in-review` that lets anyone track their fantasy sports dues and winnings across all leagues and platforms. Key capabilities:
- **Guest & logged-in support**: Guests create a profile with just a display name (stored by share token in localStorage). LeaguePay users get auto-linked profiles.
- **Multi-year, multi-platform tracking**: Add leagues from Sleeper, ESPN, Yahoo, or any platform manually; track per-year dues paid, winnings, and net P&L
- **Shareable public URL**: Each profile gets a unique share token at `/year-in-review/share/:token` for a read-only public view
- **Downloadable season recap card**: Canvas-based PNG card generator showing year, name, dues, winnings, net P&L, and brand badge — downloadable for social media posts
- **ROI calculator**: Auto-computes return on investment percentage per season
- **Landing page integration**: Featured prominently as a "FREE STANDALONE TOOL" section with card mockup preview, plus shortcut button in hero area and dashboard header

Schema: `fantasy_profiles` (id, userId, displayName, shareToken) + `fantasy_entries` (id, profileId, year, leagueName, platform, duesPaid, winnings, notes)
Routes: POST /api/fantasy-stats/profile, POST /api/fantasy-stats/profile/guest, GET /api/fantasy-stats/share/:token, GET/POST /api/fantasy-stats/entries, PATCH/DELETE /api/fantasy-stats/entries/:id

## Launch-Readiness Polish (May 2026)
Implemented 17 QoL items + Stripe trust badging across the app:
- **Trust signaling**: Reusable `<StripeBadge>` component (compact/full/footer variants) shown on landing hero & footer, payment page footer + 404 card, wallet, auth pages.
- **Friendly errors**: Payment page renders branded "League Not Found" card with Dashboard/Home/Support recovery actions instead of crashing on bad league IDs.
- **Session expiry**: `queryClient.handleSessionExpired()` redirects 401s on protected routes to `/auth?session=expired&returnUrl=...`; auth page shows toast.
- **Marketplace UX**:
  - Empty state split: "No matches for your filters" (with Clear All Filters) vs "No listings yet"
  - Withdraw application flow: applicants can cancel pending claims via `DELETE /api/marketplace/claims/:id` (sets status=`cancelled`, added to CLAIM_STATUSES enum, allowed re-application)
  - Waitlist: shows "You're #X of Y" position
  - Native share + Discord/SMS/Email deep-link buttons in share dialog
- **Form a11y**: Create-league form scrolls + focuses first invalid field via rAF (replaced 100ms setTimeout); PaymentStep card has aria-labelledby/describedby.

## External Dependencies
- **Sleeper API**: Used for fetching fantasy league data, including rosters, members, and standings.
- **Stripe Connect**: Integrated for secure payment collection and automated payout processing.
- **PostgreSQL Database**: Serves as the primary data storage solution for the application.
- **bcryptjs**: Utilized for hashing user passwords securely.
- **ESPN API**: Provides NFL live scores data, specifically for features like Super Bowl Squares.
