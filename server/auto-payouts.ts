import { storage } from "./storage";
import { db } from "./db";
import { fetchSleeperPlayoffBracket, fetchSleeperRosters, fetchSleeperUsers, fetchSleeperLeague, fetchSleeperRostersFull, fetchSleeperMatchups, SleeperBracket, SleeperRosterFull, SleeperMatchup } from "./sleeper";
import type { League, LeagueSeason, Member, SeasonAward, WeeklyWinner } from "@shared/schema";
import { weeklyChallenges } from "@shared/schema";
import { eq, and, or } from "drizzle-orm";

// Dynasty prize types that can be configured
type DynastyPrizeConfig = {
  weeklyHighScorer?: { enabled: boolean; amount: number };
  mostPointsScored?: { enabled: boolean; amount: number };
  bestRecord?: { enabled: boolean; amount: number };
  playoffWinner?: { enabled: boolean; amount: number };
  toiletBowlWinner?: { enabled: boolean; amount: number };
  playoffAppearance?: { enabled: boolean; amount: number };
  playoffWin?: { enabled: boolean; amount: number };
  championshipRunnerUp?: { enabled: boolean; amount: number };
};

interface WeeklyHighScorer {
  week: number;
  rosterId: number;
  sleeperId: string | null;
  points: number;
}

interface SeasonStandings {
  bestRecord: { rosterId: number; sleeperId: string | null; wins: number; losses: number; ties: number } | null;
  mostPoints: { rosterId: number; sleeperId: string | null; points: number } | null;
  toiletBowlWinner: { rosterId: number; sleeperId: string | null } | null;
}

interface PlayoffWinners {
  first: { rosterId: number; sleeperId: string | null } | null;
  second: { rosterId: number; sleeperId: string | null } | null;
  third: { rosterId: number; sleeperId: string | null } | null;
  isComplete: boolean;
}

export async function getPlayoffWinnersFromSleeper(sleeperId: string): Promise<PlayoffWinners> {
  const [bracket, rosters] = await Promise.all([
    fetchSleeperPlayoffBracket(sleeperId),
    fetchSleeperRosters(sleeperId),
  ]);

  const rosterMap = new Map(rosters.map(r => [r.roster_id, r.owner_id]));

  // Dynamically find the final round (highest round number in bracket)
  const maxRound = Math.max(...bracket.map(m => m.r));
  
  // Championship is the first match (m=1) in the final round
  const championship = bracket.find(m => m.r === maxRound && m.m === 1);
  
  // Third place game is the second match (m=2) in the final round, if it exists
  const thirdPlaceGame = bracket.find(m => m.r === maxRound && m.m === 2);

  const isComplete = !!(championship?.w && championship?.l);

  return {
    first: championship?.w ? { rosterId: championship.w, sleeperId: rosterMap.get(championship.w) || null } : null,
    second: championship?.l ? { rosterId: championship.l, sleeperId: rosterMap.get(championship.l) || null } : null,
    third: thirdPlaceGame?.w ? { rosterId: thirdPlaceGame.w, sleeperId: rosterMap.get(thirdPlaceGame.w) || null } : null,
    isComplete,
  };
}

// Get weekly high scorers for all completed regular season weeks
export async function getWeeklyHighScorers(sleeperId: string, playoffWeekStart: number): Promise<WeeklyHighScorer[]> {
  const rosters = await fetchSleeperRosters(sleeperId);
  const rosterMap = new Map(rosters.map(r => [r.roster_id, r.owner_id]));
  
  const weeklyWinners: WeeklyHighScorer[] = [];
  
  // Check each week from 1 to playoffWeekStart - 1 (regular season)
  for (let week = 1; week < playoffWeekStart; week++) {
    try {
      const matchups = await fetchSleeperMatchups(sleeperId, week);
      
      if (!matchups || matchups.length === 0) continue;
      
      // Find highest scorer for this week
      let highestScorer: SleeperMatchup | null = null;
      for (const matchup of matchups) {
        if (matchup.points > 0 && (!highestScorer || matchup.points > highestScorer.points)) {
          highestScorer = matchup;
        }
      }
      
      if (highestScorer) {
        weeklyWinners.push({
          week,
          rosterId: highestScorer.roster_id,
          sleeperId: rosterMap.get(highestScorer.roster_id) || null,
          points: highestScorer.points,
        });
      }
    } catch (error) {
      console.log(`[AutoPayout] Could not fetch matchups for week ${week}:`, error);
    }
  }
  
  return weeklyWinners;
}

