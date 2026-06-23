import { eq, and, desc, sql, lt, isNull, or, ne, gte, inArray } from "drizzle-orm";
import { db } from "./db";
import { 
  leagues, members, payments, payouts, leagueSeasons, seasonPayments, commissionerHistory, orphanTeamTransfers, payoutProposals, payoutVotes, auditLog, weeklyWinners, seasonAwards, draftPickTrades, tradeNotifications, walletTransactions, withdrawals, notifications, championshipSplits, splitProposalHistory, squaresGrids, squares, squaresPayouts, playoffSimulations, teamProbabilities, draftLotteries, draftPicks, marketplaceListings, listingClaims, redditPosts, lotteryEvents, lotteryEventTeams, lotteryEventViewers, valuationResults, tradeResults, savedListings, fantasyProfiles, fantasyEntries, dynastyInvestments, processedWebhookEvents, disputes,
  type Dispute, type InsertDispute,
  type League, type Member, type Payment, type Payout, type LeagueSeason, type SeasonPayment, type CommissionerHistory, type OrphanTeamTransfer, type PayoutProposal, type PayoutVote, type AuditLog, type WeeklyWinner, type SeasonAward, type DraftPickTrade, type TradeNotification, type WalletTransaction, type Withdrawal, type Notification, type ChampionshipSplit, type SplitProposalHistory, type SquaresGrid, type Square, type SquaresPayout, type PlayoffSimulation, type TeamProbability, type DraftLottery, type DraftPick, type MarketplaceListing, type ListingClaim, type RedditPost, type LotteryEvent, type LotteryEventTeam, type LotteryEventViewer, type ValuationResult, type TradeResult, type SavedListing, type FantasyProfile, type FantasyEntry, type DynastyInvestment,
  type InsertLeague, type InsertMember, type InsertPayment, type InsertPayout, type InsertLeagueSeason, type InsertSeasonPayment, type InsertCommissionerHistory, type InsertOrphanTeamTransfer, type InsertPayoutProposal, type InsertPayoutVote, type InsertAuditLog, type InsertWeeklyWinner, type InsertSeasonAward, type InsertDraftPickTrade, type InsertTradeNotification, type InsertWalletTransaction, type InsertWithdrawal, type InsertNotification, type InsertChampionshipSplit, type InsertSplitProposalHistory, type InsertSquaresGrid, type InsertSquare, type InsertSquaresPayout, type InsertPlayoffSimulation, type InsertTeamProbability, type InsertDraftLottery, type InsertDraftPick, type InsertMarketplaceListing, type InsertListingClaim, type InsertRedditPost, type InsertLotteryEvent, type InsertLotteryEventTeam, type InsertLotteryEventViewer, type InsertValuationResult, type InsertTradeResult, type InsertFantasyProfile, type InsertFantasyEntry, type InsertDynastyInvestment,
  type ListingType, type ListingStatus, type Sport, type Format, type PPRType, type Platform, type PublicLotteryStatus
} from "@shared/schema";
import { users, type User } from "@shared/models/auth";

export interface IStorage {
  createLeague(league: InsertLeague): Promise<League>;
  getLeague(id: string): Promise<League | undefined>;
  getAllLeagues(): Promise<League[]>;
  getLeaguesByCommissioner(commissionerId: string): Promise<League[]>;
  updateLeague(id: string, data: Partial<League>): Promise<League | undefined>;
  
  createMember(member: InsertMember): Promise<Member>;
  getMember(id: string): Promise<Member | undefined>;
  getMembersByLeague(leagueId: string): Promise<Member[]>;
  getMemberBySleeperAndLeague(sleeperId: string, leagueId: string): Promise<Member | undefined>;
  updateMember(id: string, data: Partial<Member>): Promise<Member | undefined>;
  
  createPayment(payment: InsertPayment): Promise<Payment>;
  getPayment(id: string): Promise<Payment | undefined>;
  getPaymentByStripeSession(sessionId: string): Promise<Payment | undefined>;
  updatePayment(id: string, data: Partial<Payment>): Promise<Payment | undefined>;
  
  createPayout(payout: InsertPayout): Promise<Payout>;
  getPayout(id: string): Promise<Payout | undefined>;
  getPayoutsByLeague(leagueId: string): Promise<Payout[]>;

  createLeagueSeason(season: InsertLeagueSeason): Promise<LeagueSeason>;
  getLeagueSeason(id: string): Promise<LeagueSeason | undefined>;
  getLeagueSeasonsByLeague(leagueId: string): Promise<LeagueSeason[]>;
  updateLeagueSeason(id: string, data: Partial<LeagueSeason>): Promise<LeagueSeason | undefined>;
  ensureThreeYearsExist(leagueId: string, buyIn: number): Promise<LeagueSeason[]>;

  createSeasonPayment(payment: InsertSeasonPayment): Promise<SeasonPayment>;
  getSeasonPaymentsByMember(memberId: string): Promise<SeasonPayment[]>;
  getSeasonPaymentsBySeason(seasonId: string): Promise<SeasonPayment[]>;
  updateSeasonPayment(id: string, data: Partial<SeasonPayment>): Promise<SeasonPayment | undefined>;
  getSeasonPaymentByStripeSession(sessionId: string): Promise<SeasonPayment | undefined>;

  createCommissionerTransfer(transfer: InsertCommissionerHistory): Promise<CommissionerHistory>;
  getCommissionerHistory(leagueId: string): Promise<CommissionerHistory[]>;

  createOrphanTeamTransfer(transfer: InsertOrphanTeamTransfer): Promise<OrphanTeamTransfer>;
  getOrphanTeamTransfer(id: string): Promise<OrphanTeamTransfer | undefined>;
  getOrphanTeamsByLeague(leagueId: string): Promise<OrphanTeamTransfer[]>;
  updateOrphanTeamTransfer(id: string, data: Partial<OrphanTeamTransfer>): Promise<OrphanTeamTransfer | undefined>;

  createPayoutProposal(proposal: InsertPayoutProposal): Promise<PayoutProposal>;
  getPayoutProposal(id: string): Promise<PayoutProposal | undefined>;
  getPayoutProposalsByLeague(leagueId: string): Promise<PayoutProposal[]>;
  updatePayoutProposal(id: string, data: Partial<PayoutProposal>): Promise<PayoutProposal | undefined>;

  createPayoutVote(vote: InsertPayoutVote): Promise<PayoutVote>;
  getVotesByProposal(proposalId: string): Promise<PayoutVote[]>;
  getVoteByMemberAndProposal(memberId: string, proposalId: string): Promise<PayoutVote | undefined>;

  createAuditLog(log: InsertAuditLog): Promise<AuditLog>;
  getAuditLogsByLeague(leagueId: string): Promise<AuditLog[]>;

  createWeeklyWinner(winner: InsertWeeklyWinner): Promise<WeeklyWinner>;
  getWeeklyWinnersByLeague(leagueId: string): Promise<WeeklyWinner[]>;
  getWeeklyWinnersBySeason(seasonId: string): Promise<WeeklyWinner[]>;
  updateWeeklyWinner(id: string, data: Partial<WeeklyWinner>): Promise<WeeklyWinner | undefined>;

  createSeasonAward(award: InsertSeasonAward): Promise<SeasonAward>;
  getSeasonAwardsByLeague(leagueId: string): Promise<SeasonAward[]>;
  getSeasonAwardsBySeason(seasonId: string): Promise<SeasonAward[]>;
  updateSeasonAward(id: string, data: Partial<SeasonAward>): Promise<SeasonAward | undefined>;

  createDraftPickTrade(trade: InsertDraftPickTrade): Promise<DraftPickTrade>;
  getDraftPickTrade(id: string): Promise<DraftPickTrade | undefined>;
  getDraftPickTradesByLeague(leagueId: string): Promise<DraftPickTrade[]>;
  getDraftPickTradeBySleeperTransaction(leagueId: string, transactionId: string): Promise<DraftPickTrade | undefined>;
  getDraftPickTradeByPickDetails(leagueId: string, transactionId: string, seasonYear: string, round: number, originalOwnerRosterId: number, previousOwnerRosterId: number): Promise<DraftPickTrade | undefined>;
  getPendingPaymentTrades(): Promise<DraftPickTrade[]>;
  getTradesNeedingReminder(reminderDaysBefore: number[]): Promise<DraftPickTrade[]>;
  getOverdueTrades(): Promise<DraftPickTrade[]>;
  updateDraftPickTrade(id: string, data: Partial<DraftPickTrade>): Promise<DraftPickTrade | undefined>;

  createTradeNotification(notification: InsertTradeNotification): Promise<TradeNotification>;
  getTradeNotificationsByTrade(tradeId: string): Promise<TradeNotification[]>;
  updateTradeNotification(id: string, data: Partial<TradeNotification>): Promise<TradeNotification | undefined>;
  getLeaguesWithFuturePickTrades(): Promise<League[]>;

