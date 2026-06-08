import type { DraftLottery, DraftLotteryMethod, RoundFormat, InsertDraftPick } from "@shared/schema";

export interface TeamStanding {
  teamId: string;
  teamName: string;
  rosterId: number;
  standingPosition: number;
  maxPointsFor?: number;
  avatar?: string | null;
}

export interface LotteryResult {
  draftOrder: string[];
  picks: InsertDraftPick[];
  raceReplay?: RaceReplay;
}

interface RaceRunner {
  teamId: string;
  teamName: string;
  avatar: string | null;
  luck: number;
  position: number;
  finished: boolean;
  finishOrder?: number;
}

interface RaceTurn {
  turnNumber: number;
  results: {
    teamId: string;
    yards: number;
    position: number;
    finished: boolean;
  }[];
}

export interface RaceReplay {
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
  turns: RaceTurn[];
  finalOrder: string[];
}

function generatePicksFromOrder(
  draftOrder: string[],
  teams: TeamStanding[],
  lottery: DraftLottery,
  reasons: Record<string, string>,
  odds?: Record<string, number>
): InsertDraftPick[] {
  const picks: InsertDraftPick[] = [];
  const teamMap = new Map(teams.map(t => [t.teamId, t]));
  const totalRounds = lottery.totalRounds;
  const roundFormat = lottery.roundFormat as RoundFormat;
  
  for (let round = 1; round <= totalRounds; round++) {
    for (let pickInRound = 1; pickInRound <= draftOrder.length; pickInRound++) {
      let orderIndex: number;
      
      if (roundFormat === "linear") {
        orderIndex = pickInRound - 1;
      } else if (roundFormat === "snake") {
        orderIndex = round % 2 === 1 ? pickInRound - 1 : draftOrder.length - pickInRound;
      } else {
        // Third Round Reversal: R1 normal, R2 reversed, R3 reversed (same as R2), 
        // R4 normal, R5 reversed, R6 normal, etc.
        // After round 3, we effectively shift to snake starting from round 4
        let isReversed: boolean;
        if (round <= 3) {
          isReversed = round >= 2; // R1 normal, R2-R3 reversed
        } else {
          // For rounds 4+, it's snake pattern starting from round 4
          // Round 4 is like "round 1" (normal), round 5 reversed, etc.
          isReversed = (round - 4) % 2 === 1;
        }
        orderIndex = isReversed ? draftOrder.length - pickInRound : pickInRound - 1;
      }
      
      const teamId = draftOrder[orderIndex];
      const team = teamMap.get(teamId);
      const overallPick = (round - 1) * draftOrder.length + pickInRound;
      
      picks.push({
        lotteryId: lottery.id,
        leagueId: lottery.leagueId,
        round,
        pickInRound,
        overallPick,
        originalOwnerId: teamId,
        currentOwnerId: teamId,
        teamName: team?.teamName || "Unknown Team",
        reason: reasons[teamId] || "Lottery result",
        wasTradedAway: false,
      });
    }
  }
  
  return picks;
}

export function runWeightedLottery(
  teams: TeamStanding[],
  lottery: DraftLottery,
  ballDistribution?: { teamId: string; count: number }[]
): LotteryResult {
  const sortedTeams = [...teams].sort((a, b) => b.standingPosition - a.standingPosition);
  
  const defaultBalls = [25, 20, 15, 12, 8, 5, 4, 3, 3, 2, 2, 1];
  const balls = ballDistribution || sortedTeams.map((team, idx) => ({
    teamId: team.teamId,
    count: defaultBalls[idx] || 1
  }));
  
  const drum: string[] = [];
  const ballMap = new Map(balls.map(b => [b.teamId, b.count]));
  const totalBalls = balls.reduce((sum, b) => sum + b.count, 0);
  
  for (const { teamId, count } of balls) {
    for (let i = 0; i < count; i++) {
      drum.push(teamId);
    }
  }
  
  const draftOrder: string[] = [];
  const remainingDrum = [...drum];
  const reasons: Record<string, string> = {};
  const odds: Record<string, number> = {};
  
  for (const team of sortedTeams) {
    const count = ballMap.get(team.teamId) || 1;
    odds[team.teamId] = (count / totalBalls) * 100;
  }
  
  while (draftOrder.length < sortedTeams.length) {
    const randomIndex = Math.floor(Math.random() * remainingDrum.length);
    const selected = remainingDrum[randomIndex];
    
    if (!draftOrder.includes(selected)) {
      draftOrder.push(selected);
      const team = sortedTeams.find(t => t.teamId === selected);
      const ballCount = ballMap.get(selected) || 1;
      reasons[selected] = `Won lottery pick #${draftOrder.length} (${ballCount} balls, ${odds[selected].toFixed(1)}% odds)`;
      const ballsToRemove = remainingDrum.filter(b => b === selected).length;
      for (let i = 0; i < ballsToRemove; i++) {
        const idx = remainingDrum.indexOf(selected);
        if (idx > -1) remainingDrum.splice(idx, 1);
      }
    }
  }
  
  const picks = generatePicksFromOrder(draftOrder, teams, lottery, reasons, odds);
  
  return { draftOrder, picks };
}

