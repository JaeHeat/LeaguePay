import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { PublicHeader } from "@/components/public-header";
import { DynastyToolsNav } from "@/components/dynasty-tools-nav";
import { SleeperUserHeader } from "@/components/sleeper-username-input";
import { SkeletonStatCards, SkeletonTeamList } from "@/components/ui/skeleton-cards";
import { useSleeperLink } from "@/hooks/use-sleeper-link";
import { useDebounce } from "@/hooks/use-debounce";
import { 
  TrendingUp, Users, Loader2, Search, ArrowRight, 
  Crown, Rocket, Building, Layers, Flame, Target,
  ChevronDown, ChevronUp, Wallet, Calendar, Trophy,
  Share2, Copy, Check, X, Link as LinkIcon, RefreshCw,
  GitCompare, AlertCircle, AlertTriangle, Download, Camera,
  Clock, TrendingDown, BarChart3, Calculator, FileDown, ArrowRightLeft,
  Star, Trash2
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { Link, useLocation, useSearch } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useWatchlist } from "@/hooks/use-watchlist";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";

interface PortfolioLeague {
  leagueId: string;
  leagueName: string;
  season: string;
  superflex: boolean;
  totalRosters: number;
  rank: number;
  totalValue: number;
  rosterValue: number;
  pickValue: number;
  avgAge: number | null;
  archetype: string;
  record: string;
  positionBreakdown: Record<string, { count: number; value: number; players: any[] }>;
  picks: Array<{ year: number; round: number; tier: string; value: number; leagueName: string }>;
}