// Get season standings: best record, most points, and toilet bowl winner
export async function getSeasonStandings(sleeperId: string): Promise<SeasonStandings> {
  const [rosters, losersResponse] = await Promise.all([
    fetchSleeperRostersFull(sleeperId),
    // Fetch losers bracket for toilet bowl
    fetch(`https://api.sleeper.app/v1/league/${sleeperId}/losers_bracket`).then(r => r.ok ? r.json() : []),
  ]);
  
  const rosterMap = new Map(rosters.map(r => [r.roster_id, r.owner_id]));
  
  // Find best record (most wins, then fewest losses, then most points as tiebreaker)
  let bestRecordRoster: SleeperRosterFull | null = null;
  for (const roster of rosters) {
    if (!bestRecordRoster) {
      bestRecordRoster = roster;
      continue;
    }
    
    const currentWins = roster.settings.wins;
    const bestWins = bestRecordRoster.settings.wins;
    
    if (currentWins > bestWins) {
      bestRecordRoster = roster;
    } else if (currentWins === bestWins) {
      // Tiebreaker: fewer losses
      if (roster.settings.losses < bestRecordRoster.settings.losses) {
        bestRecordRoster = roster;
      } else if (roster.settings.losses === bestRecordRoster.settings.losses) {
        // Tiebreaker: more points
        if (roster.settings.fpts > bestRecordRoster.settings.fpts) {
          bestRecordRoster = roster;
        }
      }
    }
  }
  
  // Find most total points scored
  let mostPointsRoster: SleeperRosterFull | null = null;
  for (const roster of rosters) {
    if (!mostPointsRoster || roster.settings.fpts > mostPointsRoster.settings.fpts) {
      mostPointsRoster = roster;
    }
  }
  
  // Find toilet bowl winner (loser of consolation bracket final)
  let toiletBowlWinner: { rosterId: number; sleeperId: string | null } | null = null;
  if (losersResponse && Array.isArray(losersResponse) && losersResponse.length > 0) {
    // Find the final match in the losers bracket (highest round, match 1)
    const maxRound = Math.max(...losersResponse.map((m: any) => m.r || 0));
    const losersFinal = losersResponse.find((m: any) => m.r === maxRound && m.m === 1);
    
    // The "winner" of the losers bracket final is the toilet bowl winner
    if (losersFinal?.w) {
      toiletBowlWinner = {
        rosterId: losersFinal.w,
        sleeperId: rosterMap.get(losersFinal.w) || null,
      };
    }
  }
  
  return {
    bestRecord: bestRecordRoster ? {
      rosterId: bestRecordRoster.roster_id,
      sleeperId: rosterMap.get(bestRecordRoster.roster_id) || null,
      wins: bestRecordRoster.settings.wins,
      losses: bestRecordRoster.settings.losses,
      ties: bestRecordRoster.settings.ties || 0,
    } : null,
    mostPoints: mostPointsRoster ? {
      rosterId: mostPointsRoster.roster_id,
      sleeperId: rosterMap.get(mostPointsRoster.roster_id) || null,
      points: mostPointsRoster.settings.fpts,
    } : null,
    toiletBowlWinner,
  };
}

