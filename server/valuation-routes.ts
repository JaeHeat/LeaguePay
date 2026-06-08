import { Router } from "express";
import { nanoid } from "nanoid";
import {
  fetchSleeperUser,
  getUserDynastyLeagues,
  importLeagueForValuation,
  mapRostersToTeams,
  getSleeperAvatarUrl,
  fetchSleeperPlayers,
} from "./sleeper";
import { 
  PLAYER_VALUES, 
  PICK_VALUES, 
  getPlayerValue, 
  getPickValue, 
  getPlayerBySleeperId,
  detectTeamArchetype 
} from "../shared/dynasty-values";
import { storage } from "./storage";
import type { TeamArchetype, InsertValuationResult, InsertTradeResult } from "@shared/schema";

const router = Router();

// ============================================
// Valuation Tool Endpoints
// ============================================

// Helper function for user lookup
async function handleUserLookup(req: any, res: any) {
  // Prevent browser caching
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  
  try {
    const { username } = req.params;
    const dynastyOnly = req.query.dynasty === "true";
    
    const result = await getUserDynastyLeagues(username, dynastyOnly);
    if (!result) {
      return res.status(404).json({ error: "User not found on Sleeper" });
    }
    
    res.json(result);
  } catch (error: any) {
    console.error("Error looking up user:", error);
    res.status(500).json({ error: "Failed to look up user" });
  }
}

// Look up user by Sleeper username and get their leagues
router.get("/api/valuation/user/:username", handleUserLookup);
router.get("/api/sleeper/user/:username/leagues", handleUserLookup);

// Get linked Sleeper account for authenticated user
router.get("/api/user/sleeper-link", async (req, res) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.json({ linked: false, sleeperUsername: null, sleeperUserId: null });
    }
    
    const user = await storage.getUser(userId);
    if (!user || !user.sleeperUsername) {
      return res.json({ linked: false, sleeperUsername: null, sleeperUserId: null });
    }
    
    res.json({
      linked: true,
      sleeperUsername: user.sleeperUsername,
      sleeperUserId: user.sleeperUserId,
    });
  } catch (error: any) {
    console.error("Error getting Sleeper link:", error);
    res.status(500).json({ error: "Failed to get Sleeper link" });
  }
});

// Link Sleeper account to authenticated user
router.post("/api/user/sleeper-link", async (req, res) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Must be logged in to link Sleeper account" });
    }
    
    const { sleeperUsername } = req.body;
    if (!sleeperUsername) {
      return res.status(400).json({ error: "Sleeper username is required" });
    }
    
    // Verify the username exists on Sleeper
    const sleeperUser = await fetchSleeperUser(sleeperUsername);
    if (!sleeperUser) {
      return res.status(404).json({ error: "Sleeper user not found" });
    }
    
    // Update the user record
    await storage.updateUser(userId, {
      sleeperUsername: sleeperUser.username,
      sleeperUserId: sleeperUser.user_id,
    });
    
    res.json({
      success: true,
      sleeperUsername: sleeperUser.username,
      sleeperUserId: sleeperUser.user_id,
    });
  } catch (error: any) {
    console.error("Error linking Sleeper account:", error);
    res.status(500).json({ error: "Failed to link Sleeper account" });
  }
});

// Unlink Sleeper account
router.delete("/api/user/sleeper-link", async (req, res) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Must be logged in" });
    }
    
    await storage.updateUser(userId, {
      sleeperUsername: null,
      sleeperUserId: null,
    });
    
    res.json({ success: true });
  } catch (error: any) {
    console.error("Error unlinking Sleeper account:", error);
    res.status(500).json({ error: "Failed to unlink Sleeper account" });
  }
});

// Import a league by ID for valuation
router.get("/api/valuation/league/:leagueId", async (req, res) => {
  try {
    const { leagueId } = req.params;
    
    const data = await importLeagueForValuation(leagueId);
    const draftRounds = data.league.settings.draft_rounds || 4;
    const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
    
    res.json({
      league: {
        id: data.league.league_id,
        name: data.league.name,
        season: data.league.season,
        size: data.league.total_rosters,
        type: data.league.settings.type === 2 ? "dynasty" : data.league.settings.type === 1 ? "keeper" : "redraft",
        isSuperFlex: data.isSuperFlex,
        avatarUrl: getSleeperAvatarUrl(data.league.avatar),
        draftRounds,
      },
      teams,
    });
  } catch (error: any) {
    console.error("Error importing league:", error);
    res.status(500).json({ error: "Failed to import league" });
  }
});

