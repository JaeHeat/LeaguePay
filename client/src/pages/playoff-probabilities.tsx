import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, Link } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { 
  ArrowLeft, TrendingUp, TrendingDown, Minus, Trophy, 
  Calendar, Target, Loader2, RefreshCw, ChevronRight,
  Zap, Medal, Crown, AlertCircle, HelpCircle, Share2,
  FlaskConical, RotateCcw, Lock, Check
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import type { PlayoffSimulation, TeamProbability } from "@shared/schema";

interface SimulationResponse {
  simulation: PlayoffSimulation | null;
  probabilities: TeamProbability[];
}

interface LockedResult {
  week: number;
  team1RosterId: number;
  team2RosterId: number;
  winnerId: number;
}

interface WhatIfMatchup {
  week: number;
  team1RosterId: number;
  team1Name: string;
  team2RosterId: number;
  team2Name: string;
}

interface WhatIfResponse {
  probabilities: TeamProbability[];
  matchups: WhatIfMatchup[];
  playoffSpots: number;
}

function OddsChange({ value }: { value: number | null }) {
  if (value === null || value === 0) {
    return <span className="text-muted-foreground text-xs">—</span>;
  }
  if (value > 0) {
    return (
      <span className="text-green-500 text-xs flex items-center gap-0.5">
        <TrendingUp className="h-3 w-3" />
        +{value}%
      </span>
    );
  }
  return (
    <span className="text-red-500 text-xs flex items-center gap-0.5">
      <TrendingDown className="h-3 w-3" />
      {value}%
    </span>
  );
}

function SOSBadge({ sos, rosterId }: { sos: number | null; rosterId?: number }) {
  if (sos === null) return null;
  
  if (sos > 105) {
    return <Badge variant="destructive" className="text-xs" data-testid={`badge-sos-hard-${rosterId}`}>Hard</Badge>;
  }
  if (sos < 95) {
    return <Badge variant="default" className="text-xs bg-green-600 dark:bg-green-700" data-testid={`badge-sos-easy-${rosterId}`}>Easy</Badge>;
  }
  return <Badge variant="secondary" className="text-xs" data-testid={`badge-sos-avg-${rosterId}`}>Avg</Badge>;
}

function OddsBar({ value, color = "primary" }: { value: number; color?: string }) {
  const bgClass = color === "gold" ? "bg-yellow-500 dark:bg-yellow-600" : 
                  color === "silver" ? "bg-gray-400 dark:bg-gray-500" : 
                  color === "green" ? "bg-green-600 dark:bg-green-700" : "bg-primary";
  
  return (
    <div className="flex items-center gap-2">
      <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
        <div 
          className={`h-full ${bgClass} transition-all duration-500`}
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
      <span className="text-sm font-medium w-12 text-right">
        {value < 1 && value > 0 ? "<1%" : `${value}%`}
      </span>
    </div>
  );
}

export default function PlayoffProbabilities() {
  usePageMeta({ title: "Playoff Probabilities | LeaguePay", description: "Simulate playoff scenarios and see your odds of making the postseason." });
  const [, params] = useRoute("/leagues/:leagueId/probabilities");
  const { user } = useAuth();
  const { toast } = useToast();
  const leagueId = params?.leagueId;
  const [selectedTeam, setSelectedTeam] = useState<number | null>(null);
  const [whatIfActive, setWhatIfActive] = useState(false);
  const [lockedResults, setLockedResults] = useState<LockedResult[]>([]);
  const [whatIfMatchups, setWhatIfMatchups] = useState<WhatIfMatchup[]>([]);
  const [whatIfProbabilities, setWhatIfProbabilities] = useState<TeamProbability[]>([]);
  const [whatIfPlayoffSpots, setWhatIfPlayoffSpots] = useState<number>(6);

  const { data: leagueData } = useQuery<any>({
    queryKey: ["/api/leagues", leagueId],
    enabled: !!leagueId,
  });

  const { data, isLoading, error } = useQuery<SimulationResponse>({
    queryKey: ["/api/leagues", leagueId, "probabilities"],
    enabled: !!leagueId,
  });

  const runSimulation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/leagues/${leagueId}/simulate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "probabilities"] });
      toast({
        title: "Simulation Complete",
        description: "Playoff probabilities have been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Simulation Failed",
        description: error.message || "Could not run simulation",
        variant: "destructive",
      });
    },
  });

  const runWhatIf = useMutation({
    mutationFn: async (locked: LockedResult[]) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/simulate-whatif`, { lockedResults: locked });
      return res.json() as Promise<WhatIfResponse>;
    },
    onSuccess: (result) => {
      setWhatIfProbabilities(result.probabilities);
      setWhatIfMatchups(result.matchups);
      setWhatIfPlayoffSpots(result.playoffSpots);
    },
    onError: (error: any) => {
      toast({
        title: "What-If Failed",
        description: error.message || "Could not run what-if simulation",
        variant: "destructive",
      });
    },
  });

  const handleWhatIfToggle = useCallback(() => {
    if (!whatIfActive) {
      setWhatIfActive(true);
      setLockedResults([]);
      runWhatIf.mutate([]);
    } else {
      setWhatIfActive(false);
      setLockedResults([]);
      setWhatIfProbabilities([]);
      setWhatIfMatchups([]);
    }
  }, [whatIfActive]);

  const toggleMatchupResult = useCallback((matchup: WhatIfMatchup) => {
    setLockedResults(prev => {
      const existing = prev.find(
        lr => lr.week === matchup.week && 
        lr.team1RosterId === matchup.team1RosterId && 
        lr.team2RosterId === matchup.team2RosterId
      );
      
      let updated: LockedResult[];
      if (!existing) {
        updated = [...prev, {
          week: matchup.week,
          team1RosterId: matchup.team1RosterId,
          team2RosterId: matchup.team2RosterId,
          winnerId: matchup.team1RosterId,
        }];
      } else if (existing.winnerId === matchup.team1RosterId) {
        updated = prev.map(lr =>
          lr === existing ? { ...lr, winnerId: matchup.team2RosterId } : lr
        );
      } else {
        updated = prev.filter(lr => lr !== existing);
      }
      
      runWhatIf.mutate(updated);
      return updated;
    });
  }, []);

  const resetAllLocked = useCallback(() => {
    setLockedResults([]);
    runWhatIf.mutate([]);
  }, []);

  const simulation = data?.simulation;
  const baseProbabilities = data?.probabilities || [];
  const probabilities = whatIfActive && whatIfProbabilities.length > 0 ? whatIfProbabilities : baseProbabilities;
  
  const sortedProbabilities = [...probabilities].sort((a, b) => {
    if (a.wins !== b.wins) return b.wins - a.wins;
    return b.playoffOdds - a.playoffOdds;
  });

  const playoffSpots = whatIfActive ? whatIfPlayoffSpots : (simulation?.playoffSpots || 6);

  const matchupsByWeek = whatIfMatchups.reduce<Record<number, WhatIfMatchup[]>>((acc, m) => {
    if (!acc[m.week]) acc[m.week] = [];
    acc[m.week].push(m);
    return acc;
  }, {});

  const getLockedResult = (matchup: WhatIfMatchup): LockedResult | undefined => {
    return lockedResults.find(
      lr => lr.week === matchup.week && 
      lr.team1RosterId === matchup.team1RosterId && 
      lr.team2RosterId === matchup.team2RosterId
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b bg-card">
          <div className="container max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-10" />
              <Skeleton className="h-8 w-48" />
            </div>
            <ThemeToggle />
          </div>
        </header>
        <main className="container max-w-6xl mx-auto px-4 py-8">
          <div className="space-y-4">
            {Array(8).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b bg-card">
          <div className="container max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href={leagueId ? `/leagues/${leagueId}` : "/dashboard"}>
                <Button variant="ghost" size="icon" data-testid="button-back-error">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <h1 className="text-xl font-bold">Playoff Probability Machine</h1>
            </div>
            <ThemeToggle />
          </div>
        </header>
        <main className="container max-w-6xl mx-auto px-4 py-8">
          <Card className="text-center py-12" data-testid="card-error">
            <CardContent>
              <AlertCircle className="h-16 w-16 mx-auto text-destructive mb-4" />
              <h2 className="text-xl font-semibold mb-2">Error Loading Data</h2>
              <p className="text-muted-foreground mb-4">
                Could not load simulation data. Please try again.
              </p>
              <Button
                onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "probabilities"] })}
                data-testid="button-retry"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const selectedProbability = selectedTeam 
    ? probabilities.find(p => p.rosterId === selectedTeam) 
    : null;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card sticky top-0 z-10">
        <div className="container max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={leagueId ? `/leagues/${leagueId}` : "/dashboard"}>
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                Playoff Probability Machine
              </h1>
              {simulation && (
                <p className="text-sm text-muted-foreground">
                  Week {simulation.week} | Updated {formatDistanceToNow(new Date(simulation.runAt || new Date()))} ago
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
              <Button
                variant={whatIfActive ? "default" : "outline"}
                size="sm"
                onClick={handleWhatIfToggle}
                disabled={!simulation || runWhatIf.isPending}
                className={whatIfActive ? "toggle-elevate toggle-elevated" : "toggle-elevate"}
                data-testid="button-whatif-toggle"
                title={!simulation ? "Run a simulation first to use What-If mode" : undefined}
              >
                <FlaskConical className="h-4 w-4 mr-2" />
                What If?
              </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => runSimulation.mutate()}
              disabled={runSimulation.isPending}
              data-testid="button-run-simulation"
            >
              {runSimulation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Run Simulation
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container max-w-6xl mx-auto px-4 py-8">
        {!simulation ? (
          <Card className="text-center py-12">
            <CardContent>
              <Target className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <h2 className="text-xl font-semibold mb-2">No Simulation Data</h2>
              <p className="text-muted-foreground mb-4">
                Run a simulation to calculate playoff probabilities for this league.
              </p>
              <Button
                onClick={() => runSimulation.mutate()}
                disabled={runSimulation.isPending}
                data-testid="button-run-first-simulation"
              >
                {runSimulation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Zap className="h-4 w-4 mr-2" />
                )}
                Run First Simulation
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {whatIfActive && (
              <Card className="border-primary/30 bg-primary/5" data-testid="card-whatif-panel">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <FlaskConical className="h-5 w-5 text-primary" />
                      What-If Scenarios
                      {runWhatIf.isPending && (
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      )}
                    </div>
                    {lockedResults.length > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={resetAllLocked}
                        disabled={runWhatIf.isPending}
                        data-testid="button-reset-all-locked"
                      >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reset All ({lockedResults.length})
                      </Button>
                    )}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Click matchups to lock in results. Odds update in real-time.
                  </p>
                </CardHeader>
                <CardContent>
                  {Object.keys(matchupsByWeek).length === 0 && !runWhatIf.isPending && (
                    <p className="text-sm text-muted-foreground text-center py-4">No remaining matchups found.</p>
                  )}
                  <div className="space-y-4">
                    {Object.entries(matchupsByWeek)
                      .sort(([a], [b]) => Number(a) - Number(b))
                      .map(([week, matchups]) => (
                        <div key={week}>
                          <h4 className="text-xs font-medium text-muted-foreground mb-2">Week {week}</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {matchups.map((matchup) => {
                              const locked = getLockedResult(matchup);
                              const team1Wins = locked?.winnerId === matchup.team1RosterId;
                              const team2Wins = locked?.winnerId === matchup.team2RosterId;
                              
                              return (
                                <div
                                  key={`${matchup.week}-${matchup.team1RosterId}-${matchup.team2RosterId}`}
                                  className={`flex items-center rounded-md border cursor-pointer transition-colors ${
                                    locked
                                      ? "bg-primary/10 border-primary/30"
                                      : "hover-elevate"
                                  }`}
                                  onClick={() => toggleMatchupResult(matchup)}
                                  data-testid={`matchup-${matchup.week}-${matchup.team1RosterId}-${matchup.team2RosterId}`}
                                >
                                  <div className={`flex-1 px-3 py-2 text-sm truncate flex items-center gap-1 ${
                                    team1Wins ? "font-bold text-green-600 dark:text-green-400" : team2Wins ? "text-muted-foreground line-through" : ""
                                  }`}>
                                    {team1Wins && <Check className="h-3 w-3 shrink-0" />}
                                    {matchup.team1Name}
                                  </div>
                                  <div className="text-xs text-muted-foreground px-1">vs</div>
                                  <div className={`flex-1 px-3 py-2 text-sm truncate text-right flex items-center justify-end gap-1 ${
                                    team2Wins ? "font-bold text-green-600 dark:text-green-400" : team1Wins ? "text-muted-foreground line-through" : ""
                                  }`}>
                                    {matchup.team2Name}
                                    {team2Wins && <Check className="h-3 w-3 shrink-0" />}
                                  </div>
                                  {locked && (
                                    <div className="px-2">
                                      <Lock className="h-3 w-3 text-primary" />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-yellow-500" />
                      Playoff Probabilities
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid="button-methodology-info">
                            <HelpCircle className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>How Playoff Probabilities Work</DialogTitle>
                          </DialogHeader>
                          <div className="space-y-3 text-sm text-muted-foreground">
                            <p>We run 10,000 simulations of your remaining season. Each team gets a power rating based on 50% actual points per game + 50% projected points.</p>
                            <p>We use this to calculate win probability for each matchup. Tiebreakers are wins first, then total points scored.</p>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="button-share-odds"
                      onClick={() => {
                        const leagueName = leagueData?.league?.name || leagueData?.name || "My League";
                        const lines = sortedProbabilities.map((p, i) =>
                          `${i + 1}. ${p.teamName} - ${p.playoffOdds}% playoff / ${p.championshipOdds}% champ`
                        );
                        const text = `\u{1F3C8} ${leagueName} Playoff Odds\n${lines.join("\n")}`;
                        navigator.clipboard.writeText(text).then(() => {
                          toast({
                            title: "Odds copied!",
                            description: "Paste in your league chat",
                          });
                        });
                      }}
                    >
                      <Share2 className="h-4 w-4 mr-2" />
                      Share Odds
                    </Button>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-2 px-2">Rank</th>
                          <th className="text-left py-2 px-2">Team</th>
                          <th className="text-center py-2 px-2">Record</th>
                          <th className="text-left py-2 px-2">Playoff</th>
                          <th className="text-left py-2 px-2">Bye</th>
                          <th className="text-left py-2 px-2">#1 Seed</th>
                          <th className="text-left py-2 px-2">Champ</th>
                          <th className="text-center py-2 px-2">SOS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedProbabilities.map((prob, index) => {
                          const isPlayoffLine = index === playoffSpots - 1;
                          const isSelected = selectedTeam === prob.rosterId;
                          
                          return (
                            <>
                              <tr
                                key={prob.id}
                                className={`border-b cursor-pointer transition-colors hover-elevate ${
                                  isSelected ? "bg-primary/10" : ""
                                }`}
                                onClick={() => setSelectedTeam(prob.rosterId)}
                                data-testid={`row-team-${prob.rosterId}`}
                              >
                                <td className="py-3 px-2">
                                  <span className="font-medium text-muted-foreground">
                                    {index + 1}
                                  </span>
                                </td>
                                <td className="py-3 px-2">
                                  <div className="flex items-center gap-2">
                                    <Avatar className="h-8 w-8">
                                      <AvatarImage src={prob.avatarUrl || undefined} />
                                      <AvatarFallback>
                                        {prob.teamName?.charAt(0) || "T"}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="font-medium truncate max-w-[120px]">
                                      {prob.teamName}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <span className="font-mono">
                                    {prob.wins}-{prob.losses}
                                  </span>
                                </td>
                                <td className="py-3 px-2">
                                  <div className="space-y-1">
                                    <OddsBar value={prob.playoffOdds} />
                                    <OddsChange value={prob.playoffOddsChange} />
                                  </div>
                                </td>
                                <td className="py-3 px-2">
                                  <div className="space-y-1">
                                    <OddsBar value={prob.byeOdds} color="silver" />
                                    <OddsChange value={prob.byeOddsChange} />
                                  </div>
                                </td>
                                <td className="py-3 px-2">
                                  <div className="space-y-1">
                                    <OddsBar value={prob.firstSeedOdds} color="gold" />
                                    <OddsChange value={prob.firstSeedOddsChange} />
                                  </div>
                                </td>
                                <td className="py-3 px-2">
                                  <div className="space-y-1">
                                    <OddsBar value={prob.championshipOdds} color="green" />
                                    <OddsChange value={prob.championshipOddsChange} />
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-mono text-xs">
                                      {prob.strengthOfSchedule}
                                    </span>
                                    <SOSBadge sos={prob.strengthOfSchedule} rosterId={prob.rosterId} />
                                  </div>
                                </td>
                              </tr>
                              {isPlayoffLine && (
                                <tr key="playoff-line">
                                  <td colSpan={8} className="py-2">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                      <div className="flex-1 border-t border-dashed" />
                                      <span className="font-medium">PLAYOFF LINE</span>
                                      <div className="flex-1 border-t border-dashed" />
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-4">
                    SOS = Strength of Schedule (100 = average)
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              {selectedProbability ? (
                <TeamDetailCard probability={selectedProbability} />
              ) : (
                <Card>
                  <CardContent className="py-12 text-center">
                    <Target className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">
                      Select a team to view detailed breakdown
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
          </div>
        )}
      </main>
    </div>
  );
}

function TeamDetailCard({ probability }: { probability: TeamProbability }) {
  const remainingSchedule = probability.remainingSchedule as {
    week: number;
    opponentRosterId: number;
    opponentName: string;
    opponentPower: number;
    winProbability: number;
  }[] || [];
  
  const scenarios = probability.scenarios as {
    type: 'clinched' | 'eliminated' | 'control_destiny' | 'need_help';
    description: string;
  }[] || [];
  
  const seedDistribution = probability.seedDistribution as number[] || [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-3">
            <Avatar className="h-12 w-12">
              <AvatarImage src={probability.avatarUrl || undefined} />
              <AvatarFallback>{probability.teamName?.charAt(0) || "T"}</AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-lg">{probability.teamName}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {probability.wins}-{probability.losses} | Power: {Math.round((probability.powerRating || 0) / 10)}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-primary">{probability.playoffOdds}%</div>
              <div className="text-xs text-muted-foreground">Playoffs</div>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-yellow-500">{probability.championshipOdds}%</div>
              <div className="text-xs text-muted-foreground">Championship</div>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium flex items-center gap-2">
              <Zap className="h-4 w-4" />
              Magic Numbers
            </h4>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {probability.magicNumber !== null && (
                <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-2">
                  <div className="font-bold text-green-500">{probability.magicNumber}</div>
                  <div className="text-xs text-muted-foreground">to clinch</div>
                </div>
              )}
              {probability.eliminationNumber !== null && probability.eliminationNumber > 0 && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-2">
                  <div className="font-bold text-red-500">{probability.eliminationNumber}</div>
                  <div className="text-xs text-muted-foreground">to eliminate</div>
                </div>
              )}
            </div>
          </div>

          {scenarios.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                Key Scenarios
              </h4>
              <div className="space-y-1">
                {scenarios.map((scenario, i) => (
                  <div
                    key={i}
                    className={`text-xs p-2 rounded-lg ${
                      scenario.type === 'clinched' ? 'bg-green-500/10 text-green-500' :
                      scenario.type === 'eliminated' ? 'bg-red-500/10 text-red-500' :
                      scenario.type === 'control_destiny' ? 'bg-blue-500/10 text-blue-500' :
                      'bg-yellow-500/10 text-yellow-500'
                    }`}
                  >
                    {scenario.description}
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {remainingSchedule.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Remaining Schedule
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {remainingSchedule.map((match, i) => (
                <div 
                  key={i} 
                  className="flex items-center justify-between py-2 border-b last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-12">Wk {match.week}</span>
                    <span className="text-sm">{match.opponentName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono">{match.winProbability}%</span>
                    <SOSBadge sos={match.opponentPower > 1050 ? 110 : match.opponentPower < 950 ? 90 : 100} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Strength of Schedule</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono">{probability.strengthOfSchedule}</span>
                  <SOSBadge sos={probability.strengthOfSchedule} rosterId={probability.rosterId} />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {seedDistribution.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Medal className="h-4 w-4" />
              Seed Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {seedDistribution.slice(0, 6).map((pct, i) => (
                <div key={i} className="flex items-center gap-2" title={`${pct}% chance of #${i + 1} seed`}>
                  <span className="text-xs text-muted-foreground w-8">#{i + 1}</span>
                  <div className="flex-1 h-4 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        i === 0 ? 'bg-yellow-500' :
                        i === 1 ? 'bg-gray-400' :
                        i === 2 ? 'bg-amber-600' :
                        'bg-primary/60'
                      }`}
                      style={{ width: `${pct}%` }}
                      title={`${pct}% chance of #${i + 1} seed`}
                    />
                  </div>
                  <span className="text-xs font-mono w-10 text-right">{pct}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