  getWalletBalance(userId: string): Promise<number>;
  updateWalletBalance(userId: string, amount: number): Promise<number>;
  /**
   * Atomically adjust a wallet by a delta (positive = credit, negative = debit).
   * Performs `wallet_balance = wallet_balance + delta` in a single UPDATE so concurrent
   * callers cannot lose updates or double-spend. By default debits are rejected if they
   * would drive the balance negative (returns null and makes no change). Returns the new
   * balance on success.
   */
  adjustWalletBalance(userId: string, delta: number, opts?: { allowNegative?: boolean }): Promise<number | null>;
  /**
   * Atomically claim a Stripe event id for processing. Returns true if this call inserted the
   * row (i.e. the event has not been handled before), false if it was already processed.
   * Used to make webhook side effects idempotent against Stripe's at-least-once delivery.
   */
  markWebhookEventProcessed(eventId: string, type?: string): Promise<boolean>;
  /** Release a previously claimed Stripe event id (used when handling failed, to allow a retry). */
  unmarkWebhookEventProcessed(eventId: string): Promise<void>;
  getUserStripeConnectId(userId: string): Promise<string | null>;
  updateUserStripeConnectId(userId: string, connectId: string): Promise<void>;

  createWalletTransaction(transaction: InsertWalletTransaction): Promise<WalletTransaction>;
  getWalletTransactions(userId: string): Promise<WalletTransaction[]>;

  createWithdrawal(withdrawal: InsertWithdrawal): Promise<Withdrawal>;
  getWithdrawal(id: string): Promise<Withdrawal | undefined>;
  getWithdrawalsByUser(userId: string): Promise<Withdrawal[]>;
  updateWithdrawal(id: string, data: Partial<Withdrawal>): Promise<Withdrawal | undefined>;

  createNotification(notification: InsertNotification): Promise<Notification>;
  getNotificationsByUser(userId: string): Promise<Notification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;
  deleteReadNotifications(userId: string): Promise<number>;

  // Platform analytics
  getPlatformStats(): Promise<{
    totalWalletBalance: number;
    totalUsers: number;
    usersWithBalance: number;
    totalLeagues: number;
    totalPaidMembers: number;
    totalPot: number;
  }>;

  // Championship Splits
  createChampionshipSplit(split: InsertChampionshipSplit): Promise<ChampionshipSplit>;
  getChampionshipSplit(id: string): Promise<ChampionshipSplit | undefined>;
  getChampionshipSplitByLeagueSeasonType(leagueId: string, season: number, matchupType: string): Promise<ChampionshipSplit | undefined>;
  updateChampionshipSplit(id: string, data: Partial<ChampionshipSplit>): Promise<ChampionshipSplit | undefined>;

  createSplitProposalHistory(history: InsertSplitProposalHistory): Promise<SplitProposalHistory>;
  getSplitProposalHistory(splitId: string): Promise<SplitProposalHistory[]>;

  // Super Bowl Squares
  createSquaresGrid(grid: InsertSquaresGrid): Promise<SquaresGrid>;
  getSquaresGrid(id: string): Promise<SquaresGrid | undefined>;
  getSquaresGridsByCreator(creatorId: string): Promise<SquaresGrid[]>;
  getActiveSquaresGrids(): Promise<SquaresGrid[]>;
  updateSquaresGrid(id: string, data: Partial<SquaresGrid>): Promise<SquaresGrid | undefined>;
  
  createSquare(square: InsertSquare): Promise<Square>;
  createSquares(squares: InsertSquare[]): Promise<Square[]>;
  getSquare(id: string): Promise<Square | undefined>;
  getSquareByPosition(gridId: string, row: number, col: number): Promise<Square | undefined>;
  getSquaresByGrid(gridId: string): Promise<Square[]>;
  getSquaresByUser(gridId: string, userId: string): Promise<Square[]>;
  updateSquare(id: string, data: Partial<Square>): Promise<Square | undefined>;
  updateSquares(ids: string[], data: Partial<Square>): Promise<Square[]>;
  
  createSquaresPayout(payout: InsertSquaresPayout): Promise<SquaresPayout>;
  getSquaresPayoutsByGrid(gridId: string): Promise<SquaresPayout[]>;
  updateSquaresPayout(id: string, data: Partial<SquaresPayout>): Promise<SquaresPayout | undefined>;
  
  createPlayoffSimulation(simulation: InsertPlayoffSimulation): Promise<PlayoffSimulation>;
  getLatestSimulation(leagueId: string): Promise<PlayoffSimulation | undefined>;
  getSimulationsByLeague(leagueId: string): Promise<PlayoffSimulation[]>;
  
  createTeamProbabilities(probabilities: InsertTeamProbability[]): Promise<TeamProbability[]>;
  getTeamProbabilitiesBySimulation(simulationId: string): Promise<TeamProbability[]>;
  getTeamProbability(simulationId: string, rosterId: number): Promise<TeamProbability | undefined>;
  
  // Draft Lottery
  createDraftLottery(lottery: InsertDraftLottery): Promise<DraftLottery>;
  getDraftLottery(id: string): Promise<DraftLottery | undefined>;
  getDraftLotteryByLeagueSeason(leagueId: string, season: number): Promise<DraftLottery | undefined>;
  getDraftLotteriesByLeague(leagueId: string): Promise<DraftLottery[]>;
  updateDraftLottery(id: string, data: Partial<DraftLottery>): Promise<DraftLottery | undefined>;
  deleteDraftLottery(id: string): Promise<void>;
  
  createDraftPicks(picks: InsertDraftPick[]): Promise<DraftPick[]>;
  getDraftPicksByLottery(lotteryId: string): Promise<DraftPick[]>;
  getDraftPicksByLeague(leagueId: string): Promise<DraftPick[]>;
  updateDraftPick(id: string, data: Partial<DraftPick>): Promise<DraftPick | undefined>;

  // Marketplace
  createMarketplaceListing(listing: InsertMarketplaceListing): Promise<MarketplaceListing>;
  getMarketplaceListing(id: string): Promise<MarketplaceListing | undefined>;
  getMarketplaceListingsByLeague(leagueId: string): Promise<MarketplaceListing[]>;
  getMarketplaceListingsBySeller(sellerId: string): Promise<MarketplaceListing[]>;
  browseMarketplaceListings(filters: {
    type?: ListingType | ListingType[];
    sport?: Sport;
    format?: Format;
    buyInMin?: number;
    buyInMax?: number;
    isSuperflex?: boolean;
    isTEP?: boolean;
    pprType?: PPRType;
    platform?: Platform;
    sort?: 'newest' | 'draftDate' | 'buyInAsc' | 'buyInDesc' | 'mostViewed';
    limit?: number;
    offset?: number;
    search?: string;
  }): Promise<{ listings: MarketplaceListing[]; total: number }>;
  getExpiredPaymentClaims(): Promise<ListingClaim[]>;
  getApproachingDeadlineClaims(): Promise<ListingClaim[]>;
  updateMarketplaceListing(id: string, data: Partial<MarketplaceListing>): Promise<MarketplaceListing | undefined>;
  deleteMarketplaceListing(id: string): Promise<void>;

  createListingClaim(claim: InsertListingClaim): Promise<ListingClaim>;
  getListingClaim(id: string): Promise<ListingClaim | undefined>;
  getListingClaimByStripeSession(sessionId: string): Promise<ListingClaim | undefined>;
  getListingClaimsByListing(listingId: string): Promise<ListingClaim[]>;
  getListingClaimsByUser(userId: string): Promise<ListingClaim[]>;
  getPendingApprovalClaims(commissionerId: string): Promise<ListingClaim[]>;
  updateListingClaim(id: string, data: Partial<ListingClaim>): Promise<ListingClaim | undefined>;

  saveListing(userId: string, listingId: string): Promise<SavedListing>;
  unsaveListing(userId: string, listingId: string): Promise<void>;
  getSavedListings(userId: string): Promise<SavedListing[]>;
  getSavedListingsByListing(listingId: string): Promise<SavedListing[]>;
  isListingSaved(userId: string, listingId: string): Promise<boolean>;

  createRedditPost(post: InsertRedditPost): Promise<RedditPost>;
  getRedditPostsByListing(listingId: string): Promise<RedditPost[]>;