// Calculate valuation for all teams in a league (for UI)
router.post("/api/valuation/calculate", async (req, res) => {
  // Prevent browser caching of API responses
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'Surrogate-Control': 'no-store'
  });
  
  try {
    const { leagueId, superflex: sfOverride, rosterId, buyIn, userId } = req.body;
    
    if (!leagueId) {
      return res.status(400).json({ error: "leagueId is required" });
    }
    
    const data = await importLeagueForValuation(leagueId);
    const draftRounds = data.league.settings.draft_rounds || 4;
    const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
    const isSf = data.isSuperFlex;
    
    // Debug: Log user ID and roster owner IDs
    if (userId) {
      console.log("[Valuation] Looking for userId:", userId);
      console.log("[Valuation] Rosters:", data.rosters.map(r => ({ 
        rosterId: r.roster_id, 
        ownerId: r.owner_id,
        playerCount: r.players?.length || 0,
        firstPlayers: r.players?.slice(0, 3)
      })));
    }
    
    // Find the user's roster by matching owner_id
    const userRosterId = userId 
      ? data.rosters.find(r => r.owner_id === userId)?.roster_id 
      : undefined;
    
    if (userId) {
      console.log("[Valuation] Matched userRosterId:", userRosterId);
    }
    
    // Fetch Sleeper player database for unknown players
    const sleeperPlayers = await fetchSleeperPlayers();
    
    // Calculate values for all teams so we can rank
    const teamValues = teams.map(team => {
      // Calculate roster value
      let rosterValue = 0;
      const rosterBreakdown: Record<string, { players: any[]; total: number }> = {
        QB: { players: [], total: 0 },
        RB: { players: [], total: 0 },
        WR: { players: [], total: 0 },
        TE: { players: [], total: 0 },
      };
      
      let totalAge = 0;
      let playerCount = 0;
      let starterCount = 0;
      
      for (const playerId of team.players) {
        const player = getPlayerBySleeperId(playerId);
        if (player) {
          // Player found in our value database
          const value = isSf ? player.valueSf : player.value;
          rosterValue += value;
          
          if (rosterBreakdown[player.position]) {
            rosterBreakdown[player.position].players.push({
              name: player.fullName,
              team: player.team,
              value,
              age: player.age,
            });
            rosterBreakdown[player.position].total += value;
          }
          
          if (player.age) {
            totalAge += player.age;
            playerCount++;
          }
          
          if (player.tier === "Elite" || player.tier === "Star" || player.tier === "Starter") {
            starterCount++;
          }
        } else {
          const sleeperPlayer = sleeperPlayers.get(playerId);
          if (sleeperPlayer && rosterBreakdown[sleeperPlayer.position]) {
            const posFloorValues: Record<string, number> = { QB: 300, RB: 250, WR: 250, TE: 200 };
            const floorValue = posFloorValues[sleeperPlayer.position] || 100;
            rosterValue += floorValue;
            rosterBreakdown[sleeperPlayer.position].players.push({
              name: sleeperPlayer.full_name,
              team: sleeperPlayer.team || "FA",
              value: floorValue,
              age: sleeperPlayer.age || null,
              isEstimated: true,
            });
            rosterBreakdown[sleeperPlayer.position].total += floorValue;
            
            if (sleeperPlayer.age) {
              totalAge += sleeperPlayer.age;
              playerCount++;
            }
          } else if (sleeperPlayer) {
            const floorValue = 100;
            rosterValue += floorValue;
          }
        }
      }
      
      // Sort players by value in each position group
      for (const pos of Object.keys(rosterBreakdown)) {
        rosterBreakdown[pos].players.sort((a, b) => b.value - a.value);
      }
      
      // Calculate pick value
      let pickValue = 0;
      const pickBreakdown: any[] = [];
      
      for (const pick of team.picks) {
        // Determine pick tier based on standings
        let tier = "unknown";
        const originalOwnerTeam = teams.find(t => t.rosterId === pick.originalOwner);
        if (originalOwnerTeam) {
          const winPct = originalOwnerTeam.wins / (originalOwnerTeam.wins + originalOwnerTeam.losses || 1);
          if (winPct <= 0.33) tier = "early";
          else if (winPct <= 0.66) tier = "mid";
          else tier = "late";
        }
        
        const value = getPickValue(parseInt(pick.year), pick.round, tier, isSf);
        pickValue += value;
        
        pickBreakdown.push({
          year: parseInt(pick.year),
          round: pick.round,
          tier,
          originalOwner: originalOwnerTeam?.ownerName,
          value,
        });
      }
      
      // Sort picks by value
      pickBreakdown.sort((a, b) => b.value - a.value);
      
      const avgAge = playerCount > 0 ? totalAge / playerCount : 25;
      const archetype = detectTeamArchetype(rosterValue, pickValue, avgAge, starterCount);
      
      return {
        rosterId: team.rosterId,
        ownerName: team.ownerName,
        avatarUrl: team.avatarUrl,
        totalValue: rosterValue + pickValue,
        rosterValue,
        pickValue,
        archetype: archetype.archetype as TeamArchetype,
        archetypeDescription: archetype.description,
        rosterBreakdown: Object.entries(rosterBreakdown).map(([position, data]) => ({
          position,
          players: data.players,
          total: data.total,
        })),
        pickBreakdown,
        avgAge,
        starterCount,
      };
    });
    
    // Sort by total value to get rankings
    teamValues.sort((a, b) => b.totalValue - a.totalValue);
    
    // If no rosterId provided, return league-wide valuation for all teams
    if (rosterId === undefined) {
      // Map to the format expected by the frontend
      const teamsWithRanks = teamValues.map((t, i) => ({
        rosterId: t.rosterId,
        ownerName: t.ownerName,
        avatarUrl: t.avatarUrl,
        totalValue: t.totalValue,
        isUserTeam: userRosterId ? t.rosterId === userRosterId : false,
        players: t.rosterBreakdown.flatMap(pos => pos.players.map(p => ({
          sleeperId: "",
          name: p.name,
          position: pos.position,
          team: p.team,
          value: p.value,
          age: p.age,
          tier: p.value >= 7000 ? "Elite" : p.value >= 5000 ? "Star" : p.value >= 3000 ? "Starter" : p.value >= 1000 ? "Depth" : p.value > 0 ? "Bench" : "Unranked",
          isEstimated: p.isEstimated || false,
        }))),
        picks: t.pickBreakdown.map(p => ({
          round: p.round,
          year: p.year,
          value: p.value,
          tier: p.tier === "early" ? "Elite" : p.tier === "mid" ? "Star" : "Starter",
          originalOwner: p.originalOwner,
        })),
        archetype: t.archetype,
        rank: i + 1,
        playerValue: t.rosterValue,
        pickValue: t.pickValue,
        positionBreakdown: Object.fromEntries(
          t.rosterBreakdown.map(pos => [pos.position, { count: pos.players.length, value: pos.total }])
        ),
        starterValue: t.rosterBreakdown
          .flatMap(pos => pos.players.slice(0, pos.position === "QB" ? 2 : pos.position === "TE" ? 2 : 3))
          .reduce((sum, p) => sum + p.value, 0),
        benchValue: t.rosterBreakdown
          .flatMap(pos => pos.players.slice(pos.position === "QB" ? 2 : pos.position === "TE" ? 2 : 3))
          .reduce((sum, p) => sum + p.value, 0),
        averageAge: t.avgAge,
      }));
      
      // Sort so user's team appears first, then by rank
      teamsWithRanks.sort((a, b) => {
        if (a.isUserTeam && !b.isUserTeam) return -1;
        if (!a.isUserTeam && b.isUserTeam) return 1;
        return a.rank - b.rank;
      });
      
      return res.json({
        leagueId: data.league.league_id,
        leagueName: data.league.name,
        superflex: isSf,
        teams: teamsWithRanks,
        userRosterId: userRosterId,
        createdAt: new Date().toISOString(),
      });
    }
    
    // If rosterId provided, return single team valuation (original behavior)
    const teamValue = teamValues.find(t => t.rosterId === rosterId);
    if (!teamValue) {
      return res.status(404).json({ error: "Team not found in league" });
    }
    
    const rank = teamValues.findIndex(t => t.rosterId === rosterId) + 1;
    
    // Calculate suggested sale price
    const leagueBuyIn = buyIn || 100;
    const buyInFactor = leagueBuyIn <= 50 ? 0.6 : leagueBuyIn <= 100 ? 1.0 : leagueBuyIn <= 200 ? 1.5 : 2.0;
    const basePrice = (teamValue.totalValue / 10) * buyInFactor;
    const suggestedPrice = Math.round(basePrice * 0.8); // Conservative estimate
    const priceRangeLow = Math.round(basePrice * 0.65);
    const priceRangeHigh = Math.round(basePrice);
    
    res.json({
      ...teamValue,
      leagueRank: rank,
      leagueSize: teams.length,
      leagueName: data.league.name,
      isSuperFlex: isSf,
      suggestedPrice,
      priceRangeLow,
      priceRangeHigh,
      allTeamValues: teamValues.map((t, i) => ({
        rosterId: t.rosterId,
        ownerName: t.ownerName,
        avatarUrl: t.avatarUrl,
        totalValue: t.totalValue,
        archetype: t.archetype,
        rank: i + 1,
      })),
    });
  } catch (error: any) {
    console.error("Error calculating valuation:", error);
    res.status(500).json({ error: "Failed to calculate valuation" });
  }
});

