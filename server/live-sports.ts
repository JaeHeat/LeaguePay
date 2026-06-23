import { storage } from "./storage";

interface ESPNLinescoreItem {
  value: number;
}

interface ESPNGame {
  id: string;
  name: string;
  shortName: string;
  date: string;
  status: {
    type: {
      id: string;
      name: string;
      state: string;
      completed: boolean;
      description: string;
    };
    period: number;
    displayClock: string;
  };
  competitions: Array<{
    id: string;
    date: string;
    competitors: Array<{
      id: string;
      homeAway: "home" | "away";
      score: string;
      team: {
        id: string;
        name: string;
        abbreviation: string;
        displayName: string;
      };
      linescores?: ESPNLinescoreItem[];
    }>;
    status: {
      period: number;
      type: {
        completed: boolean;
        state: string;
      };
    };
  }>;
}

interface ESPNScoreboard {
  events: ESPNGame[];
}

interface QuarterScores {
  q1: { home: number; away: number } | null;
  q2: { home: number; away: number } | null;
  q3: { home: number; away: number } | null;
  q4: { home: number; away: number } | null;
}

interface GameScore {
  gameId: string;
  homeTeam: string;
  homeAbbreviation: string;
  awayTeam: string;
  awayAbbreviation: string;
  homeScore: number;
  awayScore: number;
  period: number;
  isComplete: boolean;
  isLive: boolean;
  status: string;
  quarterScores: QuarterScores;
}

function calculateCumulativeScore(linescores: ESPNLinescoreItem[] | undefined, throughQuarter: number): number {
  if (!linescores || linescores.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < Math.min(throughQuarter, linescores.length); i++) {
    total += linescores[i]?.value || 0;
  }
  return total;
}

export async function fetchNFLScoreboard(): Promise<GameScore[]> {
  try {
    const response = await fetch(
      "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"
    );
    
    if (!response.ok) {
      console.error("[LiveSports] ESPN API error:", response.status);
      return [];
    }
    
    const data: ESPNScoreboard = await response.json();
    
    return data.events.map(game => {
      const competition = game.competitions[0];
      const homeTeam = competition.competitors.find(c => c.homeAway === "home");
      const awayTeam = competition.competitors.find(c => c.homeAway === "away");
      
      const homeLinescores = homeTeam?.linescores;
      const awayLinescores = awayTeam?.linescores;
      
      const quarterScores: QuarterScores = {
        q1: homeLinescores && homeLinescores.length >= 1 ? {
          home: calculateCumulativeScore(homeLinescores, 1),
          away: calculateCumulativeScore(awayLinescores, 1),
        } : null,
        q2: homeLinescores && homeLinescores.length >= 2 ? {
          home: calculateCumulativeScore(homeLinescores, 2),
          away: calculateCumulativeScore(awayLinescores, 2),
        } : null,
        q3: homeLinescores && homeLinescores.length >= 3 ? {
          home: calculateCumulativeScore(homeLinescores, 3),
          away: calculateCumulativeScore(awayLinescores, 3),
        } : null,
        q4: homeLinescores && homeLinescores.length >= 4 ? {
          home: calculateCumulativeScore(homeLinescores, 4),
          away: calculateCumulativeScore(awayLinescores, 4),
        } : null,
      };
      
      return {
        gameId: game.id,
        homeTeam: homeTeam?.team.displayName || homeTeam?.team.name || "Home",
        homeAbbreviation: homeTeam?.team.abbreviation || "",
        awayTeam: awayTeam?.team.displayName || awayTeam?.team.name || "Away",
        awayAbbreviation: awayTeam?.team.abbreviation || "",
        homeScore: parseInt(homeTeam?.score || "0", 10),
        awayScore: parseInt(awayTeam?.score || "0", 10),
        period: game.status.period,
        isComplete: game.status.type.completed,
        isLive: game.status.type.state === "in",
        status: game.status.type.description,
        quarterScores,
      };
    });
  } catch (error: any) {
    console.error("[LiveSports] Failed to fetch NFL scores:", error.message);
    return [];
  }
}