  // Lottery Events (Public/Shareable)
  createLotteryEvent(event: InsertLotteryEvent): Promise<LotteryEvent>;
  getLotteryEvent(id: string): Promise<LotteryEvent | undefined>;
  getLotteryEventByShareCode(shareCode: string): Promise<LotteryEvent | undefined>;
  getLotteryEventsByUser(userId: string): Promise<LotteryEvent[]>;
  getUpcomingLotteryEvents(): Promise<LotteryEvent[]>;
  updateLotteryEvent(id: string, data: Partial<LotteryEvent>): Promise<LotteryEvent | undefined>;
  deleteLotteryEvent(id: string): Promise<void>;

  // Lottery Event Teams
  createLotteryEventTeam(team: InsertLotteryEventTeam): Promise<LotteryEventTeam>;
  getLotteryEventTeams(eventId: string): Promise<LotteryEventTeam[]>;
  updateLotteryEventTeam(id: string, data: Partial<LotteryEventTeam>): Promise<LotteryEventTeam | undefined>;
  deleteLotteryEventTeam(id: string): Promise<void>;
  deleteAllTeamsForEvent(eventId: string): Promise<void>;

  // Lottery Event Viewers
  createLotteryEventViewer(viewer: InsertLotteryEventViewer): Promise<LotteryEventViewer>;
  getLotteryEventViewers(eventId: string): Promise<LotteryEventViewer[]>;
  updateLotteryEventViewer(id: string, data: Partial<LotteryEventViewer>): Promise<LotteryEventViewer | undefined>;
  deleteLotteryEventViewer(id: string): Promise<void>;

  // Valuation Results
  createValuationResult(result: InsertValuationResult): Promise<ValuationResult>;
  getValuationResultByShareCode(shareCode: string): Promise<ValuationResult | undefined>;

  // Trade Results
  createTradeResult(result: InsertTradeResult): Promise<TradeResult>;
  getTradeResultByShareCode(shareCode: string): Promise<TradeResult | undefined>;

  // User methods
  getUser(id: string): Promise<User | undefined>;
  updateUser(id: string, data: Partial<User>): Promise<User | undefined>;

  // Fantasy Finance Tracker
  getFantasyProfileByToken(token: string): Promise<FantasyProfile | undefined>;
  getFantasyProfileByUser(userId: string): Promise<FantasyProfile | undefined>;
  createFantasyProfile(data: InsertFantasyProfile): Promise<FantasyProfile>;
  getFantasyEntries(profileId: string): Promise<FantasyEntry[]>;
  createFantasyEntry(data: InsertFantasyEntry): Promise<FantasyEntry>;
  updateFantasyEntry(id: string, data: Partial<InsertFantasyEntry>): Promise<FantasyEntry | undefined>;
  deleteFantasyEntry(id: string): Promise<void>;
  getDynastyInvestments(profileId: string): Promise<DynastyInvestment[]>;
  createDynastyInvestment(data: InsertDynastyInvestment): Promise<DynastyInvestment>;
  updateDynastyInvestment(id: string, data: Partial<InsertDynastyInvestment>): Promise<DynastyInvestment | undefined>;
  deleteDynastyInvestment(id: string): Promise<void>;
}

class DatabaseStorage implements IStorage {
  async createLeague(league: InsertLeague): Promise<League> {
    const [created] = await db.insert(leagues).values(league as any).returning();
    return created;
  }

  async getLeague(id: string): Promise<League | undefined> {
    const [league] = await db.select().from(leagues).where(eq(leagues.id, id));
    return league;
  }

  async getAllLeagues(): Promise<League[]> {
    return db.select().from(leagues);
  }

  async getLeaguesByCommissioner(commissionerId: string): Promise<League[]> {
    return db.select().from(leagues).where(eq(leagues.commissionerId, commissionerId));
  }

