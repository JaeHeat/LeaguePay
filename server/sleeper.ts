const SLEEPER_BASE_URL = "https://api.sleeper.app/v1";

export interface SleeperLeague {
  league_id: string;
  name: string;
  avatar: string | null;
  season: string;
  total_rosters: number;
  sport: string;
  status: string;
  settings: {
    playoff_week_start: number;
    playoff_teams?: number;
    leg?: number;
  };
}

export interface SleeperRosterFull {
  roster_id: number;
  owner_id: string | null;
  settings: {
    wins: number;
    losses: number;
    ties: number;
    fpts: number;
    fpts_decimal?: number;
    fpts_against?: number;
    fpts_against_decimal?: number;
  };
  starters: string[];
  players: string[];
}

export interface SleeperRoster {
  roster_id: number;
  owner_id: string | null;
}

export interface SleeperUser {
  user_id: string;
  display_name: string;
  avatar: string | null;
}

export interface SleeperMatchup {
  roster_id: number;
  matchup_id: number;
  points: number;
  starters_points?: number[];
  starters?: string[];
}

export interface SleeperNflState {
  week: number;
  season: string;
  season_type: string;
  display_week: number;
}

export interface SleeperBracket {
  r: number;
  m: number;
  t1: number | null;
  t2: number | null;
  w: number | null;
  l: number | null;
  t1_from?: { w?: number; l?: number };
  t2_from?: { w?: number; l?: number };
}

// Cache for Sleeper player data - fetched once and cached
let sleeperPlayersCache: Map<string, { full_name: string; position: string; team: string | null; age: number | null }> | null = null;
let sleeperPlayersCacheTime: number = 0;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

export async function fetchSleeperPlayers(): Promise<Map<string, { full_name: string; position: string; team: string | null; age: number | null }>> {
  // Return cached version if still valid
  if (sleeperPlayersCache && Date.now() - sleeperPlayersCacheTime < CACHE_TTL) {
    return sleeperPlayersCache;
  }
  
  console.log("[Sleeper] Fetching player database...");
  const response = await fetch(`${SLEEPER_BASE_URL}/players/nfl`);
  if (!response.ok) {
    console.error("[Sleeper] Failed to fetch players");
    return sleeperPlayersCache || new Map();
  }
  
  const data = await response.json();
  const players = new Map<string, { full_name: string; position: string; team: string | null; age: number | null }>();
  
  for (const [id, player] of Object.entries(data) as any) {
    if (player.position && ["QB", "RB", "WR", "TE", "K", "DEF"].includes(player.position)) {
      players.set(id, {
        full_name: player.full_name || `Player ${id}`,
        position: player.position,
        team: player.team || null,
        age: player.age || null,
      });
    }
  }
  
  sleeperPlayersCache = players;
  sleeperPlayersCacheTime = Date.now();
  console.log(`[Sleeper] Cached ${players.size} players`);
  
  return players;
}

export async function fetchSleeperLeague(leagueId: string): Promise<SleeperLeague> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}`);
  if (!response.ok) {
    throw new Error("League not found on Sleeper");
  }
  return response.json();
}

export async function fetchSleeperRosters(leagueId: string): Promise<SleeperRoster[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/rosters`);
  if (!response.ok) {
    throw new Error("Could not fetch rosters");
  }
  return response.json();
}

export async function fetchSleeperUsers(leagueId: string): Promise<SleeperUser[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/users`);
  if (!response.ok) {
    throw new Error("Could not fetch users");
  }
  return response.json();
}

export async function fetchSleeperPlayoffBracket(leagueId: string): Promise<SleeperBracket[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/winners_bracket`);
  if (!response.ok) {
    throw new Error("Could not fetch playoff bracket");
  }
  return response.json();
}

export function getSleeperAvatarUrl(avatarId: string | null): string | null {
  if (!avatarId) return null;
  return `https://sleepercdn.com/avatars/${avatarId}`;
}