// Save valuation for sharing (supports both single-team and league-wide formats)
router.post("/api/valuation/share", async (req, res) => {
  try {
    const shareCode = nanoid(10);
    const body = req.body;
    
    // Check if this is a league-wide valuation (has teams array)
    const isLeagueWide = Array.isArray(body.teams);
    
    // Store the full payload as JSON in rosterBreakdown field for league-wide
    const valuationData: InsertValuationResult = {
      shareCode,
      sleeperLeagueId: body.leagueId || body.sleeperLeagueId,
      leagueName: body.leagueName,
      leagueSize: isLeagueWide ? body.teams.length : body.leagueSize,
      isSuperFlex: body.superflex ?? body.isSuperFlex ?? false,
      buyIn: body.buyIn,
      teamName: isLeagueWide ? null : body.teamName,
      ownerName: isLeagueWide ? null : body.ownerName,
      avatarUrl: isLeagueWide ? null : body.avatarUrl,
      totalValue: isLeagueWide ? null : body.totalValue,
      rosterValue: isLeagueWide ? null : body.rosterValue,
      pickValue: isLeagueWide ? null : body.pickValue,
      archetype: isLeagueWide ? "league_wide" : body.archetype,
      archetypeDescription: isLeagueWide ? null : body.archetypeDescription,
      leagueRank: isLeagueWide ? null : body.leagueRank,
      rosterBreakdown: isLeagueWide ? body.teams : body.rosterBreakdown,
      pickBreakdown: isLeagueWide ? null : body.pickBreakdown,
      suggestedPrice: body.suggestedPrice,
      priceRangeLow: body.priceRangeLow,
      priceRangeHigh: body.priceRangeHigh,
    };
    
    const result = await storage.createValuationResult(valuationData);
    res.json({ shareCode: result.shareCode, id: result.id });
  } catch (error: any) {
    console.error("Error saving valuation:", error);
    res.status(500).json({ error: "Failed to save valuation" });
  }
});

// Get shared valuation
router.get("/api/valuation/share/:shareCode", async (req, res) => {
  try {
    const result = await storage.getValuationResultByShareCode(req.params.shareCode);
    if (!result) {
      return res.status(404).json({ error: "Valuation not found" });
    }
    
    // Check if this is a league-wide valuation
    if ((result.archetype as string) === "league_wide" && Array.isArray(result.rosterBreakdown)) {
      // Return in the format the frontend expects for league-wide
      return res.json({
        leagueId: result.sleeperLeagueId,
        leagueName: result.leagueName,
        superflex: result.isSuperFlex,
        teams: result.rosterBreakdown,
        createdAt: result.createdAt?.toISOString(),
        shareCode: result.shareCode,
      });
    }
    
    // Return single-team format
    res.json(result);
  } catch (error: any) {
    console.error("Error fetching valuation:", error);
    res.status(500).json({ error: "Failed to fetch valuation" });
  }
});

// ============================================
// Trade Calculator Endpoints
// ============================================

// Get all player values for search
router.get("/api/trade/players", async (req, res) => {
  try {
    const search = (req.query.search as string || "").toLowerCase();
    const isSf = req.query.sf === "true";
    
    let players = PLAYER_VALUES.map(p => ({
      sleeperId: p.sleeperId,
      name: p.fullName,
      position: p.position,
      team: p.team,
      value: isSf ? p.valueSf : p.value,
      age: p.age,
      tier: p.tier,
    }));
    
    if (search) {
      players = players.filter(p => 
        p.name.toLowerCase().includes(search) ||
        p.team?.toLowerCase().includes(search) ||
        p.position.toLowerCase().includes(search)
      );
    }
    
    // Sort by value and limit
    players.sort((a, b) => b.value - a.value);
    res.json(players.slice(0, 100));
  } catch (error: any) {
    console.error("Error fetching players:", error);
    res.status(500).json({ error: "Failed to fetch players" });
  }
});

// Get pick values
router.get("/api/trade/picks", async (req, res) => {
  try {
    const isSf = req.query.sf === "true";
    
    const picks = PICK_VALUES.map(p => ({
      year: p.year,
      round: p.round,
      tier: p.tier,
      value: isSf ? p.valueSf : p.value,
    }));
    
    res.json(picks);
  } catch (error: any) {
    console.error("Error fetching picks:", error);
    res.status(500).json({ error: "Failed to fetch picks" });
  }
});

