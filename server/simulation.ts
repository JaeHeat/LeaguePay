import { storage } from "./storage";
import { fetchSimulationData, type SimulationLeagueData, type SleeperRosterFull, type SleeperMatchup, type SleeperUser } from "./sleeper";
import type { InsertTeamProbability } from "@shared/schema";

const SIMULATIONS = 10_000;

interface Standing {
  rosterId: number;
  ownerId: string | null;
  teamName: string;
  avatarUrl: string | null;
  wins: number;
  losses: number;
  pointsFor: number;
  remainingGames: number;
}

interface SimulationResult {
  madePlayoffs: boolean;
  seed: number;
  earnedBye: boolean;
  wonChampionship: boolean;
}

interface RemainingMatchup {
  week: number;
  team1RosterId: number;
  team2RosterId: number;
}

export async function runPlayoffSimulation(leagueId: string, sleeperId: string) {
  console.log(`[Simulation] Starting simulation for league ${leagueId}`);
  
  const data = await fetchSimulationData(sleeperId);
  const { league, rosters, users, currentWeek, playoffWeekStart, schedule } = data;
  
  const userMap = new Map(users.map(u => [u.user_id, u]));
  
  const playoffSpots = league.settings.playoff_teams || 6;
  const byeSpots = Math.min(2, Math.floor(playoffSpots / 2));
  
  const standings = buildStandings(rosters, userMap, currentWeek, playoffWeekStart);
  const powerRatings = calculatePowerRatings(standings, rosters);
  const remainingSchedule = buildRemainingSchedule(schedule, currentWeek, playoffWeekStart);
  
  const previousSimulation = await storage.getLatestSimulation(leagueId);
  let previousProbabilities: Map<number, InsertTeamProbability> | null = null;
  
  if (previousSimulation) {
    const prevProbs = await storage.getTeamProbabilitiesBySimulation(previousSimulation.id);
    previousProbabilities = new Map(prevProbs.map(p => [p.rosterId, p]));
  }
  
  const simulation = await storage.createPlayoffSimulation({
    leagueId,
    week: currentWeek,
    season: league.season,
    simulationCount: SIMULATIONS,
    playoffSpots,
    byeSpots,
    runAt: new Date(),
  });
  
  const results = await runMonteCarloSimulation(
    standings,
    remainingSchedule,
    powerRatings,
    playoffSpots,
    byeSpots
  );
  
  const teamProbabilities = buildTeamProbabilities(
    simulation.id,
    leagueId,
    standings,
    results,
    powerRatings,
    remainingSchedule,
    playoffSpots,
    previousProbabilities
  );
  
  await storage.createTeamProbabilities(teamProbabilities);
  
  console.log(`[Simulation] Completed simulation ${simulation.id} for league ${leagueId}`);
  
  return simulation.id;
}

function buildStandings(
  rosters: SleeperRosterFull[],
  userMap: Map<string, SleeperUser>,
  currentWeek: number,
  playoffWeekStart: number
): Standing[] {
  return rosters.map(roster => {
    const user = roster.owner_id ? userMap.get(roster.owner_id) : null;
    const wins = roster.settings?.wins || 0;
    const losses = roster.settings?.losses || 0;
    const gamesPlayed = wins + losses;
    const remainingGames = Math.max(0, playoffWeekStart - 1 - gamesPlayed);
    
    const fpts = roster.settings?.fpts || 0;
    const fptsDecimal = roster.settings?.fpts_decimal || 0;
    const pointsFor = Math.round(fpts + (fptsDecimal / 100));
    
    return {
      rosterId: roster.roster_id,
      ownerId: roster.owner_id,
      teamName: user?.display_name || `Team ${roster.roster_id}`,
      avatarUrl: user?.avatar ? `https://sleepercdn.com/avatars/${user.avatar}` : null,
      wins,
      losses,
      pointsFor,
      remainingGames,
    };
  });
}

function calculatePowerRatings(
  standings: Standing[],
  rosters: SleeperRosterFull[]
): Map<number, number> {
  const powerRatings = new Map<number, number>();
  
  const allPPG: number[] = [];
  const rosterPPG = new Map<number, number>();
  
  for (const standing of standings) {
    const gamesPlayed = standing.wins + standing.losses;
    const seasonPPG = gamesPlayed > 0 ? standing.pointsFor / gamesPlayed : 100;
    allPPG.push(seasonPPG);
    rosterPPG.set(standing.rosterId, seasonPPG);
  }
  
  const avgPPG = allPPG.length > 0 ? allPPG.reduce((a, b) => a + b, 0) / allPPG.length : 100;
  
  for (const standing of standings) {
    const seasonPPG = rosterPPG.get(standing.rosterId) || 100;
    
    const opponents: number[] = [];
    for (const other of standings) {
      if (other.rosterId !== standing.rosterId) {
        opponents.push(rosterPPG.get(other.rosterId) || 100);
      }
    }
    const avgOpponentPPG = opponents.length > 0 ? opponents.reduce((a, b) => a + b, 0) / opponents.length : avgPPG;
    const projectedPPG = seasonPPG * (avgPPG / Math.max(avgOpponentPPG, 50));
    
    const powerRating = Math.round(((0.5 * seasonPPG) + (0.5 * projectedPPG)) * 10);
    powerRatings.set(standing.rosterId, powerRating);
  }
  
  return powerRatings;
}