export async function importSleeperLeague(leagueId: string): Promise<{
  league: SleeperLeague;
  members: Array<{ sleeperId: string; displayName: string; avatarUrl: string | null }>;
}> {
  const [league, rosters, users] = await Promise.all([
    fetchSleeperLeague(leagueId),
    fetchSleeperRosters(leagueId),
    fetchSleeperUsers(leagueId),
  ]);

  const userMap = new Map(users.map(u => [u.user_id, u]));
  
  const members = rosters
    .filter(r => r.owner_id)
    .map(roster => {
      const user = userMap.get(roster.owner_id!);
      return {
        sleeperId: roster.owner_id!,
        displayName: user?.display_name || `Team ${roster.roster_id}`,
        avatarUrl: getSleeperAvatarUrl(user?.avatar || null),
      };
    });

  return { league, members };
}

export async function getPlayoffStandings(leagueId: string): Promise<{
  first: number | null;
  second: number | null;
  third: number | null;
}> {
  const bracket = await fetchSleeperPlayoffBracket(leagueId);
  
  const championship = bracket.find(m => m.r === 3 && m.m === 1);
  const thirdPlace = bracket.find(m => m.r === 3 && m.m === 2);

  return {
    first: championship?.w || null,
    second: championship?.l || null,
    third: thirdPlace?.w || null,
  };
}

export async function fetchNflState(): Promise<SleeperNflState> {
  const response = await fetch(`${SLEEPER_BASE_URL}/state/nfl`);
  if (!response.ok) {
    throw new Error("Could not fetch NFL state");
  }
  return response.json();
}

export async function fetchSleeperRostersFull(leagueId: string): Promise<SleeperRosterFull[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/rosters`);
  if (!response.ok) {
    throw new Error("Could not fetch rosters");
  }
  return response.json();
}

export async function fetchSleeperMatchups(leagueId: string, week: number): Promise<SleeperMatchup[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/matchups/${week}`);
  if (!response.ok) {
    throw new Error(`Could not fetch matchups for week ${week}`);
  }
  return response.json();
}

export interface SimulationLeagueData {
  league: SleeperLeague;
  rosters: SleeperRosterFull[];
  users: SleeperUser[];
  currentWeek: number;
  playoffWeekStart: number;
  schedule: Map<number, SleeperMatchup[]>;
}

export async function fetchSimulationData(sleeperId: string): Promise<SimulationLeagueData> {
  const [league, rosters, users, nflState] = await Promise.all([
    fetchSleeperLeague(sleeperId),
    fetchSleeperRostersFull(sleeperId),
    fetchSleeperUsers(sleeperId),
    fetchNflState(),
  ]);

  const currentWeek = nflState.week;
  const playoffWeekStart = league.settings.playoff_week_start || 15;
  
  const schedule = new Map<number, SleeperMatchup[]>();
  
  const weeksToFetch: number[] = [];
  for (let week = 1; week <= playoffWeekStart - 1; week++) {
    weeksToFetch.push(week);
  }
  
  const matchupPromises = weeksToFetch.map(week => 
    fetchSleeperMatchups(sleeperId, week).then(matchups => ({ week, matchups }))
  );
  
  const matchupResults = await Promise.all(matchupPromises);
  for (const { week, matchups } of matchupResults) {
    schedule.set(week, matchups);
  }

  return {
    league,
    rosters,
    users,
    currentWeek,
    playoffWeekStart,
    schedule,
  };
}

// ============================================
// Dynasty Valuation & Trade Calculator Helpers
// ============================================

export interface SleeperUserProfile {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
}

export interface SleeperLeagueExtended extends SleeperLeague {
  settings: SleeperLeague["settings"] & {
    type?: number; // 0 = redraft, 1 = keeper, 2 = dynasty
    best_ball?: number;
    trade_deadline?: number;
    taxi_slots?: number;
    reserve_slots?: number;
    num_teams?: number;
    draft_rounds?: number; // Number of rounds in the draft (typically 4-5 for dynasty)
  };
  roster_positions?: string[];
  scoring_settings?: Record<string, number>;
  previous_league_id?: string | null; // Links to previous season's league for dynasty
}