// Analyze a trade
router.post("/api/trade/analyze", async (req, res) => {
  try {
    // Support both naming conventions (teamA/teamB or sideA/sideB)
    const teamA = req.body.teamA || req.body.sideA;
    const teamB = req.body.teamB || req.body.sideB;
    const isSuperFlex = req.body.isSuperFlex ?? req.body.superflex ?? false;
    
    if (!teamA && !teamB) {
      return res.status(400).json({ error: "Both teams are required" });
    }
    
    const isSf = isSuperFlex;
    
    // Helper to normalize player input (can be string ID or object with sleeperId)
    const normalizePlayer = (p: any) => {
      const sleeperId = typeof p === 'string' ? p : p.sleeperId;
      const value = (typeof p === 'object' && p.value) || getPlayerValue(sleeperId, isSf);
      const playerData = getPlayerBySleeperId(sleeperId);
      return { 
        sleeperId, 
        value,
        name: playerData?.fullName || 'Unknown',
        position: playerData?.position || 'Unknown',
        team: playerData?.team || 'FA',
      };
    };
    
    // Calculate Team A value
    let teamATotal = 0;
    const teamAPlayers = (teamA?.players || []).map((p: any) => {
      const normalized = normalizePlayer(p);
      teamATotal += normalized.value;
      return normalized;
    });
    const teamAPicks = (teamA?.picks || []).map((p: any) => {
      const value = p.value || getPickValue(p.year, p.round, p.tier || "mid", isSf);
      teamATotal += value;
      return { ...p, value };
    });
    
    // Calculate Team B value
    let teamBTotal = 0;
    const teamBPlayers = (teamB?.players || []).map((p: any) => {
      const normalized = normalizePlayer(p);
      teamBTotal += normalized.value;
      return normalized;
    });
    const teamBPicks = (teamB?.picks || []).map((p: any) => {
      const value = p.value || getPickValue(p.year, p.round, p.tier || "mid", isSf);
      teamBTotal += value;
      return { ...p, value };
    });
    
    const valueDifferential = teamATotal - teamBTotal;
    const totalValue = teamATotal + teamBTotal;
    
    // Determine winner
    let winner = "even";
    let winnerPercentage = 0;
    
    if (Math.abs(valueDifferential) > totalValue * 0.02) { // More than 2% difference
      winner = valueDifferential > 0 ? "A" : "B";
      winnerPercentage = Math.round((Math.abs(valueDifferential) / Math.min(teamATotal, teamBTotal)) * 100);
    }
    
    // Generate verdict
    let verdict = "";
    if (winner === "even") {
      verdict = "This trade is very close! Both sides are getting fair value.";
    } else if (winnerPercentage <= 10) {
      verdict = `Slight edge to Team ${winner}. This is a fair trade with both sides getting good value.`;
    } else if (winnerPercentage <= 25) {
      verdict = `Team ${winner} wins this trade. They're getting noticeably more value.`;
    } else if (winnerPercentage <= 50) {
      verdict = `Team ${winner} clearly wins. This trade is pretty lopsided.`;
    } else {
      verdict = `Team ${winner} is getting a steal! This trade is very unbalanced.`;
    }
    
    res.json({
      // Use sideA/sideB to match frontend expectations
      sideA: {
        name: teamA?.name || "Team A",
        players: teamAPlayers,
        picks: teamAPicks,
        totalValue: teamATotal,
      },
      sideB: {
        name: teamB?.name || "Team B",
        players: teamBPlayers,
        picks: teamBPicks,
        totalValue: teamBTotal,
      },
      // Also include teamA/teamB for backwards compatibility
      teamA: {
        name: teamA?.name || "Team A",
        players: teamAPlayers,
        picks: teamAPicks,
        total: teamATotal,
      },
      teamB: {
        name: teamB?.name || "Team B",
        players: teamBPlayers,
        picks: teamBPicks,
        total: teamBTotal,
      },
      difference: Math.abs(valueDifferential),
      percentDifference: winnerPercentage,
      valueDifferential,
      winner,
      winnerPercentage,
      verdict,
    });
  } catch (error: any) {
    console.error("Error analyzing trade:", error);
    res.status(500).json({ error: "Failed to analyze trade" });
  }
});

// Save trade for sharing
router.post("/api/trade/share", async (req, res) => {
  try {
    const shareCode = nanoid(10);
    const tradeData: InsertTradeResult = {
      shareCode,
      sleeperLeagueId: req.body.sleeperLeagueId,
      leagueName: req.body.leagueName,
      isSuperFlex: req.body.isSuperFlex || false,
      teamAName: req.body.teamAName || "Team A",
      teamAAssets: req.body.teamAAssets,
      teamATotal: req.body.teamATotal,
      teamBName: req.body.teamBName || "Team B",
      teamBAssets: req.body.teamBAssets,
      teamBTotal: req.body.teamBTotal,
      valueDifferential: req.body.valueDifferential,
      winner: req.body.winner,
      winnerPercentage: req.body.winnerPercentage,
      teamANeeds: req.body.teamANeeds,
      teamBNeeds: req.body.teamBNeeds,
      verdict: req.body.verdict,
    };
    
    const result = await storage.createTradeResult(tradeData);
    res.json({ shareCode: result.shareCode, id: result.id });
  } catch (error: any) {
    console.error("Error saving trade:", error);
    res.status(500).json({ error: "Failed to save trade" });
  }
});

// Get shared trade
router.get("/api/trade/share/:shareCode", async (req, res) => {
  try {
    const result = await storage.getTradeResultByShareCode(req.params.shareCode);
    if (!result) {
      return res.status(404).json({ error: "Trade not found" });
    }
    res.json(result);
  } catch (error: any) {
    console.error("Error fetching trade:", error);
    res.status(500).json({ error: "Failed to fetch trade" });
  }
});

// ============================================
// Trade Calculator - Team Import & Impact Analysis
// ============================================