// Create season awards for optional dynasty prizes
export async function createSeasonAwards(
  league: League,
  season: LeagueSeason,
  members: Member[],
  playoffWinners: PlayoffWinners,
  sleeperIdToMember: Map<string, Member>
): Promise<{ created: number; errors: string[] }> {
  const results = { created: 0, errors: [] as string[] };
  
  const dynastyPrizes = league.dynastyPrizes as DynastyPrizeConfig | null;
  if (!dynastyPrizes) {
    return results;
  }
  
  const sleeperLeague = await fetchSleeperLeague(league.sleeperId);
  const playoffWeekStart = sleeperLeague.settings.playoff_week_start || 15;
  
  try {
    // Weekly High Scorer - detect all weekly winners
    if (dynastyPrizes.weeklyHighScorer?.enabled && dynastyPrizes.weeklyHighScorer.amount > 0) {
      const weeklyHighScorers = await getWeeklyHighScorers(league.sleeperId, playoffWeekStart);
      const existingWeeklyWinners = await storage.getWeeklyWinnersBySeason(season.id);
      
      for (const scorer of weeklyHighScorers) {
        // Skip if already recorded for this week
        if (existingWeeklyWinners.find(w => w.week === scorer.week)) continue;
        
        const member = scorer.sleeperId ? sleeperIdToMember.get(scorer.sleeperId) : null;
        if (!member) continue;
        
        await storage.createWeeklyWinner({
          leagueId: league.id,
          seasonId: season.id,
          week: scorer.week,
          memberId: member.id,
          memberName: member.displayName,
          points: Math.round(scorer.points * 100), // Store as cents for consistency
          amount: dynastyPrizes.weeklyHighScorer.amount,
          payoutStatus: "pending",
        });
        results.created++;
      }
    }
    
    // Season awards (best record, most points, toilet bowl, etc.)
    const standings = await getSeasonStandings(league.sleeperId);
    const existingAwards = await storage.getSeasonAwardsBySeason(season.id);
    
    // Best Record award
    if (dynastyPrizes.bestRecord?.enabled && dynastyPrizes.bestRecord.amount > 0 && standings.bestRecord) {
      if (!existingAwards.find((a: SeasonAward) => a.awardType === "best_record")) {
        const member = standings.bestRecord.sleeperId ? sleeperIdToMember.get(standings.bestRecord.sleeperId) : null;
        if (member) {
          await storage.createSeasonAward({
            leagueId: league.id,
            seasonId: season.id,
            season: season.year,
            awardType: "best_record",
            memberId: member.id,
            memberName: member.displayName,
            statValue: `${standings.bestRecord.wins}-${standings.bestRecord.losses}-${standings.bestRecord.ties}`,
            amount: dynastyPrizes.bestRecord.amount,
            payoutStatus: "pending",
          });
          results.created++;
        }
      }
    }
    
    // Most Points Scored award
    if (dynastyPrizes.mostPointsScored?.enabled && dynastyPrizes.mostPointsScored.amount > 0 && standings.mostPoints) {
      if (!existingAwards.find((a: SeasonAward) => a.awardType === "most_points")) {
        const member = standings.mostPoints.sleeperId ? sleeperIdToMember.get(standings.mostPoints.sleeperId) : null;
        if (member) {
          await storage.createSeasonAward({
            leagueId: league.id,
            seasonId: season.id,
            season: season.year,
            awardType: "most_points",
            memberId: member.id,
            memberName: member.displayName,
            statValue: `${standings.mostPoints.points.toFixed(2)} pts`,
            amount: dynastyPrizes.mostPointsScored.amount,
            payoutStatus: "pending",
          });
          results.created++;
        }
      }
    }
    
    // Toilet Bowl Winner award
    if (dynastyPrizes.toiletBowlWinner?.enabled && dynastyPrizes.toiletBowlWinner.amount > 0 && standings.toiletBowlWinner) {
      if (!existingAwards.find((a: SeasonAward) => a.awardType === "toilet_bowl")) {
        const member = standings.toiletBowlWinner.sleeperId ? sleeperIdToMember.get(standings.toiletBowlWinner.sleeperId) : null;
        if (member) {
          await storage.createSeasonAward({
            leagueId: league.id,
            seasonId: season.id,
            season: season.year,
            awardType: "toilet_bowl",
            memberId: member.id,
            memberName: member.displayName,
            statValue: "Consolation Champion",
            amount: dynastyPrizes.toiletBowlWinner.amount,
            payoutStatus: "pending",
          });
          results.created++;
        }
      }
    }
    
    // Championship Runner-Up award (from playoff winners)
    if (dynastyPrizes.championshipRunnerUp?.enabled && dynastyPrizes.championshipRunnerUp.amount > 0 && playoffWinners.second) {
      if (!existingAwards.find((a: SeasonAward) => a.awardType === "championship_runner_up")) {
        const member = playoffWinners.second.sleeperId ? sleeperIdToMember.get(playoffWinners.second.sleeperId) : null;
        if (member) {
          await storage.createSeasonAward({
            leagueId: league.id,
            seasonId: season.id,
            season: season.year,
            awardType: "championship_runner_up",
            memberId: member.id,
            memberName: member.displayName,
            statValue: "2nd Place",
            amount: dynastyPrizes.championshipRunnerUp.amount,
            payoutStatus: "pending",
          });
          results.created++;
        }
      }
    }
    
  } catch (error) {
    results.errors.push(error instanceof Error ? error.message : "Unknown error creating season awards");
  }
  
  return results;
}

