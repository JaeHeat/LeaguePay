import { useState, useEffect } from "react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PublicHeader } from "@/components/public-header";
import { DynastyToolsNav } from "@/components/dynasty-tools-nav";
import { SkeletonStatCards, SkeletonTeamList, SkeletonLeagueButtons } from "@/components/ui/skeleton-cards";
import { useSleeperLink } from "@/hooks/use-sleeper-link";
import { 
  TrendingUp, TrendingDown, Trophy, Users, Loader2, 
  Search, ArrowRight, ChevronRight, ChevronDown, ChevronUp,
  Crown, Rocket, Building, Layers, Flame, Target, Zap,
  ArrowUpDown, Share2, Copy, Check, BarChart3, Info,
  HelpCircle, Link as LinkIcon, X, AlertCircle, RefreshCw,
  History, ArrowUp, ArrowDown, Minus
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useRoute, Link, useSearch } from "wouter";
import { useRecentUsernames } from "@/hooks/use-recent-usernames";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/queryClient";

interface PowerTeam {
  rosterId: number;
  ownerName: string;
  avatarUrl: string | null;
  record: string;
  wins: number;
  losses: number;
  winPct: number;
  powerScore: number;
  totalValue: number;
  starterValue: number;
  rosterValue: number;
  pickValue: number;
  avgAge: number;
  archetype: string;
  archetypeDescription: string;
  eliteCount: number;
  starCount: number;
  rank: number;
  previousRank: number | null;
  rankChange: number | null;
  positionBreakdown: Record<string, { count: number; value: number; topPlayers: Array<{ name: string; value: number }> }>;
  picks: Array<{ year: number; round: number; tier: string; value: number }>;
  pickCount: number;
}

interface PowerRankingsData {
  leagueId: string;
  leagueName: string;
  season: string;
  superflex: boolean;
  totalTeams: number;
  averages: {
    powerScore: number;
    totalValue: number;
    avgAge: number;
  };
  teams: PowerTeam[];
  generatedAt: string;
}

interface SleeperLeague {
  leagueId: string;
  name: string;
  season: string;
  size?: number;
  totalRosters?: number;
  type?: string;
  isSuperFlex?: boolean;
  avatarUrl?: string | null;
}

const ARCHETYPE_CONFIG: Record<string, { icon: typeof Trophy; color: string; label: string }> = {
  contender: { icon: Crown, color: "text-yellow-500", label: "Contender" },
  rising: { icon: Rocket, color: "text-green-500", label: "Rising" },
  retooling: { icon: Building, color: "text-blue-500", label: "Retooling" },
  rebuilding: { icon: Layers, color: "text-orange-500", label: "Rebuilding" },
  tanking: { icon: Flame, color: "text-red-500", label: "Tanking" },
};

const POSITION_COLORS: Record<string, string> = {
  QB: "bg-red-500",
  RB: "bg-green-500",
  WR: "bg-blue-500",
  TE: "bg-purple-500",
};

const POWER_SCORE_EXPLANATION = `Power Score is calculated from:
• Starter Value (40%): Value of your best starting lineup
• Roster Depth (25%): Total bench value for injuries/byes  
• Draft Capital (20%): Future picks weighted by round
• Elite Talent (15%): Bonus for top-tier players

Higher = More competitive for championships.`;

function formatValue(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return value.toString();
}

