import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PublicHeader } from "@/components/public-header";
import { DynastyToolsNav } from "@/components/dynasty-tools-nav";
import { SkeletonStatCards, SkeletonTeamList, SkeletonLeagueButtons } from "@/components/ui/skeleton-cards";
import { useSleeperLink } from "@/hooks/use-sleeper-link";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { 
  TrendingUp, TrendingDown, Trophy, Users, Loader2, Copy, Share2, 
  Search, ArrowRight, ChevronRight, ChevronDown, ChevronUp, Check,
  Star, Target, Zap, AlertTriangle, Crown, Medal, Building, Rocket, Flame,
  Calendar, User, Layers, ArrowUpDown, ExternalLink, Download,
  GitCompare, X, Link as LinkIcon, AlertCircle, RefreshCw, Filter,
  Bell, ArrowUp, ArrowDown, ArrowRightLeft
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useRoute, Link, useSearch, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useRecentUsernames } from "@/hooks/use-recent-usernames";
import { useWatchlist } from "@/hooks/use-watchlist";

interface SleeperLeague {
  leagueId: string;
  name: string;
  season: string;
  totalRosters?: number;
  size?: number;
  sport?: string;
  rosterPositions?: string[];
  scoringSettings?: Record<string, number>;
}

interface PlayerValue {
  sleeperId: string;
  name: string;
  position: string;
  team: string;
  value: number;
  sfValue: number;
  age: number | null;
  tier: string;
  ownerName?: string;
  isEstimated?: boolean;
}

interface PickValue {
  round: number;
  year: number;
  value: number;
  sfValue: number;
  tier: string;
  pick?: number;
  originalOwner?: string;
}

interface TeamValuation {
  rosterId: number;
  ownerName: string;
  avatarUrl: string | null;
  totalValue: number;
  isUserTeam?: boolean;
  players: PlayerValue[];
  picks: PickValue[];
  archetype: string;
  rank: number;
  playerValue: number;
  pickValue: number;
  positionBreakdown: Record<string, { count: number; value: number }>;
  starterValue: number;
  benchValue: number;
  averageAge: number | null;
}

interface ValuationResult {
  leagueId: string;
  leagueName: string;
  superflex: boolean;
  teams: TeamValuation[];
  createdAt: string;
  shareCode?: string;
}

const ARCHETYPE_CONFIG: Record<string, { icon: typeof Trophy; color: string; label: string; description: string }> = {
  contender: { icon: Crown, color: "text-yellow-500", label: "Contender", description: "Win-now team with elite starters" },
  rising: { icon: Rocket, color: "text-green-500", label: "Rising", description: "Young core with upside potential" },
  retooling: { icon: Building, color: "text-blue-500", label: "Retooling", description: "Balanced mix of veterans and youth" },
  rebuilding: { icon: Layers, color: "text-orange-500", label: "Rebuilding", description: "Accumulating assets for the future" },
  tanking: { icon: Flame, color: "text-red-500", label: "Tanking", description: "Full rebuild in progress" },
};

const POSITION_COLORS: Record<string, string> = {
  QB: "bg-red-500",
  RB: "bg-green-500",
  WR: "bg-blue-500",
  TE: "bg-purple-500",
  K: "bg-gray-500",
  DEF: "bg-yellow-600",
};

function formatValue(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return value.toString();
}

function getValueTierColor(tier: string): string {
  switch (tier) {
    case "Elite": return "bg-yellow-500 text-yellow-950";
    case "Star": return "bg-purple-500 text-white";
    case "Starter": return "bg-blue-500 text-white";
    case "Depth": return "bg-gray-500 text-white";
    case "Bench": return "bg-slate-600 text-white";
    case "Unranked": return "bg-slate-400 text-slate-900";
    default: return "bg-muted text-muted-foreground";
  }
}