// Process automatic payouts for all pending awards (weekly winners + season awards)
export async function processSeasonAwardPayouts(league: League, season: LeagueSeason): Promise<{ processed: number; errors: string[] }> {
  const results = { processed: 0, errors: [] as string[] };
  
  try {
    // Process weekly winners
    const weeklyWinners = await storage.getWeeklyWinnersBySeason(season.id);
    for (const winner of weeklyWinners) {
      if (winner.payoutStatus !== "pending") continue;
      
      // Credit the member's wallet
      const member = await storage.getMember(winner.memberId);
      if (!member?.userId) {
        results.errors.push(`Weekly winner ${winner.memberName} (week ${winner.week}) has no linked user account`);
        continue;
      }
      
      // Get current wallet balance and calculate new balance
      const currentBalance = await storage.getWalletBalance(member.userId);
      const newBalance = currentBalance + winner.amount;
      
      // Update user's wallet balance
      await storage.updateWalletBalance(member.userId, newBalance);
      
      await storage.createWalletTransaction({
        userId: member.userId,
        type: "winnings",
        amount: winner.amount,
        balanceAfter: newBalance,
        description: `Weekly High Scorer - Week ${winner.week} (${season.year})`,
        leagueId: league.id,
        leagueName: league.name,
      });
      
      await storage.updateWeeklyWinner(winner.id, { payoutStatus: "paid", paidAt: new Date() });
      results.processed++;
    }
    
    // Process season awards
    const awards = await storage.getSeasonAwardsBySeason(season.id);
    for (const award of awards) {
      if (award.payoutStatus !== "pending") continue;
      
      const member = await storage.getMember(award.memberId);
      if (!member?.userId) {
        results.errors.push(`Award winner ${award.memberName} (${award.awardType}) has no linked user account`);
        continue;
      }
      
      const awardNames: Record<string, string> = {
        best_record: "Best Record",
        most_points: "Most Points Scored",
        toilet_bowl: "Toilet Bowl Champion",
        championship_runner_up: "Championship Runner-Up",
      };
      
      // Get current wallet balance and calculate new balance
      const currentBalance = await storage.getWalletBalance(member.userId);
      const newBalance = currentBalance + award.amount;
      
      // Update user's wallet balance
      await storage.updateWalletBalance(member.userId, newBalance);
      
      await storage.createWalletTransaction({
        userId: member.userId,
        type: "winnings",
        amount: award.amount,
        balanceAfter: newBalance,
        description: `${awardNames[award.awardType] || award.awardType} Award (${season.year})`,
        leagueId: league.id,
        leagueName: league.name,
      });
      
      await storage.updateSeasonAward(award.id, { payoutStatus: "paid", paidAt: new Date() });
      results.processed++;
    }
    
  } catch (error) {
    results.errors.push(error instanceof Error ? error.message : "Unknown error processing award payouts");
  }
  
  return results;
}