function buildRemainingSchedule(
  schedule: Map<number, SleeperMatchup[]>,
  currentWeek: number,
  playoffWeekStart: number
): RemainingMatchup[] {
  const remaining: RemainingMatchup[] = [];
  
  for (let week = currentWeek; week < playoffWeekStart; week++) {
    const matchups = schedule.get(week);
    if (!matchups) continue;
    
    const matchupGroups = new Map<number, number[]>();
    for (const m of matchups) {
      if (!matchupGroups.has(m.matchup_id)) {
        matchupGroups.set(m.matchup_id, []);
      }
      matchupGroups.get(m.matchup_id)!.push(m.roster_id);
    }
    
    Array.from(matchupGroups.entries()).forEach(([matchupId, rosterIds]) => {
      if (rosterIds.length === 2) {
        remaining.push({
          week,
          team1RosterId: rosterIds[0],
          team2RosterId: rosterIds[1],
        });
      }
    });
  }
  
  return remaining;
}

export interface LockedResult {
  week: number;
  team1RosterId: number;
  team2RosterId: number;
  winnerId: number;
}

async function runMonteCarloSimulation(
  standings: Standing[],
  remainingSchedule: RemainingMatchup[],
  powerRatings: Map<number, number>,
  playoffSpots: number,
  byeSpots: number,
  lockedResults?: LockedResult[]
): Promise<Map<number, SimulationResult[]>> {
  const results = new Map<number, SimulationResult[]>();
  
  const lockedMap = new Map<string, number>();
  if (lockedResults) {
    for (const lr of lockedResults) {
      const key = `${lr.week}-${Math.min(lr.team1RosterId, lr.team2RosterId)}-${Math.max(lr.team1RosterId, lr.team2RosterId)}`;
      lockedMap.set(key, lr.winnerId);
    }
  }
  
  for (const standing of standings) {
    results.set(standing.rosterId, []);
  }
  
  for (let i = 0; i < SIMULATIONS; i++) {
    // Yield to the event loop periodically so this CPU-bound 10k-iteration sim doesn't starve
    // other requests (it runs in the daily 6 AM job).
    if (i > 0 && i % 1000 === 0) await new Promise<void>((r) => setImmediate(r));
    const simStandings = standings.map(s => ({ ...s }));

    for (const matchup of remainingSchedule) {
      const key = `${matchup.week}-${Math.min(matchup.team1RosterId, matchup.team2RosterId)}-${Math.max(matchup.team1RosterId, matchup.team2RosterId)}`;
      const lockedWinner = lockedMap.get(key);
      const winner = lockedWinner !== undefined
        ? lockedWinner
        : simulateGame(matchup.team1RosterId, matchup.team2RosterId, powerRatings);
      
      const winnerStanding = simStandings.find(s => s.rosterId === winner);
      const loserRosterId = winner === matchup.team1RosterId ? matchup.team2RosterId : matchup.team1RosterId;
      const loserStanding = simStandings.find(s => s.rosterId === loserRosterId);
      
      if (winnerStanding) winnerStanding.wins++;
      if (loserStanding) loserStanding.losses++;
    }
    
    const finalStandings = applyTiebreakers(simStandings);
    
    const playoffTeams = finalStandings.slice(0, playoffSpots);
    const champion = simulatePlayoffs(playoffTeams, powerRatings, byeSpots);
    
    for (let seed = 0; seed < finalStandings.length; seed++) {
      const team = finalStandings[seed];
      results.get(team.rosterId)!.push({
        madePlayoffs: seed < playoffSpots,
        seed: seed + 1,
        earnedBye: seed < byeSpots,
        wonChampionship: team.rosterId === champion,
      });
    }
  }
  
  return results;
}

function simulateGame(team1Id: number, team2Id: number, powerRatings: Map<number, number>): number {
  const power1 = powerRatings.get(team1Id) || 1000;
  const power2 = powerRatings.get(team2Id) || 1000;
  
  const winProb1 = power1 / (power1 + power2);
  const roll = Math.random();
  
  return roll < winProb1 ? team1Id : team2Id;
}