export default function PowerRankings() {
  usePageMeta({ title: "Power Rankings | LeaguePay", description: "See how teams rank by strength, performance trends, and projected standings." });
  const [match, params] = useRoute("/power-rankings/:leagueId");
  const searchParams = useSearch();
  const urlUser = new URLSearchParams(searchParams).get("user");
  const { toast } = useToast();
  
  const {
    sleeperUsername,
    setSleeperUsername,
    sleeperUser,
    sleeperLinked,
    isLoadingUser,
    isLinkingAccount,
    hasCheckedLink,
    lookupUser,
    linkAccount,
    unlinkAccount,
    reset: resetSleeper,
  } = useSleeperLink({ autoLoad: true });
  
  const [step, setStep] = useState<"username" | "leagues" | "loading" | "results">("username");
  const [selectedLeague, setSelectedLeague] = useState<SleeperLeague | null>(null);
  const [isLoadingRankings, setIsLoadingRankings] = useState(false);
  const [rankings, setRankings] = useState<PowerRankingsData | null>(null);
  const [expandedTeam, setExpandedTeam] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"power" | "value" | "record">("power");
  const { recentUsernames, saveUsername, removeUsername } = useRecentUsernames();
  const { user: authUser, isAuthenticated: isLoggedIn } = useAuth();
  const [retryCount, setRetryCount] = useState(0);
  const [showHistorical, setShowHistorical] = useState(false);
  const [historicalRankings, setHistoricalRankings] = useState<Record<string, { rank: number; powerScore: number; date: string }[]> | null>(null);
  const [archetypeFilter, setArchetypeFilter] = useState<string>("All");
  const [compareMode, setCompareMode] = useState(false);
  const [selectedTeams, setSelectedTeams] = useState<PowerTeam[]>([]);

  useEffect(() => {
    if (match && params?.leagueId) {
      loadRankings(params.leagueId);
    }
  }, [match, params?.leagueId]);

  useEffect(() => {
    if (urlUser && !sleeperUsername) {
      setSleeperUsername(urlUser);
      if (!match || !params?.leagueId) {
        lookupUser(urlUser).then(result => {
          if (result) {
            setStep("leagues");
          }
        });
      }
    }
  }, [urlUser]);

  useEffect(() => {
    if (hasCheckedLink && sleeperLinked && sleeperUser && step === "username") {
      setStep("leagues");
    }
  }, [hasCheckedLink, sleeperLinked, sleeperUser, step]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        const input = document.querySelector('[data-testid="input-sleeper-username"]') as HTMLInputElement;
        if (input && document.activeElement !== input) {
          e.preventDefault();
          input.focus();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function saveSnapshotToServer(leagueId: string, data: PowerRankingsData) {
    try {
      await apiRequest("POST", "/api/rankings-history", {
        leagueId,
        sleeperLeagueId: data.leagueId,
        snapshotData: data.teams.map(t => ({
          rosterId: t.rosterId,
          ownerName: t.ownerName,
          rank: t.rank,
          powerScore: t.powerScore,
          totalValue: t.totalValue,
          archetype: t.archetype,
          record: t.record,
        })),
      });
    } catch (e) {}
  }

  async function loadServerHistory(leagueId: string): Promise<Record<string, { rank: number; powerScore: number; date: string }[]> | null> {
    try {
      const res = await fetch(`/api/rankings-history/${leagueId}`, { credentials: "include" });
      if (!res.ok) return null;
      const snapshots = await res.json();
      if (!snapshots || snapshots.length === 0) return null;

      const history: Record<string, { rank: number; powerScore: number; date: string }[]> = {};
      const sorted = snapshots.sort((a: any, b: any) => 
        new Date(a.snapshotDate).getTime() - new Date(b.snapshotDate).getTime()
      );
      for (const snapshot of sorted) {
        const teams = snapshot.snapshotData as Array<{ rosterId: number; rank: number; powerScore: number }>;
        if (!Array.isArray(teams)) continue;
        for (const team of teams) {
          const key = String(team.rosterId);
          if (!history[key]) history[key] = [];
          history[key].push({
            rank: team.rank,
            powerScore: team.powerScore,
            date: snapshot.snapshotDate,
          });
        }
      }
      return history;
    } catch {
      return null;
    }
  }

  async function loadRankings(leagueId: string) {
    setStep("loading");
    setIsLoadingRankings(true);
    try {
      const response = await fetch(`/api/power-rankings/${leagueId}`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to load rankings");
      }
      const data = await response.json();
      
      const historyKey = `powerRankingsHistory_${leagueId}`;
      let history: Record<string, { rank: number; powerScore: number; date: string }[]> = {};
      try {
        const stored = localStorage.getItem(historyKey);
        if (stored) {
          history = JSON.parse(stored);
        }
      } catch (e) {}
      
      const today = new Date().toISOString().split("T")[0];
      data.teams.forEach((team: PowerTeam) => {
        const key = String(team.rosterId);
        if (!history[key]) {
          history[key] = [];
        }
        const lastEntry = history[key][history[key].length - 1];
        if (!lastEntry || lastEntry.date !== today) {
          history[key].push({
            rank: team.rank,
            powerScore: team.powerScore,
            date: today
          });
          if (history[key].length > 10) {
            history[key] = history[key].slice(-10);
          }
        }
      });
      localStorage.setItem(historyKey, JSON.stringify(history));

      if (isLoggedIn) {
        saveSnapshotToServer(leagueId, data);
        const serverHistory = await loadServerHistory(leagueId);
        if (serverHistory && Object.keys(serverHistory).length > 0) {
          setHistoricalRankings(serverHistory);
        } else {
          setHistoricalRankings(history);
        }
      } else {
        setHistoricalRankings(history);
      }
      
      setRankings(data);
      setStep("results");
      setRetryCount(0);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Could not load power rankings.",
        variant: "destructive",
      });
      setStep("username");
      setRetryCount(prev => prev + 1);
    } finally {
      setIsLoadingRankings(false);
    }
  }

  async function handleLookupUser(usernameOverride?: string) {
    const result = await lookupUser(usernameOverride);
    if (result) {
      saveUsername(usernameOverride || sleeperUsername);
      setStep("leagues");
    }
  }

  async function selectLeague(league: SleeperLeague) {
    setSelectedLeague(league);
    loadRankings(league.leagueId);
  }

  function resetTool() {
    setStep("username");
    resetSleeper();
    setSelectedLeague(null);
    setRankings(null);
    setExpandedTeam(null);
  }

  function handleShareRankings() {
    if (!rankings) return;
    const teamsByRank = rankings.teams.slice().sort((a, b) => a.rank - b.rank);
    const lines = [`\u{1F3C6} ${rankings.leagueName} Power Rankings\n`];
    teamsByRank.forEach((team) => {
      lines.push(`${team.rank}. ${team.ownerName} (Score: ${team.powerScore})\n`);
    });
    const text = lines.join("");
    navigator.clipboard.writeText(text).then(() => {
      toast({
        title: "Rankings copied!",
        description: "Paste in your league chat",
      });
    }).catch(() => {
      toast({
        title: "Failed to copy",
        description: "Could not access clipboard",
        variant: "destructive",
      });
    });
  }

  function handleTeamClick(team: PowerTeam) {
    if (!compareMode) {
      setExpandedTeam(expandedTeam === team.rosterId ? null : team.rosterId);
      return;
    }
    const alreadySelected = selectedTeams.find(t => t.rosterId === team.rosterId);
    if (alreadySelected) {
      setSelectedTeams(selectedTeams.filter(t => t.rosterId !== team.rosterId));
    } else if (selectedTeams.length < 2) {
      setSelectedTeams([...selectedTeams, team]);
    }
  }

  const sortedTeams = (rankings?.teams.slice().sort((a, b) => {
    if (sortBy === "power") return a.rank - b.rank;
    if (sortBy === "value") return b.totalValue - a.totalValue;
    if (sortBy === "record") return b.winPct - a.winPct;
    return 0;
  }) || []).filter(team => {
    if (archetypeFilter === "All") return true;
    return team.archetype === archetypeFilter.toLowerCase();
  });

  const maxPowerScore = Math.max(...(rankings?.teams.map(t => t.powerScore) || [1]));

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <DynastyToolsNav 
          currentTool="power-rankings" 
          sleeperUsername={sleeperUsername}
          leagueId={rankings?.leagueId}
        />
        
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">League Power Rankings</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            See who's dominating your league with data-driven power rankings. 
            Based on starter value, depth, picks, and elite talent.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">/</kbd> to search
          </p>
        </div>

        {step === "username" && (
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Enter Sleeper Username
              </CardTitle>
              <CardDescription>
                We'll find your dynasty leagues
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Your Sleeper username"
                  value={sleeperUsername}
                  onChange={(e) => setSleeperUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLookupUser()}
                  disabled={sleeperLinked}
                  data-testid="input-sleeper-username"
                />
                <Button 
                  onClick={() => handleLookupUser()} 
                  disabled={isLoadingUser || !sleeperUsername.trim()}
                  data-testid="button-lookup-user"
                >
                  {isLoadingUser ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                </Button>
              </div>
              
              {sleeperLinked && (
                <div className="flex items-center justify-between text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                  <span className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-green-500" />
                    Linked to {sleeperUsername}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={unlinkAccount}
                    className="h-auto py-1 px-2"
                    data-testid="button-unlink-sleeper"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Unlink
                  </Button>
                </div>
              )}
              
              {!sleeperLinked && sleeperUsername.trim() && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={linkAccount}
                  disabled={isLinkingAccount}
                  className="w-full"
                  data-testid="button-link-sleeper"
                >
                  {isLinkingAccount ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <LinkIcon className="w-4 h-4 mr-2" />
                  )}
                  Remember My Sleeper Account
                </Button>
              )}
              
              {retryCount > 0 && (
                <div className="flex items-center gap-2 p-3 bg-destructive/10 rounded-md text-sm">
                  <AlertCircle className="w-4 h-4 text-destructive" />
                  <span>Having trouble? Check the username or try again.</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleLookupUser()}
                    className="ml-auto"
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Retry
                  </Button>
                </div>
              )}
              
              {recentUsernames.length > 0 && !sleeperLinked && (
                <div data-testid="recent-usernames-panel">
                  <p className="text-xs text-muted-foreground mb-2">Recent</p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentUsernames.map((username) => (
                      <div key={username} className="flex items-center gap-0.5" data-testid={`recent-username-${username}`}>
                        <Badge
                          variant="secondary"
                          className="cursor-pointer"
                          onClick={() => {
                            setSleeperUsername(username);
                            handleLookupUser(username);
                          }}
                          data-testid={`button-recent-username-${username}`}
                        >
                          {username}
                        </Badge>
                        <button
                          onClick={() => removeUsername(username)}
                          className="text-muted-foreground hover:text-foreground p-0.5"
                          data-testid={`button-remove-recent-${username}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <p className="text-xs text-muted-foreground">
                Your Sleeper username is case-sensitive
              </p>
            </CardContent>
          </Card>
        )}

        {step === "leagues" && sleeperUser && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {sleeperUser.user.avatar && (
                  <img 
                    src={`https://sleepercdn.com/avatars/thumbs/${sleeperUser.user.avatar}`} 
                    alt={sleeperUser.user.display_name}
                    className="w-10 h-10 rounded-full"
                  />
                )}
                <div>
                  <p className="font-semibold">{sleeperUser.user.display_name}</p>
                  <p className="text-sm text-muted-foreground">@{sleeperUser.user.username}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!sleeperLinked && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={linkAccount}
                    disabled={isLinkingAccount}
                    data-testid="button-link-sleeper"
                  >
                    {isLinkingAccount ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <LinkIcon className="w-4 h-4 mr-2" />
                    )}
                    Remember
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={resetTool}>
                  Change User
                </Button>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Select a League</CardTitle>
                <CardDescription>
                  Choose a league to view power rankings
                </CardDescription>
              </CardHeader>
              <CardContent>
                {sleeperUser.leagues.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    No dynasty leagues found for this user
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sleeperUser.leagues.map((league) => (
                      <button
                        key={league.leagueId}
                        onClick={() => selectLeague(league)}
                        className="w-full flex items-center justify-between p-4 rounded-lg border hover-elevate transition-colors text-left"
                        data-testid={`button-league-${league.leagueId}`}
                      >
                        <div>
                          <p className="font-medium">{league.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {league.size || league.totalRosters} teams • {league.season} Season
                            {league.isSuperFlex && " • Superflex"}
                          </p>
                        </div>
                        <ChevronRight className="w-5 h-5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {step === "loading" && (
          <div className="space-y-6">
            <SkeletonStatCards />
            <SkeletonTeamList count={6} />
          </div>
        )}

        {step === "results" && rankings && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">{rankings.leagueName}</h2>
                <p className="text-muted-foreground">
                  {rankings.totalTeams} teams • {rankings.superflex ? "Superflex" : "1QB"} • {rankings.season} Season
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                  <SelectTrigger className="w-[140px]" data-testid="select-sort">
                    <ArrowUpDown className="w-4 h-4 mr-2" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="power">Power Score</SelectItem>
                    <SelectItem value="value">Total Value</SelectItem>
                    <SelectItem value="record">Record</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShareRankings}
                  data-testid="button-share-rankings"
                >
                  <Share2 className="w-4 h-4 mr-2" />
                  Share Rankings
                </Button>
                <Button
                  variant={compareMode ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => {
                    setCompareMode(!compareMode);
                    setSelectedTeams([]);
                  }}
                  className="toggle-elevate"
                  data-testid="button-compare-teams"
                >
                  <Users className="w-4 h-4 mr-2" />
                  Compare
                </Button>
                <Button 
                  variant={showHistorical ? "secondary" : "outline"} 
                  size="sm"
                  onClick={() => setShowHistorical(!showHistorical)}
                  data-testid="button-toggle-history"
                >
                  <History className="w-4 h-4 mr-2" />
                  History
                </Button>
                <Button variant="ghost" onClick={resetTool} data-testid="button-new-rankings">
                  New Rankings
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-1">
                    <p className="text-sm text-muted-foreground">Avg Power Score</p>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button className="text-muted-foreground hover:text-foreground">
                          <HelpCircle className="w-3.5 h-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs whitespace-pre-line text-left">
                        {POWER_SCORE_EXPLANATION}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-2xl font-bold">{formatValue(rankings.averages.powerScore)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground">Avg Total Value</p>
                  <p className="text-2xl font-bold">{formatValue(rankings.averages.totalValue)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground">Avg Age</p>
                  <p className="text-2xl font-bold">{rankings.averages.avgAge.toFixed(1)}</p>
                </CardContent>
              </Card>
            </div>

            {showHistorical && historicalRankings && (
              <Card className="border-primary/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <History className="w-5 h-5" />
                    Historical Comparison
                  </CardTitle>
                  <CardDescription>
                    Track how power rankings have changed over time
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">Team</th>
                          <th className="text-center p-2">Current</th>
                          <th className="text-center p-2">Previous</th>
                          <th className="text-center p-2">Change</th>
                          <th className="text-center p-2">Best</th>
                          <th className="text-center p-2">Worst</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedTeams.map((team) => {
                          // Use rosterId as stable key
                          const teamHistory = historicalRankings[String(team.rosterId)] || [];
                          const previousRank = teamHistory.length >= 2 ? teamHistory[teamHistory.length - 2]?.rank : null;
                          const change = previousRank ? previousRank - team.rank : 0;
                          const bestRank = teamHistory.length > 0 ? Math.min(...teamHistory.map(h => h.rank)) : team.rank;
                          const worstRank = teamHistory.length > 0 ? Math.max(...teamHistory.map(h => h.rank)) : team.rank;
                          
                          return (
                            <tr key={team.rosterId} className="border-b" data-testid={`row-history-${team.rosterId}`}>
                              <td className="p-2 font-medium" data-testid={`text-team-name-${team.rosterId}`}>{team.ownerName}</td>
                              <td className="text-center p-2">
                                <span 
                                  className={team.rank <= 3 ? "font-bold text-yellow-500" : ""}
                                  data-testid={`text-current-rank-${team.rosterId}`}
                                >
                                  #{team.rank}
                                </span>
                              </td>
                              <td className="text-center p-2 text-muted-foreground" data-testid={`text-previous-rank-${team.rosterId}`}>
                                {previousRank ? `#${previousRank}` : "-"}
                              </td>
                              <td className="text-center p-2" data-testid={`text-rank-change-${team.rosterId}`}>
                                {change !== 0 ? (
                                  <span className={`flex items-center justify-center gap-1 ${
                                    change > 0 ? "text-green-500" : "text-red-500"
                                  }`}>
                                    {change > 0 ? (
                                      <ArrowUp className="w-3 h-3" />
                                    ) : (
                                      <ArrowDown className="w-3 h-3" />
                                    )}
                                    {Math.abs(change)}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground flex items-center justify-center">
                                    <Minus className="w-3 h-3" />
                                  </span>
                                )}
                              </td>
                              <td className="text-center p-2" data-testid={`text-best-rank-${team.rosterId}`}>
                                <span className="text-green-500">#{bestRank}</span>
                              </td>
                              <td className="text-center p-2" data-testid={`text-worst-rank-${team.rosterId}`}>
                                <span className="text-red-500">#{worstRank}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    {isLoggedIn 
                      ? "Historical data is saved to your account. Check back later to see changes over time."
                      : "Historical data is saved locally. Sign in to persist your rankings history across devices."}
                  </p>
                </CardContent>
              </Card>
            )}

            <div className="flex flex-wrap items-center gap-2" data-testid="archetype-filters">
              {["All", "Contender", "Rising", "Retooling", "Rebuilding", "Tanking"].map((label) => {
                const isActive = archetypeFilter === label;
                const config = label !== "All" ? ARCHETYPE_CONFIG[label.toLowerCase()] : null;
                const FilterIcon = config?.icon;
                return (
                  <Button
                    key={label}
                    variant={isActive ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => setArchetypeFilter(label)}
                    className={isActive ? "toggle-elevate toggle-elevated" : "toggle-elevate"}
                    data-testid={`button-filter-${label.toLowerCase()}`}
                  >
                    {FilterIcon && <FilterIcon className={`w-3.5 h-3.5 mr-1.5 ${config?.color}`} />}
                    {label}
                  </Button>
                );
              })}
            </div>

            {compareMode && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="compare-mode-indicator">
                <Users className="w-4 h-4" />
                <span>
                  {selectedTeams.length === 0 
                    ? "Click 2 teams to compare" 
                    : selectedTeams.length === 1 
                      ? `Selected: ${selectedTeams[0].ownerName} — pick one more`
                      : "Comparing 2 teams"}
                </span>
                {selectedTeams.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedTeams([])}
                    data-testid="button-clear-comparison"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Clear Comparison
                  </Button>
                )}
              </div>
            )}

            {compareMode && selectedTeams.length === 2 && (
              <Card data-testid="comparison-card">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <BarChart3 className="w-5 h-5" />
                      Team Comparison
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedTeams([])}
                      data-testid="button-clear-comparison-card"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Clear
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div />
                    <div className="font-semibold text-center" data-testid={`compare-name-${selectedTeams[0].rosterId}`}>{selectedTeams[0].ownerName}</div>
                    <div className="font-semibold text-center" data-testid={`compare-name-${selectedTeams[1].rosterId}`}>{selectedTeams[1].ownerName}</div>

                    <div className="text-muted-foreground">Power Score</div>
                    <div className="text-center font-medium" data-testid={`compare-power-${selectedTeams[0].rosterId}`}>{formatValue(selectedTeams[0].powerScore)}</div>
                    <div className="text-center font-medium" data-testid={`compare-power-${selectedTeams[1].rosterId}`}>{formatValue(selectedTeams[1].powerScore)}</div>

                    <div className="text-muted-foreground">Total Value</div>
                    <div className="text-center font-medium" data-testid={`compare-value-${selectedTeams[0].rosterId}`}>{formatValue(selectedTeams[0].totalValue)}</div>
                    <div className="text-center font-medium" data-testid={`compare-value-${selectedTeams[1].rosterId}`}>{formatValue(selectedTeams[1].totalValue)}</div>

                    <div className="text-muted-foreground">Average Age</div>
                    <div className="text-center font-medium" data-testid={`compare-age-${selectedTeams[0].rosterId}`}>{selectedTeams[0].avgAge}</div>
                    <div className="text-center font-medium" data-testid={`compare-age-${selectedTeams[1].rosterId}`}>{selectedTeams[1].avgAge}</div>

                    {["QB", "RB", "WR", "TE"].map((pos) => (
                      <div key={pos} className="contents">
                        <div className="text-muted-foreground flex items-center gap-1">
                          <Badge className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white`}>{pos}</Badge>
                        </div>
                        <div className="text-center font-medium" data-testid={`compare-${pos.toLowerCase()}-${selectedTeams[0].rosterId}`}>
                          {formatValue(selectedTeams[0].positionBreakdown[pos]?.value || 0)}
                        </div>
                        <div className="text-center font-medium" data-testid={`compare-${pos.toLowerCase()}-${selectedTeams[1].rosterId}`}>
                          {formatValue(selectedTeams[1].positionBreakdown[pos]?.value || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-3">
              {sortedTeams.map((team, idx) => {
                const ArchetypeIcon = ARCHETYPE_CONFIG[team.archetype]?.icon || Target;
                const archetypeConfig = ARCHETYPE_CONFIG[team.archetype] || { color: "text-muted-foreground", label: team.archetype };
                const isExpanded = expandedTeam === team.rosterId;
                const powerPct = (team.powerScore / maxPowerScore) * 100;

                return (
                  <Card key={team.rosterId} className={`overflow-hidden ${compareMode && selectedTeams.some(t => t.rosterId === team.rosterId) ? "ring-2 ring-primary" : ""}`}>
                    <button
                      onClick={() => handleTeamClick(team)}
                      className="w-full p-4 hover-elevate"
                      data-testid={`button-team-${team.rosterId}`}
                    >
                      <div className="flex items-center gap-4">
                        <div className={`flex items-center justify-center w-10 h-10 rounded-full font-bold text-lg ${
                          team.rank <= 3 ? "bg-yellow-500/20 text-yellow-500" : "bg-muted"
                        }`}>
                          {team.rank <= 3 ? (
                            <Crown className="w-5 h-5" />
                          ) : (
                            `#${team.rank}`
                          )}
                        </div>
                        
                        <div className="flex-1 text-left">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold">{team.ownerName}</span>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span>
                                  <Badge variant="outline" className={`${archetypeConfig.color} border-current cursor-help`}>
                                    <ArchetypeIcon className="w-3 h-3 mr-1" />
                                    {archetypeConfig.label}
                                  </Badge>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {team.archetypeDescription || `${archetypeConfig.label} team profile`}
                              </TooltipContent>
                            </Tooltip>
                            {team.eliteCount > 0 && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span>
                                    <Badge className="bg-yellow-500 text-yellow-950 cursor-help">
                                      <Zap className="w-3 h-3 mr-1" />
                                      {team.eliteCount} Elite
                                    </Badge>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Elite players are top-tier dynasty assets worth 7000+ value
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-sm mb-1">
                              <span className="text-muted-foreground flex items-center gap-1">
                                Power Score
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button className="text-muted-foreground hover:text-foreground">
                                      <Info className="w-3 h-3" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-xs whitespace-pre-line text-left">
                                    {POWER_SCORE_EXPLANATION}
                                  </TooltipContent>
                                </Tooltip>
                              </span>
                              <span className="font-bold">{formatValue(team.powerScore)}</span>
                            </div>
                            <Progress value={powerPct} className="h-2" />
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right hidden sm:block">
                            <p className="font-bold">{team.record}</p>
                            <p className="text-xs text-muted-foreground">Record</p>
                          </div>
                          <div className="text-right hidden sm:block">
                            <p className="font-bold">{formatValue(team.totalValue)}</p>
                            <p className="text-xs text-muted-foreground">Value</p>
                          </div>
                          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </div>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t p-4 space-y-4 bg-muted/30">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div>
                            <div className="flex items-center gap-1">
                              <p className="text-sm text-muted-foreground">Starter Value</p>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button className="text-muted-foreground hover:text-foreground">
                                    <Info className="w-3 h-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Combined value of your optimal starting lineup
                                </TooltipContent>
                              </Tooltip>
                            </div>
                            <p className="text-lg font-semibold">{formatValue(team.starterValue)}</p>
                          </div>
                          <div>
                            <div className="flex items-center gap-1">
                              <p className="text-sm text-muted-foreground">Roster Value</p>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button className="text-muted-foreground hover:text-foreground">
                                    <Info className="w-3 h-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Total value of all rostered players
                                </TooltipContent>
                              </Tooltip>
                            </div>
                            <p className="text-lg font-semibold">{formatValue(team.rosterValue)}</p>
                          </div>
                          <div>
                            <div className="flex items-center gap-1">
                              <p className="text-sm text-muted-foreground">Pick Value</p>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button className="text-muted-foreground hover:text-foreground">
                                    <Info className="w-3 h-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Combined value of all future draft picks
                                </TooltipContent>
                              </Tooltip>
                            </div>
                            <p className="text-lg font-semibold">{formatValue(team.pickValue)}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Avg Age</p>
                            <p className="text-lg font-semibold">{team.avgAge}</p>
                          </div>
                        </div>

                        <Separator />

                        <div>
                          <p className="text-sm font-medium mb-2">Position Breakdown</p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {Object.entries(team.positionBreakdown).map(([pos, data]) => (
                              <div key={pos} className="p-2 rounded bg-background">
                                <div className="flex items-center gap-2 mb-1">
                                  <Badge className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white`}>
                                    {pos}
                                  </Badge>
                                  <span className="text-sm font-medium">{formatValue(data.value)}</span>
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {data.topPlayers.slice(0, 2).map((p, i) => (
                                    <div key={i} className="truncate">{p.name}</div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {team.picks.length > 0 && (
                          <>
                            <Separator />
                            <div>
                              <p className="text-sm font-medium mb-2">Top Picks ({team.pickCount} total)</p>
                              <div className="flex flex-wrap gap-2">
                                {team.picks.map((pick, idx) => (
                                  <Badge key={idx} variant="outline">
                                    {pick.year} R{pick.round} ({formatValue(pick.value)})
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Generated at {new Date(rankings.generatedAt).toLocaleString()}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