  async updateLeague(id: string, data: Partial<League>): Promise<League | undefined> {
    const [updated] = await db.update(leagues)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(leagues.id, id))
      .returning();
    return updated;
  }

  async createMember(member: InsertMember): Promise<Member> {
    const [created] = await db.insert(members).values(member).returning();
    return created;
  }

  async getMember(id: string): Promise<Member | undefined> {
    const [member] = await db.select().from(members).where(eq(members.id, id));
    return member;
  }

  async getMembersByLeague(leagueId: string): Promise<Member[]> {
    return db.select().from(members).where(eq(members.leagueId, leagueId));
  }

  async getMemberBySleeperAndLeague(sleeperId: string, leagueId: string): Promise<Member | undefined> {
    const [member] = await db.select().from(members)
      .where(and(eq(members.sleeperId, sleeperId), eq(members.leagueId, leagueId)));
    return member;
  }

  async updateMember(id: string, data: Partial<Member>): Promise<Member | undefined> {
    const [updated] = await db.update(members)
      .set(data)
      .where(eq(members.id, id))
      .returning();
    return updated;
  }

  async createPayment(payment: InsertPayment): Promise<Payment> {
    const [created] = await db.insert(payments).values(payment).returning();
    return created;
  }

  async getPayment(id: string): Promise<Payment | undefined> {
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    return payment;
  }

  async getPaymentByStripeSession(sessionId: string): Promise<Payment | undefined> {
    const [payment] = await db.select().from(payments)
      .where(eq(payments.stripeSessionId, sessionId));
    return payment;
  }

  async updatePayment(id: string, data: Partial<Payment>): Promise<Payment | undefined> {
    const [updated] = await db.update(payments)
      .set(data)
      .where(eq(payments.id, id))
      .returning();
    return updated;
  }

  async createPayout(payout: InsertPayout): Promise<Payout> {
    const [created] = await db.insert(payouts).values(payout).returning();
    return created;
  }

  async getPayout(id: string): Promise<Payout | undefined> {
    const [payout] = await db.select().from(payouts).where(eq(payouts.id, id));
    return payout;
  }

  async getPayoutsByLeague(leagueId: string): Promise<Payout[]> {
    return db.select().from(payouts).where(eq(payouts.leagueId, leagueId));
  }

  async createLeagueSeason(season: InsertLeagueSeason): Promise<LeagueSeason> {
    const [created] = await db.insert(leagueSeasons).values(season as any).returning();
    return created;
  }

  async getLeagueSeason(id: string): Promise<LeagueSeason | undefined> {
    const [season] = await db.select().from(leagueSeasons).where(eq(leagueSeasons.id, id));
    return season;
  }

  async getLeagueSeasonsByLeague(leagueId: string): Promise<LeagueSeason[]> {
    return db.select().from(leagueSeasons)
      .where(eq(leagueSeasons.leagueId, leagueId))
      .orderBy(desc(leagueSeasons.year));
  }

  async updateLeagueSeason(id: string, data: Partial<LeagueSeason>): Promise<LeagueSeason | undefined> {
    const [updated] = await db.update(leagueSeasons)
      .set(data)
      .where(eq(leagueSeasons.id, id))
      .returning();
    return updated;
  }

  async ensureThreeYearsExist(leagueId: string, buyIn: number): Promise<LeagueSeason[]> {
    const currentYear = new Date().getFullYear();
    const requiredYears = [currentYear, currentYear + 1, currentYear + 2];
    
    const existingSeasons = await this.getLeagueSeasonsByLeague(leagueId);
    const existingYears = existingSeasons.map(s => parseInt(s.year));
    
    const createdSeasons: LeagueSeason[] = [];
    
    for (const year of requiredYears) {
      if (!existingYears.includes(year)) {
        const season = await this.createLeagueSeason({
          leagueId,
          year: String(year),
          buyIn,
          status: year === currentYear ? "active" : "upcoming",
        });
        createdSeasons.push(season);
      }
    }
    
    if (createdSeasons.length > 0) {
      return this.getLeagueSeasonsByLeague(leagueId);
    }
    
    return existingSeasons;
  }

  async createSeasonPayment(payment: InsertSeasonPayment): Promise<SeasonPayment> {
    const [created] = await db.insert(seasonPayments).values(payment).returning();
    return created;
  }

  async getSeasonPaymentsByMember(memberId: string): Promise<SeasonPayment[]> {
    return db.select().from(seasonPayments)
      .where(eq(seasonPayments.memberId, memberId))
      .orderBy(desc(seasonPayments.createdAt));
  }

  async getSeasonPaymentsBySeason(seasonId: string): Promise<SeasonPayment[]> {
    return db.select().from(seasonPayments)
      .where(eq(seasonPayments.seasonId, seasonId));
  }

  async updateSeasonPayment(id: string, data: Partial<SeasonPayment>): Promise<SeasonPayment | undefined> {
    const [updated] = await db.update(seasonPayments)
      .set(data)
      .where(eq(seasonPayments.id, id))
      .returning();
    return updated;
  }

  async getSeasonPaymentByStripeSession(sessionId: string): Promise<SeasonPayment | undefined> {
    const [payment] = await db.select().from(seasonPayments)
      .where(eq(seasonPayments.stripeSessionId, sessionId));
    return payment;
  }

  async createCommissionerTransfer(transfer: InsertCommissionerHistory): Promise<CommissionerHistory> {
    const [created] = await db.insert(commissionerHistory).values(transfer).returning();
    return created;
  }

  async getCommissionerHistory(leagueId: string): Promise<CommissionerHistory[]> {
    return db.select().from(commissionerHistory)
      .where(eq(commissionerHistory.leagueId, leagueId))
      .orderBy(desc(commissionerHistory.transferredAt));
  }

  async createOrphanTeamTransfer(transfer: InsertOrphanTeamTransfer): Promise<OrphanTeamTransfer> {
    const [created] = await db.insert(orphanTeamTransfers).values(transfer).returning();
    return created;
  }

  async getOrphanTeamTransfer(id: string): Promise<OrphanTeamTransfer | undefined> {
    const [transfer] = await db.select().from(orphanTeamTransfers).where(eq(orphanTeamTransfers.id, id));
    return transfer;
  }

  async getOrphanTeamsByLeague(leagueId: string): Promise<OrphanTeamTransfer[]> {
    return db.select().from(orphanTeamTransfers)
      .where(eq(orphanTeamTransfers.leagueId, leagueId))
      .orderBy(desc(orphanTeamTransfers.createdAt));
  }

  async updateOrphanTeamTransfer(id: string, data: Partial<OrphanTeamTransfer>): Promise<OrphanTeamTransfer | undefined> {
    const [updated] = await db.update(orphanTeamTransfers)
      .set(data)
      .where(eq(orphanTeamTransfers.id, id))
      .returning();
    return updated;
  }

  async createPayoutProposal(proposal: InsertPayoutProposal): Promise<PayoutProposal> {
    const [created] = await db.insert(payoutProposals).values(proposal as any).returning();
    return created;
  }

  async getPayoutProposal(id: string): Promise<PayoutProposal | undefined> {
    const [proposal] = await db.select().from(payoutProposals).where(eq(payoutProposals.id, id));
    return proposal;
  }

  async getPayoutProposalsByLeague(leagueId: string): Promise<PayoutProposal[]> {
    return db.select().from(payoutProposals)
      .where(eq(payoutProposals.leagueId, leagueId))
      .orderBy(desc(payoutProposals.createdAt));
  }

  async updatePayoutProposal(id: string, data: Partial<PayoutProposal>): Promise<PayoutProposal | undefined> {
    const [updated] = await db.update(payoutProposals)
      .set(data)
      .where(eq(payoutProposals.id, id))
      .returning();
    return updated;
  }

  async createPayoutVote(vote: InsertPayoutVote): Promise<PayoutVote> {
    const [created] = await db.insert(payoutVotes).values(vote).returning();
    return created;
  }

  async getVotesByProposal(proposalId: string): Promise<PayoutVote[]> {
    return db.select().from(payoutVotes)
      .where(eq(payoutVotes.proposalId, proposalId))
      .orderBy(desc(payoutVotes.createdAt));
  }

  async getVoteByMemberAndProposal(memberId: string, proposalId: string): Promise<PayoutVote | undefined> {
    const [vote] = await db.select().from(payoutVotes)
      .where(and(eq(payoutVotes.memberId, memberId), eq(payoutVotes.proposalId, proposalId)));
    return vote;
  }

  async createAuditLog(log: InsertAuditLog): Promise<AuditLog> {
    const [created] = await db.insert(auditLog).values(log as any).returning();
    return created;
  }

  async getAuditLogsByLeague(leagueId: string): Promise<AuditLog[]> {
    return db.select().from(auditLog)
      .where(eq(auditLog.leagueId, leagueId))
      .orderBy(desc(auditLog.createdAt));
  }

  async createWeeklyWinner(winner: InsertWeeklyWinner): Promise<WeeklyWinner> {
    const [created] = await db.insert(weeklyWinners).values(winner as any).returning();
    return created;
  }

  async getWeeklyWinnersByLeague(leagueId: string): Promise<WeeklyWinner[]> {
    return db.select().from(weeklyWinners)
      .where(eq(weeklyWinners.leagueId, leagueId))
      .orderBy(desc(weeklyWinners.week));
  }

  async getWeeklyWinnersBySeason(seasonId: string): Promise<WeeklyWinner[]> {
    return db.select().from(weeklyWinners)
      .where(eq(weeklyWinners.seasonId, seasonId))
      .orderBy(desc(weeklyWinners.week));
  }

  async updateWeeklyWinner(id: string, data: Partial<WeeklyWinner>): Promise<WeeklyWinner | undefined> {
    const [updated] = await db.update(weeklyWinners)
      .set(data)
      .where(eq(weeklyWinners.id, id))
      .returning();
    return updated;
  }

  async createSeasonAward(award: InsertSeasonAward): Promise<SeasonAward> {
    const [created] = await db.insert(seasonAwards).values(award as any).returning();
    return created;
  }

  async getSeasonAwardsByLeague(leagueId: string): Promise<SeasonAward[]> {
    return db.select().from(seasonAwards)
      .where(eq(seasonAwards.leagueId, leagueId))
      .orderBy(desc(seasonAwards.createdAt));
  }

  async getSeasonAwardsBySeason(seasonId: string): Promise<SeasonAward[]> {
    return db.select().from(seasonAwards)
      .where(eq(seasonAwards.seasonId, seasonId))
      .orderBy(desc(seasonAwards.createdAt));
  }

  async updateSeasonAward(id: string, data: Partial<SeasonAward>): Promise<SeasonAward | undefined> {
    const [updated] = await db.update(seasonAwards)
      .set(data)
      .where(eq(seasonAwards.id, id))
      .returning();
    return updated;
  }

  async createDraftPickTrade(trade: InsertDraftPickTrade): Promise<DraftPickTrade> {
    const [created] = await db.insert(draftPickTrades).values(trade as any).returning();
    return created;
  }

  async getDraftPickTrade(id: string): Promise<DraftPickTrade | undefined> {
    const [trade] = await db.select().from(draftPickTrades).where(eq(draftPickTrades.id, id));
    return trade;
  }

  async getDraftPickTradesByLeague(leagueId: string): Promise<DraftPickTrade[]> {
    return db.select().from(draftPickTrades)
      .where(eq(draftPickTrades.leagueId, leagueId))
      .orderBy(desc(draftPickTrades.createdAt));
  }

  async getDraftPickTradeBySleeperTransaction(leagueId: string, transactionId: string): Promise<DraftPickTrade | undefined> {
    const [trade] = await db.select().from(draftPickTrades)
      .where(and(
        eq(draftPickTrades.leagueId, leagueId),
        eq(draftPickTrades.sleeperTransactionId, transactionId)
      ));
    return trade;
  }

  async getDraftPickTradeByPickDetails(leagueId: string, transactionId: string, seasonYear: string, round: number, originalOwnerRosterId: number, previousOwnerRosterId: number): Promise<DraftPickTrade | undefined> {
    const allTrades = await db.select().from(draftPickTrades)
      .where(and(
        eq(draftPickTrades.leagueId, leagueId),
        eq(draftPickTrades.sleeperTransactionId, transactionId),
        eq(draftPickTrades.seasonYear, seasonYear)
      ));
    return allTrades.find(t => 
      (t.pickDetails as any)?.round === round && 
      (t.pickDetails as any)?.originalOwnerRosterId === originalOwnerRosterId &&
      (t.pickDetails as any)?.previousOwnerRosterId === previousOwnerRosterId
    );
  }

  async getPendingPaymentTrades(): Promise<DraftPickTrade[]> {
    return db.select().from(draftPickTrades)
      .where(eq(draftPickTrades.status, "pending_payment"));
  }

  async getTradesNeedingReminder(reminderDaysBefore: number[]): Promise<DraftPickTrade[]> {
    const now = new Date();
    return db.select().from(draftPickTrades)
      .where(and(
        eq(draftPickTrades.status, "pending_payment"),
        eq(draftPickTrades.requiresPayment, true)
      ));
  }

  async getOverdueTrades(): Promise<DraftPickTrade[]> {
    const now = new Date();
    return db.select().from(draftPickTrades)
      .where(and(
        eq(draftPickTrades.status, "pending_payment"),
        lt(draftPickTrades.paymentDeadline, now)
      ));
  }

  async updateDraftPickTrade(id: string, data: Partial<DraftPickTrade>): Promise<DraftPickTrade | undefined> {
    const [updated] = await db.update(draftPickTrades)
      .set(data)
      .where(eq(draftPickTrades.id, id))
      .returning();
    return updated;
  }

  async createTradeNotification(notification: InsertTradeNotification): Promise<TradeNotification> {
    const [created] = await db.insert(tradeNotifications).values(notification as any).returning();
    return created;
  }

  async getTradeNotificationsByTrade(tradeId: string): Promise<TradeNotification[]> {
    return db.select().from(tradeNotifications)
      .where(eq(tradeNotifications.tradeId, tradeId))
      .orderBy(desc(tradeNotifications.createdAt));
  }

  async updateTradeNotification(id: string, data: Partial<TradeNotification>): Promise<TradeNotification | undefined> {
    const [updated] = await db.update(tradeNotifications)
      .set(data)
      .where(eq(tradeNotifications.id, id))
      .returning();
    return updated;
  }

  async getLeaguesWithFuturePickTrades(): Promise<League[]> {
    return db.select().from(leagues)
      .where(eq(leagues.allowFuturePickTrades, true));
  }

  async getWalletBalance(userId: string): Promise<number> {
    const [user] = await db.select({ walletBalance: users.walletBalance })
      .from(users)
      .where(eq(users.id, userId));
    return user?.walletBalance ?? 0;
  }

  async updateWalletBalance(userId: string, amount: number): Promise<number> {
    const [updated] = await db.update(users)
      .set({ walletBalance: amount, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({ walletBalance: users.walletBalance });
    return updated?.walletBalance ?? 0;
  }

  async adjustWalletBalance(userId: string, delta: number, opts?: { allowNegative?: boolean }): Promise<number | null> {
    const allowNegative = opts?.allowNegative ?? false;
    // Atomic read-modify-write: the new balance is computed inside the UPDATE, and the
    // non-negative guard is part of the WHERE clause, so two concurrent debits cannot both
    // pass an "is there enough?" check that was read earlier (no lost-update / double-spend).
    const [updated] = await db.update(users)
      .set({
        walletBalance: sql`${users.walletBalance} + ${delta}`,
        updatedAt: new Date(),
      })
      .where(
        allowNegative
          ? eq(users.id, userId)
          : and(eq(users.id, userId), gte(sql`${users.walletBalance} + ${delta}`, 0)),
      )
      .returning({ walletBalance: users.walletBalance });
    // No row updated → user missing or guard failed (insufficient funds).
    return updated?.walletBalance ?? null;
  }

  async markWebhookEventProcessed(eventId: string, type?: string): Promise<boolean> {
    // INSERT ... ON CONFLICT DO NOTHING: only the first delivery of a given event id inserts a
    // row (and gets it back via RETURNING); replays conflict on the PK and return nothing.
    const inserted = await db.insert(processedWebhookEvents)
      .values({ eventId, type })
      .onConflictDoNothing()
      .returning({ eventId: processedWebhookEvents.eventId });
    return inserted.length > 0;
  }

  async unmarkWebhookEventProcessed(eventId: string): Promise<void> {
    await db.delete(processedWebhookEvents).where(eq(processedWebhookEvents.eventId, eventId));
  }

  async createDispute(data: InsertDispute): Promise<Dispute> {
    const [created] = await db.insert(disputes).values(data as any).returning();
    return created;
  }

  async getDisputeByStripeId(stripeDisputeId: string): Promise<Dispute | undefined> {
    const [d] = await db.select().from(disputes).where(eq(disputes.stripeDisputeId, stripeDisputeId));
    return d;
  }

  async updateDisputeByStripeId(stripeDisputeId: string, data: Partial<Dispute>): Promise<Dispute | undefined> {
    const [updated] = await db.update(disputes)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(disputes.stripeDisputeId, stripeDisputeId))
      .returning();
    return updated;
  }

  async getAllDisputes(): Promise<Dispute[]> {
    return db.select().from(disputes).orderBy(desc(disputes.createdAt));
  }

  // Count of unresolved disputes for a user — used to freeze withdrawals while money is contested.
  async getOpenDisputeCountByUser(userId: string): Promise<number> {
    const openStatuses = ["warning_needs_response", "warning_under_review", "needs_response", "under_review"] as any;
    const rows = await db.select({ id: disputes.id }).from(disputes)
      .where(and(eq(disputes.userId, userId), inArray(disputes.status, openStatuses)));
    return rows.length;
  }

  async getPaymentByIntent(paymentIntentId: string): Promise<Payment | undefined> {
    const [p] = await db.select().from(payments).where(eq(payments.stripePaymentIntentId, paymentIntentId));
    return p;
  }

  async getAdminUsers(): Promise<User[]> {
    return db.select().from(users).where(eq(users.isAdmin, true));
  }

  async getUserStripeConnectId(userId: string): Promise<string | null> {
    const [user] = await db.select({ stripeConnectAccountId: users.stripeConnectAccountId })
      .from(users)
      .where(eq(users.id, userId));
    return user?.stripeConnectAccountId ?? null;
  }

  async updateUserStripeConnectId(userId: string, connectId: string): Promise<void> {
    await db.update(users)
      .set({ stripeConnectAccountId: connectId, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async createWalletTransaction(transaction: InsertWalletTransaction): Promise<WalletTransaction> {
    const [created] = await db.insert(walletTransactions).values(transaction).returning();
    return created;
  }

  async getWalletTransactions(userId: string): Promise<WalletTransaction[]> {
    return db.select().from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .orderBy(desc(walletTransactions.createdAt));
  }

  async createWithdrawal(withdrawal: InsertWithdrawal): Promise<Withdrawal> {
    const [created] = await db.insert(withdrawals).values(withdrawal).returning();
    return created;
  }

  async getWithdrawal(id: string): Promise<Withdrawal | undefined> {
    const [withdrawal] = await db.select().from(withdrawals).where(eq(withdrawals.id, id));
    return withdrawal;
  }

  async getWithdrawalsByUser(userId: string): Promise<Withdrawal[]> {
    return db.select().from(withdrawals)
      .where(eq(withdrawals.userId, userId))
      .orderBy(desc(withdrawals.createdAt));
  }

  async updateWithdrawal(id: string, data: Partial<Withdrawal>): Promise<Withdrawal | undefined> {
    const [updated] = await db.update(withdrawals)
      .set(data)
      .where(eq(withdrawals.id, id))
      .returning();
    return updated;
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [created] = await db.insert(notifications).values(notification).returning();
    return created;
  }

  async getNotificationsByUser(userId: string): Promise<Notification[]> {
    const now = new Date();
    return db.select().from(notifications)
      .where(and(
        eq(notifications.userId, userId),
        or(isNull(notifications.snoozedUntil), lt(notifications.snoozedUntil, now))
      ))
      .orderBy(desc(notifications.createdAt));
  }

  async markNotificationRead(id: string): Promise<void> {
    await db.update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id));
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await db.update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  }

  async deleteReadNotifications(userId: string): Promise<number> {
    const deleted = await db.delete(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, true)))
      .returning();
    return deleted.length;
  }

  async getPlatformStats(): Promise<{
    totalWalletBalance: number;
    totalUsers: number;
    usersWithBalance: number;
    totalLeagues: number;
    totalPaidMembers: number;
    totalPot: number;
  }> {
    // Get total wallet balance and user counts
    const [walletStats] = await db.select({
      totalWalletBalance: sql<number>`COALESCE(SUM(${users.walletBalance}), 0)`,
      totalUsers: sql<number>`COUNT(*)`,
      usersWithBalance: sql<number>`COUNT(CASE WHEN ${users.walletBalance} > 0 THEN 1 END)`
    }).from(users);

    // Get league stats
    const [leagueStats] = await db.select({
      totalLeagues: sql<number>`COUNT(*)`,
      totalPot: sql<number>`COALESCE(SUM(${leagues.totalPot}), 0)`
    }).from(leagues);

    // Get paid member count
    const [memberStats] = await db.select({
      totalPaidMembers: sql<number>`COUNT(*)`
    }).from(members).where(eq(members.paymentStatus, "paid"));

    return {
      totalWalletBalance: Number(walletStats?.totalWalletBalance || 0),
      totalUsers: Number(walletStats?.totalUsers || 0),
      usersWithBalance: Number(walletStats?.usersWithBalance || 0),
      totalLeagues: Number(leagueStats?.totalLeagues || 0),
      totalPaidMembers: Number(memberStats?.totalPaidMembers || 0),
      totalPot: Number(leagueStats?.totalPot || 0)
    };
  }

  // Championship Splits
  async createChampionshipSplit(split: InsertChampionshipSplit): Promise<ChampionshipSplit> {
    const [created] = await db.insert(championshipSplits).values(split as any).returning();
    return created;
  }

  async getChampionshipSplit(id: string): Promise<ChampionshipSplit | undefined> {
    const [split] = await db.select().from(championshipSplits).where(eq(championshipSplits.id, id));
    return split;
  }

  async getChampionshipSplitByLeagueSeasonType(leagueId: string, season: number, matchupType: string): Promise<ChampionshipSplit | undefined> {
    const [split] = await db.select().from(championshipSplits)
      .where(and(
        eq(championshipSplits.leagueId, leagueId),
        eq(championshipSplits.season, season),
        eq(championshipSplits.matchupType, matchupType)
      ));
    return split;
  }

  async updateChampionshipSplit(id: string, data: Partial<ChampionshipSplit>): Promise<ChampionshipSplit | undefined> {
    const [updated] = await db.update(championshipSplits)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(championshipSplits.id, id))
      .returning();
    return updated;
  }

  async createSplitProposalHistory(history: InsertSplitProposalHistory): Promise<SplitProposalHistory> {
    const [created] = await db.insert(splitProposalHistory).values(history as any).returning();
    return created;
  }

  async getSplitProposalHistory(splitId: string): Promise<SplitProposalHistory[]> {
    return db.select().from(splitProposalHistory)
      .where(eq(splitProposalHistory.splitId, splitId))
      .orderBy(desc(splitProposalHistory.createdAt));
  }

  // Super Bowl Squares
  async createSquaresGrid(grid: InsertSquaresGrid): Promise<SquaresGrid> {
    const [created] = await db.insert(squaresGrids).values(grid as any).returning();
    return created;
  }

  async getSquaresGrid(id: string): Promise<SquaresGrid | undefined> {
    const [grid] = await db.select().from(squaresGrids).where(eq(squaresGrids.id, id));
    return grid;
  }

  async getSquaresGridsByCreator(creatorId: string): Promise<SquaresGrid[]> {
    return db.select().from(squaresGrids)
      .where(eq(squaresGrids.creatorId, creatorId))
      .orderBy(desc(squaresGrids.createdAt));
  }

  async getActiveSquaresGrids(): Promise<SquaresGrid[]> {
    return db.select().from(squaresGrids)
      .where(or(
        eq(squaresGrids.status, "locked"),
        eq(squaresGrids.status, "live")
      ))
      .orderBy(desc(squaresGrids.gameDate));
  }

  async updateSquaresGrid(id: string, data: Partial<SquaresGrid>): Promise<SquaresGrid | undefined> {
    const [updated] = await db.update(squaresGrids)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(squaresGrids.id, id))
      .returning();
    return updated;
  }

  async createSquare(square: InsertSquare): Promise<Square> {
    const [created] = await db.insert(squares).values(square as any).returning();
    return created;
  }

  async createSquares(squaresList: InsertSquare[]): Promise<Square[]> {
    if (squaresList.length === 0) return [];
    return db.insert(squares).values(squaresList as any[]).returning();
  }

  async getSquare(id: string): Promise<Square | undefined> {
    const [square] = await db.select().from(squares).where(eq(squares.id, id));
    return square;
  }

  async getSquareByPosition(gridId: string, row: number, col: number): Promise<Square | undefined> {
    const [square] = await db.select().from(squares)
      .where(and(
        eq(squares.gridId, gridId),
        eq(squares.row, row),
        eq(squares.col, col)
      ));
    return square;
  }

  async getSquaresByGrid(gridId: string): Promise<Square[]> {
    return db.select().from(squares).where(eq(squares.gridId, gridId));
  }

  async getSquaresByUser(gridId: string, userId: string): Promise<Square[]> {
    return db.select().from(squares)
      .where(and(
        eq(squares.gridId, gridId),
        eq(squares.userId, userId)
      ));
  }

  async updateSquare(id: string, data: Partial<Square>): Promise<Square | undefined> {
    const [updated] = await db.update(squares)
      .set(data)
      .where(eq(squares.id, id))
      .returning();
    return updated;
  }

  async updateSquares(ids: string[], data: Partial<Square>): Promise<Square[]> {
    if (ids.length === 0) return [];
    return db.update(squares)
      .set(data)
      .where(inArray(squares.id, ids))
      .returning();
  }

  async deleteSquare(id: string): Promise<void> {
    await db.delete(squares).where(eq(squares.id, id));
  }

  async createSquaresPayout(payout: InsertSquaresPayout): Promise<SquaresPayout> {
    const [created] = await db.insert(squaresPayouts).values(payout as any).returning();
    return created;
  }

  async getSquaresPayoutsByGrid(gridId: string): Promise<SquaresPayout[]> {
    return db.select().from(squaresPayouts)
      .where(eq(squaresPayouts.gridId, gridId))
      .orderBy(squaresPayouts.createdAt);
  }

  async updateSquaresPayout(id: string, data: Partial<SquaresPayout>): Promise<SquaresPayout | undefined> {
    const [updated] = await db.update(squaresPayouts)
      .set(data)
      .where(eq(squaresPayouts.id, id))
      .returning();
    return updated;
  }
  
  async createPlayoffSimulation(simulation: InsertPlayoffSimulation): Promise<PlayoffSimulation> {
    const [created] = await db.insert(playoffSimulations).values(simulation as any).returning();
    return created;
  }
  
  async getLatestSimulation(leagueId: string): Promise<PlayoffSimulation | undefined> {
    const [simulation] = await db.select().from(playoffSimulations)
      .where(eq(playoffSimulations.leagueId, leagueId))
      .orderBy(desc(playoffSimulations.runAt))
      .limit(1);
    return simulation;
  }
  
  async getSimulationsByLeague(leagueId: string): Promise<PlayoffSimulation[]> {
    return db.select().from(playoffSimulations)
      .where(eq(playoffSimulations.leagueId, leagueId))
      .orderBy(desc(playoffSimulations.runAt));
  }
  
  async createTeamProbabilities(probabilities: InsertTeamProbability[]): Promise<TeamProbability[]> {
    if (probabilities.length === 0) return [];
    return db.insert(teamProbabilities).values(probabilities as any[]).returning();
  }
  
  async getTeamProbabilitiesBySimulation(simulationId: string): Promise<TeamProbability[]> {
    return db.select().from(teamProbabilities)
      .where(eq(teamProbabilities.simulationId, simulationId))
      .orderBy(desc(teamProbabilities.playoffOdds));
  }
  
  async getTeamProbability(simulationId: string, rosterId: number): Promise<TeamProbability | undefined> {
    const [prob] = await db.select().from(teamProbabilities)
      .where(and(
        eq(teamProbabilities.simulationId, simulationId),
        eq(teamProbabilities.rosterId, rosterId)
      ));
    return prob;
  }
  
  // Draft Lottery
  async createDraftLottery(lottery: InsertDraftLottery): Promise<DraftLottery> {
    const [created] = await db.insert(draftLotteries).values(lottery as any).returning();
    return created;
  }
  
  async getDraftLottery(id: string): Promise<DraftLottery | undefined> {
    const [lottery] = await db.select().from(draftLotteries).where(eq(draftLotteries.id, id));
    return lottery;
  }
  
  async getDraftLotteryByLeagueSeason(leagueId: string, season: number): Promise<DraftLottery | undefined> {
    const [lottery] = await db.select().from(draftLotteries)
      .where(and(
        eq(draftLotteries.leagueId, leagueId),
        eq(draftLotteries.season, season)
      ));
    return lottery;
  }
  
  async getDraftLotteriesByLeague(leagueId: string): Promise<DraftLottery[]> {
    return db.select().from(draftLotteries)
      .where(eq(draftLotteries.leagueId, leagueId))
      .orderBy(desc(draftLotteries.season));
  }
  
  async updateDraftLottery(id: string, data: Partial<DraftLottery>): Promise<DraftLottery | undefined> {
    const [updated] = await db.update(draftLotteries)
      .set(data as any)
      .where(eq(draftLotteries.id, id))
      .returning();
    return updated;
  }
  
  async deleteDraftLottery(id: string): Promise<void> {
    await db.delete(draftPicks).where(eq(draftPicks.lotteryId, id));
    await db.delete(draftLotteries).where(eq(draftLotteries.id, id));
  }
  
  async createDraftPicks(picks: InsertDraftPick[]): Promise<DraftPick[]> {
    if (picks.length === 0) return [];
    return db.insert(draftPicks).values(picks as any[]).returning();
  }
  
  async getDraftPicksByLottery(lotteryId: string): Promise<DraftPick[]> {
    return db.select().from(draftPicks)
      .where(eq(draftPicks.lotteryId, lotteryId))
      .orderBy(draftPicks.overallPick);
  }
  
  async getDraftPicksByLeague(leagueId: string): Promise<DraftPick[]> {
    return db.select().from(draftPicks)
      .where(eq(draftPicks.leagueId, leagueId))
      .orderBy(draftPicks.overallPick);
  }
  
  async updateDraftPick(id: string, data: Partial<DraftPick>): Promise<DraftPick | undefined> {
    const [updated] = await db.update(draftPicks)
      .set(data as any)
      .where(eq(draftPicks.id, id))
      .returning();
    return updated;
  }

  // Marketplace
  async createMarketplaceListing(listing: InsertMarketplaceListing): Promise<MarketplaceListing> {
    const [created] = await db.insert(marketplaceListings).values(listing as any).returning();
    return created;
  }

  async getMarketplaceListing(id: string): Promise<MarketplaceListing | undefined> {
    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id));
    return listing;
  }

  async getMarketplaceListingsByLeague(leagueId: string): Promise<MarketplaceListing[]> {
    return db.select().from(marketplaceListings)
      .where(eq(marketplaceListings.leagueId, leagueId))
      .orderBy(desc(marketplaceListings.createdAt));
  }

  async getMarketplaceListingsBySeller(sellerId: string): Promise<MarketplaceListing[]> {
    return db.select().from(marketplaceListings)
      .where(eq(marketplaceListings.sellerId, sellerId))
      .orderBy(desc(marketplaceListings.createdAt));
  }

  async browseMarketplaceListings(filters: {
    type?: ListingType | ListingType[];
    sport?: Sport;
    format?: Format;
    buyInMin?: number;
    buyInMax?: number;
    isSuperflex?: boolean;
    isTEP?: boolean;
    pprType?: PPRType;
    platform?: Platform;
    sort?: 'newest' | 'draftDate' | 'buyInAsc' | 'buyInDesc' | 'mostViewed';
    limit?: number;
    offset?: number;
    search?: string;
  }): Promise<{ listings: MarketplaceListing[]; total: number }> {
    const conditions = [
      eq(marketplaceListings.status, 'active'),
      sql`(${marketplaceListings.expiresAt} IS NULL OR ${marketplaceListings.expiresAt} > NOW())`,
    ];

    if (filters.type) {
      if (Array.isArray(filters.type)) {
        conditions.push(inArray(marketplaceListings.type, filters.type as ListingType[]));
      } else {
        conditions.push(eq(marketplaceListings.type, filters.type));
      }
    }
    if (filters.sport) conditions.push(eq(marketplaceListings.sport, filters.sport));
    if (filters.format) conditions.push(eq(marketplaceListings.format, filters.format));
    if (filters.buyInMin !== undefined) conditions.push(sql`${marketplaceListings.buyIn} >= ${filters.buyInMin}`);
    if (filters.buyInMax !== undefined) conditions.push(sql`${marketplaceListings.buyIn} <= ${filters.buyInMax}`);
    if (filters.isSuperflex !== undefined) conditions.push(eq(marketplaceListings.isSuperflex, filters.isSuperflex));
    if (filters.isTEP !== undefined) conditions.push(eq(marketplaceListings.isTEP, filters.isTEP));
    if (filters.pprType) conditions.push(eq(marketplaceListings.pprType, filters.pprType));
    if (filters.platform) conditions.push(eq(marketplaceListings.platform, filters.platform));
    if (filters.search) {
      const searchTerm = `%${filters.search.toLowerCase()}%`;
      conditions.push(sql`(LOWER(${marketplaceListings.title}) LIKE ${searchTerm} OR LOWER(${marketplaceListings.description}) LIKE ${searchTerm})`);
    }

    const whereClause = and(...conditions);

    // Get total count
    const [countResult] = await db.select({ count: sql<number>`count(*)::int` })
      .from(marketplaceListings)
      .where(whereClause);
    const total = countResult?.count || 0;

    // Build query with sorting
    let query = db.select().from(marketplaceListings).where(whereClause);

    switch (filters.sort) {
      case 'draftDate':
        query = query.orderBy(marketplaceListings.draftDate) as any;
        break;
      case 'buyInAsc':
        query = query.orderBy(marketplaceListings.buyIn) as any;
        break;
      case 'buyInDesc':
        query = query.orderBy(desc(marketplaceListings.buyIn)) as any;
        break;
      case 'mostViewed':
        query = query.orderBy(desc(marketplaceListings.viewCount)) as any;
        break;
      default:
        query = query.orderBy(desc(marketplaceListings.createdAt)) as any;
    }

    const limit = filters.limit || 20;
    const offset = filters.offset || 0;
    const listings = await query.limit(limit).offset(offset);

    return { listings, total };
  }

  async updateMarketplaceListing(id: string, data: Partial<MarketplaceListing>): Promise<MarketplaceListing | undefined> {
    const [updated] = await db.update(marketplaceListings)
      .set({ ...data, updatedAt: new Date() } as any)
      .where(eq(marketplaceListings.id, id))
      .returning();
    return updated;
  }

  async deleteMarketplaceListing(id: string): Promise<void> {
    await db.delete(marketplaceListings).where(eq(marketplaceListings.id, id));
  }

  async createListingClaim(claim: InsertListingClaim): Promise<ListingClaim> {
    const [created] = await db.insert(listingClaims).values(claim as any).returning();
    return created;
  }

  async getListingClaim(id: string): Promise<ListingClaim | undefined> {
    const [claim] = await db.select().from(listingClaims).where(eq(listingClaims.id, id));
    return claim;
  }

  async getListingClaimByStripeSession(sessionId: string): Promise<ListingClaim | undefined> {
    const [claim] = await db.select().from(listingClaims)
      .where(eq(listingClaims.stripeSessionId, sessionId));
    return claim;
  }

  async getListingClaimsByListing(listingId: string): Promise<ListingClaim[]> {
    return db.select().from(listingClaims)
      .where(eq(listingClaims.listingId, listingId))
      .orderBy(desc(listingClaims.createdAt));
  }

  async getListingClaimsByUser(userId: string): Promise<ListingClaim[]> {
    return db.select().from(listingClaims)
      .where(eq(listingClaims.userId, userId))
      .orderBy(desc(listingClaims.createdAt));
  }

  async getPendingApprovalClaims(commissionerId: string): Promise<ListingClaim[]> {
    // Get all leagues where user is commissioner
    const commissionerLeagues = await db.select({ id: leagues.id })
      .from(leagues)
      .where(eq(leagues.commissionerId, commissionerId));
    
    if (commissionerLeagues.length === 0) return [];
    
    const leagueIds = commissionerLeagues.map(l => l.id);
    
    // Get all listings for those leagues
    const leagueListings = await db.select({ id: marketplaceListings.id })
      .from(marketplaceListings)
      .where(inArray(marketplaceListings.leagueId, leagueIds));
    
    if (leagueListings.length === 0) return [];
    
    const listingIds = leagueListings.map(l => l.id);
    
    return db.select().from(listingClaims)
      .where(and(
        inArray(listingClaims.listingId, listingIds),
        sql`${listingClaims.status} IN ('paid_pending_approval', 'pending_approval', 'approved_pending_payment', 'payment_expired')`
      ))
      .orderBy(desc(listingClaims.createdAt));
  }

  async getExpiredPaymentClaims(): Promise<ListingClaim[]> {
    return db.select().from(listingClaims)
      .where(and(
        eq(listingClaims.status, 'approved_pending_payment' as any),
        sql`${listingClaims.paymentDeadline} IS NOT NULL AND ${listingClaims.paymentDeadline} < NOW()`
      ));
  }

  async getApproachingDeadlineClaims(): Promise<ListingClaim[]> {
    return db.select().from(listingClaims)
      .where(and(
        eq(listingClaims.status, 'approved_pending_payment' as any),
        sql`${listingClaims.paymentDeadline} IS NOT NULL AND ${listingClaims.paymentDeadline} > NOW()`,
        sql`${listingClaims.approvedAt} IS NOT NULL AND (NOW() - ${listingClaims.approvedAt}) > ((${listingClaims.paymentDeadline} - ${listingClaims.approvedAt}) / 2)`,
        sql`(${listingClaims.deadlineReminderSent} IS NULL OR ${listingClaims.deadlineReminderSent} = false)`
      ));
  }

  async updateListingClaim(id: string, data: Partial<ListingClaim>): Promise<ListingClaim | undefined> {
    const [updated] = await db.update(listingClaims)
      .set({ ...data, updatedAt: new Date() } as any)
      .where(eq(listingClaims.id, id))
      .returning();
    return updated;
  }

  async saveListing(userId: string, listingId: string): Promise<SavedListing> {
    const [saved] = await db.insert(savedListings).values({ userId, listingId } as any).returning();
    return saved;
  }

  async unsaveListing(userId: string, listingId: string): Promise<void> {
    await db.delete(savedListings)
      .where(and(eq(savedListings.userId, userId), eq(savedListings.listingId, listingId)));
  }

  async getSavedListings(userId: string): Promise<SavedListing[]> {
    return db.select().from(savedListings)
      .where(eq(savedListings.userId, userId))
      .orderBy(desc(savedListings.createdAt));
  }

  async getSavedListingsByListing(listingId: string): Promise<SavedListing[]> {
    return db.select().from(savedListings)
      .where(eq(savedListings.listingId, listingId));
  }

  async isListingSaved(userId: string, listingId: string): Promise<boolean> {
    const [result] = await db.select().from(savedListings)
      .where(and(eq(savedListings.userId, userId), eq(savedListings.listingId, listingId)));
    return !!result;
  }

  async createRedditPost(post: InsertRedditPost): Promise<RedditPost> {
    const [created] = await db.insert(redditPosts).values(post as any).returning();
    return created;
  }

  async getRedditPostsByListing(listingId: string): Promise<RedditPost[]> {
    return db.select().from(redditPosts)
      .where(eq(redditPosts.listingId, listingId))
      .orderBy(desc(redditPosts.createdAt));
  }

  // Lottery Events (Public/Shareable)
  async createLotteryEvent(event: InsertLotteryEvent): Promise<LotteryEvent> {
    const [created] = await db.insert(lotteryEvents).values(event as any).returning();
    return created;
  }

  async getLotteryEvent(id: string): Promise<LotteryEvent | undefined> {
    const [event] = await db.select().from(lotteryEvents).where(eq(lotteryEvents.id, id));
    return event;
  }

  async getLotteryEventByShareCode(shareCode: string): Promise<LotteryEvent | undefined> {
    const [event] = await db.select().from(lotteryEvents)
      .where(eq(lotteryEvents.shareCode, shareCode));
    return event;
  }

  async getLotteryEventsByUser(userId: string): Promise<LotteryEvent[]> {
    return db.select().from(lotteryEvents)
      .where(eq(lotteryEvents.createdByUserId, userId))
      .orderBy(desc(lotteryEvents.createdAt));
  }

  async getUpcomingLotteryEvents(): Promise<LotteryEvent[]> {
    return db.select().from(lotteryEvents)
      .where(and(
        eq(lotteryEvents.status, 'scheduled' as PublicLotteryStatus),
        gte(lotteryEvents.scheduledAt, new Date())
      ))
      .orderBy(lotteryEvents.scheduledAt);
  }

  async updateLotteryEvent(id: string, data: Partial<LotteryEvent>): Promise<LotteryEvent | undefined> {
    const [updated] = await db.update(lotteryEvents)
      .set(data as any)
      .where(eq(lotteryEvents.id, id))
      .returning();
    return updated;
  }

  async deleteLotteryEvent(id: string): Promise<void> {
    await db.delete(lotteryEvents).where(eq(lotteryEvents.id, id));
  }

  // Lottery Event Teams
  async createLotteryEventTeam(team: InsertLotteryEventTeam): Promise<LotteryEventTeam> {
    const [created] = await db.insert(lotteryEventTeams).values(team as any).returning();
    return created;
  }

  async getLotteryEventTeams(eventId: string): Promise<LotteryEventTeam[]> {
    return db.select().from(lotteryEventTeams)
      .where(eq(lotteryEventTeams.eventId, eventId))
      .orderBy(lotteryEventTeams.displayOrder);
  }

  async updateLotteryEventTeam(id: string, data: Partial<LotteryEventTeam>): Promise<LotteryEventTeam | undefined> {
    const [updated] = await db.update(lotteryEventTeams)
      .set(data as any)
      .where(eq(lotteryEventTeams.id, id))
      .returning();
    return updated;
  }

  async deleteLotteryEventTeam(id: string): Promise<void> {
    await db.delete(lotteryEventTeams).where(eq(lotteryEventTeams.id, id));
  }

  async deleteAllTeamsForEvent(eventId: string): Promise<void> {
    await db.delete(lotteryEventTeams).where(eq(lotteryEventTeams.eventId, eventId));
  }

  // Lottery Event Viewers
  async createLotteryEventViewer(viewer: InsertLotteryEventViewer): Promise<LotteryEventViewer> {
    const [created] = await db.insert(lotteryEventViewers).values(viewer as any).returning();
    return created;
  }

  async getLotteryEventViewers(eventId: string): Promise<LotteryEventViewer[]> {
    return db.select().from(lotteryEventViewers)
      .where(eq(lotteryEventViewers.eventId, eventId))
      .orderBy(lotteryEventViewers.joinedAt);
  }

  async updateLotteryEventViewer(id: string, data: Partial<LotteryEventViewer>): Promise<LotteryEventViewer | undefined> {
    const [updated] = await db.update(lotteryEventViewers)
      .set(data as any)
      .where(eq(lotteryEventViewers.id, id))
      .returning();
    return updated;
  }

  async deleteLotteryEventViewer(id: string): Promise<void> {
    await db.delete(lotteryEventViewers).where(eq(lotteryEventViewers.id, id));
  }

  // Valuation Results
  async createValuationResult(result: InsertValuationResult): Promise<ValuationResult> {
    const [created] = await db.insert(valuationResults).values(result as any).returning();
    return created;
  }

  async getValuationResultByShareCode(shareCode: string): Promise<ValuationResult | undefined> {
    const [result] = await db.select().from(valuationResults).where(eq(valuationResults.shareCode, shareCode));
    return result;
  }

  // Trade Results
  async createTradeResult(result: InsertTradeResult): Promise<TradeResult> {
    const [created] = await db.insert(tradeResults).values(result as any).returning();
    return created;
  }

  async getTradeResultByShareCode(shareCode: string): Promise<TradeResult | undefined> {
    const [result] = await db.select().from(tradeResults).where(eq(tradeResults.shareCode, shareCode));
    return result;
  }

  // User methods
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async updateUser(id: string, data: Partial<User>): Promise<User | undefined> {
    const [updated] = await db.update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  // Fantasy Finance Tracker
  async getFantasyProfileByToken(token: string): Promise<FantasyProfile | undefined> {
    const [profile] = await db.select().from(fantasyProfiles).where(eq(fantasyProfiles.shareToken, token));
    return profile;
  }

  async getFantasyProfileByUser(userId: string): Promise<FantasyProfile | undefined> {
    const [profile] = await db.select().from(fantasyProfiles).where(eq(fantasyProfiles.userId, userId));
    return profile;
  }

  async getFantasyProfileById(id: string): Promise<FantasyProfile | undefined> {
    const [profile] = await db.select().from(fantasyProfiles).where(eq(fantasyProfiles.id, id));
    return profile;
  }

  async getFantasyEntryById(id: string): Promise<FantasyEntry | undefined> {
    const [entry] = await db.select().from(fantasyEntries).where(eq(fantasyEntries.id, id));
    return entry;
  }

  async getDynastyInvestmentById(id: string): Promise<DynastyInvestment | undefined> {
    const [inv] = await db.select().from(dynastyInvestments).where(eq(dynastyInvestments.id, id));
    return inv;
  }

  async createFantasyProfile(data: InsertFantasyProfile): Promise<FantasyProfile> {
    const [created] = await db.insert(fantasyProfiles).values(data as any).returning();
    return created;
  }

  async getFantasyEntries(profileId: string): Promise<FantasyEntry[]> {
    return db.select().from(fantasyEntries)
      .where(eq(fantasyEntries.profileId, profileId))
      .orderBy(desc(fantasyEntries.year));
  }

  async createFantasyEntry(data: InsertFantasyEntry): Promise<FantasyEntry> {
    const [created] = await db.insert(fantasyEntries).values(data as any).returning();
    return created;
  }

  async updateFantasyEntry(id: string, data: Partial<InsertFantasyEntry>): Promise<FantasyEntry | undefined> {
    const [updated] = await db.update(fantasyEntries).set(data as any).where(eq(fantasyEntries.id, id)).returning();
    return updated;
  }

  async deleteFantasyEntry(id: string): Promise<void> {
    await db.delete(fantasyEntries).where(eq(fantasyEntries.id, id));
  }

  async getDynastyInvestments(profileId: string): Promise<DynastyInvestment[]> {
    return db.select().from(dynastyInvestments)
      .where(eq(dynastyInvestments.profileId, profileId))
      .orderBy(desc(dynastyInvestments.createdAt));
  }

  async createDynastyInvestment(data: InsertDynastyInvestment): Promise<DynastyInvestment> {
    const [created] = await db.insert(dynastyInvestments).values(data as any).returning();
    return created;
  }

  async updateDynastyInvestment(id: string, data: Partial<InsertDynastyInvestment>): Promise<DynastyInvestment | undefined> {
    const [updated] = await db.update(dynastyInvestments).set(data as any).where(eq(dynastyInvestments.id, id)).returning();
    return updated;
  }

  async deleteDynastyInvestment(id: string): Promise<void> {
    await db.delete(dynastyInvestments).where(eq(dynastyInvestments.id, id));
  }
}

export const storage = new DatabaseStorage();