function applyTiebreakers(standings: Standing[]): Standing[] {
  return [...standings].sort((a, b) => {
    if (a.wins !== b.wins) {
      return b.wins - a.wins;
    }
    if (a.pointsFor !== b.pointsFor) {
      return b.pointsFor - a.pointsFor;
    }
    return Math.random() - 0.5;
  });
}

function simulatePlayoffs(
  playoffTeams: Standing[],
  powerRatings: Map<number, number>,
  byeSpots: number
): number {
  if (playoffTeams.length === 0) return -1;
  if (playoffTeams.length === 1) return playoffTeams[0].rosterId;
  
  let bracket = [...playoffTeams];
  
  if (byeSpots > 0 && bracket.length > byeSpots) {
    const byeTeams = bracket.slice(0, byeSpots);
    const firstRoundTeams = bracket.slice(byeSpots);
    
    const firstRoundWinners = simulateRound(firstRoundTeams, powerRatings);
    bracket = [...byeTeams, ...firstRoundWinners];
  }
  
  while (bracket.length > 1) {
    bracket = simulateRound(bracket, powerRatings);
  }
  
  return bracket[0].rosterId;
}

function simulateRound(teams: Standing[], powerRatings: Map<number, number>): Standing[] {
  const winners: Standing[] = [];
  
  for (let i = 0; i < teams.length / 2; i++) {
    const highSeed = teams[i];
    const lowSeed = teams[teams.length - 1 - i];
    
    if (!lowSeed) {
      winners.push(highSeed);
      continue;
    }
    
    const winnerId = simulateGame(highSeed.rosterId, lowSeed.rosterId, powerRatings);
    winners.push(winnerId === highSeed.rosterId ? highSeed : lowSeed);
  }
  
  return winners;
}

function buildTeamProbabilities(
  simulationId: string,
  leagueId: string,
  standings: Standing[],
  results: Map<number, SimulationResult[]>,
  powerRatings: Map<number, number>,
  remainingSchedule: RemainingMatchup[],
  playoffSpots: number,
  previousProbabilities: Map<number, InsertTeamProbability> | null
): InsertTeamProbability[] {
  const sortedStandings = applyTiebreakers([...standings]);
  
  return standings.map(standing => {
    const simResults = results.get(standing.rosterId) || [];
    const total = simResults.length || 1;
    
    const playoffCount = simResults.filter(r => r.madePlayoffs).length;
    const byeCount = simResults.filter(r => r.earnedBye).length;
    const firstSeedCount = simResults.filter(r => r.seed === 1).length;
    const champCount = simResults.filter(r => r.wonChampionship).length;
    
    const playoffOdds = Math.round((playoffCount / total) * 100);
    const byeOdds = Math.round((byeCount / total) * 100);
    const firstSeedOdds = Math.round((firstSeedCount / total) * 100);
    const championshipOdds = Math.round((champCount / total) * 100);
    
    const prev = previousProbabilities?.get(standing.rosterId);
    
    const opponentMatches = remainingSchedule.filter(
      m => m.team1RosterId === standing.rosterId || m.team2RosterId === standing.rosterId
    );
    
    const remainingScheduleData = opponentMatches.map(match => {
      const opponentId = match.team1RosterId === standing.rosterId 
        ? match.team2RosterId 
        : match.team1RosterId;
      const opponent = standings.find(s => s.rosterId === opponentId);
      const opponentPower = powerRatings.get(opponentId) || 1000;
      const myPower = powerRatings.get(standing.rosterId) || 1000;
      const winProb = Math.round((myPower / (myPower + opponentPower)) * 100);
      
      return {
        week: match.week,
        opponentRosterId: opponentId,
        opponentName: opponent?.teamName || `Team ${opponentId}`,
        opponentPower: opponentPower,
        winProbability: winProb,
      };
    });
    
    const avgOpponentPower = remainingScheduleData.length > 0
      ? remainingScheduleData.reduce((sum, r) => sum + r.opponentPower, 0) / remainingScheduleData.length
      : 1000;
    const leagueAvgPower = Array.from(powerRatings.values()).reduce((a, b) => a + b, 0) / powerRatings.size;
    const sos = Math.round((avgOpponentPower / leagueAvgPower) * 100);
    
    const currentRank = sortedStandings.findIndex(s => s.rosterId === standing.rosterId);
    const bubbleTeam = sortedStandings[playoffSpots];
    const lastPlayoffTeam = sortedStandings[playoffSpots - 1];
    
    let magicNumber: number | null = null;
    let eliminationNumber: number | null = null;
    
    if (bubbleTeam) {
      const bubbleMaxWins = bubbleTeam.wins + bubbleTeam.remainingGames;
      magicNumber = Math.min(bubbleMaxWins - standing.wins + 1, standing.remainingGames);
      if (magicNumber <= 0) magicNumber = null;
    }
    
    if (lastPlayoffTeam) {
      const maxWins = standing.wins + standing.remainingGames;
      if (lastPlayoffTeam.wins > maxWins) {
        eliminationNumber = 0;
      } else {
        const winsNeeded = lastPlayoffTeam.wins - standing.wins;
        eliminationNumber = standing.remainingGames - winsNeeded + 1;
        if (eliminationNumber <= 0) eliminationNumber = null;
      }
    }
    
    const scenarios: { type: 'clinched' | 'eliminated' | 'control_destiny' | 'need_help'; description: string }[] = [];
    
    if (playoffOdds === 100) {
      scenarios.push({ type: 'clinched', description: 'Clinched playoff berth' });
    } else if (playoffOdds === 0) {
      scenarios.push({ type: 'eliminated', description: 'Eliminated from playoff contention' });
    } else if (playoffOdds >= 50) {
      scenarios.push({ type: 'control_destiny', description: `Control your destiny with ${magicNumber || standing.remainingGames} more wins` });
    } else {
      scenarios.push({ type: 'need_help', description: 'Need help from other teams' });
    }
    
    const seedDistribution: number[] = new Array(standings.length).fill(0);
    for (const result of simResults) {
      if (result.seed >= 1 && result.seed <= standings.length) {
        seedDistribution[result.seed - 1]++;
      }
    }
    const seedDistributionPercent = seedDistribution.map(count => Math.round((count / total) * 100));
    
    const projectedWins = standing.wins + Math.round(
      remainingScheduleData.reduce((sum, m) => sum + m.winProbability, 0) / 100
    );
    const projectedLosses = standing.losses + (standing.remainingGames - (projectedWins - standing.wins));
    
    return {
      simulationId,
      leagueId,
      rosterId: standing.rosterId,
      teamName: standing.teamName,
      avatarUrl: standing.avatarUrl,
      wins: standing.wins,
      losses: standing.losses,
      pointsFor: standing.pointsFor,
      powerRating: powerRatings.get(standing.rosterId) || 0,
      playoffOdds,
      byeOdds,
      firstSeedOdds,
      championshipOdds,
      playoffOddsChange: prev ? playoffOdds - (prev.playoffOdds || 0) : 0,
      byeOddsChange: prev ? byeOdds - (prev.byeOdds || 0) : 0,
      firstSeedOddsChange: prev ? firstSeedOdds - (prev.firstSeedOdds || 0) : 0,
      championshipOddsChange: prev ? championshipOdds - (prev.championshipOdds || 0) : 0,
      magicNumber,
      eliminationNumber,
      strengthOfSchedule: sos,
      remainingSchedule: remainingScheduleData,
      scenarios,
      seedDistribution: seedDistributionPercent,
      projectedWins,
      projectedLosses,
    };
  });
}