export function runPureRng(
  teams: TeamStanding[],
  lottery: DraftLottery,
  participants?: string[]
): LotteryResult {
  const eligibleTeams = participants 
    ? teams.filter(t => participants.includes(t.teamId))
    : teams;
  
  const shuffled = [...eligibleTeams].sort(() => Math.random() - 0.5);
  const draftOrder = shuffled.map(t => t.teamId);
  
  const reasons: Record<string, string> = {};
  shuffled.forEach((team, idx) => {
    reasons[team.teamId] = `Random draw - Pick #${idx + 1}`;
  });
  
  const picks = generatePicksFromOrder(draftOrder, teams, lottery, reasons);
  
  return { draftOrder, picks };
}

export function runAnimatedRace(
  teams: TeamStanding[],
  lottery: DraftLottery,
  luckModifiers?: { teamId: string; value: number }[],
  speed: "normal" | "fast" | "faster" | "fastest" = "normal"
): LotteryResult {
  const FIELD_LENGTH = 100;
  const speedConfig = {
    normal: { minYards: 3, maxYards: 8 },
    fast: { minYards: 4, maxYards: 10 },
    faster: { minYards: 5, maxYards: 12 },
    fastest: { minYards: 6, maxYards: 15 }
  };
  
  const { minYards, maxYards } = speedConfig[speed];
  const luckMap = new Map((luckModifiers || []).map(l => [l.teamId, l.value]));
  
  const runners: RaceRunner[] = teams.map(team => ({
    teamId: team.teamId,
    teamName: team.teamName,
    avatar: team.avatar || null,
    luck: luckMap.get(team.teamId) || 0,
    position: 0,
    finished: false
  }));
  
  const turns: RaceTurn[] = [];
  let turnNumber = 0;
  let finishOrder = 1;
  
  while (runners.some(r => !r.finished)) {
    turnNumber++;
    const turnResults: RaceTurn["results"] = [];
    
    for (const runner of runners) {
      if (runner.finished) {
        turnResults.push({
          teamId: runner.teamId,
          yards: 0,
          position: runner.position,
          finished: true
        });
        continue;
      }
      
      const baseYards = minYards + Math.random() * (maxYards - minYards);
      const luckBonus = runner.luck * 0.1 * baseYards;
      const yards = Math.round(baseYards + luckBonus);
      
      runner.position = Math.min(runner.position + yards, FIELD_LENGTH);
      
      if (runner.position >= FIELD_LENGTH) {
        runner.finished = true;
        runner.finishOrder = finishOrder++;
      }
      
      turnResults.push({
        teamId: runner.teamId,
        yards,
        position: runner.position,
        finished: runner.finished
      });
    }
    
    turns.push({ turnNumber, results: turnResults });
  }
  
  const sortedRunners = [...runners].sort((a, b) => (a.finishOrder || 999) - (b.finishOrder || 999));
  const draftOrder = sortedRunners.map(r => r.teamId);
  
  const reasons: Record<string, string> = {};
  sortedRunners.forEach((runner, idx) => {
    const luckStr = runner.luck !== 0 ? ` (luck: ${runner.luck > 0 ? '+' : ''}${runner.luck})` : '';
    reasons[runner.teamId] = `Finished race in position #${idx + 1}${luckStr}`;
  });
  
  const raceReplay: RaceReplay = {
    runners: runners.map(r => ({
      teamId: r.teamId,
      teamName: r.teamName,
      avatar: r.avatar,
      luck: r.luck
    })),
    config: {
      minYards,
      maxYards,
      speed,
      fieldLength: FIELD_LENGTH
    },
    turns,
    finalOrder: draftOrder
  };
  
  const picks = generatePicksFromOrder(draftOrder, teams, lottery, reasons);
  
  return { draftOrder, picks, raceReplay };
}

export function runMaxPfAntiTank(
  teams: TeamStanding[],
  lottery: DraftLottery
): LotteryResult {
  const sortedByMaxPf = [...teams].sort((a, b) => {
    const maxPfA = a.maxPointsFor || 0;
    const maxPfB = b.maxPointsFor || 0;
    return maxPfA - maxPfB;
  });
  
  const draftOrder = sortedByMaxPf.map(t => t.teamId);
  
  const reasons: Record<string, string> = {};
  sortedByMaxPf.forEach((team, idx) => {
    const maxPf = team.maxPointsFor?.toFixed(2) || "N/A";
    reasons[team.teamId] = `Max PF: ${maxPf} - Pick #${idx + 1}`;
  });
  
  const picks = generatePicksFromOrder(draftOrder, teams, lottery, reasons);
  
  return { draftOrder, picks };
}

export function runLottery(
  method: DraftLotteryMethod,
  teams: TeamStanding[],
  lottery: DraftLottery
): LotteryResult {
  const settings = lottery.settings || {};
  
  switch (method) {
    case "weighted_lottery":
      return runWeightedLottery(teams, lottery, settings.balls);
    
    case "pure_rng":
      return runPureRng(teams, lottery, settings.participants);
    
    case "animated_race":
      return runAnimatedRace(
        teams, 
        lottery, 
        settings.luck,
        (settings.speed as "normal" | "fast" | "faster" | "fastest") || "normal"
      );
    
    case "max_pf_anti_tank":
      return runMaxPfAntiTank(teams, lottery);
    
    default:
      throw new Error(`Unknown lottery method: ${method}`);
  }
}
