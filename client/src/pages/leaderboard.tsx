import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Trophy, Medal, DollarSign, Zap, ArrowLeft, Eye, EyeOff, Globe, Settings, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { CurrencySelector } from "@/components/currency-selector";
import { useCurrency } from "@/hooks/use-currency";
import { formatCurrency } from "@shared/currencies";

interface LeaderboardEntry {
  userId: string;
  displayName: string;
  profileImageUrl: string | null;
  totalWinnings?: number;
  championships?: number;
  weeklyWins?: number;
}

interface GlobalLeaderboard {
  topEarners: LeaderboardEntry[];
  topChampions: LeaderboardEntry[];
  topWeeklyWinners: LeaderboardEntry[];
}

interface PrivacySettings {
  showOnLeaderboard: boolean;
}

interface UserSettings {
  preferredCurrency: string;
  country: string | null;
  showOnLeaderboard: boolean;
}

export default function LeaderboardPage() {
  usePageMeta({ title: "Leaderboard | LeaguePay", description: "See the top fantasy players ranked by winnings, championships, and ROI." });
  const { user } = useAuth();
  const { toast } = useToast();
  const { formatWithConversion, userCurrency } = useCurrency();
  const [searchQuery, setSearchQuery] = useState("");

  const { data: leaderboard, isLoading, error } = useQuery<GlobalLeaderboard>({
    queryKey: ["/api/leaderboard/global"],
    enabled: !!user,
  });

  const { data: privacy } = useQuery<PrivacySettings>({
    queryKey: ["/api/user/privacy"],
    enabled: !!user,
  });

  const { data: userSettings } = useQuery<UserSettings>({
    queryKey: ["/api/user/settings"],
    enabled: !!user,
  });

  const updateCurrency = useMutation({
    mutationFn: async (preferredCurrency: string) => {
      return apiRequest("PUT", "/api/user/settings", { preferredCurrency });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/settings"] });
      toast({
        title: "Currency updated",
        description: "Your preferred currency has been saved.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update currency preference.",
        variant: "destructive",
      });
    },
  });

  const updatePrivacy = useMutation({
    mutationFn: async (showOnLeaderboard: boolean) => {
      return apiRequest("PUT", "/api/user/privacy", { showOnLeaderboard });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/privacy"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leaderboard/global"] });
      toast({
        title: "Privacy updated",
        description: "Your leaderboard visibility has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update privacy settings.",
        variant: "destructive",
      });
    },
  });

  const filterEntries = (entries: LeaderboardEntry[]) => {
    if (!searchQuery.trim()) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter((e) => e.displayName.toLowerCase().includes(q));
  };

  const filteredLeaderboard = useMemo(() => {
    if (!leaderboard) return null;
    return {
      topEarners: filterEntries(leaderboard.topEarners),
      topChampions: filterEntries(leaderboard.topChampions),
      topWeeklyWinners: filterEntries(leaderboard.topWeeklyWinners),
    };
  }, [leaderboard, searchQuery]);

  if (!user) {
    const mockRows = [
      { rank: 1, name: "Commissioner King", stat: "$4,200" },
      { rank: 2, name: "Fantasy Guru", stat: "$3,100" },
      { rank: 3, name: "Draft Wizard", stat: "$2,800" },
      { rank: 4, name: "Dynasty Boss", stat: "$1,950" },
      { rank: 5, name: "Waiver Hawk", stat: "$1,400" },
    ];
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto p-6 space-y-6">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 text-yellow-500" />
            <div>
              <h1 className="text-2xl font-bold">Leaderboard</h1>
              <p className="text-muted-foreground text-sm">Top earners, champions &amp; weekly winners</p>
            </div>
          </div>
          <div className="relative">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 blur-sm pointer-events-none select-none" aria-hidden="true">
              {[
                { title: "Top Earners", icon: DollarSign, color: "from-green-500/10 to-green-600/5 border-green-500/20", stat: "Total Winnings" },
                { title: "Most Championships", icon: Trophy, color: "from-yellow-500/10 to-yellow-600/5 border-yellow-500/20", stat: "Championships" },
                { title: "Weekly High Scores", icon: Zap, color: "from-blue-500/10 to-blue-600/5 border-blue-500/20", stat: "Weekly Wins" },
              ].map((section) => (
                <Card key={section.title} className={`bg-gradient-to-br ${section.color}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <section.icon className="w-4 h-4" />
                      {section.title}
                    </CardTitle>
                    <CardDescription className="text-xs">{section.stat}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {mockRows.map((row) => (
                        <div key={row.rank} className="flex items-center justify-between p-2 rounded bg-muted/30">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground w-4">#{row.rank}</span>
                            <div className="h-6 w-6 rounded-full bg-muted" />
                            <span className="text-sm">{row.name}</span>
                          </div>
                          <span className="text-sm font-medium">{row.stat}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Card className="shadow-xl border-primary/20 max-w-xs w-full mx-4">
                <CardContent className="pt-6 pb-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                    <Trophy className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">See Where You Rank</h3>
                    <p className="text-muted-foreground text-sm mt-1">Sign in to view the full leaderboard and see how you stack up against other leagues.</p>
                  </div>
                  <a href="/auth?mode=register&returnUrl=%2Fleaderboard">
                    <Button className="w-full" data-testid="button-leaderboard-signin">Sign In to View Rankings</Button>
                  </a>
                  <a href="/auth?returnUrl=%2Fleaderboard" className="block text-xs text-muted-foreground hover:text-foreground transition-colors">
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
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto p-6 space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-9 w-9 rounded-md" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-36" />
            </div>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-56" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-10 rounded-full" />
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { color: "from-green-500/10 to-green-600/5 border-green-500/20" },
              { color: "from-yellow-500/10 to-yellow-600/5 border-yellow-500/20" },
              { color: "from-blue-500/10 to-blue-600/5 border-blue-500/20" },
            ].map((section, sIdx) => (
              <Card key={sIdx} className={`bg-gradient-to-br ${section.color}`}>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-5 rounded" />
                    <Skeleton className="h-5 w-28" />
                  </div>
                  <Skeleton className="h-3 w-36 mt-1" />
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="flex items-center justify-between p-2 rounded bg-muted/30">
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-4 w-4 rounded" />
                          <Skeleton className="h-6 w-6 rounded-full" />
                          <Skeleton className="h-4 w-20" />
                        </div>
                        <Skeleton className="h-4 w-14" />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !leaderboard) {
    return (
      <div className="min-h-screen bg-background p-6">
        <Card className="max-w-md mx-auto border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive text-center">Failed to load leaderboard</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasData = leaderboard && (leaderboard.topEarners.length > 0 || 
                  leaderboard.topChampions.length > 0 || 
                  leaderboard.topWeeklyWinners.length > 0);

  const hasFilteredResults = filteredLeaderboard && (
    filteredLeaderboard.topEarners.length > 0 ||
    filteredLeaderboard.topChampions.length > 0 ||
    filteredLeaderboard.topWeeklyWinners.length > 0
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-page-title">
                <Globe className="w-6 h-6 text-blue-500" />
                Global Leaderboard
              </h1>
              <p className="text-muted-foreground">Top players across all leagues</p>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              {privacy?.showOnLeaderboard ? (
                <Eye className="w-4 h-4 text-green-500" />
              ) : (
                <EyeOff className="w-4 h-4 text-muted-foreground" />
              )}
              Privacy Settings
            </CardTitle>
            <CardDescription>
              Control whether your stats appear on the global leaderboard
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <Label htmlFor="leaderboard-toggle" className="text-sm">
                Show my stats on the global leaderboard
              </Label>
              <Switch
                id="leaderboard-toggle"
                checked={privacy?.showOnLeaderboard ?? true}
                onCheckedChange={(checked) => updatePrivacy.mutate(checked)}
                disabled={updatePrivacy.isPending}
                data-testid="switch-leaderboard-privacy"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Settings className="w-4 h-4 text-primary" />
              International Settings
            </CardTitle>
            <CardDescription>
              Choose your preferred currency for displaying amounts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <Label htmlFor="currency-select" className="text-sm">
                Preferred Currency
              </Label>
              <CurrencySelector
                value={userSettings?.preferredCurrency || "USD"}
                onChange={(currency) => updateCurrency.mutate(currency)}
                disabled={updateCurrency.isPending}
                className="w-[200px]"
              />
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Amounts will be displayed in your preferred currency with approximate conversions when viewing leagues in other currencies.
            </p>
          </CardContent>
        </Card>

        {hasData && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search players..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
              data-testid="input-leaderboard-search"
            />
          </div>
        )}

        {!hasData ? (
          <Card>
            <CardContent className="pt-6 text-center">
              <Globe className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium mb-2">No Leaderboard Data Yet</h3>
              <p className="text-muted-foreground mb-4">
                As players complete seasons and earn winnings, the leaderboard will populate.
              </p>
            </CardContent>
          </Card>
        ) : !hasFilteredResults ? (
          <Card>
            <CardContent className="pt-6 text-center">
              <Search className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium mb-2" data-testid="text-no-search-results">No matching users found</h3>
              <p className="text-muted-foreground mb-4">
                Try a different search term
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DollarSign className="w-5 h-5 text-green-500" />
                  Top Earners
                </CardTitle>
                <CardDescription>Highest lifetime winnings</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredLeaderboard!.topEarners.length > 0 ? (
                  <div className="space-y-2">
                    {filteredLeaderboard!.topEarners.map((entry, index) => (
                      <div 
                        key={entry.userId} 
                        className="flex items-center justify-between p-2 rounded bg-muted/30"
                        data-testid={`earner-${index}`}
                      >
                        <div className="flex items-center gap-2">
                          {index === 0 && <Medal className="w-4 h-4 text-yellow-500" />}
                          {index === 1 && <Medal className="w-4 h-4 text-slate-400" />}
                          {index === 2 && <Medal className="w-4 h-4 text-amber-600" />}
                          {index > 2 && <span className="w-4 text-xs text-muted-foreground text-center">{index + 1}</span>}
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={entry.profileImageUrl || undefined} />
                            <AvatarFallback className="text-xs">{entry.displayName[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-sm truncate max-w-[100px]">{entry.displayName}</span>
                        </div>
                        <span className="text-sm font-medium text-green-500">
                          {formatCurrency(Math.round((entry.totalWinnings || 0) * 100), "USD")}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">No data yet</p>
                )}
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-yellow-500/10 to-yellow-600/5 border-yellow-500/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Trophy className="w-5 h-5 text-yellow-500" />
                  Most Championships
                </CardTitle>
                <CardDescription>All-time title winners</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredLeaderboard!.topChampions.length > 0 ? (
                  <div className="space-y-2">
                    {filteredLeaderboard!.topChampions.map((entry, index) => (
                      <div 
                        key={entry.userId} 
                        className="flex items-center justify-between p-2 rounded bg-muted/30"
                        data-testid={`champion-${index}`}
                      >
                        <div className="flex items-center gap-2">
                          {index === 0 && <Medal className="w-4 h-4 text-yellow-500" />}
                          {index === 1 && <Medal className="w-4 h-4 text-slate-400" />}
                          {index === 2 && <Medal className="w-4 h-4 text-amber-600" />}
                          {index > 2 && <span className="w-4 text-xs text-muted-foreground text-center">{index + 1}</span>}
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={entry.profileImageUrl || undefined} />
                            <AvatarFallback className="text-xs">{entry.displayName[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-sm truncate max-w-[100px]">{entry.displayName}</span>
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {entry.championships} {entry.championships === 1 ? 'title' : 'titles'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">No data yet</p>
                )}
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-500/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Zap className="w-5 h-5 text-blue-500" />
                  Weekly High Scorers
                </CardTitle>
                <CardDescription>Most weekly wins</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredLeaderboard!.topWeeklyWinners.length > 0 ? (
                  <div className="space-y-2">
                    {filteredLeaderboard!.topWeeklyWinners.map((entry, index) => (
                      <div 
                        key={entry.userId} 
                        className="flex items-center justify-between p-2 rounded bg-muted/30"
                        data-testid={`weekly-${index}`}
                      >
                        <div className="flex items-center gap-2">
                          {index === 0 && <Medal className="w-4 h-4 text-yellow-500" />}
                          {index === 1 && <Medal className="w-4 h-4 text-slate-400" />}
                          {index === 2 && <Medal className="w-4 h-4 text-amber-600" />}
                          {index > 2 && <span className="w-4 text-xs text-muted-foreground text-center">{index + 1}</span>}
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={entry.profileImageUrl || undefined} />
                            <AvatarFallback className="text-xs">{entry.displayName[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-sm truncate max-w-[100px]">{entry.displayName}</span>
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {entry.weeklyWins} wins
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">No data yet</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
