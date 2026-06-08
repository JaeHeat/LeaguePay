import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { eq, and, sql } from "drizzle-orm";
import { db } from "./db";
import { members, payouts, walletTransactions, leagueSeasons, weeklyWinners, seasonAwards, users, payments, leagues, orphanTeamTransfers, weeklyChallenges, userBettingPreferences, userBettingVolume, userBettingStats, getTierFromVolume, getFeeRateFromTier, SIDE_BET_LIMITS, BETTING_TIER_THRESHOLDS, SPLIT_CONSTRAINTS, championshipSplits, splitProposalHistory, squaresGrids, squares, squaresPayouts, SQUARES_FEE_PERCENT, PAYOUT_PRESETS, type Quarter, pendingMembers, payoutProposals, payoutVotes, marketplaceListings, listingClaims, listingMessages, listingWaitlist, notifications, rankingsSnapshots, supportTickets, ticketMessages, TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, sharedLotteryResultsTable } from "@shared/schema";
import { sendPaymentInvoiceEmail, sendReceiptEmail } from "./email";
import { lt, desc, inArray, or } from "drizzle-orm";
import { storage } from "./storage";
import { setupAuth, isAuthenticated, isAdminUser, registerAuthRoutes } from "./replit_integrations/auth";
import { importSleeperLeague, getPlayoffStandings, fetchSleeperRosters, fetchNflState, fetchSleeperLeague, fetchSleeperRostersFull, fetchSleeperPlayers, fetchSleeperMatchups, fetchSleeperUsers } from "./sleeper";
import type { SleeperLeagueExtended } from "./sleeper";
import { checkAndCreateAutoPayoutProposal, getPlayoffWinnersFromSleeper } from "./auto-payouts";
import { runPlayoffSimulation } from "./simulation";
import { runLottery, type TeamStanding } from "./lottery";
import { DRAFT_LOTTERY_METHODS, ROUND_FORMATS, type DraftLotteryMethod, type RoundFormat, insertDraftLotterySchema } from "@shared/schema";
import { getUncachableStripeClient, getStripePublishableKey } from "./stripeClient";
import { WebhookHandlers } from "./webhookHandlers";
import { startTradeEnforcementJobs } from "./tradeEnforcement";
import { formatCurrency, convertAmount } from "@shared/currencies";
import valuationRoutes from "./valuation-routes";


function stripPasswordHash(user: any) {
  if (!user) return user;
  const { passwordHash, password_hash, ...safeUser } = user;
  return safeUser;
}

const createLeagueSchema = z.object({
  sleeperId: z.string().min(1),
  name: z.string().min(1),
  sport: z.string().optional(),
  season: z.string().min(1),
  buyIn: z.number().min(1),
  payoutMode: z.enum(["percentage", "amount"]).optional(),
  payoutStructure: z.array(z.object({
    place: z.number(),
    percentage: z.number().optional(),
    amount: z.number().optional(),
  })),
  draftDate: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  leagueType: z.enum(["redraft", "dynasty"]).optional(),
  currency: z.string().optional(),
  foundedYear: z.number().nullable().optional(),
  requiredYearsUpfront: z.number().min(1).max(10).optional(),
  description: z.string().nullable().optional(),
  rules: z.string().nullable().optional(),
  isEmpireLeague: z.boolean().optional(),
  empireContributionPercent: z.number().min(10).max(90).optional(),
  empireSunsetYears: z.number().min(5).max(20).optional(),
  members: z.array(z.object({
    sleeperId: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable().optional(),
  })),
});

const createSeasonSchema = z.object({
  year: z.string().min(4),
  buyIn: z.number().min(1),
  payoutStructure: z.array(z.object({
    place: z.number(),
    percentage: z.number(),
  })).optional(),
  draftDate: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

const updateSeasonSchema = z.object({
  status: z.enum(["upcoming", "collecting", "in_progress", "completed"]).optional(),
  championMemberId: z.string().nullable().optional(),
  championName: z.string().nullable().optional(),
  runnerUpMemberId: z.string().nullable().optional(),
  runnerUpName: z.string().nullable().optional(),
  thirdPlaceMemberId: z.string().nullable().optional(),
  thirdPlaceName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  totalPot: z.number().optional(),
});

const transferCommissionerSchema = z.object({
  newCommissionerId: z.string().min(1),
  newCommissionerName: z.string().optional(),
  reason: z.string().optional(),
});

const paymentSchema = z.object({
  memberId: z.string().min(1),
  email: z.string().email(),
});

const createChallengeSchema = z.object({
  week: z.number().min(1).max(18),
  seasonYear: z.string().min(4),
  opponentId: z.string().min(1),
  amountCents: z.number().min(500).max(50000),
  betType: z.enum(["straight_up", "point_spread", "over_under", "margin", "highest_player"]).default("straight_up"),
  handicapPoints: z.number().optional(),
  handicapFavorId: z.string().optional(),
  overUnderLine: z.number().optional(),
  overUnderPick: z.enum(["over", "under"]).optional(),
  marginRequired: z.number().optional(),
  message: z.string().optional(),
});

const respondChallengeSchema = z.object({
  action: z.enum(["accept", "deny", "counter"]),
  responseMessage: z.string().optional(),
  counterAmountCents: z.number().min(500).max(50000).optional(),
  counterHandicapPoints: z.number().optional(),
  counterHandicapFavorId: z.string().optional(),
  counterBetType: z.enum(["straight_up", "point_spread", "over_under", "margin", "highest_player"]).optional(),
  counterOverUnderLine: z.number().optional(),
  counterOverUnderPick: z.enum(["over", "under"]).optional(),
  counterMarginRequired: z.number().optional(),
});

const settleChallengeSchema = z.object({
  winnerId: z.string().min(1),
  challengerScore: z.number(),
  opponentScore: z.number(),
});

async function notifyNonWinnersSeasonEnd(
  league: { id: string; name: string },
  winnerMemberIds: Set<string>
): Promise<void> {
  try {
    const allMembers = await storage.getMembersByLeague(league.id);
    const paidNonWinners = allMembers.filter(
      (m) => m.paymentStatus === "paid" && m.userId && !winnerMemberIds.has(m.id)
    );
    for (const member of paidNonWinners) {
      if (!member.userId) continue;
      await storage.createNotification({
        userId: member.userId,
        type: "payout_approved",
        title: "Season wrapped! 🏁",
        message: `The ${league.name} season has ended and payouts have been distributed. Check the league for final results.`,
        leagueId: league.id,
        leagueName: league.name,
        actionUrl: `/leagues/${league.id}?tab=history`,
        actionText: "See Results",
        category: "payments",
      });
    }
  } catch (err) {
    console.error("notifyNonWinnersSeasonEnd error:", err);
  }
}

async function creditWinnersWallets(
  proposalId: string, 
  league: { id: string; name: string }, 
  payouts: Array<{ memberId: string; memberName?: string; amount: number; place: number }>
): Promise<void> {
  for (const payout of payouts) {
    const member = await storage.getMember(payout.memberId);
    if (!member?.userId) continue;

    const currentBalance = await storage.getWalletBalance(member.userId);
    const newBalance = currentBalance + payout.amount;
    
    await storage.updateWalletBalance(member.userId, newBalance);
    
    await storage.createWalletTransaction({
      userId: member.userId,
      type: "winnings",
      amount: payout.amount,
      balanceAfter: newBalance,
      description: `${getPlaceText(payout.place)} place winnings from ${league.name}`,
      leagueId: league.id,
      leagueName: league.name,
      relatedPayoutId: proposalId,
    });
    
    await storage.createNotification({
      userId: member.userId,
      type: "winnings",
      title: "Congratulations! You won!",
      message: `You placed ${getPlaceText(payout.place)} in ${league.name} and won ${formatCurrency(payout.amount, league.currency || "USD")}! Funds have been added to your wallet.`,
      leagueId: league.id,
      leagueName: league.name,
      amount: payout.amount,
      actionUrl: "/wallet",
      actionText: "Withdraw Now",
      category: "winnings",
    });
  }
}

function getPlaceText(place: number): string {
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return `${place}th`;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await setupAuth(app);
  registerAuthRoutes(app);
  
  // Register valuation and trade calculator routes (public, no auth required)
  app.use(valuationRoutes);

  app.post("/api/sleeper/import", isAuthenticated, async (req: any, res) => {
    try {
      const { sleeperId } = req.body;
      if (!sleeperId || typeof sleeperId !== "string") {
        return res.status(400).json({ message: "League ID is required" });
      }

      const data = await importSleeperLeague(sleeperId);
      res.json(data);
    } catch (error: any) {
      console.error("Sleeper import error:", error);
      res.status(400).json({ message: "Could not import league" });
    }
  });

  app.post("/api/leagues", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const parseResult = createLeagueSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { 
        sleeperId, name, sport, season, buyIn, 
        payoutStructure, draftDate, avatarUrl, members: memberData,
        payoutMode = "percentage", rules, requiredYearsUpfront = 1,
        isEmpireLeague = false, empireContributionPercent = 50, empireSunsetYears = 10,
      } = parseResult.data;

      if (payoutMode === "percentage") {
        const totalPercentage = payoutStructure.reduce((sum, p) => sum + (p.percentage || 0), 0);
        if (totalPercentage !== 100) {
          return res.status(400).json({ message: "Payout percentages must total 100%" });
        }
      }

      const leagueType = parseResult.data.leagueType || "redraft";
      const foundedYear = parseResult.data.foundedYear ?? (leagueType === "dynasty" ? new Date().getFullYear() : null);
      const description = parseResult.data.description || null;
      const currency = parseResult.data.currency || "USD";

      const league = await storage.createLeague({
        sleeperId,
        name,
        sport: sport || "nfl",
        season,
        buyIn,
        payoutMode,
        payoutStructure,
        status: "collecting",
        draftDate: draftDate ? new Date(draftDate) : null,
        commissionerId: userId,
        avatarUrl: avatarUrl || null,
        leagueType,
        foundedYear,
        requiredYearsUpfront: leagueType === "dynasty" ? requiredYearsUpfront : 1,
        description,
        rules: rules || null,
        currency,
        isEmpireLeague: leagueType === "dynasty" ? isEmpireLeague : false,
        empireContributionPercent: leagueType === "dynasty" && isEmpireLeague ? empireContributionPercent : 50,
        empireSunsetYears: leagueType === "dynasty" && isEmpireLeague ? empireSunsetYears : 10,
      });

      for (const member of memberData) {
        await storage.createMember({
          leagueId: league.id,
          sleeperId: member.sleeperId,
          displayName: member.displayName,
          avatarUrl: member.avatarUrl || null,
          paymentStatus: "unpaid",
        });
      }

      if (leagueType === "dynasty") {
        await storage.createLeagueSeason({
          leagueId: league.id,
          year: season,
          buyIn,
          status: "collecting",
          payoutStructure: payoutStructure as any,
          draftDate: draftDate ? new Date(draftDate) : null,
        });
        if (requiredYearsUpfront > 1) {
          await storage.ensureThreeYearsExist(league.id, buyIn);
        }
      }

      res.json(league);
    } catch (error: any) {
      console.error("Create league error:", error);
      res.status(500).json({ message: "Could not create league" });
    }
  });

  app.get("/api/leagues", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const leagues = await storage.getLeaguesByCommissioner(userId);
      
      const leaguesWithMembers = await Promise.all(
        leagues.map(async (league) => {
          const members = await storage.getMembersByLeague(league.id);
          const paidCount = members.filter(m => m.paymentStatus === "paid").length;
          const proposals = await storage.getPayoutProposalsByLeague(league.id);
          const latestProposal = proposals.length > 0 ? proposals[0] : null;
          return {
            ...league,
            members,
            paidCount,
            totalMembers: members.length,
            payoutStatus: latestProposal ? latestProposal.status : null,
          };
        })
      );

      res.json(leaguesWithMembers);
    } catch (error: any) {
      console.error("Get leagues error:", error);
      res.status(500).json({ message: "Could not fetch leagues" });
    }
  });

  app.get("/api/leagues/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const isCommissioner = league.commissionerId === userId;
      const isMember = members.some(m => m.userId === userId);

      if (!isCommissioner && !isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const paidCount = members.filter(m => m.paymentStatus === "paid").length;
      
      // For dynasty leagues, add "paidThroughYear" for each member
      let enrichedMembers = members;
      if (league.leagueType === "dynasty") {
        const seasons = await storage.ensureThreeYearsExist(league.id, league.buyIn);
        const allSeasonPayments = await Promise.all(
          seasons.map(s => storage.getSeasonPaymentsBySeason(s.id))
        );
        
        enrichedMembers = members.map(member => {
          const paidYears = seasons
            .filter((season, idx) => 
              allSeasonPayments[idx].some(p => p.memberId === member.id && p.status === "paid")
            )
            .map(s => parseInt(s.year))
            .sort((a, b) => b - a);
          
          const paidThroughYear = paidYears.length > 0 ? Math.max(...paidYears) : null;
          const unpaidYears = seasons
            .filter((season, idx) => 
              !allSeasonPayments[idx].some(p => p.memberId === member.id && p.status === "paid")
            )
            .map(s => s.year)
            .sort();
          
          return {
            ...member,
            paidThroughYear,
            paidYears: paidYears.map(String),
            unpaidYears,
          };
        });
      }

      let isSuperflex = false;
      let isTEP = false;
      try {
        const { fetchSleeperLeague, isSuperFlexLeague } = await import("./sleeper");
        const sleeperLeague = await fetchSleeperLeague(league.sleeperId);
        isSuperflex = isSuperFlexLeague((sleeperLeague as any).roster_positions);
        const tepBonus = (sleeperLeague as any).scoring_settings?.bonus_rec_te ?? 0;
        isTEP = tepBonus > 0;
      } catch {}

      res.json({
        ...league,
        members: enrichedMembers,
        paidCount,
        totalMembers: members.length,
        isCommissioner,
        isSuperflex,
        isTEP,
      });
    } catch (error: any) {
      console.error("Get league error:", error);
      res.status(500).json({ message: "Could not fetch league" });
    }
  });

  app.post("/api/leagues/:id/pay", async (req, res) => {
    try {
      const parseResult = paymentSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { memberId, email } = parseResult.data;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const member = await storage.getMember(memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }

      if (member.paymentStatus === "paid") {
        return res.status(400).json({ message: "Already paid" });
      }

      const stripe = await getUncachableStripeClient();
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers.host;
      const baseUrl = `${protocol}://${host}`;

      const yearsRequired = league.requiredYearsUpfront || 1;
      const totalBuyInDollars = league.buyIn * yearsRequired;
      const totalBuyInCents = totalBuyInDollars * 100;
      const platformFeePercent = 3.99;
      const platformFeeCents = Math.round(totalBuyInCents * (platformFeePercent / 100));
      const amountWithFee = totalBuyInCents + platformFeeCents;

      const yearsText = yearsRequired > 1 
        ? `${yearsRequired} Years` 
        : `${league.season}`;
      const feeDisplay = `${formatCurrency(platformFeeCents, league.currency || "USD")} platform fee (${platformFeePercent}%)`;
      const description = yearsRequired > 1
        ? `Dynasty League - ${yearsRequired} years upfront (${league.season}-${parseInt(league.season) + yearsRequired - 1}). Includes ${feeDisplay}`
        : `${league.season} ${league.sport?.toUpperCase()} League. Includes ${feeDisplay}`;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${league.name} - ${yearsText} Buy-In`,
              description,
            },
            unit_amount: amountWithFee,
          },
          quantity: 1,
        }],
        mode: 'payment',
        customer_email: email,
        success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&league=${league.id}&years=${league.requiredYearsUpfront || 1}&season=${league.season}${league.draftDate ? `&draft=${encodeURIComponent(league.draftDate.toISOString())}` : ""}`,
        cancel_url: `${baseUrl}/pay/${league.id}`,
        metadata: {
          leagueId: league.id,
          memberId: member.id,
        },
      });

      await storage.createPayment({
        leagueId: league.id,
        memberId: member.id,
        amount: amountWithFee,
        platformFee: platformFeeCents,
        stripeSessionId: session.id,
        status: "pending",
      });

      await storage.updateMember(memberId, { email });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Payment error:", error);
      res.status(500).json({ message: "Could not process payment" });
    }
  });

  app.post("/api/leagues/:id/pay-with-wallet", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { memberId } = req.body;

      if (!memberId) {
        return res.status(400).json({ message: "Member ID is required" });
      }

      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const member = await storage.getMember(memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }

      if (member.userId !== userId) {
        return res.status(403).json({ message: "You can only pay for your own membership" });
      }

      if (member.paymentStatus === "paid") {
        return res.status(400).json({ message: "Already paid" });
      }

      const yearsRequired = league.requiredYearsUpfront || 1;
      const totalBuyInDollars = league.buyIn * yearsRequired;
      const totalBuyInCents = totalBuyInDollars * 100;

      const walletBalance = await storage.getWalletBalance(userId);
      if (walletBalance < totalBuyInCents) {
        return res.status(400).json({ 
          message: `Insufficient wallet balance. You have ${formatCurrency(walletBalance, league.currency || "USD")} but need ${formatCurrency(totalBuyInCents, league.currency || "USD")}` 
        });
      }

      const newBalance = walletBalance - totalBuyInCents;
      await storage.updateWalletBalance(userId, newBalance);

      await storage.createWalletTransaction({
        userId,
        type: "league_payment",
        amount: -totalBuyInCents,
        balanceAfter: newBalance,
        description: `League buy-in for ${league.name}`,
        leagueId: league.id,
        leagueName: league.name,
      });

      await storage.createPayment({
        leagueId: league.id,
        memberId: member.id,
        amount: totalBuyInCents,
        platformFee: 0,
        status: "completed",
      });

      await storage.updateMember(memberId, { 
        paymentStatus: "paid",
        paidAt: new Date(),
      });

      const members = await storage.getMembersByLeague(league.id);
      const paidMembers = members.filter(m => m.paymentStatus === "paid");
      const totalPotDollars = paidMembers.length * league.buyIn;
      await storage.updateLeague(league.id, { totalPot: totalPotDollars });

      await storage.createNotification({
        userId,
        type: "payment_confirmed",
        title: "Payment Confirmed",
        message: `Your payment of ${formatCurrency(totalBuyInCents, league.currency || "USD")} for ${league.name} has been confirmed.`,
        leagueId: league.id,
        leagueName: league.name,
        amount: totalBuyInCents,
        actionUrl: `/leagues/${league.id}`,
        category: "payments",
      });

      if (league.commissionerId && league.commissionerId !== userId) {
        await storage.createNotification({
          userId: league.commissionerId,
          type: "member_paid",
          title: "Member Payment Received",
          message: `${member.displayName} just paid for ${league.name}.`,
          leagueId: league.id,
          leagueName: league.name,
          amount: totalBuyInCents,
          actionUrl: `/leagues/${league.id}`,
          category: "payments",
        });
      }

      res.json({ 
        success: true, 
        newBalance,
        message: `Successfully paid ${formatCurrency(totalBuyInCents, league.currency || "USD")} from your wallet!`
      });
    } catch (error: any) {
      console.error("Wallet payment error:", error);
      res.status(500).json({ message: "Could not process wallet payment" });
    }
  });

  // Pending member (new member reservation) payment
  app.post("/api/leagues/:id/pending-member", async (req, res) => {
    try {
      const { sleeperUsername, email } = req.body;
      
      if (!sleeperUsername || !email) {
        return res.status(400).json({ message: "Sleeper username and email are required" });
      }

      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      // Check if there's already a pending member with this sleeper username for this league
      const existingPending = await db.select().from(pendingMembers)
        .where(and(
          eq(pendingMembers.leagueId, league.id),
          eq(pendingMembers.sleeperUsername, sleeperUsername),
          eq(pendingMembers.status, "pending_payment")
        ))
        .limit(1);

      if (existingPending.length > 0) {
        return res.status(400).json({ 
          message: "A reservation already exists for this Sleeper username" 
        });
      }

      // Check if the username is already in the league roster
      const existingMembers = await storage.getMembersByLeague(league.id);
      const alreadyInLeague = existingMembers.some(
        m => m.displayName.toLowerCase() === sleeperUsername.toLowerCase()
      );
      
      if (alreadyInLeague) {
        return res.status(400).json({ 
          message: "This user is already in the league. Please select your name from the roster instead." 
        });
      }

      const yearsRequired = league.requiredYearsUpfront || 1;
      const totalBuyInDollars = league.buyIn * yearsRequired;
      const platformFeePercent = 3.99;
      const platformFeeDollars = totalBuyInDollars * (platformFeePercent / 100);
      const totalWithFee = totalBuyInDollars + platformFeeDollars;
      const totalCents = Math.round(totalWithFee * 100);
      const platformFeeCents = Math.round(platformFeeDollars * 100);

      const stripeClient = await getUncachableStripeClient();
      if (!stripeClient) {
        return res.status(500).json({ message: "Payment processing unavailable" });
      }

      // Create the pending member record first
      const [pendingMember] = await db.insert(pendingMembers).values({
        leagueId: league.id,
        sleeperUsername,
        email,
        displayName: sleeperUsername,
        yearsPaid: yearsRequired,
        status: "pending_payment",
        amountPaidCents: totalCents,
        platformFeeCents,
      }).returning();

      // Create Stripe checkout session
      const baseUrl = process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}`
        : process.env.REPLIT_DOMAINS?.split(",")[0] 
          ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}`
          : "http://localhost:5000";

      const session = await stripeClient.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: (league.currency || "USD").toLowerCase(),
              product_data: {
                name: `${league.name} - New Member Reservation`,
                description: `League buy-in for ${yearsRequired} year${yearsRequired > 1 ? "s" : ""} (${sleeperUsername})`,
              },
              unit_amount: totalCents,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${baseUrl}/pay/${league.id}/pending-success?pendingId=${pendingMember.id}`,
        cancel_url: `${baseUrl}/pay/${league.id}?cancelled=true`,
        customer_email: email,
        metadata: {
          type: "pending_member_payment",
          leagueId: league.id,
          pendingMemberId: pendingMember.id,
          sleeperUsername,
        },
      });

      // Update pending member with session ID
      await db.update(pendingMembers)
        .set({ stripeSessionId: session.id })
        .where(eq(pendingMembers.id, pendingMember.id));

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Pending member payment error:", error);
      res.status(500).json({ message: "Could not process reservation" });
    }
  });

  app.get("/api/leagues/:id/members/export-csv", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      if (league.commissionerId !== userId) return res.status(403).json({ message: "Access denied" });
      const members = await storage.getMembersByLeague(league.id);
      const rows = [
        ["Name", "Sleeper Username", "Email", "Payment Status", "Joined At"].join(","),
        ...members.map(m => [
          `"${(m.displayName || "").replace(/"/g, '""')}"`,
          `"${(m.sleeperUsername || "").replace(/"/g, '""')}"`,
          `"${(m.email || "").replace(/"/g, '""')}"`,
          m.paymentStatus,
          m.createdAt ? new Date(m.createdAt).toISOString().split("T")[0] : "",
        ].join(","))
      ].join("\n");
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="${league.name.replace(/[^a-z0-9]/gi, "_")}_members.csv"`);
      res.send(rows);
    } catch (error: any) {
      console.error("CSV export error:", error);
      res.status(500).json({ message: "Could not export members" });
    }
  });

  // Get pending members for a league (commissioner view)
  app.get("/api/leagues/:id/pending-members", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can view pending members" });
      }

      const pending = await db.select().from(pendingMembers)
        .where(eq(pendingMembers.leagueId, league.id));

      res.json(pending);
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch pending members" });
    }
  });

  // Refund a pending member (commissioner action)
  app.post("/api/leagues/:id/pending-members/:pendingId/refund", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { reason } = req.body;
      
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can refund pending members" });
      }

      const [pending] = await db.select().from(pendingMembers)
        .where(eq(pendingMembers.id, req.params.pendingId));

      if (!pending || pending.leagueId !== league.id) {
        return res.status(404).json({ message: "Pending member not found" });
      }

      if (pending.status !== "paid") {
        return res.status(400).json({ message: "Can only refund paid reservations" });
      }

      // Process Stripe refund if there's a payment intent
      if (pending.stripePaymentIntentId) {
        const stripeClient = await getUncachableStripeClient();
        if (stripeClient) {
          await stripeClient.refunds.create({
            payment_intent: pending.stripePaymentIntentId,
          });
        }
      }

      await db.update(pendingMembers)
        .set({ 
          status: "refunded",
          refundedAt: new Date(),
          refundReason: reason || "Commissioner refund",
        })
        .where(eq(pendingMembers.id, pending.id));

      res.json({ success: true, message: "Refund processed successfully" });
    } catch (error: any) {
      console.error("Refund error:", error);
      res.status(500).json({ message: "Could not process refund" });
    }
  });

  app.get("/api/leagues/:id/pending-members/:pendingId/sleeper-status", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== req.user.id) {
        return res.status(403).json({ message: "Only commissioners can check pending member status" });
      }

      const [pending] = await db.select().from(pendingMembers)
        .where(eq(pendingMembers.id, req.params.pendingId));

      if (!pending) {
        return res.status(404).json({ message: "Pending member not found" });
      }

      const usersResponse = await fetch(`https://api.sleeper.app/v1/league/${league.sleeperId}/users`);
      if (!usersResponse.ok) {
        return res.status(500).json({ message: "Could not fetch Sleeper league data" });
      }

      const sleeperUsers = await usersResponse.json() as { username: string; display_name: string; user_id: string }[];
      const matchedUser = sleeperUsers.find((u: any) => 
        u.username?.toLowerCase() === pending.sleeperUsername.toLowerCase() ||
        u.display_name?.toLowerCase() === pending.sleeperUsername.toLowerCase()
      );

      res.json({
        pendingId: pending.id,
        sleeperUsername: pending.sleeperUsername,
        hasJoined: !!matchedUser,
        matchedSleeperUser: matchedUser ? {
          userId: matchedUser.user_id,
          username: matchedUser.username,
          displayName: matchedUser.display_name,
        } : null,
      });
    } catch (error: any) {
      console.error("Sleeper status check error:", error);
      res.status(500).json({ message: "Could not check Sleeper status" });
    }
  });

  app.get("/api/stripe/publishable-key", async (req, res) => {
    try {
      const key = await getStripePublishableKey();
      res.json({ publishableKey: key });
    } catch (error: any) {
      res.status(500).json({ message: "Stripe not configured" });
    }
  });

  app.get("/api/fees", async (req, res) => {
    res.json({
      paymentFeePercent: 3.99,
      withdrawalFeePercent: 1.0,
      description: "3.99% platform fee on payments, 1% withdrawal fee on payouts"
    });
  });

  app.get("/api/leagues/:id/fee-breakdown", async (req, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const yearsRequired = league.requiredYearsUpfront || 1;
      const totalBuyInDollars = league.buyIn * yearsRequired;
      const paymentFeePercent = 3.99;
      const platformFeeDollars = totalBuyInDollars * (paymentFeePercent / 100);
      const totalWithFee = totalBuyInDollars + platformFeeDollars;

      res.json({
        buyIn: league.buyIn,
        yearsRequired,
        totalBuyIn: totalBuyInDollars,
        paymentFeePercent,
        platformFee: platformFeeDollars,
        totalWithFee,
        withdrawalFeePercent: 1.0,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not calculate fees" });
    }
  });

  app.get("/api/leagues/:id/seasons", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const isCommissioner = league.commissionerId === userId;
      const isMember = members.some(m => m.userId === userId);

      if (!isCommissioner && !isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      // For dynasty leagues, ensure 3 years always exist (current + 2 future)
      let seasons;
      if (league.leagueType === "dynasty") {
        seasons = await storage.ensureThreeYearsExist(league.id, league.buyIn);
      } else {
        seasons = await storage.getLeagueSeasonsByLeague(league.id);
      }
      
      res.json(seasons);
    } catch (error: any) {
      console.error("Get seasons error:", error);
      res.status(500).json({ message: "Could not fetch seasons" });
    }
  });

  app.post("/api/leagues/:id/seasons", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can add seasons" });
      }

      if (league.leagueType !== "dynasty") {
        return res.status(400).json({ message: "Only dynasty leagues support multiple seasons" });
      }

      const parseResult = createSeasonSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { year, buyIn, payoutStructure, draftDate, notes } = parseResult.data;

      const existingSeasons = await storage.getLeagueSeasonsByLeague(league.id);
      if (existingSeasons.some(s => s.year === year)) {
        return res.status(400).json({ message: "Season already exists for this year" });
      }

      const season = await storage.createLeagueSeason({
        leagueId: league.id,
        year,
        buyIn,
        status: "upcoming",
        payoutStructure: (payoutStructure || league.payoutStructure) as any,
        draftDate: draftDate ? new Date(draftDate) : null,
        notes: notes || null,
      });

      res.json(season);
    } catch (error: any) {
      console.error("Create season error:", error);
      res.status(500).json({ message: "Could not create season" });
    }
  });

  app.patch("/api/leagues/:id/seasons/:seasonId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can update seasons" });
      }

      const season = await storage.getLeagueSeason(req.params.seasonId);
      if (!season || season.leagueId !== league.id) {
        return res.status(404).json({ message: "Season not found" });
      }

      const parseResult = updateSeasonSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const updated = await storage.updateLeagueSeason(season.id, parseResult.data);
      res.json(updated);
    } catch (error: any) {
      console.error("Update season error:", error);
      res.status(500).json({ message: "Could not update season" });
    }
  });

  app.get("/api/leagues/:id/commissioner-history", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const isCommissioner = league.commissionerId === userId;
      const isMember = members.some(m => m.userId === userId);

      if (!isCommissioner && !isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const history = await storage.getCommissionerHistory(league.id);
      res.json(history);
    } catch (error: any) {
      console.error("Get commissioner history error:", error);
      res.status(500).json({ message: "Could not fetch commissioner history" });
    }
  });

  app.get("/api/leagues/:id/commissioner-profile", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const [commissioner] = await db.select().from(users).where(eq(users.id, league.commissionerId));
      
      if (!commissioner) {
        return res.status(404).json({ message: "Commissioner not found" });
      }

      res.json({
        id: commissioner.id,
        firstName: commissioner.firstName,
        email: commissioner.email,
        profileImageUrl: commissioner.profileImageUrl,
        commissionerSince: commissioner.commissionerSince,
        leaguesCommissioned: commissioner.leaguesCommissioned || 0,
        seasonsCommissioned: commissioner.seasonsCommissioned || 0,
        totalPayoutsProcessed: commissioner.totalPayoutsProcessed || 0,
        commissionerRating: commissioner.commissionerRating,
        commissionerReviewCount: commissioner.commissionerReviewCount || 0,
      });
    } catch (error: any) {
      console.error("Get commissioner profile error:", error);
      res.status(500).json({ message: "Could not fetch commissioner profile" });
    }
  });

  app.post("/api/leagues/:id/transfer-commissioner", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can transfer ownership" });
      }

      const parseResult = transferCommissionerSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { newCommissionerId, newCommissionerName, reason } = parseResult.data;

      const members = await storage.getMembersByLeague(league.id);
      const newCommissionerMember = members.find(m => m.userId === newCommissionerId);
      
      if (!newCommissionerMember) {
        return res.status(400).json({ message: "New commissioner must be a member of this league" });
      }

      await storage.createCommissionerTransfer({
        leagueId: league.id,
        fromUserId: userId,
        toUserId: newCommissionerId,
        fromName: req.user.claims.first_name || "Unknown",
        toName: newCommissionerName || "Unknown",
        reason: reason || null,
      });

      await storage.updateLeague(league.id, { commissionerId: newCommissionerId });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "transfer_commissioner",
        entityType: "league",
        entityId: league.id,
        details: { 
          newCommissionerId, 
          newCommissionerName,
          reason: reason || null,
        },
      });

      res.json({ success: true, message: "Commissioner transferred successfully" });
    } catch (error: any) {
      console.error("Transfer commissioner error:", error);
      res.status(500).json({ message: "Could not transfer commissioner" });
    }
  });

  app.post("/api/leagues/:id/sync-rosters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);

      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can sync rosters" });
      }

      const sleeperLeagueId = league.sleeperId;
      if (!sleeperLeagueId) {
        return res.status(400).json({ message: "No Sleeper league linked" });
      }

      const [rosters, sleeperUsers] = await Promise.all([
        fetchSleeperRosters(sleeperLeagueId),
        fetchSleeperUsers(sleeperLeagueId),
      ]);

      const userMap = new Map(sleeperUsers.map(u => [u.user_id, u]));
      const existingMembers = await storage.getMembersByLeague(league.id);
      const existingSleeperIds = new Set(existingMembers.map(m => m.sleeperId));

      let added = 0;
      for (const roster of rosters) {
        if (!roster.owner_id || existingSleeperIds.has(roster.owner_id)) continue;

        const sleeperUser = userMap.get(roster.owner_id);
        await storage.createMember({
          leagueId: league.id,
          sleeperId: roster.owner_id,
          displayName: sleeperUser?.display_name || `Team ${roster.roster_id}`,
          avatarUrl: sleeperUser?.avatar ? `https://sleepercdn.com/avatars/${sleeperUser.avatar}` : null,
          paymentStatus: "unpaid",
        });
        added++;
      }

      const total = existingMembers.length + added;
      res.json({ added, total });
    } catch (error: any) {
      console.error("Sync rosters error:", error);
      res.status(500).json({ message: "Could not sync rosters" });
    }
  });

  app.get("/api/leagues/:id/orphans", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can view orphan teams" });
      }

      const orphans = await storage.getOrphanTeamsByLeague(league.id);
      const members = await storage.getMembersByLeague(league.id);
      const orphanMembers = members.filter(m => m.isOrphan);

      res.json({ orphanTransfers: orphans, orphanMembers });
    } catch (error: any) {
      console.error("Get orphan teams error:", error);
      res.status(500).json({ message: "Could not fetch orphan teams" });
    }
  });

  app.post("/api/leagues/:id/members/:memberId/orphan", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can mark teams as orphan" });
      }

      const member = await storage.getMember(req.params.memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }

      if (member.isOrphan) {
        return res.status(400).json({ message: "Team is already marked as orphan" });
      }

      const yearsRemaining = member.paidYearsRemaining || 0;
      const escrowAmount = yearsRemaining * league.buyIn * 100;

      await storage.updateMember(member.id, {
        isOrphan: true,
        orphanedAt: new Date(),
        escrowAmount,
      });

      await storage.createOrphanTeamTransfer({
        leagueId: league.id,
        memberId: member.id,
        previousOwnerId: member.userId || null,
        previousOwnerName: member.displayName,
        transferType: "orphaned",
        escrowAmount,
        yearsTransferred: yearsRemaining,
        status: "pending",
        orphanedAt: new Date(),
        notes: req.body.reason || null,
      });

      res.json({ success: true, message: "Team marked as orphan", escrowAmount, yearsRemaining });
    } catch (error: any) {
      console.error("Mark orphan error:", error);
      res.status(500).json({ message: "Could not mark team as orphan" });
    }
  });

  app.post("/api/leagues/:id/members/:memberId/claim", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can assign orphan teams" });
      }

      const member = await storage.getMember(req.params.memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }

      if (!member.isOrphan) {
        return res.status(400).json({ message: "Team is not marked as orphan" });
      }

      const { newOwnerId, newOwnerName } = req.body;
      if (!newOwnerName) {
        return res.status(400).json({ message: "New owner name is required" });
      }

      const orphanTransfers = await storage.getOrphanTeamsByLeague(league.id);
      const pendingTransfer = orphanTransfers.find(t => t.memberId === member.id && t.status === "pending");
      
      if (pendingTransfer) {
        await storage.updateOrphanTeamTransfer(pendingTransfer.id, {
          newOwnerId: newOwnerId || null,
          newOwnerName,
          status: "claimed",
          claimedAt: new Date(),
        });
      }

      await storage.updateMember(member.id, {
        isOrphan: false,
        orphanedAt: null,
        displayName: newOwnerName,
        userId: newOwnerId || null,
      });

      res.json({ 
        success: true, 
        message: "Orphan team claimed successfully",
        escrowTransferred: member.escrowAmount,
        yearsTransferred: member.paidYearsRemaining 
      });
    } catch (error: any) {
      console.error("Claim orphan error:", error);
      res.status(500).json({ message: "Could not claim orphan team" });
    }
  });

  app.post("/api/leagues/:id/members/:memberId/mark-paid", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      if (league.commissionerId !== userId && !coCommissioners.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can mark members as paid" });
      }

      const member = await storage.getMember(req.params.memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }

      if (member.paymentStatus === "paid") {
        return res.status(400).json({ message: "Member is already marked as paid" });
      }

      const note = req.body.note || null;
      await storage.updateMember(member.id, {
        paymentStatus: "paid",
        paidAt: new Date(),
        paymentNote: note,
      } as any);

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "mark_paid_offline",
        entityType: "member",
        entityId: member.id,
        details: {
          memberName: member.displayName,
          note: note || "Marked as paid by commissioner (offline/cash payment)",
        },
      });

      res.json({ success: true, message: `${member.displayName} marked as paid` });
    } catch (error: any) {
      console.error("Mark paid error:", error);
      res.status(500).json({ message: "Could not mark member as paid" });
    }
  });

  app.post("/api/leagues/:id/members/:memberId/revert-paid", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      if (league.commissionerId !== userId && !coCommissioners.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can revert payment status" });
      }
      const member = await storage.getMember(req.params.memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }
      if (member.paymentStatus !== "paid") {
        return res.status(400).json({ message: "Member is not marked as paid" });
      }
      await storage.updateMember(member.id, {
        paymentStatus: "pending",
        paidAt: null,
        paymentNote: null,
      } as any);
      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "revert_paid",
        entityType: "member",
        entityId: member.id,
        details: { memberName: member.displayName, note: "Payment status reverted by commissioner" },
      });
      res.json({ success: true, message: `${member.displayName} reverted to unpaid` });
    } catch (error: any) {
      console.error("Revert paid error:", error);
      res.status(500).json({ message: "Could not revert payment status" });
    }
  });

  app.post("/api/leagues/:id/remind-all", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);

      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can send reminders" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const unpaidMembers = leagueMembers.filter(m => m.paymentStatus !== "paid" && m.userId);

      let sentCount = 0;
      for (const member of unpaidMembers) {
        if (member.userId) {
          await storage.createNotification({
            userId: member.userId,
            type: "payment_reminder",
            title: "Payment Reminder",
            message: `Your payment for ${league.name} is still outstanding`,
            leagueId: league.id,
            leagueName: league.name,
            actionUrl: `/pay/${league.id}`,
            category: "payments",
          });
          sentCount++;
        }
      }

      res.json({ success: true, count: sentCount });
    } catch (error: any) {
      console.error("Remind all error:", error);
      res.status(500).json({ message: "Could not send reminders" });
    }
  });

  app.post("/api/leagues/:id/members/:memberId/remind", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      if (league.commissionerId !== userId && !coCommissioners.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can send reminders" });
      }
      const member = await storage.getMember(req.params.memberId);
      if (!member || member.leagueId !== league.id) {
        return res.status(404).json({ message: "Member not found" });
      }
      if (member.paymentStatus === "paid") {
        return res.status(400).json({ message: "Member has already paid" });
      }
      if (member.userId) {
        await storage.createNotification({
          userId: member.userId,
          type: "payment_reminder",
          title: "Payment Reminder",
          message: `Your payment for ${league.name} is still outstanding. Please pay as soon as possible.`,
          leagueId: league.id,
          leagueName: league.name,
          actionUrl: `/pay/${league.id}`,
          category: "payments",
        });
      }
      res.json({ success: true, message: `Reminder sent to ${member.displayName}` });
    } catch (error: any) {
      console.error("Individual remind error:", error);
      res.status(500).json({ message: "Could not send reminder" });
    }
  });

  app.post("/api/leagues/:id/announce", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);

      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can send announcements" });
      }

      const { message } = req.body;
      if (!message || typeof message !== "string" || message.trim().length === 0) {
        return res.status(400).json({ message: "Announcement message is required" });
      }

      if (message.length > 500) {
        return res.status(400).json({ message: "Announcement message must be 500 characters or less" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);

      let sentCount = 0;
      for (const member of leagueMembers) {
        if (member.userId) {
          await storage.createNotification({
            userId: member.userId,
            type: "league_announcement",
            title: "League Announcement",
            message: message.trim(),
            leagueId: league.id,
            leagueName: league.name,
            actionUrl: `/leagues/${league.id}`,
            category: "league",
          });
          sentCount++;
        }
      }

      res.json({ sent: sentCount });
    } catch (error: any) {
      console.error("Announce error:", error);
      res.status(500).json({ message: "Could not send announcement" });
    }
  });

  app.post("/api/leagues/:id/co-commissioners", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can add co-commissioners" });
      }

      const { coCommissionerId, coCommissionerName } = req.body;
      if (!coCommissionerId) {
        return res.status(400).json({ message: "Co-commissioner ID is required" });
      }

      const currentCoCommissioners = (league.coCommissionerIds as string[]) || [];
      if (currentCoCommissioners.includes(coCommissionerId)) {
        return res.status(400).json({ message: "User is already a co-commissioner" });
      }

      const updatedCoCommissioners = [...currentCoCommissioners, coCommissionerId];
      await storage.updateLeague(league.id, { coCommissionerIds: updatedCoCommissioners });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "add_co_commissioner",
        entityType: "league",
        entityId: league.id,
        details: { coCommissionerId, coCommissionerName },
      });

      res.json({ success: true, message: "Co-commissioner added successfully" });
    } catch (error: any) {
      console.error("Add co-commissioner error:", error);
      res.status(500).json({ message: "Could not add co-commissioner" });
    }
  });

  app.delete("/api/leagues/:id/co-commissioners/:coCommissionerId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can remove co-commissioners" });
      }

      const currentCoCommissioners = (league.coCommissionerIds as string[]) || [];
      const updatedCoCommissioners = currentCoCommissioners.filter(id => id !== req.params.coCommissionerId);
      
      await storage.updateLeague(league.id, { coCommissionerIds: updatedCoCommissioners });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "remove_co_commissioner",
        entityType: "league",
        entityId: league.id,
        details: { coCommissionerId: req.params.coCommissionerId },
      });

      res.json({ success: true, message: "Co-commissioner removed successfully" });
    } catch (error: any) {
      console.error("Remove co-commissioner error:", error);
      res.status(500).json({ message: "Could not remove co-commissioner" });
    }
  });

  app.patch("/api/leagues/:id/settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can update league settings" });
      }

      const { payoutApprovalMode, votingDeadlineDays, fundsLockDate, seasonEndDate } = req.body;
      const updates: any = {};

      if (payoutApprovalMode && ["commissioner", "majority_vote"].includes(payoutApprovalMode)) {
        updates.payoutApprovalMode = payoutApprovalMode;
      }
      if (votingDeadlineDays && votingDeadlineDays >= 1 && votingDeadlineDays <= 14) {
        updates.votingDeadlineDays = votingDeadlineDays;
      }
      // Handle fund lock dates - validate and set
      if (fundsLockDate !== undefined) {
        updates.fundsLockDate = fundsLockDate ? new Date(fundsLockDate) : null;
      }
      if (seasonEndDate !== undefined) {
        updates.seasonEndDate = seasonEndDate ? new Date(seasonEndDate) : null;
      }
      if (req.body.showVotesPublicly !== undefined) {
        updates.showVotesPublicly = !!req.body.showVotesPublicly;
      }
      // Validate that lock date is before end date if both are set
      if (updates.fundsLockDate && updates.seasonEndDate) {
        if (new Date(updates.fundsLockDate) >= new Date(updates.seasonEndDate)) {
          return res.status(400).json({ message: "Lock date must be before season end date" });
        }
      }

      await storage.updateLeague(league.id, updates);

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "update_league_settings",
        entityType: "league",
        entityId: league.id,
        details: updates,
      });

      res.json({ success: true, message: "League settings updated" });
    } catch (error: any) {
      console.error("Update settings error:", error);
      res.status(500).json({ message: "Could not update settings" });
    }
  });

  app.get("/api/leagues/:id/audit-log", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);
      const allMembers = await storage.getMembersByLeague(league.id);
      const isMember = allMembers.some(m => m.userId === userId);

      if (!isCommissioner && !isCoCommissioner && !isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const logs = await storage.getAuditLogsByLeague(league.id);

      if (!isCommissioner && !isCoCommissioner) {
        const memberVisibleActions = [
          "mark_paid", "payout_proposed", "payout_approved", "vote_cast",
          "co_commissioner_added", "co_commissioner_removed", "season_added",
          "member_orphaned", "member_claimed", "trade_recorded",
          "weekly_winner_added", "season_award_added",
        ];
        const filtered = logs.filter((log: any) =>
          memberVisibleActions.includes(log.action) ||
          log.action?.includes("paid") ||
          log.action?.includes("payout") ||
          log.action?.includes("vote")
        );
        return res.json(filtered);
      }

      res.json(logs);
    } catch (error: any) {
      console.error("Get audit log error:", error);
      res.status(500).json({ message: "Could not fetch audit logs" });
    }
  });

  app.post("/api/leagues/:id/payout-proposals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can create payout proposals" });
      }

      // Check if funds are locked
      const now = new Date();
      if (league.fundsLockDate && league.seasonEndDate) {
        const lockDate = new Date(league.fundsLockDate);
        const endDate = new Date(league.seasonEndDate);
        if (now >= lockDate && now < endDate) {
          return res.status(403).json({ 
            message: "Funds are locked until end of season. Payouts cannot be requested during this period.",
            fundsLocked: true,
            unlockDate: league.seasonEndDate
          });
        }
      }

      const { payouts, notes, seasonId } = req.body;
      if (!payouts || !Array.isArray(payouts) || payouts.length === 0) {
        return res.status(400).json({ message: "Payouts array is required" });
      }

      const votingDeadline = new Date();
      votingDeadline.setDate(votingDeadline.getDate() + (league.votingDeadlineDays || 3));

      // All proposals start as pending - commissioner or majority must still approve
      const proposal = await storage.createPayoutProposal({
        leagueId: league.id,
        seasonId: seasonId || null,
        proposedBy: userId,
        proposedByName: req.user.claims.first_name || "Commissioner",
        payouts,
        status: "pending",
        votingDeadline,
        approvedAt: null,
        notes: notes || null,
      });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "create_payout_proposal",
        entityType: "payout_proposal",
        entityId: proposal.id,
        details: { payouts, approvalMode: league.payoutApprovalMode },
      });

      res.json(proposal);
    } catch (error: any) {
      console.error("Create payout proposal error:", error);
      res.status(500).json({ message: "Could not create payout proposal" });
    }
  });

  app.get("/api/leagues/:id/payout-proposals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const isMember = members.some(m => m.userId === userId);
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId || coCommissioners.includes(userId);

      if (!isMember && !isCommissioner) {
        return res.status(403).json({ message: "Access denied" });
      }

      const proposals = await storage.getPayoutProposalsByLeague(league.id);
      
      const proposalsWithVotes = await Promise.all(proposals.map(async (proposal) => {
        const votes = await storage.getVotesByProposal(proposal.id);
        return { ...proposal, votes };
      }));

      res.json(proposalsWithVotes);
    } catch (error: any) {
      console.error("Get payout proposals error:", error);
      res.status(500).json({ message: "Could not fetch payout proposals" });
    }
  });

  app.post("/api/payout-proposals/:id/vote", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const proposal = await storage.getPayoutProposal(req.params.id);
      
      if (!proposal) {
        return res.status(404).json({ message: "Proposal not found" });
      }

      if (proposal.status !== "pending") {
        return res.status(400).json({ message: "Voting is closed for this proposal" });
      }

      const league = await storage.getLeague(proposal.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const paidMembers = members.filter(m => m.paymentStatus === "paid");
      const userMember = paidMembers.find(m => m.userId === userId);

      if (!userMember) {
        return res.status(403).json({ message: "Only paid members can vote" });
      }

      const existingVote = await storage.getVoteByMemberAndProposal(userMember.id, proposal.id);
      if (existingVote) {
        return res.status(400).json({ message: "You have already voted on this proposal" });
      }

      const { vote, reason } = req.body;
      if (!vote || !["approve", "deny"].includes(vote)) {
        return res.status(400).json({ message: "Vote must be 'approve' or 'deny'" });
      }

      await storage.createPayoutVote({
        proposalId: proposal.id,
        memberId: userMember.id,
        userId,
        userName: req.user.claims.first_name || userMember.displayName,
        vote,
        reason: reason || null,
      });

      const allVotes = await storage.getVotesByProposal(proposal.id);
      const approveVotes = allVotes.filter(v => v.vote === "approve").length;
      const denyVotes = allVotes.filter(v => v.vote === "deny").length;
      const majorityThreshold = Math.ceil(paidMembers.length / 2);

      let autoResult: string | null = null;

      if (denyVotes >= majorityThreshold) {
        await storage.updatePayoutProposal(proposal.id, {
          status: "denied",
          deniedAt: new Date(),
        });
        autoResult = "denied";
      } else if (approveVotes >= majorityThreshold) {
        await storage.updatePayoutProposal(proposal.id, {
          status: "approved",
          approvedAt: new Date(),
        });

        const payouts = proposal.payouts as Array<{ memberId: string; memberName?: string; amount: number; place: number }>;
        await creditWinnersWallets(proposal.id, league, payouts);
        await notifyNonWinnersSeasonEnd(league, new Set(payouts.map(p => p.memberId)));

        if (proposal.seasonId) {
          const season = await storage.getLeagueSeason(proposal.seasonId);
          if (season && season.autoPayoutProposalId === proposal.id) {
            await storage.updateLeagueSeason(season.id, {
              status: "completed",
              seasonEndDate: new Date(),
            });
          }
        }

        autoResult = "approved";
      }

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || userMember.displayName,
        action: autoResult ? `vote_auto_${autoResult}` : "vote_on_proposal",
        entityType: "payout_proposal",
        entityId: proposal.id,
        details: { vote, reason, autoResult },
      });

      res.json({ 
        success: true, 
        message: autoResult ? `Vote recorded. Proposal auto-${autoResult} by majority vote.` : "Vote recorded",
        autoResult,
      });
    } catch (error: any) {
      console.error("Vote error:", error);
      res.status(500).json({ message: "Could not record vote" });
    }
  });

  // Commissioner explicit approval endpoint
  app.post("/api/payout-proposals/:id/commissioner-approve", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const proposal = await storage.getPayoutProposal(req.params.id);
      
      if (!proposal) {
        return res.status(404).json({ message: "Proposal not found" });
      }

      if (proposal.status !== "pending") {
        return res.status(400).json({ message: "Proposal is not pending" });
      }

      const league = await storage.getLeague(proposal.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      // Check if user is commissioner or co-commissioner
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can approve payouts" });
      }

      if (isCoCommissioner && !isCommissioner && proposal.proposedBy === userId) {
        return res.status(403).json({ message: "A different commissioner must approve this payout. Co-commissioners cannot approve their own proposals." });
      }

      // Check if funds are locked
      const now = new Date();
      if (league.fundsLockDate && league.seasonEndDate) {
        const lockDate = new Date(league.fundsLockDate);
        const endDate = new Date(league.seasonEndDate);
        if (now >= lockDate && now < endDate) {
          return res.status(403).json({ 
            message: "Funds are locked until end of season. Payouts cannot be approved during this period.",
            fundsLocked: true,
            unlockDate: league.seasonEndDate
          });
        }
      }

      // Check if league is in commissioner approval mode
      if (league.payoutApprovalMode !== "commissioner") {
        return res.status(400).json({ message: "League requires majority vote approval, not commissioner approval" });
      }

      // Approve the proposal
      await storage.updatePayoutProposal(proposal.id, {
        status: "approved",
        approvedAt: new Date(),
      });

      // Credit winners' wallets
      const payouts = proposal.payouts as Array<{ memberId: string; memberName?: string; amount: number; place: number }>;
      await creditWinnersWallets(proposal.id, league, payouts);
      await notifyNonWinnersSeasonEnd(league, new Set(payouts.map(p => p.memberId)));

      // Mark season as completed if this was the auto payout proposal
      if (proposal.seasonId) {
        const season = await storage.getLeagueSeason(proposal.seasonId);
        if (season && season.autoPayoutProposalId === proposal.id) {
          await storage.updateLeagueSeason(season.id, {
            status: "completed",
            seasonEndDate: new Date(),
          });
        }
      }

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "commissioner_approve_proposal",
        entityType: "payout_proposal",
        entityId: proposal.id,
        details: { payouts },
      });

      res.json({ success: true, message: "Payout approved and winners credited" });
    } catch (error: any) {
      console.error("Commissioner approve error:", error);
      res.status(500).json({ message: "Could not approve payout" });
    }
  });

  // Check for completed playoffs and automatically create payout proposal
  app.post("/api/leagues/:id/check-auto-payout", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      // Only commissioners can trigger manual check
      const coCommissionerIds = league.coCommissionerIds as string[] || [];
      if (league.commissionerId !== userId && !coCommissionerIds.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can check for auto-payouts" });
      }

      // Check if funds are locked
      const now = new Date();
      if (league.fundsLockDate && league.seasonEndDate) {
        const lockDate = new Date(league.fundsLockDate);
        const endDate = new Date(league.seasonEndDate);
        if (now >= lockDate && now < endDate) {
          return res.status(403).json({ 
            message: "Funds are locked until end of season. Auto-payouts cannot be triggered during this period.",
            fundsLocked: true,
            unlockDate: league.seasonEndDate
          });
        }
      }

      // Get current active season
      const seasons = await storage.getLeagueSeasonsByLeague(league.id);
      const currentSeason = seasons.find(s => s.status === "active" || s.status === "in_progress");

      if (!currentSeason) {
        return res.status(400).json({ message: "No active season found" });
      }

      if (currentSeason.autoPayoutProposalCreated) {
        return res.json({ 
          message: "Auto payout proposal already created for this season",
          alreadyCreated: true,
          proposalId: currentSeason.autoPayoutProposalId
        });
      }

      // Create automatic payout proposal (this function checks Sleeper internally)
      const result = await checkAndCreateAutoPayoutProposal(league, currentSeason);

      if (result.created) {
        return res.json({
          message: "Automatic payout proposal created! Winners detected and proposal is now pending approval.",
          playoffsComplete: true,
          proposalId: result.proposalId
        });
      } else if (result.error === "Playoffs not yet complete") {
        return res.json({ 
          message: "Playoffs not yet complete on Sleeper. Check back after the championship game.",
          playoffsComplete: false
        });
      } else {
        return res.status(400).json({
          message: result.error || "Could not create automatic payout proposal",
          playoffsComplete: true
        });
      }
    } catch (error: any) {
      console.error("Auto-payout check error:", error);
      res.status(500).json({ message: "Could not check for auto-payouts" });
    }
  });

  // Manually trigger processing of season awards (weekly high scorers, best record, etc.)
  app.post("/api/leagues/:id/process-season-awards", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      // Only commissioners can trigger award processing
      const coCommissionerIds = league.coCommissionerIds as string[] || [];
      if (league.commissionerId !== userId && !coCommissionerIds.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can process season awards" });
      }

      // Get current or specified season
      const { seasonId } = req.body;
      let season: any;
      
      if (seasonId) {
        season = await storage.getLeagueSeason(seasonId);
      } else {
        const seasons = await storage.getLeagueSeasonsByLeague(league.id);
        season = seasons.find((s: any) => s.status === "winners_detected" || s.status === "active" || s.status === "in_progress");
      }

      if (!season) {
        return res.status(400).json({ message: "No eligible season found" });
      }

      // Process award payouts
      const { processSeasonAwardPayouts } = await import("./auto-payouts");
      const result = await processSeasonAwardPayouts(league, season);

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "process_season_awards",
        entityType: "season",
        entityId: season.id,
        details: { processed: result.processed, errors: result.errors },
      });

      res.json({
        message: `Processed ${result.processed} award payouts`,
        processed: result.processed,
        errors: result.errors,
        seasonId: season.id,
      });
    } catch (error: any) {
      console.error("Process season awards error:", error);
      res.status(500).json({ message: "Could not process season awards" });
    }
  });

  // Manually trigger detection of optional prizes (creates award records)
  app.post("/api/leagues/:id/detect-season-awards", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      // Only commissioners can trigger award detection
      const coCommissionerIds = league.coCommissionerIds as string[] || [];
      if (league.commissionerId !== userId && !coCommissionerIds.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can detect season awards" });
      }

      // Get current or specified season
      const { seasonId } = req.body;
      let season: any;
      
      if (seasonId) {
        season = await storage.getLeagueSeason(seasonId);
      } else {
        const seasons = await storage.getLeagueSeasonsByLeague(league.id);
        season = seasons.find((s: any) => s.status === "active" || s.status === "in_progress" || s.status === "winners_detected");
      }

      if (!season) {
        return res.status(400).json({ message: "No eligible season found" });
      }

      // Get playoff winners (may not be complete yet)
      const winners = await getPlayoffWinnersFromSleeper(league.sleeperId);
      const members = await storage.getMembersByLeague(league.id);
      const sleeperIdToMember = new Map<string, any>();
      members.forEach(m => {
        if (m.sleeperId) {
          sleeperIdToMember.set(m.sleeperId, m);
        }
      });

      // Create season awards
      const { createSeasonAwards } = await import("./auto-payouts");
      const result = await createSeasonAwards(league, season, members, winners, sleeperIdToMember);

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "detect_season_awards",
        entityType: "season",
        entityId: season.id,
        details: { created: result.created, errors: result.errors },
      });

      res.json({
        message: `Detected and created ${result.created} season awards`,
        created: result.created,
        errors: result.errors,
        seasonId: season.id,
        playoffsComplete: winners.isComplete,
      });
    } catch (error: any) {
      console.error("Detect season awards error:", error);
      res.status(500).json({ message: "Could not detect season awards" });
    }
  });

  // Get playoff status from Sleeper
  app.get("/api/leagues/:id/playoff-status", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const winners = await getPlayoffWinnersFromSleeper(league.sleeperId);
      const members = await storage.getMembersByLeague(league.id);
      
      // Map Sleeper IDs to member names
      const getMemberName = (sleeperId: string | null) => {
        if (!sleeperId) return null;
        const member = members.find(m => m.sleeperId === sleeperId);
        return member?.displayName || null;
      };

      res.json({
        isComplete: winners.isComplete,
        first: winners.first ? {
          rosterId: winners.first.rosterId,
          memberName: getMemberName(winners.first.sleeperId)
        } : null,
        second: winners.second ? {
          rosterId: winners.second.rosterId,
          memberName: getMemberName(winners.second.sleeperId)
        } : null,
        third: winners.third ? {
          rosterId: winners.third.rosterId,
          memberName: getMemberName(winners.third.sleeperId)
        } : null,
      });
    } catch (error: any) {
      console.error("Playoff status error:", error);
      res.status(500).json({ message: "Could not fetch playoff status" });
    }
  });

  app.post("/api/payout-proposals/:id/process-deadline", isAuthenticated, async (req: any, res) => {
    try {
      const proposal = await storage.getPayoutProposal(req.params.id);
      
      if (!proposal) {
        return res.status(404).json({ message: "Proposal not found" });
      }

      if (proposal.status !== "pending") {
        return res.status(400).json({ message: "Proposal is not pending" });
      }

      const now = new Date();
      if (now < proposal.votingDeadline) {
        return res.status(400).json({ message: "Voting deadline has not passed" });
      }

      const league = await storage.getLeague(proposal.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const paidMembers = members.filter(m => m.paymentStatus === "paid");
      const allVotes = await storage.getVotesByProposal(proposal.id);
      const denyVotes = allVotes.filter(v => v.vote === "deny").length;
      const majorityThreshold = Math.ceil(paidMembers.length / 2);

      if (denyVotes >= majorityThreshold) {
        await storage.updatePayoutProposal(proposal.id, {
          status: "denied",
          deniedAt: new Date(),
        });
        res.json({ success: true, status: "denied" });
      } else {
        await storage.updatePayoutProposal(proposal.id, {
          status: "approved",
          approvedAt: new Date(),
          autoApproved: true,
        });

        const payouts = proposal.payouts as Array<{ memberId: string; memberName?: string; amount: number; place: number }>;
        await creditWinnersWallets(proposal.id, league, payouts);
        await notifyNonWinnersSeasonEnd(league, new Set(payouts.map(p => p.memberId)));

        // Mark season as completed if this was the auto payout proposal
        if (proposal.seasonId) {
          const season = await storage.getLeagueSeason(proposal.seasonId);
          if (season && season.autoPayoutProposalId === proposal.id) {
            await storage.updateLeagueSeason(season.id, {
              status: "completed",
              seasonEndDate: new Date(),
            });
          }
        }

        await storage.createAuditLog({
          leagueId: league.id,
          userId: "system",
          userName: "System",
          action: "auto_approve_proposal",
          entityType: "payout_proposal",
          entityId: proposal.id,
          details: { denyVotes, totalMembers: paidMembers.length, majorityThreshold },
        });

        res.json({ success: true, status: "approved", autoApproved: true });
      }
    } catch (error: any) {
      console.error("Process deadline error:", error);
      res.status(500).json({ message: "Could not process deadline" });
    }
  });

  // Dynasty Prizes endpoints
  app.patch("/api/leagues/:id/dynasty-prizes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can update dynasty prizes" });
      }

      const { dynastyPrizes } = req.body;
      await storage.updateLeague(league.id, { dynastyPrizes });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "update_dynasty_prizes",
        entityType: "league",
        entityId: league.id,
        details: { dynastyPrizes },
      });

      res.json({ success: true, message: "Dynasty prizes updated" });
    } catch (error: any) {
      console.error("Update dynasty prizes error:", error);
      res.status(500).json({ message: "Could not update dynasty prizes" });
    }
  });

  app.get("/api/leagues/:id/weekly-winners", isAuthenticated, async (req: any, res) => {
    try {
      const winners = await storage.getWeeklyWinnersByLeague(req.params.id);
      res.json(winners);
    } catch (error: any) {
      console.error("Get weekly winners error:", error);
      res.status(500).json({ message: "Could not fetch weekly winners" });
    }
  });

  app.post("/api/leagues/:id/weekly-winners", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can add weekly winners" });
      }

      const { week, memberId, memberName, points, amount, seasonId } = req.body;
      
      const winner = await storage.createWeeklyWinner({
        leagueId: league.id,
        seasonId: seasonId || null,
        week,
        memberId,
        memberName,
        points,
        amount,
      });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "add_weekly_winner",
        entityType: "weekly_winner",
        entityId: winner.id,
        details: { week, memberName, points, amount },
      });

      res.json(winner);
    } catch (error: any) {
      console.error("Add weekly winner error:", error);
      res.status(500).json({ message: "Could not add weekly winner" });
    }
  });

  app.get("/api/leagues/:id/season-awards", isAuthenticated, async (req: any, res) => {
    try {
      const awards = await storage.getSeasonAwardsByLeague(req.params.id);
      res.json(awards);
    } catch (error: any) {
      console.error("Get season awards error:", error);
      res.status(500).json({ message: "Could not fetch season awards" });
    }
  });

  app.post("/api/leagues/:id/season-awards", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = coCommissioners.includes(userId);

      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can add season awards" });
      }

      const { awardType, memberId, memberName, statValue, amount, seasonId, season } = req.body;
      
      const award = await storage.createSeasonAward({
        leagueId: league.id,
        seasonId: seasonId || null,
        season: season || league.season,
        awardType,
        memberId,
        memberName,
        statValue,
        amount,
      });

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "add_season_award",
        entityType: "season_award",
        entityId: award.id,
        details: { awardType, memberName, statValue, amount },
      });

      res.json(award);
    } catch (error: any) {
      console.error("Add season award error:", error);
      res.status(500).json({ message: "Could not add season award" });
    }
  });

  // Multi-year tracking endpoints for dynasty leagues
  app.get("/api/leagues/:id/dynasty-stats", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      if (league.leagueType !== "dynasty") {
        return res.status(400).json({ message: "This endpoint is only for dynasty leagues" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const seasons = await storage.getLeagueSeasonsByLeague(league.id);
      const payouts = await storage.getPayoutsByLeague(league.id);
      const weeklyWinners = await storage.getWeeklyWinnersByLeague(league.id);
      const seasonAwards = await storage.getSeasonAwardsByLeague(league.id);

      // Calculate all-time winnings per member
      const winningsMap: Record<string, { memberId: string; memberName: string; avatarUrl: string | null; totalWinnings: number; championships: number; weeklyWins: number; awards: string[] }> = {};

      // Initialize all members
      members.forEach(m => {
        winningsMap[m.id] = {
          memberId: m.id,
          memberName: m.displayName,
          avatarUrl: m.avatarUrl,
          totalWinnings: 0,
          championships: 0,
          weeklyWins: 0,
          awards: [],
        };
      });

      // Add completed payouts only
      payouts.forEach(p => {
        if (p.memberId && winningsMap[p.memberId] && p.status === "completed") {
          winningsMap[p.memberId].totalWinnings += p.amount || 0;
        }
      });

      // Count championships from completed seasons
      seasons.forEach(s => {
        if (s.championMemberId && winningsMap[s.championMemberId] && s.status === "completed") {
          winningsMap[s.championMemberId].championships += 1;
        }
      });

      // Add weekly winner amounts (only paid out)
      weeklyWinners.forEach(w => {
        if (w.memberId && winningsMap[w.memberId] && w.payoutStatus === "paid") {
          winningsMap[w.memberId].totalWinnings += w.amount || 0;
          winningsMap[w.memberId].weeklyWins += 1;
        }
      });

      // Add season awards (only paid out)
      seasonAwards.forEach(a => {
        if (a.memberId && winningsMap[a.memberId] && a.payoutStatus === "paid") {
          winningsMap[a.memberId].totalWinnings += a.amount || 0;
          winningsMap[a.memberId].awards.push(a.awardType);
        }
      });

      // Sort by total winnings
      const leaderboard = Object.values(winningsMap)
        .filter(m => m.totalWinnings > 0 || m.championships > 0 || m.weeklyWins > 0)
        .sort((a, b) => b.totalWinnings - a.totalWinnings);

      // Dynasty champions (members with most championships)
      const dynastyChampions = Object.values(winningsMap)
        .filter(m => m.championships > 0)
        .sort((a, b) => b.championships - a.championships);

      // Historical payout records by season
      const historicalPayouts = seasons.map(s => {
        const seasonWeeklyWinners = weeklyWinners.filter(w => w.seasonId === s.id);
        const seasonSeasonAwards = seasonAwards.filter(a => a.seasonId === s.id);
        
        return {
          seasonId: s.id,
          year: s.year,
          status: s.status,
          championName: s.championName,
          championId: s.championMemberId,
          runnerUpName: s.runnerUpName,
          thirdPlaceName: s.thirdPlaceName,
          totalPot: (s.totalPot || 0),
          weeklyWinnerCount: seasonWeeklyWinners.length,
          weeklyWinnerTotal: seasonWeeklyWinners.reduce((sum, w) => sum + (w.amount || 0), 0),
          awards: seasonSeasonAwards.map(a => ({
            type: a.awardType,
            memberName: a.memberName,
            amount: a.amount,
            statValue: a.statValue,
          })),
        };
      }).sort((a, b) => Number(b.year) - Number(a.year));

      res.json({
        leaderboard,
        dynastyChampions,
        historicalPayouts,
        totalSeasons: seasons.length,
        foundedYear: league.foundedYear,
      });
    } catch (error: any) {
      console.error("Get dynasty stats error:", error);
      res.status(500).json({ message: "Could not fetch dynasty stats" });
    }
  });

  // Draft Pick Trade Settings
  app.get("/api/leagues/:id/trade-settings", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const userId = req.user.claims.sub;
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[] || []).includes(userId);
      
      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can view trade settings" });
      }

      res.json({
        allowFuturePickTrades: league.allowFuturePickTrades,
        tradePaymentDeadlineDays: league.tradePaymentDeadlineDays,
        tradeReminderSchedule: league.tradeReminderSchedule,
      });
    } catch (error: any) {
      console.error("Get trade settings error:", error);
      res.status(500).json({ message: "Could not fetch trade settings" });
    }
  });

  app.put("/api/leagues/:id/trade-settings", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const userId = req.user.claims.sub;
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[] || []).includes(userId);
      
      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can update trade settings" });
      }

      const schema = z.object({
        allowFuturePickTrades: z.boolean().optional(),
        tradePaymentDeadlineDays: z.number().min(1).max(14).optional(),
        tradeReminderSchedule: z.array(z.number()).optional(),
      });

      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ message: "Invalid request data", errors: parseResult.error.issues });
      }

      const updated = await storage.updateLeague(league.id, parseResult.data);

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "update_trade_settings",
        entityType: "league",
        entityId: league.id,
        details: parseResult.data,
      });

      res.json({
        allowFuturePickTrades: updated?.allowFuturePickTrades,
        tradePaymentDeadlineDays: updated?.tradePaymentDeadlineDays,
        tradeReminderSchedule: updated?.tradeReminderSchedule,
      });
    } catch (error: any) {
      console.error("Update trade settings error:", error);
      res.status(500).json({ message: "Could not update trade settings" });
    }
  });

  // Draft Pick Trades
  app.get("/api/leagues/:id/trades", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const userId = req.user.claims.sub;
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[] || []).includes(userId);
      
      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can view trades" });
      }

      const trades = await storage.getDraftPickTradesByLeague(league.id);
      const members = await storage.getMembersByLeague(league.id);
      const memberMap = Object.fromEntries(members.map(m => [m.id, m]));

      const enrichedTrades = await Promise.all(trades.map(async trade => {
        const notifications = await storage.getTradeNotificationsByTrade(trade.id);
        return {
          ...trade,
          fromMember: memberMap[trade.fromMemberId],
          toMember: memberMap[trade.toMemberId],
          paymentMember: trade.paymentMemberId ? memberMap[trade.paymentMemberId] : null,
          notifications,
        };
      }));

      res.json(enrichedTrades);
    } catch (error: any) {
      console.error("Get trades error:", error);
      res.status(500).json({ message: "Could not fetch trades" });
    }
  });

  app.post("/api/leagues/:id/trades", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const userId = req.user.claims.sub;
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[] || []).includes(userId);
      
      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can add trades" });
      }

      const schema = z.object({
        seasonYear: z.string().min(4),
        fromMemberId: z.string().min(1),
        toMemberId: z.string().min(1),
        pickDetails: z.object({
          round: z.number().min(1),
          pick: z.number().optional(),
          originalOwnerSleeperId: z.string().optional(),
          originalOwnerName: z.string().optional(),
        }),
        sleeperTransactionId: z.string().optional(),
        notes: z.string().optional(),
      });

      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ message: "Invalid request data", errors: parseResult.error.issues });
      }

      const { seasonYear, fromMemberId, toMemberId, pickDetails, sleeperTransactionId, notes } = parseResult.data;

      const fromMember = await storage.getMember(fromMemberId);
      const toMember = await storage.getMember(toMemberId);
      
      if (!fromMember || !toMember) {
        return res.status(400).json({ message: "Invalid member IDs" });
      }

      // Check if the team trading away the pick (toMember - they are giving away their future pick) has paid for that year
      // The person receiving the pick (fromMember) needs to give something in return, but the person giving the pick (toMember) 
      // needs to have paid for that future year
      const seasons = await storage.getLeagueSeasonsByLeague(league.id);
      const targetSeason = seasons.find(s => s.year === seasonYear);
      
      let requiresPayment = false;
      let paymentMemberId: string | null = null;
      let paymentAmount: number | null = null;
      
      if (targetSeason) {
        // Check if toMember has paid for that season
        const seasonPayments = await storage.getSeasonPaymentsBySeason(targetSeason.id);
        const memberPayment = seasonPayments.find(p => p.memberId === toMemberId && p.status === "paid");
        
        if (!memberPayment) {
          requiresPayment = true;
          paymentMemberId = toMemberId;
          paymentAmount = targetSeason.buyIn * 100; // Convert to cents
        }
      } else {
        // Season doesn't exist yet - they need to pay for that year
        requiresPayment = true;
        paymentMemberId = toMemberId;
        paymentAmount = league.buyIn * 100; // Use current league buy-in
      }

      const paymentDeadline = new Date();
      paymentDeadline.setDate(paymentDeadline.getDate() + (league.tradePaymentDeadlineDays || 3));

      const trade = await storage.createDraftPickTrade({
        leagueId: league.id,
        sleeperTransactionId: sleeperTransactionId || null,
        seasonYear,
        fromMemberId,
        fromMemberName: fromMember.displayName,
        toMemberId,
        toMemberName: toMember.displayName,
        pickDetails,
        requiresPayment,
        paymentMemberId,
        paymentAmount,
        status: requiresPayment ? "pending_payment" : "approved",
        paymentDeadline: requiresPayment ? paymentDeadline : null,
        lastReminderAt: null,
        reminderCount: 0,
        resolvedAt: requiresPayment ? null : new Date(),
        denialReason: null,
        notes: notes || null,
      });

      // Create initial notification if payment is required
      if (requiresPayment && paymentMemberId) {
        const paymentMember = paymentMemberId === toMemberId ? toMember : fromMember;
        await storage.createTradeNotification({
          tradeId: trade.id,
          leagueId: league.id,
          recipientEmail: paymentMember.email,
          recipientMemberId: paymentMemberId,
          notificationType: "payment_required",
          subject: `Payment Required for Draft Pick Trade - ${league.name}`,
          body: `Your trade involving a ${seasonYear} Round ${pickDetails.round} pick requires payment of ${formatCurrency(paymentAmount || 0, league.currency || "USD")} by ${paymentDeadline.toLocaleDateString()}.`,
          status: "pending",
          sentAt: null,
          errorMessage: null,
        });
      }

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: "create_draft_pick_trade",
        entityType: "trade",
        entityId: trade.id,
        details: { seasonYear, fromMemberId, toMemberId, pickDetails, requiresPayment },
      });

      res.json(trade);
    } catch (error: any) {
      console.error("Create trade error:", error);
      res.status(500).json({ message: "Could not create trade" });
    }
  });

  app.post("/api/leagues/:id/trades/:tradeId/resolve", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const userId = req.user.claims.sub;
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[] || []).includes(userId);
      
      if (!isCommissioner && !isCoCommissioner) {
        return res.status(403).json({ message: "Only commissioners can resolve trades" });
      }

      const trade = await storage.getDraftPickTrade(req.params.tradeId);
      if (!trade || trade.leagueId !== league.id) {
        return res.status(404).json({ message: "Trade not found" });
      }

      const schema = z.object({
        action: z.enum(["approve", "deny", "reverse"]),
        reason: z.string().optional(),
      });

      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ message: "Invalid request data", errors: parseResult.error.issues });
      }

      const { action, reason } = parseResult.data;

      let newStatus: string;
      switch (action) {
        case "approve":
          newStatus = "approved";
          break;
        case "deny":
          newStatus = "denied";
          break;
        case "reverse":
          newStatus = "reversed";
          break;
        default:
          return res.status(400).json({ message: "Invalid action" });
      }

      const updated = await storage.updateDraftPickTrade(trade.id, {
        status: newStatus,
        resolvedAt: new Date(),
        denialReason: reason || null,
      });

      // Notify the league if trade was denied or reversed
      if (action === "deny" || action === "reverse") {
        const members = await storage.getMembersByLeague(league.id);
        for (const member of members) {
          if (member.email) {
            await storage.createTradeNotification({
              tradeId: trade.id,
              leagueId: league.id,
              recipientEmail: member.email,
              recipientMemberId: member.id,
              notificationType: action === "deny" ? "trade_denied" : "trade_reversed",
              subject: `Draft Pick Trade ${action === "deny" ? "Denied" : "Reversed"} - ${league.name}`,
              body: `A trade involving a ${trade.seasonYear} Round ${(trade.pickDetails as any).round} pick has been ${action === "deny" ? "denied" : "reversed"}. Reason: ${reason || "No reason provided"}`,
              status: "pending",
              sentAt: null,
              errorMessage: null,
            });
          }
        }
      }

      await storage.createAuditLog({
        leagueId: league.id,
        userId,
        userName: req.user.claims.first_name || "Commissioner",
        action: `${action}_draft_pick_trade`,
        entityType: "trade",
        entityId: trade.id,
        details: { action, reason },
      });

      res.json(updated);
    } catch (error: any) {
      console.error("Resolve trade error:", error);
      res.status(500).json({ message: "Could not resolve trade" });
    }
  });

  // Trade payment endpoint
  app.post("/api/leagues/:id/trades/:tradeId/pay", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const trade = await storage.getDraftPickTrade(req.params.tradeId);
      if (!trade || trade.leagueId !== league.id) {
        return res.status(404).json({ message: "Trade not found" });
      }

      if (trade.status !== "pending_payment") {
        return res.status(400).json({ message: "Trade is not pending payment" });
      }

      const userId = req.user.claims.sub;
      const members = await storage.getMembersByLeague(league.id);
      const member = members.find(m => m.userId === userId);
      
      if (!member || member.id !== trade.paymentMemberId) {
        return res.status(403).json({ message: "You are not the required payer for this trade" });
      }

      const stripe = await getUncachableStripeClient();
      if (!stripe) {
        return res.status(500).json({ message: "Payment service not configured" });
      }

      const amount = trade.paymentAmount || (league.buyIn * 100);
      const pickDetails = trade.pickDetails as { round: number; pick?: number };
      
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `${league.name} - ${trade.seasonYear} Draft Pick Trade Fee`,
                description: `Round ${pickDetails.round} pick - ${trade.seasonYear} season dues`,
              },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${req.headers.origin}/leagues/${league.id}?trade_payment=success`,
        cancel_url: `${req.headers.origin}/leagues/${league.id}?trade_payment=cancelled`,
        metadata: {
          type: "trade_payment",
          tradeId: trade.id,
          leagueId: league.id,
          memberId: member.id,
          seasonYear: trade.seasonYear,
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Trade payment error:", error);
      res.status(500).json({ message: "Could not create payment session" });
    }
  });

  app.get("/api/leagues/:id/sleeper-matchups/:week", isAuthenticated, async (req: any, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const week = parseInt(req.params.week);
      if (isNaN(week) || week < 1 || week > 18) {
        return res.status(400).json({ message: "Invalid week" });
      }

      const [matchups, rosters, sleeperUsers] = await Promise.all([
        fetchSleeperMatchups(league.sleeperId, week),
        fetchSleeperRosters(league.sleeperId),
        fetchSleeperUsers(league.sleeperId),
      ]);

      const userMap = new Map(sleeperUsers.map(u => [u.user_id, u]));
      const rosterOwnerMap = new Map(rosters.map(r => [r.roster_id, r.owner_id]));

      const leagueMembers = await storage.getMembersByLeague(req.params.id);

      const matchupGroups: Record<number, Array<{ rosterId: number; ownerId: string | null; points: number }>> = {};
      for (const m of matchups) {
        if (!m.matchup_id) continue;
        if (!matchupGroups[m.matchup_id]) matchupGroups[m.matchup_id] = [];
        matchupGroups[m.matchup_id].push({
          rosterId: m.roster_id,
          ownerId: rosterOwnerMap.get(m.roster_id) || null,
          points: m.points || 0,
        });
      }

      const result: Array<{
        matchupId: number;
        team1: { memberId: string | null; displayName: string; avatarUrl: string | null; points: number };
        team2: { memberId: string | null; displayName: string; avatarUrl: string | null; points: number };
      }> = [];

      for (const matchupIdStr of Object.keys(matchupGroups)) {
        const matchupId = parseInt(matchupIdStr);
        const teams = matchupGroups[matchupId];
        if (teams.length !== 2) continue;

        const mapTeam = (t: { rosterId: number; ownerId: string | null; points: number }) => {
          const sleeperUser = t.ownerId ? userMap.get(t.ownerId) : null;
          const member = leagueMembers.find((lm: any) => lm.sleeperId === t.ownerId);
          return {
            memberId: member?.id || null,
            displayName: member?.displayName || sleeperUser?.display_name || `Team ${t.rosterId}`,
            avatarUrl: member?.avatarUrl || null,
            points: t.points,
          };
        };

        result.push({
          matchupId,
          team1: mapTeam(teams[0]),
          team2: mapTeam(teams[1]),
        });
      }

      res.json(result);
    } catch (error: any) {
      console.error("Sleeper matchups error:", error);
      res.status(500).json({ message: "Could not fetch matchups" });
    }
  });

  // Weekly Side Bet Challenges
  app.get("/api/leagues/:id/challenges", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const isMember = leagueMembers.some(m => m.userId === userId);

      if (!isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const week = req.query.week ? parseInt(req.query.week) : undefined;
      const seasonYear = req.query.seasonYear || league.season;

      let challenges;
      if (week) {
        challenges = await db.select().from(weeklyChallenges)
          .where(and(
            eq(weeklyChallenges.leagueId, league.id),
            eq(weeklyChallenges.week, week),
            eq(weeklyChallenges.seasonYear, seasonYear)
          ));
      } else {
        challenges = await db.select().from(weeklyChallenges)
          .where(and(
            eq(weeklyChallenges.leagueId, league.id),
            eq(weeklyChallenges.seasonYear, seasonYear)
          ));
      }

      const enrichedChallenges = await Promise.all(challenges.map(async (c) => {
        const challenger = leagueMembers.find(m => m.id === c.challengerId);
        const opponent = leagueMembers.find(m => m.id === c.opponentId);
        const winner = c.winnerId ? leagueMembers.find(m => m.id === c.winnerId) : null;
        const handicapFavor = c.handicapFavorId ? leagueMembers.find(m => m.id === c.handicapFavorId) : null;
        
        return {
          ...c,
          challengerName: challenger?.displayName || "Unknown",
          challengerAvatar: challenger?.avatarUrl,
          opponentName: opponent?.displayName || "Unknown",
          opponentAvatar: opponent?.avatarUrl,
          winnerName: winner?.displayName,
          handicapFavorName: handicapFavor?.displayName,
        };
      }));

      res.json(enrichedChallenges);
    } catch (error: any) {
      console.error("Get challenges error:", error);
      res.status(500).json({ message: "Could not fetch challenges" });
    }
  });

  app.post("/api/leagues/:id/challenges", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const challenger = leagueMembers.find(m => m.userId === userId);

      if (!challenger) {
        return res.status(403).json({ message: "You must be a league member to issue challenges" });
      }

      if (challenger.paymentStatus !== "paid") {
        return res.status(403).json({ message: "Only paid members can issue challenges" });
      }

      const parseResult = createChallengeSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { 
        week, seasonYear, opponentId, amountCents, betType, 
        handicapPoints, handicapFavorId, overUnderLine, overUnderPick, marginRequired, message 
      } = parseResult.data;

      const opponent = leagueMembers.find(m => m.id === opponentId);
      if (!opponent) {
        return res.status(404).json({ message: "Opponent not found in this league" });
      }

      if (opponent.paymentStatus !== "paid") {
        return res.status(400).json({ message: "Cannot challenge unpaid members" });
      }

      if (opponent.id === challenger.id) {
        return res.status(400).json({ message: "Cannot challenge yourself" });
      }

      const existingChallenge = await db.select().from(weeklyChallenges)
        .where(and(
          eq(weeklyChallenges.leagueId, league.id),
          eq(weeklyChallenges.week, week),
          eq(weeklyChallenges.seasonYear, seasonYear),
          eq(weeklyChallenges.challengerId, challenger.id),
          eq(weeklyChallenges.opponentId, opponentId)
        ));

      if (existingChallenge.length > 0 && !["declined", "denied", "expired", "cancelled", "refunded"].includes(existingChallenge[0].status)) {
        return res.status(400).json({ message: "You already have an active challenge with this opponent for this week" });
      }

      const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

      const [challenge] = await db.insert(weeklyChallenges).values({
        leagueId: league.id,
        week,
        seasonYear,
        challengerId: challenger.id,
        opponentId,
        amountCents,
        betType: betType || "straight_up",
        handicapPoints: handicapPoints || 0,
        handicapFavorId: handicapFavorId || null,
        overUnderLine: overUnderLine || null,
        overUnderPick: overUnderPick || null,
        marginRequired: marginRequired || null,
        message: message || null,
        status: "pending",
        expiresAt,
      }).returning();

      if (opponent.userId) {
        await storage.createNotification({
          userId: opponent.userId,
          type: 'challenge_received',
          title: 'New Challenge!',
          message: `${challenger.displayName} challenged you to a $${(amountCents / 100).toFixed(2)} ${betType || 'straight up'} bet for Week ${week}!`,
          leagueId: league.id,
          leagueName: league.name,
          amount: amountCents,
          actionUrl: `/leagues/${league.id}`,
          actionText: 'View Challenge',
          category: 'bets',
        });
      }

      res.status(201).json({
        ...challenge,
        challengerName: challenger.displayName,
        opponentName: opponent.displayName,
      });
    } catch (error: any) {
      console.error("Create challenge error:", error);
      res.status(500).json({ message: "Could not create challenge" });
    }
  });

  app.post("/api/leagues/:id/challenges/:challengeId/respond", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { challengeId } = req.params;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const [challenge] = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.id, challengeId));

      if (!challenge) {
        return res.status(404).json({ message: "Challenge not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const responder = leagueMembers.find(m => m.userId === userId);

      if (!responder || responder.id !== challenge.opponentId) {
        return res.status(403).json({ message: "Only the challenged opponent can respond" });
      }

      if (challenge.status !== "pending" && challenge.status !== "countered") {
        return res.status(400).json({ message: "This challenge has already been responded to" });
      }

      const parseResult = respondChallengeSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { action, responseMessage, counterAmountCents, counterHandicapPoints, counterHandicapFavorId } = parseResult.data;

      let newStatus: string;
      const updateData: any = {
        respondedAt: new Date(),
        responseMessage: responseMessage || null,
      };

      if (action === "accept") {
        newStatus = "accepted";
      } else if (action === "deny") {
        newStatus = "denied";
      } else if (action === "counter") {
        if (!counterAmountCents) {
          return res.status(400).json({ message: "Counter amount is required when countering" });
        }
        newStatus = "countered";
        updateData.counterAmountCents = counterAmountCents;
        updateData.counterHandicapPoints = counterHandicapPoints || 0;
        updateData.counterHandicapFavorId = counterHandicapFavorId || null;
        updateData.counterBetType = parseResult.data.counterBetType || null;
        updateData.counterOverUnderLine = parseResult.data.counterOverUnderLine || null;
        updateData.counterOverUnderPick = parseResult.data.counterOverUnderPick || null;
        updateData.counterMarginRequired = parseResult.data.counterMarginRequired || null;
      } else {
        return res.status(400).json({ message: "Invalid action" });
      }

      updateData.status = newStatus;

      const [updated] = await db.update(weeklyChallenges)
        .set(updateData)
        .where(eq(weeklyChallenges.id, challengeId))
        .returning();

      res.json(updated);
    } catch (error: any) {
      console.error("Respond to challenge error:", error);
      res.status(500).json({ message: "Could not respond to challenge" });
    }
  });

  app.post("/api/leagues/:id/challenges/:challengeId/accept-counter", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { challengeId } = req.params;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const [challenge] = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.id, challengeId));

      if (!challenge) {
        return res.status(404).json({ message: "Challenge not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const challenger = leagueMembers.find(m => m.userId === userId);

      if (!challenger || challenger.id !== challenge.challengerId) {
        return res.status(403).json({ message: "Only the original challenger can accept a counter" });
      }

      if (challenge.status !== "countered") {
        return res.status(400).json({ message: "This challenge is not in countered status" });
      }

      const [updated] = await db.update(weeklyChallenges)
        .set({
          status: "accepted",
          amountCents: challenge.counterAmountCents || challenge.amountCents,
          handicapPoints: challenge.counterHandicapPoints || challenge.handicapPoints,
          handicapFavorId: challenge.counterHandicapFavorId || challenge.handicapFavorId,
        })
        .where(eq(weeklyChallenges.id, challengeId))
        .returning();

      res.json(updated);
    } catch (error: any) {
      console.error("Accept counter error:", error);
      res.status(500).json({ message: "Could not accept counter" });
    }
  });

  app.post("/api/leagues/:id/challenges/:challengeId/select-player", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { challengeId } = req.params;
      const league = await storage.getLeague(req.params.id);

      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const { playerName } = req.body;
      if (!playerName || typeof playerName !== "string" || playerName.trim().length === 0) {
        return res.status(400).json({ message: "Player name is required" });
      }

      const [challenge] = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.id, challengeId));

      if (!challenge) {
        return res.status(404).json({ message: "Challenge not found" });
      }

      if (challenge.betType !== "highest_player") {
        return res.status(400).json({ message: "Player selection is only for Highest Player bets" });
      }

      if (!["accepted", "funded"].includes(challenge.status)) {
        return res.status(400).json({ message: "Challenge must be accepted before selecting players" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const member = leagueMembers.find(m => m.userId === userId);

      if (!member) {
        return res.status(403).json({ message: "You are not a member of this league" });
      }

      const updateData: any = {};

      if (member.id === challenge.challengerId) {
        if (challenge.challengerPlayerName) {
          return res.status(400).json({ message: "You have already selected a player" });
        }
        updateData.challengerPlayerName = playerName.trim();
      } else if (member.id === challenge.opponentId) {
        if (challenge.opponentPlayerName) {
          return res.status(400).json({ message: "You have already selected a player" });
        }
        updateData.opponentPlayerName = playerName.trim();
      } else {
        return res.status(403).json({ message: "You are not part of this challenge" });
      }

      const [updated] = await db.update(weeklyChallenges)
        .set(updateData)
        .where(eq(weeklyChallenges.id, challengeId))
        .returning();

      const isChallenger = member.id === challenge.challengerId;
      const otherMemberId = isChallenger ? challenge.opponentId : challenge.challengerId;
      const otherMember = leagueMembers.find(m => m.id === otherMemberId);
      if (otherMember?.userId) {
        await storage.createNotification({
          userId: otherMember.userId,
          type: "challenge_received",
          title: "Player Selected",
          message: `${member.displayName} has selected their player for your Highest Player bet.`,
          leagueId: league.id,
          leagueName: league.name,
          actionUrl: `/leagues/${league.id}`,
          actionText: "View Challenge",
          category: "bets",
        });
      }

      res.json(updated);
    } catch (error: any) {
      console.error("Select player error:", error);
      res.status(500).json({ message: "Could not select player" });
    }
  });

  app.post("/api/leagues/:id/challenges/:challengeId/settle", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { challengeId } = req.params;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const isCommissioner = league.commissionerId === userId || 
        (Array.isArray(league.coCommissionerIds) && league.coCommissionerIds.includes(userId));

      if (!isCommissioner) {
        return res.status(403).json({ message: "Only commissioners can settle challenges" });
      }

      const [challenge] = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.id, challengeId));

      if (!challenge) {
        return res.status(404).json({ message: "Challenge not found" });
      }

      if (challenge.status !== "accepted") {
        return res.status(400).json({ message: "Can only settle accepted challenges" });
      }

      const leagueMembers = await db.select().from(members)
        .where(eq(members.leagueId, req.params.id));

      const parseResult = settleChallengeSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          message: "Invalid request data",
          errors: parseResult.error.issues 
        });
      }

      const { winnerId, challengerScore, opponentScore } = parseResult.data;

      if (winnerId !== challenge.challengerId && winnerId !== challenge.opponentId) {
        return res.status(400).json({ message: "Winner must be either the challenger or opponent" });
      }

      const betAmount = challenge.counterAmountCents || challenge.amountCents;
      const betType = challenge.counterBetType || challenge.betType || "straight_up";
      
      let adjustedChallengerScore = challengerScore;
      let adjustedOpponentScore = opponentScore;
      let calculatedWinnerId = winnerId;
      
      if (betType === "point_spread") {
        const handicapPoints = challenge.counterHandicapPoints || challenge.handicapPoints || 0;
        const handicapFavorId = challenge.counterHandicapFavorId || challenge.handicapFavorId;
        
        if (handicapFavorId === challenge.challengerId) {
          adjustedOpponentScore = opponentScore - handicapPoints;
        } else if (handicapFavorId === challenge.opponentId) {
          adjustedChallengerScore = challengerScore - handicapPoints;
        }
        
        if (adjustedChallengerScore > adjustedOpponentScore) {
          calculatedWinnerId = challenge.challengerId;
        } else if (adjustedOpponentScore > adjustedChallengerScore) {
          calculatedWinnerId = challenge.opponentId;
        }
      } else if (betType === "over_under") {
        const line = (challenge.counterOverUnderLine || challenge.overUnderLine || 2800) / 10;
        const pick = challenge.counterOverUnderPick || challenge.overUnderPick || "over";
        const combinedScore = challengerScore + opponentScore;
        
        const isOver = combinedScore > line;
        if ((pick === "over" && isOver) || (pick === "under" && !isOver)) {
          calculatedWinnerId = challenge.challengerId;
        } else {
          calculatedWinnerId = challenge.opponentId;
        }
      } else if (betType === "margin") {
        const marginRequired = (challenge.counterMarginRequired || challenge.marginRequired || 100) / 10;
        const margin = challengerScore - opponentScore;
        
        if (margin >= marginRequired) {
          calculatedWinnerId = challenge.challengerId;
        } else {
          calculatedWinnerId = challenge.opponentId;
        }
      }

      const winnerMember = leagueMembers.find(m => m.id === calculatedWinnerId);
      let winnerTier = "bronze" as const;
      if (winnerMember) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const volumeRecords = await db.select().from(userBettingVolume)
          .where(and(
            eq(userBettingVolume.userId, winnerMember.userId),
            sql`${userBettingVolume.date} >= ${thirtyDaysAgo}`
          ));
        const rolling30DayVolume = volumeRecords.reduce((sum, r) => sum + r.volumeWageredCents, 0);
        winnerTier = getTierFromVolume(rolling30DayVolume);
      }
      
      const feeRate = getFeeRateFromTier(winnerTier);
      const totalPot = betAmount * 2;
      const feeAmount = Math.round(betAmount * feeRate);
      const payoutAmount = totalPot - feeAmount;

      const [updated] = await db.update(weeklyChallenges)
        .set({
          status: "settled",
          winnerId: calculatedWinnerId,
          challengerScore,
          opponentScore,
          adjustedChallengerScore,
          adjustedOpponentScore,
          payoutAmountCents: payoutAmount,
          feeAmountCents: feeAmount,
          feeRate: Math.round(feeRate * 10000),
          settledAt: new Date(),
        })
        .where(eq(weeklyChallenges.id, challengeId))
        .returning();

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      for (const memberId of [challenge.challengerId, challenge.opponentId]) {
        const member = leagueMembers.find(m => m.id === memberId);
        if (member) {
          const [existing] = await db.select().from(userBettingVolume)
            .where(and(
              eq(userBettingVolume.userId, member.userId),
              eq(userBettingVolume.date, today)
            ));
          
          if (existing) {
            await db.update(userBettingVolume)
              .set({ volumeWageredCents: existing.volumeWageredCents + betAmount })
              .where(eq(userBettingVolume.id, existing.id));
          } else {
            await db.insert(userBettingVolume).values({
              userId: member.userId,
              date: today,
              volumeWageredCents: betAmount,
            });
          }
        }
      }

      res.json({
        ...updated,
        winnerTier,
        feeRate: feeRate * 100,
        payoutAmount,
      });
    } catch (error: any) {
      console.error("Settle challenge error:", error);
      res.status(500).json({ message: "Could not settle challenge" });
    }
  });

  // User Betting Tier & Preferences
  app.get("/api/users/me/betting-tier", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      
      const volumeRecords = await db.select().from(userBettingVolume)
        .where(and(
          eq(userBettingVolume.userId, userId),
          sql`${userBettingVolume.date} >= ${thirtyDaysAgo}`
        ));
      
      const rolling30DayVolumeCents = volumeRecords.reduce((sum, r) => sum + r.volumeWageredCents, 0);
      const currentTier = getTierFromVolume(rolling30DayVolumeCents);
      const feeRate = getFeeRateFromTier(currentTier);
      
      const tiers = ["bronze", "silver", "gold", "platinum", "diamond"] as const;
      const currentTierIndex = tiers.indexOf(currentTier);
      const nextTier = currentTierIndex < tiers.length - 1 ? tiers[currentTierIndex + 1] : null;
      const volumeToNextTier = nextTier ? BETTING_TIER_THRESHOLDS[nextTier] - rolling30DayVolumeCents : null;
      
      res.json({
        currentTier,
        feeRate,
        rolling30DayVolumeCents,
        nextTier,
        volumeToNextTier,
      });
    } catch (error: any) {
      console.error("Get betting tier error:", error);
      res.status(500).json({ message: "Could not get betting tier" });
    }
  });

  app.get("/api/users/me/betting-preferences", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const [prefs] = await db.select().from(userBettingPreferences)
        .where(eq(userBettingPreferences.userId, userId));
      
      if (!prefs) {
        return res.json({
          enabled: true,
          matchupOnly: true,
          autoDeclineOverCents: null,
          pushNotifications: true,
          emailNotifications: true,
          weeklyRecap: true,
        });
      }
      
      res.json(prefs);
    } catch (error: any) {
      console.error("Get betting preferences error:", error);
      res.status(500).json({ message: "Could not get betting preferences" });
    }
  });

  app.put("/api/users/me/betting-preferences", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const schema = z.object({
        enabled: z.boolean().optional(),
        matchupOnly: z.boolean().optional(),
        autoDeclineOverCents: z.number().nullable().optional(),
        pushNotifications: z.boolean().optional(),
        emailNotifications: z.boolean().optional(),
        weeklyRecap: z.boolean().optional(),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ message: "Invalid request data", errors: parseResult.error.issues });
      }
      
      const [existing] = await db.select().from(userBettingPreferences)
        .where(eq(userBettingPreferences.userId, userId));
      
      if (existing) {
        const [updated] = await db.update(userBettingPreferences)
          .set({ ...parseResult.data, updatedAt: new Date() })
          .where(eq(userBettingPreferences.userId, userId))
          .returning();
        return res.json(updated);
      }
      
      const [created] = await db.insert(userBettingPreferences).values({
        userId,
        ...parseResult.data,
      }).returning();
      
      res.json(created);
    } catch (error: any) {
      console.error("Update betting preferences error:", error);
      res.status(500).json({ message: "Could not update betting preferences" });
    }
  });

  // Side bet leaderboard
  app.get("/api/leagues/:id/sidebets/leaderboard", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const isMember = leagueMembers.some(m => m.userId === userId);

      if (!isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const seasonYear = req.query.seasonYear || league.season;
      
      const challenges = await db.select().from(weeklyChallenges)
        .where(and(
          eq(weeklyChallenges.leagueId, league.id),
          eq(weeklyChallenges.seasonYear, seasonYear),
          eq(weeklyChallenges.status, "settled")
        ));
      
      const stats: Record<string, { wins: number; losses: number; profitCents: number; wageredCents: number }> = {};
      
      for (const c of challenges) {
        if (!stats[c.challengerId]) {
          stats[c.challengerId] = { wins: 0, losses: 0, profitCents: 0, wageredCents: 0 };
        }
        if (!stats[c.opponentId]) {
          stats[c.opponentId] = { wins: 0, losses: 0, profitCents: 0, wageredCents: 0 };
        }
        
        const finalAmount = c.counterAmountCents || c.amountCents;
        stats[c.challengerId].wageredCents += finalAmount;
        stats[c.opponentId].wageredCents += finalAmount;
        
        if (c.winnerId === c.challengerId) {
          stats[c.challengerId].wins += 1;
          stats[c.challengerId].profitCents += finalAmount * 0.95;
          stats[c.opponentId].losses += 1;
          stats[c.opponentId].profitCents -= finalAmount;
        } else if (c.winnerId === c.opponentId) {
          stats[c.opponentId].wins += 1;
          stats[c.opponentId].profitCents += finalAmount * 0.95;
          stats[c.challengerId].losses += 1;
          stats[c.challengerId].profitCents -= finalAmount;
        }
      }
      
      const rankings = Object.entries(stats)
        .map(([memberId, s]) => {
          const member = leagueMembers.find(m => m.id === memberId);
          return {
            memberId,
            displayName: member?.displayName || "Unknown",
            avatarUrl: member?.avatarUrl || null,
            record: `${s.wins}-${s.losses}`,
            wins: s.wins,
            losses: s.losses,
            winRate: s.wins + s.losses > 0 ? Math.round((s.wins / (s.wins + s.losses)) * 100) : 0,
            profitCents: Math.round(s.profitCents),
            totalWageredCents: s.wageredCents,
          };
        })
        .sort((a, b) => b.profitCents - a.profitCents);
      
      const totalVolume = Object.values(stats).reduce((sum, s) => sum + s.wageredCents, 0) / 2;
      const totalFees = Math.round(totalVolume * 0.05);
      
      res.json({
        rankings,
        leagueTotals: {
          totalPotCents: totalVolume,
          feesCollectedCents: totalFees,
          totalBets: challenges.length,
        },
        seasonYear,
      });
    } catch (error: any) {
      console.error("Get leaderboard error:", error);
      res.status(500).json({ message: "Could not get leaderboard" });
    }
  });

  // My bets dashboard
  app.get("/api/leagues/:id/sidebets/my-bets", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const currentMember = leagueMembers.find(m => m.userId === userId);

      if (!currentMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const seasonYear = league.season;
      
      const allChallenges = await db.select().from(weeklyChallenges)
        .where(and(
          eq(weeklyChallenges.leagueId, league.id),
          eq(weeklyChallenges.seasonYear, seasonYear),
          or(
            eq(weeklyChallenges.challengerId, currentMember.id),
            eq(weeklyChallenges.opponentId, currentMember.id)
          )
        ))
        .orderBy(desc(weeklyChallenges.createdAt));
      
      const activeBets = allChallenges.filter(c => c.status === "accepted");
      const pendingChallenges = allChallenges.filter(c => c.status === "pending");
      const settledBets = allChallenges.filter(c => c.status === "settled");
      
      let wins = 0;
      let losses = 0;
      let totalWagered = 0;
      let profit = 0;
      
      for (const c of settledBets) {
        const amount = c.counterAmountCents || c.amountCents;
        totalWagered += amount;
        
        if (c.winnerId === currentMember.id) {
          wins++;
          profit += (c.payoutAmountCents || amount * 2) - amount;
        } else if (c.winnerId) {
          losses++;
          profit -= amount;
        }
      }
      
      const enrichChallenges = (challenges: typeof allChallenges) => 
        challenges.map(c => {
          const challenger = leagueMembers.find(m => m.id === c.challengerId);
          const opponent = leagueMembers.find(m => m.id === c.opponentId);
          return {
            ...c,
            challengerName: challenger?.displayName || "Unknown",
            challengerAvatarUrl: challenger?.avatarUrl || null,
            opponentName: opponent?.displayName || "Unknown",
            opponentAvatarUrl: opponent?.avatarUrl || null,
          };
        });
      
      res.json({
        activeBets: enrichChallenges(activeBets),
        pendingChallenges: enrichChallenges(pendingChallenges),
        seasonStats: {
          wins,
          losses,
          totalWagered,
          profit,
        },
      });
    } catch (error: any) {
      console.error("Get my bets error:", error);
      res.status(500).json({ message: "Could not get my bets" });
    }
  });

  // Side bet summary for commissioners (view-only)
  app.get("/api/leagues/:id/sidebets/summary", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const isMember = leagueMembers.some(m => m.userId === userId);

      if (!isMember) {
        return res.status(403).json({ message: "Access denied" });
      }

      const seasonYear = req.query.seasonYear || league.season;
      const week = req.query.week ? parseInt(req.query.week) : undefined;
      
      let thisWeekChallenges: any[] = [];
      if (week) {
        thisWeekChallenges = await db.select().from(weeklyChallenges)
          .where(and(
            eq(weeklyChallenges.leagueId, league.id),
            eq(weeklyChallenges.seasonYear, seasonYear),
            eq(weeklyChallenges.week, week)
          ));
      }
      
      const seasonChallenges = await db.select().from(weeklyChallenges)
        .where(and(
          eq(weeklyChallenges.leagueId, league.id),
          eq(weeklyChallenges.seasonYear, seasonYear)
        ));
      
      const activeBets = thisWeekChallenges.filter(c => 
        ["pending", "accepted", "funded", "locked"].includes(c.status)
      );
      const thisWeekWagered = activeBets.reduce((sum, c) => sum + (c.counterAmountCents || c.amountCents), 0);
      
      const settledBets = seasonChallenges.filter(c => c.status === "settled");
      const seasonVolume = settledBets.reduce((sum, c) => sum + (c.counterAmountCents || c.amountCents), 0);
      
      res.json({
        thisWeek: {
          activeBets: activeBets.length,
          totalWageredCents: thisWeekWagered,
        },
        season: {
          totalBets: settledBets.length,
          totalVolumeCents: seasonVolume,
          feesGeneratedCents: Math.round(seasonVolume * 0.05),
        },
        seasonYear,
        week,
      });
    } catch (error: any) {
      console.error("Get summary error:", error);
      res.status(500).json({ message: "Could not get summary" });
    }
  });

  app.get("/api/leagues/:id/public", async (req, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const members = await storage.getMembersByLeague(league.id);
      const paidCount = members.filter(m => m.paymentStatus === "paid").length;

      let seasons: any[] = [];
      if (league.leagueType === "dynasty") {
        seasons = await storage.getLeagueSeasonsByLeague(league.id);
      }

      const [commissioner] = await db.select().from(users).where(eq(users.id, league.commissionerId));

      res.json({
        id: league.id,
        name: league.name,
        sport: league.sport,
        season: league.season,
        buyIn: league.buyIn,
        status: league.status,
        draftDate: league.draftDate,
        avatarUrl: league.avatarUrl,
        leagueType: league.leagueType,
        foundedYear: league.foundedYear,
        currency: league.currency,
        requiredYearsUpfront: league.requiredYearsUpfront,
        sleeperId: league.sleeperId,
        payoutStructure: league.payoutStructure || [],
        payoutMode: league.payoutMode || "percentage",
        rules: league.rules || null,
        commissionerName: commissioner?.firstName 
          ? `${commissioner.firstName}${commissioner.lastName ? ` ${commissioner.lastName}` : ''}`
          : commissioner?.email?.split('@')[0] || "Commissioner",
        commissionerLeaguesManaged: null,
        members: members.map(m => ({
          id: m.id,
          displayName: m.displayName,
          avatarUrl: m.avatarUrl,
          paymentStatus: m.paymentStatus,
        })),
        paidCount,
        totalMembers: members.length,
        seasons: seasons.map(s => ({
          id: s.id,
          year: s.year,
          status: s.status,
          championName: s.championName,
        })),
      });
    } catch (error: any) {
      console.error("Get public league error:", error);
      res.status(500).json({ message: "Could not fetch league" });
    }
  });

  app.get("/api/leagues/:id/payment-status", async (req, res) => {
    try {
      const email = req.query.email as string;
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const leagueMembers = await storage.getMembersByLeague(league.id);
      const member = leagueMembers.find(
        (m) => m.email?.toLowerCase() === email.toLowerCase()
      );

      if (!member) {
        return res.json({
          found: false,
          status: "not_found",
        });
      }

      if (member.paymentStatus === "paid") {
        return res.json({
          found: true,
          status: "paid",
          memberName: member.displayName,
          paidAt: member.paidAt ? new Date(member.paidAt).toISOString() : undefined,
        });
      }

      return res.json({
        found: true,
        status: "pending",
        memberName: member.displayName,
      });
    } catch (error: any) {
      console.error("Payment status lookup error:", error);
      res.status(500).json({ message: "Could not check payment status" });
    }
  });

  // ======== Public Trade Payment Info ========
  app.get("/api/leagues/:id/pending-trades", async (req, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }

      const trades = await storage.getDraftPickTradesByLeague(league.id);
      const pendingTrades = trades
        .filter(t => t.status === "pending_payment")
        .map(t => ({
          id: t.id,
          seasonYear: t.seasonYear,
          pickDetails: t.pickDetails,
          paymentAmount: t.paymentAmount,
          paymentDeadline: t.paymentDeadline,
          paymentMemberId: t.paymentMemberId,
          fromMemberName: t.fromMemberName,
          toMemberName: t.toMemberName,
          status: t.status,
        }));

      res.json(pendingTrades);
    } catch (error: any) {
      console.error("Get pending trades error:", error);
      res.status(500).json({ message: "Could not fetch trades" });
    }
  });

  // ======== User Dues Endpoint ========
  
  app.get("/api/my-dues", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const commissionerLeagues = await storage.getLeaguesByCommissioner(userId);
      const userMembers = await db.select().from(members).where(eq(members.userId, userId));
      const memberLeagueIds = userMembers.map(m => m.leagueId);
      const memberLeagues = memberLeagueIds.length > 0
        ? await db.select().from(leagues).where(inArray(leagues.id, memberLeagueIds))
        : [];
      const allLeagueMap = new Map<string, any>();
      for (const l of commissionerLeagues) allLeagueMap.set(l.id, l);
      for (const l of memberLeagues) allLeagueMap.set(l.id, l);
      const userLeagues = Array.from(allLeagueMap.values());
      
      const unpaidLeagues = [];
      let totalDue = 0;
      
      for (const league of userLeagues) {
        const leagueMembers = await storage.getMembersByLeague(league.id);
        const currentMember = leagueMembers.find(m => m.userId === userId);
        
        if (currentMember && currentMember.paymentStatus !== "paid") {
          const yearsUpfront = league.requiredYearsUpfront || 1;
          const amountDue = league.buyIn * yearsUpfront;
          totalDue += amountDue;
          
          unpaidLeagues.push({
            id: league.id,
            name: league.name,
            avatarUrl: league.avatarUrl,
            season: league.season,
            sport: league.sport,
            currency: league.currency,
            buyIn: league.buyIn,
            requiredYearsUpfront: league.requiredYearsUpfront,
            draftDate: league.draftDate,
            currentMember,
            amountDue,
          });
        }
      }
      
      res.json({ unpaidLeagues, totalDue });
    } catch (error: any) {
      console.error("Get my dues error:", error);
      res.status(500).json({ message: "Could not fetch dues" });
    }
  });

  // ======== Wallet Endpoints ========
  
  app.get("/api/wallet", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const balance = await storage.getWalletBalance(userId);
      res.json({ balance });
    } catch (error: any) {
      console.error("Get wallet balance error:", error);
      res.status(500).json({ message: "Could not fetch wallet balance" });
    }
  });

  app.get("/api/wallet/transactions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const transactions = await storage.getWalletTransactions(userId);
      res.json(transactions);
    } catch (error: any) {
      console.error("Get wallet transactions error:", error);
      res.status(500).json({ message: "Could not fetch transactions" });
    }
  });

  app.get("/api/wallet/year-summary", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const year = req.query.year ? String(req.query.year) : String(new Date().getFullYear());
      const transactions = await storage.getWalletTransactions(userId);

      const yearStart = new Date(`${year}-01-01T00:00:00`);
      const yearEnd = new Date(`${Number(year) + 1}-01-01T00:00:00`);

      const yearTx = transactions.filter((tx: any) => {
        const d = new Date(tx.createdAt);
        return d >= yearStart && d < yearEnd;
      });

      let totalWinnings = 0;
      let totalBuyIns = 0;
      let totalWithdrawals = 0;
      let totalRefunds = 0;
      let totalDeposits = 0;
      let leaguesWon = 0;

      for (const tx of yearTx) {
        switch (tx.type) {
          case "winnings":
            totalWinnings += Math.abs(tx.amount);
            leaguesWon++;
            break;
          case "league_payment":
            totalBuyIns += Math.abs(tx.amount);
            break;
          case "withdrawal":
            totalWithdrawals += Math.abs(tx.amount);
            break;
          case "refund":
            totalRefunds += Math.abs(tx.amount);
            break;
          case "deposit":
            totalDeposits += Math.abs(tx.amount);
            break;
        }
      }

      const netPnL = totalWinnings + totalRefunds - totalBuyIns;

      res.json({
        year,
        totalWinnings,
        totalBuyIns,
        totalWithdrawals,
        totalRefunds,
        totalDeposits,
        netPnL,
        leaguesWon,
        transactionCount: yearTx.length,
      });
    } catch (error: any) {
      console.error("Get wallet year summary error:", error);
      res.status(500).json({ message: "Could not fetch year summary" });
    }
  });

  app.get("/api/wallet/withdrawals", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const withdrawals = await storage.getWithdrawalsByUser(userId);
      
      const totals = withdrawals.reduce((acc, w) => {
        if (w.status === "completed") {
          acc.totalPaidOut += w.netAmount;
          acc.totalFees += w.totalFee;
          if (w.payoutType === "instant") acc.instantCount++;
          else acc.standardCount++;
        }
        return acc;
      }, { totalPaidOut: 0, totalFees: 0, instantCount: 0, standardCount: 0 });
      
      res.json({ withdrawals, totals });
    } catch (error: any) {
      console.error("Get withdrawals error:", error);
      res.status(500).json({ message: "Could not fetch withdrawals" });
    }
  });

  // Check instant payout eligibility
  app.get("/api/wallet/payout-eligibility", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      // For now, simulate eligibility based on user having a Stripe account
      // In production, would check Stripe external accounts for debit cards
      const instantEligible = !!user?.stripeConnectAccountId;
      const reason = instantEligible 
        ? undefined 
        : "Add a debit card to enable instant payouts";
      
      // No mock payment methods — return empty unless real Stripe data is available
      const linkedCards: Array<{ last4: string; brand: string; instantEligible: boolean }> = [];
      const linkedBanks: Array<{ last4: string; bankName: string }> = [];
      
      res.json({
        instantEligible,
        reason,
        linkedCards,
        linkedBanks,
      });
    } catch (error: any) {
      console.error("Check payout eligibility error:", error);
      res.status(500).json({ message: "Could not check eligibility" });
    }
  });

  // Enhanced withdrawal endpoint with instant payout support
  app.post("/api/wallet/withdraw", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const schema = z.object({
        amount: z.number().positive(),
        payoutType: z.enum(["standard", "instant"]).default("standard"),
        payoutReason: z.enum(["season_winner", "weekly_prize", "side_bet", "refund", "other", "wallet_withdrawal"]).default("wallet_withdrawal"),
        leagueId: z.string().optional(),
      });
      
      const { amount, payoutType, payoutReason, leagueId } = schema.parse(req.body);

      const amountCents = Math.round(amount * 100);
      const balance = await storage.getWalletBalance(userId);

      if (amountCents > balance) {
        return res.status(400).json({ message: "Insufficient wallet balance" });
      }

      // Calculate fees based on payout type
      const withdrawalFee = Math.round(amountCents * 0.01); // 1% standard fee
      const instantFee = payoutType === "instant" ? Math.round(amountCents * 0.015) : 0; // 1.5% instant fee
      const totalFee = withdrawalFee + instantFee;
      const netAmount = amountCents - totalFee;

      // Check instant eligibility if requested
      if (payoutType === "instant") {
        const user = await storage.getUser(userId);
        if (!user?.stripeConnectAccountId) {
          return res.status(400).json({ 
            message: "Instant payouts require a linked debit card. Please add one to enable this feature." 
          });
        }
      }

      const newBalance = balance - amountCents;
      await storage.updateWalletBalance(userId, newBalance);

      // Calculate estimated arrival
      const estimatedArrival = new Date();
      if (payoutType === "instant") {
        estimatedArrival.setMinutes(estimatedArrival.getMinutes() + 30);
      } else {
        estimatedArrival.setDate(estimatedArrival.getDate() + 3); // 2-3 business days
      }

      const withdrawal = await storage.createWithdrawal({
        userId,
        amount: amountCents,
        withdrawalFee,
        instantFee,
        totalFee,
        netAmount,
        payoutType,
        payoutReason,
        leagueId: leagueId || null,
        status: "pending",
        estimatedArrival,
        destinationType: payoutType === "instant" ? "card" : "bank",
        destinationLast4: null,
        destinationBrand: payoutType === "instant" ? "card" : undefined,
        destinationBankName: payoutType === "standard" ? "Bank Account" : undefined,
      });

      await storage.createWalletTransaction({
        userId,
        type: "withdrawal",
        amount: -amountCents,
        balanceAfter: newBalance,
        description: payoutType === "instant"
          ? `Instant withdrawal of ${formatCurrency(amountCents, "USD")} (fee: ${formatCurrency(totalFee, "USD")}, net: ${formatCurrency(netAmount, "USD")})`
          : `Withdrawal of ${formatCurrency(amountCents, "USD")} (fee: ${formatCurrency(totalFee, "USD")}, net: ${formatCurrency(netAmount, "USD")})`,
        relatedWithdrawalId: withdrawal.id,
        leagueId: leagueId || undefined,
      });

      // Simulate processing (in production, would call Stripe)
      await storage.updateWithdrawal(withdrawal.id, { 
        status: "processing",
        processedAt: new Date(),
      });

      const feePercent = payoutType === "instant" ? "2.5%" : "1%";
      const arrivalTime = payoutType === "instant" ? "~30 minutes" : "2-3 business days";

      res.json({ 
        success: true, 
        payout: {
          id: withdrawal.id,
          grossAmount: amountCents,
          totalFee,
          netAmount,
          payoutType,
          status: "processing",
          estimatedArrival: estimatedArrival.toISOString(),
          destination: {
            type: payoutType === "instant" ? "card" : "bank",
            last4: null,
            brand: payoutType === "instant" ? "card" : undefined,
            bankName: payoutType === "standard" ? "Bank Account" : undefined,
          }
        },
        newBalance,
        message: `${payoutType === "instant" ? "Instant payout" : "Withdrawal"} initiated. You will receive ${formatCurrency(netAmount, "USD")} after the ${feePercent} fee. Estimated arrival: ${arrivalTime}.`
      });
    } catch (error: any) {
      console.error("Withdrawal error:", error);
      res.status(500).json({ message: "Could not process withdrawal" });
    }
  });

  app.post("/api/wallet/deposit", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const schema = z.object({
        amount: z.number().positive().min(5).max(10000),
      });

      const { amount } = schema.parse(req.body);
      const amountCents = Math.round(amount * 100);

      const stripe = await getUncachableStripeClient();
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers.host;
      const baseUrl = `${protocol}://${host}`;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Wallet Deposit',
              description: `Add $${amount.toFixed(2)} to your LeaguePay wallet`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        }],
        mode: 'payment',
        success_url: `${baseUrl}/wallet?deposit=success&amount=${amountCents}`,
        cancel_url: `${baseUrl}/wallet`,
        metadata: {
          type: 'wallet_deposit',
          userId,
          amountCents: String(amountCents),
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Wallet deposit error:", error);
      res.status(500).json({ message: "Could not create deposit session" });
    }
  });

  // Get withdrawal/payout status
  app.get("/api/wallet/withdrawals/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { id } = req.params;
      
      const withdrawal = await storage.getWithdrawal(id);
      if (!withdrawal) {
        return res.status(404).json({ message: "Withdrawal not found" });
      }
      
      if (withdrawal.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      res.json({
        id: withdrawal.id,
        status: withdrawal.status,
        grossAmount: withdrawal.amount,
        totalFee: withdrawal.totalFee,
        netAmount: withdrawal.netAmount,
        payoutType: withdrawal.payoutType,
        requestedAt: withdrawal.createdAt,
        processedAt: withdrawal.processedAt,
        completedAt: withdrawal.completedAt,
        estimatedArrival: withdrawal.estimatedArrival,
        destination: {
          type: withdrawal.destinationType,
          last4: withdrawal.destinationLast4,
          brand: withdrawal.destinationBrand,
          bankName: withdrawal.destinationBankName,
        },
        failureReason: withdrawal.failureReason,
      });
    } catch (error: any) {
      console.error("Get withdrawal error:", error);
      res.status(500).json({ message: "Could not fetch withdrawal" });
    }
  });

  app.get("/api/stripe-connect/status", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const connectId = await storage.getUserStripeConnectId(userId);
      if (!connectId) {
        return res.json({ status: "not_started", connectId: null });
      }
      const stripe = await getUncachableStripeClient();
      const account = await stripe.accounts.retrieve(connectId);
      const chargesEnabled = account.charges_enabled;
      const payoutsEnabled = account.payouts_enabled;
      const detailsSubmitted = account.details_submitted;
      const requiresInfo = (account.requirements?.currently_due?.length ?? 0) > 0 ||
        (account.requirements?.errors?.length ?? 0) > 0;
      const pastDue = (account.requirements?.past_due?.length ?? 0) > 0;

      let status: string;
      if (chargesEnabled && payoutsEnabled) {
        status = "ready";
      } else if (pastDue || (requiresInfo && detailsSubmitted)) {
        status = "needs_info";
      } else if (detailsSubmitted) {
        status = "verifying";
      } else {
        status = "started";
      }

      res.json({
        status,
        connectId,
        chargesEnabled,
        payoutsEnabled,
        detailsSubmitted,
        requiresInfo,
        pastDue,
      });
    } catch (error: any) {
      console.error("Stripe Connect status error:", error);
      res.status(500).json({ message: "Could not fetch Stripe Connect status" });
    }
  });

  app.post("/api/stripe-connect/onboarding-url", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      let connectId = await storage.getUserStripeConnectId(userId);
      const stripe = await getUncachableStripeClient();

      if (!connectId) {
        const account = await stripe.accounts.create({ type: "express" });
        connectId = account.id;
        await storage.updateUserStripeConnectId(userId, connectId);
      }

      const baseUrl = `${req.protocol}://${req.get("host")}`;
      const accountLink = await stripe.accountLinks.create({
        account: connectId,
        refresh_url: `${baseUrl}/wallet?connect=refresh`,
        return_url: `${baseUrl}/wallet?connect=complete`,
        type: "account_onboarding",
      });

      res.json({ url: accountLink.url });
    } catch (error: any) {
      console.error("Stripe Connect onboarding error:", error);
      res.status(500).json({ message: "Could not create onboarding link" });
    }
  });

  // ======== Notification Preferences Endpoints ========

  app.get("/api/notification-preferences", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      const defaults = { payments: true, bets: true, league: true, marketplace: true };
      res.json(user.notificationPreferences ?? defaults);
    } catch (error: any) {
      console.error("Get notification preferences error:", error);
      res.status(500).json({ message: "Could not fetch preferences" });
    }
  });

  app.patch("/api/notification-preferences", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const schema = z.object({
        payments: z.boolean().optional(),
        bets: z.boolean().optional(),
        league: z.boolean().optional(),
        marketplace: z.boolean().optional(),
      });
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ message: "Invalid preferences", errors: parseResult.error.issues });
      }
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      const current = (user.notificationPreferences as any) ?? { payments: true, bets: true, league: true, marketplace: true };
      const merged = { ...current, ...parseResult.data };
      await storage.updateUser(userId, { notificationPreferences: merged } as any);
      res.json(merged);
    } catch (error: any) {
      console.error("Update notification preferences error:", error);
      res.status(500).json({ message: "Could not update preferences" });
    }
  });

  // ======== Notifications Endpoints ========
  
  app.get("/api/notifications", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const notifications = await storage.getNotificationsByUser(userId);
      res.json(notifications);
    } catch (error: any) {
      console.error("Get notifications error:", error);
      res.status(500).json({ message: "Could not fetch notifications" });
    }
  });

  app.post("/api/notifications/:id/read", isAuthenticated, async (req: any, res) => {
    try {
      await storage.markNotificationRead(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Mark notification read error:", error);
      res.status(500).json({ message: "Could not mark notification as read" });
    }
  });

  app.post("/api/notifications/:id/unread", isAuthenticated, async (req: any, res) => {
    try {
      await db.update(notifications).set({ isRead: false }).where(eq(notifications.id, req.params.id));
      res.json({ success: true });
    } catch (error: any) {
      console.error("Mark notification unread error:", error);
      res.status(500).json({ message: "Could not mark notification as unread" });
    }
  });

  app.post("/api/notifications/read-all", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await storage.markAllNotificationsRead(userId);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Mark all notifications read error:", error);
      res.status(500).json({ message: "Could not mark notifications as read" });
    }
  });

  app.delete("/api/notifications/read", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const deletedCount = await storage.deleteReadNotifications(userId);
      res.json({ success: true, deletedCount });
    } catch (error: any) {
      console.error("Delete read notifications error:", error);
      res.status(500).json({ message: "Could not delete read notifications" });
    }
  });

  // Platform analytics - float potential tracking (admin only)
  app.get("/api/platform/stats", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const stats = await storage.getPlatformStats();
      const floatDollars = stats.totalWalletBalance / 100;
      const estimatedAnnualInterest = floatDollars * 0.05;
      const totalFundsInSystem = floatDollars + stats.totalPot;
      const totalEstimatedInterest = totalFundsInSystem * 0.05;
      
      res.json({
        ...stats,
        totalWalletBalanceDollars: floatDollars,
        totalPotDollars: stats.totalPot,
        totalFundsInSystem,
        estimatedAnnualInterest,
        totalEstimatedInterest,
        interestRateUsed: 0.05
      });
    } catch (error: any) {
      console.error("Platform stats error:", error);
      res.status(500).json({ message: "Could not fetch platform stats" });
    }
  });

  // Admin: Revenue analytics
  app.get("/api/admin/revenue", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const [paymentRevenue] = await db.select({
        totalPlatformFees: sql<number>`COALESCE(SUM(${payments.platformFee}), 0)`,
        totalPayments: sql<number>`COUNT(*)`,
        totalVolume: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
      }).from(payments).where(eq(payments.status, "completed"));

      const [withdrawalRevenue] = await db.select({
        totalWithdrawalFees: sql<number>`COALESCE(SUM(total_fee), 0)`,
        totalWithdrawals: sql<number>`COUNT(*)`,
      }).from(sql`withdrawals`).where(sql`status = 'completed'`);

      const monthlyRevenue = await db.execute(sql`
        SELECT 
          TO_CHAR(created_at, 'YYYY-MM') as month,
          COALESCE(SUM(platform_fee), 0) as fees,
          COUNT(*) as count
        FROM payments 
        WHERE status = 'completed' AND created_at >= NOW() - INTERVAL '12 months'
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
        ORDER BY month ASC
      `);

      res.json({
        totalPlatformFees: Number(paymentRevenue?.totalPlatformFees || 0) / 100,
        totalPaymentVolume: Number(paymentRevenue?.totalVolume || 0) / 100,
        totalPaymentCount: Number(paymentRevenue?.totalPayments || 0),
        totalWithdrawalFees: Number(withdrawalRevenue?.totalWithdrawalFees || 0) / 100,
        totalWithdrawals: Number(withdrawalRevenue?.totalWithdrawals || 0),
        monthlyRevenue: (monthlyRevenue.rows || []).map((r: any) => ({
          month: r.month,
          fees: Number(r.fees) / 100,
          count: Number(r.count),
        })),
      });
    } catch (error: any) {
      console.error("Admin revenue error:", error);
      res.status(500).json({ message: "Could not fetch revenue data" });
    }
  });

  // Admin: User growth analytics
  app.get("/api/admin/user-growth", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const growth = await db.execute(sql`
        SELECT 
          TO_CHAR(created_at, 'YYYY-MM') as month,
          COUNT(*) as new_users
        FROM users
        WHERE created_at >= NOW() - INTERVAL '12 months'
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
        ORDER BY month ASC
      `);

      const [totals] = await db.select({
        total: sql<number>`COUNT(*)`,
        activeLastMonth: sql<number>`COUNT(CASE WHEN updated_at >= NOW() - INTERVAL '30 days' THEN 1 END)`,
        commissioners: sql<number>`COUNT(CASE WHEN commissioner_since IS NOT NULL THEN 1 END)`,
        withStripe: sql<number>`COUNT(CASE WHEN stripe_connect_account_id IS NOT NULL THEN 1 END)`,
        suspended: sql<number>`COUNT(CASE WHEN is_suspended = true THEN 1 END)`,
      }).from(users);

      res.json({
        totalUsers: Number(totals?.total || 0),
        activeLastMonth: Number(totals?.activeLastMonth || 0),
        commissioners: Number(totals?.commissioners || 0),
        withStripe: Number(totals?.withStripe || 0),
        suspended: Number(totals?.suspended || 0),
        monthlyGrowth: (growth.rows || []).map((r: any) => ({
          month: r.month,
          newUsers: Number(r.new_users),
        })),
      });
    } catch (error: any) {
      console.error("Admin user growth error:", error);
      res.status(500).json({ message: "Could not fetch user growth data" });
    }
  });

  // Admin: List all users (paginated)
  app.get("/api/admin/users", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
      const search = (req.query.search as string || "").trim().toLowerCase();
      const offset = (page - 1) * limit;

      let query;
      let countQuery;
      if (search) {
        query = db.select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          walletBalance: users.walletBalance,
          isAdmin: users.isAdmin,
          isSuspended: users.isSuspended,
          suspendedReason: users.suspendedReason,
          leaguesCommissioned: users.leaguesCommissioned,
          stripeConnectAccountId: users.stripeConnectAccountId,
          createdAt: users.createdAt,
        }).from(users)
          .where(sql`LOWER(email) LIKE ${'%' + search + '%'} OR LOWER(first_name) LIKE ${'%' + search + '%'} OR LOWER(last_name) LIKE ${'%' + search + '%'}`)
          .orderBy(desc(users.createdAt))
          .limit(limit)
          .offset(offset);
        countQuery = db.select({ count: sql<number>`COUNT(*)` }).from(users)
          .where(sql`LOWER(email) LIKE ${'%' + search + '%'} OR LOWER(first_name) LIKE ${'%' + search + '%'} OR LOWER(last_name) LIKE ${'%' + search + '%'}`);
      } else {
        query = db.select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          walletBalance: users.walletBalance,
          isAdmin: users.isAdmin,
          isSuspended: users.isSuspended,
          suspendedReason: users.suspendedReason,
          leaguesCommissioned: users.leaguesCommissioned,
          stripeConnectAccountId: users.stripeConnectAccountId,
          createdAt: users.createdAt,
        }).from(users)
          .orderBy(desc(users.createdAt))
          .limit(limit)
          .offset(offset);
        countQuery = db.select({ count: sql<number>`COUNT(*)` }).from(users);
      }

      const [userList, [countResult]] = await Promise.all([query, countQuery]);
      res.json({
        users: userList,
        total: Number(countResult?.count || 0),
        page,
        limit,
        totalPages: Math.ceil(Number(countResult?.count || 0) / limit),
      });
    } catch (error: any) {
      console.error("Admin list users error:", error);
      res.status(500).json({ message: "Could not fetch users" });
    }
  });

  // Admin: Suspend/unsuspend user
  app.patch("/api/admin/users/:userId/suspend", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { suspended, reason } = req.body;
      const adminId = req.user.claims.sub;

      if (userId === adminId) {
        return res.status(400).json({ message: "Cannot suspend yourself" });
      }

      await db.update(users).set({
        isSuspended: !!suspended,
        suspendedReason: suspended ? (reason || "Suspended by admin") : null,
      }).where(eq(users.id, userId));

      res.json({ success: true, suspended: !!suspended });
    } catch (error: any) {
      console.error("Admin suspend user error:", error);
      res.status(500).json({ message: "Could not update user status" });
    }
  });

  // Admin: Toggle admin role
  app.patch("/api/admin/users/:userId/admin", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { isAdmin: makeAdmin } = req.body;
      const adminId = req.user.claims.sub;

      if (userId === adminId) {
        return res.status(400).json({ message: "Cannot modify your own admin status" });
      }

      await db.update(users).set({ isAdmin: !!makeAdmin }).where(eq(users.id, userId));
      res.json({ success: true, isAdmin: !!makeAdmin });
    } catch (error: any) {
      console.error("Admin toggle role error:", error);
      res.status(500).json({ message: "Could not update admin role" });
    }
  });

  // Admin: Adjust user wallet balance
  app.post("/api/admin/users/:userId/wallet-adjust", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { amount, reason } = req.body;
      const amountCents = Math.round(Number(amount) * 100);

      if (!amountCents || !reason) {
        return res.status(400).json({ message: "Amount and reason are required" });
      }

      const [targetUser] = await db.select().from(users).where(eq(users.id, userId));
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const newBalance = targetUser.walletBalance + amountCents;
      if (newBalance < 0) {
        return res.status(400).json({ message: "Adjustment would result in negative balance" });
      }

      await db.update(users).set({ walletBalance: newBalance }).where(eq(users.id, userId));

      await db.insert(walletTransactions).values({
        id: sql`gen_random_uuid()`,
        userId,
        type: amountCents > 0 ? "deposit" : "withdrawal",
        amount: Math.abs(amountCents),
        balanceAfter: newBalance,
        description: `Admin adjustment: ${reason}`,
        createdAt: new Date(),
      });

      res.json({ success: true, newBalance: newBalance / 100 });
    } catch (error: any) {
      console.error("Admin wallet adjust error:", error);
      res.status(500).json({ message: "Could not adjust wallet balance" });
    }
  });

  // Admin: List all leagues (paginated)
  app.get("/api/admin/leagues", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
      const search = (req.query.search as string || "").trim().toLowerCase();
      const offset = (page - 1) * limit;

      const allLeagues = search
        ? await db.select().from(leagues)
            .where(sql`LOWER(name) LIKE ${'%' + search + '%'}`)
            .orderBy(desc(leagues.createdAt))
            .limit(limit).offset(offset)
        : await db.select().from(leagues)
            .orderBy(desc(leagues.createdAt))
            .limit(limit).offset(offset);

      const [countResult] = search
        ? await db.select({ count: sql<number>`COUNT(*)` }).from(leagues)
            .where(sql`LOWER(name) LIKE ${'%' + search + '%'}`)
        : await db.select({ count: sql<number>`COUNT(*)` }).from(leagues);

      const leaguesWithDetails = await Promise.all(
        allLeagues.map(async (league) => {
          const memberList = await storage.getMembersByLeague(league.id);
          const [commUser] = await db.select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
            .from(users).where(eq(users.id, league.commissionerId));
          return {
            ...league,
            memberCount: memberList.length,
            paidCount: memberList.filter(m => m.paymentStatus === "paid").length,
            commissioner: commUser ? { email: commUser.email, name: `${commUser.firstName || ''} ${commUser.lastName || ''}`.trim() } : null,
          };
        })
      );

      res.json({
        leagues: leaguesWithDetails,
        total: Number(countResult?.count || 0),
        page,
        limit,
        totalPages: Math.ceil(Number(countResult?.count || 0) / limit),
      });
    } catch (error: any) {
      console.error("Admin list leagues error:", error);
      res.status(500).json({ message: "Could not fetch leagues" });
    }
  });

  // Admin: Force transfer commissioner
  app.patch("/api/admin/leagues/:leagueId/transfer-commissioner", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { leagueId } = req.params;
      const { newCommissionerId } = req.body;

      const league = await storage.getLeague(leagueId);
      if (!league) return res.status(404).json({ message: "League not found" });

      await storage.updateLeague(leagueId, { commissionerId: newCommissionerId });
      res.json({ success: true });
    } catch (error: any) {
      console.error("Admin transfer commissioner error:", error);
      res.status(500).json({ message: "Could not transfer commissioner" });
    }
  });

  // Admin: Delete league
  app.delete("/api/admin/leagues/:leagueId", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { leagueId } = req.params;
      await db.delete(notifications).where(sql`league_id = ${leagueId}`);
      await db.delete(payoutVotes).where(sql`proposal_id IN (SELECT id FROM payout_proposals WHERE league_id = ${leagueId})`);
      await db.delete(payoutProposals).where(eq(payoutProposals.leagueId, leagueId));
      await db.delete(payments).where(eq(payments.leagueId, leagueId));
      await db.delete(payouts).where(eq(payouts.leagueId, leagueId));
      await db.delete(members).where(eq(members.leagueId, leagueId));
      await db.delete(leagues).where(eq(leagues.id, leagueId));
      res.json({ success: true });
    } catch (error: any) {
      console.error("Admin delete league error:", error);
      res.status(500).json({ message: "Could not delete league" });
    }
  });

  // Admin: Recent transactions
  app.get("/api/admin/transactions", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const limit = Math.min(100, parseInt(req.query.limit as string) || 50);
      const type = req.query.type as string || "all";

      let recentPayments: any[] = [];
      let recentWithdrawals: any[] = [];

      if (type === "all" || type === "payments") {
        recentPayments = await db.select({
          id: payments.id,
          amount: payments.amount,
          platformFee: payments.platformFee,
          status: payments.status,
          createdAt: payments.createdAt,
          leagueId: payments.leagueId,
        }).from(payments)
          .orderBy(desc(payments.createdAt))
          .limit(limit);
      }

      if (type === "all" || type === "withdrawals") {
        const wResult = await db.execute(sql`
          SELECT id, user_id, amount, total_fee, payout_type, status, created_at
          FROM withdrawals
          ORDER BY created_at DESC
          LIMIT ${limit}
        `);
        recentWithdrawals = (wResult.rows || []).map((r: any) => ({
          id: r.id,
          userId: r.user_id,
          amount: Number(r.amount),
          totalFee: Number(r.total_fee),
          payoutType: r.payout_type,
          status: r.status,
          createdAt: r.created_at,
        }));
      }

      res.json({ payments: recentPayments, withdrawals: recentWithdrawals });
    } catch (error: any) {
      console.error("Admin transactions error:", error);
      res.status(500).json({ message: "Could not fetch transactions" });
    }
  });

  // Admin: Marketplace stats
  app.get("/api/admin/marketplace", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const [stats] = await db.select({
        totalListings: sql<number>`COUNT(*)`,
        activeListings: sql<number>`COUNT(CASE WHEN status = 'active' THEN 1 END)`,
        filledListings: sql<number>`COUNT(CASE WHEN status = 'filled' THEN 1 END)`,
        totalViews: sql<number>`COALESCE(SUM(view_count), 0)`,
      }).from(marketplaceListings);

      const recentListings = await db.select({
        id: marketplaceListings.id,
        title: marketplaceListings.title,
        type: marketplaceListings.type,
        status: marketplaceListings.status,
        price: marketplaceListings.price,
        viewCount: marketplaceListings.viewCount,
        createdAt: marketplaceListings.createdAt,
      }).from(marketplaceListings)
        .orderBy(desc(marketplaceListings.createdAt))
        .limit(20);

      res.json({
        totalListings: Number(stats?.totalListings || 0),
        activeListings: Number(stats?.activeListings || 0),
        filledListings: Number(stats?.filledListings || 0),
        totalViews: Number(stats?.totalViews || 0),
        recentListings,
      });
    } catch (error: any) {
      console.error("Admin marketplace error:", error);
      res.status(500).json({ message: "Could not fetch marketplace data" });
    }
  });

  // Admin: Remove marketplace listing
  app.delete("/api/admin/marketplace/:listingId", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { listingId } = req.params;
      await db.update(marketplaceListings).set({ status: "cancelled" })
        .where(eq(marketplaceListings.id, listingId));
      res.json({ success: true });
    } catch (error: any) {
      console.error("Admin remove listing error:", error);
      res.status(500).json({ message: "Could not remove listing" });
    }
  });

  // Admin: Audit log
  app.get("/api/admin/audit-log", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const limit = Math.min(100, parseInt(req.query.limit as string) || 50);
      const auditLogTable = sql`audit_log`;
      const result = await db.execute(sql`
        SELECT al.*, u.email as user_email, u.first_name, u.last_name 
        FROM audit_log al
        LEFT JOIN users u ON al.user_id = u.id
        ORDER BY al.created_at DESC
        LIMIT ${limit}
      `);
      res.json({ entries: result.rows || [] });
    } catch (error: any) {
      console.error("Admin audit log error:", error);
      res.status(500).json({ message: "Could not fetch audit log" });
    }
  });

  // Admin: System health check
  app.get("/api/admin/health", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      await db.execute(sql`SELECT 1 as ok`);
      const uptime = process.uptime();
      const memUsage = process.memoryUsage();

      res.json({
        status: "healthy",
        uptime: Math.floor(uptime),
        uptimeFormatted: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`,
        memory: {
          heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
          heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
          rss: Math.round(memUsage.rss / 1024 / 1024),
        },
        database: "connected",
        nodeVersion: process.version,
      });
    } catch (error: any) {
      console.error("Admin health check error:", error);
      res.status(500).json({ status: "unhealthy", database: "disconnected" });
    }
  });

  // Admin: Make current user admin (first-time bootstrap only)
  app.post("/api/admin/bootstrap", isAuthenticated, async (req: any, res) => {
    try {
      const [adminExists] = await db.select({ count: sql<number>`COUNT(*)` })
        .from(users).where(eq(users.isAdmin, true));
      
      if (Number(adminExists?.count || 0) > 0) {
        return res.status(403).json({ message: "Admin already exists" });
      }

      const userId = req.user.claims.sub;
      await db.update(users).set({ isAdmin: true }).where(eq(users.id, userId));
      res.json({ success: true, message: "You are now an admin" });
    } catch (error: any) {
      console.error("Admin bootstrap error:", error);
      res.status(500).json({ message: "Could not bootstrap admin" });
    }
  });

  // ===== SUPPORT TICKETS =====

  // User: Create a support ticket
  app.post("/api/tickets", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { subject, category, priority, leagueId, message } = req.body;

      if (!subject || !message) {
        return res.status(400).json({ message: "Subject and message are required" });
      }

      const [ticket] = await db.insert(supportTickets).values({
        userId,
        subject: subject.slice(0, 200),
        category: TICKET_CATEGORIES.includes(category) ? category : "other",
        priority: TICKET_PRIORITIES.includes(priority) ? priority : "medium",
        leagueId: leagueId || null,
      }).returning();

      await db.insert(ticketMessages).values({
        ticketId: ticket.id,
        senderId: userId,
        message,
        isAdminReply: false,
      });

      res.status(201).json(ticket);
    } catch (error: any) {
      console.error("Create ticket error:", error);
      res.status(500).json({ message: "Could not create ticket" });
    }
  });

  // User: Get my tickets
  app.get("/api/tickets", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const myTickets = await db.select().from(supportTickets)
        .where(eq(supportTickets.userId, userId))
        .orderBy(desc(supportTickets.updatedAt));
      res.json(myTickets);
    } catch (error: any) {
      console.error("Get tickets error:", error);
      res.status(500).json({ message: "Could not fetch tickets" });
    }
  });

  // User/Admin: Get ticket detail with messages
  app.get("/api/tickets/:ticketId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const isAdmin = req.user.claims.isAdmin;
      const { ticketId } = req.params;

      const [ticket] = await db.select().from(supportTickets)
        .where(eq(supportTickets.id, ticketId));

      if (!ticket) return res.status(404).json({ message: "Ticket not found" });
      if (ticket.userId !== userId && !isAdmin) {
        return res.status(403).json({ message: "Forbidden" });
      }

      const messages = await db.select({
        id: ticketMessages.id,
        ticketId: ticketMessages.ticketId,
        senderId: ticketMessages.senderId,
        message: ticketMessages.message,
        isAdminReply: ticketMessages.isAdminReply,
        createdAt: ticketMessages.createdAt,
        senderEmail: users.email,
        senderFirstName: users.firstName,
        senderLastName: users.lastName,
      }).from(ticketMessages)
        .leftJoin(users, eq(ticketMessages.senderId, users.id))
        .where(eq(ticketMessages.ticketId, ticketId))
        .orderBy(ticketMessages.createdAt);

      const [ticketUser] = await db.select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
        .from(users).where(eq(users.id, ticket.userId));

      res.json({ ...ticket, messages, user: ticketUser });
    } catch (error: any) {
      console.error("Get ticket detail error:", error);
      res.status(500).json({ message: "Could not fetch ticket" });
    }
  });

  // User/Admin: Reply to a ticket
  app.post("/api/tickets/:ticketId/reply", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const isAdmin = req.user.claims.isAdmin;
      const { ticketId } = req.params;
      const { message } = req.body;

      if (!message) return res.status(400).json({ message: "Message is required" });

      const [ticket] = await db.select().from(supportTickets)
        .where(eq(supportTickets.id, ticketId));

      if (!ticket) return res.status(404).json({ message: "Ticket not found" });
      if (ticket.userId !== userId && !isAdmin) {
        return res.status(403).json({ message: "Forbidden" });
      }

      const [newMsg] = await db.insert(ticketMessages).values({
        ticketId,
        senderId: userId,
        message,
        isAdminReply: !!isAdmin,
      }).returning();

      const newStatus = isAdmin ? "in_progress" : (ticket.status === "waiting_on_user" ? "open" : ticket.status);
      await db.update(supportTickets).set({
        status: newStatus,
        updatedAt: new Date(),
      }).where(eq(supportTickets.id, ticketId));

      res.status(201).json(newMsg);
    } catch (error: any) {
      console.error("Reply to ticket error:", error);
      res.status(500).json({ message: "Could not send reply" });
    }
  });

  app.patch("/api/tickets/:ticketId/resolve", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { ticketId } = req.params;
      const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId));
      if (!ticket) return res.status(404).json({ message: "Ticket not found" });
      if (ticket.userId !== userId) return res.status(403).json({ message: "Forbidden" });
      if (ticket.status === "resolved" || ticket.status === "closed") {
        return res.status(400).json({ message: "Ticket is already resolved" });
      }
      const [updated] = await db.update(supportTickets).set({
        status: "resolved",
        updatedAt: new Date(),
      }).where(eq(supportTickets.id, ticketId)).returning();
      res.json(updated);
    } catch (error: any) {
      console.error("Resolve ticket error:", error);
      res.status(500).json({ message: "Could not resolve ticket" });
    }
  });

  // Admin: Get all tickets (paginated)
  app.get("/api/admin/tickets", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
      const statusFilter = req.query.status as string || "";
      const offset = (page - 1) * limit;

      let whereClause = sql`1=1`;
      if (statusFilter && TICKET_STATUSES.includes(statusFilter as any)) {
        whereClause = sql`${supportTickets.status} = ${statusFilter}`;
      }

      const allTickets = await db.select({
        id: supportTickets.id,
        subject: supportTickets.subject,
        category: supportTickets.category,
        priority: supportTickets.priority,
        status: supportTickets.status,
        leagueId: supportTickets.leagueId,
        createdAt: supportTickets.createdAt,
        updatedAt: supportTickets.updatedAt,
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      }).from(supportTickets)
        .leftJoin(users, eq(supportTickets.userId, users.id))
        .where(whereClause)
        .orderBy(desc(supportTickets.updatedAt))
        .limit(limit).offset(offset);

      const [countResult] = await db.select({ count: sql<number>`COUNT(*)` })
        .from(supportTickets).where(whereClause);

      const [statusCounts] = await db.select({
        open: sql<number>`COUNT(CASE WHEN status = 'open' THEN 1 END)`,
        inProgress: sql<number>`COUNT(CASE WHEN status = 'in_progress' THEN 1 END)`,
        waiting: sql<number>`COUNT(CASE WHEN status = 'waiting_on_user' THEN 1 END)`,
        resolved: sql<number>`COUNT(CASE WHEN status = 'resolved' THEN 1 END)`,
        closed: sql<number>`COUNT(CASE WHEN status = 'closed' THEN 1 END)`,
      }).from(supportTickets);

      res.json({
        tickets: allTickets,
        total: Number(countResult?.count || 0),
        page,
        totalPages: Math.ceil(Number(countResult?.count || 0) / limit),
        statusCounts: {
          open: Number(statusCounts?.open || 0),
          in_progress: Number(statusCounts?.inProgress || 0),
          waiting_on_user: Number(statusCounts?.waiting || 0),
          resolved: Number(statusCounts?.resolved || 0),
          closed: Number(statusCounts?.closed || 0),
        },
      });
    } catch (error: any) {
      console.error("Admin get tickets error:", error);
      res.status(500).json({ message: "Could not fetch tickets" });
    }
  });

  // Admin: Update ticket status
  app.patch("/api/admin/tickets/:ticketId/status", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { ticketId } = req.params;
      const { status } = req.body;

      if (!TICKET_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }

      const updates: any = { status, updatedAt: new Date() };
      if (status === "resolved" || status === "closed") {
        updates.resolvedAt = new Date();
      }

      await db.update(supportTickets).set(updates)
        .where(eq(supportTickets.id, ticketId));

      res.json({ success: true });
    } catch (error: any) {
      console.error("Admin update ticket status error:", error);
      res.status(500).json({ message: "Could not update ticket status" });
    }
  });

  // Admin: Assign ticket to self
  app.patch("/api/admin/tickets/:ticketId/assign", isAuthenticated, isAdminUser, async (req: any, res) => {
    try {
      const { ticketId } = req.params;
      const adminId = req.user.claims.sub;

      await db.update(supportTickets).set({
        assignedAdminId: adminId,
        status: "in_progress",
        updatedAt: new Date(),
      }).where(eq(supportTickets.id, ticketId));

      res.json({ success: true });
    } catch (error: any) {
      console.error("Admin assign ticket error:", error);
      res.status(500).json({ message: "Could not assign ticket" });
    }
  });

  // User career stats - Cross-league Hall of Fame
  app.get("/api/user/career-stats", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get all members associated with this user
      const allMembers = await db.select().from(members).where(eq(members.userId, userId));
      
      if (allMembers.length === 0) {
        return res.json({
          totalLeagues: 0,
          totalBuyIns: 0,
          totalWinnings: 0,
          netProfit: 0,
          championships: 0,
          secondPlaces: 0,
          thirdPlaces: 0,
          weeklyWins: 0,
          winRate: 0,
          leagueHistory: []
        });
      }

      const memberIds = allMembers.map(m => m.id);
      const leagueIds = [...new Set(allMembers.map(m => m.leagueId))];
      
      // Get all leagues this user is in
      const userLeagues = await Promise.all(
        leagueIds.map(id => storage.getLeague(id))
      );
      
      // Get all payouts for this user's members
      const userPayouts = memberIds.length > 0
        ? await db.select().from(payouts)
            .where(and(inArray(payouts.memberId, memberIds), eq(payouts.status, 'completed')))
        : [];
      
      // Get wallet transactions for winnings
      const winningsTransactions = await db.select().from(walletTransactions)
        .where(and(
          eq(walletTransactions.userId, userId),
          eq(walletTransactions.type, "winnings")
        ));
      
      // Get all seasons where user was champion
      const championSeasons = memberIds.length > 0
        ? await db.select().from(leagueSeasons)
            .where(inArray(leagueSeasons.championMemberId, memberIds))
        : [];
      
      // Get runner-up and third place finishes
      const runnerUpSeasons = memberIds.length > 0
        ? await db.select().from(leagueSeasons)
            .where(inArray(leagueSeasons.runnerUpMemberId, memberIds))
        : [];
      
      const thirdPlaceSeasons = memberIds.length > 0
        ? await db.select().from(leagueSeasons)
            .where(inArray(leagueSeasons.thirdPlaceMemberId, memberIds))
        : [];
      
      // Get weekly wins
      const userWeeklyWins = memberIds.length > 0
        ? await db.select().from(weeklyWinners)
            .where(inArray(weeklyWinners.memberId, memberIds))
        : [];
      
      // Get season awards
      const userSeasonAwards = memberIds.length > 0
        ? await db.select().from(seasonAwards)
            .where(inArray(seasonAwards.memberId, memberIds))
        : [];
      
      // Calculate totals - convert all amounts to USD for consistent aggregation
      const paidMembers = allMembers.filter(m => m.paymentStatus === "paid");
      let totalBuyInsUSD = 0;
      
      for (const member of paidMembers) {
        const league = userLeagues.find(l => l?.id === member.leagueId);
        if (league) {
          const yearsRequired = league.requiredYearsUpfront || 1;
          const buyInCents = league.buyIn * 100 * yearsRequired;
          const leagueCurrency = league.currency || "USD";
          // Convert to USD for aggregation
          totalBuyInsUSD += convertAmount(buyInCents, leagueCurrency, "USD") / 100;
        }
      }
      
      // Total winnings from wallet transactions (in cents, convert to dollars)
      // Wallet transactions are stored in the league's currency at time of deposit
      // For now, assume USD - in a full implementation, would track source currency per transaction
      const totalWinningsCents = winningsTransactions.reduce((sum, t) => sum + t.amount, 0);
      const totalWinningsUSD = totalWinningsCents / 100;
      
      // Also count completed payouts not yet in wallet
      const payoutTotal = userPayouts.reduce((sum, p) => sum + (p.netAmount || p.amount), 0);
      
      const netProfitUSD = totalWinningsUSD - totalBuyInsUSD;
      
      // Calculate win rate (top 3 finishes / completed seasons)
      const completedSeasonCount = championSeasons.length + runnerUpSeasons.length + thirdPlaceSeasons.length;
      const totalCompletedLeagues = userLeagues.filter(l => l?.status === "completed").length;
      const winRate = totalCompletedLeagues > 0 
        ? Math.round((completedSeasonCount / totalCompletedLeagues) * 100) 
        : 0;
      
      // Build league history
      const leagueHistory = userLeagues
        .filter(l => l)
        .map(league => {
          const member = allMembers.find(m => m.leagueId === league!.id);
          const isChampion = championSeasons.some(s => s.leagueId === league!.id);
          const isRunnerUp = runnerUpSeasons.some(s => s.leagueId === league!.id);
          const isThirdPlace = thirdPlaceSeasons.some(s => s.leagueId === league!.id);
          
          return {
            leagueId: league!.id,
            leagueName: league!.name,
            leagueType: league!.leagueType,
            buyIn: league!.buyIn,
            status: league!.status,
            paymentStatus: member?.paymentStatus,
            finalStanding: member?.finalStanding,
            isChampion,
            isRunnerUp,
            isThirdPlace,
            season: league!.season
          };
        })
        .sort((a, b) => (b.isChampion ? 1 : 0) - (a.isChampion ? 1 : 0));
      
      res.json({
        totalLeagues: userLeagues.length,
        totalBuyIns: totalBuyInsUSD,
        totalWinnings: totalWinningsUSD,
        netProfit: netProfitUSD,
        championships: championSeasons.length,
        secondPlaces: runnerUpSeasons.length,
        thirdPlaces: thirdPlaceSeasons.length,
        weeklyWins: userWeeklyWins.length,
        seasonAwards: userSeasonAwards.length,
        winRate,
        leagueHistory
      });
    } catch (error: any) {
      console.error("Career stats error:", error);
      res.status(500).json({ message: "Could not fetch career stats" });
    }
  });

  // League Record Books - Per-league records and achievements
  app.get("/api/leagues/:id/records", isAuthenticated, async (req: any, res) => {
    try {
      const leagueId = req.params.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      const leagueMembers = await storage.getMembersByLeague(leagueId);
      
      // Get all seasons for this league
      const seasons = await db.select().from(leagueSeasons)
        .where(eq(leagueSeasons.leagueId, leagueId));
      
      // Get weekly winners
      const weeklyWins = await db.select().from(weeklyWinners)
        .where(eq(weeklyWinners.leagueId, leagueId));
      
      // Get season awards
      const awards = await db.select().from(seasonAwards)
        .where(eq(seasonAwards.leagueId, leagueId));
      
      // Get all completed payouts
      const memberIds = leagueMembers.map(m => m.id);
      const completedPayouts = memberIds.length > 0 
        ? await db.select().from(payouts)
            .where(and(inArray(payouts.memberId, memberIds), eq(payouts.status, 'completed')))
        : [];
      
      // Build member name map
      const memberNameMap: Record<string, string> = {};
      leagueMembers.forEach((m: any) => {
        memberNameMap[m.id] = m.displayName || m.username || `Member ${m.id}`;
      });
      
      // All-time champions list
      const champions = seasons
        .filter(s => s.championMemberId)
        .map(s => ({
          season: s.year,
          year: parseInt(s.year) || new Date().getFullYear(),
          memberId: s.championMemberId,
          memberName: memberNameMap[s.championMemberId!] || "Unknown"
        }));
      
      // Member with most championships
      const championshipCounts: Record<string, number> = {};
      champions.forEach(c => {
        if (c.memberId) {
          championshipCounts[c.memberId] = (championshipCounts[c.memberId] || 0) + 1;
        }
      });
      
      const mostChampionships = Object.entries(championshipCounts)
        .map(([memberId, count]) => ({
          memberId,
          memberName: memberNameMap[memberId] || "Unknown",
          championships: count
        }))
        .sort((a, b) => b.championships - a.championships)
        .slice(0, 5);
      
      // Member with most weekly wins
      const weeklyWinCounts: Record<string, number> = {};
      weeklyWins.forEach(w => {
        weeklyWinCounts[w.memberId] = (weeklyWinCounts[w.memberId] || 0) + 1;
      });
      
      const mostWeeklyWins = Object.entries(weeklyWinCounts)
        .map(([memberId, count]) => ({
          memberId,
          memberName: memberNameMap[memberId] || "Unknown",
          weeklyWins: count
        }))
        .sort((a, b) => b.weeklyWins - a.weeklyWins)
        .slice(0, 5);
      
      // All-time earnings leaderboard
      const earningsByMember: Record<string, number> = {};
      completedPayouts.forEach((p: any) => {
        earningsByMember[p.memberId] = (earningsByMember[p.memberId] || 0) + (p.netAmount || p.amount);
      });
      
      const allTimeEarnings = Object.entries(earningsByMember)
        .map(([memberId, amount]) => ({
          memberId,
          memberName: memberNameMap[memberId] || "Unknown",
          totalEarnings: amount
        }))
        .sort((a, b) => b.totalEarnings - a.totalEarnings)
        .slice(0, 10);
      
      // Season awards by type
      const awardsByType: Record<string, Array<{ season: string; memberId: string; memberName: string }>> = {};
      awards.forEach((a: any) => {
        if (!awardsByType[a.awardType]) {
          awardsByType[a.awardType] = [];
        }
        awardsByType[a.awardType].push({
          season: a.season,
          memberId: a.memberId,
          memberName: memberNameMap[a.memberId] || "Unknown"
        });
      });
      
      res.json({
        leagueId,
        leagueName: league.name,
        leagueType: league.leagueType,
        totalSeasons: seasons.length,
        champions,
        mostChampionships,
        mostWeeklyWins,
        allTimeEarnings,
        awardsByType,
        records: {
          totalPrizePoolPaid: completedPayouts.reduce((sum, p) => sum + (p.netAmount || p.amount), 0),
          totalWeeklyWinners: weeklyWins.length,
          totalSeasonAwards: awards.length
        }
      });
    } catch (error: any) {
      console.error("League records error:", error);
      res.status(500).json({ message: "Could not fetch league records" });
    }
  });

  // Global Leaderboard - Cross-platform rankings
  app.get("/api/leaderboard/global", isAuthenticated, async (req: any, res) => {
    try {
      // Get all users who have opted in to the leaderboard
      const allUsers = await db.select().from(users)
        .where(eq(users.showOnLeaderboard, true));
      
      if (allUsers.length === 0) {
        return res.json({
          topEarners: [],
          topChampions: [],
          topWeeklyWinners: []
        });
      }
      
      const userIds = allUsers.map(u => u.id);
      
      // Get all members for these users
      const allMembers = userIds.length > 0
        ? await db.select().from(members).where(inArray(members.userId, userIds))
        : [];
      
      // Build member to user mapping
      const memberToUser: Record<string, typeof allUsers[0]> = {};
      allMembers.forEach((m: any) => {
        const user = allUsers.find(u => u.id === m.userId);
        if (user) {
          memberToUser[m.id] = user;
        }
      });
      
      const memberIds = allMembers.map(m => m.id);
      
      // Get all winnings transactions
      const winningsData: Record<string, number> = {};
      for (const user of allUsers) {
        const transactions = await db.select().from(walletTransactions)
          .where(and(
            eq(walletTransactions.userId, user.id),
            eq(walletTransactions.type, "winnings")
          ));
        const total = transactions.reduce((sum, t) => sum + t.amount, 0);
        if (total > 0) {
          winningsData[user.id] = total;
        }
      }
      
      // Get championships
      const championData: Record<string, number> = {};
      if (memberIds.length > 0) {
        const championships = await db.select().from(leagueSeasons)
          .where(inArray(leagueSeasons.championMemberId, memberIds));
        
        championships.forEach(c => {
          if (c.championMemberId) {
            const user = memberToUser[c.championMemberId];
            if (user) {
              championData[user.id] = (championData[user.id] || 0) + 1;
            }
          }
        });
      }
      
      // Get weekly wins
      const weeklyWinData: Record<string, number> = {};
      if (memberIds.length > 0) {
        const weeklyWins = await db.select().from(weeklyWinners)
          .where(inArray(weeklyWinners.memberId, memberIds));
        
        weeklyWins.forEach(w => {
          const user = memberToUser[w.memberId];
          if (user) {
            weeklyWinData[user.id] = (weeklyWinData[user.id] || 0) + 1;
          }
        });
      }
      
      // Build user display info
      const getUserDisplay = (user: typeof allUsers[0]) => ({
        userId: user.id,
        displayName: user.firstName && user.lastName 
          ? `${user.firstName} ${user.lastName}` 
          : user.email?.split('@')[0] || 'Anonymous',
        profileImageUrl: user.profileImageUrl
      });
      
      // Build leaderboards
      const topEarners = Object.entries(winningsData)
        .map(([userId, amount]) => {
          const user = allUsers.find(u => u.id === userId);
          if (!user) return null;
          return {
            ...getUserDisplay(user),
            totalWinnings: amount / 100
          };
        })
        .filter(Boolean)
        .sort((a, b) => b!.totalWinnings - a!.totalWinnings)
        .slice(0, 10);
      
      const topChampions = Object.entries(championData)
        .map(([userId, count]) => {
          const user = allUsers.find(u => u.id === userId);
          if (!user) return null;
          return {
            ...getUserDisplay(user),
            championships: count
          };
        })
        .filter(Boolean)
        .sort((a, b) => b!.championships - a!.championships)
        .slice(0, 10);
      
      const topWeeklyWinners = Object.entries(weeklyWinData)
        .map(([userId, count]) => {
          const user = allUsers.find(u => u.id === userId);
          if (!user) return null;
          return {
            ...getUserDisplay(user),
            weeklyWins: count
          };
        })
        .filter(Boolean)
        .sort((a, b) => b!.weeklyWins - a!.weeklyWins)
        .slice(0, 10);
      
      res.json({
        topEarners,
        topChampions,
        topWeeklyWinners
      });
    } catch (error: any) {
      console.error("Global leaderboard error:", error);
      res.status(500).json({ message: "Could not fetch global leaderboard" });
    }
  });

  // Get user privacy settings
  // Get user settings (including currency preference)
  app.get("/api/user/settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      res.json({
        preferredCurrency: user.preferredCurrency || "USD",
        country: user.country || null,
        showOnLeaderboard: user.showOnLeaderboard ?? true,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch user settings" });
    }
  });

  // Update user settings
  app.put("/api/user/settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { preferredCurrency, country, showOnLeaderboard } = req.body;
      
      const updateData: any = {};
      if (preferredCurrency !== undefined) updateData.preferredCurrency = preferredCurrency;
      if (country !== undefined) updateData.country = country;
      if (showOnLeaderboard !== undefined) updateData.showOnLeaderboard = showOnLeaderboard;
      
      await db.update(users)
        .set(updateData)
        .where(eq(users.id, userId));
      
      const [updatedUser] = await db.select().from(users).where(eq(users.id, userId));
      
      res.json({ 
        success: true,
        preferredCurrency: updatedUser?.preferredCurrency || "USD",
        country: updatedUser?.country || null,
        showOnLeaderboard: updatedUser?.showOnLeaderboard ?? true,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not update user settings" });
    }
  });

  app.get("/api/user/privacy", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      res.json({
        showOnLeaderboard: user.showOnLeaderboard ?? true
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch privacy settings" });
    }
  });

  // Update user privacy settings
  app.put("/api/user/privacy", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { showOnLeaderboard } = req.body;
      
      await db.update(users)
        .set({ showOnLeaderboard: showOnLeaderboard ?? true })
        .where(eq(users.id, userId));
      
      res.json({ 
        success: true, 
        showOnLeaderboard: showOnLeaderboard ?? true 
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not update privacy settings" });
    }
  });

  // Owner Reputation Score - Get reputation for a specific user
  app.get("/api/user/:userId/reputation", isAuthenticated, async (req: any, res) => {
    try {
      const targetUserId = req.params.userId;
      
      const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId));
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Get all members for this user
      const userMembers = await db.select().from(members)
        .where(eq(members.userId, targetUserId));
      
      if (userMembers.length === 0) {
        return res.json({
          userId: targetUserId,
          displayName: targetUser.firstName && targetUser.lastName
            ? `${targetUser.firstName} ${targetUser.lastName}`
            : targetUser.email?.split('@')[0] || 'Unknown',
          profileImageUrl: targetUser.profileImageUrl,
          overallScore: 100,
          totalLeagues: 0,
          yearsActive: 0,
          paymentHistory: {
            totalPayments: 0,
            onTimePayments: 0,
            latePayments: 0,
            onTimeRate: 100
          },
          orphanHistory: {
            teamsAbandoned: 0,
            dishonorable: false
          },
          badges: ["New Member"]
        });
      }
      
      const memberIds = userMembers.map(m => m.id);
      
      // Get all payments for this user's members
      const userPayments = memberIds.length > 0
        ? await db.select().from(payments).where(inArray(payments.memberId, memberIds))
        : [];
      
      // Get leagues to determine tenure
      const leagueIds = [...new Set(userMembers.map(m => m.leagueId))];
      const userLeagues = await Promise.all(
        leagueIds.map(id => storage.getLeague(id))
      );
      
      // Calculate years active (from earliest league creation date)
      const earliestLeague = userLeagues
        .filter(l => l?.createdAt)
        .sort((a, b) => new Date(a!.createdAt!).getTime() - new Date(b!.createdAt!).getTime())[0];
      
      const yearsActive = earliestLeague?.createdAt
        ? Math.floor((Date.now() - new Date(earliestLeague.createdAt).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : 0;
      
      // Calculate payment timing
      // "On time" = paid before draft date or within 7 days of league creation
      let onTimePayments = 0;
      let latePayments = 0;
      
      for (const payment of userPayments) {
        if (payment.status !== "completed") continue;
        
        const league = userLeagues.find(l => l?.id === payment.leagueId);
        if (!league) continue;
        
        const paymentDate = payment.completedAt ? new Date(payment.completedAt) : null;
        if (!paymentDate) continue;
        
        // Consider on-time if paid before draft date, or within 7 days of league creation
        const draftDate = league.draftDate ? new Date(league.draftDate) : null;
        const leagueCreatedAt = league.createdAt ? new Date(league.createdAt) : null;
        const sevenDaysAfterCreation = leagueCreatedAt 
          ? new Date(leagueCreatedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
          : null;
        
        const isOnTime = (draftDate && paymentDate <= draftDate) ||
                         (sevenDaysAfterCreation && paymentDate <= sevenDaysAfterCreation);
        
        if (isOnTime) {
          onTimePayments++;
        } else {
          latePayments++;
        }
      }
      
      const totalPayments = onTimePayments + latePayments;
      const onTimeRate = totalPayments > 0 
        ? Math.round((onTimePayments / totalPayments) * 100)
        : 100;
      
      // Check orphan history
      const orphanMembers = userMembers.filter(m => m.isOrphan);
      const teamsAbandoned = orphanMembers.length;
      
      // "Dishonorable" = abandoned within first season or without prepaying
      const dishonorable = orphanMembers.some(m => {
        // Dishonorable if abandoned with 0 prepaid years remaining
        return m.paidYearsRemaining === 0;
      });
      
      // Calculate overall reputation score (0-100)
      let score = 100;
      
      // Deduct for late payments (-5 per late payment, max -30)
      score -= Math.min(latePayments * 5, 30);
      
      // Deduct for orphaned teams (-15 per abandonment)
      score -= teamsAbandoned * 15;
      
      // Extra deduction for dishonorable abandonment
      if (dishonorable) {
        score -= 10;
      }
      
      // Bonus for tenure (+2 per year, max +10)
      score += Math.min(yearsActive * 2, 10);
      
      // Bonus for consistent on-time payments (if 100% on time with 5+ payments, +5)
      if (onTimeRate === 100 && totalPayments >= 5) {
        score += 5;
      }
      
      // Clamp score between 0 and 100
      score = Math.max(0, Math.min(100, score));
      
      // Generate badges
      const badges: string[] = [];
      
      if (yearsActive === 0) {
        badges.push("New Member");
      } else if (yearsActive >= 5) {
        badges.push("Veteran (5+ years)");
      } else if (yearsActive >= 3) {
        badges.push("Established (3+ years)");
      } else if (yearsActive >= 1) {
        badges.push("Active Member");
      }
      
      if (onTimeRate === 100 && totalPayments >= 3) {
        badges.push("Always On Time");
      } else if (onTimeRate >= 90 && totalPayments >= 3) {
        badges.push("Reliable Payer");
      }
      
      if (teamsAbandoned === 0 && userMembers.length >= 3) {
        badges.push("Committed Owner");
      }
      
      if (dishonorable) {
        badges.push("Abandonment History");
      }
      
      if (score >= 95) {
        badges.push("Elite Reputation");
      } else if (score >= 80) {
        badges.push("Good Standing");
      } else if (score < 50) {
        badges.push("At Risk");
      }
      
      res.json({
        userId: targetUserId,
        displayName: targetUser.firstName && targetUser.lastName
          ? `${targetUser.firstName} ${targetUser.lastName}`
          : targetUser.email?.split('@')[0] || 'Unknown',
        profileImageUrl: targetUser.profileImageUrl,
        overallScore: score,
        totalLeagues: userMembers.length,
        yearsActive,
        paymentHistory: {
          totalPayments,
          onTimePayments,
          latePayments,
          onTimeRate
        },
        orphanHistory: {
          teamsAbandoned,
          dishonorable
        },
        badges
      });
    } catch (error: any) {
      console.error("Reputation score error:", error);
      res.status(500).json({ message: "Could not fetch reputation score" });
    }
  });

  // Get own reputation score
  app.get("/api/user/reputation", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Redirect to the parameterized endpoint
      req.params.userId = userId;
      
      const [targetUser] = await db.select().from(users).where(eq(users.id, userId));
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Get all members for this user
      const userMembers = await db.select().from(members)
        .where(eq(members.userId, userId));
      
      if (userMembers.length === 0) {
        return res.json({
          userId,
          displayName: targetUser.firstName && targetUser.lastName
            ? `${targetUser.firstName} ${targetUser.lastName}`
            : targetUser.email?.split('@')[0] || 'Unknown',
          profileImageUrl: targetUser.profileImageUrl,
          overallScore: 100,
          totalLeagues: 0,
          yearsActive: 0,
          paymentHistory: {
            totalPayments: 0,
            onTimePayments: 0,
            latePayments: 0,
            onTimeRate: 100
          },
          orphanHistory: {
            teamsAbandoned: 0,
            dishonorable: false
          },
          badges: ["New Member"]
        });
      }
      
      const memberIds = userMembers.map(m => m.id);
      
      // Get all payments for this user's members
      const userPayments = memberIds.length > 0
        ? await db.select().from(payments).where(inArray(payments.memberId, memberIds))
        : [];
      
      // Get leagues to determine tenure
      const leagueIds = [...new Set(userMembers.map(m => m.leagueId))];
      const userLeagues = await Promise.all(
        leagueIds.map(id => storage.getLeague(id))
      );
      
      // Calculate years active
      const earliestLeague = userLeagues
        .filter(l => l?.createdAt)
        .sort((a, b) => new Date(a!.createdAt!).getTime() - new Date(b!.createdAt!).getTime())[0];
      
      const yearsActive = earliestLeague?.createdAt
        ? Math.floor((Date.now() - new Date(earliestLeague.createdAt).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : 0;
      
      // Calculate payment timing
      let onTimePayments = 0;
      let latePayments = 0;
      
      for (const payment of userPayments) {
        if (payment.status !== "completed") continue;
        
        const league = userLeagues.find(l => l?.id === payment.leagueId);
        if (!league) continue;
        
        const paymentDate = payment.completedAt ? new Date(payment.completedAt) : null;
        if (!paymentDate) continue;
        
        const draftDate = league.draftDate ? new Date(league.draftDate) : null;
        const leagueCreatedAt = league.createdAt ? new Date(league.createdAt) : null;
        const sevenDaysAfterCreation = leagueCreatedAt 
          ? new Date(leagueCreatedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
          : null;
        
        const isOnTime = (draftDate && paymentDate <= draftDate) ||
                         (sevenDaysAfterCreation && paymentDate <= sevenDaysAfterCreation);
        
        if (isOnTime) {
          onTimePayments++;
        } else {
          latePayments++;
        }
      }
      
      const totalPayments = onTimePayments + latePayments;
      const onTimeRate = totalPayments > 0 
        ? Math.round((onTimePayments / totalPayments) * 100)
        : 100;
      
      const orphanMembers = userMembers.filter(m => m.isOrphan);
      const teamsAbandoned = orphanMembers.length;
      const dishonorable = orphanMembers.some(m => m.paidYearsRemaining === 0);
      
      let score = 100;
      score -= Math.min(latePayments * 5, 30);
      score -= teamsAbandoned * 15;
      if (dishonorable) score -= 10;
      score += Math.min(yearsActive * 2, 10);
      if (onTimeRate === 100 && totalPayments >= 5) score += 5;
      score = Math.max(0, Math.min(100, score));
      
      const badges: string[] = [];
      if (yearsActive === 0) badges.push("New Member");
      else if (yearsActive >= 5) badges.push("Veteran (5+ years)");
      else if (yearsActive >= 3) badges.push("Established (3+ years)");
      else if (yearsActive >= 1) badges.push("Active Member");
      
      if (onTimeRate === 100 && totalPayments >= 3) badges.push("Always On Time");
      else if (onTimeRate >= 90 && totalPayments >= 3) badges.push("Reliable Payer");
      
      if (teamsAbandoned === 0 && userMembers.length >= 3) badges.push("Committed Owner");
      if (dishonorable) badges.push("Abandonment History");
      if (score >= 95) badges.push("Elite Reputation");
      else if (score >= 80) badges.push("Good Standing");
      else if (score < 50) badges.push("At Risk");
      
      res.json({
        userId,
        displayName: targetUser.firstName && targetUser.lastName
          ? `${targetUser.firstName} ${targetUser.lastName}`
          : targetUser.email?.split('@')[0] || 'Unknown',
        profileImageUrl: targetUser.profileImageUrl,
        overallScore: score,
        totalLeagues: userMembers.length,
        yearsActive,
        paymentHistory: {
          totalPayments,
          onTimePayments,
          latePayments,
          onTimeRate
        },
        orphanHistory: {
          teamsAbandoned,
          dishonorable
        },
        badges
      });
    } catch (error: any) {
      console.error("Own reputation score error:", error);
      res.status(500).json({ message: "Could not fetch reputation score" });
    }
  });

  // ============================================
  // CHAMPIONSHIP POT SPLIT ROUTES
  // ============================================

  // Get championship split status for a league
  app.get("/api/leagues/:leagueId/championship-split", isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { leagueId } = req.params;
      const season = parseInt(req.query.season as string) || new Date().getFullYear();
      const matchupType = (req.query.matchupType as string) || "championship";
      
      const split = await storage.getChampionshipSplitByLeagueSeasonType(leagueId, season, matchupType);
      
      if (!split) {
        return res.json({ 
          exists: false,
          message: "No championship split found for this league/season"
        });
      }

      // Get proposal history
      const history = await storage.getSplitProposalHistory(split.id);

      // Check if current user is a participant
      const userId = (req as any).user?.id;
      const isParticipant = split.teamAUserId === userId || split.teamBUserId === userId;
      const isProposer = split.proposedByUserId === userId;

      // Check if locked (past deadline)
      const isLocked = split.lockDeadline && new Date() > new Date(split.lockDeadline);
      const isExpired = split.proposalExpiresAt && new Date() > new Date(split.proposalExpiresAt);

      // Calculate if user can propose/respond
      const canPropose = isParticipant && !isLocked && 
        (split.status === "no_proposal" || split.status === "declined" || split.status === "expired") &&
        split.counterCount < SPLIT_CONSTRAINTS.maxCountersEach * 2;

      const canRespond = isParticipant && !isProposer && !isLocked && !isExpired &&
        (split.status === "pending_response" || split.status === "countered");

      res.json({
        exists: true,
        split: {
          ...split,
          isLocked,
          isExpired,
          canPropose,
          canRespond,
          isParticipant,
          isProposer,
          maxCounters: SPLIT_CONSTRAINTS.maxCountersEach * 2,
          history
        }
      });
    } catch (error: any) {
      console.error("Get championship split error:", error);
      res.status(500).json({ message: "Could not fetch championship split" });
    }
  });

  // Create or propose a championship split
  app.post("/api/leagues/:leagueId/championship-split/propose", isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { leagueId } = req.params;
      const userId = (req as any).user?.id;
      
      const schema = z.object({
        season: z.number(),
        matchupType: z.string().default("championship"),
        winnerPayoutCents: z.number().min(1),
        runnerUpPayoutCents: z.number().min(1),
        message: z.string().optional(),
        // For creating new split
        originalWinnerPayoutCents: z.number().optional(),
        originalRunnerUpPayoutCents: z.number().optional(),
        totalPoolCents: z.number().optional(),
        teamAUserId: z.string().optional(),
        teamAMemberId: z.string().optional(),
        teamARosterId: z.number().optional(),
        teamAName: z.string().optional(),
        teamBUserId: z.string().optional(),
        teamBMemberId: z.string().optional(),
        teamBRosterId: z.number().optional(),
        teamBName: z.string().optional(),
        lockDeadline: z.string().optional(),
      });
      
      const body = schema.parse(req.body);
      const totalPool = body.winnerPayoutCents + body.runnerUpPayoutCents;
      
      // Validate split constraints
      const winnerPercent = (body.winnerPayoutCents / totalPool) * 100;
      const runnerUpPercent = (body.runnerUpPayoutCents / totalPool) * 100;
      
      if (winnerPercent < SPLIT_CONSTRAINTS.minPercentPerTeam || winnerPercent > SPLIT_CONSTRAINTS.maxPercentPerTeam) {
        return res.status(400).json({ 
          message: `Each team must receive between ${SPLIT_CONSTRAINTS.minPercentPerTeam}% and ${SPLIT_CONSTRAINTS.maxPercentPerTeam}% of the pool`
        });
      }
      
      if (runnerUpPercent < SPLIT_CONSTRAINTS.minPercentPerTeam || runnerUpPercent > SPLIT_CONSTRAINTS.maxPercentPerTeam) {
        return res.status(400).json({ 
          message: `Each team must receive between ${SPLIT_CONSTRAINTS.minPercentPerTeam}% and ${SPLIT_CONSTRAINTS.maxPercentPerTeam}% of the pool`
        });
      }

      // Check if split exists
      let split = await storage.getChampionshipSplitByLeagueSeasonType(leagueId, body.season, body.matchupType);
      
      if (split) {
        // Check if locked
        if (split.lockDeadline && new Date() > new Date(split.lockDeadline)) {
          return res.status(400).json({ message: "Championship split is locked - games have started" });
        }

        // Check total counter limit
        if (split.counterCount >= SPLIT_CONSTRAINTS.maxCountersEach * 2) {
          return res.status(400).json({ message: "Maximum counter-proposals reached" });
        }

        // Check per-user counter limit (max 3 each)
        const history = await storage.getSplitProposalHistory(split.id);
        const userProposalCount = history.filter(h => h.proposedByUserId === userId).length;
        if (userProposalCount >= SPLIT_CONSTRAINTS.maxCountersEach) {
          return res.status(400).json({ message: `You have reached your maximum of ${SPLIT_CONSTRAINTS.maxCountersEach} proposals` });
        }

        // Validate totalPool matches original
        const expectedPool = split.originalWinnerPayoutCents + split.originalRunnerUpPayoutCents;
        const proposedPool = body.winnerPayoutCents + body.runnerUpPayoutCents;
        if (proposedPool !== expectedPool) {
          return res.status(400).json({ message: "Proposed amounts must equal the total prize pool" });
        }

        // Verify user is a participant
        if (split.teamAUserId !== userId && split.teamBUserId !== userId) {
          return res.status(403).json({ message: "Only championship finalists can propose splits" });
        }

        // Check if proposing same as original
        if (body.winnerPayoutCents === split.originalWinnerPayoutCents && 
            body.runnerUpPayoutCents === split.originalRunnerUpPayoutCents) {
          return res.status(400).json({ message: "Proposed split must be different from the original" });
        }

        // Update existing split with new proposal
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + SPLIT_CONSTRAINTS.proposalExpiryHours);

        const updated = await storage.updateChampionshipSplit(split.id, {
          proposedByUserId: userId,
          proposedWinnerPayoutCents: body.winnerPayoutCents,
          proposedRunnerUpPayoutCents: body.runnerUpPayoutCents,
          proposedMessage: body.message || null,
          proposedAt: new Date(),
          proposalExpiresAt: expiresAt,
          status: split.status === "no_proposal" ? "pending_response" : "countered",
          counterCount: split.counterCount + 1,
        });

        // Log in history
        const [proposer] = await db.select().from(users).where(eq(users.id, userId));
        await storage.createSplitProposalHistory({
          splitId: split.id,
          proposedByUserId: userId,
          proposedByName: proposer?.firstName && proposer?.lastName 
            ? `${proposer.firstName} ${proposer.lastName}`
            : proposer?.email?.split('@')[0] || 'Unknown',
          winnerPayoutCents: body.winnerPayoutCents,
          runnerUpPayoutCents: body.runnerUpPayoutCents,
          message: body.message || null,
        });

        // Notify opponent
        const opponentUserId = split.teamAUserId === userId ? split.teamBUserId : split.teamAUserId;
        if (opponentUserId) {
          await storage.createNotification({
            userId: opponentUserId,
            type: "championship_split_proposal",
            title: "Championship Split Proposal",
            message: `A pot split has been proposed for the championship game`,
            leagueId,
          });
        }

        // Notify commissioner (FYI)
        const league = await storage.getLeague(leagueId);
        if (league && league.commissionerId !== userId) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: "championship_split_proposal",
            title: "Championship Split Proposal",
            message: `Championship finalists are negotiating a pot split`,
            leagueId,
          });
        }

        res.json(updated);
      } else {
        // Create new split
        if (!body.originalWinnerPayoutCents || !body.originalRunnerUpPayoutCents || !body.totalPoolCents) {
          return res.status(400).json({ message: "Original payout amounts required for new split" });
        }

        // Validate user is one of the finalists
        if (body.teamAUserId !== userId && body.teamBUserId !== userId) {
          return res.status(403).json({ message: "Only championship finalists can propose splits" });
        }

        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + SPLIT_CONSTRAINTS.proposalExpiryHours);

        const newSplit = await storage.createChampionshipSplit({
          leagueId,
          season: body.season,
          matchupType: body.matchupType,
          originalWinnerPayoutCents: body.originalWinnerPayoutCents,
          originalRunnerUpPayoutCents: body.originalRunnerUpPayoutCents,
          totalPoolCents: body.totalPoolCents,
          teamAUserId: body.teamAUserId,
          teamAMemberId: body.teamAMemberId,
          teamARosterId: body.teamARosterId,
          teamAName: body.teamAName,
          teamBUserId: body.teamBUserId,
          teamBMemberId: body.teamBMemberId,
          teamBRosterId: body.teamBRosterId,
          teamBName: body.teamBName,
          status: "pending_response",
          proposedByUserId: userId,
          proposedWinnerPayoutCents: body.winnerPayoutCents,
          proposedRunnerUpPayoutCents: body.runnerUpPayoutCents,
          proposedMessage: body.message || null,
          proposedAt: new Date(),
          proposalExpiresAt: expiresAt,
          lockDeadline: body.lockDeadline ? new Date(body.lockDeadline) : null,
          counterCount: 1,
        });

        // Log in history
        const [proposer] = await db.select().from(users).where(eq(users.id, userId));
        await storage.createSplitProposalHistory({
          splitId: newSplit.id,
          proposedByUserId: userId,
          proposedByName: proposer?.firstName && proposer?.lastName 
            ? `${proposer.firstName} ${proposer.lastName}`
            : proposer?.email?.split('@')[0] || 'Unknown',
          winnerPayoutCents: body.winnerPayoutCents,
          runnerUpPayoutCents: body.runnerUpPayoutCents,
          message: body.message || null,
        });

        // Notify opponent
        const opponentUserId = body.teamAUserId === userId ? body.teamBUserId : body.teamAUserId;
        if (opponentUserId) {
          await storage.createNotification({
            userId: opponentUserId,
            type: "championship_split_proposal",
            title: "Championship Split Proposal",
            message: `A pot split has been proposed for the championship game`,
            leagueId,
          });
        }

        // Notify commissioner (FYI)
        const league = await storage.getLeague(leagueId);
        if (league && league.commissionerId !== userId) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: "championship_split_proposal",
            title: "Championship Split Proposal",
            message: `Championship finalists are negotiating a pot split`,
            leagueId,
          });
        }

        res.json(newSplit);
      }
    } catch (error: any) {
      console.error("Propose championship split error:", error);
      res.status(500).json({ message: "Could not propose championship split" });
    }
  });

  // Respond to a championship split (accept/decline)
  app.post("/api/leagues/:leagueId/championship-split/respond", isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { leagueId } = req.params;
      const userId = (req as any).user?.id;
      
      const schema = z.object({
        splitId: z.string(),
        response: z.enum(["accept", "decline"]),
      });
      
      const { splitId, response } = schema.parse(req.body);
      
      const split = await storage.getChampionshipSplit(splitId);
      if (!split) {
        return res.status(404).json({ message: "Championship split not found" });
      }

      // Verify user is a participant but not the proposer
      if (split.teamAUserId !== userId && split.teamBUserId !== userId) {
        return res.status(403).json({ message: "Only championship finalists can respond to splits" });
      }

      if (split.proposedByUserId === userId) {
        return res.status(400).json({ message: "Cannot respond to your own proposal" });
      }

      // Check if locked or expired
      if (split.lockDeadline && new Date() > new Date(split.lockDeadline)) {
        return res.status(400).json({ message: "Championship split is locked - games have started" });
      }

      if (split.proposalExpiresAt && new Date() > new Date(split.proposalExpiresAt)) {
        return res.status(400).json({ message: "Proposal has expired" });
      }

      if (response === "accept") {
        // Accept the split
        const updated = await storage.updateChampionshipSplit(splitId, {
          status: "agreed",
          agreedWinnerPayoutCents: split.proposedWinnerPayoutCents,
          agreedRunnerUpPayoutCents: split.proposedRunnerUpPayoutCents,
          agreedAt: new Date(),
        });

        // Update the last history entry with response
        const history = await storage.getSplitProposalHistory(splitId);
        if (history.length > 0) {
          const lastEntry = history[0];
          await db.update(splitProposalHistory)
            .set({ response: "accepted", respondedAt: new Date() })
            .where(eq(splitProposalHistory.id, lastEntry.id));
        }

        // Notify proposer
        if (split.proposedByUserId) {
          await storage.createNotification({
            userId: split.proposedByUserId,
            type: "championship_split_accepted",
            title: "Championship Split Accepted",
            message: `Your pot split proposal has been accepted!`,
            leagueId,
          });
        }

        // Notify commissioner
        const league = await storage.getLeague(leagueId);
        if (league) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: "championship_split_changed",
            title: "Championship Split Changed",
            message: `The championship finalists agreed to modify the pot split`,
            leagueId,
          });
        }

        res.json(updated);
      } else {
        // Decline the split
        const updated = await storage.updateChampionshipSplit(splitId, {
          status: "declined",
          proposedWinnerPayoutCents: null,
          proposedRunnerUpPayoutCents: null,
          proposedMessage: null,
          proposedAt: null,
          proposedByUserId: null,
          proposalExpiresAt: null,
        });

        // Update the last history entry with response
        const history = await storage.getSplitProposalHistory(splitId);
        if (history.length > 0) {
          const lastEntry = history[0];
          await db.update(splitProposalHistory)
            .set({ response: "declined", respondedAt: new Date() })
            .where(eq(splitProposalHistory.id, lastEntry.id));
        }

        // Notify proposer
        if (split.proposedByUserId) {
          await storage.createNotification({
            userId: split.proposedByUserId,
            type: "championship_split_declined",
            title: "Championship Split Declined",
            message: `Your pot split proposal was declined`,
            leagueId,
          });
        }

        res.json(updated);
      }
    } catch (error: any) {
      console.error("Respond to championship split error:", error);
      res.status(500).json({ message: "Could not respond to championship split" });
    }
  });

  app.patch("/api/leagues/:leagueId/championship-split/:splitId/retract", isAuthenticated, async (req: Request, res: Response) => {
    try {
      const { leagueId, splitId } = req.params;
      const userId = (req as any).user?.id;

      const split = await storage.getChampionshipSplit(splitId);
      if (!split) {
        return res.status(404).json({ message: "Championship split not found" });
      }

      if (split.proposedByUserId !== userId) {
        return res.status(403).json({ message: "Only the proposer can retract a proposal" });
      }

      if (split.status !== "pending_response" && split.status !== "countered") {
        return res.status(400).json({ message: "No pending proposal to retract" });
      }

      const updated = await storage.updateChampionshipSplit(splitId, {
        status: "open",
        proposedWinnerPayoutCents: null,
        proposedRunnerUpPayoutCents: null,
        proposedMessage: null,
        proposedAt: null,
        proposedByUserId: null,
        proposalExpiresAt: null,
      });

      const history = await storage.getSplitProposalHistory(splitId);
      if (history.length > 0) {
        const lastEntry = history[0];
        await db.update(splitProposalHistory)
          .set({ response: "retracted", respondedAt: new Date() })
          .where(eq(splitProposalHistory.id, lastEntry.id));
      }

      const opponentUserId = split.teamAUserId === userId ? split.teamBUserId : split.teamAUserId;
      if (opponentUserId) {
        await storage.createNotification({
          userId: opponentUserId,
          type: "championship_split_retracted",
          title: "Championship Split Retracted",
          message: `The pot split proposal has been retracted`,
          leagueId,
        });
      }

      res.json(updated);
    } catch (error: any) {
      console.error("Retract championship split error:", error);
      res.status(500).json({ message: "Could not retract championship split" });
    }
  });

  // ==================== SUPER BOWL SQUARES ====================

  // Get all grids for current user (created by them or participated in)
  app.get("/api/squares/grids", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const myGrids = await storage.getSquaresGridsByCreator(userId);
      
      // Also find grids where user has purchased squares
      const allGrids = await db.select().from(squaresGrids);
      const participatedGrids: typeof allGrids = [];
      
      for (const grid of allGrids) {
        if (grid.creatorId === userId) continue;
        const userSquares = await storage.getSquaresByUser(grid.id, userId);
        if (userSquares.length > 0) {
          participatedGrids.push(grid);
        }
      }
      
      res.json({
        created: myGrids,
        participating: participatedGrids,
      });
    } catch (error: any) {
      console.error("Get squares grids error:", error);
      res.status(500).json({ message: "Could not get grids" });
    }
  });

  // Create a new squares grid
  app.post("/api/squares/grids", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      const schema = z.object({
        name: z.string().min(1).max(100),
        homeTeam: z.string().min(1).max(50),
        awayTeam: z.string().min(1).max(50),
        gameDate: z.string(),
        gridRows: z.number().min(2).max(10).default(10),
        gridCols: z.number().min(2).max(10).default(10),
        pricePerSquare: z.number().min(100), // cents, min $1
        maxPerPerson: z.number().min(1).max(100).nullable().optional(),
        assignmentType: z.enum(["player_pick", "random"]).default("player_pick"),
        entryDeadline: z.string().nullable().optional(),
        q1Payout: z.number().min(0).max(100).default(20),
        q2Payout: z.number().min(0).max(100).default(20),
        q3Payout: z.number().min(0).max(100).default(20),
        finalPayout: z.number().min(0).max(100).default(40),
        reverseEnabled: z.boolean().default(false),
        reversePercent: z.number().min(1).max(50).nullable().optional(),
      });
      
      const data = schema.parse(req.body);
      
      // Validate payouts sum to 100
      const payoutSum = data.q1Payout + data.q2Payout + data.q3Payout + data.finalPayout;
      if (payoutSum !== 100) {
        return res.status(400).json({ message: "Payout percentages must sum to 100%" });
      }
      
      // Create the grid
      const grid = await storage.createSquaresGrid({
        name: data.name,
        status: "open",
        creatorId: userId,
        homeTeam: data.homeTeam,
        awayTeam: data.awayTeam,
        gameDate: new Date(data.gameDate),
        gridRows: data.gridRows,
        gridCols: data.gridCols,
        pricePerSquare: data.pricePerSquare,
        maxPerPerson: data.maxPerPerson ?? null,
        platformFeePercent: SQUARES_FEE_PERCENT,
        assignmentType: data.assignmentType,
        entryDeadline: data.entryDeadline ? new Date(data.entryDeadline) : null,
        q1Payout: data.q1Payout,
        q2Payout: data.q2Payout,
        q3Payout: data.q3Payout,
        finalPayout: data.finalPayout,
        reverseEnabled: data.reverseEnabled,
        reversePercent: data.reverseEnabled ? data.reversePercent : null,
      });
      
      // Create empty squares based on grid dimensions
      const squaresToCreate = [];
      for (let row = 0; row < data.gridRows; row++) {
        for (let col = 0; col < data.gridCols; col++) {
          squaresToCreate.push({
            gridId: grid.id,
            row,
            col,
            userId: null,
            purchasedAt: null,
            stripePaymentId: null,
            homeNumber: null,
            awayNumber: null,
          });
        }
      }
      await storage.createSquares(squaresToCreate);
      
      res.json(grid);
    } catch (error: any) {
      console.error("Create squares grid error:", error);
      res.status(500).json({ message: "Could not create grid" });
    }
  });

  // Get a specific grid with all squares and stats
  app.get("/api/squares/grids/:id", async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      const allSquares = await storage.getSquaresByGrid(id);
      const payoutsList = await storage.getSquaresPayoutsByGrid(id);
      
      // Get user info for owned squares
      const squaresWithOwners = await Promise.all(allSquares.map(async (sq) => {
        let ownerName = null;
        let ownerInitials = null;
        if (sq.userId) {
          const [owner] = await db.select().from(users).where(eq(users.id, sq.userId));
          if (owner) {
            ownerName = owner.firstName || owner.lastName || owner.email || "Unknown";
            ownerInitials = ownerName.substring(0, 2).toUpperCase();
          }
        }
        return {
          id: sq.id,
          row: sq.row,
          col: sq.col,
          userId: sq.userId,
          ownerName,
          ownerInitials,
          homeNumber: sq.homeNumber,
          awayNumber: sq.awayNumber,
          purchasedAt: sq.purchasedAt,
        };
      }));
      
      // Stats
      const soldCount = allSquares.filter(s => s.userId).length;
      const availableCount = 100 - soldCount;
      const totalPot = soldCount * grid.pricePerSquare;
      const platformFee = Math.round(totalPot * (grid.platformFeePercent / 100));
      const prizePool = totalPot - platformFee;
      
      // User's squares
      const userSquares = userId ? allSquares.filter(s => s.userId === userId) : [];
      
      const uniqueUserIds = [...new Set(allSquares.filter(s => s.userId).map(s => s.userId!))];
      const participants: { userId: string; name: string }[] = [];
      for (const uid of uniqueUserIds) {
        const [u] = await db.select().from(users).where(eq(users.id, uid));
        if (u) {
          participants.push({ userId: u.id, name: u.firstName || u.lastName || u.email || "Unknown" });
        }
      }

      res.json({
        grid,
        squares: squaresWithOwners,
        payouts: payoutsList,
        stats: {
          sold: soldCount,
          available: availableCount,
          totalPot,
          platformFee,
          prizePool,
        },
        userSquares: userSquares.map(s => ({
          id: s.id,
          row: s.row,
          col: s.col,
          homeNumber: s.homeNumber,
          awayNumber: s.awayNumber,
        })),
        isCreator: userId === grid.creatorId,
        participants,
      });
    } catch (error: any) {
      console.error("Get squares grid error:", error);
      res.status(500).json({ message: "Could not get grid" });
    }
  });

  // Purchase squares
  app.post("/api/squares/grids/:id/purchase", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.status !== "open") {
        return res.status(400).json({ message: "Grid is not open for purchases" });
      }
      
      // Check entry deadline
      if (grid.entryDeadline && new Date() > grid.entryDeadline) {
        return res.status(400).json({ message: "Entry deadline has passed" });
      }
      
      const schema = z.object({
        // For player pick mode
        squares: z.array(z.object({
          row: z.number().min(0).max(9),
          col: z.number().min(0).max(9),
        })).optional(),
        // For random mode
        count: z.number().min(1).max(100).optional(),
      });
      
      const data = schema.parse(req.body);
      
      // Get user's current squares
      const userCurrentSquares = await storage.getSquaresByUser(id, userId);
      const userCurrentCount = userCurrentSquares.length;
      
      let squaresToPurchase: { row: number; col: number }[] = [];
      
      if (grid.assignmentType === "player_pick") {
        if (!data.squares || data.squares.length === 0) {
          return res.status(400).json({ message: "Please select squares to purchase" });
        }
        squaresToPurchase = data.squares;
      } else {
        // Random assignment
        if (!data.count || data.count < 1) {
          return res.status(400).json({ message: "Please specify how many squares to purchase" });
        }
        
        // Get available squares
        const allSquares = await storage.getSquaresByGrid(id);
        const availableSquares = allSquares.filter(s => !s.userId);
        
        if (data.count > availableSquares.length) {
          return res.status(400).json({ message: `Only ${availableSquares.length} squares available` });
        }
        
        // Randomly select squares
        const shuffled = availableSquares.sort(() => Math.random() - 0.5);
        squaresToPurchase = shuffled.slice(0, data.count).map(s => ({ row: s.row, col: s.col }));
      }
      
      // Check max per person
      if (grid.maxPerPerson) {
        const newTotal = userCurrentCount + squaresToPurchase.length;
        if (newTotal > grid.maxPerPerson) {
          const canBuy = grid.maxPerPerson - userCurrentCount;
          return res.status(400).json({ 
            message: `You can only buy ${canBuy} more square(s). Maximum ${grid.maxPerPerson} per person.` 
          });
        }
      }
      
      // Verify squares are available and update them
      const purchasedSquareIds: string[] = [];
      for (const sq of squaresToPurchase) {
        const existing = await storage.getSquareByPosition(id, sq.row, sq.col);
        if (!existing) {
          return res.status(400).json({ message: `Square at row ${sq.row}, col ${sq.col} not found` });
        }
        if (existing.userId) {
          return res.status(400).json({ message: `Square at row ${sq.row}, col ${sq.col} is already taken` });
        }
        
        await storage.updateSquare(existing.id, {
          userId,
          purchasedAt: new Date(),
        });
        purchasedSquareIds.push(existing.id);
      }
      
      // Deduct from wallet
      const totalCost = squaresToPurchase.length * grid.pricePerSquare;
      const walletBalance = await storage.getWalletBalance(userId);
      
      if (walletBalance < totalCost) {
        // Rollback purchases
        for (const sqId of purchasedSquareIds) {
          await storage.updateSquare(sqId, {
            userId: null,
            purchasedAt: null,
          });
        }
        return res.status(400).json({ 
          message: `Insufficient wallet balance. You need ${formatCurrency(totalCost, "USD")} but have ${formatCurrency(walletBalance, "USD")}` 
        });
      }
      
      const newBalance = await storage.updateWalletBalance(userId, -totalCost);
      await storage.createWalletTransaction({
        userId,
        type: "squares_purchase",
        amount: -totalCost,
        balanceAfter: newBalance,
        description: `Purchased ${squaresToPurchase.length} square(s) in "${grid.name}"`,
      });
      
      // Check if grid is now full
      const allSquares = await storage.getSquaresByGrid(id);
      const soldCount = allSquares.filter(s => s.userId).length;
      
      res.json({
        message: `Successfully purchased ${squaresToPurchase.length} square(s)`,
        purchasedCount: squaresToPurchase.length,
        totalCost,
        gridFull: soldCount === 100,
      });
    } catch (error: any) {
      console.error("Purchase squares error:", error);
      res.status(500).json({ message: "Could not purchase squares" });
    }
  });

  // Purchase squares via Stripe checkout (card payment)
  app.post("/api/squares/grids/:id/checkout", isAuthenticated, async (req: any, res) => {
    try {
      const stripe = await getUncachableStripeClient();
      if (!stripe) {
        return res.status(500).json({ message: "Payment service not configured" });
      }
      
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.status !== "open") {
        return res.status(400).json({ message: "Grid is not open for purchases" });
      }
      
      if (grid.entryDeadline && new Date() > grid.entryDeadline) {
        return res.status(400).json({ message: "Entry deadline has passed" });
      }
      
      const schema = z.object({
        squares: z.array(z.object({
          row: z.number().min(0).max(9),
          col: z.number().min(0).max(9),
        })).optional(),
        randomCount: z.number().min(1).max(100).optional(),
      });
      
      const data = schema.parse(req.body);
      
      let squaresToPurchase: { row: number; col: number }[] = [];
      
      if (grid.assignmentType === "player_pick" && data.squares) {
        for (const pos of data.squares) {
          const existingSquare = await storage.getSquareByPosition(id, pos.row, pos.col);
          if (existingSquare?.userId) {
            return res.status(400).json({ message: `Square (${pos.row}, ${pos.col}) is already purchased` });
          }
        }
        squaresToPurchase = data.squares;
      } else if (data.randomCount) {
        const allSquares = await storage.getSquaresByGrid(id);
        const available = allSquares.filter(s => !s.userId);
        
        if (available.length < data.randomCount) {
          return res.status(400).json({ message: `Only ${available.length} squares available` });
        }
        
        const shuffled = available.sort(() => Math.random() - 0.5);
        squaresToPurchase = shuffled.slice(0, data.randomCount).map(s => ({ row: s.row, col: s.col }));
      } else {
        return res.status(400).json({ message: "Must specify squares or randomCount" });
      }
      
      if (grid.maxPerPerson) {
        const currentOwned = await storage.getSquaresByUser(id, userId);
        if (currentOwned.length + squaresToPurchase.length > grid.maxPerPerson) {
          return res.status(400).json({ 
            message: `Maximum ${grid.maxPerPerson} squares per person. You already own ${currentOwned.length}.` 
          });
        }
      }
      
      const totalCost = squaresToPurchase.length * grid.pricePerSquare;
      
      const baseUrl = req.headers.origin || `https://${req.headers.host}`;
      
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `${grid.name} - Super Bowl Squares`,
                description: `${squaresToPurchase.length} square(s) @ ${formatCurrency(grid.pricePerSquare, "USD")} each`,
              },
              unit_amount: totalCost,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${baseUrl}/squares/${id}?payment=success`,
        cancel_url: `${baseUrl}/squares/${id}?payment=cancelled`,
        metadata: {
          type: "squares_purchase",
          gridId: id,
          userId: userId,
          squares: JSON.stringify(squaresToPurchase),
        },
      });
      
      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Squares checkout error:", error);
      res.status(500).json({ message: "Could not create checkout session" });
    }
  });

  // Shrink grid to fit only purchased squares (commissioner only)
  app.post("/api/squares/grids/:id/shrink", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.creatorId !== userId) {
        return res.status(403).json({ message: "Only the grid creator can shrink the grid" });
      }
      
      if (grid.numbersAssignedAt) {
        return res.status(400).json({ message: "Cannot shrink after numbers are assigned" });
      }
      
      if (grid.status !== "open") {
        return res.status(400).json({ message: "Grid must be open to shrink" });
      }
      
      // Get all squares and find purchased ones
      const allSquares = await storage.getSquaresByGrid(id);
      const purchasedSquares = allSquares.filter(sq => sq.userId !== null);
      
      if (purchasedSquares.length === 0) {
        return res.status(400).json({ message: "No squares have been purchased yet" });
      }
      
      // Calculate optimal grid dimensions for the purchased count
      const count = purchasedSquares.length;
      let newRows: number, newCols: number;
      
      // Find optimal dimensions (prefer square-ish grids)
      if (count <= 4) {
        newRows = 2; newCols = 2;
      } else if (count <= 6) {
        newRows = 2; newCols = 3;
      } else if (count <= 9) {
        newRows = 3; newCols = 3;
      } else if (count <= 12) {
        newRows = 3; newCols = 4;
      } else if (count <= 16) {
        newRows = 4; newCols = 4;
      } else if (count <= 20) {
        newRows = 4; newCols = 5;
      } else if (count <= 25) {
        newRows = 5; newCols = 5;
      } else if (count <= 30) {
        newRows = 5; newCols = 6;
      } else if (count <= 36) {
        newRows = 6; newCols = 6;
      } else if (count <= 42) {
        newRows = 6; newCols = 7;
      } else if (count <= 49) {
        newRows = 7; newCols = 7;
      } else if (count <= 56) {
        newRows = 7; newCols = 8;
      } else if (count <= 64) {
        newRows = 8; newCols = 8;
      } else if (count <= 72) {
        newRows = 8; newCols = 9;
      } else if (count <= 81) {
        newRows = 9; newCols = 9;
      } else if (count <= 90) {
        newRows = 9; newCols = 10;
      } else {
        newRows = 10; newCols = 10;
      }
      
      // Ensure we have enough cells
      const totalCells = newRows * newCols;
      if (totalCells < count) {
        newRows = 10; newCols = 10; // fallback to max
      }
      
      // Delete all empty squares
      const emptySquares = allSquares.filter(sq => sq.userId === null);
      for (const sq of emptySquares) {
        await storage.deleteSquare(sq.id);
      }
      
      // Reassign row/col positions for purchased squares
      let index = 0;
      for (const sq of purchasedSquares) {
        const newRow = Math.floor(index / newCols);
        const newCol = index % newCols;
        await storage.updateSquare(sq.id, { row: newRow, col: newCol });
        index++;
      }
      
      // Create additional empty squares if needed to fill the grid
      const remainingSlots = totalCells - count;
      for (let i = 0; i < remainingSlots; i++) {
        const slotIndex = count + i;
        const row = Math.floor(slotIndex / newCols);
        const col = slotIndex % newCols;
        await storage.createSquares([{
          gridId: id,
          row,
          col,
          userId: null,
          purchasedAt: null,
          stripePaymentId: null,
          homeNumber: null,
          awayNumber: null,
        }]);
      }
      
      // Update grid dimensions
      await storage.updateSquaresGrid(id, {
        gridRows: newRows,
        gridCols: newCols,
      });
      
      res.json({
        message: `Grid shrunk to ${newRows}×${newCols} (${totalCells} squares)`,
        newRows,
        newCols,
        purchasedCount: count,
        totalSquares: totalCells,
      });
    } catch (error: any) {
      console.error("Shrink grid error:", error);
      res.status(500).json({ message: "Could not shrink grid" });
    }
  });

  // Helper function to auto-shrink grid
  async function autoShrinkGrid(gridId: string): Promise<{ newRows: number; newCols: number } | null> {
    const allSquares = await storage.getSquaresByGrid(gridId);
    const purchasedSquares = allSquares.filter(sq => sq.userId !== null);
    const emptySquares = allSquares.filter(sq => sq.userId === null);
    
    // Only shrink if there are empty squares and at least some purchased
    if (emptySquares.length === 0 || purchasedSquares.length === 0) {
      const grid = await storage.getSquaresGrid(gridId);
      return { newRows: grid?.gridRows || 10, newCols: grid?.gridCols || 10 };
    }
    
    const count = purchasedSquares.length;
    let newRows: number, newCols: number;
    
    // Find optimal dimensions (prefer square-ish grids)
    if (count <= 4) { newRows = 2; newCols = 2; }
    else if (count <= 6) { newRows = 2; newCols = 3; }
    else if (count <= 9) { newRows = 3; newCols = 3; }
    else if (count <= 12) { newRows = 3; newCols = 4; }
    else if (count <= 16) { newRows = 4; newCols = 4; }
    else if (count <= 20) { newRows = 4; newCols = 5; }
    else if (count <= 25) { newRows = 5; newCols = 5; }
    else if (count <= 30) { newRows = 5; newCols = 6; }
    else if (count <= 36) { newRows = 6; newCols = 6; }
    else if (count <= 42) { newRows = 6; newCols = 7; }
    else if (count <= 49) { newRows = 7; newCols = 7; }
    else if (count <= 56) { newRows = 7; newCols = 8; }
    else if (count <= 64) { newRows = 8; newCols = 8; }
    else if (count <= 72) { newRows = 8; newCols = 9; }
    else if (count <= 81) { newRows = 9; newCols = 9; }
    else if (count <= 90) { newRows = 9; newCols = 10; }
    else { newRows = 10; newCols = 10; }
    
    const totalCells = newRows * newCols;
    if (totalCells < count) { newRows = 10; newCols = 10; }
    
    // Delete empty squares
    for (const sq of emptySquares) {
      await storage.deleteSquare(sq.id);
    }
    
    // Reassign positions for purchased squares
    let index = 0;
    for (const sq of purchasedSquares) {
      const row = Math.floor(index / newCols);
      const col = index % newCols;
      await storage.updateSquare(sq.id, { row, col });
      index++;
    }
    
    // Create additional empty squares if needed
    const remainingSlots = totalCells - count;
    for (let i = 0; i < remainingSlots; i++) {
      const slotIndex = count + i;
      const row = Math.floor(slotIndex / newCols);
      const col = slotIndex % newCols;
      await storage.createSquares([{
        gridId,
        row,
        col,
        userId: null,
        purchasedAt: null,
        stripePaymentId: null,
        homeNumber: null,
        awayNumber: null,
      }]);
    }
    
    // Update grid dimensions
    await storage.updateSquaresGrid(gridId, { gridRows: newRows, gridCols: newCols });
    
    console.log(`[Squares] Auto-shrunk grid ${gridId} to ${newRows}×${newCols}`);
    return { newRows, newCols };
  }

  app.post("/api/squares/grids/:id/batch-assign", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.creatorId !== userId) {
        return res.status(403).json({ message: "Only the grid creator can batch assign squares" });
      }
      
      if (grid.status !== "open") {
        return res.status(400).json({ message: "Grid must be open to assign squares" });
      }
      
      const schema = z.object({
        targetUserId: z.string().min(1),
        count: z.number().min(1).max(10),
      });
      
      const data = schema.parse(req.body);
      
      const [targetUser] = await db.select().from(users).where(eq(users.id, data.targetUserId));
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const allSquares = await storage.getSquaresByGrid(id);
      const availableSquares = allSquares.filter(s => !s.userId);
      
      if (data.count > availableSquares.length) {
        return res.status(400).json({ message: `Only ${availableSquares.length} empty squares available` });
      }
      
      const shuffled = availableSquares.sort(() => Math.random() - 0.5);
      const selected = shuffled.slice(0, data.count);
      
      for (const sq of selected) {
        await storage.updateSquare(sq.id, {
          userId: data.targetUserId,
          purchasedAt: new Date(),
        });
      }
      
      const targetName = targetUser.firstName || targetUser.lastName || targetUser.email || "Unknown";
      
      res.json({
        message: `Assigned ${data.count} squares to ${targetName}`,
        assignedCount: data.count,
        targetName,
      });
    } catch (error: any) {
      console.error("Batch assign squares error:", error);
      res.status(500).json({ message: "Could not batch assign squares" });
    }
  });

  // Assign numbers (commissioner only, when grid is full or deadline passed)
  app.post("/api/squares/grids/:id/assign-numbers", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.creatorId !== userId) {
        return res.status(403).json({ message: "Only the grid creator can assign numbers" });
      }
      
      if (grid.numbersAssignedAt) {
        return res.status(400).json({ message: "Numbers have already been assigned" });
      }
      
      if (grid.status !== "open") {
        return res.status(400).json({ message: "Grid must be open to assign numbers" });
      }
      
      // Auto-shrink the grid before assigning numbers
      const shrinkResult = await autoShrinkGrid(id);
      const gridRows = shrinkResult?.newRows || grid.gridRows || 10;
      const gridCols = shrinkResult?.newCols || grid.gridCols || 10;
      
      // Generate random shuffled arrays based on grid dimensions
      const shuffleArray = (arr: number[]) => {
        const shuffled = [...arr];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
      };
      
      // Generate numbers 0 to (size-1) for each dimension
      const homeNumbers = shuffleArray(Array.from({ length: gridRows }, (_, i) => i % 10));
      const awayNumbers = shuffleArray(Array.from({ length: gridCols }, (_, i) => i % 10));
      
      // Update grid with numbers
      await storage.updateSquaresGrid(id, {
        homeNumbers,
        awayNumbers,
        numbersAssignedAt: new Date(),
        status: "locked",
      });
      
      // Update each square with its assigned numbers
      const allSquares = await storage.getSquaresByGrid(id);
      for (const sq of allSquares) {
        await storage.updateSquare(sq.id, {
          homeNumber: homeNumbers[sq.row],
          awayNumber: awayNumbers[sq.col],
        });
      }
      
      res.json({
        message: "Numbers assigned successfully",
        homeNumbers,
        awayNumbers,
      });
    } catch (error: any) {
      console.error("Assign numbers error:", error);
      res.status(500).json({ message: "Could not assign numbers" });
    }
  });

  // Update game score (commissioner only or automated)
  app.post("/api/squares/grids/:id/update-score", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.creatorId !== userId) {
        return res.status(403).json({ message: "Only the grid creator can update scores" });
      }
      
      if (!grid.numbersAssignedAt) {
        return res.status(400).json({ message: "Numbers must be assigned before updating scores" });
      }
      
      const schema = z.object({
        quarter: z.enum(["q1", "q2", "q3", "final"]),
        homeScore: z.number().min(0),
        awayScore: z.number().min(0),
      });
      
      const data = schema.parse(req.body);
      
      // Update grid status to live if not already
      if (grid.status === "locked") {
        await storage.updateSquaresGrid(id, { status: "live" });
      }
      
      // Update the score
      const scoreUpdate: Partial<typeof grid> = {};
      switch (data.quarter) {
        case "q1":
          scoreUpdate.q1HomeScore = data.homeScore;
          scoreUpdate.q1AwayScore = data.awayScore;
          break;
        case "q2":
          scoreUpdate.q2HomeScore = data.homeScore;
          scoreUpdate.q2AwayScore = data.awayScore;
          break;
        case "q3":
          scoreUpdate.q3HomeScore = data.homeScore;
          scoreUpdate.q3AwayScore = data.awayScore;
          break;
        case "final":
          scoreUpdate.finalHomeScore = data.homeScore;
          scoreUpdate.finalAwayScore = data.awayScore;
          break;
      }
      
      await storage.updateSquaresGrid(id, scoreUpdate);
      
      // Find the winning square
      const homeDigit = data.homeScore % 10;
      const awayDigit = data.awayScore % 10;
      
      // Find which row/col corresponds to these digits
      const homeNumbers = grid.homeNumbers as number[];
      const awayNumbers = grid.awayNumbers as number[];
      
      const winningRow = homeNumbers.indexOf(homeDigit);
      const winningCol = awayNumbers.indexOf(awayDigit);
      
      const winningSquare = await storage.getSquareByPosition(id, winningRow, winningCol);
      
      // Calculate prize pool and quarter payout
      const allSquares = await storage.getSquaresByGrid(id);
      const soldCount = allSquares.filter(s => s.userId).length;
      const totalPot = soldCount * grid.pricePerSquare;
      const prizePool = Math.round(totalPot * (1 - grid.platformFeePercent / 100));
      
      let quarterPercent = 0;
      switch (data.quarter) {
        case "q1": quarterPercent = grid.q1Payout; break;
        case "q2": quarterPercent = grid.q2Payout; break;
        case "q3": quarterPercent = grid.q3Payout; break;
        case "final": quarterPercent = grid.finalPayout; break;
      }
      
      let normalPayout = Math.round(prizePool * (quarterPercent / 100));
      let reversePayout = 0;
      
      if (grid.reverseEnabled && grid.reversePercent) {
        const reverseShare = grid.reversePercent / 100;
        reversePayout = Math.round(normalPayout * reverseShare);
        normalPayout = normalPayout - reversePayout;
      }
      
      // Create normal payout
      if (winningSquare?.userId) {
        await storage.createSquaresPayout({
          gridId: id,
          quarter: data.quarter as Quarter,
          isReverse: false,
          winningRow,
          winningCol,
          homeScore: data.homeScore,
          awayScore: data.awayScore,
          userId: winningSquare.userId,
          amount: normalPayout,
          status: "pending",
        });
        
        // Add to wallet
        const winnerNewBalance = await storage.updateWalletBalance(winningSquare.userId, normalPayout);
        await storage.createWalletTransaction({
          userId: winningSquare.userId,
          type: "squares_winnings",
          amount: normalPayout,
          balanceAfter: winnerNewBalance,
          description: `${data.quarter.toUpperCase()} winner in "${grid.name}" (${data.homeScore}-${data.awayScore})`,
        });
        
        // Notify winner
        await storage.createNotification({
          userId: winningSquare.userId,
          type: "squares_winner",
          title: "You Won!",
          message: `You won ${formatCurrency(normalPayout, "USD")} for ${data.quarter.toUpperCase()} in "${grid.name}"!`,
        });
      }
      
      // Create reverse payout if enabled
      if (grid.reverseEnabled && reversePayout > 0) {
        const reverseRow = homeNumbers.indexOf(awayDigit);
        const reverseCol = awayNumbers.indexOf(homeDigit);
        const reverseSquare = await storage.getSquareByPosition(id, reverseRow, reverseCol);
        
        if (reverseSquare?.userId) {
          await storage.createSquaresPayout({
            gridId: id,
            quarter: data.quarter as Quarter,
            isReverse: true,
            winningRow: reverseRow,
            winningCol: reverseCol,
            homeScore: data.homeScore,
            awayScore: data.awayScore,
            userId: reverseSquare.userId,
            amount: reversePayout,
            status: "pending",
          });
          
          const reverseNewBalance = await storage.updateWalletBalance(reverseSquare.userId, reversePayout);
          await storage.createWalletTransaction({
            userId: reverseSquare.userId,
            type: "squares_winnings",
            amount: reversePayout,
            balanceAfter: reverseNewBalance,
            description: `${data.quarter.toUpperCase()} reverse winner in "${grid.name}" (${data.homeScore}-${data.awayScore})`,
          });
          
          await storage.createNotification({
            userId: reverseSquare.userId,
            type: "squares_winner",
            title: "Reverse Winner!",
            message: `You won ${formatCurrency(reversePayout, "USD")} for ${data.quarter.toUpperCase()} reverse in "${grid.name}"!`,
          });
        }
      }
      
      // Mark grid as completed if this is the final score
      if (data.quarter === "final") {
        await storage.updateSquaresGrid(id, { 
          status: "completed",
          completedAt: new Date(),
        });
      }

      // T024: Notify all participants about quarter-end score update
      try {
        const participantUserIds = new Set(allSquares.filter(s => s.userId).map(s => s.userId!));
        const quarterLabel = data.quarter === "final" ? "Final" : data.quarter.toUpperCase();
        const winnerUserId = winningSquare?.userId;
        for (const uid of participantUserIds) {
          if (uid === winnerUserId) continue;
          await storage.createNotification({
            userId: uid,
            type: "squares_quarter_update",
            title: `${quarterLabel} Score Update`,
            message: `${grid.homeTeam} ${data.homeScore} - ${grid.awayTeam} ${data.awayScore} at ${quarterLabel} in "${grid.name}". Check your squares!`,
          });
        }
      } catch (notifError) {
        console.error("Quarter-end notification error:", notifError);
      }
      
      res.json({
        message: `Score updated for ${data.quarter.toUpperCase()}`,
        winningSquare: winningSquare ? { row: winningRow, col: winningCol, userId: winningSquare.userId } : null,
        normalPayout,
        reversePayout: grid.reverseEnabled ? reversePayout : undefined,
      });
    } catch (error: any) {
      console.error("Update score error:", error);
      res.status(500).json({ message: "Could not update score" });
    }
  });

  // Get payout presets
  app.get("/api/squares/payout-presets", (req, res) => {
    res.json(PAYOUT_PRESETS);
  });

  // Cancel grid (commissioner only, with refunds)
  app.post("/api/squares/grids/:id/cancel", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      
      const grid = await storage.getSquaresGrid(id);
      if (!grid) {
        return res.status(404).json({ message: "Grid not found" });
      }
      
      if (grid.creatorId !== userId) {
        return res.status(403).json({ message: "Only the grid creator can cancel" });
      }
      
      if (grid.status === "completed" || grid.status === "cancelled") {
        return res.status(400).json({ message: "Grid cannot be cancelled" });
      }
      
      // Refund all purchased squares
      const allSquares = await storage.getSquaresByGrid(id);
      const purchasedSquares = allSquares.filter(s => s.userId);
      
      for (const sq of purchasedSquares) {
        const refundBalance = await storage.updateWalletBalance(sq.userId!, grid.pricePerSquare);
        await storage.createWalletTransaction({
          userId: sq.userId!,
          type: "squares_refund",
          amount: grid.pricePerSquare,
          balanceAfter: refundBalance,
          description: `Refund for cancelled grid "${grid.name}"`,
        });
        
        await storage.createNotification({
          userId: sq.userId!,
          type: "squares_cancelled",
          title: "Grid Cancelled",
          message: `The Super Bowl Squares grid "${grid.name}" was cancelled. You've been refunded ${formatCurrency(grid.pricePerSquare, "USD")} per square.`,
        });
      }
      
      await storage.updateSquaresGrid(id, { status: "cancelled" });
      
      res.json({ 
        message: "Grid cancelled and refunds issued",
        refundedCount: purchasedSquares.length,
      });
    } catch (error: any) {
      console.error("Cancel grid error:", error);
      res.status(500).json({ message: "Could not cancel grid" });
    }
  });

  // ==================== PLAYOFF PROBABILITY MACHINE ====================
  
  // Run simulation for a league
  app.post("/api/leagues/:leagueId/simulate", isAuthenticated, async (req: any, res) => {
    try {
      const { leagueId } = req.params;
      const userId = req.user.claims.sub;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      // Only commissioner or co-commissioners can run simulations
      const isCommissioner = league.commissionerId === userId;
      const isCoCommissioner = (league.coCommissionerIds as string[])?.includes(userId);
      const members = await storage.getMembersByLeague(leagueId);
      const isMember = members.some(m => m.userId === userId);
      
      if (!isCommissioner && !isCoCommissioner && !isMember) {
        return res.status(403).json({ message: "Only league members can run simulations" });
      }
      
      const simulationId = await runPlayoffSimulation(leagueId, league.sleeperId);
      
      res.json({ simulationId });
    } catch (error: any) {
      console.error("Simulation error:", error);
      res.status(500).json({ message: "Could not run simulation" });
    }
  });
  
  app.post("/api/leagues/:leagueId/simulate-whatif", isAuthenticated, async (req: any, res) => {
    try {
      const { leagueId } = req.params;
      const { lockedResults } = req.body;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      const { runWhatIfSimulation } = await import("./simulation");
      const result = await runWhatIfSimulation(leagueId, league.sleeperId, lockedResults || []);
      
      res.json(result);
    } catch (error: any) {
      console.error("What-if simulation error:", error);
      res.status(500).json({ message: "Could not run what-if simulation" });
    }
  });

  // Get latest simulation results
  app.get("/api/leagues/:leagueId/probabilities", async (req, res) => {
    try {
      const { leagueId } = req.params;
      
      const simulation = await storage.getLatestSimulation(leagueId);
      if (!simulation) {
        return res.json({ simulation: null, probabilities: [] });
      }
      
      const probabilities = await storage.getTeamProbabilitiesBySimulation(simulation.id);
      
      res.json({ simulation, probabilities });
    } catch (error: any) {
      console.error("Get probabilities error:", error);
      res.status(500).json({ message: "Could not fetch probabilities" });
    }
  });
  
  // Get team detail for a specific roster
  app.get("/api/leagues/:leagueId/probabilities/:rosterId", async (req, res) => {
    try {
      const { leagueId, rosterId } = req.params;
      
      const simulation = await storage.getLatestSimulation(leagueId);
      if (!simulation) {
        return res.status(404).json({ message: "No simulation found" });
      }
      
      const probability = await storage.getTeamProbability(simulation.id, parseInt(rosterId));
      if (!probability) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      res.json({ simulation, probability });
    } catch (error: any) {
      console.error("Get team probability error:", error);
      res.status(500).json({ message: "Could not fetch team probability" });
    }
  });
  
  // Get current NFL week
  app.get("/api/nfl/state", async (req, res) => {
    try {
      const state = await fetchNflState();
      res.json(state);
    } catch (error: any) {
      console.error("Get NFL state error:", error);
      res.status(500).json({ message: "Could not fetch NFL state" });
    }
  });

  // ========== DRAFT LOTTERY ROUTES ==========
  
  const createLotterySchema = z.object({
    season: z.number().int(),
    method: z.enum(DRAFT_LOTTERY_METHODS),
    roundFormat: z.enum(ROUND_FORMATS).optional().default("snake"),
    totalRounds: z.number().int().min(1).max(10).optional().default(4),
    settings: z.object({
      balls: z.array(z.object({ teamId: z.string(), count: z.number() })).optional(),
      luck: z.array(z.object({ teamId: z.string(), value: z.number() })).optional(),
      speed: z.enum(["normal", "fast", "faster", "fastest"]).optional(),
      participants: z.array(z.string()).optional(),
    }).optional(),
  });
  
  app.post("/api/leagues/:leagueId/lotteries", isAuthenticated, async (req, res) => {
    try {
      const { leagueId } = req.params;
      const userId = (req as any).user?.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can create lotteries" });
      }
      
      const parsed = createLotterySchema.parse(req.body);
      
      const existing = await storage.getDraftLotteryByLeagueSeason(leagueId, parsed.season);
      if (existing) {
        return res.status(400).json({ message: "Lottery already exists for this season" });
      }
      
      const lottery = await storage.createDraftLottery({
        leagueId,
        season: parsed.season,
        method: parsed.method,
        roundFormat: parsed.roundFormat,
        totalRounds: parsed.totalRounds,
        status: "pending",
        settings: parsed.settings || {},
      });
      
      res.json(lottery);
    } catch (error: any) {
      console.error("Create lottery error:", error);
      res.status(500).json({ message: "Could not create lottery" });
    }
  });
  
  app.get("/api/leagues/:leagueId/lotteries", async (req, res) => {
    try {
      const { leagueId } = req.params;
      const lotteries = await storage.getDraftLotteriesByLeague(leagueId);
      res.json(lotteries);
    } catch (error: any) {
      console.error("Get lotteries error:", error);
      res.status(500).json({ message: "Could not fetch lotteries" });
    }
  });
  
  app.get("/api/leagues/:leagueId/lotteries/:lotteryId", async (req, res) => {
    try {
      const { lotteryId } = req.params;
      const lottery = await storage.getDraftLottery(lotteryId);
      if (!lottery) {
        return res.status(404).json({ message: "Lottery not found" });
      }
      
      const picks = await storage.getDraftPicksByLottery(lotteryId);
      res.json({ lottery, picks });
    } catch (error: any) {
      console.error("Get lottery error:", error);
      res.status(500).json({ message: "Could not fetch lottery" });
    }
  });
  
  app.post("/api/leagues/:leagueId/lotteries/:lotteryId/run", isAuthenticated, async (req, res) => {
    try {
      const { leagueId, lotteryId } = req.params;
      const userId = (req as any).user?.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can run the lottery" });
      }
      
      const lottery = await storage.getDraftLottery(lotteryId);
      if (!lottery) {
        return res.status(404).json({ message: "Lottery not found" });
      }
      
      if (lottery.status === "completed") {
        return res.status(400).json({ message: "Lottery has already been run" });
      }
      
      const memberList = await storage.getMembersByLeague(leagueId);
      
      const rosters = await fetchSleeperRosters(league.sleeperId);
      
      const teams: TeamStanding[] = memberList.map((member, idx) => {
        const rosterInfo = rosters.find((r: any) => r.owner_id === member.sleeperId);
        return {
          teamId: member.id,
          teamName: member.displayName,
          rosterId: idx + 1,
          standingPosition: rosterInfo?.settings?.wins || 0,
          maxPointsFor: rosterInfo?.settings?.ppts ? rosterInfo.settings.ppts / 100 : 0,
          avatar: member.avatarUrl,
        };
      });
      
      const result = runLottery(lottery.method as DraftLotteryMethod, teams, lottery);
      
      await storage.createDraftPicks(result.picks);
      
      const updatedLottery = await storage.updateDraftLottery(lotteryId, {
        status: "completed",
        results: result.picks.filter(p => p.round === 1).map((p, idx) => ({
          pick: idx + 1,
          round: 1,
          pickInRound: idx + 1,
          originalOwnerId: p.originalOwnerId,
          currentOwnerId: p.currentOwnerId,
          teamName: p.teamName,
          reason: p.reason,
        })),
        raceReplay: result.raceReplay || null,
        executedAt: new Date(),
      });
      
      res.json({ lottery: updatedLottery, picks: result.picks, raceReplay: result.raceReplay });
    } catch (error: any) {
      console.error("Run lottery error:", error);
      res.status(500).json({ message: "Could not run lottery" });
    }
  });
  
  app.put("/api/leagues/:leagueId/lotteries/:lotteryId", isAuthenticated, async (req, res) => {
    try {
      const { leagueId, lotteryId } = req.params;
      const userId = (req as any).user?.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can update lotteries" });
      }
      
      const lottery = await storage.getDraftLottery(lotteryId);
      if (!lottery) {
        return res.status(404).json({ message: "Lottery not found" });
      }
      
      if (lottery.status === "completed") {
        return res.status(400).json({ message: "Cannot update completed lottery" });
      }
      
      const updateSchema = z.object({
        method: z.enum(DRAFT_LOTTERY_METHODS).optional(),
        roundFormat: z.enum(ROUND_FORMATS).optional(),
        totalRounds: z.number().int().min(1).max(10).optional(),
        settings: z.object({
          balls: z.array(z.object({ teamId: z.string(), count: z.number() })).optional(),
          luck: z.array(z.object({ teamId: z.string(), value: z.number() })).optional(),
          speed: z.enum(["normal", "fast", "faster", "fastest"]).optional(),
          participants: z.array(z.string()).optional(),
        }).optional(),
      });
      
      const parsed = updateSchema.parse(req.body);
      const updated = await storage.updateDraftLottery(lotteryId, parsed as any);
      
      res.json(updated);
    } catch (error: any) {
      console.error("Update lottery error:", error);
      res.status(500).json({ message: "Could not update lottery" });
    }
  });
  
  app.delete("/api/leagues/:leagueId/lotteries/:lotteryId", isAuthenticated, async (req, res) => {
    try {
      const { leagueId, lotteryId } = req.params;
      const userId = (req as any).user?.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can delete lotteries" });
      }
      
      await storage.deleteDraftLottery(lotteryId);
      res.json({ message: "Lottery deleted" });
    } catch (error: any) {
      console.error("Delete lottery error:", error);
      res.status(500).json({ message: "Could not delete lottery" });
    }
  });
  
  app.put("/api/leagues/:leagueId/lotteries/:lotteryId/picks/:pickId/trade", isAuthenticated, async (req, res) => {
    try {
      const { leagueId, lotteryId, pickId } = req.params;
      const userId = (req as any).user?.id;
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      if (league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can record trades" });
      }
      
      const tradeSchema = z.object({
        newOwnerId: z.string(),
        newOwnerName: z.string(),
      });
      
      const { newOwnerId, newOwnerName } = tradeSchema.parse(req.body);
      
      const updated = await storage.updateDraftPick(pickId, {
        currentOwnerId: newOwnerId,
        wasTradedAway: true,
        tradedAt: new Date(),
      });
      
      res.json(updated);
    } catch (error: any) {
      console.error("Trade pick error:", error);
      res.status(500).json({ message: "Could not record trade" });
    }
  });

  // Start trade enforcement background jobs
  startTradeEnforcementJobs();

  // =============================================
  // LOTTERY EVENTS ROUTES (Public Draft Randomizer)
  // =============================================

  // Generate a unique share code
  function generateShareCode(): string {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  // Create a new lottery event (works for both authenticated and guest users)
  app.post("/api/lottery-events", async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub || null;
      const userName = req.user?.claims?.name || 'Guest';
      const { name, mode, scheduledAt, autoStart, sleeperLeagueId, teams } = req.body;

      if (!name || !mode) {
        return res.status(400).json({ message: "Name and mode are required" });
      }

      // Generate unique share code
      let shareCode = generateShareCode();
      let existing = await storage.getLotteryEventByShareCode(shareCode);
      while (existing) {
        shareCode = generateShareCode();
        existing = await storage.getLotteryEventByShareCode(shareCode);
      }

      const event = await storage.createLotteryEvent({
        shareCode,
        name,
        mode,
        status: scheduledAt ? 'scheduled' : 'draft',
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        autoStart: autoStart ?? true,
        sleeperLeagueId,
        createdByUserId: userId,
        createdByName: userName,
      });

      // Create teams if provided
      if (teams && Array.isArray(teams)) {
        for (let i = 0; i < teams.length; i++) {
          const team = teams[i];
          await storage.createLotteryEventTeam({
            eventId: event.id,
            teamName: team.teamName || team.name,
            sleeperRosterId: team.sleeperRosterId,
            sleeperOwnerId: team.sleeperOwnerId,
            sleeperDisplayName: team.sleeperDisplayName,
            sleeperAvatarUrl: team.sleeperAvatarUrl,
            weight: team.weight || 1,
            displayOrder: i,
          });
        }
      }

      res.json(event);
    } catch (error: any) {
      console.error('Error creating lottery event:', error);
      res.status(500).json({ message: "Failed to create lottery event" });
    }
  });

  // Get lottery event by share code (public)
  app.get("/api/lottery-events/code/:shareCode", async (req, res) => {
    try {
      const event = await storage.getLotteryEventByShareCode(req.params.shareCode);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const teams = await storage.getLotteryEventTeams(event.id);
      const viewers = await storage.getLotteryEventViewers(event.id);

      res.json({ event, teams, viewers });
    } catch (error: any) {
      console.error('Error fetching lottery event:', error);
      res.status(500).json({ message: "Failed to fetch lottery event" });
    }
  });

  // Get lottery event by ID
  app.get("/api/lottery-events/:id", async (req, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const teams = await storage.getLotteryEventTeams(event.id);
      const viewers = await storage.getLotteryEventViewers(event.id);

      res.json({ event, teams, viewers });
    } catch (error: any) {
      console.error('Error fetching lottery event:', error);
      res.status(500).json({ message: "Failed to fetch lottery event" });
    }
  });

  // Update lottery event teams
  app.put("/api/lottery-events/:id/teams", async (req, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const { teams } = req.body;
      if (!teams || !Array.isArray(teams)) {
        return res.status(400).json({ message: "Teams array is required" });
      }

      // Delete existing teams and recreate
      await storage.deleteAllTeamsForEvent(event.id);

      for (let i = 0; i < teams.length; i++) {
        const team = teams[i];
        await storage.createLotteryEventTeam({
          eventId: event.id,
          teamName: team.teamName || team.name,
          sleeperRosterId: team.sleeperRosterId,
          sleeperOwnerId: team.sleeperOwnerId,
          sleeperDisplayName: team.sleeperDisplayName,
          sleeperAvatarUrl: team.sleeperAvatarUrl,
          weight: team.weight || 1,
          displayOrder: i,
        });
      }

      const updatedTeams = await storage.getLotteryEventTeams(event.id);
      res.json({ teams: updatedTeams });
    } catch (error: any) {
      console.error('Error updating lottery event teams:', error);
      res.status(500).json({ message: "Failed to update teams" });
    }
  });

  // Start a lottery event (commissioner only)
  app.post("/api/lottery-events/:id/start", async (req: any, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      // Check if user is the commissioner
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ message: "Authentication required to start event" });
      }
      if (event.createdByUserId && event.createdByUserId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can start this event" });
      }

      if (event.status === 'completed') {
        return res.status(400).json({ message: "Event has already completed" });
      }

      // Generate seed for deterministic randomness
      const seed = Math.random().toString(36).substring(2, 15);

      const updated = await storage.updateLotteryEvent(event.id, {
        status: 'live',
        startedAt: new Date(),
        settings: { ...event.settings, seed } as any,
      });

      res.json(updated);
    } catch (error: any) {
      console.error('Error starting lottery event:', error);
      res.status(500).json({ message: "Failed to start lottery event" });
    }
  });

  // Complete a lottery event with results
  app.post("/api/lottery-events/:id/complete", async (req, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const { results, raceReplay } = req.body;
      if (!results) {
        return res.status(400).json({ message: "Results are required" });
      }

      const updated = await storage.updateLotteryEvent(event.id, {
        status: 'completed',
        completedAt: new Date(),
        results,
        raceReplay,
      });

      res.json(updated);
    } catch (error: any) {
      console.error('Error completing lottery event:', error);
      res.status(500).json({ message: "Failed to complete lottery event" });
    }
  });

  // Join as viewer
  app.post("/api/lottery-events/:id/join", async (req: any, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const userId = req.user?.claims?.sub || null;
      const userName = req.user?.claims?.name || null;
      const { displayName } = req.body;

      const viewer = await storage.createLotteryEventViewer({
        eventId: event.id,
        userId: userId,
        displayName: displayName || userName || 'Guest',
        isCommissioner: event.createdByUserId === userId,
      });

      const viewers = await storage.getLotteryEventViewers(event.id);
      res.json({ viewer, viewers });
    } catch (error: any) {
      console.error('Error joining lottery event:', error);
      res.status(500).json({ message: "Failed to join event" });
    }
  });

  // Import teams from Sleeper
  app.post("/api/lottery-events/import-sleeper", async (req, res) => {
    try {
      const { sleeperLeagueId } = req.body;
      if (!sleeperLeagueId) {
        return res.status(400).json({ message: "Sleeper league ID is required" });
      }

      // Fetch league info from Sleeper API
      const leagueResponse = await fetch(`https://api.sleeper.app/v1/league/${sleeperLeagueId}`);
      if (!leagueResponse.ok) {
        return res.status(404).json({ message: "Sleeper league not found" });
      }
      const league = await leagueResponse.json();

      // Fetch rosters
      const rostersResponse = await fetch(`https://api.sleeper.app/v1/league/${sleeperLeagueId}/rosters`);
      const rosters = await rostersResponse.json();

      // Fetch users
      const usersResponse = await fetch(`https://api.sleeper.app/v1/league/${sleeperLeagueId}/users`);
      const users = await usersResponse.json();

      // Map rosters to teams
      const teams = rosters.map((roster: any, index: number) => {
        const owner = users.find((u: any) => u.user_id === roster.owner_id);
        return {
          sleeperRosterId: roster.roster_id?.toString(),
          sleeperOwnerId: roster.owner_id,
          teamName: owner?.metadata?.team_name || owner?.display_name || `Team ${roster.roster_id}`,
          sleeperDisplayName: owner?.display_name,
          sleeperAvatarUrl: owner?.avatar ? `https://sleepercdn.com/avatars/thumbs/${owner.avatar}` : null,
          displayOrder: index,
          weight: 1,
        };
      });

      res.json({
        leagueName: league.name,
        leagueId: sleeperLeagueId,
        season: league.season,
        teams,
      });
    } catch (error: any) {
      console.error('Error importing from Sleeper:', error);
      res.status(500).json({ message: "Failed to import from Sleeper" });
    }
  });

  // Get user's lottery events
  app.get("/api/lottery-events", async (req: any, res) => {
    try {
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.json({ events: [] });
      }

      const events = await storage.getLotteryEventsByUser(userId);
      res.json({ events });
    } catch (error: any) {
      console.error('Error fetching user lottery events:', error);
      res.status(500).json({ message: "Failed to fetch events" });
    }
  });

  // Get current viewers for a lottery event (for watch party)
  app.get("/api/lottery-events/:id/viewers", async (req, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const viewers = await storage.getLotteryEventViewers(event.id);
      
      // Filter to only show viewers active in last 30 seconds
      const activeThreshold = new Date(Date.now() - 30 * 1000);
      const activeViewers = viewers.filter(v => 
        v.lastSeenAt && new Date(v.lastSeenAt) > activeThreshold
      );

      res.json({ viewers: activeViewers, totalCount: viewers.length });
    } catch (error: any) {
      console.error('Error fetching lottery event viewers:', error);
      res.status(500).json({ message: "Failed to fetch viewers" });
    }
  });

  // Heartbeat to update viewer's lastSeenAt
  app.post("/api/lottery-events/:id/heartbeat", async (req, res) => {
    try {
      const { viewerId } = req.body;
      if (!viewerId) {
        return res.status(400).json({ message: "Viewer ID is required" });
      }

      const viewer = await storage.updateLotteryEventViewer(viewerId, {
        lastSeenAt: new Date(),
      });

      res.json({ viewer });
    } catch (error: any) {
      console.error('Error updating viewer heartbeat:', error);
      res.status(500).json({ message: "Failed to update heartbeat" });
    }
  });

  // Update reveal state (commissioner only)
  app.put("/api/lottery-events/:id/reveal-state", async (req: any, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      // Check if user is the commissioner
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ message: "Authentication required" });
      }
      if (event.createdByUserId && event.createdByUserId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can update reveal state" });
      }
      // If no creator is set but user is authenticated, allow them to take ownership
      if (!event.createdByUserId) {
        await storage.updateLotteryEvent(event.id, { createdByUserId: userId });
      }

      const { phase, currentRevealIndex, revealedPicks } = req.body;
      
      const updatedEvent = await storage.updateLotteryEvent(event.id, {
        revealState: {
          phase: phase || "waiting",
          currentRevealIndex: currentRevealIndex ?? -1,
          revealedPicks: revealedPicks || [],
        },
      });

      res.json({ event: updatedEvent });
    } catch (error: any) {
      console.error('Error updating reveal state:', error);
      res.status(500).json({ message: "Failed to update reveal state" });
    }
  });

  // Poll for current event state (for watch party sync)
  app.get("/api/lottery-events/:id/poll", async (req, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      const viewers = await storage.getLotteryEventViewers(event.id);
      
      // Filter to only show viewers active in last 30 seconds
      const activeThreshold = new Date(Date.now() - 30 * 1000);
      const activeViewers = viewers.filter(v => 
        v.lastSeenAt && new Date(v.lastSeenAt) > activeThreshold
      );

      res.json({
        status: event.status,
        revealState: event.revealState,
        results: event.results,
        scheduledAt: event.scheduledAt,
        startedAt: event.startedAt,
        completedAt: event.completedAt,
        viewers: activeViewers,
        viewerCount: activeViewers.length,
      });
    } catch (error: any) {
      console.error('Error polling lottery event:', error);
      res.status(500).json({ message: "Failed to poll event" });
    }
  });

  // Schedule a lottery event
  app.put("/api/lottery-events/:id/schedule", async (req: any, res) => {
    try {
      const event = await storage.getLotteryEvent(req.params.id);
      if (!event) {
        return res.status(404).json({ message: "Lottery event not found" });
      }

      // Check if user is the commissioner
      const userId = req.user?.claims?.sub;
      if (!userId) {
        return res.status(401).json({ message: "Authentication required" });
      }
      if (event.createdByUserId && event.createdByUserId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can schedule this event" });
      }
      // If no creator is set but user is authenticated, allow them to take ownership
      if (!event.createdByUserId) {
        await storage.updateLotteryEvent(event.id, { createdByUserId: userId });
      }

      const { scheduledAt, autoStart } = req.body;
      
      const updatedEvent = await storage.updateLotteryEvent(event.id, {
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        autoStart: autoStart !== undefined ? autoStart : true,
        status: scheduledAt ? "scheduled" : "draft",
      });

      res.json({ event: updatedEvent });
    } catch (error: any) {
      console.error('Error scheduling lottery event:', error);
      res.status(500).json({ message: "Failed to schedule event" });
    }
  });

  // =============================================
  // MARKETPLACE ROUTES
  // =============================================

  // Browse marketplace listings (public)
  app.get("/api/marketplace", async (req, res) => {
    try {
      const filters: any = {};
      
      if (req.query.type) {
        filters.type = Array.isArray(req.query.type) ? req.query.type : req.query.type;
      }
      if (req.query.sport) filters.sport = req.query.sport;
      if (req.query.format) filters.format = req.query.format;
      if (req.query.buyInMin) filters.buyInMin = parseInt(req.query.buyInMin as string);
      if (req.query.buyInMax) filters.buyInMax = parseInt(req.query.buyInMax as string);
      if (req.query.isSuperflex) filters.isSuperflex = req.query.isSuperflex === 'true';
      if (req.query.isTEP) filters.isTEP = req.query.isTEP === 'true';
      if (req.query.pprType) filters.pprType = req.query.pprType;
      if (req.query.platform) filters.platform = req.query.platform;
      if (req.query.sort) filters.sort = req.query.sort;
      if (req.query.limit) filters.limit = parseInt(req.query.limit as string);
      if (req.query.offset) filters.offset = parseInt(req.query.offset as string);
      if (req.query.search) filters.search = req.query.search as string;
      
      const result = await storage.browseMarketplaceListings(filters);
      
      // Fetch league info for each listing
      const listingsWithLeague = await Promise.all(
        result.listings.map(async (listing) => {
          const league = await storage.getLeague(listing.leagueId);
          return {
            ...listing,
            league: league ? {
              id: league.id,
              name: league.name,
              payoutStructure: league.payoutStructure,
            } : null,
          };
        })
      );
      
      res.json({ listings: listingsWithLeague, total: result.total });
    } catch (error: any) {
      console.error("Browse marketplace error:", error);
      res.status(500).json({ message: "Failed to browse marketplace" });
    }
  });

  // Get single marketplace listing (public)
  app.get("/api/marketplace/listings/:id", async (req, res) => {
    try {
      const listing = await storage.getMarketplaceListing(req.params.id);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      storage.updateMarketplaceListing(listing.id, { viewCount: (listing.viewCount || 0) + 1 }).catch(() => {});
      
      const league = await storage.getLeague(listing.leagueId);
      let trustSignals = null;
      let rosterPreview: { displayName: string; isCommissioner: boolean }[] = [];
      if (league) {
        const members = await storage.getMembersByLeague(league.id);
        const paidCount = members.filter(m => m.paymentStatus === "paid").length;
        const commissioner = members.find(m => m.userId === league.commissionerId);
        trustSignals = {
          memberCount: members.length,
          paidCount,
          collectionRate: members.length > 0 ? Math.round((paidCount / members.length) * 100) : 0,
          commissionerName: commissioner?.displayName || null,
          commissionerSleeperId: commissioner?.sleeperId || null,
          sleeperLeagueId: league.sleeperId || null,
          leagueCreatedAt: league.createdAt,
          season: league.season,
        };
        rosterPreview = members.map(m => ({
          displayName: m.displayName,
          isCommissioner: m.userId === league.commissionerId,
        }));
      }

      let isSaved = false;
      if ((req as any).session?.userId) {
        isSaved = await storage.isListingSaved((req as any).session.userId, listing.id);
      }

      let sleeperSettings: { rosterPositions?: string[]; scoringSettings?: Record<string, number>; tradeDeadline?: number; previousLeagueId?: string | null } | null = null;
      let orphanRoster: { playerId: string; fullName: string; position: string; team: string | null }[] = [];

      if (league?.sleeperId) {
        try {
          const sleeperLeague = await fetchSleeperLeague(league.sleeperId) as SleeperLeagueExtended;
          sleeperSettings = {
            rosterPositions: sleeperLeague.roster_positions,
            scoringSettings: sleeperLeague.scoring_settings,
            tradeDeadline: sleeperLeague.settings?.trade_deadline,
            previousLeagueId: sleeperLeague.previous_league_id,
          };

          if ((listing.type === "orphan" || listing.type === "team_sale") && listing.rosterId) {
            const rosters = await fetchSleeperRostersFull(league.sleeperId);
            const targetRoster = rosters.find(r => r.roster_id === listing.rosterId);
            if (targetRoster && targetRoster.players?.length) {
              const playersMap = await fetchSleeperPlayers();
              orphanRoster = targetRoster.players.slice(0, 30).map(pid => {
                const p = playersMap.get(pid);
                return {
                  playerId: pid,
                  fullName: p?.full_name || `Player ${pid}`,
                  position: p?.position || "??",
                  team: p?.team || null,
                };
              }).sort((a, b) => {
                const posOrder = ["QB", "RB", "WR", "TE", "K", "DEF"];
                return posOrder.indexOf(a.position) - posOrder.indexOf(b.position);
              });
            }
          }
        } catch (err) {
          console.error("Failed to fetch Sleeper settings for listing:", err);
        }
      }
      
      res.json({ ...listing, league, trustSignals, rosterPreview, isSaved, sleeperSettings, orphanRoster });
    } catch (error: any) {
      console.error("Get listing error:", error);
      res.status(500).json({ message: "Failed to get listing" });
    }
  });

  // Create marketplace listing (authenticated - commissioner or team owner)
  app.post("/api/marketplace/listings", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const { leagueId, type, ...data } = req.body;
      
      // Basic input validation
      if (!leagueId || typeof leagueId !== 'string') {
        return res.status(400).json({ message: "League ID is required" });
      }
      if (!type || !['new_league', 'open_spots', 'orphan', 'team_sale'].includes(type)) {
        return res.status(400).json({ message: "Invalid listing type" });
      }
      if (!data.title || typeof data.title !== 'string' || data.title.length < 3) {
        return res.status(400).json({ message: "Title is required and must be at least 3 characters" });
      }
      if (!data.price || typeof data.price !== 'number' || data.price <= 0) {
        return res.status(400).json({ message: "Price must be a positive number" });
      }
      
      const league = await storage.getLeague(leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      // For new_league, open_spots, and orphan: only commissioner can create
      // For team_sale: only a member of the league can create
      if (type === 'team_sale') {
        // Verify user is a member of this league
        const leagueMembers = await storage.getMembersByLeague(leagueId);
        const userMember = leagueMembers.find(m => m.userId === userId);
        if (!userMember) {
          return res.status(403).json({ message: "Only league members can sell their team" });
        }
        data.sellerId = userId;
      } else {
        if (league.commissionerId !== userId) {
          return res.status(403).json({ message: "Only the commissioner can create this type of listing" });
        }
      }
      
      if (data.expiresAt) {
        data.expiresAt = new Date(data.expiresAt);
      }
      
      const listing = await storage.createMarketplaceListing({
        ...data,
        leagueId,
        type,
        sport: league.sport as any,
        format: league.leagueType as any,
        buyIn: league.buyIn,
        teamCount: data.teamCount || 12,
        platform: 'sleeper',
      });
      
      res.status(201).json(listing);
    } catch (error: any) {
      console.error("Create listing error:", error);
      res.status(500).json({ message: "Failed to create listing" });
    }
  });

  // Update marketplace listing
  app.patch("/api/marketplace/listings/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const listing = await storage.getMarketplaceListing(req.params.id);
      
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      // Only commissioner or seller can update
      const canUpdate = league.commissionerId === userId || listing.sellerId === userId;
      if (!canUpdate) {
        return res.status(403).json({ message: "Not authorized to update this listing" });
      }
      
      const updateData = { ...req.body };
      if (updateData.expiresAt) {
        updateData.expiresAt = new Date(updateData.expiresAt);
      }
      
      const updated = await storage.updateMarketplaceListing(req.params.id, updateData);
      res.json(updated);
    } catch (error: any) {
      console.error("Update listing error:", error);
      res.status(500).json({ message: "Failed to update listing" });
    }
  });

  // Delete/cancel marketplace listing
  app.delete("/api/marketplace/listings/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const listing = await storage.getMarketplaceListing(req.params.id);
      
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      // Only commissioner or seller can delete
      const canDelete = league.commissionerId === userId || listing.sellerId === userId;
      if (!canDelete) {
        return res.status(403).json({ message: "Not authorized to delete this listing" });
      }
      
      await storage.updateMarketplaceListing(req.params.id, { status: 'cancelled' });
      res.json({ message: "Listing cancelled" });
    } catch (error: any) {
      console.error("Delete listing error:", error);
      res.status(500).json({ message: "Failed to delete listing" });
    }
  });

  // Start claim process (create payment intent with 5% marketplace fee)
  app.post("/api/marketplace/listings/:id/claim", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const { applicationMessage } = req.body;
      const listing = await storage.getMarketplaceListing(req.params.id);
      
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      if (listing.status !== 'active') {
        return res.status(400).json({ message: "This listing is no longer available" });
      }
      
      const existingClaims = await storage.getListingClaimsByListing(listing.id);
      const userClaim = existingClaims.find(c => c.userId === userId && !['rejected', 'refunded', 'payment_expired', 'cancelled'].includes(c.status));
      if (userClaim) {
        return res.status(400).json({ message: "You already have a pending claim on this listing" });
      }
      
      const basePrice = listing.price;
      const platformFee = Math.round(basePrice * 0.05);
      const totalAmount = basePrice + platformFee;
      
      const requiresApproval = listing.type === 'orphan' || listing.type === 'team_sale';
      
      const league = await storage.getLeague(listing.leagueId);
      
      if (requiresApproval) {
        const claim = await storage.createListingClaim({
          listingId: listing.id,
          userId,
          amount: totalAmount,
          platformFee,
          requiresApproval: true,
          status: 'pending_approval',
          applicationMessage: applicationMessage || null,
        });
        
        if (league?.commissionerId) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: 'marketplace_application',
            title: 'New Marketplace Application',
            message: `Someone applied for "${listing.title}"${applicationMessage ? `: "${applicationMessage}"` : ''}`,
            leagueId: league.id,
            leagueName: league.name,
          });
        }
        
        res.json({ claim, requiresApproval: true });
      } else {
        const claim = await storage.createListingClaim({
          listingId: listing.id,
          userId,
          amount: totalAmount,
          platformFee,
          requiresApproval: false,
          status: 'approved_pending_payment',
          approvedAt: new Date(),
        });
        
        res.json({ claim, requiresApproval: false });
      }
    } catch (error: any) {
      console.error("Create claim error:", error);
      res.status(500).json({ message: "Failed to create claim" });
    }
  });

  app.post("/api/marketplace/claims/:id/pay", isAuthenticated, async (req, res) => {
    try {
      const stripe = await getUncachableStripeClient();
      const claim = await storage.getListingClaim(req.params.id);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }
      if (claim.userId !== req.user!.id) {
        return res.status(403).json({ message: "Not authorized" });
      }
      if (claim.status !== 'approved_pending_payment') {
        return res.status(400).json({ message: "This claim is not ready for payment" });
      }
      if (claim.paymentDeadline && new Date(claim.paymentDeadline) < new Date()) {
        await storage.updateListingClaim(claim.id, { status: 'payment_expired' });
        return res.status(400).json({ message: "Payment deadline has passed" });
      }
      
      const listing = await storage.getMarketplaceListing(claim.listingId);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: league?.currency?.toLowerCase() || 'usd',
              product_data: {
                name: listing.title,
                description: `Join ${league?.name || 'league'} - includes 5% marketplace fee`,
              },
              unit_amount: claim.amount,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${process.env.REPLIT_DEV_DOMAIN || req.headers.origin}/marketplace/${listing.id}?success=true&claimId=${claim.id}`,
        cancel_url: `${process.env.REPLIT_DEV_DOMAIN || req.headers.origin}/marketplace/${listing.id}?cancelled=true`,
        metadata: {
          type: 'marketplace_claim',
          listingId: listing.id,
          userId: claim.userId,
          claimId: claim.id,
        },
      });
      
      await storage.updateListingClaim(claim.id, { stripeSessionId: session.id });
      
      res.json({ sessionId: session.id, sessionUrl: session.url });
    } catch (error: any) {
      console.error("Pay claim error:", error);
      res.status(500).json({ message: "Failed to start payment" });
    }
  });

  // Get pending approval claims for commissioner
  app.get("/api/marketplace/claims/pending", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const claims = await storage.getPendingApprovalClaims(userId);
      
      const claimsWithDetails = await Promise.all(
        claims.map(async (claim) => {
          const listing = await storage.getMarketplaceListing(claim.listingId);
          const claimUser = await db.select().from(users).where(eq(users.id, claim.userId)).then(r => r[0]);
          
          let buyerContext = null;
          if (claimUser) {
            const buyerMemberships = await db.select({ count: sql<number>`count(*)::int` })
              .from(members)
              .where(eq(members.userId, claimUser.id));
            buyerContext = {
              id: claimUser.id,
              email: claimUser.email,
              firstName: claimUser.firstName,
              lastName: claimUser.lastName,
              leagueCount: buyerMemberships[0]?.count || 0,
              accountAge: claimUser.createdAt ? Math.floor((Date.now() - new Date(claimUser.createdAt).getTime()) / (1000 * 60 * 60 * 24)) : null,
            };
          }
          
          return {
            ...claim,
            listing,
            claimUser: buyerContext,
          };
        })
      );
      
      res.json(claimsWithDetails);
    } catch (error: any) {
      console.error("Get pending claims error:", error);
      res.status(500).json({ message: "Failed to get pending claims" });
    }
  });

  app.post("/api/marketplace/claims/:id/approve", isAuthenticated, async (req, res) => {
    try {
      const stripe = await getUncachableStripeClient();
      const userId = req.user!.id;
      const { deadlineHours, sleeperInviteLink } = req.body;
      const claim = await storage.getListingClaim(req.params.id);
      
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }
      
      if (claim.status !== 'pending_approval' && claim.status !== 'paid_pending_approval') {
        return res.status(400).json({ message: "Claim is not pending approval" });
      }
      
      const listing = await storage.getMarketplaceListing(claim.listingId);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league || league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can approve claims" });
      }

      if (!sleeperInviteLink || !sleeperInviteLink.trim()) {
        return res.status(400).json({ message: "A Sleeper invite link is required when approving an application" });
      }
      
      if (claim.status === 'pending_approval') {
        const hours = deadlineHours || 24;
        const paymentDeadline = new Date(Date.now() + hours * 60 * 60 * 1000);
        
        const updatedClaim = await storage.updateListingClaim(claim.id, {
          status: 'approved_pending_payment',
          approvedAt: new Date(),
          approvedById: userId,
          paymentDeadline,
          deadlineHours: hours,
          sleeperInviteLink: sleeperInviteLink.trim(),
        });
        
        await storage.createNotification({
          userId: claim.userId,
          type: 'marketplace_approved',
          title: 'Application Approved!',
          message: `Your application for "${listing.title}" was approved! You have ${hours} hours to complete payment.`,
          leagueId: league.id,
          leagueName: league.name,
        });
        
        res.json(updatedClaim);
      } else {
        if (claim.stripeSessionId) {
          const session = await stripe.checkout.sessions.retrieve(claim.stripeSessionId);
          if (session.payment_status !== 'paid') {
            return res.status(400).json({ message: "Payment has not been completed" });
          }
        }
        
        const updatedClaim = await storage.updateListingClaim(claim.id, {
          status: 'approved',
          approvedAt: new Date(),
          approvedById: userId,
          sleeperInviteLink: sleeperInviteLink.trim(),
        });
        
        if (listing.type === 'team_sale' && listing.sellerId) {
          const sellerAmount = listing.price;
          await storage.updateWalletBalance(listing.sellerId, sellerAmount);
          await storage.createWalletTransaction({
            userId: listing.sellerId,
            type: 'team_sale_credit',
            amount: sellerAmount,
            description: `Team sale from ${listing.title}`,
            referenceId: claim.id,
            referenceType: 'listing_claim',
          });
          await storage.updateListingClaim(claim.id, { sellerPaidAt: new Date() });
        }
        
        const newSpotsAvailable = listing.spotsAvailable - 1;
        if (newSpotsAvailable <= 0) {
          await storage.updateMarketplaceListing(listing.id, {
            spotsAvailable: 0,
            status: 'filled',
            filledAt: new Date(),
          });
        } else {
          await storage.updateMarketplaceListing(listing.id, { spotsAvailable: newSpotsAvailable });
        }

        if (newSpotsAvailable > 0 && newSpotsAvailable <= 2) {
          try {
            const savedEntries = await storage.getSavedListingsByListing(listing.id);
            for (const saved of savedEntries) {
              if (saved.userId !== claim.userId) {
                await storage.createNotification({
                  userId: saved.userId,
                  type: 'low_stock',
                  title: 'Spot Alert!',
                  message: `Only ${newSpotsAvailable} spot${newSpotsAvailable !== 1 ? 's' : ''} left in ${listing.title}!`,
                  category: 'marketplace',
                  actionUrl: `/marketplace/${listing.id}`,
                });
              }
            }
          } catch (e) {
            console.error("Low-stock notification error:", e);
          }
        }
        
        await storage.createNotification({
          userId: claim.userId,
          type: 'marketplace_approved',
          title: 'Claim Approved!',
          message: `Your claim for "${listing.title}" was approved! ${sleeperInviteLink ? 'Join the league on Sleeper.' : 'The commissioner will send you an invite.'}`,
          leagueId: league.id,
          leagueName: league.name,
        });
        
        res.json(updatedClaim);
      }
    } catch (error: any) {
      console.error("Approve claim error:", error);
      res.status(500).json({ message: "Failed to approve claim" });
    }
  });

  // Withdraw/cancel an application (only the applicant, only while pending)
  app.delete("/api/marketplace/claims/:id", isAuthenticated, async (req, res) => {
    try {
      const claim = await storage.getListingClaim(req.params.id);
      if (!claim) return res.status(404).json({ message: "Claim not found" });
      if (claim.userId !== req.user!.id) return res.status(403).json({ message: "Not authorized" });
      if (!["pending", "pending_approval", "paid_pending_approval"].includes(claim.status)) {
        return res.status(400).json({ message: "Cannot withdraw — application is no longer pending" });
      }
      await storage.updateListingClaim(req.params.id, { status: "cancelled" } as any);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Cancel claim error:", error);
      res.status(500).json({ message: "Failed to withdraw application" });
    }
  });

  app.post("/api/marketplace/claims/:id/deny", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const { reason } = req.body;
      const claim = await storage.getListingClaim(req.params.id);
      
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }
      
      if (!['paid_pending_approval', 'pending_approval'].includes(claim.status)) {
        return res.status(400).json({ message: "Claim is not pending approval" });
      }
      
      const listing = await storage.getMarketplaceListing(claim.listingId);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league || league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can deny claims" });
      }
      
      const updatedClaim = await storage.updateListingClaim(claim.id, {
        status: 'rejected',
        deniedAt: new Date(),
        denialReason: reason || 'Denied by commissioner',
      });
      
      await storage.createNotification({
        userId: claim.userId,
        type: 'marketplace_denied',
        title: 'Application Denied',
        message: `Your application for "${listing.title}" was denied. ${reason || ''}`,
        leagueId: league.id,
        leagueName: league.name,
      });
      
      res.json(updatedClaim);
    } catch (error: any) {
      console.error("Deny claim error:", error);
      res.status(500).json({ message: "Failed to deny claim" });
    }
  });

  app.post("/api/marketplace/claims/:id/extend-deadline", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const { deadlineHours } = req.body;
      
      if (!deadlineHours || deadlineHours < 1 || deadlineHours > 72) {
        return res.status(400).json({ message: "Deadline must be between 1 and 72 hours" });
      }
      
      const claim = await storage.getListingClaim(req.params.id);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }
      
      if (!['payment_expired', 'approved_pending_payment'].includes(claim.status)) {
        return res.status(400).json({ message: "Can only extend deadline for expired or pending payment claims" });
      }
      
      const listing = await storage.getMarketplaceListing(claim.listingId);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league || league.commissionerId !== userId) {
        return res.status(403).json({ message: "Only the commissioner can extend deadlines" });
      }
      
      const newDeadline = new Date(Date.now() + deadlineHours * 60 * 60 * 1000);
      
      const updatedClaim = await storage.updateListingClaim(claim.id, {
        status: 'approved_pending_payment',
        paymentDeadline: newDeadline,
        deadlineHours,
        deadlineReminderSent: false,
      });
      
      await storage.createNotification({
        userId: claim.userId,
        type: 'marketplace_deadline_extended',
        title: 'Payment Deadline Extended',
        message: `Your payment deadline for "${listing.title}" has been extended by ${deadlineHours} hours. Complete your payment to secure your spot.`,
        leagueId: league.id,
        leagueName: league.name,
      });
      
      res.json(updatedClaim);
    } catch (error: any) {
      console.error("Extend deadline error:", error);
      res.status(500).json({ message: "Failed to extend deadline" });
    }
  });

  app.post("/api/marketplace/claims/:id/verify", isAuthenticated, async (req, res) => {
    try {
      const stripe = await getUncachableStripeClient();
      const claim = await storage.getListingClaim(req.params.id);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }

      if (claim.status === 'completed' || claim.status === 'approved') {
        return res.json({ claim, alreadyProcessed: true, success: true });
      }

      if (claim.status !== 'approved_pending_payment' && claim.status !== 'pending_payment') {
        return res.json({ claim, alreadyProcessed: true, success: false });
      }

      if (claim.stripeSessionId) {
        const session = await stripe.checkout.sessions.retrieve(claim.stripeSessionId);
        if (session.payment_status === 'paid') {
          const listing = await storage.getMarketplaceListing(claim.listingId);
          
          const updatedClaim = await storage.updateListingClaim(claim.id, {
            status: 'completed',
            paidAt: new Date(),
          });

          if (listing) {
            const newSpotsAvailable = listing.spotsAvailable - 1;
            if (newSpotsAvailable <= 0) {
              await storage.updateMarketplaceListing(listing.id, {
                spotsAvailable: 0,
                status: 'filled',
                filledAt: new Date(),
              });
            } else {
              await storage.updateMarketplaceListing(listing.id, { spotsAvailable: newSpotsAvailable });
            }

            if (newSpotsAvailable > 0 && newSpotsAvailable <= 2) {
              try {
                const savedEntries = await storage.getSavedListingsByListing(listing.id);
                for (const saved of savedEntries) {
                  if (saved.userId !== claim.userId) {
                    await storage.createNotification({
                      userId: saved.userId,
                      type: 'low_stock',
                      title: 'Spot Alert!',
                      message: `Only ${newSpotsAvailable} spot${newSpotsAvailable !== 1 ? 's' : ''} left in ${listing.title}!`,
                      category: 'marketplace',
                      actionUrl: `/marketplace/${listing.id}`,
                    });
                  }
                }
              } catch (e) {
                console.error("Low-stock notification error:", e);
              }
            }
            
            if (listing.type === 'team_sale' && listing.sellerId) {
              const sellerAmount = listing.price;
              await storage.updateWalletBalance(listing.sellerId, sellerAmount);
              await storage.createWalletTransaction({
                userId: listing.sellerId,
                type: 'team_sale_credit',
                amount: sellerAmount,
                description: `Team sale from ${listing.title}`,
                referenceId: claim.id,
                referenceType: 'listing_claim',
              });
              await storage.updateListingClaim(claim.id, { sellerPaidAt: new Date() });
            }

            const league = await storage.getLeague(listing.leagueId);

            if (league) {
              const buyerUser = await storage.getUser(claim.userId);
              const existingMembers = await storage.getMembersByLeague(league.id);
              const alreadyMember = existingMembers.some(m => m.userId === claim.userId);
              if (!alreadyMember && buyerUser) {
                await storage.createMember({
                  leagueId: league.id,
                  userId: claim.userId,
                  displayName: `${buyerUser.firstName || ''} ${buyerUser.lastName || ''}`.trim() || buyerUser.email || 'New Member',
                  paymentStatus: 'paid',
                  paidAt: new Date(),
                  escrowAmount: listing.price,
                });
              }

              if (league.commissionerId) {
                await storage.createNotification({
                  userId: league.commissionerId,
                  type: 'marketplace_payment_received',
                  title: 'Payment Received',
                  message: `Payment received for "${listing.title}". The spot is now filled.`,
                  leagueId: league.id,
                  leagueName: league.name,
                });
              }
            }
          }

          return res.json({ claim: updatedClaim, success: true });
        }
      }

      res.json({ claim, success: false, message: "Payment not completed" });
    } catch (error: any) {
      console.error("Verify claim error:", error);
      res.status(500).json({ message: "Failed to verify claim" });
    }
  });

  // Get user's own marketplace listings
  app.get("/api/marketplace/my-listings", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const listings = await storage.getMarketplaceListingsBySeller(userId);

      const listingsWithDetails = await Promise.all(
        listings.map(async (listing) => {
          const league = await storage.getLeague(listing.leagueId);
          const claims = await storage.getListingClaimsByListing(listing.id);
          return {
            ...listing,
            league: league ? { id: league.id, name: league.name } : null,
            claimCount: claims.length,
            pendingClaims: claims.filter(c => ["paid_pending_approval", "pending_approval"].includes(c.status)).length,
          };
        })
      );

      res.json(listingsWithDetails);
    } catch (error: any) {
      console.error("Get my listings error:", error);
      res.status(500).json({ message: "Failed to get listings" });
    }
  });

  // Get user's claims
  app.get("/api/marketplace/my-claims", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const claims = await storage.getListingClaimsByUser(userId);
      
      const claimsWithListings = await Promise.all(
        claims.map(async (claim) => {
          const listing = await storage.getMarketplaceListing(claim.listingId);
          let league = null;
          if (listing) {
            league = await storage.getLeague(listing.leagueId);
          }

          // Compute queue position for pending claims
          let queuePosition: number | null = null;
          let queueTotal: number | null = null;
          if (["pending", "paid_pending_approval", "pending_approval"].includes(claim.status)) {
            const allClaims = await storage.getListingClaimsByListing(claim.listingId);
            const pendingClaims = allClaims
              .filter(c => ["pending", "paid_pending_approval", "pending_approval"].includes(c.status))
              .sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime());
            const pos = pendingClaims.findIndex(c => c.id === claim.id);
            if (pos !== -1) {
              queuePosition = pos + 1;
              queueTotal = pendingClaims.length;
            }
          }

          return {
            ...claim,
            queuePosition,
            queueTotal,
            listing: listing ? {
              id: listing.id,
              title: listing.title,
              type: listing.type,
              status: listing.status,
              format: listing.format,
              sport: listing.sport,
              platform: listing.platform,
              teamCount: listing.teamCount,
              buyIn: listing.buyIn,
              isSuperflex: listing.isSuperflex,
              isTEP: listing.isTEP,
              pprType: listing.pprType,
            } : null,
            league: league ? {
              id: league.id,
              name: league.name,
              sleeperLeagueId: league.sleeperId,
            } : null,
          };
        })
      );
      
      res.json(claimsWithListings);
    } catch (error: any) {
      console.error("Get my claims error:", error);
      res.status(500).json({ message: "Failed to get claims" });
    }
  });

  app.get("/api/marketplace/claims/:id", isAuthenticated, async (req, res) => {
    try {
      const claim = await storage.getListingClaim(req.params.id);
      if (!claim) {
        return res.status(404).json({ message: "Claim not found" });
      }
      if (claim.userId !== req.user!.id) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const listing = await storage.getMarketplaceListing(claim.listingId);
      let league = null;
      if (listing) {
        league = await storage.getLeague(listing.leagueId);
      }

      const timeline = [];
      timeline.push({ step: "applied", label: claim.requiresApproval ? "Application Submitted" : "Spot Claimed", timestamp: claim.createdAt, completed: true });
      
      if (claim.requiresApproval) {
        if (claim.deniedAt) {
          timeline.push({ step: "review", label: "Commissioner Denied", timestamp: claim.deniedAt, completed: true, denied: true });
        } else {
          timeline.push({ step: "review", label: "Commissioner Review", timestamp: claim.approvedAt, completed: !!claim.approvedAt, active: claim.status === 'pending_approval' });
        }
      }
      
      if (!claim.deniedAt) {
        const paymentCompleted = claim.status === 'completed' || claim.status === 'approved';
        const paymentExpired = claim.status === 'payment_expired';
        timeline.push({ 
          step: "payment", 
          label: paymentExpired ? "Payment Expired" : "Payment", 
          timestamp: claim.paidAt, 
          completed: paymentCompleted,
          active: claim.status === 'approved_pending_payment',
          denied: paymentExpired,
          deadline: claim.paymentDeadline,
        });
        
        if (!paymentExpired) {
          timeline.push({ step: "joined", label: "Joined", timestamp: paymentCompleted ? claim.paidAt : null, completed: paymentCompleted });
        }
      }

      res.json({
        ...claim,
        listing: listing ? {
          id: listing.id,
          title: listing.title,
          type: listing.type,
          format: listing.format,
          sport: listing.sport,
          platform: listing.platform,
          teamCount: listing.teamCount,
          buyIn: listing.buyIn,
        } : null,
        league: league ? {
          id: league.id,
          name: league.name,
          sleeperLeagueId: league.sleeperId,
        } : null,
        timeline,
        denialReason: claim.denialReason,
      });
    } catch (error: any) {
      console.error("Get claim detail error:", error);
      res.status(500).json({ message: "Failed to get claim" });
    }
  });

  app.post("/api/marketplace/listings/:id/save", isAuthenticated, async (req, res) => {
    try {
      const listingId = req.params.id;
      const userId = req.user!.id;
      
      const listing = await storage.getMarketplaceListing(listingId);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }

      const isSaved = await storage.isListingSaved(userId, listingId);
      if (isSaved) {
        await storage.unsaveListing(userId, listingId);
        res.json({ saved: false });
      } else {
        await storage.saveListing(userId, listingId);
        res.json({ saved: true });
      }
    } catch (error: any) {
      console.error("Save listing error:", error);
      res.status(500).json({ message: "Failed to save listing" });
    }
  });

  app.get("/api/marketplace/saved", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const saved = await storage.getSavedListings(userId);
      
      const listingsWithDetails = await Promise.all(
        saved.map(async (s) => {
          const listing = await storage.getMarketplaceListing(s.listingId);
          if (!listing) return null;
          const league = await storage.getLeague(listing.leagueId);
          return {
            ...listing,
            league: league ? {
              id: league.id,
              name: league.name,
              payoutStructure: league.payoutStructure,
            } : null,
            savedAt: s.createdAt,
          };
        })
      );
      
      res.json({ listings: listingsWithDetails.filter(Boolean), total: listingsWithDetails.filter(Boolean).length });
    } catch (error: any) {
      console.error("Get saved listings error:", error);
      res.status(500).json({ message: "Failed to get saved listings" });
    }
  });

  // Generate Reddit post content
  app.post("/api/marketplace/listings/:id/generate-reddit-post", isAuthenticated, async (req, res) => {
    try {
      const listing = await storage.getMarketplaceListing(req.params.id);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const league = await storage.getLeague(listing.leagueId);
      if (!league) {
        return res.status(404).json({ message: "League not found" });
      }
      
      const subreddit = req.body.subreddit || 'findaleague';
      
      // Generate Reddit post markdown
      const typeLabel = {
        new_league: 'RECRUITING',
        open_spots: 'OPEN SPOTS',
        orphan: 'ORPHAN',
        team_sale: 'TEAM SALE',
      }[listing.type] || 'RECRUITING';
      
      const formatTags = [
        listing.isSuperflex ? 'SF' : '1QB',
        listing.pprType === 'full' ? 'PPR' : listing.pprType === 'half' ? 'Half PPR' : 'Standard',
        listing.isTEP ? 'TEP' : null,
      ].filter(Boolean).join(' | ');
      
      const markdown = `
🏈 [${typeLabel}] ${listing.title}

**League Details**
• Platform: ${listing.platform.charAt(0).toUpperCase() + listing.platform.slice(1)}
• Format: ${listing.format.charAt(0).toUpperCase() + listing.format.slice(1)} ${formatTags}
• Teams: ${listing.teamCount} (${listing.spotsAvailable} spots remaining)
• Buy-in: $${listing.buyIn / 100}/year

**Payout secured via LeaguePay** 💰
[Join & Pay Here](https://leaguepay.gg/marketplace/${listing.id})

${listing.draftDate ? `Draft date: ${new Date(listing.draftDate).toLocaleDateString()}` : ''}
${listing.description || ''}
      `.trim();
      
      const redditUrl = `https://www.reddit.com/r/${subreddit}/submit?selftext=true&title=${encodeURIComponent(listing.title)}&text=${encodeURIComponent(markdown)}`;
      
      // Track that we generated a post
      await storage.createRedditPost({
        listingId: listing.id,
        subreddit,
        postTitle: listing.title,
      });
      
      res.json({ markdown, redditUrl, subreddit });
    } catch (error: any) {
      console.error("Generate Reddit post error:", error);
      res.status(500).json({ message: "Failed to generate Reddit post" });
    }
  });

  app.get("/api/leagues/:leagueId/listings", isAuthenticated, async (req, res) => {
    try {
      const listings = await storage.getMarketplaceListingsByLeague(req.params.leagueId);
      res.json(listings);
    } catch (error: any) {
      console.error("Get league listings error:", error);
      res.status(500).json({ message: "Failed to get listings" });
    }
  });

  app.get("/api/marketplace/listings/:id/similar", async (req, res) => {
    try {
      const listing = await storage.getMarketplaceListing(req.params.id);
      if (!listing) {
        return res.status(404).json({ message: "Listing not found" });
      }
      
      const result = await storage.browseMarketplaceListings({
        sport: listing.sport,
        format: listing.format,
        limit: 4,
      });
      
      const similar = result.listings.filter(l => l.id !== listing.id).slice(0, 3);
      
      const listingsWithLeague = await Promise.all(
        similar.map(async (l) => {
          const league = await storage.getLeague(l.leagueId);
          return {
            ...l,
            league: league ? { id: league.id, name: league.name } : null,
          };
        })
      );
      
      res.json(listingsWithLeague);
    } catch (error: any) {
      console.error("Get similar listings error:", error);
      res.status(500).json({ message: "Failed to get similar listings" });
    }
  });

  app.get("/api/notifications/unread-count", isAuthenticated, async (req, res) => {
    try {
      const allNotifications = await storage.getNotificationsByUser(req.user!.id);
      const unreadCount = allNotifications.filter(n => !n.isRead).length;
      res.json({ unreadCount });
    } catch (error: any) {
      res.status(500).json({ message: "Failed to get unread count" });
    }
  });

  // T006: Public payment progress board (no auth required)
  app.get("/api/leagues/:id/payment-progress", async (req, res) => {
    try {
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      const members = await storage.getMembersByLeague(league.id);
      const paidCount = members.filter(m => m.paymentStatus === "paid").length;
      const totalMembers = members.length;
      const progressPercent = totalMembers > 0 ? Math.round((paidCount / totalMembers) * 100) : 0;
      res.json({
        leagueName: league.name,
        totalMembers,
        paidCount,
        progressPercent,
        buyIn: league.buyIn,
        currency: league.currency || "USD",
        collectionDeadline: league.collectionDeadline,
        status: league.status,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Failed to get payment progress" });
    }
  });

  // T024: Public platform stats
  const waitlistEmails: string[] = [];
  app.post("/api/waitlist", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email || typeof email !== "string" || !email.includes("@")) {
        return res.status(400).json({ message: "Valid email is required" });
      }
      waitlistEmails.push(email);
      console.log(`[Waitlist] New signup: ${email} (total: ${waitlistEmails.length})`);
      res.json({ success: true, message: "Added to waitlist" });
    } catch (error: any) {
      res.status(500).json({ message: "Could not add to waitlist" });
    }
  });

  app.get("/api/stats/public", async (_req, res) => {
    try {
      const allLeagues = await storage.getAllLeagues().catch(() => []);
      const leagueCount = allLeagues.length || 0;
      const userCountResult = await db.select({ count: sql<number>`count(*)` }).from(users).catch(() => [{ count: 0 }]);
      const userCount = Number(userCountResult[0]?.count || 0);
      
      const totalCollectedResult = await db.select({ 
        total: sql<number>`COALESCE(SUM(amount), 0)` 
      }).from(payments).where(eq(payments.status, 'completed')).catch(() => [{ total: 0 }]);
      const totalCollected = Number(totalCollectedResult[0]?.total || 0);
      
      res.json({
        leaguesManaged: leagueCount,
        totalCollected,
        happyMembers: userCount,
      });
    } catch (error: any) {
      res.json({ leaguesManaged: 0, totalCollected: 0, happyMembers: 0 });
    }
  });

  // T015: Side bet leaderboard
  app.get("/api/leagues/:leagueId/bet-leaderboard", isAuthenticated, async (req, res) => {
    try {
      const challenges = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.leagueId, req.params.leagueId));
      const settled = challenges.filter(c => c.status === 'settled');
      
      const stats: Record<string, { name: string; won: number; lost: number; netProfit: number }> = {};
      
      for (const c of settled) {
        const winnerId = c.winnerId;
        const loserId = winnerId === c.challengerId ? c.challengedId : c.challengerId;
        const amount = c.wagerAmount || 0;
        
        if (winnerId) {
          if (!stats[winnerId]) stats[winnerId] = { name: '', won: 0, lost: 0, netProfit: 0 };
          stats[winnerId].won++;
          stats[winnerId].netProfit += amount;
        }
        if (loserId) {
          if (!stats[loserId]) stats[loserId] = { name: '', won: 0, lost: 0, netProfit: 0 };
          stats[loserId].lost++;
          stats[loserId].netProfit -= amount;
        }
      }
      
      const members = await storage.getMembersByLeague(req.params.leagueId);
      for (const [userId, s] of Object.entries(stats)) {
        const member = members.find(m => m.userId === userId);
        s.name = member?.displayName || 'Unknown';
      }
      
      const leaderboard = Object.entries(stats)
        .map(([userId, s]) => ({
          userId,
          ...s,
          winRate: s.won + s.lost > 0 ? Math.round((s.won / (s.won + s.lost)) * 100) : 0,
        }))
        .sort((a, b) => b.netProfit - a.netProfit);
      
      res.json(leaderboard);
    } catch (error: any) {
      res.status(500).json({ message: "Failed to get bet leaderboard" });
    }
  });

  // T028: Personal betting stats
  app.get("/api/leagues/:leagueId/my-bet-stats", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const allChallenges = await db.select().from(weeklyChallenges)
        .where(eq(weeklyChallenges.leagueId, req.params.leagueId));
      const myChallenges = allChallenges.filter(c => 
        (c.challengerId === userId || c.challengedId === userId) && c.status === 'settled'
      );
      
      let won = 0, lost = 0, totalWagered = 0, netPL = 0;
      for (const c of myChallenges) {
        totalWagered += c.wagerAmount || 0;
        if (c.winnerId === userId) {
          won++;
          netPL += c.wagerAmount || 0;
        } else {
          lost++;
          netPL -= c.wagerAmount || 0;
        }
      }
      
      res.json({
        won, lost, totalWagered, netPL,
        winRate: won + lost > 0 ? Math.round((won / (won + lost)) * 100) : 0,
        totalBets: won + lost,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Failed to get bet stats" });
    }
  });

  // T009: Update league auto-reminder settings
  app.patch("/api/leagues/:id/reminder-settings", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      if (league.commissionerId !== userId && !(league.coCommissionerIds as string[])?.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can update reminder settings" });
      }
      
      const { reminderFrequencyDays, collectionDeadline, reminderMessageTemplate } = req.body;
      const nextReminderDate = reminderFrequencyDays 
        ? new Date(Date.now() + reminderFrequencyDays * 24 * 60 * 60 * 1000)
        : null;
      
      const updateData: any = {
        reminderFrequencyDays: reminderFrequencyDays || null,
        nextReminderDate,
        collectionDeadline: collectionDeadline ? new Date(collectionDeadline) : null,
      };
      if (reminderMessageTemplate !== undefined) {
        updateData.reminderMessageTemplate = reminderMessageTemplate || null;
      }
      
      const updated = await storage.updateLeague(league.id, updateData);
      res.json(updated);
    } catch (error: any) {
      res.status(500).json({ message: "Failed to update reminder settings" });
    }
  });

  // T050: Commissioner activity feed
  app.get("/api/commissioner/activity-feed", isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.id;
      const leagues = await storage.getLeaguesByCommissioner(userId);
      const notifications = await storage.getNotificationsByUser(userId);
      
      const recentActivity = notifications
        .filter(n => ['member_paid', 'payment_deadline_expired', 'marketplace_claim', 'payout_vote'].includes(n.type))
        .slice(0, 20)
        .map(n => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          leagueName: n.leagueName,
          leagueId: n.leagueId,
          createdAt: n.createdAt,
          actionUrl: n.actionUrl,
        }));
      
      res.json(recentActivity);
    } catch (error: any) {
      res.status(500).json({ message: "Failed to get activity feed" });
    }
  });

  // T041: Buyer reputation score
  app.get("/api/users/:userId/reputation", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      
      const completedClaims = await storage.getListingClaimsByUser(req.params.userId);
      const paidClaims = completedClaims.filter(c => c.status === 'completed');
      const accountAgeDays = user.createdAt ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24)) : 0;
      
      let score = 0;
      if (accountAgeDays > 30) score += 20;
      if (accountAgeDays > 90) score += 10;
      if (accountAgeDays > 365) score += 10;
      score += Math.min(paidClaims.length * 15, 40);
      if (user.walletBalance && user.walletBalance > 0) score += 10;
      score += Math.min(10, (completedClaims.length || 0) * 5);
      score = Math.min(100, score);
      
      let badge = 'New';
      if (score >= 80) badge = 'Trusted';
      else if (score >= 50) badge = 'Verified';
      else if (score >= 25) badge = 'Active';
      
      res.json({
        score,
        badge,
        accountAgeDays,
        completedPayments: paidClaims.length,
        leaguesJoined: completedClaims.length,
      });
    } catch (error: any) {
      res.json({ score: 0, badge: 'New', accountAgeDays: 0, completedPayments: 0, leaguesJoined: 0 });
    }
  });

  app.get("/api/commissioner/activity-feed", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const commissionerLeagues = await db.select().from(leagues).where(eq(leagues.commissionerId, userId));
      if (commissionerLeagues.length === 0) {
        return res.json([]);
      }
      const leagueIds = commissionerLeagues.map(l => l.id);
      const leagueMap = new Map(commissionerLeagues.map(l => [l.id, l.name]));

      const recentPayments = await db.select().from(payments)
        .where(sql`${payments.leagueId} IN (${sql.join(leagueIds.map(id => sql`${id}`), sql`, `)}) AND ${payments.status} = 'completed'`)
        .orderBy(desc(payments.completedAt))
        .limit(10);

      const recentNotifications = await db.select().from(notifications)
        .where(sql`${notifications.userId} = ${userId} AND ${notifications.type} IN ('payment_deadline_expired', 'new_applicant', 'marketplace_claim', 'payout_vote', 'payout_proposed', 'collection_deadline_expired')`)
        .orderBy(desc(notifications.createdAt))
        .limit(10);

      const recentVotes = await db.select({
        id: payoutVotes.id,
        leagueId: payoutProposals.leagueId,
        vote: payoutVotes.vote,
        createdAt: payoutVotes.createdAt,
      }).from(payoutVotes)
        .innerJoin(payoutProposals, eq(payoutVotes.proposalId, payoutProposals.id))
        .where(sql`${payoutProposals.leagueId} IN (${sql.join(leagueIds.map(id => sql`${id}`), sql`, `)})`)
        .orderBy(desc(payoutVotes.createdAt))
        .limit(10);

      const items: any[] = [];

      for (const p of recentPayments) {
        const member = await storage.getMember(p.memberId);
        items.push({
          id: `payment-${p.id}`,
          type: "payment_received",
          title: `Payment received from ${member?.displayName || "member"}`,
          description: `$${(p.amount / 100).toFixed(2)} buy-in collected`,
          leagueName: leagueMap.get(p.leagueId) || "Unknown League",
          leagueId: p.leagueId,
          timestamp: p.completedAt || p.createdAt,
          actionUrl: `/leagues/${p.leagueId}`,
        });
      }

      for (const n of recentNotifications) {
        let type = "general";
        if (n.type === "payment_deadline_expired" || n.type === "collection_deadline_expired") type = "deadline_expired";
        else if (n.type === "new_applicant" || n.type === "marketplace_claim") type = "new_applicant";
        else if (n.type === "payout_vote" || n.type === "payout_proposed") type = "payout_vote";

        items.push({
          id: `notif-${n.id}`,
          type,
          title: n.title,
          description: n.message,
          leagueName: n.leagueName || "Unknown League",
          leagueId: n.leagueId,
          timestamp: n.createdAt,
          actionUrl: n.actionUrl || (n.leagueId ? `/leagues/${n.leagueId}` : null),
        });
      }

      for (const v of recentVotes) {
        items.push({
          id: `vote-${v.id}`,
          type: "payout_vote",
          title: `Payout vote cast`,
          description: `A member voted "${v.vote}" on a payout proposal`,
          leagueName: leagueMap.get(v.leagueId) || "Unknown League",
          leagueId: v.leagueId,
          timestamp: v.createdAt,
          actionUrl: `/leagues/${v.leagueId}`,
        });
      }

      items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      const uniqueItems = items.reduce((acc: any[], item) => {
        if (!acc.find(i => i.id === item.id)) acc.push(item);
        return acc;
      }, []);

      res.json(uniqueItems.slice(0, 10));
    } catch (error: any) {
      console.error("Commissioner activity feed error:", error);
      res.status(500).json({ message: "Could not fetch activity feed" });
    }
  });

  const checkExpiredPaymentDeadlines = async () => {
    try {
      const expired = await storage.getExpiredPaymentClaims();
      for (const claim of expired) {
        await storage.updateListingClaim(claim.id, { status: 'payment_expired' });
        
        const listing = await storage.getMarketplaceListing(claim.listingId);
        if (listing) {
          const league = await storage.getLeague(listing.leagueId);
          
          await storage.createNotification({
            userId: claim.userId,
            type: 'payment_deadline_expired',
            title: 'Payment Deadline Expired',
            message: `Your payment deadline for "${listing?.title}" has passed. The spot may be offered to someone else.`,
            leagueId: league?.id,
            leagueName: league?.name,
            actionUrl: `/marketplace/${listing.id}`,
            category: 'marketplace',
          });
          
          if (league?.commissionerId) {
            await storage.createNotification({
              userId: league.commissionerId,
              type: 'payment_deadline_expired',
              title: 'Payment Deadline Expired',
              message: `The payment deadline for "${listing?.title}" has expired. You can approve another applicant.`,
              leagueId: league.id,
              leagueName: league.name,
              actionUrl: `/marketplace/${listing.id}`,
              category: 'marketplace',
            });
          }
        }
        
        console.log(`[Marketplace] Payment deadline expired for claim ${claim.id}`);
      }
      if (expired.length > 0) {
        console.log(`[Marketplace] Expired ${expired.length} payment deadline(s)`);
      }

      const approaching = await storage.getApproachingDeadlineClaims();
      for (const claim of approaching) {
        if (claim.deadlineReminderSent) continue;
        
        const listing = await storage.getMarketplaceListing(claim.listingId);
        if (!listing) continue;
        
        const hoursLeft = claim.paymentDeadline 
          ? Math.max(0, Math.round((new Date(claim.paymentDeadline).getTime() - Date.now()) / (1000 * 60 * 60)))
          : 0;
        
        await storage.createNotification({
          userId: claim.userId,
          type: 'payment_deadline_reminder',
          title: 'Payment Deadline Approaching',
          message: `Your payment deadline for "${listing.title}" expires in ~${hoursLeft} hour${hoursLeft !== 1 ? 's' : ''}. Complete your payment to secure your spot.`,
        });
        
        await storage.updateListingClaim(claim.id, { deadlineReminderSent: true });
        console.log(`[Marketplace] Sent deadline reminder for claim ${claim.id}`);
      }
    } catch (error) {
      console.error("[Marketplace] Error checking expired deadlines:", error);
    }
  };
  
  setInterval(checkExpiredPaymentDeadlines, 5 * 60 * 1000);
  checkExpiredPaymentDeadlines();

  // T005: Voting deadline auto-approve background job
  const checkVotingDeadlines = async () => {
    try {
      const pendingProposals = await db.select().from(payoutProposals)
        .where(and(
          eq(payoutProposals.status, 'pending'),
          lt(payoutProposals.votingDeadline, new Date())
        ));
      
      for (const proposal of pendingProposals) {
        const votes = await db.select().from(payoutVotes)
          .where(eq(payoutVotes.proposalId, proposal.id));
        
        const league = await storage.getLeague(proposal.leagueId);
        if (!league) continue;
        
        const allMembers = await storage.getMembersByLeague(league.id);
        const denyVotes = votes.filter(v => v.vote === 'deny').length;
        const majorityThreshold = Math.ceil(allMembers.length / 2);
        
        if (denyVotes >= majorityThreshold) {
          await db.update(payoutProposals)
            .set({ status: 'denied', deniedAt: new Date() })
            .where(eq(payoutProposals.id, proposal.id));
          console.log(`[VotingDeadline] Proposal ${proposal.id} denied by majority`);
        } else {
          await db.update(payoutProposals)
            .set({ status: 'approved', approvedAt: new Date(), autoApproved: true })
            .where(eq(payoutProposals.id, proposal.id));
          
          if (league.commissionerId) {
            await storage.createNotification({
              userId: league.commissionerId,
              type: 'payout_auto_approved',
              title: 'Payout Auto-Approved',
              message: `The payout proposal for ${league.name} was auto-approved after the voting deadline passed without a majority deny.`,
              leagueId: league.id,
              leagueName: league.name,
              actionUrl: `/leagues/${league.id}`,
              actionText: 'View Payouts',
              category: 'payouts',
            });
          }
          console.log(`[VotingDeadline] Proposal ${proposal.id} auto-approved`);
        }
      }
    } catch (error) {
      console.error("[VotingDeadline] Error:", error);
    }
  };

  // T022: Abandoned checkout recovery
  const checkAbandonedCheckouts = async () => {
    try {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const abandonedPayments = await db.select().from(payments)
        .where(and(
          eq(payments.status, 'pending'),
          lt(payments.createdAt!, oneHourAgo)
        ));
      
      for (const payment of abandonedPayments) {
        if (payment.abandonedReminderSent) continue;
        
        const member = await storage.getMember(payment.memberId);
        if (!member?.userId) continue;
        
        const league = await storage.getLeague(payment.leagueId);
        if (!league) continue;
        
        await storage.createNotification({
          userId: member.userId,
          type: 'abandoned_checkout',
          title: 'Complete Your Payment',
          message: `You started a payment for ${league.name} but didn't finish. Complete it now to secure your spot!`,
          leagueId: league.id,
          leagueName: league.name,
          amount: payment.amount,
          actionUrl: `/pay/${league.id}`,
          actionText: 'Complete Payment',
          category: 'payments',
        });
        
        await db.update(payments)
          .set({ abandonedReminderSent: true })
          .where(eq(payments.id, payment.id));
        
        console.log(`[AbandonedCheckout] Reminder sent for payment ${payment.id}`);
      }
    } catch (error) {
      console.error("[AbandonedCheckout] Error:", error);
    }
  };

  // T019: Auto-archive expired listings
  const autoArchiveListings = async () => {
    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const expiredListings = await db.select().from(marketplaceListings)
        .where(and(
          eq(marketplaceListings.status, 'expired'),
          lt(marketplaceListings.expiresAt!, thirtyDaysAgo)
        ));
      
      for (const listing of expiredListings) {
        await storage.updateMarketplaceListing(listing.id, { status: 'archived' as any });
        console.log(`[AutoArchive] Archived listing ${listing.id}`);
      }
    } catch (error) {
      console.error("[AutoArchive] Error:", error);
    }
  };

  // T009: Auto-reminders for unpaid members
  const sendAutoReminders = async () => {
    try {
      const now = new Date();
      const leaguesWithReminders = await db.select().from(leagues)
        .where(and(
          sql`${leagues.reminderFrequencyDays} IS NOT NULL`,
          lt(leagues.nextReminderDate!, now)
        ));
      
      for (const league of leaguesWithReminders) {
        const allMembers = await storage.getMembersByLeague(league.id);
        const unpaidMembers = allMembers.filter(m => m.paymentStatus !== 'paid');
        
        for (const member of unpaidMembers) {
          if (!member.userId) continue;
          await storage.createNotification({
            userId: member.userId,
            type: 'payment_reminder',
            title: 'Payment Reminder',
            message: `Your payment of $${league.buyIn} for ${league.name} is still due. Please complete your payment.`,
            leagueId: league.id,
            leagueName: league.name,
            amount: league.buyIn * 100,
            actionUrl: `/pay/${league.id}`,
            actionText: 'Pay Now',
            category: 'payments',
          });
        }
        
        const nextDate = new Date(now.getTime() + (league.reminderFrequencyDays || 7) * 24 * 60 * 60 * 1000);
        await storage.updateLeague(league.id, { nextReminderDate: nextDate });
        
        console.log(`[AutoReminder] Sent ${unpaidMembers.length} reminders for league ${league.name}`);
      }
    } catch (error) {
      console.error("[AutoReminder] Error:", error);
    }
  };

  // T042: Collection deadline consequences
  const checkCollectionDeadlines = async () => {
    try {
      const now = new Date();
      const leaguesWithDeadlines = await db.select().from(leagues)
        .where(and(
          sql`${leagues.collectionDeadline} IS NOT NULL`,
          lt(leagues.collectionDeadline!, now),
          eq(leagues.status, 'collecting')
        ));
      
      for (const league of leaguesWithDeadlines) {
        const allMembers = await storage.getMembersByLeague(league.id);
        const unpaidMembers = allMembers.filter(m => m.paymentStatus !== 'paid');
        
        if (unpaidMembers.length > 0 && league.commissionerId) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: 'collection_deadline_passed',
            title: 'Collection Deadline Passed',
            message: `The collection deadline for ${league.name} has passed. ${unpaidMembers.length} member(s) still haven't paid.`,
            leagueId: league.id,
            leagueName: league.name,
            actionUrl: `/leagues/${league.id}`,
            actionText: 'View League',
            category: 'payments',
          });
        }
      }
    } catch (error) {
      console.error("[CollectionDeadline] Error:", error);
    }
  };

  app.post("/api/rankings-history", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { leagueId, sleeperLeagueId, snapshotData } = req.body;

      if (!leagueId || !snapshotData) {
        return res.status(400).json({ message: "leagueId and snapshotData are required" });
      }

      const [result] = await db.insert(rankingsSnapshots)
        .values({
          userId,
          leagueId,
          sleeperLeagueId: sleeperLeagueId || null,
          snapshotData,
        })
        .onConflictDoUpdate({
          target: [rankingsSnapshots.userId, rankingsSnapshots.leagueId, rankingsSnapshots.snapshotDate],
          set: {
            snapshotData,
            sleeperLeagueId: sleeperLeagueId || null,
          },
        })
        .returning();

      res.json(result);
    } catch (error: any) {
      console.error("Save rankings snapshot error:", error);
      res.status(500).json({ message: "Could not save rankings snapshot" });
    }
  });

  app.get("/api/rankings-history/:leagueId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { leagueId } = req.params;

      const snapshots = await db.select()
        .from(rankingsSnapshots)
        .where(and(
          eq(rankingsSnapshots.userId, userId),
          eq(rankingsSnapshots.leagueId, leagueId),
        ))
        .orderBy(desc(rankingsSnapshots.snapshotDate))
        .limit(10);

      res.json(snapshots);
    } catch (error: any) {
      console.error("Get rankings history error:", error);
      res.status(500).json({ message: "Could not fetch rankings history" });
    }
  });

  setInterval(checkVotingDeadlines, 5 * 60 * 1000);
  setInterval(checkAbandonedCheckouts, 10 * 60 * 1000);
  setInterval(autoArchiveListings, 60 * 60 * 1000);
  setInterval(sendAutoReminders, 30 * 60 * 1000);
  setInterval(checkCollectionDeadlines, 30 * 60 * 1000);
  
  checkVotingDeadlines();
  checkAbandonedCheckouts();

  app.post("/api/lottery-results", async (req, res) => {
    try {
      const { leagueId, results, leagueName, method, season } = req.body;
      if (!results || !Array.isArray(results)) {
        return res.status(400).json({ message: "Results array is required" });
      }
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      let shareCode = "";
      for (let i = 0; i < 8; i++) {
        shareCode += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      const [entry] = await db.insert(sharedLotteryResultsTable).values({
        shareCode,
        leagueId: leagueId || null,
        leagueName: leagueName || null,
        method: method || null,
        season: season != null ? String(season) : null,
        results,
      }).returning();
      res.json({ shareCode: entry.shareCode });
    } catch (error: any) {
      console.error("Save lottery results error:", error);
      res.status(500).json({ message: "Could not save lottery results" });
    }
  });

  app.get("/api/lottery-results/:shareCode", async (req, res) => {
    try {
      const [entry] = await db.select().from(sharedLotteryResultsTable)
        .where(eq(sharedLotteryResultsTable.shareCode, req.params.shareCode))
        .limit(1);
      if (!entry) {
        return res.status(404).json({ message: "Results not found" });
      }
      res.json({
        shareCode: entry.shareCode,
        leagueId: entry.leagueId,
        leagueName: entry.leagueName,
        method: entry.method,
        season: entry.season,
        results: entry.results,
        timestamp: entry.createdAt?.toISOString() || new Date().toISOString(),
      });
    } catch (error: any) {
      console.error("Get lottery results error:", error);
      res.status(500).json({ message: "Could not fetch lottery results" });
    }
  });

  app.patch("/api/user/profile", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { firstName, lastName, profileImageUrl } = req.body;

      const updateData: Record<string, any> = {};
      if (typeof firstName === "string") updateData.firstName = firstName;
      if (typeof lastName === "string") updateData.lastName = lastName;
      if (typeof profileImageUrl === "string") updateData.profileImageUrl = profileImageUrl || null;

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ message: "No fields to update" });
      }

      updateData.updatedAt = new Date();
      const updated = await storage.updateUser(userId, updateData);
      if (!updated) {
        return res.status(404).json({ message: "User not found" });
      }

      const { passwordHash, password_hash, ...safeUser } = updated as any;
      res.json(safeUser);
    } catch (error: any) {
      console.error("Update profile error:", error);
      res.status(500).json({ message: "Could not update profile" });
    }
  });

  app.patch("/api/user/change-email", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { newEmail, currentPassword } = req.body;
      if (!newEmail || !currentPassword) {
        return res.status(400).json({ message: "New email and current password are required." });
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(newEmail)) {
        return res.status(400).json({ message: "Please enter a valid email address." });
      }
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      const passwordHash = (user as any).passwordHash;
      if (!passwordHash) return res.status(400).json({ message: "No password set. Use social login to change your email." });
      const isValid = await bcrypt.compare(currentPassword, passwordHash);
      if (!isValid) return res.status(401).json({ message: "Current password is incorrect." });
      await storage.updateUser(userId, { email: newEmail.toLowerCase() } as any);
      res.json({ message: "Email updated successfully." });
    } catch (error: any) {
      console.error("Change email error:", error);
      res.status(500).json({ message: "Could not change email." });
    }
  });

  app.patch("/api/user/change-password", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword || newPassword.length < 8) {
        return res.status(400).json({ message: "Invalid request. New password must be at least 8 characters." });
      }
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      const passwordHash = (user as any).passwordHash;
      if (!passwordHash) return res.status(400).json({ message: "No password set. Use social login." });
      const isValid = await bcrypt.compare(currentPassword, passwordHash);
      if (!isValid) return res.status(401).json({ message: "Current password is incorrect." });
      const newHash = await bcrypt.hash(newPassword, 12);
      await storage.updateUser(userId, { passwordHash: newHash } as any);
      res.json({ message: "Password changed successfully." });
    } catch (error: any) {
      console.error("Change password error:", error);
      res.status(500).json({ message: "Could not change password." });
    }
  });

  app.get("/api/account/export", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const { passwordHash, password_hash, resetToken, resetTokenExpiry, ...safeUser } = user as any;

      const userLeagues = await storage.getLeaguesByCommissioner(userId);
      const userNotifications = await storage.getNotificationsByUser(userId);
      const userWalletTransactions = await storage.getWalletTransactions(userId);

      const allLeagues = await storage.getAllLeagues();
      const memberLeagues: any[] = [];
      for (const league of allLeagues) {
        const leagueMembers = await storage.getMembersByLeague(league.id);
        const userMember = leagueMembers.find(m => m.userId === userId);
        if (userMember) {
          memberLeagues.push({ league, membership: userMember });
        }
      }

      const exportData = {
        exportedAt: new Date().toISOString(),
        user: safeUser,
        commissionedLeagues: userLeagues,
        memberLeagues,
        notifications: userNotifications,
        walletTransactions: userWalletTransactions,
      };

      res.json(exportData);
    } catch (error: any) {
      console.error("Export account error:", error);
      res.status(500).json({ message: "Could not export account data" });
    }
  });

  app.delete("/api/account", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      await storage.updateUser(userId, {
        email: `deleted_${userId}@deleted.local`,
        firstName: null,
        lastName: null,
        profileImageUrl: null,
        sleeperUsername: null,
        sleeperUserId: null,
        stripeConnectAccountId: null,
        passwordHash: null,
        resetToken: null,
        resetTokenExpiry: null,
        updatedAt: new Date(),
      });

      req.session?.destroy?.(() => {});
      res.json({ message: "Account deleted successfully" });
    } catch (error: any) {
      console.error("Delete account error:", error);
      res.status(500).json({ message: "Could not delete account" });
    }
  });

  // ─── Global Remind All ───────────────────────────────────────────────────
  app.post("/api/leagues/remind-all-global", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const userLeagues = await db.select().from(leagues).where(eq(leagues.commissionerId, userId));
      let totalReminded = 0;
      let errors = 0;
      for (const league of userLeagues) {
        try {
          const unpaidMembers = await db.select().from(members)
            .where(and(eq(members.leagueId, league.id), eq(members.paymentStatus, "unpaid")));
          for (const member of unpaidMembers) {
            if (member.email) {
              const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
              const host = req.headers["x-forwarded-host"] || req.get("host");
              const paymentUrl = `${protocol}://${host}/pay/${league.id}`;
              await sendPaymentInvoiceEmail(
                member.email, member.displayName, league.name,
                `$${((league.buyIn || 0) / 100).toFixed(2)}`, paymentUrl
              );
              await storage.createNotification({
                userId: member.userId || userId,
                type: "payment_reminder",
                title: `Payment reminder: ${league.name}`,
                message: `You still owe your buy-in for ${league.name}. Pay now to secure your spot.`,
                leagueId: league.id,
                leagueName: league.name,
                actionUrl: `/pay/${league.id}`,
                actionText: "Pay Now",
                category: "payments",
              });
              totalReminded++;
            }
          }
        } catch { errors++; }
      }
      res.json({ success: true, totalReminded, errors, leagueCount: userLeagues.length });
    } catch (error: any) {
      res.status(500).json({ message: "Could not send reminders" });
    }
  });

  // ─── Send Invoice by Email ────────────────────────────────────────────────
  app.post("/api/leagues/:id/members/:memberId/send-invoice", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      if (league.commissionerId !== userId && !coCommissioners.includes(userId)) {
        return res.status(403).json({ message: "Only commissioners can send invoices" });
      }
      const member = await storage.getMember(req.params.memberId);
      if (!member) return res.status(404).json({ message: "Member not found" });
      const { email } = req.body;
      const toEmail = email || member.email;
      if (!toEmail) return res.status(400).json({ message: "No email address found for this member" });
      const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
      const host = req.headers["x-forwarded-host"] || req.get("host");
      const paymentUrl = `${protocol}://${host}/pay/${league.id}`;
      const amount = `$${((league.buyIn || 0) / 100).toFixed(2)}`;
      const sent = await sendPaymentInvoiceEmail(toEmail, member.displayName, league.name, amount, paymentUrl);
      if (sent) {
        await storage.updateMember(member.id, { email: toEmail } as any);
      }
      res.json({ success: sent, message: sent ? `Invoice sent to ${toEmail}` : "Could not send email — check your Resend integration" });
    } catch (error: any) {
      res.status(500).json({ message: "Could not send invoice" });
    }
  });

  // ─── Pay All Dues from Wallet ─────────────────────────────────────────────
  app.post("/api/wallet/pay-all-dues", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { data: duesData } = await (async () => {
        const userLeagues = await db.select().from(leagues);
        const userMembers = await db.select().from(members).where(
          and(eq(members.userId, userId), eq(members.paymentStatus, "unpaid"))
        );
        return { data: userMembers };
      })();
      if (!duesData || duesData.length === 0) {
        return res.json({ success: true, paid: 0, message: "No outstanding dues found" });
      }
      const walletBalance = await storage.getWalletBalance(userId);
      const totalDue = duesData.reduce((sum: number, m: any) => {
        return sum; // Will be recalculated per-league
      }, 0);
      // Process each league's dues via wallet
      let paid = 0;
      let totalDeducted = 0;
      const results: any[] = [];
      for (const member of duesData) {
        const league = await storage.getLeague(member.leagueId);
        if (!league) continue;
        const buyInAmount = league.buyIn || 0;
        const currentBalance = await storage.getWalletBalance(userId);
        if (currentBalance < buyInAmount) {
          results.push({ leagueId: league.id, name: league.name, status: "insufficient_funds" });
          continue;
        }
        const newBalance = currentBalance - buyInAmount;
        await storage.updateUserWalletBalance(userId, newBalance);
        await storage.updateMember(member.id, { paymentStatus: "paid", paidAt: new Date() } as any);
        await storage.createWalletTransaction({
          userId,
          type: "buy_in",
          amount: -buyInAmount,
          description: `League dues: ${league.name}`,
          leagueId: league.id,
          balanceAfter: newBalance,
        } as any);
        paid++;
        totalDeducted += buyInAmount;
        results.push({ leagueId: league.id, name: league.name, status: "paid", amount: buyInAmount });
      }
      res.json({ success: true, paid, totalDeducted, results });
    } catch (error: any) {
      console.error("Pay all dues error:", error);
      res.status(500).json({ message: "Could not process dues payment" });
    }
  });

  // ─── Forward Receipt by Email ─────────────────────────────────────────────
  app.post("/api/payment-receipt/forward", async (req, res) => {
    try {
      const { toEmail, memberName, leagueName, amount, confirmationNumber, paidAt } = req.body;
      if (!toEmail || !leagueName || !amount) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      const sent = await sendReceiptEmail(
        toEmail, memberName || "League Member", leagueName,
        amount, confirmationNumber || "N/A", paidAt || new Date().toLocaleDateString()
      );
      res.json({ success: sent });
    } catch (error: any) {
      res.status(500).json({ message: "Could not forward receipt" });
    }
  });

  // ─── Notification Snooze ──────────────────────────────────────────────────
  app.post("/api/notifications/:id/snooze", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { days = 3 } = req.body;
      const notif = await db.select().from(notifications)
        .where(and(eq(notifications.id, req.params.id), eq(notifications.userId, userId)))
        .limit(1);
      if (!notif[0]) return res.status(404).json({ message: "Notification not found" });
      const snoozedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      await db.update(notifications)
        .set({ snoozedUntil, isRead: true } as any)
        .where(eq(notifications.id, req.params.id));
      res.json({ success: true, snoozedUntil });
    } catch (error: any) {
      res.status(500).json({ message: "Could not snooze notification" });
    }
  });

  // ─── Marketplace In-App Messaging ─────────────────────────────────────────
  app.get("/api/marketplace/claims/:claimId/messages", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const claim = await db.select().from(listingClaims)
        .where(eq(listingClaims.id, req.params.claimId)).limit(1);
      if (!claim[0]) return res.status(404).json({ message: "Claim not found" });
      const listing = await storage.getMarketplaceListing(claim[0].listingId);
      const isParty = claim[0].userId === userId || listing?.commissionerId === userId;
      if (!isParty) return res.status(403).json({ message: "Access denied" });
      const msgs = await db.select().from(listingMessages)
        .where(eq(listingMessages.claimId, req.params.claimId))
        .orderBy(listingMessages.createdAt);
      res.json(msgs);
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch messages" });
    }
  });

  app.post("/api/marketplace/claims/:claimId/messages", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const claim = await db.select().from(listingClaims)
        .where(eq(listingClaims.id, req.params.claimId)).limit(1);
      if (!claim[0]) return res.status(404).json({ message: "Claim not found" });
      const listing = await storage.getMarketplaceListing(claim[0].listingId);
      const isParty = claim[0].userId === userId || listing?.commissionerId === userId;
      if (!isParty) return res.status(403).json({ message: "Access denied" });
      const { message } = req.body;
      if (!message?.trim()) return res.status(400).json({ message: "Message cannot be empty" });
      const user = await storage.getUser(userId);
      const isFromCommissioner = listing?.commissionerId === userId;
      const [newMsg] = await db.insert(listingMessages).values({
        claimId: req.params.claimId,
        listingId: claim[0].listingId,
        senderId: userId,
        senderName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "User",
        message: message.trim(),
        isFromCommissioner,
      }).returning();
      // Notify the other party
      const notifyUserId = isFromCommissioner ? claim[0].userId : listing?.commissionerId;
      if (notifyUserId) {
        await storage.createNotification({
          userId: notifyUserId,
          type: "marketplace_message",
          title: `New message about ${listing?.title || "listing"}`,
          message: message.trim().slice(0, 100),
          actionUrl: `/marketplace/${claim[0].listingId}`,
          actionText: "View",
          category: "general",
        });
      }
      res.json(newMsg);
    } catch (error: any) {
      res.status(500).json({ message: "Could not send message" });
    }
  });

  // ─── Marketplace Waitlist ─────────────────────────────────────────────────
  app.get("/api/marketplace/listings/:id/waitlist-status", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const entries = await db.select().from(listingWaitlist)
        .where(eq(listingWaitlist.listingId, req.params.id))
        .orderBy(listingWaitlist.createdAt);
      const total = entries.length;
      const idx = entries.findIndex((e: any) => e.userId === userId);
      res.json({
        onWaitlist: idx >= 0,
        position: idx >= 0 ? idx + 1 : null,
        total,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not check waitlist status" });
    }
  });

  app.post("/api/marketplace/listings/:id/waitlist", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const existing = await db.select().from(listingWaitlist)
        .where(and(eq(listingWaitlist.listingId, req.params.id), eq(listingWaitlist.userId, userId)))
        .limit(1);
      if (existing[0]) return res.json({ success: true, message: "Already on waitlist" });
      const user = await storage.getUser(userId);
      await db.insert(listingWaitlist).values({
        listingId: req.params.id, userId, email: user?.email,
      });
      res.json({ success: true, message: "Added to waitlist" });
    } catch (error: any) {
      res.status(500).json({ message: "Could not join waitlist" });
    }
  });

  app.delete("/api/marketplace/listings/:id/waitlist", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      await db.delete(listingWaitlist)
        .where(and(eq(listingWaitlist.listingId, req.params.id), eq(listingWaitlist.userId, userId)));
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: "Could not leave waitlist" });
    }
  });

  // ─── Commissioner Response Time (for listing detail) ─────────────────────
  app.get("/api/marketplace/listings/:id/commissioner-stats", async (req, res) => {
    try {
      const listing = await storage.getMarketplaceListing(req.params.id);
      if (!listing) return res.status(404).json({ message: "Listing not found" });
      const claims = await db.select().from(listingClaims)
        .where(eq(listingClaims.approvedById, listing.commissionerId));
      const responseTimes = claims
        .filter((c: any) => c.approvedAt && c.createdAt)
        .map((c: any) => new Date(c.approvedAt).getTime() - new Date(c.createdAt).getTime());
      const avgMs = responseTimes.length > 0
        ? responseTimes.reduce((a: number, b: number) => a + b, 0) / responseTimes.length
        : null;
      let responseTimeLabel = null;
      if (avgMs !== null) {
        const hours = avgMs / (1000 * 60 * 60);
        if (hours < 1) responseTimeLabel = "Usually responds in under an hour";
        else if (hours < 4) responseTimeLabel = "Usually responds within a few hours";
        else if (hours < 24) responseTimeLabel = "Usually responds within a day";
        else responseTimeLabel = "Response time may vary";
      }
      res.json({ responseTimeLabel, claimsHandled: claims.length });
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch stats" });
    }
  });

  // ─── Guest Payment Recovery on Registration ───────────────────────────────
  // Called after a user registers — links any pending member records with matching email
  app.post("/api/auth/link-guest-payments", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      if (!user?.email) return res.json({ linked: 0 });
      // Link pending members with this email
      const linked = await db.update(pendingMembers)
        .set({ userId } as any)
        .where(and(eq(pendingMembers.email, user.email)));
      // Also link member records (direct payments) that have this email
      const linkedMembers = await db.update(members)
        .set({ userId } as any)
        .where(and(eq(members.email, user.email)));
      res.json({ success: true, linked: 1 });
    } catch (error: any) {
      res.status(500).json({ message: "Could not link guest payments" });
    }
  });

  // ─── League Settings Clone ────────────────────────────────────────────────
  app.get("/api/leagues/:id/settings-snapshot", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const league = await storage.getLeague(req.params.id);
      if (!league) return res.status(404).json({ message: "League not found" });
      const coCommissioners = (league.coCommissionerIds as string[]) || [];
      if (league.commissionerId !== userId && !coCommissioners.includes(userId)) {
        return res.status(403).json({ message: "Access denied" });
      }
      res.json({
        buyIn: league.buyIn,
        currency: league.currency,
        leagueType: league.leagueType,
        payoutStructure: league.payoutStructure,
        approvalMode: league.approvalMode,
        reminderFrequency: league.reminderFrequency,
        collectionDeadline: league.collectionDeadline,
        requiredYearsUpfront: league.requiredYearsUpfront,
        isEmpireLeague: league.isEmpireLeague,
        empireContributionPercent: league.empireContributionPercent,
        empireSunsetYears: league.empireSunsetYears,
      });
    } catch (error: any) {
      res.status(500).json({ message: "Could not fetch settings" });
    }
  });

  // ── Fantasy Finance Tracker ────────────────────────────────────────────────
  // Helper: generate a short random token
  function genShareToken() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  // GET or CREATE profile for the current user
  app.post("/api/fantasy-stats/profile", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      let profile = await storage.getFantasyProfileByUser(userId);
      if (!profile) {
        const user = await storage.getUser(userId);
        const displayName = (req.body.displayName as string) || user?.username || "Fantasy Manager";
        let token = genShareToken();
        // Ensure uniqueness (retry up to 5x)
        for (let i = 0; i < 5; i++) {
          const existing = await storage.getFantasyProfileByToken(token);
          if (!existing) break;
          token = genShareToken();
        }
        profile = await storage.createFantasyProfile({ userId, displayName, shareToken: token });
      }
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: "Could not get/create profile" });
    }
  });

  // Guest create profile (no auth)
  app.post("/api/fantasy-stats/profile/guest", async (req, res) => {
    try {
      const displayName = (req.body.displayName as string)?.trim();
      if (!displayName) return res.status(400).json({ message: "Display name required" });
      let token = genShareToken();
      for (let i = 0; i < 5; i++) {
        const existing = await storage.getFantasyProfileByToken(token);
        if (!existing) break;
        token = genShareToken();
      }
      const profile = await storage.createFantasyProfile({ userId: null as any, displayName, shareToken: token });
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: "Could not create profile" });
    }
  });

  // Public: get profile by share token
  app.get("/api/fantasy-stats/share/:token", async (req, res) => {
    try {
      const profile = await storage.getFantasyProfileByToken(req.params.token);
      if (!profile) return res.status(404).json({ message: "Profile not found" });
      const entries = await storage.getFantasyEntries(profile.id);
      res.json({ profile, entries });
    } catch (err: any) {
      res.status(500).json({ message: "Could not load profile" });
    }
  });

  // Get entries for logged-in user's profile
  app.get("/api/fantasy-stats/entries", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const profile = await storage.getFantasyProfileByUser(userId);
      if (!profile) return res.json([]);
      const storedEntries = await storage.getFantasyEntries(profile.id);

      // Auto-merge LeaguePay payment history as virtual entries
      const userMembers = await db.select({
        memberId: members.id,
        leagueId: members.leagueId,
        payoutAmount: members.payoutAmount,
        payoutStatus: members.payoutStatus,
      }).from(members).where(eq(members.userId, userId));

      const lpEntries: any[] = [];
      for (const m of userMembers) {
        const league = await storage.getLeague(m.leagueId);
        if (!league) continue;
        const memberPayments = await db.select().from(payments)
          .where(and(eq(payments.memberId, m.memberId), eq(payments.status, "succeeded")));
        const totalPaid = memberPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
        if (totalPaid === 0) continue;
        const year = parseInt(league.season, 10) || new Date().getFullYear();
        // Skip if user already has a stored entry for this league+year
        const alreadyTracked = storedEntries.some(
          e => e.leagueName === league.name && e.year === year
        );
        if (alreadyTracked) continue;
        const winnings = (m.payoutStatus === "paid" || m.payoutStatus === "completed") && m.payoutAmount ? m.payoutAmount : 0;
        lpEntries.push({
          id: `lp-${m.leagueId}-${year}`,
          profileId: profile.id,
          year,
          leagueName: league.name,
          platform: "LeaguePay",
          duesPaid: Math.round(totalPaid / 100),
          winnings: Math.round(winnings / 100),
          notes: null,
          source: "leaguepay",
        });
      }

      res.json([...storedEntries.map(e => ({ ...e, source: "manual" })), ...lpEntries]);
    } catch (err: any) {
      res.status(500).json({ message: "Could not fetch entries" });
    }
  });

  // Import league data from LeaguePay payments into fantasy profit tracker
  app.get("/api/fantasy-stats/import-preview", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      // Find all member records linked to this user
      const userMembers = await db.select({
        memberId: members.id,
        leagueId: members.leagueId,
        payoutAmount: members.payoutAmount,
        payoutStatus: members.payoutStatus,
      }).from(members).where(eq(members.userId, userId));

      if (!userMembers.length) return res.json([]);

      const results = await Promise.all(
        userMembers.map(async (m) => {
          const league = await storage.getLeague(m.leagueId);
          if (!league) return null;
          // Find completed payments by this member
          const memberPayments = await db.select().from(payments)
            .where(and(eq(payments.memberId, m.memberId), eq(payments.status, "succeeded")));
          const totalPaid = memberPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
          if (totalPaid === 0) return null; // skip leagues where user hasn't paid
          const winnings = (m.payoutStatus === "paid" || m.payoutStatus === "completed") && m.payoutAmount ? m.payoutAmount : 0;
          return {
            leagueName: league.name,
            year: parseInt(league.season, 10) || new Date().getFullYear(),
            platform: "LeaguePay",
            duesPaid: Math.round(totalPaid / 100),
            winnings: Math.round(winnings / 100),
          };
        })
      );

      res.json(results.filter(Boolean));
    } catch (err: any) {
      console.error("Import preview error:", err);
      res.status(500).json({ message: "Could not import data" });
    }
  });

  // Add entry (auth or guest — guest passes profileId in body)
  app.post("/api/fantasy-stats/entries", async (req: any, res) => {
    try {
      const { profileId, year, leagueName, platform, duesPaid, winnings, notes } = req.body;
      if (!profileId || !year || !leagueName) return res.status(400).json({ message: "Missing required fields" });
      const entry = await storage.createFantasyEntry({ profileId, year: Number(year), leagueName, platform: platform || "Other", duesPaid: Math.round((duesPaid || 0) * 100), winnings: Math.round((winnings || 0) * 100), notes });
      res.json(entry);
    } catch (err: any) {
      res.status(500).json({ message: "Could not add entry" });
    }
  });

  // Update entry
  app.patch("/api/fantasy-stats/entries/:id", async (req: any, res) => {
    try {
      const { year, leagueName, platform, duesPaid, winnings, notes } = req.body;
      const updated = await storage.updateFantasyEntry(req.params.id, {
        ...(year !== undefined && { year: Number(year) }),
        ...(leagueName !== undefined && { leagueName }),
        ...(platform !== undefined && { platform }),
        ...(duesPaid !== undefined && { duesPaid: Math.round(duesPaid * 100) }),
        ...(winnings !== undefined && { winnings: Math.round(winnings * 100) }),
        ...(notes !== undefined && { notes }),
      });
      if (!updated) return res.status(404).json({ message: "Entry not found" });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Could not update entry" });
    }
  });

  // Delete entry
  app.delete("/api/fantasy-stats/entries/:id", async (req, res) => {
    try {
      await storage.deleteFantasyEntry(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: "Could not delete entry" });
    }
  });

  // ── Dynasty Team P&L Investment Routes ─────────────────────────────────────
  // GET /api/fantasy-stats/dynasty?profileId=xxx
  app.get("/api/fantasy-stats/dynasty", async (req: any, res) => {
    try {
      const { profileId } = req.query;
      if (!profileId) return res.status(400).json({ message: "profileId required" });
      const investments = await storage.getDynastyInvestments(profileId as string);
      res.json(investments);
    } catch (err: any) {
      res.status(500).json({ message: "Could not fetch dynasty investments" });
    }
  });

  // POST /api/fantasy-stats/dynasty
  app.post("/api/fantasy-stats/dynasty", async (req: any, res) => {
    try {
      const { profileId, leagueName, platform, yearJoined, entryFee, annualDues, yearsHeld, salePrice, estCurrentValue, status, notes } = req.body;
      if (!profileId || !leagueName || !yearJoined) return res.status(400).json({ message: "Missing required fields" });
      const investment = await storage.createDynastyInvestment({
        profileId,
        leagueName,
        platform: platform || "Sleeper",
        yearJoined: Number(yearJoined),
        entryFeeCents: Math.round((entryFee || 0) * 100),
        annualDuesCents: Math.round((annualDues || 0) * 100),
        yearsHeld: Number(yearsHeld) || 1,
        salePriceCents: salePrice != null && salePrice !== "" ? Math.round(Number(salePrice) * 100) : null,
        estCurrentValueCents: estCurrentValue != null && estCurrentValue !== "" ? Math.round(Number(estCurrentValue) * 100) : null,
        status: status || "active",
        notes: notes || null,
      });
      res.json(investment);
    } catch (err: any) {
      res.status(500).json({ message: "Could not add dynasty investment" });
    }
  });

  // PATCH /api/fantasy-stats/dynasty/:id
  app.patch("/api/fantasy-stats/dynasty/:id", async (req: any, res) => {
    try {
      const { leagueName, platform, yearJoined, entryFee, annualDues, yearsHeld, salePrice, estCurrentValue, status, notes } = req.body;
      const updated = await storage.updateDynastyInvestment(req.params.id, {
        ...(leagueName !== undefined && { leagueName }),
        ...(platform !== undefined && { platform }),
        ...(yearJoined !== undefined && { yearJoined: Number(yearJoined) }),
        ...(entryFee !== undefined && { entryFeeCents: Math.round(Number(entryFee) * 100) }),
        ...(annualDues !== undefined && { annualDuesCents: Math.round(Number(annualDues) * 100) }),
        ...(yearsHeld !== undefined && { yearsHeld: Number(yearsHeld) }),
        ...(salePrice !== undefined && { salePriceCents: salePrice !== "" && salePrice != null ? Math.round(Number(salePrice) * 100) : null }),
        ...(estCurrentValue !== undefined && { estCurrentValueCents: estCurrentValue !== "" && estCurrentValue != null ? Math.round(Number(estCurrentValue) * 100) : null }),
        ...(status !== undefined && { status }),
        ...(notes !== undefined && { notes }),
      });
      if (!updated) return res.status(404).json({ message: "Investment not found" });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Could not update dynasty investment" });
    }
  });

  // DELETE /api/fantasy-stats/dynasty/:id
  app.delete("/api/fantasy-stats/dynasty/:id", async (req, res) => {
    try {
      await storage.deleteDynastyInvestment(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: "Could not delete investment" });
    }
  });

  // T014: Marketplace listing Open Graph meta tags for social media crawlers
  app.get("/marketplace/:id", async (req, res, next) => {
    const userAgent = req.headers["user-agent"] || "";
    const isCrawler = /facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|googlebot|bingbot|applebot|embedly|quora|pinterest|vk\.com|reddit|snapchat/i.test(userAgent);
    if (!isCrawler) return next();

    try {
      const listing = await storage.getMarketplaceListing(req.params.id);
      if (!listing) return next();

      const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const title = esc(`${listing.title} | LeaguePay Marketplace`);
      const rawDescription = listing.description
        ? listing.description.slice(0, 200)
        : `${listing.type === "team_sale" ? "Team for sale" : "Open spot"} — $${listing.price} buy-in. Join on LeaguePay.`;
      const description = esc(rawDescription);
      const url = esc(`${req.protocol}://${req.get("host")}/marketplace/${listing.id}`);
      const image = esc(listing.avatarUrl || `${req.protocol}://${req.get("host")}/og-default.png`);

      res.setHeader("Content-Type", "text/html");
      res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="LeaguePay" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${image}" />
</head>
<body>
  <p>Redirecting to LeaguePay...</p>
  <script>window.location.href = "${url}";</script>
</body>
</html>`);
    } catch {
      next();
    }
  });

  return httpServer;
}