export async function runWhatIfSimulation(leagueId: string, sleeperId: string, lockedResults: LockedResult[]) {
  console.log(`[WhatIf] Running what-if simulation for league ${leagueId} with ${lockedResults.length} locked results`);
  
  const data = await fetchSimulationData(sleeperId);
  const { league, rosters, users, currentWeek, playoffWeekStart, schedule } = data;
  
  const userMap = new Map(users.map(u => [u.user_id, u]));
  
  const playoffSpots = league.settings.playoff_teams || 6;
  const byeSpots = Math.min(2, Math.floor(playoffSpots / 2));
  
  const standings = buildStandings(rosters, userMap, currentWeek, playoffWeekStart);
  const powerRatings = calculatePowerRatings(standings, rosters);
  const remainingSchedule = buildRemainingSchedule(schedule, currentWeek, playoffWeekStart);
  
  const results = await runMonteCarloSimulation(
    standings,
    remainingSchedule,
    powerRatings,
    playoffSpots,
    byeSpots,
    lockedResults
  );
  
  const probabilities = buildTeamProbabilities(
    "whatif",
    leagueId,
    standings,
    results,
    powerRatings,
    remainingSchedule,
    playoffSpots,
    null
  );
  
  const matchups = remainingSchedule.map(m => {
    const team1 = standings.find(s => s.rosterId === m.team1RosterId);
    const team2 = standings.find(s => s.rosterId === m.team2RosterId);
    return {
      week: m.week,
      team1RosterId: m.team1RosterId,
      team1Name: team1?.teamName || `Team ${m.team1RosterId}`,
      team2RosterId: m.team2RosterId,
      team2Name: team2?.teamName || `Team ${m.team2RosterId}`,
    };
  });
  
  return { probabilities, matchups, playoffSpots };
}