export async function checkAndCreateAutoPayoutProposal(league: League, season: LeagueSeason): Promise<{ created: boolean; proposalId?: string; error?: string }> {
  if (season.autoPayoutProposalCreated) {
    return { created: false, error: "Auto payout proposal already created for this season" };
  }

  // Allow processing for active/in_progress seasons, and also for upcoming (early detection)
  // but not for already completed or cancelled seasons
  if (season.status === "completed" || season.status === "cancelled") {
    return { created: false, error: `Season is ${season.status}, cannot create auto payout` };
  }

  try {
    const winners = await getPlayoffWinnersFromSleeper(league.sleeperId);
    
    if (!winners.isComplete) {
      return { created: false, error: "Playoffs not yet complete" };
    }

    const members = await storage.getMembersByLeague(league.id);
    const sleeperIdToMember = new Map<string, Member>();
    members.forEach(m => {
      if (m.sleeperId) {
        sleeperIdToMember.set(m.sleeperId, m);
      }
    });

    const firstMember = winners.first?.sleeperId ? sleeperIdToMember.get(winners.first.sleeperId) : null;
    const secondMember = winners.second?.sleeperId ? sleeperIdToMember.get(winners.second.sleeperId) : null;
    const thirdMember = winners.third?.sleeperId ? sleeperIdToMember.get(winners.third.sleeperId) : null;

    if (!firstMember || !secondMember) {
      return { created: false, error: "Could not match Sleeper winners to league members" };
    }

    await storage.updateLeagueSeason(season.id, {
      championMemberId: firstMember.id,
      championName: firstMember.displayName,
      runnerUpMemberId: secondMember.id,
      runnerUpName: secondMember.displayName,
      thirdPlaceMemberId: thirdMember?.id || null,
      thirdPlaceName: thirdMember?.displayName || null,
      winnersDetectedAt: new Date(),
    });

    // Use season-specific payout structure if available, otherwise use league default
    const payoutStructure = (season.payoutStructure || league.payoutStructure) as { place: number; percentage?: number; amount?: number }[];
    const totalPot = season.totalPot || league.totalPot;

    // Validate totalPot is available and non-zero
    if (!totalPot || totalPot <= 0) {
      return { created: false, error: "Total pot is zero or not available. Ensure payments have been collected." };
    }

    // Validate payout structure exists
    if (!payoutStructure || payoutStructure.length === 0) {
      return { created: false, error: "No payout structure defined for this league/season" };
    }

    // Validate payout structure integrity
    const isPercentageMode = payoutStructure.some(p => p.percentage !== undefined);
    if (isPercentageMode) {
      const totalPercentage = payoutStructure.reduce((sum, p) => sum + (p.percentage || 0), 0);
      if (totalPercentage < 99 || totalPercentage > 101) { // Allow small tolerance for floating point
        return { created: false, error: `Payout percentages sum to ${totalPercentage}%, expected 100%` };
      }
    } else {
      const totalAmount = payoutStructure.reduce((sum, p) => sum + (p.amount || 0), 0);
      if (totalAmount > totalPot) {
        return { created: false, error: `Payout amounts ($${totalAmount / 100}) exceed total pot ($${totalPot / 100})` };
      }
    }

    const payouts: { memberId: string; memberName: string; place: number; amount: number }[] = [];

    // Calculate payouts, tracking total for remainder distribution
    let allocatedAmount = 0;
    for (const payout of payoutStructure) {
      let member: Member | null = null;
      if (payout.place === 1) member = firstMember;
      else if (payout.place === 2) member = secondMember;
      else if (payout.place === 3) member = thirdMember || null;

      if (!member) continue;

      const amount = payout.amount 
        ? payout.amount 
        : Math.floor((payout.percentage || 0) / 100 * totalPot);

      allocatedAmount += amount;

      payouts.push({
        memberId: member.id,
        memberName: member.displayName,
        place: payout.place,
        amount,
      });
    }

    // Distribute any remainder to 1st place to ensure total pot is fully allocated
    const remainder = totalPot - allocatedAmount;
    if (remainder > 0 && payouts.length > 0) {
      const firstPlacePayout = payouts.find(p => p.place === 1);
      if (firstPlacePayout) {
        firstPlacePayout.amount += remainder;
      } else {
        // If no 1st place for some reason, add to the first payout
        payouts[0].amount += remainder;
      }
    }

    if (payouts.length === 0) {
      return { created: false, error: "No valid payouts to create" };
    }

    const votingDeadline = new Date();
    votingDeadline.setDate(votingDeadline.getDate() + (league.votingDeadlineDays || 3));

    const proposal = await storage.createPayoutProposal({
      leagueId: league.id,
      seasonId: season.id,
      proposedBy: "system",
      proposedByName: "Automatic (Season Complete)",
      payouts,
      status: "pending",
      votingDeadline,
      approvedAt: null,
      notes: `Automatically created based on Sleeper playoff results. Champion: ${firstMember.displayName}, Runner-up: ${secondMember.displayName}${thirdMember ? `, 3rd Place: ${thirdMember.displayName}` : ""}.`,
    });

    await storage.updateLeagueSeason(season.id, {
      autoPayoutProposalCreated: true,
      autoPayoutProposalId: proposal.id,
      status: "winners_detected", // Update status to indicate winners have been detected and proposal created
    });

    await storage.createAuditLog({
      leagueId: league.id,
      userId: "system",
      userName: "System",
      action: "auto_create_payout_proposal",
      entityType: "payout_proposal",
      entityId: proposal.id,
      details: { 
        seasonId: season.id,
        payoutCount: payouts.length,
        champion: firstMember.displayName,
        runnerUp: secondMember.displayName,
        thirdPlace: thirdMember?.displayName || null,
      } as Record<string, any>,
    });

    console.log(`[AutoPayout] Created automatic payout proposal ${proposal.id} for league ${league.name} (${league.id}), season ${season.year}`);

    // Also create season awards for optional dynasty prizes
    try {
      const awardsResult = await createSeasonAwards(league, season, members, winners, sleeperIdToMember);
      if (awardsResult.created > 0) {
        console.log(`[AutoPayout] Created ${awardsResult.created} season awards for league ${league.name}`);
      }
      if (awardsResult.errors.length > 0) {
        console.log(`[AutoPayout] Season awards errors: ${awardsResult.errors.join(", ")}`);
      }
    } catch (awardError) {
      console.error(`[AutoPayout] Error creating season awards for league ${league.id}:`, awardError);
      // Don't fail the main payout proposal creation if awards fail
    }

    return { created: true, proposalId: proposal.id };

  } catch (error) {
    console.error(`[AutoPayout] Error checking/creating auto payout for league ${league.id}:`, error);
    return { created: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function runAutoPayoutCheck(): Promise<{ checked: number; created: number; errors: string[] }> {
  const results = { checked: 0, created: 0, errors: [] as string[] };

  try {
    const leagues = await storage.getAllLeagues();

    for (const league of leagues) {
      if (!league.sleeperId) continue;

      try {
        const seasons = await storage.getLeagueSeasonsByLeague(league.id);
        const currentSeason = seasons.find((s: LeagueSeason) => s.status === "active" || s.status === "in_progress");
        
        if (!currentSeason) continue;
        if (currentSeason.autoPayoutProposalCreated) continue;

        results.checked++;

        const result = await checkAndCreateAutoPayoutProposal(league, currentSeason);
        
        if (result.created) {
          results.created++;
        } else if (result.error && result.error !== "Playoffs not yet complete") {
          results.errors.push(`League ${league.name}: ${result.error}`);
        }

      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : "Unknown error";
        results.errors.push(`League ${league.name}: ${errorMsg}`);
      }
    }

  } catch (error) {
    results.errors.push(`Failed to fetch leagues: ${error instanceof Error ? error.message : "Unknown error"}`);
  }

  console.log(`[AutoPayout] Check complete: ${results.checked} checked, ${results.created} proposals created, ${results.errors.length} errors`);
  return results;
}

let autoPayoutInterval: NodeJS.Timeout | null = null;

export function startAutoPayoutScheduler(intervalMinutes: number = 60): void {
  if (autoPayoutInterval) {
    clearInterval(autoPayoutInterval);
  }

  console.log(`[AutoPayout] Starting scheduler, checking every ${intervalMinutes} minutes`);
  
  // Run initial checks
  runAutoPayoutCheck();
  autoSettleSideBets();

  autoPayoutInterval = setInterval(() => {
    runAutoPayoutCheck();
    autoSettleSideBets(); // Also run side bet settlement
  }, intervalMinutes * 60 * 1000);
}

export function stopAutoPayoutScheduler(): void {
  if (autoPayoutInterval) {
    clearInterval(autoPayoutInterval);
    autoPayoutInterval = null;
    console.log("[AutoPayout] Scheduler stopped");
  }
}

// Auto-settle side bets for completed weeks
export async function autoSettleSideBets(): Promise<{ settled: number; errors: string[] }> {
  const results = { settled: 0, errors: [] as string[] };
  
  try {
    const leagues = await storage.getAllLeagues();
    
    for (const league of leagues) {
      if (!league.sleeperId) continue;
      
      try {
        // Get pending/accepted side bets that need settlement
        const pendingBets = await db.select().from(weeklyChallenges)
          .where(and(
            eq(weeklyChallenges.leagueId, league.id),
            or(
              eq(weeklyChallenges.status, "accepted"),
              eq(weeklyChallenges.status, "funded")
            )
          ));
        
        if (pendingBets.length === 0) continue;
        
        // Group bets by week
        const betsByWeek = new Map<number, typeof pendingBets>();
        for (const bet of pendingBets) {
          if (bet.status !== "accepted" && bet.status !== "funded") continue;
          
          const weekBets = betsByWeek.get(bet.week) || [];
          weekBets.push(bet);
          betsByWeek.set(bet.week, weekBets);
        }
        
        // Get matchup results for each week with pending bets
        const weekEntries = Array.from(betsByWeek.entries());
        for (const [week, bets] of weekEntries) {
          try {
            const matchups = await fetchSleeperMatchups(league.sleeperId, week);
            
            // Create a map of roster_id to matchup (to get opponent info)
            const matchupMap = new Map<number, { points: number; matchupId: number }>();
            for (const m of matchups) {
              matchupMap.set(m.roster_id, { points: m.points, matchupId: m.matchup_id });
            }
            
            // Get rosters to map sleeper IDs
            const rosters = await fetchSleeperRosters(league.sleeperId);
            const sleeperIdToRoster = new Map<string, number>();
            for (const r of rosters) {
              if (r.owner_id) {
                sleeperIdToRoster.set(r.owner_id, r.roster_id);
              }
            }
            
            // Get members for sleeper ID mapping
            const members = await storage.getMembersByLeague(league.id);
            const memberIdToSleeperId = new Map<string, string>();
            for (const m of members) {
              if (m.sleeperId) {
                memberIdToSleeperId.set(m.id, m.sleeperId);
              }
            }
            
            for (const bet of bets) {
              try {
                // Get sleeper IDs for both players
                const challengerSleeperId = memberIdToSleeperId.get(bet.challengerId);
                const opponentSleeperId = memberIdToSleeperId.get(bet.opponentId);
                
                if (!challengerSleeperId || !opponentSleeperId) continue;
                
                const challengerRosterId = sleeperIdToRoster.get(challengerSleeperId);
                const opponentRosterId = sleeperIdToRoster.get(opponentSleeperId);
                
                if (!challengerRosterId || !opponentRosterId) continue;
                
                const challengerMatchup = matchupMap.get(challengerRosterId);
                const opponentMatchup = matchupMap.get(opponentRosterId);
                
                // Only settle if both have scores (week is complete)
                if (!challengerMatchup || !opponentMatchup || challengerMatchup.points <= 0 || opponentMatchup.points <= 0) continue;
                
                // Determine winner based on bet type
                let winnerId: string;
                const challengerScore = challengerMatchup.points;
                const opponentScore = opponentMatchup.points;
                
                if (bet.betType === "straight_up") {
                  winnerId = challengerScore > opponentScore ? bet.challengerId : bet.opponentId;
                } else if (bet.betType === "point_spread") {
                  const handicapPoints = bet.handicapPoints || 0;
                  const favorId = bet.handicapFavorId;
                  let adjustedChallenger = challengerScore;
                  let adjustedOpponent = opponentScore;
                  
                  if (favorId === bet.challengerId) {
                    adjustedChallenger -= handicapPoints;
                  } else {
                    adjustedOpponent -= handicapPoints;
                  }
                  winnerId = adjustedChallenger > adjustedOpponent ? bet.challengerId : bet.opponentId;
                } else if (bet.betType === "over_under") {
                  const line = (bet.overUnderLine || 0) / 100; // Convert from cents to decimal
                  const totalPoints = challengerScore + opponentScore;
                  const isOver = bet.overUnderPick === "over";
                  const betWon = isOver ? totalPoints > line : totalPoints < line;
                  winnerId = betWon ? bet.challengerId : bet.opponentId;
                } else {
                  winnerId = challengerScore > opponentScore ? bet.challengerId : bet.opponentId;
                }
                
                // Settle the bet
                await db.update(weeklyChallenges)
                  .set({
                    status: "settled",
                    winnerId: winnerId,
                    challengerScore: Math.round(challengerScore * 100),
                    opponentScore: Math.round(opponentScore * 100),
                    settledAt: new Date(),
                  })
                  .where(eq(weeklyChallenges.id, bet.id));
                
                // Credit winner's wallet
                const winningMember = members.find(m => m.id === winnerId);
                if (winningMember?.userId) {
                  const betAmount = bet.counterAmountCents || bet.amountCents;
                  const feeRate = 0.05; // 5% fee
                  const fee = Math.round(betAmount * feeRate);
                  const winnings = betAmount * 2 - fee;
                  
                  const currentBalance = await storage.getWalletBalance(winningMember.userId);
                  const newBalance = currentBalance + winnings;
                  await storage.updateWalletBalance(winningMember.userId, newBalance);
                  
                  await storage.createWalletTransaction({
                    userId: winningMember.userId,
                    type: "winnings",
                    amount: winnings,
                    balanceAfter: newBalance,
                    description: `Side bet won - Week ${week}`,
                    leagueId: league.id,
                    leagueName: league.name,
                  });
                }
                
                results.settled++;
              } catch (betError) {
                results.errors.push(`Bet ${bet.id}: ${betError instanceof Error ? betError.message : "Unknown error"}`);
              }
            }
          } catch (weekError) {
            results.errors.push(`Week ${week}: ${weekError instanceof Error ? weekError.message : "Unknown error"}`);
          }
        }
        
      } catch (leagueError) {
        results.errors.push(`League ${league.name}: ${leagueError instanceof Error ? leagueError.message : "Unknown error"}`);
      }
    }
    
  } catch (error) {
    results.errors.push(`Global error: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
  
  if (results.settled > 0) {
    console.log(`[AutoSettleBets] Settled ${results.settled} side bets`);
  }
  
  return results;
}