// Get teams for a specific league (for trade calculator import)
router.get("/api/trade/league/:leagueId/teams", async (req, res) => {
  try {
    const { leagueId } = req.params;
    const data = await importLeagueForValuation(leagueId);
    const draftRounds = data.league.settings.draft_rounds || 4;
    const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
    
    // Fetch Sleeper players
    const sleeperPlayers = await fetchSleeperPlayers();
    
    // Calculate valuations for each team
    const isSf = data.isSuperFlex;
    const teamsWithValues = teams.map(team => {
      let rosterValue = 0;
      let pickValue = 0;
      const playerDetails: any[] = [];
      
      for (const playerId of team.players) {
        const player = getPlayerBySleeperId(playerId);
        if (player) {
          const value = isSf ? player.valueSf : player.value;
          rosterValue += value;
          playerDetails.push({
            sleeperId: player.sleeperId,
            name: player.fullName,
            position: player.position,
            team: player.team,
            age: player.age,
            value,
            tier: player.tier,
          });
        } else {
          // Try getting from Sleeper database for position
          const sleeperPlayer = sleeperPlayers.get(playerId);
          if (sleeperPlayer) {
            playerDetails.push({
              sleeperId: playerId,
              name: sleeperPlayer.full_name || "Unknown",
              position: sleeperPlayer.position,
              team: sleeperPlayer.team || "FA",
              age: sleeperPlayer.age || null,
              value: 0,
              tier: "Unknown",
            });
          }
        }
      }
      
      // Calculate pick values
      const pickDetails: any[] = [];
      for (const pick of team.picks) {
        const pickYear = typeof pick.year === 'string' ? parseInt(pick.year, 10) : pick.year;
        const value = getPickValue(pickYear, pick.round, "mid", isSf);
        pickValue += value;
        pickDetails.push({
          year: pickYear,
          round: pick.round,
          value,
          originalOwner: pick.originalOwner,
        });
      }
      
      return {
        rosterId: team.rosterId,
        ownerName: team.ownerName,
        ownerId: team.ownerId,
        avatar: team.avatarUrl || null,
        record: `${team.wins}-${team.losses}`,
        players: playerDetails.sort((a, b) => b.value - a.value),
        picks: pickDetails.sort((a, b) => a.year - b.year || a.round - b.round),
        rosterValue,
        pickValue,
        totalValue: rosterValue + pickValue,
      };
    }).sort((a, b) => b.totalValue - a.totalValue);
    
    // Add rankings
    teamsWithValues.forEach((team, index) => {
      (team as any).rank = index + 1;
    });
    
    res.json({
      leagueId,
      leagueName: data.league.name,
      totalTeams: teamsWithValues.length,
      superflex: isSf,
      ppr: data.league.scoring_settings?.rec || 1,
      tep: data.league.scoring_settings?.bonus_rec_te || 0,
      teams: teamsWithValues,
    });
  } catch (error: any) {
    console.error("Error fetching league teams:", error);
    res.status(500).json({ error: "Failed to fetch league teams" });
  }
});

// Calculate trade impact on a team
router.post("/api/trade/impact", async (req, res) => {
  try {
    const { leagueId, rosterId, givingPlayers, givingPicks, receivingPlayers, receivingPicks, settings } = req.body;
    
    if (!leagueId || !rosterId) {
      return res.status(400).json({ error: "League ID and roster ID are required" });
    }
    
    const data = await importLeagueForValuation(leagueId);
    const draftRounds = data.league.settings.draft_rounds || 4;
    const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
    
    // Use settings or league defaults
    const isSf = settings?.superflex ?? data.isSuperFlex;
    
    // Find the user's team
    const userTeam = teams.find(t => t.rosterId === rosterId);
    if (!userTeam) {
      return res.status(404).json({ error: "Team not found" });
    }
    
    // Calculate current team value and rank
    let currentRosterValue = 0;
    let currentPickValue = 0;
    const currentPlayerIds = new Set(userTeam.players);
    
    for (const playerId of userTeam.players) {
      const player = getPlayerBySleeperId(playerId);
      if (player) {
        currentRosterValue += isSf ? player.valueSf : player.value;
      }
    }
    
    for (const pick of userTeam.picks) {
      const pickYear = typeof pick.year === 'string' ? parseInt(pick.year, 10) : pick.year;
      currentPickValue += getPickValue(pickYear, pick.round, "mid", isSf);
    }
    
    const currentTotalValue = currentRosterValue + currentPickValue;
    
    // Calculate all teams' values for ranking
    const allTeamValues = teams.map(team => {
      let value = 0;
      for (const playerId of team.players) {
        const player = getPlayerBySleeperId(playerId);
        if (player) value += isSf ? player.valueSf : player.value;
      }
      for (const pick of team.picks) {
        const pickYear = typeof pick.year === 'string' ? parseInt(pick.year, 10) : pick.year;
        value += getPickValue(pickYear, pick.round, "mid", isSf);
      }
      return { rosterId: team.rosterId, value };
    }).sort((a, b) => b.value - a.value);
    
    const currentRank = allTeamValues.findIndex(t => t.rosterId === rosterId) + 1;
    
    // Calculate value changes from trade
    let givingValue = 0;
    let receivingValue = 0;
    
    // Calculate giving value
    for (const player of (givingPlayers || [])) {
      const p = getPlayerBySleeperId(player.sleeperId);
      if (p) givingValue += isSf ? p.valueSf : p.value;
    }
    for (const pick of (givingPicks || [])) {
      givingValue += getPickValue(pick.year, pick.round, pick.tier || "mid", isSf);
    }
    
    // Calculate receiving value
    for (const player of (receivingPlayers || [])) {
      const p = getPlayerBySleeperId(player.sleeperId);
      if (p) receivingValue += isSf ? p.valueSf : p.value;
    }
    for (const pick of (receivingPicks || [])) {
      receivingValue += getPickValue(pick.year, pick.round, pick.tier || "mid", isSf);
    }
    
    const newTotalValue = currentTotalValue - givingValue + receivingValue;
    const valueChange = newTotalValue - currentTotalValue;
    
    // Calculate new ranking
    const newTeamValues = allTeamValues.map(t => {
      if (t.rosterId === rosterId) {
        return { ...t, value: newTotalValue };
      }
      return t;
    }).sort((a, b) => b.value - a.value);
    
    const newRank = newTeamValues.findIndex(t => t.rosterId === rosterId) + 1;
    const rankChange = currentRank - newRank; // Positive = moved up
    
    // Calculate position breakdown changes
    const positionChanges: Record<string, { before: number; after: number; change: number }> = {
      QB: { before: 0, after: 0, change: 0 },
      RB: { before: 0, after: 0, change: 0 },
      WR: { before: 0, after: 0, change: 0 },
      TE: { before: 0, after: 0, change: 0 },
    };
    
    // Count current players by position
    for (const playerId of userTeam.players) {
      const player = getPlayerBySleeperId(playerId);
      if (player && positionChanges[player.position]) {
        positionChanges[player.position].before += isSf ? player.valueSf : player.value;
      }
    }
    
    // Calculate after-trade position values
    for (const pos of Object.keys(positionChanges)) {
      positionChanges[pos].after = positionChanges[pos].before;
    }
    
    // Subtract giving players
    for (const player of (givingPlayers || [])) {
      const p = getPlayerBySleeperId(player.sleeperId);
      if (p && positionChanges[p.position]) {
        positionChanges[p.position].after -= isSf ? p.valueSf : p.value;
      }
    }
    
    // Add receiving players
    for (const player of (receivingPlayers || [])) {
      const p = getPlayerBySleeperId(player.sleeperId);
      if (p && positionChanges[p.position]) {
        positionChanges[p.position].after += isSf ? p.valueSf : p.value;
      }
    }
    
    // Calculate changes
    for (const pos of Object.keys(positionChanges)) {
      positionChanges[pos].change = positionChanges[pos].after - positionChanges[pos].before;
    }
    
    res.json({
      teamName: userTeam.ownerName,
      before: {
        totalValue: currentTotalValue,
        rosterValue: currentRosterValue,
        pickValue: currentPickValue,
        rank: currentRank,
      },
      after: {
        totalValue: newTotalValue,
        rosterValue: currentRosterValue - givingValue + receivingValue,
        pickValue: currentPickValue, // Simplified - actual pick changes tracked separately
        rank: newRank,
      },
      changes: {
        value: valueChange,
        valuePercent: Math.round((valueChange / currentTotalValue) * 100 * 10) / 10,
        rank: rankChange,
      },
      positionChanges,
      trade: {
        givingValue,
        receivingValue,
        netValue: receivingValue - givingValue,
      },
    });
  } catch (error: any) {
    console.error("Error calculating trade impact:", error);
    res.status(500).json({ error: "Failed to calculate trade impact" });
  }
});

