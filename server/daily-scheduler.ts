import { storage } from "./storage";
import { runPlayoffSimulation } from "./simulation";

// The nightly job delegates entirely to server/simulation.ts (the single real Monte Carlo engine
// that uses the actual Sleeper schedule). A cruder in-house simulator that fabricated matchups and
// wrote to the same team_probabilities table was removed to eliminate conflicting odds.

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
        // Delegate to the single real engine (server/simulation.ts) — it pulls the actual Sleeper
        // schedule, runs the Monte Carlo, and persists team probabilities itself. This replaces a
        // cruder in-house simulator that fabricated matchups and clobbered the same table, so the
        // nightly odds and the on-demand odds no longer disagree.
        await runPlayoffSimulation(league.id, league.sleeperId);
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
  
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runDailyPlayoffSimulations();
    } catch (err) {
      console.error("[DailyScheduler] Tick error:", err);
    } finally {
      running = false;
    }
  };

  setTimeout(() => {
    void tick();
    dailyInterval = setInterval(() => { void tick(); }, 24 * 60 * 60 * 1000);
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