interface PortfolioData {
  user: {
    userId: string;
    username: string;
    displayName: string;
    avatar: string | null;
  };
  summary: {
    totalLeagues: number;
    totalValue: number;
    totalRosterValue: number;
    totalPickValue: number;
    averageRank: number | null;
    totalPicks: number;
    positionBreakdown: Record<string, { count: number; value: number }>;
  };
  leagues: PortfolioLeague[];
  allPicks: Array<{ year: number; round: number; tier: string; value: number; leagueName: string }>;
  shareCode?: string;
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

const POSITION_THRESHOLDS: Record<string, { min: number; name: string }> = {
  QB: { min: 2, name: "Quarterbacks" },
  RB: { min: 4, name: "Running Backs" },
  WR: { min: 5, name: "Wide Receivers" },
  TE: { min: 2, name: "Tight Ends" },
};

function formatValue(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return value.toString();
}

function calculateAgeRiskScore(avgAge: number | null): { score: number; label: string; color: string } {
  if (avgAge === null) return { score: 0, label: "Unknown", color: "text-muted-foreground" };
  if (avgAge <= 24) return { score: 100, label: "Excellent", color: "text-green-500" };
  if (avgAge <= 25.5) return { score: 80, label: "Good", color: "text-green-400" };
  if (avgAge <= 27) return { score: 60, label: "Moderate", color: "text-yellow-500" };
  if (avgAge <= 28.5) return { score: 40, label: "Risky", color: "text-orange-500" };
  return { score: 20, label: "High Risk", color: "text-red-500" };
}

function getPositionWeaknesses(
  positionBreakdown: Record<string, { count: number; value: number }>,
  leagueCount: number
): Array<{ position: string; count: number; expected: number; severity: "warning" | "critical" }> {
  const weaknesses: Array<{ position: string; count: number; expected: number; severity: "warning" | "critical" }> = [];
  
  for (const [pos, threshold] of Object.entries(POSITION_THRESHOLDS)) {
    const data = positionBreakdown[pos];
    const expectedCount = threshold.min * leagueCount;
    const actualCount = data?.count || 0;
    
    if (actualCount < expectedCount * 0.5) {
      weaknesses.push({
        position: pos,
        count: actualCount,
        expected: expectedCount,
        severity: "critical"
      });
    } else if (actualCount < expectedCount * 0.75) {
      weaknesses.push({
        position: pos,
        count: actualCount,
        expected: expectedCount,
        severity: "warning"
      });
    }
  }
  
  return weaknesses;
}

interface PlayerSearchResult {
  name: string;
  position: string;
  team: string;
  value: number;
  leagueName: string;
}

function generatePortfolioCsv(leagues: PortfolioLeague[]): string {
  const headers = ["League Name", "Total Value", "Player Value", "Pick Value", "Rank", "Archetype", "Average Age", "Team Count"];
  const rows = leagues.map(league => [
    `"${league.leagueName.replace(/"/g, '""')}"`,
    league.totalValue,
    league.rosterValue,
    league.pickValue,
    league.rank,
    ARCHETYPE_CONFIG[league.archetype]?.label || league.archetype,
    league.avgAge !== null ? league.avgAge.toFixed(1) : "N/A",
    league.totalRosters,
  ]);
  return [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
}

function downloadCsv(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function exportToImage(elementId: string, filename: string): Promise<void> {
  const element = document.getElementById(elementId);
  if (!element) return;
  
  try {
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(element, {
      backgroundColor: null,
      scale: 2,
      logging: false,
      useCORS: true
    });
    
    const link = document.createElement("a");
    link.download = `${filename}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (error) {
    console.error("Failed to export image:", error);
    throw error;
  }
}

export default function DynastyPortfolio() {
  usePageMeta({ title: "Dynasty Portfolio | LeaguePay", description: "Track your dynasty team valuations and manage your fantasy assets." });
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const searchParams = useSearch();
  const urlUser = new URLSearchParams(searchParams).get("user");
  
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
  
  const [step, setStep] = useState<"username" | "loading" | "results">("username");
  const [isLoading, setIsLoading] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [expandedLeague, setExpandedLeague] = useState<string | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [playerSearchQuery, setPlayerSearchQuery] = useState("");
  const [playerSearchOpen, setPlayerSearchOpen] = useState(false);
  const debouncedPlayerSearch = useDebounce(playerSearchQuery, 300);
  const playerSearchRef = useRef<HTMLDivElement>(null);
  const { watchlist, addToWatchlist, removeFromWatchlist, isWatched } = useWatchlist();
  const [watchlistOpen, setWatchlistOpen] = useState(false);

  const lookupPortfolio = useCallback(async (username?: string) => {
    const usernameToLookup = username || sleeperUsername;
    if (!usernameToLookup.trim()) return;
    setIsLoading(true);
    setStep("loading");
    
    try {
      const response = await fetch(`/api/portfolio/${encodeURIComponent(usernameToLookup.trim())}`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "User not found");
      }
      const data = await response.json();
      setPortfolio(data);
      setStep("results");
      setRetryCount(0);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Could not load portfolio. Please check the username.",
        variant: "destructive",
      });
      setStep("username");
      setRetryCount(prev => prev + 1);
    } finally {
      setIsLoading(false);
    }
  }, [sleeperUsername, toast]);

  useEffect(() => {
    if (urlUser && !portfolio) {
      setSleeperUsername(urlUser);
      lookupPortfolio(urlUser);
    }
  }, [urlUser]);

  useEffect(() => {
    if (hasCheckedLink && sleeperLinked && sleeperUsername && !portfolio && step === "username") {
      lookupPortfolio(sleeperUsername);
    }
  }, [hasCheckedLink, sleeperLinked, sleeperUsername, portfolio, step, lookupPortfolio]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        const input = document.querySelector('[data-testid="input-sleeper-username"]') as HTMLInputElement;
        if (input && document.activeElement !== input) {
          e.preventDefault();
          input.focus();
        }
      }
      if (e.key === "Enter" && e.ctrlKey && step === "username") {
        lookupPortfolio();
      }
    }
    
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [step, lookupPortfolio]);

  function resetTool() {
    setStep("username");
    resetSleeper();
    setPortfolio(null);
    setExpandedLeague(null);
    setCompareMode(false);
    setSelectedForCompare([]);
  }

  async function saveAndShare() {
    if (!portfolio) return;
    try {
      const response = await apiRequest("POST", "/api/portfolio/share", portfolio);
      const data = await response.json();
      setPortfolio({ ...portfolio, shareCode: data.shareCode });
      setShareDialogOpen(true);
    } catch (error) {
      toast({
        title: "Save Failed",
        description: "Could not save the portfolio for sharing.",
        variant: "destructive",
      });
    }
  }

  function copyShareLink() {
    if (!portfolio?.shareCode) return;
    const url = `${window.location.origin}/dynasty-portfolio?share=${portfolio.shareCode}`;
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
    toast({
      title: "Link Copied",
      description: "Share link copied to clipboard!",
    });
  }

  function toggleCompareLeague(leagueId: string) {
    if (selectedForCompare.includes(leagueId)) {
      setSelectedForCompare(selectedForCompare.filter(id => id !== leagueId));
    } else if (selectedForCompare.length < 3) {
      setSelectedForCompare([...selectedForCompare, leagueId]);
    }
  }

  async function handleExportImage() {
    if (!portfolio) return;
    setIsExporting(true);
    try {
      await exportToImage("portfolio-summary", `dynasty-portfolio-${portfolio.user.username}`);
      toast({
        title: "Export Complete",
        description: "Your portfolio image has been downloaded!",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Could not generate the image. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  }

  function handleExportCsv() {
    if (!portfolio) return;
    const csv = generatePortfolioCsv(portfolio.leagues);
    downloadCsv(csv, `dynasty-portfolio-${portfolio.user.username}.csv`);
    toast({
      title: "Export Complete",
      description: "Your portfolio CSV has been downloaded!",
    });
  }

  const playerSearchResults = useMemo<PlayerSearchResult[]>(() => {
    if (!portfolio || !debouncedPlayerSearch.trim()) return [];
    const query = debouncedPlayerSearch.trim().toLowerCase();
    const results: PlayerSearchResult[] = [];
    for (const league of portfolio.leagues) {
      for (const [position, posData] of Object.entries(league.positionBreakdown)) {
        if (!posData.players) continue;
        for (const player of posData.players) {
          if (player.name && player.name.toLowerCase().includes(query)) {
            results.push({
              name: player.name,
              position,
              team: player.team || "FA",
              value: player.value || 0,
              leagueName: league.leagueName,
            });
          }
        }
      }
    }
    return results;
  }, [portfolio, debouncedPlayerSearch]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (playerSearchRef.current && !playerSearchRef.current.contains(e.target as Node)) {
        setPlayerSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const comparedLeagues = portfolio?.leagues.filter(l => selectedForCompare.includes(l.leagueId)) || [];
  
  const portfolioAvgAge = portfolio?.leagues && portfolio.leagues.length > 0
    ? portfolio.leagues.reduce((sum, l) => sum + (l.avgAge || 0), 0) / portfolio.leagues.length
    : null;
  const ageRisk = calculateAgeRiskScore(portfolioAvgAge);
  const positionWeaknesses = portfolio ? getPositionWeaknesses(portfolio.summary.positionBreakdown, portfolio.summary.totalLeagues) : [];

  const picksByYear = portfolio?.allPicks.reduce((acc, pick) => {
    if (!acc[pick.year]) acc[pick.year] = [];
    acc[pick.year].push(pick);
    return acc;
  }, {} as Record<number, typeof portfolio.allPicks>) || {};

  const watchlistWithValues = useMemo(() => {
    return watchlist.map(item => {
      let currentValue: number | null = null;
      if (portfolio) {
        for (const league of portfolio.leagues) {
          for (const [, posData] of Object.entries(league.positionBreakdown)) {
            if (!posData.players) continue;
            for (const player of posData.players) {
              if (player.name === item.playerName) {
                currentValue = player.value || 0;
                break;
              }
            }
            if (currentValue !== null) break;
          }
          if (currentValue !== null) break;
        }
      }
      const valueChange = currentValue !== null ? currentValue - item.initialValue : null;
      return { ...item, currentValue, valueChange };
    });
  }, [watchlist, portfolio]);

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <DynastyToolsNav currentTool="portfolio" sleeperUsername={sleeperUsername} />
        
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Dynasty Portfolio</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            View all your dynasty assets across every league in one place. 
            Track your total value, picks, and team compositions.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs">/</kbd> to search
          </p>
        </div>

        {step === "username" && (
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="w-5 h-5" />
                Enter Sleeper Username
              </CardTitle>
              <CardDescription>
                We'll analyze all your dynasty leagues
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Your Sleeper username"
                  value={sleeperUsername}
                  onChange={(e) => setSleeperUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && lookupPortfolio()}
                  disabled={sleeperLinked}
                  data-testid="input-sleeper-username"
                />
                <Button 
                  onClick={() => lookupPortfolio()} 
                  disabled={isLoading || !sleeperUsername.trim()}
                  data-testid="button-lookup-portfolio"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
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
                  <span>Having trouble? Check the username spelling or try again.</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => lookupPortfolio()}
                    className="ml-auto"
                  >
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Retry
                  </Button>
                </div>
              )}
              
              <p className="text-xs text-muted-foreground">
                Your Sleeper username is case-sensitive
              </p>
            </CardContent>
          </Card>
        )}

        {step === "loading" && (
          <div className="space-y-6">
            <SkeletonStatCards />
            <SkeletonTeamList count={4} />
          </div>
        )}

        {step === "results" && portfolio && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {portfolio.user.avatar && (
                  <img 
                    src={`https://sleepercdn.com/avatars/thumbs/${portfolio.user.avatar}`} 
                    alt={portfolio.user.displayName}
                    className="w-12 h-12 rounded-full"
                  />
                )}
                <div>
                  <p className="text-xl font-bold">{portfolio.user.displayName}</p>
                  <p className="text-sm text-muted-foreground">@{portfolio.user.username}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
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
                <Button 
                  variant={compareMode ? "secondary" : "outline"} 
                  size="sm"
                  onClick={() => {
                    setCompareMode(!compareMode);
                    setSelectedForCompare([]);
                  }}
                  data-testid="button-compare-mode"
                >
                  <GitCompare className="w-4 h-4 mr-2" />
                  Compare
                </Button>
                <Button variant="outline" size="sm" onClick={saveAndShare} data-testid="button-share">
                  <Share2 className="w-4 h-4 mr-2" />
                  Share
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportImage}
                  disabled={isExporting}
                  data-testid="button-export-image"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4 mr-2" />
                  )}
                  Export
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleExportCsv}
                  data-testid="button-export-data"
                >
                  <FileDown className="w-4 h-4 mr-2" />
                  Export Data
                </Button>
                <Button variant="ghost" size="sm" onClick={resetTool} data-testid="button-new-lookup">
                  New Lookup
                </Button>
              </div>
            </div>

            <div ref={playerSearchRef} className="relative">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Find player across all leagues..."
                  value={playerSearchQuery}
                  onChange={(e) => {
                    setPlayerSearchQuery(e.target.value);
                    setPlayerSearchOpen(true);
                  }}
                  onFocus={() => setPlayerSearchOpen(true)}
                  className="pl-9"
                  data-testid="input-find-player"
                />
              </div>
              {playerSearchOpen && debouncedPlayerSearch.trim().length > 0 && (
                <Card className="absolute z-50 w-full mt-1 max-h-64 overflow-y-auto" data-testid="dropdown-player-results">
                  <CardContent className="p-2">
                    {playerSearchResults.length > 0 ? (
                      <ul className="space-y-1">
                        {playerSearchResults.map((result, index) => (
                          <li
                            key={`${result.name}-${result.leagueName}-${index}`}
                            className="text-sm p-2 rounded hover-elevate flex items-center justify-between gap-2"
                            data-testid={`row-player-result-${index}`}
                          >
                            <div className="min-w-0">
                              <span className="font-medium">{result.name}</span>
                              <span className="text-muted-foreground"> ({result.position}, {result.team})</span>
                              <span className="text-muted-foreground"> - {result.leagueName}</span>
                              <span className="text-muted-foreground"> (Value: {formatValue(result.value)})</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className={`toggle-elevate ${isWatched(result.name) ? "toggle-elevated" : ""}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isWatched(result.name)) {
                                    removeFromWatchlist(result.name);
                                  } else {
                                    addToWatchlist({ name: result.name, position: result.position, value: result.value });
                                  }
                                }}
                                data-testid={`button-watch-search-${result.name}`}
                              >
                                <Star className={`w-4 h-4 ${isWatched(result.name) ? "fill-yellow-500 text-yellow-500" : ""}`} />
                              </Button>
                              <Link href={`/trade-calculator?player=${encodeURIComponent(result.name)}`}>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  data-testid={`button-trade-search-${result.name}`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <ArrowRightLeft className="w-4 h-4" />
                                </Button>
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground p-2" data-testid="text-no-player-results">
                        No matching players found
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {watchlist.length > 0 && (
              <Collapsible open={watchlistOpen} onOpenChange={setWatchlistOpen}>
                <Card>
                  <CollapsibleTrigger asChild>
                    <CardHeader className="cursor-pointer flex flex-row items-center justify-between gap-2 pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Star className="w-5 h-5 fill-yellow-500 text-yellow-500" />
                        Watchlist
                        <Badge variant="secondary">{watchlist.length}</Badge>
                      </CardTitle>
                      {watchlistOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </CardHeader>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <CardContent className="pt-0">
                      <div className="grid gap-2">
                        {watchlistWithValues.map((item) => (
                          <div
                            key={item.playerName}
                            className="flex items-center justify-between p-2 rounded bg-muted/50"
                            data-testid={`watchlist-item-${item.playerName}`}
                          >
                            <div className="flex items-center gap-3">
                              <Badge className={`${POSITION_COLORS[item.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                                {item.position}
                              </Badge>
                              <div>
                                <p className="font-medium" data-testid={`text-watchlist-name-${item.playerName}`}>{item.playerName}</p>
                                <p className="text-xs text-muted-foreground">
                                  Added {new Date(item.addedAt).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                {item.currentValue !== null ? (
                                  <>
                                    <p className="font-mono font-semibold" data-testid={`text-watchlist-value-${item.playerName}`}>
                                      {formatValue(item.currentValue)}
                                    </p>
                                    {item.valueChange !== null && item.valueChange !== 0 && (
                                      <p className={`text-xs flex items-center justify-end gap-0.5 ${item.valueChange > 0 ? "text-green-500" : "text-red-500"}`} data-testid={`text-watchlist-change-${item.playerName}`}>
                                        {item.valueChange > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                        {item.valueChange > 0 ? "+" : ""}{formatValue(item.valueChange)}
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <p className="text-xs text-muted-foreground" data-testid={`text-watchlist-notfound-${item.playerName}`}>Not found</p>
                                )}
                              </div>
                              <Link href={`/trade-calculator?player=${encodeURIComponent(item.playerName)}`}>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  data-testid={`button-watchlist-trade-${item.playerName}`}
                                >
                                  <ArrowRightLeft className="w-4 h-4" />
                                </Button>
                              </Link>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => removeFromWatchlist(item.playerName)}
                                data-testid={`button-watchlist-remove-${item.playerName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            )}

            {compareMode && selectedForCompare.length >= 2 && (
              <Card className="border-primary">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <GitCompare className="w-5 h-5" />
                    League Comparison
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">Metric</th>
                          {comparedLeagues.map(league => (
                            <th key={league.leagueId} className="text-right p-2">{league.leagueName}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b">
                          <td className="p-2 font-medium">Total Value</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2 font-mono">{formatValue(league.totalValue)}</td>
                          ))}
                        </tr>
                        <tr className="border-b">
                          <td className="p-2 font-medium">Roster Value</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2 font-mono">{formatValue(league.rosterValue)}</td>
                          ))}
                        </tr>
                        <tr className="border-b">
                          <td className="p-2 font-medium">Pick Value</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2 font-mono">{formatValue(league.pickValue)}</td>
                          ))}
                        </tr>
                        <tr className="border-b">
                          <td className="p-2 font-medium">Rank</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2">#{league.rank} of {league.totalRosters}</td>
                          ))}
                        </tr>
                        <tr className="border-b">
                          <td className="p-2 font-medium">Avg Age</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2">{league.avgAge?.toFixed(1) || "N/A"}</td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-2 font-medium">Archetype</td>
                          {comparedLeagues.map(league => (
                            <td key={league.leagueId} className="text-right p-2">
                              <Badge variant="outline" className={`${ARCHETYPE_CONFIG[league.archetype]?.color || ""} border-current`}>
                                {ARCHETYPE_CONFIG[league.archetype]?.label || league.archetype}
                              </Badge>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {compareMode && selectedForCompare.length < 2 && (
              <div className="text-center p-4 bg-muted/50 rounded-lg text-sm text-muted-foreground">
                Select 2-3 leagues below to compare them side by side
              </div>
            )}

            <div id="portfolio-summary" className="space-y-4 p-4 -m-4 bg-background rounded-lg">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1">
                      <Wallet className="w-4 h-4" />
                      <span className="text-sm">Total Value</span>
                    </div>
                    <p className="text-2xl font-bold">{formatValue(portfolio.summary.totalValue)}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1">
                      <Users className="w-4 h-4" />
                      <span className="text-sm">Leagues</span>
                    </div>
                    <p className="text-2xl font-bold">{portfolio.summary.totalLeagues}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1">
                      <Calendar className="w-4 h-4" />
                      <span className="text-sm">Draft Picks</span>
                    </div>
                    <p className="text-2xl font-bold">{portfolio.summary.totalPicks}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1">
                      <Trophy className="w-4 h-4" />
                      <span className="text-sm">Avg Rank</span>
                    </div>
                    <p className="text-2xl font-bold">
                      {portfolio.summary.averageRank ? `#${portfolio.summary.averageRank.toFixed(1)}` : "N/A"}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <Card className={positionWeaknesses.length > 0 ? "border-orange-500/50" : ""}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      {positionWeaknesses.length > 0 ? (
                        <AlertTriangle className="w-5 h-5 text-orange-500" />
                      ) : (
                        <Check className="w-5 h-5 text-green-500" />
                      )}
                      Position Alerts
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {positionWeaknesses.length > 0 ? (
                      <div className="space-y-2">
                        {positionWeaknesses.map((weakness) => (
                          <div 
                            key={weakness.position}
                            data-testid={`row-weakness-${weakness.position}`}
                            className={`flex items-center justify-between p-2 rounded ${
                              weakness.severity === "critical" 
                                ? "bg-red-500/10 border border-red-500/30" 
                                : "bg-orange-500/10 border border-orange-500/30"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Badge className={POSITION_COLORS[weakness.position]}>
                                {weakness.position}
                              </Badge>
                              <span className="text-sm" data-testid={`text-weakness-name-${weakness.position}`}>
                                {POSITION_THRESHOLDS[weakness.position]?.name || weakness.position}
                              </span>
                            </div>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span 
                                  className={`text-sm font-medium ${
                                    weakness.severity === "critical" ? "text-red-500" : "text-orange-500"
                                  }`}
                                  data-testid={`text-weakness-count-${weakness.position}`}
                                >
                                  {weakness.count} / {Math.ceil(weakness.expected)}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>You have {weakness.count} {weakness.position}s across {portfolio.summary.totalLeagues} leagues.</p>
                                <p>Recommended: at least {Math.ceil(weakness.expected)} total.</p>
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Your position distribution looks healthy across all leagues.
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      Age Risk Score
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Portfolio Avg Age</span>
                      <span className="font-medium" data-testid="text-portfolio-avg-age">{portfolioAvgAge?.toFixed(1) || "N/A"} years</span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className={ageRisk.color} data-testid="text-age-risk-label">{ageRisk.label}</span>
                        <span className="text-muted-foreground" data-testid="text-age-risk-score">{ageRisk.score}/100</span>
                      </div>
                      <Progress 
                        value={ageRisk.score} 
                        className={`h-2 ${
                          ageRisk.score >= 80 ? "[&>div]:bg-green-500" :
                          ageRisk.score >= 60 ? "[&>div]:bg-yellow-500" :
                          ageRisk.score >= 40 ? "[&>div]:bg-orange-500" :
                          "[&>div]:bg-red-500"
                        }`}
                        data-testid="progress-age-risk"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground" data-testid="text-age-risk-recommendation">
                      {ageRisk.score >= 80 
                        ? "Your roster is young with plenty of productive years ahead."
                        : ageRisk.score >= 60 
                        ? "Balanced age profile - consider adding some youth."
                        : ageRisk.score >= 40
                        ? "Aging roster - prioritize younger players in trades."
                        : "High age risk - rebuild mode recommended."}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Value Breakdown</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Roster Value</span>
                      <span className="font-medium">{formatValue(portfolio.summary.totalRosterValue)}</span>
                    </div>
                    <Progress 
                      value={(portfolio.summary.totalRosterValue / portfolio.summary.totalValue) * 100} 
                      className="h-2"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Pick Value</span>
                      <span className="font-medium">{formatValue(portfolio.summary.totalPickValue)}</span>
                    </div>
                    <Progress 
                      value={(portfolio.summary.totalPickValue / portfolio.summary.totalValue) * 100} 
                      className="h-2"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Position Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(portfolio.summary.positionBreakdown).map(([pos, data]) => (
                      <Badge 
                        key={pos} 
                        className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white`}
                      >
                        {pos}: {data.count} ({formatValue(data.value)})
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Tabs defaultValue="leagues" className="w-full">
              <TabsList>
                <TabsTrigger value="leagues" data-testid="tab-leagues">Leagues ({portfolio.leagues.length})</TabsTrigger>
                <TabsTrigger value="picks" data-testid="tab-picks">All Picks ({portfolio.allPicks.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="leagues" className="mt-4">
                <div className="grid gap-3">
                  {portfolio.leagues
                    .sort((a, b) => b.totalValue - a.totalValue)
                    .map((league) => {
                      const ArchetypeIcon = ARCHETYPE_CONFIG[league.archetype]?.icon || Target;
                      const archetypeConfig = ARCHETYPE_CONFIG[league.archetype] || { color: "text-muted-foreground", label: league.archetype };
                      const isExpanded = expandedLeague === league.leagueId;
                      const isSelected = selectedForCompare.includes(league.leagueId);

                      return (
                        <Card
                          key={league.leagueId}
                          className={`overflow-visible cursor-pointer hover-elevate ${isSelected ? "ring-2 ring-primary" : ""}`}
                          data-testid={`card-league-${league.leagueId}`}
                          onClick={() => {
                            if (compareMode) {
                              toggleCompareLeague(league.leagueId);
                            } else {
                              setLocation(`/valuation?user=${encodeURIComponent(portfolio.user.username)}&league=${league.leagueId}`);
                            }
                          }}
                        >
                          <div
                            className="w-full p-4 flex items-center gap-4 text-left"
                            data-testid={`button-league-${league.leagueId}`}
                          >
                            {compareMode && (
                              <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${isSelected ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground"}`}>
                                {isSelected && <Check className="w-4 h-4" />}
                              </div>
                            )}
                            
                            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-muted font-bold">
                              #{league.rank}
                            </div>
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">{league.leagueName}</span>
                                <Badge variant="outline" className={`${archetypeConfig.color} border-current`}>
                                  <ArchetypeIcon className="w-3 h-3 mr-1" />
                                  {archetypeConfig.label}
                                </Badge>
                                {league.superflex && (
                                  <Badge variant="secondary">SF</Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span>Record: {league.record}</span>
                                <span>{league.totalRosters} teams</span>
                                <span>Avg Age: {league.avgAge?.toFixed(1) || "N/A"}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <p className="text-lg font-bold">{formatValue(league.totalValue)}</p>
                                <p className="text-xs text-muted-foreground">
                                  {league.picks.length} picks
                                </p>
                              </div>
                              {!compareMode && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedLeague(isExpanded ? null : league.leagueId);
                                  }}
                                  className="p-1 rounded hover-elevate"
                                  data-testid={`button-expand-league-${league.leagueId}`}
                                >
                                  {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                                </button>
                              )}
                            </div>
                          </div>

                          {!compareMode && (
                            <div className="flex items-center gap-2 px-4 pb-3" onClick={(e) => e.stopPropagation()}>
                              <Link href={`/power-rankings/${league.leagueId}`}>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  data-testid={`link-view-rankings-${league.leagueId}`}
                                >
                                  <BarChart3 className="w-4 h-4 mr-2" />
                                  View Rankings
                                </Button>
                              </Link>
                              <Link href="/trade-calculator">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  data-testid={`link-trade-calculator-${league.leagueId}`}
                                >
                                  <Calculator className="w-4 h-4 mr-2" />
                                  Trade Calculator
                                </Button>
                              </Link>
                            </div>
                          )}

                          {isExpanded && !compareMode && (
                            <div className="border-t p-4 bg-muted/30 space-y-4" onClick={(e) => e.stopPropagation()}>
                              <div className="grid grid-cols-3 gap-4">
                                <div>
                                  <p className="text-sm text-muted-foreground">Roster Value</p>
                                  <p className="text-lg font-semibold">{formatValue(league.rosterValue)}</p>
                                </div>
                                <div>
                                  <p className="text-sm text-muted-foreground">Pick Value</p>
                                  <p className="text-lg font-semibold">{formatValue(league.pickValue)}</p>
                                </div>
                                <div>
                                  <p className="text-sm text-muted-foreground">League Rank</p>
                                  <p className="text-lg font-semibold">#{league.rank} of {league.totalRosters}</p>
                                </div>
                              </div>

                              <div>
                                <p className="text-sm font-medium mb-2">Position Breakdown</p>
                                <div className="flex flex-wrap gap-2 mb-3">
                                  {Object.entries(league.positionBreakdown).map(([pos, data]) => (
                                    <Badge 
                                      key={pos} 
                                      className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white`}
                                    >
                                      {pos}: {data.count} ({formatValue(data.value)})
                                    </Badge>
                                  ))}
                                </div>
                                <div className="space-y-1">
                                  {Object.entries(league.positionBreakdown).map(([pos, posData]) =>
                                    posData.players?.map((player: any, pIdx: number) => (
                                      <div
                                        key={`${pos}-${pIdx}`}
                                        className="flex items-center justify-between gap-2 text-sm p-1.5 rounded bg-background/50"
                                        data-testid={`row-league-player-${league.leagueId}-${pIdx}`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <Badge variant="outline" className="text-xs">{pos}</Badge>
                                          <span className="truncate">{player.name}</span>
                                          <span className="text-muted-foreground text-xs">{player.team || "FA"}</span>
                                          <span className="text-muted-foreground text-xs font-mono">{formatValue(player.value || 0)}</span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            className={`toggle-elevate ${isWatched(player.name) ? "toggle-elevated" : ""}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (isWatched(player.name)) {
                                                removeFromWatchlist(player.name);
                                              } else {
                                                addToWatchlist({ name: player.name, position: pos, value: player.value || 0 });
                                              }
                                            }}
                                            data-testid={`button-watch-player-${player.name}`}
                                          >
                                            <Star className={`w-4 h-4 ${isWatched(player.name) ? "fill-yellow-500 text-yellow-500" : ""}`} />
                                          </Button>
                                          <Link href={`/trade-calculator?player=${encodeURIComponent(player.name)}`}>
                                            <Button
                                              size="icon"
                                              variant="ghost"
                                              data-testid={`button-trade-player-${player.name}`}
                                            >
                                              <ArrowRightLeft className="w-4 h-4" />
                                            </Button>
                                          </Link>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>

                              {league.picks.length > 0 && (
                                <div>
                                  <p className="text-sm font-medium mb-2">Draft Picks</p>
                                  <div className="flex flex-wrap gap-2">
                                    {league.picks.slice(0, 8).map((pick, idx) => (
                                      <Badge key={idx} variant="outline">
                                        {pick.year} R{pick.round} ({formatValue(pick.value)})
                                      </Badge>
                                    ))}
                                    {league.picks.length > 8 && (
                                      <Badge variant="secondary">+{league.picks.length - 8} more</Badge>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="flex gap-2 flex-wrap">
                                <Link href={`/valuation?user=${encodeURIComponent(portfolio.user.username)}&league=${league.leagueId}`}>
                                  <Button variant="outline" size="sm" data-testid={`button-view-valuation-${league.leagueId}`}>
                                    View Full Valuation
                                  </Button>
                                </Link>
                                <Link href={`/power-rankings/${league.leagueId}`}>
                                  <Button variant="outline" size="sm" data-testid={`button-view-power-${league.leagueId}`}>
                                    Power Rankings
                                  </Button>
                                </Link>
                              </div>
                            </div>
                          )}
                        </Card>
                      );
                    })}
                </div>
              </TabsContent>

              <TabsContent value="picks" className="mt-4">
                <div className="space-y-4">
                  {Object.entries(picksByYear)
                    .sort(([a], [b]) => parseInt(a) - parseInt(b))
                    .map(([year, picks]) => (
                      <Card key={year}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-lg flex items-center justify-between">
                            <span>{year} Draft Picks</span>
                            <Badge variant="secondary">{picks.length} picks</Badge>
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid gap-2">
                            {picks
                              .sort((a, b) => a.round - b.round || b.value - a.value)
                              .map((pick, idx) => (
                                <div 
                                  key={idx}
                                  className="flex items-center justify-between p-2 rounded bg-muted/50"
                                >
                                  <div className="flex items-center gap-3">
                                    <Badge 
                                      className={
                                        pick.tier === "early" ? "bg-yellow-500" :
                                        pick.tier === "mid" ? "bg-blue-500" :
                                        pick.tier === "late" ? "bg-gray-500" :
                                        "bg-slate-400"
                                      }
                                    >
                                      R{pick.round}
                                    </Badge>
                                    <span className="text-sm">{pick.leagueName}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge variant="outline" className="capitalize">
                                      {pick.tier}
                                    </Badge>
                                    <span className="font-mono font-semibold w-14 text-right">
                                      {formatValue(pick.value)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>

      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Your Portfolio</DialogTitle>
            <DialogDescription>
              Anyone with this link can view your portfolio snapshot.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input 
              readOnly 
              value={portfolio?.shareCode ? `${window.location.origin}/dynasty-portfolio?share=${portfolio.shareCode}` : ""} 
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
    </div>
  );
}