// ============================================
// Multi-League Portfolio Endpoints
// ============================================

// Get portfolio overview for a user (all leagues aggregated)
router.get("/api/portfolio/:username", async (req, res) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  
  try {
    const { username } = req.params;
    
    // Get user and their dynasty leagues
    const userData = await getUserDynastyLeagues(username, true);
    if (!userData) {
      return res.status(404).json({ error: "User not found on Sleeper" });
    }
    
    // Fetch Sleeper player database
    const sleeperPlayers = await fetchSleeperPlayers();
    
    // Calculate valuations for all leagues
    const leagueResults = await Promise.all(
      userData.leagues.map(async (league) => {
        try {
          const data = await importLeagueForValuation(league.leagueId);
          const draftRounds = data.league.settings.draft_rounds || 4;
          const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
          const isSf = data.isSuperFlex;
          
          // Find user's roster
          const userRoster = data.rosters.find(r => r.owner_id === userData.user.user_id);
          if (!userRoster) {
            return null; // User not in this league
          }
          
          const userTeam = teams.find(t => t.rosterId === userRoster.roster_id);
          if (!userTeam) {
            return null;
          }
          
          // Calculate user's team value
          let rosterValue = 0;
          let pickValue = 0;
          let totalAge = 0;
          let playerCount = 0;
          const positionBreakdown: Record<string, { count: number; value: number; players: any[] }> = {
            QB: { count: 0, value: 0, players: [] },
            RB: { count: 0, value: 0, players: [] },
            WR: { count: 0, value: 0, players: [] },
            TE: { count: 0, value: 0, players: [] },
          };
          
          for (const playerId of userTeam.players) {
            const player = getPlayerBySleeperId(playerId);
            if (player) {
              const value = isSf ? player.valueSf : player.value;
              rosterValue += value;
              
              if (positionBreakdown[player.position]) {
                positionBreakdown[player.position].count++;
                positionBreakdown[player.position].value += value;
                positionBreakdown[player.position].players.push({
                  name: player.fullName,
                  team: player.team,
                  value,
                  age: player.age,
                  tier: player.tier,
                });
              }
              
              if (player.age) {
                totalAge += player.age;
                playerCount++;
              }
            } else {
              // Get info from Sleeper for unknown players
              const sleeperPlayer = sleeperPlayers.get(playerId);
              if (sleeperPlayer && positionBreakdown[sleeperPlayer.position]) {
                positionBreakdown[sleeperPlayer.position].count++;
                positionBreakdown[sleeperPlayer.position].players.push({
                  name: sleeperPlayer.full_name,
                  team: sleeperPlayer.team || "FA",
                  value: 0,
                  age: sleeperPlayer.age || null,
                  tier: "Unranked",
                });
                
                if (sleeperPlayer.age) {
                  totalAge += sleeperPlayer.age;
                  playerCount++;
                }
              }
            }
          }
          
          // Calculate pick values
          const picksWithValues: any[] = [];
          for (const pick of userTeam.picks) {
            let tier = "unknown";
            const originalOwnerTeam = teams.find(t => t.rosterId === pick.originalOwner);
            if (originalOwnerTeam) {
              const winPct = originalOwnerTeam.wins / (originalOwnerTeam.wins + originalOwnerTeam.losses || 1);
              if (winPct <= 0.33) tier = "early";
              else if (winPct <= 0.66) tier = "mid";
              else tier = "late";
            }
            
            const value = getPickValue(parseInt(pick.year), pick.round, tier, isSf);
            pickValue += value;
            
            picksWithValues.push({
              year: parseInt(pick.year),
              round: pick.round,
              tier,
              value,
              leagueName: league.name,
            });
          }
          
          // Calculate rank among all teams
          const allTeamValues = teams.map(team => {
            let teamRosterValue = 0;
            let teamPickValue = 0;
            
            for (const playerId of team.players) {
              const player = getPlayerBySleeperId(playerId);
              if (player) {
                teamRosterValue += isSf ? player.valueSf : player.value;
              }
            }
            
            for (const pick of team.picks) {
              let tier = "unknown";
              const originalOwnerTeam = teams.find(t => t.rosterId === pick.originalOwner);
              if (originalOwnerTeam) {
                const winPct = originalOwnerTeam.wins / (originalOwnerTeam.wins + originalOwnerTeam.losses || 1);
                if (winPct <= 0.33) tier = "early";
                else if (winPct <= 0.66) tier = "mid";
                else tier = "late";
              }
              teamPickValue += getPickValue(parseInt(pick.year), pick.round, tier, isSf);
            }
            
            return {
              rosterId: team.rosterId,
              totalValue: teamRosterValue + teamPickValue,
            };
          }).sort((a, b) => b.totalValue - a.totalValue);
          
          const rank = allTeamValues.findIndex(t => t.rosterId === userTeam.rosterId) + 1;
          const avgAge = playerCount > 0 ? totalAge / playerCount : null;
          const archetype = detectTeamArchetype(rosterValue, pickValue, avgAge || 25, 0);
          
          return {
            leagueId: league.leagueId,
            leagueName: league.name,
            season: league.season,
            superflex: isSf,
            totalRosters: league.size,
            rank,
            totalValue: rosterValue + pickValue,
            rosterValue,
            pickValue,
            avgAge,
            archetype: archetype.archetype,
            positionBreakdown,
            picks: picksWithValues,
            record: `${userTeam.wins}-${userTeam.losses}`,
          };
        } catch (err) {
          console.error(`Error processing league ${league.leagueId}:`, err);
          return null;
        }
      })
    );
    
    // Filter out failed leagues
    const validLeagues = leagueResults.filter(Boolean) as NonNullable<typeof leagueResults[0]>[];
    
    // Aggregate stats
    const totalValue = validLeagues.reduce((sum, l) => sum + l.totalValue, 0);
    const totalRosterValue = validLeagues.reduce((sum, l) => sum + l.rosterValue, 0);
    const totalPickValue = validLeagues.reduce((sum, l) => sum + l.pickValue, 0);
    
    // Aggregate all picks across leagues
    const allPicks = validLeagues.flatMap(l => l.picks);
    allPicks.sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.round - b.round;
    });
    
    // Aggregate position values
    const aggregatePositions: Record<string, { count: number; value: number }> = {};
    for (const league of validLeagues) {
      for (const [pos, data] of Object.entries(league.positionBreakdown)) {
        if (!aggregatePositions[pos]) {
          aggregatePositions[pos] = { count: 0, value: 0 };
        }
        aggregatePositions[pos].count += data.count;
        aggregatePositions[pos].value += data.value;
      }
    }
    
    // Calculate average rank
    const avgRank = validLeagues.length > 0
      ? validLeagues.reduce((sum, l) => sum + l.rank, 0) / validLeagues.length
      : null;
    
    res.json({
      user: {
        userId: userData.user.user_id,
        username: userData.user.username,
        displayName: userData.user.display_name,
        avatar: userData.user.avatar,
      },
      summary: {
        totalLeagues: validLeagues.length,
        totalValue,
        totalRosterValue,
        totalPickValue,
        averageRank: avgRank ? parseFloat(avgRank.toFixed(1)) : null,
        totalPicks: allPicks.length,
        positionBreakdown: aggregatePositions,
      },
      leagues: validLeagues,
      allPicks,
    });
  } catch (error: any) {
    console.error("Error fetching portfolio:", error);
    res.status(500).json({ error: "Failed to fetch portfolio" });
  }
});

