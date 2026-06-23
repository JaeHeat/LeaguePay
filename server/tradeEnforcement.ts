import { storage } from "./storage";
import { WebhookHandlers } from "./webhookHandlers";

interface SleeperTransaction {
  transaction_id: string;
  type: string;
  status: string;
  roster_ids: number[];
  drops?: Record<string, number>;
  adds?: Record<string, number>;
  draft_picks?: Array<{
    season: string;
    round: number;
    roster_id: number;
    previous_owner_id: number;
    owner_id: number;
  }>;
  created: number;
}

interface SleeperRoster {
  roster_id: number;
  owner_id: string;
}

export async function fetchSleeperTransactions(sleeperId: string, week: number = 1): Promise<SleeperTransaction[]> {
  try {
    const response = await fetch(`https://api.sleeper.app/v1/league/${sleeperId}/transactions/${week}`);
    if (!response.ok) {
      console.error(`Failed to fetch transactions for league ${sleeperId}`);
      return [];
    }
    return await response.json();
  } catch (error) {
    console.error("Error fetching Sleeper transactions:", error);
    return [];
  }
}

async function fetchSleeperRosters(sleeperId: string): Promise<SleeperRoster[]> {
  try {
    const response = await fetch(`https://api.sleeper.app/v1/league/${sleeperId}/rosters`);
    if (!response.ok) {
      return [];
    }
    return await response.json();
  } catch (error) {
    console.error("Error fetching Sleeper rosters:", error);
    return [];
  }
}

async function fetchSleeperUsers(sleeperId: string): Promise<Record<string, { display_name: string }>> {
  try {
    const response = await fetch(`https://api.sleeper.app/v1/league/${sleeperId}/users`);
    if (!response.ok) {
      return {};
    }
    const users = await response.json();
    return Object.fromEntries(users.map((u: any) => [u.user_id, { display_name: u.display_name }]));
  } catch (error) {
    console.error("Error fetching Sleeper users:", error);
    return {};
  }
}

