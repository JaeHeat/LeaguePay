import { storage } from "./storage";
import { fetchSleeperRostersFull, fetchSleeperUsers, SleeperRosterFull } from "./sleeper";

interface SimulationResult {
  rosterId: number;
  teamName: string;
  playoffOdds: number;
  byeOdds: number;
  seedOneOdds: number;
  championshipOdds: number;
  wins: number;
  losses: number;
  pointsFor: number;
}

const SIMULATION_ITERATIONS = 10000;

async function runMonteCarloSimulation(
  leagueId: string,
  sleeperId: string,
  playoffTeams: number = 6
): Promise<SimulationResult[]> {
  try {
    const rosters = await fetchSleeperRostersFull(sleeperId);
    if (!rosters || rosters.length === 0) {
      console.log(`[DailyScheduler] No rosters found for league ${sleeperId}`);
      return [];
    }

    const users = await fetchSleeperUsers(sleeperId);
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const currentWeek = Math.max(...rosters.map(r => (r.settings?.wins || 0) + (r.settings?.losses || 0)), 1);
    const totalWeeks = 14;
    const remainingWeeks = Math.max(0, totalWeeks - currentWeek);

    if (remainingWeeks === 0) {
      return rosters.map(r => {
        const owner = r.owner_id ? userMap.get(r.owner_id) : undefined;
        return {
          rosterId: r.roster_id,
          teamName: owner?.display_name || `Team ${r.roster_id}`,
          playoffOdds: 0,
          byeOdds: 0,
          seedOneOdds: 0,
          championshipOdds: 0,
          wins: r.settings?.wins || 0,
          losses: r.settings?.losses || 0,
          pointsFor: r.settings?.fpts || 0,
        };
      });
    }

    const teamStats = rosters.map(r => {
      const owner = r.owner_id ? userMap.get(r.owner_id) : undefined;
      return {
        rosterId: r.roster_id,
        teamName: owner?.display_name || `Team ${r.roster_id}`,
        wins: r.settings?.wins || 0,
        losses: r.settings?.losses || 0,
        pointsFor: r.settings?.fpts || 0,
        avgPoints: (r.settings?.fpts || 100) / Math.max(currentWeek, 1),
        playoffCount: 0,
        byeCount: 0,
        seedOneCount: 0,
        championshipCount: 0,
      };
    });

    for (let sim = 0; sim < SIMULATION_ITERATIONS; sim++) {
      const simResults = teamStats.map(t => ({
        rosterId: t.rosterId,
        wins: t.wins,
        pointsFor: t.pointsFor,
      }));

      for (let week = 0; week < remainingWeeks; week++) {
        for (const team of simResults) {
          const baseWinRate = 0.5;
          const teamData = teamStats.find(t => t.rosterId === team.rosterId);
          const skillBonus = teamData ? (teamData.avgPoints - 100) / 200 : 0;
          const winChance = Math.max(0.2, Math.min(0.8, baseWinRate + skillBonus + (Math.random() - 0.5) * 0.3));
          
          if (Math.random() < winChance) {
            team.wins++;
            team.pointsFor += teamData?.avgPoints || 100;
          } else {
            team.pointsFor += (teamData?.avgPoints || 100) * 0.8;
          }
        }
      }

      simResults.sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.pointsFor - a.pointsFor;
      });

      for (let i = 0; i < Math.min(playoffTeams, simResults.length); i++) {
        const team = teamStats.find(t => t.rosterId === simResults[i].rosterId);
        if (team) {
          team.playoffCount++;
          if (i === 0) {
            team.seedOneCount++;
            team.byeCount++;
          } else if (i === 1) {
            team.byeCount++;
          }
          if (i < 4) {
            team.championshipCount += 0.25;
          }
        }
      }
    }

    return teamStats.map(t => ({
      rosterId: t.rosterId,
      teamName: t.teamName,
      playoffOdds: Math.round((t.playoffCount / SIMULATION_ITERATIONS) * 1000) / 10,
      byeOdds: Math.round((t.byeCount / SIMULATION_ITERATIONS) * 1000) / 10,
      seedOneOdds: Math.round((t.seedOneCount / SIMULATION_ITERATIONS) * 1000) / 10,
      championshipOdds: Math.round((t.championshipCount / SIMULATION_ITERATIONS) * 1000) / 10,
      wins: t.wins,
      losses: t.losses,
      pointsFor: t.pointsFor,
    }));
  } catch (error: any) {
    console.error(`[DailyScheduler] Simulation error for ${sleeperId}:`, error.message);
    return [];
  }
}