// In-memory store for portfolio shares (could be moved to database for persistence)
const portfolioShares = new Map<string, any>();

// Save portfolio for sharing
router.post("/api/portfolio/share", async (req, res) => {
  try {
    const portfolioData = req.body;
    if (!portfolioData || !portfolioData.user) {
      return res.status(400).json({ error: "Portfolio data is required" });
    }
    
    const shareCode = nanoid(10);
    portfolioShares.set(shareCode, {
      ...portfolioData,
      shareCode,
      createdAt: new Date().toISOString(),
    });
    
    // Clean up old shares (keep only last 1000)
    if (portfolioShares.size > 1000) {
      const keys = Array.from(portfolioShares.keys());
      for (let i = 0; i < keys.length - 1000; i++) {
        portfolioShares.delete(keys[i]);
      }
    }
    
    res.json({ shareCode });
  } catch (error: any) {
    console.error("Error saving portfolio share:", error);
    res.status(500).json({ error: "Failed to save portfolio" });
  }
});

// Get shared portfolio
router.get("/api/portfolio/share/:shareCode", async (req, res) => {
  try {
    const { shareCode } = req.params;
    const portfolio = portfolioShares.get(shareCode);
    
    if (!portfolio) {
      return res.status(404).json({ error: "Portfolio not found or expired" });
    }
    
    res.json(portfolio);
  } catch (error: any) {
    console.error("Error getting shared portfolio:", error);
    res.status(500).json({ error: "Failed to get portfolio" });
  }
});

// ============================================
// Power Rankings Endpoints
// ============================================