export async function updateSquaresFromLiveScores(): Promise<{
  updated: number;
  grids: string[];
}> {
  const results = { updated: 0, grids: [] as string[] };
  
  try {
    const liveGames = await fetchNFLScoreboard();
    
    if (liveGames.length === 0) {
      return results;
    }
    
    const activeGrids = await storage.getActiveSquaresGrids();
    
    for (const grid of activeGrids) {
      if (grid.status !== "live" && grid.status !== "locked") continue;
      if (!grid.numbersAssignedAt) continue;
      
      const matchingGame = liveGames.find(game => {
        const gridHomeLower = grid.homeTeam.toLowerCase();
        const gridAwayLower = grid.awayTeam.toLowerCase();
        
        const homeMatch = game.homeAbbreviation.toLowerCase() === gridHomeLower ||
                          game.homeTeam.toLowerCase().includes(gridHomeLower) ||
                          gridHomeLower.includes(game.homeTeam.toLowerCase()) ||
                          gridHomeLower.includes(game.homeAbbreviation.toLowerCase());
        const awayMatch = game.awayAbbreviation.toLowerCase() === gridAwayLower ||
                          game.awayTeam.toLowerCase().includes(gridAwayLower) ||
                          gridAwayLower.includes(game.awayTeam.toLowerCase()) ||
                          gridAwayLower.includes(game.awayAbbreviation.toLowerCase());
        return homeMatch && awayMatch;
      });
      
      if (!matchingGame) continue;
      if (!matchingGame.isLive && !matchingGame.isComplete) continue;
      
      const quarterTrackingKey = `${matchingGame.gameId}_${grid.id}`;
      const previousQuarter = lastKnownQuarters.get(quarterTrackingKey) ?? 0;
      const currentQuarter = matchingGame.isComplete ? 5 : matchingGame.period;
      
      if (currentQuarter > previousQuarter && previousQuarter > 0) {
        const endedQuarter = previousQuarter;
        const quarterLabel = endedQuarter <= 4 ? `Q${endedQuarter}` : "Final";
        
        try {
          const allSquares = await storage.getSquaresByGrid(grid.id);
          const participantUserIds = new Set<string>();
          for (const sq of allSquares) {
            if (sq.userId) {
              participantUserIds.add(sq.userId);
            }
          }
          
          for (const userId of Array.from(participantUserIds)) {
            await storage.createNotification({
              userId,
              type: "quarter_update",
              title: "Quarter Update!",
              message: `${matchingGame.awayTeam} vs ${matchingGame.homeTeam} - End of ${quarterLabel}! Check your squares.`,
              category: "games",
              actionUrl: `/squares/${grid.id}`,
            });
          }
          
          console.log(`[LiveSports] Sent quarter-end notifications for "${grid.name}" - End of ${quarterLabel} to ${participantUserIds.size} participants`);
        } catch (err: any) {
          console.error(`[LiveSports] Failed to send quarter notifications for "${grid.name}":`, err.message);
        }
      }
      
      lastKnownQuarters.set(quarterTrackingKey, currentQuarter);
      
      if (grid.status === "locked" && (matchingGame.isLive || matchingGame.isComplete)) {
        await storage.updateSquaresGrid(grid.id, { status: "live" });
      }
      
      const currentPeriod = matchingGame.period;
      const qs = matchingGame.quarterScores;
      
      if (qs.q1 && grid.q1HomeScore === null && currentPeriod > 1) {
        await processQuarterPayout(grid, "q1", qs.q1.home, qs.q1.away);
        results.updated++;
        results.grids.push(grid.name);
        console.log(`[LiveSports] Processed Q1 for grid "${grid.name}": ${qs.q1.home}-${qs.q1.away}`);
      }
      
      if (qs.q2 && grid.q2HomeScore === null && currentPeriod > 2) {
        await processQuarterPayout(grid, "q2", qs.q2.home, qs.q2.away);
        results.updated++;
        results.grids.push(grid.name);
        console.log(`[LiveSports] Processed Q2 for grid "${grid.name}": ${qs.q2.home}-${qs.q2.away}`);
      }
      
      if (qs.q3 && grid.q3HomeScore === null && currentPeriod > 3) {
        await processQuarterPayout(grid, "q3", qs.q3.home, qs.q3.away);
        results.updated++;
        results.grids.push(grid.name);
        console.log(`[LiveSports] Processed Q3 for grid "${grid.name}": ${qs.q3.home}-${qs.q3.away}`);
      }
      
      if (matchingGame.isComplete && grid.finalHomeScore === null) {
        await processQuarterPayout(grid, "final", matchingGame.homeScore, matchingGame.awayScore);
        results.updated++;
        results.grids.push(grid.name);
        console.log(`[LiveSports] Processed Final for grid "${grid.name}": ${matchingGame.homeScore}-${matchingGame.awayScore}`);
      }
    }
  } catch (error: any) {
    console.error("[LiveSports] Error updating squares:", error.message);
  }
  
  return results;
}