export async function runDailyPlayoffSimulations(): Promise<{
  leaguesProcessed: number;
  errors: number;
}> {
  const results = { leaguesProcessed: 0, errors: 0 };
  
  console.log("[DailyScheduler] Starting daily playoff probability simulations...");
  
  try {
    const leagues = await storage.getAllLeagues();
    
    for (const league of leagues) {
      if (!league.sleeperId) continue;
      
      try {
        const simResults = await runMonteCarloSimulation(
          league.id,
          league.sleeperId,
          6
        );
        
        if (simResults.length === 0) continue;

        const simulation = await storage.createPlayoffSimulation({
          leagueId: league.id,
          week: getCurrentNFLWeek(),
          season: league.season || new Date().getFullYear().toString(),
          simulationCount: SIMULATION_ITERATIONS,
        });

        const probabilities = simResults.map(r => ({
          simulationId: simulation.id,
          leagueId: league.id,
          rosterId: r.rosterId,
          teamName: r.teamName,
          playoffOdds: r.playoffOdds,
          byeOdds: r.byeOdds,
          seedOneOdds: r.seedOneOdds,
          championshipOdds: r.championshipOdds,
          wins: r.wins,
          losses: r.losses,
          pointsFor: r.pointsFor,
        }));

        await storage.createTeamProbabilities(probabilities);
        
        results.leaguesProcessed++;
        console.log(`[DailyScheduler] Completed simulation for league "${league.name}"`);
      } catch (err: any) {
        console.error(`[DailyScheduler] Error simulating league ${league.id}:`, err.message);
        results.errors++;
      }
    }
  } catch (error: any) {
    console.error("[DailyScheduler] Failed to run daily simulations:", error.message);
  }
  
  console.log(`[DailyScheduler] Daily simulations complete: ${results.leaguesProcessed} leagues, ${results.errors} errors`);
  
  return results;
}

function getCurrentNFLWeek(): number {
  const now = new Date();
  const seasonStart = new Date(now.getFullYear(), 8, 5);
  if (now < seasonStart) {
    return 1;
  }
  const weeksSinceStart = Math.floor((now.getTime() - seasonStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
  return Math.min(Math.max(1, weeksSinceStart + 1), 18);
}

let dailyInterval: NodeJS.Timeout | null = null;

export function startDailyScheduler(): void {
  if (dailyInterval) {
    clearInterval(dailyInterval);
  }
  
  console.log("[DailyScheduler] Starting daily scheduler (runs every 24 hours at 6 AM)");
  
  const now = new Date();
  const next6AM = new Date(now);
  next6AM.setHours(6, 0, 0, 0);
  if (now > next6AM) {
    next6AM.setDate(next6AM.getDate() + 1);
  }
  const msUntil6AM = next6AM.getTime() - now.getTime();
  
  setTimeout(() => {
    runDailyPlayoffSimulations();
    
    dailyInterval = setInterval(() => {
      runDailyPlayoffSimulations();
    }, 24 * 60 * 60 * 1000);
  }, msUntil6AM);
  
  console.log(`[DailyScheduler] First run scheduled in ${Math.round(msUntil6AM / 1000 / 60)} minutes`);
}

export function stopDailyScheduler(): void {
  if (dailyInterval) {
    clearInterval(dailyInterval);
    dailyInterval = null;
    console.log("[DailyScheduler] Stopped daily scheduler");
  }
}