// Get power rankings for a league
router.get("/api/power-rankings/:leagueId", async (req, res) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  
  try {
    const { leagueId } = req.params;
    
    const data = await importLeagueForValuation(leagueId);
    const draftRounds = data.league.settings.draft_rounds || 4;
    const teams = mapRostersToTeams(data.rosters, data.users, data.tradedPicks, data.league.season, draftRounds);
    const isSf = data.isSuperFlex;
    const sleeperPlayers = await fetchSleeperPlayers();
    
    // Calculate power score for each team
    const powerRankings = teams.map(team => {
      let rosterValue = 0;
      let starterValue = 0;
      let pickValue = 0;
      let totalAge = 0;
      let playerCount = 0;
      let eliteCount = 0;
      let starCount = 0;
      
      const positionBreakdown: Record<string, { count: number; value: number; players: any[] }> = {
        QB: { count: 0, value: 0, players: [] },
        RB: { count: 0, value: 0, players: [] },
        WR: { count: 0, value: 0, players: [] },
        TE: { count: 0, value: 0, players: [] },
      };
      
      for (const playerId of team.players) {
        const player = getPlayerBySleeperId(playerId);
        if (player) {
          const value = isSf ? player.valueSf : player.value;
          rosterValue += value;
          
          if (positionBreakdown[player.position]) {
            positionBreakdown[player.position].count++;
            positionBreakdown[player.position].value += value;
            positionBreakdown[player.position].players.push({
              name: player.fullName,
              team: player.team,
              value,
              age: player.age,
              tier: player.tier,
            });
          }
          
          if (player.tier === "Elite") eliteCount++;
          if (player.tier === "Star") starCount++;
          
          if (player.age) {
            totalAge += player.age;
            playerCount++;
          }
        } else {
          const sleeperPlayer = sleeperPlayers.get(playerId);
          if (sleeperPlayer && positionBreakdown[sleeperPlayer.position]) {
            positionBreakdown[sleeperPlayer.position].count++;
            positionBreakdown[sleeperPlayer.position].players.push({
              name: sleeperPlayer.full_name,
              team: sleeperPlayer.team || "FA",
              value: 0,
              age: sleeperPlayer.age,
              tier: "Unranked",
            });
            if (sleeperPlayer.age) {
              totalAge += sleeperPlayer.age;
              playerCount++;
            }
          }
        }
      }
      
      // Sort players by value and calculate starter value (top starters)
      for (const pos of Object.keys(positionBreakdown)) {
        positionBreakdown[pos].players.sort((a, b) => b.value - a.value);
      }
      
      // Calculate starter value: 1-2 QBs, 2-3 RBs, 3 WRs, 1-2 TEs (typical starting lineup)
      const qbStarters = positionBreakdown.QB.players.slice(0, isSf ? 2 : 1);
      const rbStarters = positionBreakdown.RB.players.slice(0, 3);
      const wrStarters = positionBreakdown.WR.players.slice(0, 3);
      const teStarters = positionBreakdown.TE.players.slice(0, 2);
      
      starterValue = [...qbStarters, ...rbStarters, ...wrStarters, ...teStarters]
        .reduce((sum, p) => sum + p.value, 0);
      
      // Calculate pick values
      const picks: any[] = [];
      for (const pick of team.picks) {
        let tier = "unknown";
        const originalOwnerTeam = teams.find(t => t.rosterId === pick.originalOwner);
        if (originalOwnerTeam) {
          const winPct = originalOwnerTeam.wins / (originalOwnerTeam.wins + originalOwnerTeam.losses || 1);
          if (winPct <= 0.33) tier = "early";
          else if (winPct <= 0.66) tier = "mid";
          else tier = "late";
        }
        
        const value = getPickValue(parseInt(pick.year), pick.round, tier, isSf);
        pickValue += value;
        picks.push({
          year: parseInt(pick.year),
          round: pick.round,
          tier,
          value,
        });
      }
      
      const avgAge = playerCount > 0 ? totalAge / playerCount : 25;
      const totalValue = rosterValue + pickValue;
      const archetype = detectTeamArchetype(rosterValue, pickValue, avgAge, eliteCount + starCount);
      
      // Power score calculation:
      // 60% starter value (win-now power)
      // 25% total roster value (depth)
      // 15% pick value (future potential)
      // Bonus for elite/star players
      const powerScore = Math.round(
        (starterValue * 0.6) + 
        (rosterValue * 0.25) + 
        (pickValue * 0.15) +
        (eliteCount * 500) +
        (starCount * 250)
      );
      
      // Strength of schedule (based on opponents' win percentage)
      // For now, we'll use a simplified version
      const winPct = team.wins / (team.wins + team.losses || 1);
      
      return {
        rosterId: team.rosterId,
        ownerName: team.ownerName,
        avatarUrl: team.avatarUrl,
        record: `${team.wins}-${team.losses}`,
        wins: team.wins,
        losses: team.losses,
        winPct: parseFloat(winPct.toFixed(3)),
        powerScore,
        totalValue,
        starterValue,
        rosterValue,
        pickValue,
        avgAge: parseFloat(avgAge.toFixed(1)),
        archetype: archetype.archetype,
        archetypeDescription: archetype.description,
        eliteCount,
        starCount,
        positionBreakdown: Object.fromEntries(
          Object.entries(positionBreakdown).map(([pos, data]) => [
            pos,
            { 
              count: data.count, 
              value: data.value,
              topPlayers: data.players.slice(0, 3).map(p => ({ name: p.name, value: p.value })),
            }
          ])
        ),
        picks: picks.slice(0, 5), // Top 5 picks
        pickCount: picks.length,
      };
    });
    
    // Sort by power score
    powerRankings.sort((a, b) => b.powerScore - a.powerScore);
    
    // Add rank
    const rankedTeams = powerRankings.map((team, idx) => ({
      ...team,
      rank: idx + 1,
      previousRank: null, // Would need historical data for this
      rankChange: null,
    }));
    
    // Calculate league averages
    const avgPowerScore = powerRankings.reduce((sum, t) => sum + t.powerScore, 0) / powerRankings.length;
    const avgTotalValue = powerRankings.reduce((sum, t) => sum + t.totalValue, 0) / powerRankings.length;
    const avgAge = powerRankings.reduce((sum, t) => sum + t.avgAge, 0) / powerRankings.length;
    
    res.json({
      leagueId: data.league.league_id,
      leagueName: data.league.name,
      season: data.league.season,
      superflex: isSf,
      totalTeams: teams.length,
      averages: {
        powerScore: Math.round(avgPowerScore),
        totalValue: Math.round(avgTotalValue),
        avgAge: parseFloat(avgAge.toFixed(1)),
      },
      teams: rankedTeams,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Error calculating power rankings:", error);
    res.status(500).json({ error: "Failed to calculate power rankings" });
  }
});

export default router;