export interface SleeperTradedPick {
  season: string;
  round: number;
  roster_id: number;
  previous_owner_id: number;
  owner_id: number;
}

export interface SleeperDraftPick {
  season: string;
  round: number;
  roster_id: number;
  original_owner_id: number;
  owner_id: number;
}

// Fetch user profile by username
export async function fetchSleeperUser(username: string): Promise<SleeperUserProfile | null> {
  const response = await fetch(`${SLEEPER_BASE_URL}/user/${username}`);
  if (!response.ok || response.status === 404) {
    return null;
  }
  return response.json();
}

// Fetch all leagues for a user in a given season
export async function fetchUserLeagues(userId: string, season?: string): Promise<SleeperLeagueExtended[]> {
  // Default to current year
  const currentSeason = season || new Date().getFullYear().toString();
  const response = await fetch(`${SLEEPER_BASE_URL}/user/${userId}/leagues/nfl/${currentSeason}`);
  if (!response.ok) {
    throw new Error("Could not fetch user leagues");
  }
  return response.json();
}

// Fetch traded draft picks for a league
export async function fetchTradedPicks(leagueId: string): Promise<SleeperTradedPick[]> {
  const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/traded_picks`);
  if (!response.ok) {
    throw new Error("Could not fetch traded picks");
  }
  return response.json();
}

// Fetch traded picks from ALL seasons by following the league history chain
// This is essential for dynasty leagues where each season has a new league ID
export async function fetchTradedPicksWithHistory(leagueId: string, maxDepth: number = 5): Promise<SleeperTradedPick[]> {
  const allTradedPicks: SleeperTradedPick[] = [];
  const visitedLeagues = new Set<string>();
  let currentLeagueId: string | null = leagueId;
  let depth = 0;

  console.log(`[Sleeper] Fetching traded picks with history for league ${leagueId}`);

  while (currentLeagueId && depth < maxDepth) {
    if (visitedLeagues.has(currentLeagueId)) {
      console.log(`[Sleeper] Already visited league ${currentLeagueId}, stopping`);
      break;
    }
    visitedLeagues.add(currentLeagueId);

    try {
      // Fetch traded picks for this season
      const tradedPicks = await fetchTradedPicks(currentLeagueId);
      console.log(`[Sleeper] League ${currentLeagueId}: found ${tradedPicks.length} traded picks`);
      
      // Merge traded picks - newer seasons' picks take precedence (already processed)
      for (const pick of tradedPicks) {
        // Check if we already have a more recent version of this pick
        const existingIndex = allTradedPicks.findIndex(
          p => p.season === pick.season && p.round === pick.round && p.roster_id === pick.roster_id
        );
        if (existingIndex === -1) {
          allTradedPicks.push(pick);
        }
        // If exists, keep the newer version (already in array from more recent season)
      }

      // Get the previous league ID
      const leagueResponse = await fetch(`${SLEEPER_BASE_URL}/league/${currentLeagueId}`);
      if (!leagueResponse.ok) {
        console.log(`[Sleeper] Could not fetch league ${currentLeagueId}`);
        break;
      }
      const leagueData = await leagueResponse.json() as SleeperLeagueExtended;
      currentLeagueId = leagueData.previous_league_id || null;
      
      if (currentLeagueId) {
        console.log(`[Sleeper] Following history chain to previous league: ${currentLeagueId}`);
      }
    } catch (error) {
      console.log(`[Sleeper] Error fetching history for league ${currentLeagueId}:`, error);
      break;
    }

    depth++;
  }

  console.log(`[Sleeper] Total traded picks from ${visitedLeagues.size} seasons: ${allTradedPicks.length}`);
  return allTradedPicks;
}

// Fetch draft picks for a specific roster
export async function fetchDraftPicks(leagueId: string): Promise<SleeperDraftPick[]> {
  try {
    const response = await fetch(`${SLEEPER_BASE_URL}/league/${leagueId}/draft_picks`);
    if (!response.ok) {
      // Draft picks endpoint may not always work
      return [];
    }
    return response.json();
  } catch {
    return [];
  }
}

// Check if league is superflex (has extra QB slot)
export function isSuperFlexLeague(rosterPositions: string[] | undefined): boolean {
  if (!rosterPositions) return false;
  return rosterPositions.includes("SUPER_FLEX") || rosterPositions.filter(p => p === "QB").length >= 2;
}

// Get league type string
export function getLeagueTypeString(settings: SleeperLeagueExtended["settings"]): string {
  if (settings.type === 2) return "dynasty";
  if (settings.type === 1) return "keeper";
  return "redraft";
}

// Import full league data for valuation
export async function importLeagueForValuation(leagueId: string): Promise<{
  league: SleeperLeagueExtended;
  rosters: SleeperRosterFull[];
  users: SleeperUser[];
  tradedPicks: SleeperTradedPick[];
  isSuperFlex: boolean;
}> {
  // For dynasty leagues, we need to fetch traded picks from all seasons
  // by following the previous_league_id chain
  const [league, rosters, users] = await Promise.all([
    fetchSleeperLeague(leagueId) as Promise<SleeperLeagueExtended>,
    fetchSleeperRostersFull(leagueId),
    fetchSleeperUsers(leagueId),
  ]);

  // Use history-aware pick fetching for dynasty leagues
  const isDynasty = league.settings?.type === 2;
  const tradedPicks = isDynasty 
    ? await fetchTradedPicksWithHistory(leagueId)
    : await fetchTradedPicks(leagueId);

  return {
    league,
    rosters,
    users,
    tradedPicks,
    isSuperFlex: isSuperFlexLeague(league.roster_positions),
  };
}

// Get all leagues for a user (filters to dynasty only optionally)
export async function getUserDynastyLeagues(username: string, dynastyOnly: boolean = false): Promise<{
  user: SleeperUserProfile;
  leagues: Array<{
    leagueId: string;
    name: string;
    season: string;
    size: number;
    type: string;
    isSuperFlex: boolean;
    avatarUrl: string | null;
    settings: {
      pprType: "standard" | "half" | "full";
      tep: boolean;
      tepBonus: number;
    };
  }>;
} | null> {
  const user = await fetchSleeperUser(username);
  if (!user) return null;

  const allLeagues = await fetchUserLeagues(user.user_id);
  
  const leagues = allLeagues
    .filter(l => !dynastyOnly || l.settings.type === 2)
    .map(l => {
      // Determine PPR type from scoring settings
      const recPoints = l.scoring_settings?.rec ?? 1;
      let pprType: "standard" | "half" | "full" = "full";
      if (recPoints === 0) pprType = "standard";
      else if (recPoints === 0.5) pprType = "half";
      else pprType = "full";
      
      // Check for TE Premium
      const tepBonus = l.scoring_settings?.bonus_rec_te ?? 0;
      const tep = tepBonus > 0;
      
      return {
        leagueId: l.league_id,
        name: l.name,
        season: l.season,
        size: l.total_rosters,
        type: getLeagueTypeString(l.settings),
        isSuperFlex: isSuperFlexLeague(l.roster_positions),
        avatarUrl: getSleeperAvatarUrl(l.avatar),
        settings: {
          pprType,
          tep,
          tepBonus,
        },
      };
    });

  return { user, leagues };
}

// Get roster with owner info mapped
export function mapRostersToTeams(
  rosters: SleeperRosterFull[],
  users: SleeperUser[],
  tradedPicks: SleeperTradedPick[],
  currentSeason: string = "2024",
  draftRounds: number = 4
): Array<{
  rosterId: number;
  ownerId: string | null;
  ownerName: string;
  avatarUrl: string | null;
  players: string[];
  wins: number;
  losses: number;
  pointsFor: number;
  picks: Array<{ year: string; round: number; originalOwner: number }>;
}> {
  const userMap = new Map(users.map(u => [u.user_id, u]));
  
  // Calculate draft picks for each roster
  // Start with original picks, then apply trades
  const rosterPicksMap = new Map<number, Array<{ year: string; round: number; originalOwner: number }>>();
  
  // The "current season" is the upcoming draft year
  // Future years: current season + next 2 years (total of 3 years of picks)
  const currentYear = parseInt(currentSeason) || new Date().getFullYear();
  const futureYears = [
    String(currentYear),     // Current season's draft (if not done yet)
    String(currentYear + 1),
    String(currentYear + 2),
  ];
  console.log(`[Valuation] Current season: ${currentSeason}, future years: ${futureYears.join(", ")}, draft rounds: ${draftRounds}`);
  
  // Initialize: each roster owns their own picks
  // Build a map of current pick ownership: key = "year-round-originalOwner"
  const pickCurrentOwner = new Map<string, number>();
  
  for (const roster of rosters) {
    for (const year of futureYears) {
      for (let round = 1; round <= draftRounds; round++) {
        const key = `${year}-${round}-${roster.roster_id}`;
        pickCurrentOwner.set(key, roster.roster_id);
      }
    }
  }
  
  // Filter traded picks to only include future years (current season and beyond)
  const relevantTradedPicks = tradedPicks.filter(trade => {
    const pickYear = parseInt(trade.season);
    return pickYear >= currentYear; // Include current year (draft hasn't happened yet)
  });
  
  console.log(`[Valuation] Total traded picks: ${tradedPicks.length}, relevant future picks: ${relevantTradedPicks.length}`);
  
  // Apply traded picks - each trade record tells us the CURRENT owner of that pick
  // The owner_id in each trade is who currently owns the pick
  for (const trade of relevantTradedPicks) {
    const { season, round, owner_id, roster_id } = trade;
    const key = `${season}-${round}-${roster_id}`;
    
    // Only process if this pick is in our future years range
    if (futureYears.includes(season)) {
      console.log(`[Valuation] Trade: ${season} R${round} (original: roster ${roster_id}) -> current owner: roster ${owner_id}`);
      pickCurrentOwner.set(key, owner_id);
    }
  }
  
  // Now rebuild the picks for each roster based on current ownership
  for (const roster of rosters) {
    rosterPicksMap.set(roster.roster_id, []);
  }
  
  for (const [key, currentOwner] of Array.from(pickCurrentOwner.entries())) {
    const [year, roundStr, originalOwnerStr] = key.split("-");
    const round = parseInt(roundStr);
    const originalOwner = parseInt(originalOwnerStr);
    
    const ownerPicks = rosterPicksMap.get(currentOwner) || [];
    ownerPicks.push({ year, round, originalOwner });
    rosterPicksMap.set(currentOwner, ownerPicks);
  }
  
  // Debug: Log what roster 1 owns (for testing)
  const roster1Picks = rosterPicksMap.get(1) || [];
  console.log(`[Valuation] Roster 1 owns ${roster1Picks.length} picks:`, 
    roster1Picks.map(p => `${p.year} R${p.round} (orig: ${p.originalOwner})`).slice(0, 10).join(", ")
  );

  return rosters.map(roster => {
    const user = roster.owner_id ? userMap.get(roster.owner_id) : null;
    return {
      rosterId: roster.roster_id,
      ownerId: roster.owner_id,
      ownerName: user?.display_name || `Team ${roster.roster_id}`,
      avatarUrl: getSleeperAvatarUrl(user?.avatar || null),
      players: roster.players || [],
      wins: roster.settings?.wins || 0,
      losses: roster.settings?.losses || 0,
      pointsFor: (roster.settings?.fpts || 0) + (roster.settings?.fpts_decimal || 0) / 100,
      picks: rosterPicksMap.get(roster.roster_id) || [],
    };
  });
}