async function processQuarterPayout(
  grid: any,
  quarter: "q1" | "q2" | "q3" | "final",
  homeScore: number,
  awayScore: number
): Promise<void> {
  const scoreUpdate: any = {};
  switch (quarter) {
    case "q1":
      scoreUpdate.q1HomeScore = homeScore;
      scoreUpdate.q1AwayScore = awayScore;
      break;
    case "q2":
      scoreUpdate.q2HomeScore = homeScore;
      scoreUpdate.q2AwayScore = awayScore;
      break;
    case "q3":
      scoreUpdate.q3HomeScore = homeScore;
      scoreUpdate.q3AwayScore = awayScore;
      break;
    case "final":
      scoreUpdate.finalHomeScore = homeScore;
      scoreUpdate.finalAwayScore = awayScore;
      break;
  }
  
  await storage.updateSquaresGrid(grid.id, scoreUpdate);
  
  const homeDigit = homeScore % 10;
  const awayDigit = awayScore % 10;
  
  const homeNumbers = grid.homeNumbers as number[];
  const awayNumbers = grid.awayNumbers as number[];
  
  const winningRow = homeNumbers.indexOf(homeDigit);
  const winningCol = awayNumbers.indexOf(awayDigit);
  
  const winningSquare = await storage.getSquareByPosition(grid.id, winningRow, winningCol);
  
  const allSquares = await storage.getSquaresByGrid(grid.id);
  const soldCount = allSquares.filter(s => s.userId).length;
  const totalPot = soldCount * grid.pricePerSquare;
  const prizePool = Math.round(totalPot * (1 - grid.platformFeePercent / 100));
  
  let quarterPercent = 0;
  switch (quarter) {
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
  
  if (winningSquare?.userId) {
    await storage.createSquaresPayout({
      gridId: grid.id,
      quarter,
      isReverse: false,
      winningRow,
      winningCol,
      homeScore,
      awayScore,
      userId: winningSquare.userId,
      amount: normalPayout,
      status: "pending",
    });
    
    const winnerNewBalance = (await storage.adjustWalletBalance(winningSquare.userId, normalPayout, { allowNegative: true })) ?? 0;
    await storage.createWalletTransaction({
      userId: winningSquare.userId,
      type: "squares_winnings",
      amount: normalPayout,
      balanceAfter: winnerNewBalance,
      description: `${quarter.toUpperCase()} winner in "${grid.name}" (${homeScore}-${awayScore})`,
    });
    
    await storage.createNotification({
      userId: winningSquare.userId,
      type: "squares_winner",
      title: "You Won!",
      message: `You won $${(normalPayout / 100).toFixed(2)} for ${quarter.toUpperCase()} in "${grid.name}"!`,
    });
  }
  
  if (grid.reverseEnabled && reversePayout > 0) {
    const reverseRow = homeNumbers.indexOf(awayDigit);
    const reverseCol = awayNumbers.indexOf(homeDigit);
    const reverseSquare = await storage.getSquareByPosition(grid.id, reverseRow, reverseCol);
    
    if (reverseSquare?.userId) {
      await storage.createSquaresPayout({
        gridId: grid.id,
        quarter,
        isReverse: true,
        winningRow: reverseRow,
        winningCol: reverseCol,
        homeScore,
        awayScore,
        userId: reverseSquare.userId,
        amount: reversePayout,
        status: "pending",
      });
      
      const reverseNewBalance = (await storage.adjustWalletBalance(reverseSquare.userId, reversePayout, { allowNegative: true })) ?? 0;
      await storage.createWalletTransaction({
        userId: reverseSquare.userId,
        type: "squares_winnings",
        amount: reversePayout,
        balanceAfter: reverseNewBalance,
        description: `${quarter.toUpperCase()} reverse winner in "${grid.name}" (${homeScore}-${awayScore})`,
      });
      
      await storage.createNotification({
        userId: reverseSquare.userId,
        type: "squares_winner",
        title: "Reverse Winner!",
        message: `You won $${(reversePayout / 100).toFixed(2)} for ${quarter.toUpperCase()} reverse in "${grid.name}"!`,
      });
    }
  }
  
  if (quarter === "final") {
    await storage.updateSquaresGrid(grid.id, { 
      status: "completed",
      completedAt: new Date(),
    });
  }
}

const lastKnownQuarters: Map<string, number> = new Map();

let liveScoreInterval: NodeJS.Timeout | null = null;

export function startLiveScoreUpdater(intervalSeconds: number = 30): void {
  if (liveScoreInterval) {
    clearInterval(liveScoreInterval);
  }
  
  console.log(`[LiveSports] Starting live score updater (every ${intervalSeconds} seconds)`);
  
  // Re-entrancy guard: the 30s ESPN poll can take longer than one interval; skip overlapping runs.
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const result = await updateSquaresFromLiveScores();
      if (result.updated > 0) {
        console.log(`[LiveSports] Updated ${result.updated} grids: ${result.grids.join(", ")}`);
      }
    } catch (err) {
      console.error("[LiveSports] Updater tick error:", err);
    } finally {
      running = false;
    }
  };

  void tick();

  liveScoreInterval = setInterval(() => { void tick(); }, intervalSeconds * 1000);
}

export function stopLiveScoreUpdater(): void {
  if (liveScoreInterval) {
    clearInterval(liveScoreInterval);
    liveScoreInterval = null;
    console.log("[LiveSports] Stopped live score updater");
  }
}