export async function pollSleeperTrades(): Promise<void> {
  console.log("[Trade Enforcement] Starting Sleeper trade poll...");
  
  const leagues = await storage.getLeaguesWithFuturePickTrades();
  console.log(`[Trade Enforcement] Found ${leagues.length} leagues with future pick trades enabled`);
  
  for (const league of leagues) {
    try {
      if (!league.sleeperId) continue;

      const currentYear = new Date().getFullYear();

      // Fetch league-level data ONCE per league, not once per trade/pick. These don't change across
      // weeks/trades, so the previous per-trade refetch was O(trades) redundant Sleeper + DB calls.
      const rosters = await fetchSleeperRosters(league.sleeperId);
      const users = await fetchSleeperUsers(league.sleeperId);
      const rosterToUser = Object.fromEntries(rosters.map(r => [r.roster_id, r.owner_id]));
      const seasons = await storage.getLeagueSeasonsByLeague(league.id);

      for (let week = 1; week <= 18; week++) {
        const transactions = await fetchSleeperTransactions(league.sleeperId, week);

        const trades = transactions.filter(t => t.type === "trade" && t.status === "complete");

        for (const trade of trades) {
          if (!trade.draft_picks || trade.draft_picks.length === 0) continue;

          for (const pick of trade.draft_picks) {
            const existingTrade = await storage.getDraftPickTradeByPickDetails(
              league.id,
              trade.transaction_id,
              pick.season,
              pick.round,
              pick.roster_id,
              pick.previous_owner_id
            );
            
            if (existingTrade) continue;
            const pickYear = parseInt(pick.season);
            
            if (pickYear <= currentYear) continue;
            
            const fromSleeperId = rosterToUser[pick.previous_owner_id];
            const toSleeperId = rosterToUser[pick.owner_id];
            
            if (!fromSleeperId || !toSleeperId) continue;
            
            const fromMember = await storage.getMemberBySleeperAndLeague(fromSleeperId, league.id);
            const toMember = await storage.getMemberBySleeperAndLeague(toSleeperId, league.id);
            
            if (!fromMember || !toMember) continue;

            const targetSeason = seasons.find(s => s.year === pick.season);
            
            let requiresPayment = false;
            let paymentMemberId: string | null = null;
            let paymentAmount: number | null = null;
            
            if (targetSeason) {
              const seasonPayments = await storage.getSeasonPaymentsBySeason(targetSeason.id);
              const memberPayment = seasonPayments.find(
                p => p.memberId === fromMember.id && p.status === "paid"
              );
              
              if (!memberPayment) {
                requiresPayment = true;
                paymentMemberId = fromMember.id;
                paymentAmount = targetSeason.buyIn * 100;
              }
            } else {
              requiresPayment = true;
              paymentMemberId = fromMember.id;
              paymentAmount = league.buyIn * 100;
            }
            
            const paymentDeadline = new Date();
            paymentDeadline.setDate(paymentDeadline.getDate() + (league.tradePaymentDeadlineDays || 3));
            
            const createdTrade = await storage.createDraftPickTrade({
              leagueId: league.id,
              sleeperTransactionId: trade.transaction_id,
              seasonYear: pick.season,
              fromMemberId: fromMember.id,
              fromMemberName: fromMember.displayName,
              toMemberId: toMember.id,
              toMemberName: toMember.displayName,
              pickDetails: {
                round: pick.round,
                originalOwnerRosterId: pick.roster_id,
                previousOwnerRosterId: pick.previous_owner_id,
                newOwnerRosterId: pick.owner_id,
                originalOwnerSleeperId: fromSleeperId,
                originalOwnerName: users[fromSleeperId]?.display_name,
              },
              requiresPayment,
              paymentMemberId,
              paymentAmount,
              status: requiresPayment ? "pending_payment" : "approved",
              paymentDeadline: requiresPayment ? paymentDeadline : null,
              lastReminderAt: null,
              reminderCount: 0,
              resolvedAt: requiresPayment ? null : new Date(),
              denialReason: null,
              notes: `Auto-imported from Sleeper transaction ${trade.transaction_id}`,
            });
            
            if (requiresPayment && paymentMemberId) {
              const paymentMember = fromMember;
              await storage.createTradeNotification({
                tradeId: createdTrade.id,
                leagueId: league.id,
                recipientEmail: paymentMember.email,
                recipientMemberId: paymentMemberId,
                notificationType: "payment_required",
                subject: `Payment Required for Draft Pick Trade - ${league.name}`,
                body: `Your trade involving a ${pick.season} Round ${pick.round} pick requires payment of $${(paymentAmount || 0) / 100} by ${paymentDeadline.toLocaleDateString()}.`,
                status: "pending",
                sentAt: null,
                errorMessage: null,
              });
              
              console.log(`[Trade Enforcement] Created trade requiring payment: ${createdTrade.id}`);
            }
          }
        }
      }
      
      await storage.updateLeague(league.id, {
        lastTradeCheckAt: new Date(),
      });
      
    } catch (error) {
      console.error(`[Trade Enforcement] Error processing league ${league.id}:`, error);
    }
  }
  
  console.log("[Trade Enforcement] Sleeper trade poll complete");
}

export async function enforceTradeDeadlines(): Promise<void> {
  console.log("[Trade Enforcement] Starting deadline enforcement...");
  
  const overdueTrades = await storage.getOverdueTrades();
  console.log(`[Trade Enforcement] Found ${overdueTrades.length} overdue trades`);
  
  for (const trade of overdueTrades) {
    try {
      await storage.updateDraftPickTrade(trade.id, {
        status: "denied",
        resolvedAt: new Date(),
        denialReason: "Payment deadline expired",
      });
      
      const league = await storage.getLeague(trade.leagueId);
      if (league) {
        const members = await storage.getMembersByLeague(league.id);
        
        for (const member of members) {
          if (member.email) {
            await storage.createTradeNotification({
              tradeId: trade.id,
              leagueId: league.id,
              recipientEmail: member.email,
              recipientMemberId: member.id,
              notificationType: "trade_denied_deadline",
              subject: `Draft Pick Trade Denied - ${league.name}`,
              body: `A trade involving a ${trade.seasonYear} Round ${(trade.pickDetails as any).round} pick has been DENIED due to failure to pay by the deadline. The trade must be reversed.`,
              status: "pending",
              sentAt: null,
              errorMessage: null,
            });
          }
        }
        
        await storage.createAuditLog({
          leagueId: league.id,
          userId: "system",
          userName: "System",
          action: "auto_deny_trade",
          entityType: "trade",
          entityId: trade.id,
          details: { reason: "Payment deadline expired" },
        });
      }
      
      console.log(`[Trade Enforcement] Denied trade ${trade.id} due to expired deadline`);
    } catch (error) {
      console.error(`[Trade Enforcement] Error denying trade ${trade.id}:`, error);
    }
  }
  
  console.log("[Trade Enforcement] Deadline enforcement complete");
}

