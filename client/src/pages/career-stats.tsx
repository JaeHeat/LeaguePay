import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Trophy, Medal, DollarSign, Target, TrendingUp, TrendingDown, Award, Zap, ArrowLeft, Share2, ShoppingBag, Plus } from "lucide-react";
import { Link } from "wouter";
import { formatCurrency } from "@shared/currencies";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { useToast } from "@/hooks/use-toast";

interface CareerStats {
  totalLeagues: number;
  totalBuyIns: number;
  totalWinnings: number;
  netProfit: number;
  championships: number;
  secondPlaces: number;
  thirdPlaces: number;
  weeklyWins: number;
  seasonAwards: number;
  winRate: number;
  leagueHistory: Array<{
    leagueId: string;
    leagueName: string;
    leagueType: string;
    buyIn: number;
    status: string;
    paymentStatus: string;
    finalStanding: number | null;
    isChampion: boolean;
    isRunnerUp: boolean;
    isThirdPlace: boolean;
    season: string;
  }>;
}

export default function CareerStatsPage() {
  usePageMeta({ title: "Career Stats | LeaguePay", description: "View your full fantasy sports career — total buy-ins, winnings, championships, and all-time ROI." });
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedYear, setSelectedYear] = useState<string>("all");
  
  const { data: stats, isLoading, error } = useQuery<CareerStats>({
    queryKey: ["/api/user/career-stats"],
    enabled: !!user,
  });

  const availableYears = useMemo(() => {
    if (!stats?.leagueHistory) return [];
    const years = new Set<string>();
    stats.leagueHistory.forEach((league) => {
      if (league.season) {
        const yearMatch = league.season.match(/\d{4}/);
        if (yearMatch) {
          years.add(yearMatch[0]);
        }
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [stats?.leagueHistory]);

  const filteredStats = useMemo(() => {
    if (!stats || selectedYear === "all") return stats;

    const filteredHistory = stats.leagueHistory.filter((league) => {
      if (!league.season) return false;
      return league.season.includes(selectedYear);
    });

    const championships = filteredHistory.filter((l) => l.isChampion).length;
    const secondPlaces = filteredHistory.filter((l) => l.isRunnerUp).length;
    const thirdPlaces = filteredHistory.filter((l) => l.isThirdPlace).length;
    const totalLeagues = filteredHistory.length;
    const totalBuyIns = filteredHistory.reduce((sum, l) => sum + l.buyIn, 0);
    const completedCount = filteredHistory.filter((l) => l.status === "completed").length;
    const topFinishes = championships + secondPlaces + thirdPlaces;
    const winRate = completedCount > 0 ? Math.round((topFinishes / completedCount) * 100) : 0;

    return {
      ...stats,
      totalLeagues,
      totalBuyIns,
      championships,
      secondPlaces,
      thirdPlaces,
      winRate,
      leagueHistory: filteredHistory,
    } as CareerStats;
  }, [stats, selectedYear]);

  const handleShareStats = async () => {
    if (!filteredStats) return;
    const netProfitFormatted = formatCurrency(Math.round(filteredStats.netProfit * 100), "USD");
    const text = `\u{1F3C6} My LeaguePay Career\nChampionships: ${filteredStats.championships} | Win Rate: ${filteredStats.winRate}%\nNet Profit: ${netProfitFormatted} | Seasons: ${filteredStats.totalLeagues}`;
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: "Stats copied to clipboard!",
      });
    } catch {
      toast({
        title: "Failed to copy stats",
        variant: "destructive",
      });
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto p-6 space-y-6">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 text-yellow-500" />
            <div>
              <h1 className="text-2xl font-bold">Hall of Fame</h1>
              <p className="text-muted-foreground text-sm">Your fantasy career across all leagues</p>
            </div>
          </div>
          <div className="relative">
            <div className="space-y-4 blur-sm pointer-events-none select-none" aria-hidden="true">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Leagues Played", value: "12" },
                  { label: "Championships", value: "3" },
                  { label: "Total Winnings", value: "$4,200" },
                  { label: "Win Rate", value: "42%" },
                ].map((stat) => (
                  <Card key={stat.label}>
                    <CardContent className="pt-4 pb-4 text-center">
                      <p className="text-2xl font-bold">{stat.value}</p>
                      <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Medal className="w-4 h-4 text-yellow-500" />
                    League History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {["Ballers FC 2024", "The League 2023", "Dynasty Kings 2023"].map((name) => (
                      <div key={name} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                        <span className="text-sm font-medium">{name}</span>
                        <Badge variant="outline">Champion</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Card className="shadow-xl border-primary/20 max-w-xs w-full mx-4">
                <CardContent className="pt-6 pb-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-yellow-500/10 flex items-center justify-center mx-auto">
                    <Trophy className="w-6 h-6 text-yellow-500" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">Build Your Legacy</h3>
                    <p className="text-muted-foreground text-sm mt-1">Sign in to track your championships, winnings, and career stats across every league you've played.</p>
                  </div>
                  <a href="/auth?mode=register&returnUrl=%2Fcareer-stats">
                    <Button className="w-full" data-testid="button-career-stats-signin">Sign In to View Career Stats</Button>
                  </a>
                  <a href="/auth?returnUrl=%2Fcareer-stats" className="block text-xs text-muted-foreground hover:text-foreground transition-colors">
                    Already have an account? Sign in
                  </a>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="min-h-screen bg-background p-6">
        <Card className="max-w-md mx-auto border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive text-center">Failed to load career stats</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayStats = filteredStats || stats;
  const isProfitable = displayStats.netProfit >= 0;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <Breadcrumbs items={[{ label: "Hall of Fame" }]} />
        <div className="flex items-center gap-4 flex-wrap">
          <Link href="/dashboard">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-page-title">
              <Trophy className="w-6 h-6 text-yellow-500" />
              Hall of Fame
            </h1>
            <p className="text-muted-foreground">Your fantasy career across all leagues</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {availableYears.length > 0 && (
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-[140px]" data-testid="select-year-filter">
                  <SelectValue placeholder="All Time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" data-testid="select-year-all">All Time</SelectItem>
                  {availableYears.map((year) => (
                    <SelectItem key={year} value={year} data-testid={`select-year-${year}`}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {stats.totalLeagues > 0 && (
              <Button variant="outline" size="icon" onClick={handleShareStats} data-testid="button-share-stats">
                <Share2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        {displayStats.totalLeagues === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center">
              <Trophy className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium mb-2" data-testid="text-empty-title">No League History Yet</h3>
              <p className="text-muted-foreground mb-4" data-testid="text-empty-description">
                Join an existing league or start your own to begin building your Hall of Fame
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                <Link href="/create-league">
                  <Button data-testid="button-create-league">
                    <Plus className="w-4 h-4 mr-2" />
                    Create a League
                  </Button>
                </Link>
                <Link href="/marketplace">
                  <Button variant="outline" data-testid="button-browse-marketplace">
                    <ShoppingBag className="w-4 h-4 mr-2" />
                    Browse Marketplace
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-gradient-to-br from-yellow-500/10 to-yellow-600/5 border-yellow-500/20">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Trophy className="w-4 h-4 text-yellow-500" />
                    <span className="text-sm text-muted-foreground">Championships</span>
                  </div>
                  <p className="text-3xl font-bold text-yellow-500" data-testid="text-championships">
                    {displayStats.championships}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-slate-400/10 to-slate-500/5 border-slate-400/20">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Medal className="w-4 h-4 text-slate-400" />
                    <span className="text-sm text-muted-foreground">2nd Place</span>
                  </div>
                  <p className="text-3xl font-bold" data-testid="text-second-places">
                    {displayStats.secondPlaces}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-amber-600/10 to-amber-700/5 border-amber-600/20">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Medal className="w-4 h-4 text-amber-600" />
                    <span className="text-sm text-muted-foreground">3rd Place</span>
                  </div>
                  <p className="text-3xl font-bold" data-testid="text-third-places">
                    {displayStats.thirdPlaces}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Target className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Win Rate</span>
                  </div>
                  <p className="text-3xl font-bold" data-testid="text-win-rate">
                    {displayStats.winRate}%
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className={isProfitable ? "bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/20" : ""}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DollarSign className="w-5 h-5" />
                  Financial Summary
                </CardTitle>
                <CardDescription>
                  Your {selectedYear === "all" ? "lifetime" : selectedYear} fantasy performance
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Total Winnings (USD)</p>
                    <p className="text-2xl font-bold text-green-500" data-testid="text-total-winnings">
                      {formatCurrency(Math.round(displayStats.totalWinnings * 100), "USD")}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Total Buy-Ins (USD)</p>
                    <p className="text-2xl font-bold" data-testid="text-total-buyins">
                      {formatCurrency(Math.round(displayStats.totalBuyIns * 100), "USD")}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Net Profit (USD)</p>
                    <div className="flex items-center gap-2">
                      {isProfitable ? (
                        <TrendingUp className="w-5 h-5 text-green-500" />
                      ) : (
                        <TrendingDown className="w-5 h-5 text-muted-foreground" />
                      )}
                      <p className={`text-2xl font-bold ${isProfitable ? 'text-green-500' : 'text-muted-foreground'}`} data-testid="text-net-profit">
                        {isProfitable ? '+' : ''}{formatCurrency(Math.round(displayStats.netProfit * 100), "USD")}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Zap className="w-4 h-4 text-blue-500" />
                    <span className="text-sm text-muted-foreground">Weekly High Scores</span>
                  </div>
                  <p className="text-2xl font-bold" data-testid="text-weekly-wins">
                    {displayStats.weeklyWins}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Award className="w-4 h-4 text-purple-500" />
                    <span className="text-sm text-muted-foreground">Season Awards</span>
                  </div>
                  <p className="text-2xl font-bold" data-testid="text-season-awards">
                    {displayStats.seasonAwards}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>League History</CardTitle>
                <CardDescription>
                  {selectedYear === "all" 
                    ? `All ${displayStats.totalLeagues} leagues you've participated in`
                    : `${displayStats.totalLeagues} leagues from ${selectedYear}`
                  }
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {displayStats.leagueHistory.map((league) => (
                    <Link key={league.leagueId} href={`/leagues/${league.leagueId}`}>
                      <div 
                        className="flex items-center justify-between gap-2 p-3 rounded-lg border hover-elevate cursor-pointer"
                        data-testid={`league-history-${league.leagueId}`}
                      >
                        <div className="flex items-center gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium">{league.leagueName}</span>
                              {league.isChampion && (
                                <Trophy className="w-4 h-4 text-yellow-500" />
                              )}
                              {league.isRunnerUp && (
                                <Medal className="w-4 h-4 text-slate-400" />
                              )}
                              {league.isThirdPlace && (
                                <Medal className="w-4 h-4 text-amber-600" />
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
                              <span>${league.buyIn} buy-in</span>
                              <span>·</span>
                              <Badge variant="outline" className="text-xs">
                                {league.leagueType}
                              </Badge>
                              {league.season && (
                                <>
                                  <span>·</span>
                                  <span>{league.season}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge 
                            variant={league.status === "completed" ? "secondary" : "default"}
                            className="text-xs"
                          >
                            {league.status}
                          </Badge>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
