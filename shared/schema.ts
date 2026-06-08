import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, timestamp, jsonb, boolean, pgEnum, unique, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export * from "./models/auth";
import { users } from "./models/auth";

export const leagues = pgTable("leagues", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sleeperId: varchar("sleeper_id").notNull(),
  name: varchar("name").notNull(),
  sport: varchar("sport").notNull().default("nfl"),
  season: varchar("season").notNull(),
  buyIn: integer("buy_in").notNull(),
  totalPot: integer("total_pot").notNull().default(0),
  payoutMode: varchar("payout_mode").notNull().default("percentage"),
  payoutStructure: jsonb("payout_structure").notNull().$type<{ place: number; percentage?: number; amount?: number }[]>(),
  status: varchar("status").notNull().default("collecting"),
  draftDate: timestamp("draft_date"),
  commissionerId: varchar("commissioner_id").notNull(),
  coCommissionerIds: jsonb("co_commissioner_ids").notNull().default([]).$type<string[]>(),
  payoutApprovalMode: varchar("payout_approval_mode").notNull().default("commissioner"),
  votingDeadlineDays: integer("voting_deadline_days").notNull().default(3),
  avatarUrl: varchar("avatar_url"),
  leagueType: varchar("league_type").notNull().default("redraft"),
  foundedYear: integer("founded_year"),
  requiredYearsUpfront: integer("required_years_upfront").notNull().default(1),
  description: text("description"),
  rules: text("rules"),
  currency: varchar("currency").notNull().default("USD"),
  dynastyPrizes: jsonb("dynasty_prizes").$type<{
    weeklyHighScorer?: { enabled: boolean; amount: number };
    mostPointsScored?: { enabled: boolean; amount: number };
    bestRecord?: { enabled: boolean; amount: number };
    playoffWinner?: { enabled: boolean; amount: number };
    toiletBowlWinner?: { enabled: boolean; amount: number };
    playoffAppearance?: { enabled: boolean; amount: number };
    playoffWin?: { enabled: boolean; amount: number };
    championshipRunnerUp?: { enabled: boolean; amount: number };
  }>(),
  isEmpireLeague: boolean("is_empire_league").notNull().default(false),
  empirePotCents: integer("empire_pot_cents").notNull().default(0),
  empireContributionPercent: integer("empire_contribution_percent").notNull().default(50),
  empireSunsetYears: integer("empire_sunset_years").notNull().default(10),
  empireStartYear: integer("empire_start_year"),
  reigningChampionId: varchar("reigning_champion_id"),
  consecutiveChampionships: integer("consecutive_championships").notNull().default(0),
  empireWonBy: varchar("empire_won_by"),
  empireWonYear: integer("empire_won_year"),
  allowFuturePickTrades: boolean("allow_future_pick_trades").notNull().default(false),
  tradePaymentDeadlineDays: integer("trade_payment_deadline_days").notNull().default(3),
  tradeReminderSchedule: jsonb("trade_reminder_schedule").notNull().default([1, 2]).$type<number[]>(),
  lastTradeCheckAt: timestamp("last_trade_check_at"),
  lastSeenTradeId: varchar("last_seen_trade_id"),
  fundsLockDate: timestamp("funds_lock_date"),
  seasonEndDate: timestamp("season_end_date"),
  reminderFrequencyDays: integer("reminder_frequency_days"),
  nextReminderDate: timestamp("next_reminder_date"),
  collectionDeadline: timestamp("collection_deadline"),
  reminderMessageTemplate: text("reminder_message_template"),
  showVotesPublicly: boolean("show_votes_publicly").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const members = pgTable("members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  sleeperId: varchar("sleeper_id").notNull(),
  displayName: varchar("display_name").notNull(),
  avatarUrl: varchar("avatar_url"),
  email: varchar("email"),
  userId: varchar("user_id").references(() => users.id),
  paymentStatus: varchar("payment_status").notNull().default("unpaid"),
  paymentIntentId: varchar("payment_intent_id"),
  paidAt: timestamp("paid_at"),
  stripeConnectId: varchar("stripe_connect_id"),
  finalStanding: integer("final_standing"),
  payoutAmount: integer("payout_amount"),
  payoutStatus: varchar("payout_status"),
  payoutTransferId: varchar("payout_transfer_id"),
  isOrphan: boolean("is_orphan").notNull().default(false),
  orphanedAt: timestamp("orphaned_at"),
  paidYearsRemaining: integer("paid_years_remaining").notNull().default(0),
  escrowAmount: integer("escrow_amount").notNull().default(0),
  paymentNote: text("payment_note"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: integer("amount").notNull(),
  platformFee: integer("platform_fee"),
  stripePaymentIntentId: varchar("stripe_payment_intent_id"),
  stripeSessionId: varchar("stripe_session_id"),
  status: varchar("status").notNull().default("pending"),
  seasonYear: varchar("season_year"),
  abandonedReminderSent: boolean("abandoned_reminder_sent").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const payouts = pgTable("payouts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: integer("amount").notNull(),
  withdrawalFee: integer("withdrawal_fee"),
  netAmount: integer("net_amount"),
  stripeTransferId: varchar("stripe_transfer_id"),
  status: varchar("status").notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const leagueSeasons = pgTable("league_seasons", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  year: varchar("year").notNull(),
  buyIn: integer("buy_in").notNull(),
  totalPot: integer("total_pot").notNull().default(0),
  status: varchar("status").notNull().default("upcoming"),
  championMemberId: varchar("champion_member_id").references(() => members.id),
  championName: varchar("champion_name"),
  runnerUpMemberId: varchar("runner_up_member_id").references(() => members.id),
  runnerUpName: varchar("runner_up_name"),
  thirdPlaceMemberId: varchar("third_place_member_id").references(() => members.id),
  thirdPlaceName: varchar("third_place_name"),
  payoutStructure: jsonb("payout_structure").$type<{ place: number; percentage: number; memberId?: string; memberName?: string; amount?: number }[]>(),
  notes: text("notes"),
  draftDate: timestamp("draft_date"),
  autoPayoutProposalCreated: boolean("auto_payout_proposal_created").notNull().default(false),
  autoPayoutProposalId: varchar("auto_payout_proposal_id"),
  winnersDetectedAt: timestamp("winners_detected_at"),
  seasonStartDate: timestamp("season_start_date"),
  seasonEndDate: timestamp("season_end_date"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const seasonPayments = pgTable("season_payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  seasonId: varchar("season_id").notNull().references(() => leagueSeasons.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  amount: integer("amount").notNull(),
  status: varchar("status").notNull().default("unpaid"),
  stripeSessionId: varchar("stripe_session_id"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const commissionerHistory = pgTable("commissioner_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  fromUserId: varchar("from_user_id").notNull(),
  toUserId: varchar("to_user_id").notNull(),
  fromName: varchar("from_name"),
  toName: varchar("to_name"),
  reason: text("reason"),
  transferredAt: timestamp("transferred_at").defaultNow(),
});

export const orphanTeamTransfers = pgTable("orphan_team_transfers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  previousOwnerId: varchar("previous_owner_id"),
  previousOwnerName: varchar("previous_owner_name"),
  newOwnerId: varchar("new_owner_id"),
  newOwnerName: varchar("new_owner_name"),
  transferType: varchar("transfer_type").notNull(),
  escrowAmount: integer("escrow_amount").notNull().default(0),
  yearsTransferred: integer("years_transferred").notNull().default(0),
  status: varchar("status").notNull().default("pending"),
  notes: text("notes"),
  orphanedAt: timestamp("orphaned_at").notNull(),
  claimedAt: timestamp("claimed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const payoutProposals = pgTable("payout_proposals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  seasonId: varchar("season_id").references(() => leagueSeasons.id),
  proposedBy: varchar("proposed_by").notNull(),
  proposedByName: varchar("proposed_by_name"),
  payouts: jsonb("payouts").notNull().$type<{ memberId: string; memberName: string; place: number; amount: number }[]>(),
  status: varchar("status").notNull().default("pending"),
  votingDeadline: timestamp("voting_deadline").notNull(),
  approvedAt: timestamp("approved_at"),
  deniedAt: timestamp("denied_at"),
  autoApproved: boolean("auto_approved").notNull().default(false),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const payoutVotes = pgTable("payout_votes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  proposalId: varchar("proposal_id").notNull().references(() => payoutProposals.id),
  memberId: varchar("member_id").notNull().references(() => members.id),
  userId: varchar("user_id").notNull(),
  userName: varchar("user_name"),
  vote: varchar("vote").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  userId: varchar("user_id").notNull(),
  userName: varchar("user_name"),
  action: varchar("action").notNull(),
  entityType: varchar("entity_type").notNull(),
  entityId: varchar("entity_id"),
  details: jsonb("details").$type<Record<string, any>>(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const commissionerReviews = pgTable("commissioner_reviews", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  commissionerId: varchar("commissioner_id").notNull().references(() => users.id),
  reviewerId: varchar("reviewer_id").notNull().references(() => users.id),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  rating: integer("rating").notNull(),
  review: text("review"),
  categories: jsonb("categories").$type<{
    communication?: number;
    fairness?: number;
    timeliness?: number;
    organization?: number;
  }>(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const weeklyWinners = pgTable("weekly_winners", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  seasonId: varchar("season_id").references(() => leagueSeasons.id),
  week: integer("week").notNull(),
  memberId: varchar("member_id").notNull().references(() => members.id),
  memberName: varchar("member_name"),
  points: integer("points").notNull(),
  amount: integer("amount").notNull(),
  payoutStatus: varchar("payout_status").notNull().default("pending"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const seasonAwards = pgTable("season_awards", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  seasonId: varchar("season_id").references(() => leagueSeasons.id),
  season: varchar("season").notNull(),
  awardType: varchar("award_type").notNull(),
  memberId: varchar("member_id").notNull().references(() => members.id),
  memberName: varchar("member_name"),
  statValue: varchar("stat_value"),
  amount: integer("amount").notNull(),
  payoutStatus: varchar("payout_status").notNull().default("pending"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const draftPickTrades = pgTable("draft_pick_trades", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  sleeperTransactionId: varchar("sleeper_transaction_id"),
  seasonYear: varchar("season_year").notNull(),
  fromMemberId: varchar("from_member_id").notNull().references(() => members.id),
  fromMemberName: varchar("from_member_name"),
  toMemberId: varchar("to_member_id").notNull().references(() => members.id),
  toMemberName: varchar("to_member_name"),
  pickDetails: jsonb("pick_details").notNull().$type<{
    round: number;
    pick?: number;
    originalOwnerSleeperId?: string;
    originalOwnerName?: string;
  }>(),
  requiresPayment: boolean("requires_payment").notNull().default(false),
  paymentMemberId: varchar("payment_member_id").references(() => members.id),
  paymentAmount: integer("payment_amount"),
  status: varchar("status").notNull().default("pending_payment"),
  paymentDeadline: timestamp("payment_deadline"),
  lastReminderAt: timestamp("last_reminder_at"),
  reminderCount: integer("reminder_count").notNull().default(0),
  resolvedAt: timestamp("resolved_at"),
  denialReason: text("denial_reason"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const tradeNotifications = pgTable("trade_notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tradeId: varchar("trade_id").notNull().references(() => draftPickTrades.id),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  recipientEmail: varchar("recipient_email"),
  recipientMemberId: varchar("recipient_member_id").references(() => members.id),
  notificationType: varchar("notification_type").notNull(),
  subject: varchar("subject"),
  body: text("body"),
  status: varchar("status").notNull().default("pending"),
  sentAt: timestamp("sent_at"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const walletTransactions = pgTable("wallet_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: varchar("type").notNull(),
  amount: integer("amount").notNull(),
  balanceAfter: integer("balance_after").notNull(),
  description: text("description"),
  leagueId: varchar("league_id").references(() => leagues.id),
  leagueName: varchar("league_name"),
  relatedPayoutId: varchar("related_payout_id"),
  relatedPaymentId: varchar("related_payment_id"),
  relatedWithdrawalId: varchar("related_withdrawal_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const payoutTypeEnum = pgEnum("payout_type", ["standard", "instant"]);
export const payoutReasonEnum = pgEnum("payout_reason", ["season_winner", "weekly_prize", "side_bet", "refund", "other", "wallet_withdrawal"]);

export const withdrawals = pgTable("withdrawals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  amount: integer("amount").notNull(),
  withdrawalFee: integer("withdrawal_fee").notNull(),
  instantFee: integer("instant_fee").notNull().default(0),
  totalFee: integer("total_fee").notNull(),
  netAmount: integer("net_amount").notNull(),
  payoutType: payoutTypeEnum("payout_type").notNull().default("standard"),
  payoutReason: payoutReasonEnum("payout_reason").notNull().default("wallet_withdrawal"),
  stripeTransferId: varchar("stripe_transfer_id"),
  stripePayoutId: varchar("stripe_payout_id"),
  stripeAccountId: varchar("stripe_account_id"),
  destinationType: varchar("destination_type"),
  destinationLast4: varchar("destination_last4"),
  destinationBrand: varchar("destination_brand"),
  destinationBankName: varchar("destination_bank_name"),
  status: varchar("status").notNull().default("pending"),
  failureReason: text("failure_reason"),
  estimatedArrival: timestamp("estimated_arrival"),
  createdAt: timestamp("created_at").defaultNow(),
  processedAt: timestamp("processed_at"),
  completedAt: timestamp("completed_at"),
  leagueId: varchar("league_id").references(() => leagues.id),
});

export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: varchar("type").notNull(),
  title: varchar("title").notNull(),
  message: text("message").notNull(),
  leagueId: varchar("league_id").references(() => leagues.id),
  leagueName: varchar("league_name"),
  amount: integer("amount"),
  isRead: boolean("is_read").notNull().default(false),
  actionUrl: varchar("action_url"),
  actionText: varchar("action_text"),
  category: varchar("category").notNull().default("general"),
  snoozedUntil: timestamp("snoozed_until"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Bet types: straight_up, point_spread, over_under, margin, highest_player
// Status: pending, countered, accepted, funded, declined, expired, locked, settled, cancelled, disputed, refunded

// Weekly Side Bet Challenges
export const weeklyChallenges = pgTable("weekly_challenges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  week: integer("week").notNull(),
  seasonYear: varchar("season_year").notNull(),
  challengerId: varchar("challenger_id").notNull().references(() => members.id),
  opponentId: varchar("opponent_id").notNull().references(() => members.id),
  amountCents: integer("amount_cents").notNull(),
  
  betType: varchar("bet_type").notNull().default("straight_up"),
  handicapPoints: integer("handicap_points").notNull().default(0),
  handicapFavorId: varchar("handicap_favor_id"),
  overUnderLine: integer("over_under_line"),
  overUnderPick: varchar("over_under_pick"),
  marginRequired: integer("margin_required"),
  
  status: varchar("status").notNull().default("pending"),
  counterAmountCents: integer("counter_amount_cents"),
  counterHandicapPoints: integer("counter_handicap_points"),
  counterHandicapFavorId: varchar("counter_handicap_favor_id"),
  counterBetType: varchar("counter_bet_type"),
  counterOverUnderLine: integer("counter_over_under_line"),
  counterOverUnderPick: varchar("counter_over_under_pick"),
  counterMarginRequired: integer("counter_margin_required"),
  
  message: text("message"),
  responseMessage: text("response_message"),
  
  challengerFunded: boolean("challenger_funded").notNull().default(false),
  opponentFunded: boolean("opponent_funded").notNull().default(false),
  challengerPaymentId: varchar("challenger_payment_id"),
  opponentPaymentId: varchar("opponent_payment_id"),
  
  winnerId: varchar("winner_id").references(() => members.id),
  challengerScore: integer("challenger_score"),
  opponentScore: integer("opponent_score"),
  adjustedChallengerScore: integer("adjusted_challenger_score"),
  adjustedOpponentScore: integer("adjusted_opponent_score"),
  
  challengerPlayerName: varchar("challenger_player_name"),
  opponentPlayerName: varchar("opponent_player_name"),
  
  payoutAmountCents: integer("payout_amount_cents"),
  feeAmountCents: integer("fee_amount_cents"),
  feeRate: integer("fee_rate"),
  payoutTransferId: varchar("payout_transfer_id"),
  
  paymentStatus: varchar("payment_status").notNull().default("pending"),
  expiresAt: timestamp("expires_at"),
  locksAt: timestamp("locks_at"),
  createdAt: timestamp("created_at").defaultNow(),
  respondedAt: timestamp("responded_at"),
  acceptedAt: timestamp("accepted_at"),
  settledAt: timestamp("settled_at"),
});

// User Betting Preferences (per-user, not per-league)
export const userBettingPreferences = pgTable("user_betting_preferences", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  enabled: boolean("enabled").notNull().default(true),
  matchupOnly: boolean("matchup_only").notNull().default(true),
  autoDeclineOverCents: integer("auto_decline_over_cents"),
  pushNotifications: boolean("push_notifications").notNull().default(true),
  emailNotifications: boolean("email_notifications").notNull().default(true),
  weeklyRecap: boolean("weekly_recap").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// User Betting Volume (for tiered fee calculation - rolling 30 days)
export const userBettingVolume = pgTable("user_betting_volume", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  date: timestamp("date").notNull(),
  volumeWageredCents: integer("volume_wagered_cents").notNull().default(0),
});

// User Betting Stats (denormalized for fast queries)
export const userBettingStats = pgTable("user_betting_stats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  leagueId: varchar("league_id").references(() => leagues.id),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  pushes: integer("pushes").notNull().default(0),
  profitCents: integer("profit_cents").notNull().default(0),
  totalWageredCents: integer("total_wagered_cents").notNull().default(0),
  currentTier: varchar("current_tier").notNull().default("bronze"),
  rolling30DayVolumeCents: integer("rolling_30_day_volume_cents").notNull().default(0),
  seasonYear: varchar("season_year"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Pending New Members (reservations for people not yet in Sleeper league)
export const pendingMembers = pgTable("pending_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  sleeperUsername: varchar("sleeper_username").notNull(),
  email: varchar("email").notNull(),
  displayName: varchar("display_name"),
  userId: varchar("user_id").references(() => users.id),
  paymentStatus: varchar("payment_status").notNull().default("pending"),
  stripePaymentIntentId: varchar("stripe_payment_intent_id"),
  stripeSessionId: varchar("stripe_session_id"),
  amountPaidCents: integer("amount_paid_cents"),
  platformFeeCents: integer("platform_fee_cents"),
  yearsPaid: integer("years_paid").notNull().default(1),
  status: varchar("status").notNull().default("pending_payment"),
  refundedAt: timestamp("refunded_at"),
  refundReason: varchar("refund_reason"),
  matchedMemberId: varchar("matched_member_id").references(() => members.id),
  matchedAt: timestamp("matched_at"),
  createdAt: timestamp("created_at").defaultNow(),
  paidAt: timestamp("paid_at"),
});

export const insertLeagueSchema = createInsertSchema(leagues).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  totalPot: true,
});

export const insertMemberSchema = createInsertSchema(members).omit({
  id: true,
  createdAt: true,
});

export const insertPaymentSchema = createInsertSchema(payments).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertPayoutSchema = createInsertSchema(payouts).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertLeagueSeasonSchema = createInsertSchema(leagueSeasons).omit({
  id: true,
  createdAt: true,
});

export const insertSeasonPaymentSchema = createInsertSchema(seasonPayments).omit({
  id: true,
  createdAt: true,
});

export const insertCommissionerHistorySchema = createInsertSchema(commissionerHistory).omit({
  id: true,
  transferredAt: true,
});

export const insertOrphanTeamTransferSchema = createInsertSchema(orphanTeamTransfers).omit({
  id: true,
  createdAt: true,
});

export const insertPayoutProposalSchema = createInsertSchema(payoutProposals).omit({
  id: true,
  createdAt: true,
});

export const insertPayoutVoteSchema = createInsertSchema(payoutVotes).omit({
  id: true,
  createdAt: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLog).omit({
  id: true,
  createdAt: true,
});

export const insertPendingMemberSchema = createInsertSchema(pendingMembers).omit({
  id: true,
  createdAt: true,
});

export const insertCommissionerReviewSchema = createInsertSchema(commissionerReviews).omit({
  id: true,
  createdAt: true,
});

export const insertWeeklyWinnerSchema = createInsertSchema(weeklyWinners).omit({
  id: true,
  createdAt: true,
});

export const insertSeasonAwardSchema = createInsertSchema(seasonAwards).omit({
  id: true,
  createdAt: true,
});

export const insertDraftPickTradeSchema = createInsertSchema(draftPickTrades).omit({
  id: true,
  createdAt: true,
});

export const insertTradeNotificationSchema = createInsertSchema(tradeNotifications).omit({
  id: true,
  createdAt: true,
});

export const insertWalletTransactionSchema = createInsertSchema(walletTransactions).omit({
  id: true,
  createdAt: true,
});

export const insertWithdrawalSchema = createInsertSchema(withdrawals).omit({
  id: true,
  createdAt: true,
  completedAt: true,
  processedAt: true,
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export const insertWeeklyChallengeSchema = createInsertSchema(weeklyChallenges).omit({
  id: true,
  createdAt: true,
  respondedAt: true,
  acceptedAt: true,
  settledAt: true,
});

export const insertUserBettingPreferencesSchema = createInsertSchema(userBettingPreferences).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertUserBettingVolumeSchema = createInsertSchema(userBettingVolume).omit({
  id: true,
});

export const insertUserBettingStatsSchema = createInsertSchema(userBettingStats).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type League = typeof leagues.$inferSelect;
export type InsertLeague = z.infer<typeof insertLeagueSchema>;

export type Member = typeof members.$inferSelect;
export type InsertMember = z.infer<typeof insertMemberSchema>;

export type PendingMember = typeof pendingMembers.$inferSelect;
export type InsertPendingMember = z.infer<typeof insertPendingMemberSchema>;

export type Payment = typeof payments.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;

export type Payout = typeof payouts.$inferSelect;
export type InsertPayout = z.infer<typeof insertPayoutSchema>;

export type LeagueSeason = typeof leagueSeasons.$inferSelect;
export type InsertLeagueSeason = z.infer<typeof insertLeagueSeasonSchema>;

export type SeasonPayment = typeof seasonPayments.$inferSelect;
export type InsertSeasonPayment = z.infer<typeof insertSeasonPaymentSchema>;

export type CommissionerHistory = typeof commissionerHistory.$inferSelect;
export type InsertCommissionerHistory = z.infer<typeof insertCommissionerHistorySchema>;

export type OrphanTeamTransfer = typeof orphanTeamTransfers.$inferSelect;
export type InsertOrphanTeamTransfer = z.infer<typeof insertOrphanTeamTransferSchema>;

export type PayoutProposal = typeof payoutProposals.$inferSelect;
export type InsertPayoutProposal = z.infer<typeof insertPayoutProposalSchema>;

export type PayoutVote = typeof payoutVotes.$inferSelect;
export type InsertPayoutVote = z.infer<typeof insertPayoutVoteSchema>;

export type AuditLog = typeof auditLog.$inferSelect;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;

export type CommissionerReview = typeof commissionerReviews.$inferSelect;
export type InsertCommissionerReview = z.infer<typeof insertCommissionerReviewSchema>;

export type WeeklyWinner = typeof weeklyWinners.$inferSelect;
export type InsertWeeklyWinner = z.infer<typeof insertWeeklyWinnerSchema>;

export type SeasonAward = typeof seasonAwards.$inferSelect;
export type InsertSeasonAward = z.infer<typeof insertSeasonAwardSchema>;

export type DraftPickTrade = typeof draftPickTrades.$inferSelect;
export type InsertDraftPickTrade = z.infer<typeof insertDraftPickTradeSchema>;

export type TradeNotification = typeof tradeNotifications.$inferSelect;
export type InsertTradeNotification = z.infer<typeof insertTradeNotificationSchema>;

export type WalletTransaction = typeof walletTransactions.$inferSelect;
export type InsertWalletTransaction = z.infer<typeof insertWalletTransactionSchema>;

export type Withdrawal = typeof withdrawals.$inferSelect;
export type InsertWithdrawal = z.infer<typeof insertWithdrawalSchema>;

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;

export type WeeklyChallenge = typeof weeklyChallenges.$inferSelect;
export type InsertWeeklyChallenge = z.infer<typeof insertWeeklyChallengeSchema>;

export type UserBettingPreferences = typeof userBettingPreferences.$inferSelect;
export type InsertUserBettingPreferences = z.infer<typeof insertUserBettingPreferencesSchema>;

export type UserBettingVolume = typeof userBettingVolume.$inferSelect;
export type InsertUserBettingVolume = z.infer<typeof insertUserBettingVolumeSchema>;

export type UserBettingStats = typeof userBettingStats.$inferSelect;
export type InsertUserBettingStats = z.infer<typeof insertUserBettingStatsSchema>;

// Championship Pot Split - allows finalists to negotiate custom pot splits
export const championshipSplits = pgTable("championship_splits", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  season: integer("season").notNull(),
  matchupType: varchar("matchup_type").notNull().default("championship"),
  
  originalWinnerPayoutCents: integer("original_winner_payout_cents").notNull(),
  originalRunnerUpPayoutCents: integer("original_runner_up_payout_cents").notNull(),
  totalPoolCents: integer("total_pool_cents").notNull(),
  
  teamAUserId: varchar("team_a_user_id").references(() => users.id),
  teamAMemberId: varchar("team_a_member_id").references(() => members.id),
  teamARosterId: integer("team_a_roster_id"),
  teamAName: varchar("team_a_name"),
  
  teamBUserId: varchar("team_b_user_id").references(() => users.id),
  teamBMemberId: varchar("team_b_member_id").references(() => members.id),
  teamBRosterId: integer("team_b_roster_id"),
  teamBName: varchar("team_b_name"),
  
  status: varchar("status").notNull().default("no_proposal"),
  
  proposedByUserId: varchar("proposed_by_user_id").references(() => users.id),
  proposedWinnerPayoutCents: integer("proposed_winner_payout_cents"),
  proposedRunnerUpPayoutCents: integer("proposed_runner_up_payout_cents"),
  proposedMessage: text("proposed_message"),
  proposedAt: timestamp("proposed_at"),
  
  agreedWinnerPayoutCents: integer("agreed_winner_payout_cents"),
  agreedRunnerUpPayoutCents: integer("agreed_runner_up_payout_cents"),
  agreedAt: timestamp("agreed_at"),
  
  proposalExpiresAt: timestamp("proposal_expires_at"),
  lockDeadline: timestamp("lock_deadline"),
  
  counterCount: integer("counter_count").notNull().default(0),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// History of all proposals/counters for a split
export const splitProposalHistory = pgTable("split_proposal_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  splitId: varchar("split_id").notNull().references(() => championshipSplits.id),
  
  proposedByUserId: varchar("proposed_by_user_id").notNull().references(() => users.id),
  proposedByName: varchar("proposed_by_name"),
  
  winnerPayoutCents: integer("winner_payout_cents").notNull(),
  runnerUpPayoutCents: integer("runner_up_payout_cents").notNull(),
  message: text("message"),
  
  response: varchar("response"),
  respondedAt: timestamp("responded_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertChampionshipSplitSchema = createInsertSchema(championshipSplits).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSplitProposalHistorySchema = createInsertSchema(splitProposalHistory).omit({
  id: true,
  createdAt: true,
});

// Bet types
export type BetType = "straight_up" | "point_spread" | "over_under" | "margin" | "highest_player";
export type OverUnderPick = "over" | "under";
export type SideBetStatus = "pending" | "countered" | "accepted" | "funded" | "declined" | "expired" | "locked" | "settled" | "cancelled" | "disputed" | "refunded";
export type BettingTier = "bronze" | "silver" | "gold" | "platinum" | "diamond";

// Championship split types
export type ChampionshipMatchupType = "championship" | "third_place" | "consolation_final";
export type SplitStatus = "no_proposal" | "pending_response" | "countered" | "agreed" | "declined" | "expired" | "locked_original";
export type ProposalResponse = "accepted" | "declined" | "countered" | "expired";

// Split constraints
export const SPLIT_CONSTRAINTS = {
  minPercentPerTeam: 10,      // 10% minimum per team
  maxPercentPerTeam: 90,      // 90% maximum per team
  maxCountersEach: 3,         // 3 counter-proposals each (6 total)
  proposalExpiryHours: 24,    // Proposals expire in 24 hours
};

export const PAYOUT_FEES = {
  standardWithdrawalPercent: 1.0,   // 1% standard withdrawal fee
  instantFeePercent: 1.5,           // 1.5% instant payout fee (on top of standard)
  totalInstantPercent: 2.5,         // 2.5% total for instant (1% + 1.5%)
};

export type ChampionshipSplit = typeof championshipSplits.$inferSelect;
export type InsertChampionshipSplit = z.infer<typeof insertChampionshipSplitSchema>;

export type SplitProposalHistory = typeof splitProposalHistory.$inferSelect;
export type InsertSplitProposalHistory = z.infer<typeof insertSplitProposalHistorySchema>;

// Tier fee rates
export const BETTING_TIER_FEES: Record<BettingTier, number> = {
  bronze: 0.05,     // 5%
  silver: 0.04,     // 4%
  gold: 0.03,       // 3%
  platinum: 0.025,  // 2.5%
  diamond: 0.02,    // 2%
};

// Volume thresholds for tiers (in cents)
export const BETTING_TIER_THRESHOLDS: Record<BettingTier, number> = {
  bronze: 0,           // $0+
  silver: 50100,       // $501+
  gold: 150100,        // $1,501+
  platinum: 300100,    // $3,001+
  diamond: 500100,     // $5,001+
};

// Platform limits
export const SIDE_BET_LIMITS = {
  minBetCents: 500,        // $5 minimum
  maxBetCents: 50000,      // $500 maximum
  maxOpenBetsPerWeek: 5,
  challengeExpiryHours: 48,
};

// Helper to get tier from volume
export function getTierFromVolume(volumeCents: number): BettingTier {
  if (volumeCents >= BETTING_TIER_THRESHOLDS.diamond) return "diamond";
  if (volumeCents >= BETTING_TIER_THRESHOLDS.platinum) return "platinum";
  if (volumeCents >= BETTING_TIER_THRESHOLDS.gold) return "gold";
  if (volumeCents >= BETTING_TIER_THRESHOLDS.silver) return "silver";
  return "bronze";
}

// Helper to get fee rate from tier
export function getFeeRateFromTier(tier: BettingTier): number {
  return BETTING_TIER_FEES[tier];
}

// ==================== SUPER BOWL SQUARES ====================

export const gridStatusEnum = pgEnum("grid_status", ["draft", "open", "locked", "live", "completed", "cancelled"]);
export const assignmentTypeEnum = pgEnum("assignment_type", ["player_pick", "random"]);
export const quarterEnum = pgEnum("quarter", ["q1", "q2", "q3", "final"]);

export const squaresGrids = pgTable("squares_grids", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  name: varchar("name").notNull(),
  status: gridStatusEnum("status").notNull().default("draft"),
  
  creatorId: varchar("creator_id").notNull().references(() => users.id),
  
  homeTeam: varchar("home_team").notNull(),
  awayTeam: varchar("away_team").notNull(),
  gameDate: timestamp("game_date").notNull(),
  
  gridRows: integer("grid_rows").notNull().default(10),
  gridCols: integer("grid_cols").notNull().default(10),
  
  pricePerSquare: integer("price_per_square").notNull(),
  maxPerPerson: integer("max_per_person"),
  platformFeePercent: integer("platform_fee_percent").notNull().default(5),
  
  assignmentType: assignmentTypeEnum("assignment_type").notNull().default("player_pick"),
  entryDeadline: timestamp("entry_deadline"),
  
  homeNumbers: jsonb("home_numbers").$type<number[]>(),
  awayNumbers: jsonb("away_numbers").$type<number[]>(),
  numbersAssignedAt: timestamp("numbers_assigned_at"),
  
  q1Payout: integer("q1_payout").notNull().default(20),
  q2Payout: integer("q2_payout").notNull().default(20),
  q3Payout: integer("q3_payout").notNull().default(20),
  finalPayout: integer("final_payout").notNull().default(40),
  
  reverseEnabled: boolean("reverse_enabled").notNull().default(false),
  reversePercent: integer("reverse_percent"),
  
  q1HomeScore: integer("q1_home_score"),
  q1AwayScore: integer("q1_away_score"),
  q2HomeScore: integer("q2_home_score"),
  q2AwayScore: integer("q2_away_score"),
  q3HomeScore: integer("q3_home_score"),
  q3AwayScore: integer("q3_away_score"),
  finalHomeScore: integer("final_home_score"),
  finalAwayScore: integer("final_away_score"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const squares = pgTable("squares", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  gridId: varchar("grid_id").notNull().references(() => squaresGrids.id),
  
  row: integer("row").notNull(),
  col: integer("col").notNull(),
  
  userId: varchar("user_id").references(() => users.id),
  
  purchasedAt: timestamp("purchased_at"),
  stripePaymentId: varchar("stripe_payment_id"),
  
  homeNumber: integer("home_number"),
  awayNumber: integer("away_number"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

export const squaresPayouts = pgTable("squares_payouts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  gridId: varchar("grid_id").notNull().references(() => squaresGrids.id),
  
  quarter: quarterEnum("quarter").notNull(),
  isReverse: boolean("is_reverse").notNull().default(false),
  
  winningRow: integer("winning_row").notNull(),
  winningCol: integer("winning_col").notNull(),
  homeScore: integer("home_score").notNull(),
  awayScore: integer("away_score").notNull(),
  
  userId: varchar("user_id").notNull().references(() => users.id),
  
  amount: integer("amount").notNull(),
  status: varchar("status").notNull().default("pending"),
  stripePayoutId: varchar("stripe_payout_id"),
  
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSquaresGridSchema = createInsertSchema(squaresGrids).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  completedAt: true,
  numbersAssignedAt: true,
  homeNumbers: true,
  awayNumbers: true,
  q1HomeScore: true,
  q1AwayScore: true,
  q2HomeScore: true,
  q2AwayScore: true,
  q3HomeScore: true,
  q3AwayScore: true,
  finalHomeScore: true,
  finalAwayScore: true,
});

export const insertSquareSchema = createInsertSchema(squares).omit({
  id: true,
  createdAt: true,
});

export const insertSquaresPayoutSchema = createInsertSchema(squaresPayouts).omit({
  id: true,
  createdAt: true,
});

export type SquaresGrid = typeof squaresGrids.$inferSelect;
export type InsertSquaresGrid = z.infer<typeof insertSquaresGridSchema>;
export type Square = typeof squares.$inferSelect;
export type InsertSquare = z.infer<typeof insertSquareSchema>;
export type SquaresPayout = typeof squaresPayouts.$inferSelect;
export type InsertSquaresPayout = z.infer<typeof insertSquaresPayoutSchema>;

export type GridStatus = "draft" | "open" | "locked" | "live" | "completed" | "cancelled";
export type AssignmentType = "player_pick" | "random";
export type Quarter = "q1" | "q2" | "q3" | "final";

export const SQUARES_FEE_PERCENT = 5;

export const PAYOUT_PRESETS = {
  standard: { q1: 20, q2: 20, q3: 20, final: 40 },
  equal: { q1: 25, q2: 25, q3: 25, final: 25 },
  crescendo: { q1: 10, q2: 20, q3: 30, final: 40 },
};

export const playoffSimulations = pgTable("playoff_simulations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  week: integer("week").notNull(),
  season: varchar("season").notNull(),
  simulationCount: integer("simulation_count").notNull().default(10000),
  playoffSpots: integer("playoff_spots").notNull().default(6),
  byeSpots: integer("bye_spots").notNull().default(2),
  runAt: timestamp("run_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const teamProbabilities = pgTable("team_probabilities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  simulationId: varchar("simulation_id").notNull().references(() => playoffSimulations.id),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  rosterId: integer("roster_id").notNull(),
  teamName: varchar("team_name").notNull(),
  avatarUrl: varchar("avatar_url"),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  pointsFor: integer("points_for").notNull().default(0),
  powerRating: integer("power_rating").notNull().default(0),
  playoffOdds: integer("playoff_odds").notNull().default(0),
  byeOdds: integer("bye_odds").notNull().default(0),
  firstSeedOdds: integer("first_seed_odds").notNull().default(0),
  championshipOdds: integer("championship_odds").notNull().default(0),
  playoffOddsChange: integer("playoff_odds_change").default(0),
  byeOddsChange: integer("bye_odds_change").default(0),
  firstSeedOddsChange: integer("first_seed_odds_change").default(0),
  championshipOddsChange: integer("championship_odds_change").default(0),
  magicNumber: integer("magic_number"),
  eliminationNumber: integer("elimination_number"),
  strengthOfSchedule: integer("strength_of_schedule"),
  remainingSchedule: jsonb("remaining_schedule").$type<{
    week: number;
    opponentRosterId: number;
    opponentName: string;
    opponentPower: number;
    winProbability: number;
  }[]>(),
  scenarios: jsonb("scenarios").$type<{
    type: 'clinched' | 'eliminated' | 'control_destiny' | 'need_help';
    description: string;
  }[]>(),
  seedDistribution: jsonb("seed_distribution").$type<number[]>(),
  projectedWins: integer("projected_wins"),
  projectedLosses: integer("projected_losses"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPlayoffSimulationSchema = createInsertSchema(playoffSimulations).omit({
  id: true,
  createdAt: true,
});

export const insertTeamProbabilitySchema = createInsertSchema(teamProbabilities).omit({
  id: true,
  createdAt: true,
});

export type PlayoffSimulation = typeof playoffSimulations.$inferSelect;
export type InsertPlayoffSimulation = z.infer<typeof insertPlayoffSimulationSchema>;
export type TeamProbability = typeof teamProbabilities.$inferSelect;
export type InsertTeamProbability = z.infer<typeof insertTeamProbabilitySchema>;

// Draft Lottery Types
export const DRAFT_LOTTERY_METHODS = ["weighted_lottery", "pure_rng", "animated_race", "max_pf_anti_tank"] as const;
export const ROUND_FORMATS = ["linear", "snake", "third_round_reversal"] as const;
export const LOTTERY_STATUSES = ["pending", "completed"] as const;

export type DraftLotteryMethod = typeof DRAFT_LOTTERY_METHODS[number];
export type RoundFormat = typeof ROUND_FORMATS[number];
export type LotteryStatus = typeof LOTTERY_STATUSES[number];

// Draft Lottery main table
export const draftLotteries = pgTable("draft_lotteries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  season: integer("season").notNull(),
  method: varchar("method").notNull().$type<DraftLotteryMethod>(),
  roundFormat: varchar("round_format").notNull().default("snake").$type<RoundFormat>(),
  totalRounds: integer("total_rounds").notNull().default(4),
  status: varchar("status").notNull().default("pending").$type<LotteryStatus>(),
  
  // Settings varies by method
  settings: jsonb("settings").$type<{
    // Weighted lottery
    balls?: { teamId: string; count: number }[];
    // Race
    luck?: { teamId: string; value: number }[];
    speed?: "normal" | "fast" | "faster" | "fastest";
    avatars?: { teamId: string; url: string }[];
    // RNG - which teams participate
    participants?: string[];
  }>().default({}),
  
  // Results - final draft order
  results: jsonb("results").$type<{
    pick: number;
    round: number;
    pickInRound: number;
    originalOwnerId: string;
    currentOwnerId: string;
    teamName: string;
    reason: string;
    odds?: number;
  }[]>(),
  
  // Race replay data (method 3 only)
  raceReplay: jsonb("race_replay").$type<{
    runners: {
      teamId: string;
      teamName: string;
      avatar: string | null;
      luck: number;
    }[];
    config: {
      minYards: number;
      maxYards: number;
      speed: string;
      fieldLength: number;
    };
    turns: {
      turnNumber: number;
      results: {
        teamId: string;
        yards: number;
        position: number;
        finished: boolean;
      }[];
    }[];
    finalOrder: string[];
  }>(),
  
  executedAt: timestamp("executed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Draft Picks table
export const draftPicks = pgTable("draft_picks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  lotteryId: varchar("lottery_id").notNull().references(() => draftLotteries.id),
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  
  round: integer("round").notNull(),
  pickInRound: integer("pick_in_round").notNull(),
  overallPick: integer("overall_pick").notNull(),
  
  originalOwnerId: varchar("original_owner_id").notNull(),
  currentOwnerId: varchar("current_owner_id").notNull(),
  teamName: varchar("team_name").notNull(),
  
  reason: varchar("reason").notNull(),
  
  wasTradedAway: boolean("was_traded_away").notNull().default(false),
  tradedAt: timestamp("traded_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDraftLotterySchema = createInsertSchema(draftLotteries).omit({
  id: true,
  createdAt: true,
});

export const insertDraftPickSchema = createInsertSchema(draftPicks).omit({
  id: true,
  createdAt: true,
});

export type DraftLottery = typeof draftLotteries.$inferSelect;
export type InsertDraftLottery = z.infer<typeof insertDraftLotterySchema>;
export type DraftPick = typeof draftPicks.$inferSelect;
export type InsertDraftPick = z.infer<typeof insertDraftPickSchema>;

// Default ball distributions for weighted lottery
export const WEIGHTED_LOTTERY_PRESETS = {
  nba_default: [25, 20, 15, 12, 8, 5],
  steep: [30, 25, 18, 12, 8, 5, 2],
  flat: [17, 17, 16, 16, 17, 17],
} as const;

// =============================================
// PUBLIC LOTTERY EVENTS (Watch Party / Shareable)
// =============================================

export const PUBLIC_LOTTERY_MODES = ["random", "weighted", "race", "reveal"] as const;
export const PUBLIC_LOTTERY_STATUSES = ["draft", "scheduled", "live", "completed", "cancelled"] as const;

export type PublicLotteryMode = typeof PUBLIC_LOTTERY_MODES[number];
export type PublicLotteryStatus = typeof PUBLIC_LOTTERY_STATUSES[number];

// Main event table for shareable lottery events
export const lotteryEvents = pgTable("lottery_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shareCode: varchar("share_code").notNull().unique(),
  
  // Event details
  name: varchar("name").notNull(),
  mode: varchar("mode").notNull().$type<PublicLotteryMode>(),
  status: varchar("status").notNull().default("draft").$type<PublicLotteryStatus>(),
  
  // Optional Sleeper import
  sleeperLeagueId: varchar("sleeper_league_id"),
  sleeperLeagueName: varchar("sleeper_league_name"),
  
  // Scheduling
  scheduledAt: timestamp("scheduled_at"),
  autoStart: boolean("auto_start").notNull().default(true),
  
  // Lottery settings
  settings: jsonb("settings").$type<{
    // Weighted mode
    weights?: { teamId: string; weight: number }[];
    // Race mode
    luckModifiers?: { teamId: string; luck: number }[];
    raceSpeed?: "normal" | "fast" | "fastest";
    // Reveal mode
    revealSpeed?: "slow" | "normal" | "fast";
    showOdds?: boolean;
  }>().default({}),
  
  // Results (ordered team IDs after completion)
  results: jsonb("results").$type<{
    order: { teamId: string; teamName: string; pick: number }[];
    seed: string;
  }>(),
  
  // Race replay data
  raceReplay: jsonb("race_replay").$type<{
    turns: { teamId: string; position: number; event?: string }[][];
    events: { turnNumber: number; teamId: string; type: string; message: string }[];
  }>(),
  
  // Live reveal state for watch parties (synced across viewers)
  revealState: jsonb("reveal_state").$type<{
    phase: "waiting" | "intro" | "revealing" | "complete";
    currentRevealIndex: number;
    revealedPicks: number[];
  }>(),
  
  // Owner/creator
  createdByUserId: varchar("created_by_user_id").references(() => users.id),
  createdByName: varchar("created_by_name"),
  
  // Timing
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Teams participating in a lottery event
export const lotteryEventTeams = pgTable("lottery_event_teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  eventId: varchar("event_id").notNull().references(() => lotteryEvents.id, { onDelete: "cascade" }),
  
  teamName: varchar("team_name").notNull(),
  sleeperRosterId: varchar("sleeper_roster_id"),
  sleeperOwnerId: varchar("sleeper_owner_id"),
  sleeperDisplayName: varchar("sleeper_display_name"),
  sleeperAvatarUrl: varchar("sleeper_avatar_url"),
  
  // For weighted lottery
  weight: integer("weight").notNull().default(1),
  
  // Display order
  displayOrder: integer("display_order").notNull().default(0),
  
  createdAt: timestamp("created_at").defaultNow(),
});

// Viewers watching a live lottery event
export const lotteryEventViewers = pgTable("lottery_event_viewers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  eventId: varchar("event_id").notNull().references(() => lotteryEvents.id, { onDelete: "cascade" }),
  
  userId: varchar("user_id").references(() => users.id),
  displayName: varchar("display_name").notNull(),
  isCommissioner: boolean("is_commissioner").notNull().default(false),
  
  joinedAt: timestamp("joined_at").defaultNow(),
  lastSeenAt: timestamp("last_seen_at").defaultNow(),
});

export const insertLotteryEventSchema = createInsertSchema(lotteryEvents).omit({
  id: true,
  createdAt: true,
});

export const insertLotteryEventTeamSchema = createInsertSchema(lotteryEventTeams).omit({
  id: true,
  createdAt: true,
});

export const insertLotteryEventViewerSchema = createInsertSchema(lotteryEventViewers).omit({
  id: true,
  joinedAt: true,
  lastSeenAt: true,
});

export type LotteryEvent = typeof lotteryEvents.$inferSelect;
export type InsertLotteryEvent = z.infer<typeof insertLotteryEventSchema>;
export type LotteryEventTeam = typeof lotteryEventTeams.$inferSelect;
export type InsertLotteryEventTeam = z.infer<typeof insertLotteryEventTeamSchema>;
export type LotteryEventViewer = typeof lotteryEventViewers.$inferSelect;
export type InsertLotteryEventViewer = z.infer<typeof insertLotteryEventViewerSchema>;

// =============================================
// SHARED LOTTERY RESULTS
// =============================================

export const sharedLotteryResultsTable = pgTable("shared_lottery_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shareCode: varchar("share_code").notNull().unique(),
  leagueId: varchar("league_id"),
  leagueName: varchar("league_name"),
  method: varchar("method"),
  season: varchar("season"),
  results: jsonb("results").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSharedLotteryResultSchema = createInsertSchema(sharedLotteryResultsTable).omit({
  id: true,
  createdAt: true,
});

export type SharedLotteryResult = typeof sharedLotteryResultsTable.$inferSelect;
export type InsertSharedLotteryResult = z.infer<typeof insertSharedLotteryResultSchema>;

// =============================================
// MARKETPLACE TABLES
// =============================================

export const LISTING_TYPES = ["new_league", "open_spots", "orphan", "team_sale"] as const;
export const LISTING_STATUSES = ["active", "filled", "expired", "cancelled"] as const;
export const CLAIM_STATUSES = ["pending_payment", "paid_pending_approval", "approved", "rejected", "refunded", "completed", "pending_approval", "approved_pending_payment", "payment_expired", "cancelled"] as const;
export const PPR_TYPES = ["full", "half", "standard"] as const;
export const PLATFORMS = ["sleeper", "espn", "yahoo", "fantrax", "nfl", "cbs", "other"] as const;
export const SPORTS = ["nfl", "nba", "mlb", "nhl"] as const;
export const FORMATS = ["dynasty", "redraft", "keeper", "bestball"] as const;

export type ListingType = typeof LISTING_TYPES[number];
export type ListingStatus = typeof LISTING_STATUSES[number];
export type ClaimStatus = typeof CLAIM_STATUSES[number];
export type PPRType = typeof PPR_TYPES[number];
export type Platform = typeof PLATFORMS[number];
export type Sport = typeof SPORTS[number];
export type Format = typeof FORMATS[number];

// Marketplace Listings table
export const marketplaceListings = pgTable("marketplace_listings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: varchar("type").notNull().$type<ListingType>(),
  status: varchar("status").notNull().default("active").$type<ListingStatus>(),
  
  // League reference
  leagueId: varchar("league_id").notNull().references(() => leagues.id),
  
  // For orphan/team sale - specific roster ID from Sleeper
  rosterId: integer("roster_id"),
  
  // Pricing (in cents)
  price: integer("price").notNull(),
  
  // Listing content
  title: varchar("title").notNull(),
  description: text("description"),
  spotsAvailable: integer("spots_available").notNull().default(1),
  
  // Denormalized filters for fast marketplace queries
  sport: varchar("sport").notNull().default("nfl").$type<Sport>(),
  format: varchar("format").notNull().default("redraft").$type<Format>(),
  buyIn: integer("buy_in").notNull(), // Annual buy-in for filtering (cents)
  teamCount: integer("team_count").notNull().default(12),
  isSuperflex: boolean("is_superflex").notNull().default(false),
  isTEP: boolean("is_tep").notNull().default(false),
  pprType: varchar("ppr_type").$type<PPRType>(),
  platform: varchar("platform").notNull().default("sleeper").$type<Platform>(),
  draftDate: timestamp("draft_date"),
  
  // For team sales - seller info
  sellerId: varchar("seller_id").references(() => users.id),
  sellerMessage: text("seller_message"),
  
  // Visibility & promotion
  isFeatured: boolean("is_featured").notNull().default(false),
  featuredUntil: timestamp("featured_until"),
  viewCount: integer("view_count").notNull().default(0),
  
  // Welcome packet for new members
  welcomeMessage: text("welcome_message"),
  groupChatLink: varchar("group_chat_link"),
  
  // Timestamps
  expiresAt: timestamp("expires_at"),
  filledAt: timestamp("filled_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Listing Claims table
export const listingClaims = pgTable("listing_claims", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  // References
  listingId: varchar("listing_id").notNull().references(() => marketplaceListings.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  
  // Status tracking
  status: varchar("status").notNull().default("pending_payment").$type<ClaimStatus>(),
  
  // Payment info (in cents)
  amount: integer("amount").notNull(), // Total amount including fee
  platformFee: integer("platform_fee").notNull(), // 5% marketplace fee
  stripePaymentIntentId: varchar("stripe_payment_intent_id"),
  stripeSessionId: varchar("stripe_session_id"),
  paidAt: timestamp("paid_at"),
  
  // Approval (for team sales/orphans requiring commissioner approval)
  requiresApproval: boolean("requires_approval").notNull().default(false),
  approvedAt: timestamp("approved_at"),
  approvedById: varchar("approved_by_id").references(() => users.id),
  deniedAt: timestamp("denied_at"),
  denialReason: text("denial_reason"),
  
  // Payout to seller (for team sales)
  sellerPayoutId: varchar("seller_payout_id"),
  sellerPaidAt: timestamp("seller_paid_at"),
  
  // Application message from user
  applicationMessage: text("application_message"),
  
  // Payment deadline (set by commissioner on approval)
  paymentDeadline: timestamp("payment_deadline"),
  deadlineHours: integer("deadline_hours"),
  
  // Sleeper invite link (set by commissioner on approval)
  sleeperInviteLink: text("sleeper_invite_link"),
  
  // Deadline reminder tracking
  deadlineReminderSent: boolean("deadline_reminder_sent").default(false),
  
  // Invite tracking
  inviteSentAt: timestamp("invite_sent_at"),
  inviteAcceptedAt: timestamp("invite_accepted_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Reddit Posts tracking table
export const redditPosts = pgTable("reddit_posts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  
  listingId: varchar("listing_id").notNull().references(() => marketplaceListings.id),
  
  subreddit: varchar("subreddit").notNull(),
  postId: varchar("post_id"),
  postUrl: varchar("post_url"),
  postTitle: varchar("post_title"),
  
  // For Reddit API integration (Phase 2)
  postedViaApi: boolean("posted_via_api").notNull().default(false),
  lastUpdatedAt: timestamp("last_updated_at"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

// Insert schemas
export const insertMarketplaceListingSchema = createInsertSchema(marketplaceListings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertListingClaimSchema = createInsertSchema(listingClaims).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertRedditPostSchema = createInsertSchema(redditPosts).omit({
  id: true,
  createdAt: true,
});

// Types
export type MarketplaceListing = typeof marketplaceListings.$inferSelect;
export type InsertMarketplaceListing = z.infer<typeof insertMarketplaceListingSchema>;
export type ListingClaim = typeof listingClaims.$inferSelect;
export type InsertListingClaim = z.infer<typeof insertListingClaimSchema>;
export type RedditPost = typeof redditPosts.$inferSelect;
export type InsertRedditPost = z.infer<typeof insertRedditPostSchema>;

// Marketplace fee constant (5%)
export const MARKETPLACE_FEE_PERCENT = 5;

// Saved Listings table
export const savedListings = pgTable("saved_listings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  listingId: varchar("listing_id").notNull().references(() => marketplaceListings.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSavedListingSchema = createInsertSchema(savedListings).omit({
  id: true,
  createdAt: true,
});

export type SavedListing = typeof savedListings.$inferSelect;
export type InsertSavedListing = z.infer<typeof insertSavedListingSchema>;

// ============================================
// Dynasty Valuation & Trade Calculator Tables
// ============================================

// Player dynasty values (from KTC/FantasyCalc or custom model)
export const playerValues = pgTable("player_values", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sleeperId: varchar("sleeper_id").notNull().unique(),
  fullName: varchar("full_name").notNull(),
  position: varchar("position").notNull(), // QB, RB, WR, TE
  team: varchar("team"), // NFL team abbreviation
  age: integer("age"),
  value: integer("value").notNull(), // Dynasty value in arbitrary units (higher = more valuable)
  valueSf: integer("value_sf"), // Superflex value (QBs worth more)
  tier: varchar("tier"), // Elite, Star, Starter, Bench, etc.
  source: varchar("source").notNull().default("custom"), // ktc, fantasycalc, custom
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Standard pick values
export const pickValues = pgTable("pick_values", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  year: integer("year").notNull(), // 2025, 2026, 2027
  round: integer("round").notNull(), // 1, 2, 3, 4
  tier: varchar("tier").notNull(), // early, mid, late, unknown
  value: integer("value").notNull(), // Dynasty value
  valueSf: integer("value_sf"), // Superflex value
});

// Team archetype enum
export type TeamArchetype = "contender" | "rising" | "retooling" | "rebuilding" | "tanking";

// Valuation results for sharing
export const valuationResults = pgTable("valuation_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shareCode: varchar("share_code").notNull().unique(),
  
  // League info (optional - can be from Sleeper)
  sleeperLeagueId: varchar("sleeper_league_id"),
  leagueName: varchar("league_name"),
  leagueSize: integer("league_size"),
  isSuperFlex: boolean("is_super_flex").notNull().default(false),
  buyIn: integer("buy_in"),
  
  // Team info
  teamName: varchar("team_name").notNull(),
  ownerName: varchar("owner_name"),
  avatarUrl: varchar("avatar_url"),
  
  // Valuation totals
  totalValue: integer("total_value").notNull(),
  rosterValue: integer("roster_value").notNull(),
  pickValue: integer("pick_value").notNull(),
  
  // Team archetype
  archetype: varchar("archetype").notNull().$type<TeamArchetype>(),
  archetypeDescription: text("archetype_description"),
  
  // League ranking
  leagueRank: integer("league_rank"),
  
  // Detailed breakdown (JSON for flexibility)
  rosterBreakdown: jsonb("roster_breakdown").$type<{
    position: string;
    players: { name: string; team: string; value: number; age?: number }[];
    total: number;
  }[]>(),
  pickBreakdown: jsonb("pick_breakdown").$type<{
    year: number;
    round: number;
    tier: string;
    originalOwner?: string;
    value: number;
  }[]>(),
  
  // Market comparison
  suggestedPrice: integer("suggested_price"),
  priceRangeLow: integer("price_range_low"),
  priceRangeHigh: integer("price_range_high"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

// Trade analysis results for sharing
export const tradeResults = pgTable("trade_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  shareCode: varchar("share_code").notNull().unique(),
  
  // League context (optional)
  sleeperLeagueId: varchar("sleeper_league_id"),
  leagueName: varchar("league_name"),
  isSuperFlex: boolean("is_super_flex").notNull().default(false),
  
  // Team A
  teamAName: varchar("team_a_name").notNull(),
  teamAAssets: jsonb("team_a_assets").notNull().$type<{
    players: { name: string; position: string; team: string; value: number }[];
    picks: { year: number; round: number; tier: string; value: number; originalOwner?: string }[];
  }>(),
  teamATotal: integer("team_a_total").notNull(),
  
  // Team B
  teamBName: varchar("team_b_name").notNull(),
  teamBAssets: jsonb("team_b_assets").notNull().$type<{
    players: { name: string; position: string; team: string; value: number }[];
    picks: { year: number; round: number; tier: string; value: number; originalOwner?: string }[];
  }>(),
  teamBTotal: integer("team_b_total").notNull(),
  
  // Analysis
  valueDifferential: integer("value_differential").notNull(), // Positive = Team A wins
  winner: varchar("winner").notNull(), // "A", "B", or "even"
  winnerPercentage: integer("winner_percentage"), // How much they "won" by as %
  
  // Team needs analysis (optional)
  teamANeeds: jsonb("team_a_needs").$type<string[]>(),
  teamBNeeds: jsonb("team_b_needs").$type<string[]>(),
  
  // Verdict
  verdict: text("verdict"),
  
  createdAt: timestamp("created_at").defaultNow(),
});

// Insert schemas
export const insertPlayerValueSchema = createInsertSchema(playerValues).omit({
  id: true,
  updatedAt: true,
});

export const insertPickValueSchema = createInsertSchema(pickValues).omit({
  id: true,
});

export const insertValuationResultSchema = createInsertSchema(valuationResults).omit({
  id: true,
  createdAt: true,
});

export const insertTradeResultSchema = createInsertSchema(tradeResults).omit({
  id: true,
  createdAt: true,
});

// Types
export type PlayerValue = typeof playerValues.$inferSelect;
export type InsertPlayerValue = z.infer<typeof insertPlayerValueSchema>;
export type PickValue = typeof pickValues.$inferSelect;
export type InsertPickValue = z.infer<typeof insertPickValueSchema>;
export type ValuationResult = typeof valuationResults.$inferSelect;
export type InsertValuationResult = z.infer<typeof insertValuationResultSchema>;
export type TradeResult = typeof tradeResults.$inferSelect;
export type InsertTradeResult = z.infer<typeof insertTradeResultSchema>;

export const rankingsSnapshots = pgTable("rankings_snapshots", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  leagueId: text("league_id").notNull(),
  sleeperLeagueId: text("sleeper_league_id"),
  snapshotData: jsonb("snapshot_data").notNull(),
  snapshotDate: date("snapshot_date").notNull().default(sql`CURRENT_DATE`),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  unique("rankings_snapshots_user_league_date").on(table.userId, table.leagueId, table.snapshotDate),
]);

export const insertRankingsSnapshotSchema = createInsertSchema(rankingsSnapshots).omit({
  id: true,
  createdAt: true,
  snapshotDate: true,
});

export type RankingsSnapshot = typeof rankingsSnapshots.$inferSelect;
export type InsertRankingsSnapshot = z.infer<typeof insertRankingsSnapshotSchema>;

export const TICKET_CATEGORIES = ["payment", "league", "payout", "account", "marketplace", "bug", "feature_request", "other"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const TICKET_STATUSES = ["open", "in_progress", "waiting_on_user", "resolved", "closed"] as const;

export const supportTickets = pgTable("support_tickets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  subject: varchar("subject", { length: 200 }).notNull(),
  category: varchar("category", { length: 30 }).notNull().default("other"),
  priority: varchar("priority", { length: 10 }).notNull().default("medium"),
  status: varchar("status", { length: 20 }).notNull().default("open"),
  leagueId: varchar("league_id"),
  assignedAdminId: varchar("assigned_admin_id"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const ticketMessages = pgTable("ticket_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ticketId: varchar("ticket_id").notNull().references(() => supportTickets.id),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  message: text("message").notNull(),
  isAdminReply: boolean("is_admin_reply").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSupportTicketSchema = createInsertSchema(supportTickets).omit({
  id: true,
  status: true,
  assignedAdminId: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTicketMessageSchema = createInsertSchema(ticketMessages).omit({
  id: true,
  isAdminReply: true,
  createdAt: true,
});

export type SupportTicket = typeof supportTickets.$inferSelect;
export type InsertSupportTicket = z.infer<typeof insertSupportTicketSchema>;
export type TicketMessage = typeof ticketMessages.$inferSelect;
export type InsertTicketMessage = z.infer<typeof insertTicketMessageSchema>;

// Marketplace in-app messaging between buyer and commissioner
export const listingMessages = pgTable("listing_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  claimId: varchar("claim_id").notNull().references(() => listingClaims.id),
  listingId: varchar("listing_id").notNull().references(() => marketplaceListings.id),
  senderId: varchar("sender_id").notNull().references(() => users.id),
  senderName: varchar("sender_name").notNull(),
  message: text("message").notNull(),
  isFromCommissioner: boolean("is_from_commissioner").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertListingMessageSchema = createInsertSchema(listingMessages).omit({
  id: true,
  createdAt: true,
});

export type ListingMessage = typeof listingMessages.$inferSelect;
export type InsertListingMessage = z.infer<typeof insertListingMessageSchema>;

// Marketplace waitlist — users wanting to be notified when a spot opens
export const listingWaitlist = pgTable("listing_waitlist", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  listingId: varchar("listing_id").notNull().references(() => marketplaceListings.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  email: varchar("email"),
  notified: boolean("notified").notNull().default(false),
  notifiedAt: timestamp("notified_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type ListingWaitlistEntry = typeof listingWaitlist.$inferSelect;

// ── Fantasy Finance Tracker (public, no signup required) ───────────────────
export const fantasyProfiles = pgTable("fantasy_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),   // null for guest profiles
  displayName: varchar("display_name").notNull(),
  shareToken: varchar("share_token").notNull().unique(),    // short code for public sharing
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertFantasyProfileSchema = createInsertSchema(fantasyProfiles).omit({
  id: true,
  createdAt: true,
});
export type FantasyProfile = typeof fantasyProfiles.$inferSelect;
export type InsertFantasyProfile = z.infer<typeof insertFantasyProfileSchema>;

export const fantasyEntries = pgTable("fantasy_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").notNull().references(() => fantasyProfiles.id),
  year: integer("year").notNull(),
  leagueName: varchar("league_name").notNull(),
  platform: varchar("platform").notNull().default("Sleeper"), // Sleeper, ESPN, Yahoo, Other
  duesPaid: integer("dues_paid").notNull().default(0),        // cents
  winnings: integer("winnings").notNull().default(0),         // cents
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertFantasyEntrySchema = createInsertSchema(fantasyEntries).omit({
  id: true,
  createdAt: true,
});
export type FantasyEntry = typeof fantasyEntries.$inferSelect;
export type InsertFantasyEntry = z.infer<typeof insertFantasyEntrySchema>;

// ── Dynasty Team P&L Investments ────────────────────────────────────────────
export const dynastyInvestments = pgTable("dynasty_investments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").notNull().references(() => fantasyProfiles.id),
  leagueName: varchar("league_name").notNull(),
  platform: varchar("platform").notNull().default("Sleeper"),
  yearJoined: integer("year_joined").notNull(),
  entryFeeCents: integer("entry_fee_cents").notNull().default(0),      // purchase price / buy-in cost
  annualDuesCents: integer("annual_dues_cents").notNull().default(0),  // per-year dues
  yearsHeld: integer("years_held").notNull().default(1),               // total years held
  salePriceCents: integer("sale_price_cents"),                         // null if still active
  estCurrentValueCents: integer("est_current_value_cents"),            // owner's estimate while active
  status: varchar("status").notNull().default("active"),               // "active" | "sold"
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDynastyInvestmentSchema = createInsertSchema(dynastyInvestments).omit({
  id: true,
  createdAt: true,
});
export type DynastyInvestment = typeof dynastyInvestments.$inferSelect;
export type InsertDynastyInvestment = z.infer<typeof insertDynastyInvestmentSchema>;