export async function sendTradeReminders(): Promise<void> {
  console.log("[Trade Enforcement] Starting reminder check...");
  
  const pendingTrades = await storage.getPendingPaymentTrades();
  const now = new Date();
  
  for (const trade of pendingTrades) {
    try {
      if (!trade.paymentDeadline || !trade.requiresPayment) continue;
      
      const league = await storage.getLeague(trade.leagueId);
      if (!league) continue;
      
      const reminderSchedule = (league.tradeReminderSchedule as number[]) || [1, 2];
      const deadline = new Date(trade.paymentDeadline);
      const daysUntilDeadline = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      
      const shouldRemind = reminderSchedule.includes(daysUntilDeadline);
      
      if (shouldRemind) {
        const lastReminder = trade.lastReminderAt ? new Date(trade.lastReminderAt) : null;
        const hoursSinceLastReminder = lastReminder 
          ? (now.getTime() - lastReminder.getTime()) / (1000 * 60 * 60)
          : 24;
        
        if (hoursSinceLastReminder >= 12) {
          const paymentMember = trade.paymentMemberId 
            ? await storage.getMember(trade.paymentMemberId)
            : null;
          
          if (paymentMember) {
            await storage.createTradeNotification({
              tradeId: trade.id,
              leagueId: league.id,
              recipientEmail: paymentMember.email,
              recipientMemberId: paymentMember.id,
              notificationType: "payment_reminder",
              subject: `REMINDER: Payment Required for Draft Pick Trade - ${league.name}`,
              body: `Reminder: Your trade involving a ${trade.seasonYear} Round ${(trade.pickDetails as any).round} pick requires payment of $${(trade.paymentAmount || 0) / 100}. You have ${daysUntilDeadline} day(s) left to pay before the trade is automatically denied.`,
              status: "pending",
              sentAt: null,
              errorMessage: null,
            });
            
            await storage.updateDraftPickTrade(trade.id, {
              lastReminderAt: now,
              reminderCount: (trade.reminderCount || 0) + 1,
            });
            
            console.log(`[Trade Enforcement] Sent reminder for trade ${trade.id}, ${daysUntilDeadline} days until deadline`);
          }
        }
      }
    } catch (error) {
      console.error(`[Trade Enforcement] Error sending reminder for trade ${trade.id}:`, error);
    }
  }
  
  console.log("[Trade Enforcement] Reminder check complete");
}

// Wrap a job so a slow run never overlaps the next interval tick (re-entrancy guard).
function guarded(name: string, fn: () => Promise<unknown>): () => void {
  let running = false;
  return () => {
    if (running) {
      console.log(`[Trade Enforcement] ${name} still running, skipping tick`);
      return;
    }
    running = true;
    Promise.resolve(fn())
      .catch((error) => console.error(`[Trade Enforcement] Error in ${name}:`, error))
      .finally(() => { running = false; });
  };
}

export function startTradeEnforcementJobs(): void {
  console.log("[Trade Enforcement] Starting background jobs...");

  setInterval(guarded("Sleeper poll", pollSleeperTrades), 60 * 60 * 1000);
  setInterval(guarded("deadline enforcement", enforceTradeDeadlines), 30 * 60 * 1000);
  setInterval(guarded("reminders", sendTradeReminders), 60 * 60 * 1000);
  
  setTimeout(async () => {
    try {
      await pollSleeperTrades();
      await enforceTradeDeadlines();
      await sendTradeReminders();
    } catch (error) {
      console.error("[Trade Enforcement] Error in initial run:", error);
    }
  }, 5000);
  
  console.log("[Trade Enforcement] Background jobs scheduled");
}