export default function DynastyValuation() {
  const [match, params] = useRoute("/valuation/:shareCode");
  const searchParams = useSearch();
  const [, navigate] = useLocation();
  const urlLeague = new URLSearchParams(searchParams).get("league");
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
  const [isRunningValuation, setIsRunningValuation] = useState(false);
  const [valuationResult, setValuationResult] = useState<ValuationResult | null>(null);
  const [expandedTeam, setExpandedTeam] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"rank" | "value" | "age">("rank");
  const [superflex, setSuperflex] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  
  const { recentUsernames, saveUsername, removeUsername } = useRecentUsernames();
  const { watchlist, addToWatchlist, removeFromWatchlist, isWatched } = useWatchlist();
  
  const [playerSearch, setPlayerSearch] = useState("");
  const [positionFilter, setPositionFilter] = useState<string>("all");
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [compareTeams, setCompareTeams] = useState<[number | null, number | null]>([null, null]);
  const [showValueAlerts, setShowValueAlerts] = useState(true);
  const [valueChanges, setValueChanges] = useState<Array<{
    name: string;
    position: string;
    team: string;
    ownerName: string;
    previousValue: number;
    currentValue: number;
    change: number;
    changePercent: number;
  }>>([]);

  useEffect(() => {
    if (match && params?.shareCode) {
      loadSharedResult(params.shareCode);
    }
  }, [match, params?.shareCode]);

  useEffect(() => {
    if (urlUser && !sleeperUser) {
      setSleeperUsername(urlUser);
      lookupUser(urlUser).then(result => {
        if (result) {
          if (urlLeague) {
            const league = result.leagues?.find((l: SleeperLeague) => l.leagueId === urlLeague);
            if (league) {
              runValuation(league, result.userId);
            } else {
              setStep("leagues");
            }
          } else {
            setStep("leagues");
          }
        }
      });
    }
  }, [urlUser, urlLeague]);

  useEffect(() => {
    if (hasCheckedLink && sleeperLinked && sleeperUser && step === "username") {
      setStep("leagues");
    }
  }, [hasCheckedLink, sleeperLinked, sleeperUser, step]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        const input = document.querySelector('[data-testid="input-sleeper-username"], [data-testid="input-player-search"]') as HTMLInputElement;
        if (input && document.activeElement !== input) {
          e.preventDefault();
          input.focus();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function loadSharedResult(shareCode: string) {
    setStep("loading");
    try {
      const response = await fetch(`/api/valuation/share/${shareCode}`);
      if (!response.ok) throw new Error("Valuation not found");
      const data = await response.json();
      setValuationResult(data);
      setSuperflex(data.superflex);
      setStep("results");
    } catch (error) {
      toast({
        title: "Not Found",
        description: "This valuation result could not be found or has expired.",
        variant: "destructive",
      });
      setStep("username");
    }
  }

  async function handleLookupUser(usernameOverride?: string) {
    const result = await lookupUser(usernameOverride);
    if (result) {
      saveUsername(usernameOverride || sleeperUsername);
      setStep("leagues");
    }
  }

  async function runValuation(league: SleeperLeague, userId?: string) {
    setSelectedLeague(league);
    setStep("loading");
    setIsRunningValuation(true);
    
    const positions = league.rosterPositions || [];
    const isSF = positions.some(pos => 
      pos === "SUPER_FLEX" || (pos === "QB" && positions.filter(p => p === "QB").length > 1)
    );
    setSuperflex(isSF);

    try {
      const response = await apiRequest("POST", "/api/valuation/calculate", {
        leagueId: league.leagueId,
        superflex: isSF,
        userId: userId || sleeperUser?.user?.user_id,
      });
      const data = await response.json();
      
      // Calculate value changes from previous session
      const historyKey = `playerValueHistory_${league.leagueId}`;
      let previousValues: Record<string, number> = {};
      try {
        const stored = localStorage.getItem(historyKey);
        if (stored) {
          previousValues = JSON.parse(stored);
        }
      } catch (e) {}
      
      // Calculate changes
      const changes: typeof valueChanges = [];
      const newValues: Record<string, number> = {};
      
      data.teams.forEach((team: TeamValuation) => {
        team.players.forEach((player: PlayerValue) => {
          const key = player.sleeperId || player.name;
          newValues[key] = player.value;
          
          if (previousValues[key] !== undefined && previousValues[key] > 0) {
            const change = player.value - previousValues[key];
            const changePercent = (change / previousValues[key]) * 100;
            
            // Only track significant changes (>10% or >500 value)
            if (Math.abs(changePercent) > 10 || Math.abs(change) > 500) {
              changes.push({
                name: player.name,
                position: player.position,
                team: player.team,
                ownerName: team.ownerName,
                previousValue: previousValues[key],
                currentValue: player.value,
                change,
                changePercent
              });
            }
          }
        });
      });
      
      // Sort by absolute change
      changes.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
      setValueChanges(changes.slice(0, 10)); // Top 10 changes
      
      // Save current values for next session
      localStorage.setItem(historyKey, JSON.stringify(newValues));
      
      setValuationResult(data);
      setStep("results");
      setRetryCount(0);
    } catch (error: any) {
      toast({
        title: "Valuation Failed",
        description: error.message || "Could not calculate team valuations. Please try again.",
        variant: "destructive",
      });
      setStep("leagues");
      setRetryCount(prev => prev + 1);
    } finally {
      setIsRunningValuation(false);
    }
  }

  async function saveAndShare() {
    if (!valuationResult) return;
    try {
      const response = await apiRequest("POST", "/api/valuation/share", valuationResult);
      const data = await response.json();
      setValuationResult({ ...valuationResult, shareCode: data.shareCode });
      setShareDialogOpen(true);
    } catch (error) {
      toast({
        title: "Save Failed",
        description: "Could not save the valuation result.",
        variant: "destructive",
      });
    }
  }

  function copyShareLink() {
    if (!valuationResult?.shareCode) return;
    const url = `${window.location.origin}/valuation/${valuationResult.shareCode}`;
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
    toast({
      title: "Link Copied",
      description: "Share link copied to clipboard!",
    });
  }

  function exportToCSV() {
    if (!valuationResult) return;
    
    const rows: string[] = [];
    rows.push("Team,Rank,Total Value,Player Value,Pick Value,Avg Age,Archetype");
    
    valuationResult.teams.forEach(team => {
      rows.push(`"${team.ownerName}",${team.rank},${team.totalValue},${team.playerValue},${team.pickValue},${team.averageAge || "N/A"},${team.archetype}`);
    });
    
    rows.push("");
    rows.push("Player,Team Owner,Position,NFL Team,Value,Age,Tier");
    
    valuationResult.teams.forEach(team => {
      team.players.forEach(player => {
        rows.push(`"${player.name}","${team.ownerName}",${player.position},${player.team},${player.value},${player.age || "N/A"},${player.tier}`);
      });
    });
    
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${valuationResult.leagueName.replace(/[^a-z0-9]/gi, "_")}_valuation.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
    toast({
      title: "Exported",
      description: "Valuation data exported to CSV.",
    });
  }

  function resetTool() {
    setStep("username");
    resetSleeper();
    setSelectedLeague(null);
    setValuationResult(null);
    setExpandedTeam(null);
    setPlayerSearch("");
    setPositionFilter("all");
  }

  // All players across all teams for search
  const allPlayers = useMemo(() => {
    if (!valuationResult) return [];
    return valuationResult.teams.flatMap(team => 
      team.players.map(p => ({ ...p, ownerName: team.ownerName }))
    );
  }, [valuationResult]);

  // Filtered players based on search and position
  const filteredPlayers = useMemo(() => {
    let players = allPlayers;
    
    if (playerSearch.trim()) {
      const search = playerSearch.toLowerCase();
      players = players.filter(p => 
        p.name.toLowerCase().includes(search) ||
        p.team.toLowerCase().includes(search) ||
        p.ownerName?.toLowerCase().includes(search)
      );
    }
    
    if (positionFilter !== "all") {
      players = players.filter(p => p.position === positionFilter);
    }
    
    return players.sort((a, b) => b.value - a.value);
  }, [allPlayers, playerSearch, positionFilter]);

  const ogTitle = valuationResult
    ? `${valuationResult.leagueName || "Dynasty League"} - Dynasty Valuation | LeaguePay`
    : "Dynasty Team Valuation | LeaguePay";
  const ogDescription = valuationResult
    ? `${valuationResult.teams?.length || 0}-team dynasty league valuation. See how every team ranks.`
    : "Import your Sleeper league to calculate dynasty values for every team.";

  usePageMeta({
    title: ogTitle,
    description: ogDescription,
    ogTitle,
    ogDescription,
    ogType: "website",
    ogUrl: valuationResult?.shareCode ? `${window.location.origin}/valuation/${valuationResult.shareCode}` : undefined,
  });

  const sortedTeams = valuationResult?.teams.slice().sort((a, b) => {
    if (sortBy === "rank") return a.rank - b.rank;
    if (sortBy === "value") return b.totalValue - a.totalValue;
    if (sortBy === "age") return (a.averageAge || 99) - (b.averageAge || 99);
    return 0;
  }) || [];

  const compareTeam1 = valuationResult?.teams.find(t => t.rosterId === compareTeams[0]);
  const compareTeam2 = valuationResult?.teams.find(t => t.rosterId === compareTeams[1]);

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <DynastyToolsNav 
          currentTool="valuation" 
          sleeperUsername={sleeperUsername}
          leagueId={valuationResult?.leagueId}
        />
        
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Dynasty Team Valuation</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Import your Sleeper league to calculate dynasty values for every team. 
            See where you rank and identify contenders vs rebuilders.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">/</kbd> to search
          </p>
        </div>

        {step === "username" && (
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="w-5 h-5" />
                Enter Sleeper Username
              </CardTitle>
              <CardDescription>
                We'll find all your dynasty leagues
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
                  Choose a dynasty league to analyze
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
                        onClick={() => runValuation(league)}
                        className="w-full flex items-center justify-between p-4 rounded-lg border hover-elevate transition-colors text-left"
                        data-testid={`button-league-${league.leagueId}`}
                      >
                        <div>
                          <p className="font-medium">{league.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {league.totalRosters || league.size} teams • {league.season} Season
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

        {step === "results" && valuationResult && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">{valuationResult.leagueName}</h2>
                <p className="text-muted-foreground">
                  {valuationResult.teams.length} teams • {superflex ? "Superflex" : "1QB"} • Dynasty Values
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                  <SelectTrigger className="w-[140px]" data-testid="select-sort">
                    <ArrowUpDown className="w-4 h-4 mr-2" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rank">By Rank</SelectItem>
                    <SelectItem value="value">By Value</SelectItem>
                    <SelectItem value="age">By Age</SelectItem>
                  </SelectContent>
                </Select>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => setCompareDialogOpen(true)}
                  data-testid="button-compare"
                >
                  <GitCompare className="w-4 h-4 mr-2" />
                  Compare
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={exportToCSV}
                  data-testid="button-export"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export
                </Button>
                <Button variant="outline" size="sm" onClick={saveAndShare} data-testid="button-share">
                  <Share2 className="w-4 h-4 mr-2" />
                  Share
                </Button>
                <Button variant="ghost" size="sm" onClick={resetTool} data-testid="button-new-valuation">
                  New
                </Button>
              </div>
            </div>

            {/* Watchlist Section */}
            {watchlist.length > 0 && (
              <Card data-testid="section-watchlist">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                    Watchlist
                    <Badge variant="secondary">{watchlist.length}</Badge>
                  </CardTitle>
                  <CardDescription>
                    Players you're tracking across sessions
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-2">
                    {watchlist.map((item) => {
                      const currentPlayer = allPlayers.find(p => p.name === item.playerName);
                      const currentValue = currentPlayer?.value ?? null;
                      const valueDiff = currentValue !== null ? currentValue - item.initialValue : null;
                      const valueDiffPercent = valueDiff !== null && item.initialValue > 0
                        ? (valueDiff / item.initialValue) * 100
                        : null;

                      return (
                        <div
                          key={item.playerName}
                          className="flex items-center justify-between p-2 rounded bg-muted/50"
                          data-testid={`watchlist-player-${item.playerName}`}
                        >
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => removeFromWatchlist(item.playerName)}
                              className="flex-shrink-0"
                              data-testid={`button-watchlist-remove-${item.playerName}`}
                            >
                              <Star className="w-4 h-4 fill-yellow-500 text-yellow-500" />
                            </button>
                            <Badge className={`${POSITION_COLORS[item.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                              {item.position}
                            </Badge>
                            <div>
                              <p className="font-medium">{item.playerName}</p>
                              {currentPlayer && (
                                <p className="text-xs text-muted-foreground">
                                  {currentPlayer.team} • Owned by {currentPlayer.ownerName}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            {currentValue !== null ? (
                              <>
                                <span className="font-mono font-semibold" data-testid={`text-watchlist-value-${item.playerName}`}>
                                  {formatValue(currentValue)}
                                </span>
                                {valueDiff !== null && valueDiff !== 0 && (
                                  <span
                                    className={`flex items-center gap-0.5 text-sm font-medium ${valueDiff > 0 ? "text-green-500" : "text-red-500"}`}
                                    data-testid={`text-watchlist-change-${item.playerName}`}
                                  >
                                    {valueDiff > 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                                    {Math.abs(valueDiffPercent ?? 0).toFixed(0)}%
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-sm text-muted-foreground">Not in league</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Value Change Alerts */}
            {valueChanges.length > 0 && showValueAlerts && (
              <Card className="border-yellow-500/50">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Bell className="w-5 h-5 text-yellow-500" />
                      Value Change Alerts
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowValueAlerts(false)}
                      data-testid="button-dismiss-alerts"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <CardDescription>
                    Players with significant value changes since last check
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {valueChanges.map((change, idx) => (
                      <div 
                        key={idx}
                        data-testid={`row-value-change-${idx}`}
                        className={`flex items-center justify-between p-3 rounded-md ${
                          change.change > 0 
                            ? "bg-green-500/10 border border-green-500/30" 
                            : "bg-red-500/10 border border-red-500/30"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Badge className={POSITION_COLORS[change.position]}>
                            {change.position}
                          </Badge>
                          <div>
                            <p className="font-medium" data-testid={`text-player-name-${idx}`}>{change.name}</p>
                            <p className="text-xs text-muted-foreground" data-testid={`text-player-owner-${idx}`}>
                              {change.team} • Owned by {change.ownerName}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right text-sm">
                            <span className="text-muted-foreground" data-testid={`text-previous-value-${idx}`}>{formatValue(change.previousValue)}</span>
                            <span className="mx-1">→</span>
                            <span className="font-medium" data-testid={`text-current-value-${idx}`}>{formatValue(change.currentValue)}</span>
                          </div>
                          <div 
                            className={`flex items-center gap-1 font-medium ${
                              change.change > 0 ? "text-green-500" : "text-red-500"
                            }`}
                            data-testid={`text-value-change-${idx}`}
                          >
                            {change.change > 0 ? (
                              <ArrowUp className="w-4 h-4" />
                            ) : (
                              <ArrowDown className="w-4 h-4" />
                            )}
                            <span>{Math.abs(change.changePercent).toFixed(0)}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    Showing top players with changes greater than 10% or 500 value points.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Player Search */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Search className="w-5 h-5" />
                  Find Players
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="Search players by name, team, or owner..."
                      value={playerSearch}
                      onChange={(e) => setPlayerSearch(e.target.value)}
                      className="pl-9"
                      data-testid="input-player-search"
                    />
                  </div>
                  <Select value={positionFilter} onValueChange={setPositionFilter}>
                    <SelectTrigger className="w-[100px]" data-testid="select-position-filter">
                      <Filter className="w-4 h-4 mr-2" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="QB">QB</SelectItem>
                      <SelectItem value="RB">RB</SelectItem>
                      <SelectItem value="WR">WR</SelectItem>
                      <SelectItem value="TE">TE</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {(playerSearch || positionFilter !== "all") && (
                  <div className="max-h-[300px] overflow-y-auto space-y-1">
                    {filteredPlayers.length === 0 ? (
                      <p className="text-center text-muted-foreground py-4">No players found</p>
                    ) : (
                      filteredPlayers.slice(0, 50).map((player, idx) => (
                        <div 
                          key={`${player.sleeperId}-${idx}`}
                          className="flex items-center justify-between p-2 rounded bg-muted/50"
                        >
                          <div className="flex items-center gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isWatched(player.name)) {
                                  removeFromWatchlist(player.name);
                                } else {
                                  addToWatchlist({ name: player.name, position: player.position, value: player.value });
                                }
                              }}
                              className="flex-shrink-0"
                              data-testid={`button-watchlist-toggle-${player.name}`}
                            >
                              <Star className={`w-4 h-4 ${isWatched(player.name) ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground"}`} />
                            </button>
                            <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                              {player.position}
                            </Badge>
                            <div>
                              <p className="font-medium">{player.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {player.team} • Owned by {player.ownerName}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={getValueTierColor(player.tier)}>
                              {player.tier}
                            </Badge>
                            <span className="font-mono font-semibold w-16 text-right flex items-center justify-end gap-1">
                              {formatValue(player.value)}
                              {player.isEstimated && (
                                <Badge variant="secondary" className="text-[10px] px-1 py-0 leading-tight" data-testid={`badge-estimated-${player.name}`}>Est.</Badge>
                              )}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                    {filteredPlayers.length > 50 && (
                      <p className="text-center text-sm text-muted-foreground py-2">
                        Showing 50 of {filteredPlayers.length} players
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-3">
              {sortedTeams.map((team) => {
                const ArchetypeIcon = ARCHETYPE_CONFIG[team.archetype]?.icon || Target;
                const archetypeConfig = ARCHETYPE_CONFIG[team.archetype] || { color: "text-muted-foreground", label: team.archetype };
                const isExpanded = expandedTeam === team.rosterId;

                return (
                  <Card key={team.rosterId} className={`overflow-hidden ${team.isUserTeam ? "ring-2 ring-primary" : ""}`}>
                    <button
                      onClick={() => setExpandedTeam(isExpanded ? null : team.rosterId)}
                      className="w-full p-4 flex items-center gap-4 hover-elevate"
                      data-testid={`button-team-${team.rosterId}`}
                    >
                      <div className={`flex items-center justify-center w-10 h-10 rounded-full font-bold text-lg ${team.isUserTeam ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        #{team.rank}
                      </div>
                      
                      <div className="flex-1 text-left">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{team.ownerName}</span>
                          {team.isUserTeam && (
                            <Badge variant="default" className="bg-primary">
                              Your Team
                            </Badge>
                          )}
                          <Badge variant="outline" className={`${archetypeConfig.color} border-current`}>
                            <ArchetypeIcon className="w-3 h-3 mr-1" />
                            {archetypeConfig.label}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>Value: {formatValue(team.totalValue)}</span>
                          <span>Avg Age: {team.averageAge?.toFixed(1) || "N/A"}</span>
                          <span>{team.players.length} players</span>
                          <span>{team.picks.length} picks</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="text-right hidden sm:block">
                          <p className="text-lg font-bold">{formatValue(team.totalValue)}</p>
                          <p className="text-xs text-muted-foreground">
                            {((team.totalValue / sortedTeams[0].totalValue) * 100).toFixed(0)}% of #1
                          </p>
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              data-testid={`button-propose-trade-${team.rosterId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const params = new URLSearchParams();
                                if (sleeperUsername) params.set("user", sleeperUsername);
                                if (valuationResult?.leagueId) params.set("league", valuationResult.leagueId);
                                params.set("team", team.rosterId.toString());
                                navigate(`/trade-calculator?${params.toString()}`);
                              }}
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Propose Trade</TooltipContent>
                        </Tooltip>
                        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t p-4 space-y-4 bg-muted/30">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div>
                            <p className="text-sm text-muted-foreground">Player Value</p>
                            <p className="text-lg font-semibold">{formatValue(team.playerValue)}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Pick Value</p>
                            <p className="text-lg font-semibold">{formatValue(team.pickValue)}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Starter Value</p>
                            <p className="text-lg font-semibold">{formatValue(team.starterValue)}</p>
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Bench Value</p>
                            <p className="text-lg font-semibold">{formatValue(team.benchValue)}</p>
                          </div>
                        </div>

                        <Separator />

                        <div>
                          <p className="text-sm font-medium mb-2">Position Breakdown</p>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(team.positionBreakdown).map(([pos, data]) => (
                              <Badge 
                                key={pos} 
                                className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white`}
                              >
                                {pos}: {data.count} ({formatValue(data.value)})
                              </Badge>
                            ))}
                          </div>
                        </div>

                        <Separator />

                        <Tabs defaultValue="players" className="w-full">
                          <TabsList className="w-full justify-start">
                            <TabsTrigger value="players">Players ({team.players.length})</TabsTrigger>
                            <TabsTrigger value="picks">Draft Picks ({team.picks.length})</TabsTrigger>
                          </TabsList>
                          
                          <TabsContent value="players" className="mt-4">
                            <div className="grid gap-2 max-h-[400px] overflow-y-auto">
                              {team.players
                                .sort((a, b) => b.value - a.value)
                                .map((player, idx) => (
                                  <div 
                                    key={`${player.sleeperId}-${idx}`}
                                    className="flex items-center justify-between p-2 rounded bg-background"
                                  >
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (isWatched(player.name)) {
                                            removeFromWatchlist(player.name);
                                          } else {
                                            addToWatchlist({ name: player.name, position: player.position, value: player.value });
                                          }
                                        }}
                                        className="flex-shrink-0"
                                        data-testid={`button-watchlist-team-toggle-${player.name}`}
                                      >
                                        <Star className={`w-4 h-4 ${isWatched(player.name) ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground"}`} />
                                      </button>
                                      <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                                        {player.position}
                                      </Badge>
                                      <div>
                                        <p className="font-medium">{player.name}</p>
                                        <p className="text-xs text-muted-foreground">
                                          {player.team} • Age: {player.age || "N/A"}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Badge variant="outline" className={getValueTierColor(player.tier)}>
                                        {player.tier}
                                      </Badge>
                                      <span className="font-mono font-semibold w-16 text-right flex items-center justify-end gap-1">
                                        {formatValue(player.value)}
                                        {player.isEstimated && (
                                          <Badge variant="secondary" className="text-[10px] px-1 py-0 leading-tight" data-testid={`badge-estimated-${player.name}`}>Est.</Badge>
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </TabsContent>

                          <TabsContent value="picks" className="mt-4">
                            <div className="grid gap-2 max-h-[400px] overflow-y-auto">
                              {team.picks.length === 0 ? (
                                <p className="text-center text-muted-foreground py-4">No draft picks</p>
                              ) : (
                                team.picks
                                  .sort((a, b) => b.value - a.value)
                                  .map((pick, idx) => (
                                    <div 
                                      key={`${pick.year}-${pick.round}-${idx}`}
                                      className="flex items-center justify-between p-2 rounded bg-background"
                                    >
                                      <div className="flex items-center gap-2">
                                        <Badge className={
                                          pick.round === 1 ? "bg-yellow-500 text-yellow-950" :
                                          pick.round === 2 ? "bg-blue-500 text-white" :
                                          "bg-gray-500 text-white"
                                        }>
                                          R{pick.round}
                                        </Badge>
                                        <div>
                                          <p className="font-medium">{pick.year} Round {pick.round}</p>
                                          <p className="text-xs text-muted-foreground capitalize">
                                            {pick.tier} • {pick.originalOwner ? `From ${pick.originalOwner}` : "Own pick"}
                                          </p>
                                        </div>
                                      </div>
                                      <span className="font-mono font-semibold">
                                        {formatValue(pick.value)}
                                      </span>
                                    </div>
                                  ))
                              )}
                            </div>
                          </TabsContent>
                        </Tabs>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Generated at {new Date(valuationResult.createdAt).toLocaleString()}
            </p>
          </div>
        )}
      </main>

      {/* Share Dialog */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Valuation</DialogTitle>
            <DialogDescription>
              Anyone with this link can view the valuation results.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input 
              readOnly 
              value={valuationResult?.shareCode ? `${window.location.origin}/valuation/${valuationResult.shareCode}` : ""} 
            />
            <Button onClick={copyShareLink}>
              {copiedShare ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShareDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Compare Teams Dialog */}
      <Dialog open={compareDialogOpen} onOpenChange={setCompareDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare Teams</DialogTitle>
            <DialogDescription>
              Select two teams to compare side by side
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Team 1</label>
              <Select 
                value={compareTeams[0]?.toString() || ""} 
                onValueChange={(v) => setCompareTeams([parseInt(v), compareTeams[1]])}
              >
                <SelectTrigger data-testid="select-compare-team-1">
                  <SelectValue placeholder="Select team..." />
                </SelectTrigger>
                <SelectContent>
                  {valuationResult?.teams.map(team => (
                    <SelectItem key={team.rosterId} value={team.rosterId.toString()}>
                      #{team.rank} {team.ownerName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Team 2</label>
              <Select 
                value={compareTeams[1]?.toString() || ""} 
                onValueChange={(v) => setCompareTeams([compareTeams[0], parseInt(v)])}
              >
                <SelectTrigger data-testid="select-compare-team-2">
                  <SelectValue placeholder="Select team..." />
                </SelectTrigger>
                <SelectContent>
                  {valuationResult?.teams.map(team => (
                    <SelectItem key={team.rosterId} value={team.rosterId.toString()}>
                      #{team.rank} {team.ownerName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {compareTeam1 && compareTeam2 && (
            <div className="mt-4 space-y-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2">Metric</th>
                    <th className="text-right p-2">{compareTeam1.ownerName}</th>
                    <th className="text-right p-2">{compareTeam2.ownerName}</th>
                    <th className="text-right p-2">Diff</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <td className="p-2 font-medium">Rank</td>
                    <td className="text-right p-2">#{compareTeam1.rank}</td>
                    <td className="text-right p-2">#{compareTeam2.rank}</td>
                    <td className="text-right p-2">{compareTeam2.rank - compareTeam1.rank > 0 ? "+" : ""}{compareTeam2.rank - compareTeam1.rank}</td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-2 font-medium">Total Value</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam1.totalValue)}</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam2.totalValue)}</td>
                    <td className={`text-right p-2 font-mono ${compareTeam1.totalValue > compareTeam2.totalValue ? "text-green-500" : "text-red-500"}`}>
                      {compareTeam1.totalValue > compareTeam2.totalValue ? "+" : ""}{formatValue(compareTeam1.totalValue - compareTeam2.totalValue)}
                    </td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-2 font-medium">Player Value</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam1.playerValue)}</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam2.playerValue)}</td>
                    <td className={`text-right p-2 font-mono ${compareTeam1.playerValue > compareTeam2.playerValue ? "text-green-500" : "text-red-500"}`}>
                      {compareTeam1.playerValue > compareTeam2.playerValue ? "+" : ""}{formatValue(compareTeam1.playerValue - compareTeam2.playerValue)}
                    </td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-2 font-medium">Pick Value</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam1.pickValue)}</td>
                    <td className="text-right p-2 font-mono">{formatValue(compareTeam2.pickValue)}</td>
                    <td className={`text-right p-2 font-mono ${compareTeam1.pickValue > compareTeam2.pickValue ? "text-green-500" : "text-red-500"}`}>
                      {compareTeam1.pickValue > compareTeam2.pickValue ? "+" : ""}{formatValue(compareTeam1.pickValue - compareTeam2.pickValue)}
                    </td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-2 font-medium">Avg Age</td>
                    <td className="text-right p-2">{compareTeam1.averageAge?.toFixed(1) || "N/A"}</td>
                    <td className="text-right p-2">{compareTeam2.averageAge?.toFixed(1) || "N/A"}</td>
                    <td className="text-right p-2">
                      {compareTeam1.averageAge && compareTeam2.averageAge 
                        ? (compareTeam1.averageAge - compareTeam2.averageAge).toFixed(1)
                        : "N/A"
                      }
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 font-medium">Archetype</td>
                    <td className="text-right p-2">
                      <Badge variant="outline" className={`${ARCHETYPE_CONFIG[compareTeam1.archetype]?.color || ""} border-current`}>
                        {ARCHETYPE_CONFIG[compareTeam1.archetype]?.label || compareTeam1.archetype}
                      </Badge>
                    </td>
                    <td className="text-right p-2">
                      <Badge variant="outline" className={`${ARCHETYPE_CONFIG[compareTeam2.archetype]?.color || ""} border-current`}>
                        {ARCHETYPE_CONFIG[compareTeam2.archetype]?.label || compareTeam2.archetype}
                      </Badge>
                    </td>
                    <td className="text-right p-2">-</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setCompareDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
