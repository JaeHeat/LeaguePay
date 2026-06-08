import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import confetti from "canvas-confetti";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link, useSearch } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { ArrowLeft, Trophy, Dice6, Flag, Calculator, Play, Settings, CheckCircle, Users, Crown, Loader2, ShieldCheck, ChevronDown, Share2, Copy, ChevronRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";

type LotteryMethod = "weighted_lottery" | "pure_rng" | "animated_race" | "max_pf_anti_tank";
type RoundFormat = "linear" | "snake" | "third_round_reversal";
type RaceSpeed = "normal" | "fast" | "faster" | "fastest";

interface DraftLottery {
  id: string;
  leagueId: string;
  season: number;
  method: LotteryMethod;
  roundFormat: RoundFormat;
  totalRounds: number;
  status: "pending" | "completed";
  settings?: {
    balls?: { teamId: string; count: number }[];
    luck?: { teamId: string; value: number }[];
    speed?: RaceSpeed;
    participants?: string[];
  };

  seed?: string;
  results?: {
    pick: number;
    round: number;
    pickInRound: number;
    originalOwnerId: string;
    currentOwnerId: string;
    teamName: string;
    reason: string;
    odds?: number;
  }[];
  raceReplay?: {
    runners: { teamId: string; teamName: string; avatar: string | null; luck: number }[];
    config: { minYards: number; maxYards: number; speed: string; fieldLength: number };
    turns: { turnNumber: number; results: { teamId: string; yards: number; position: number; finished: boolean }[] }[];
    finalOrder: string[];
  };
  executedAt?: string;
}

interface DraftPick {
  id: string;
  round: number;
  pickInRound: number;
  overallPick: number;
  originalOwnerId: string;
  currentOwnerId: string;
  teamName: string;
  reason: string;
  wasTradedAway: boolean;
}

interface Member {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

interface League {
  id: string;
  name: string;
  leagueType: string;
  season: string;
  commissionerId: string;
}

const METHOD_INFO: Record<LotteryMethod, { name: string; description: string; icon: typeof Trophy }> = {
  weighted_lottery: {
    name: "Weighted Lottery (NBA Style)",
    description: "Teams with worse records get more balls in the lottery drum. Like the NBA draft lottery.",
    icon: Trophy,
  },
  pure_rng: {
    name: "Pure Random",
    description: "Every team has an equal chance. Simple and fair randomization.",
    icon: Dice6,
  },
  animated_race: {
    name: "Animated Race",
    description: "Teams race to the finish line! Luck modifiers can give advantages. Creates a shareable replay.",
    icon: Flag,
  },
  max_pf_anti_tank: {
    name: "Max Points For (Anti-Tank)",
    description: "Deterministic order based on Max Points For. Rewards good roster management, not losing.",
    icon: Calculator,
  },
};

const ROUND_FORMAT_INFO: Record<RoundFormat, string> = {
  linear: "Same order every round",
  snake: "Order reverses each round",
  third_round_reversal: "Snake format with 3rd round reversal",
};

const SPEED_OPTIONS: { value: RaceSpeed; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "fast", label: "Fast" },
  { value: "faster", label: "Faster" },
  { value: "fastest", label: "Fastest" },
];

const DEFAULT_BALLS = [25, 20, 15, 12, 8, 5, 4, 3, 3, 2, 2, 1];

interface SharedLotteryResult {
  shareCode: string;
  leagueId: string | null;
  leagueName: string | null;
  method: string | null;
  season: string | null;
  results: DraftLottery["results"];
  timestamp: string;
}

export default function DraftLotteryPage() {
  usePageMeta({ title: "Draft Lottery | LeaguePay", description: "Run a fair and transparent draft order lottery for your fantasy league." });
  const { leagueId } = useParams<{ leagueId: string }>();
  const { toast } = useToast();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);
  const resultsShareCode = searchParams.get("results");

  const { data: sharedResults, isLoading: sharedLoading } = useQuery<SharedLotteryResult>({
    queryKey: ["/api/lottery-results", resultsShareCode],
    enabled: !!resultsShareCode,
  });

  const { data: myLeagues } = useQuery<League[]>({
    queryKey: ["/api/leagues"],
    enabled: !!user && !leagueId,
  });

  if (resultsShareCode) {
    return <SharedResultsView shareCode={resultsShareCode} data={sharedResults} isLoading={sharedLoading} />;
  }

  if (!leagueId && !user) {
    return (
      <div className="container max-w-2xl py-12 space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back-home">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-page-title">Draft Lottery</h1>
            <p className="text-muted-foreground">Run a fair and transparent draft order lottery</p>
          </div>
        </div>
        <Card data-testid="card-guest-lottery">
          <CardContent className="py-14 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
              <Dice6 className="w-8 h-8 text-primary" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-semibold">Sign In to Run a Lottery</h2>
              <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                Create a free account or sign in to run a draft lottery for your leagues. Takes less than a minute.
              </p>
            </div>
            <div className="flex gap-2 justify-center flex-wrap pt-2">
              <Link href="/auth?mode=register">
                <Button data-testid="button-create-account">Create Free Account</Button>
              </Link>
              <Link href="/auth">
                <Button variant="outline" data-testid="button-sign-in">Sign In</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!leagueId && user) {
    return (
      <div className="container max-w-2xl py-12 space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-page-title">Draft Lottery</h1>
            <p className="text-muted-foreground">Select a league to run the lottery</p>
          </div>
        </div>
        <Card data-testid="card-league-selector">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Dice6 className="h-5 w-5 text-primary" />
              Select Your League
            </CardTitle>
            <CardDescription>Choose which league to run the draft lottery for.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!myLeagues ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))
            ) : myLeagues.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p>No leagues found. Create or join a league first.</p>
                <Link href="/create-league">
                  <Button className="mt-4" data-testid="button-create-league">Create a League</Button>
                </Link>
              </div>
            ) : (
              myLeagues.map((league: any) => (
                <button
                  key={league.id}
                  className="w-full flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors text-left"
                  onClick={() => setLocation(`/leagues/${league.id}/draft-lottery`)}
                  data-testid={`button-select-league-${league.id}`}
                >
                  <Trophy className="h-5 w-5 text-primary flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{league.name}</div>
                    <div className="text-xs text-muted-foreground">{league.season} Season</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return <DraftLotterySetup leagueId={leagueId} />;
}

function DraftLotterySetup({ leagueId }: { leagueId?: string }) {
  const { toast } = useToast();
  
  const [selectedMethod, setSelectedMethod] = useState<LotteryMethod>("weighted_lottery");
  const [roundFormat, setRoundFormat] = useState<RoundFormat>("snake");
  const [totalRounds, setTotalRounds] = useState(4);
  const [raceSpeed, setRaceSpeed] = useState<RaceSpeed>("normal");
  const [showSetup, setShowSetup] = useState(false);
  const [luckModifiers, setLuckModifiers] = useState<Record<string, number>>({});
  const [ballCounts, setBallCounts] = useState<Record<string, number>>({});
  
  const { data: league } = useQuery<League>({
    queryKey: ["/api/leagues", leagueId],
    enabled: !!leagueId,
  });
  
  const { data: members } = useQuery<Member[]>({
    queryKey: ["/api/leagues", leagueId, "members"],
    enabled: !!leagueId,
  });
  
  const { data: lotteries, isLoading: lotteriesLoading } = useQuery<DraftLottery[]>({
    queryKey: ["/api/leagues", leagueId, "lotteries"],
    enabled: !!leagueId,
  });
  
  const currentSeason = parseInt(league?.season || new Date().getFullYear().toString());
  const existingLottery = lotteries?.find(l => l.season === currentSeason);
  
  const createLotteryMutation = useMutation({
    mutationFn: async (data: { 
      season: number; 
      method: LotteryMethod; 
      roundFormat: RoundFormat;
      totalRounds: number;
      settings?: any;
    }) => {
      return apiRequest("POST", `/api/leagues/${leagueId}/lotteries`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "lotteries"] });
      toast({ title: "Lottery created", description: "You can now run the lottery when ready." });
      setShowSetup(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });
  
  const runLotteryMutation = useMutation({
    mutationFn: async (lotteryId: string) => {
      return apiRequest("POST", `/api/leagues/${leagueId}/lotteries/${lotteryId}/run`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "lotteries"] });
      toast({ title: "Lottery complete!", description: "The draft order has been determined." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });
  
  const handleCreateLottery = () => {
    const settings: any = {};
    
    if (selectedMethod === "weighted_lottery" && Object.keys(ballCounts).length > 0) {
      settings.balls = Object.entries(ballCounts).map(([teamId, count]) => ({ teamId, count }));
    }
    
    if (selectedMethod === "animated_race") {
      settings.speed = raceSpeed;
      if (Object.keys(luckModifiers).length > 0) {
        settings.luck = Object.entries(luckModifiers).map(([teamId, value]) => ({ teamId, value }));
      }
    }
    
    createLotteryMutation.mutate({
      season: currentSeason,
      method: selectedMethod,
      roundFormat,
      totalRounds,
      settings: Object.keys(settings).length > 0 ? settings : undefined,
    });
  };
  
  if (lotteriesLoading) {
    return (
      <div className="container max-w-4xl py-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-9 w-9 rounded-md" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>

        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-4">
            <Skeleton className="h-12 w-12 rounded-md" />
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-10 w-48 mt-2" />
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="container max-w-4xl py-6 space-y-6">
      <div className="flex items-center gap-4">
        <Link href={`/leagues/${leagueId}`}>
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">Draft Lottery</h1>
          <p className="text-muted-foreground">{league?.name} - {currentSeason} Season</p>
        </div>
      </div>
      
      {existingLottery ? (
        <LotteryDisplay 
          lottery={existingLottery} 
          members={members || []}
          onRun={() => runLotteryMutation.mutate(existingLottery.id)}
          isRunning={runLotteryMutation.isPending}
          leagueId={leagueId}
          leagueName={league?.name}
        />
      ) : showSetup ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Configure Draft Lottery
            </CardTitle>
            <CardDescription>
              Choose a lottery method and customize settings for the {currentSeason} rookie draft.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <Label>Lottery Method</Label>
              <div className="grid gap-3">
                {(Object.keys(METHOD_INFO) as LotteryMethod[]).map((method) => {
                  const info = METHOD_INFO[method];
                  const Icon = info.icon;
                  return (
                    <Card 
                      key={method}
                      className={`cursor-pointer transition-colors hover-elevate ${
                        selectedMethod === method ? "border-primary bg-primary/5" : ""
                      }`}
                      onClick={() => setSelectedMethod(method)}
                      data-testid={`card-method-${method}`}
                    >
                      <CardContent className="flex items-start gap-4 p-4">
                        <div className={`p-2 rounded-md ${selectedMethod === method ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1">
                          <div className="font-medium">{info.name}</div>
                          <div className="text-sm text-muted-foreground">{info.description}</div>
                        </div>
                        {selectedMethod === method && (
                          <CheckCircle className="h-5 w-5 text-primary" />
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
            
            <Separator />
            
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Round Format</Label>
                <Select value={roundFormat} onValueChange={(v) => setRoundFormat(v as RoundFormat)}>
                  <SelectTrigger data-testid="select-round-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ROUND_FORMAT_INFO) as RoundFormat[]).map((format) => (
                      <SelectItem key={format} value={format}>
                        {format.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{ROUND_FORMAT_INFO[roundFormat]}</p>
              </div>
              
              <div className="space-y-2">
                <Label>Total Rounds</Label>
                <Select value={totalRounds.toString()} onValueChange={(v) => setTotalRounds(parseInt(v))}>
                  <SelectTrigger data-testid="select-total-rounds">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <SelectItem key={n} value={n.toString()}>{n} Round{n !== 1 ? "s" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            {selectedMethod === "animated_race" && (
              <>
                <Separator />
                <div className="space-y-4">
                  <Label>Race Settings</Label>
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Race Speed</Label>
                    <Select value={raceSpeed} onValueChange={(v) => setRaceSpeed(v as RaceSpeed)}>
                      <SelectTrigger data-testid="select-race-speed">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SPEED_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label className="text-sm text-muted-foreground">Luck Modifiers (Optional)</Label>
                    <p className="text-xs text-muted-foreground">Give teams a slight edge based on standings.</p>
                    <div className="grid gap-2 max-h-48 overflow-y-auto">
                      {members?.map((member) => (
                        <div key={member.id} className="flex items-center gap-3">
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={member.avatarUrl || undefined} />
                            <AvatarFallback>{member.displayName[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-sm flex-1 truncate">{member.displayName}</span>
                          <div className="w-32 flex items-center gap-2">
                            <Slider
                              value={[luckModifiers[member.id] || 0]}
                              onValueChange={([v]) => setLuckModifiers(prev => ({ ...prev, [member.id]: v }))}
                              min={-3}
                              max={3}
                              step={1}
                              className="flex-1"
                            />
                            <span className="text-xs w-6 text-center">
                              {luckModifiers[member.id] > 0 ? "+" : ""}{luckModifiers[member.id] || 0}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
            
            {selectedMethod === "weighted_lottery" && (
              <>
                <Separator />
                <div className="space-y-4">
                  <Label>Ball Distribution</Label>
                  <p className="text-xs text-muted-foreground">
                    Assign lottery balls to each team. More balls = better odds.
                  </p>
                  <div className="grid gap-2 max-h-64 overflow-y-auto">
                    {members?.map((member, idx) => (
                      <div key={member.id} className="flex items-center gap-3">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={member.avatarUrl || undefined} />
                          <AvatarFallback>{member.displayName[0]}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm flex-1 truncate">{member.displayName}</span>
                        <Input
                          type="number"
                          min={1}
                          max={50}
                          className="w-20"
                          value={ballCounts[member.id] || DEFAULT_BALLS[idx] || 1}
                          onChange={(e) => setBallCounts(prev => ({ ...prev, [member.id]: parseInt(e.target.value) || 1 }))}
                          data-testid={`input-balls-${member.id}`}
                        />
                        <span className="text-xs text-muted-foreground">balls</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
            
            <div className="flex gap-3 pt-4">
              <Button variant="outline" onClick={() => setShowSetup(false)} data-testid="button-cancel">
                Cancel
              </Button>
              <Button 
                onClick={handleCreateLottery}
                disabled={createLotteryMutation.isPending}
                data-testid="button-create-lottery"
              >
                {createLotteryMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Create Lottery
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Trophy className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">No Lottery Set Up</h2>
            <p className="text-muted-foreground mb-6 max-w-md">
              Create a draft lottery for the {currentSeason} rookie draft. 
              Choose from multiple lottery methods to determine draft order.
            </p>
            <Button onClick={() => setShowSetup(true)} data-testid="button-setup-lottery">
              <Settings className="h-4 w-4 mr-2" />
              Set Up Draft Lottery
            </Button>
          </CardContent>
        </Card>
      )}
      
      {lotteries && lotteries.length > 0 && !existingLottery && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Past Lotteries</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {lotteries.map((lottery) => (
                <div key={lottery.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-md">
                  <div>
                    <span className="font-medium">{lottery.season} Season</span>
                    <span className="text-muted-foreground ml-2">
                      - {METHOD_INFO[lottery.method].name}
                    </span>
                  </div>
                  <Badge variant={lottery.status === "completed" ? "default" : "secondary"}>
                    {lottery.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function generateHashFromTimestamp(timestamp?: string): string {
  const str = timestamp || new Date().toISOString();
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, "0").toUpperCase();
}

function LotteryDisplay({ 
  lottery, 
  members, 
  onRun, 
  isRunning,
  leagueId,
  leagueName,
}: { 
  lottery: DraftLottery; 
  members: Member[];
  onRun: () => void;
  isRunning: boolean;
  leagueId?: string;
  leagueName?: string;
}) {
  const { toast } = useToast();
  const info = METHOD_INFO[lottery.method];
  const Icon = info.icon;
  const memberMap = new Map(members.map(m => [m.id, m]));
  
  const isWeightedLottery = lottery.method === "weighted_lottery";
  const totalResults = lottery.results?.length || 0;
  const [revealedCount, setRevealedCount] = useState(
    lottery.status === "completed" && isWeightedLottery ? 0 : totalResults
  );
  const [isRevealing, setIsRevealing] = useState(false);
  const [fairnessOpen, setFairnessOpen] = useState(false);
  const hasStartedReveal = useRef(false);

  const shareResultsMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/lottery-results", {
        leagueId: leagueId || lottery.leagueId,
        leagueName: leagueName || null,
        method: lottery.method,
        season: lottery.season,
        results: lottery.results,
      });
      return res.json();
    },
    onSuccess: (data: { shareCode: string }) => {
      const url = `${window.location.origin}/draft-lottery?results=${data.shareCode}`;
      navigator.clipboard.writeText(url).then(() => {
        toast({ title: "Results link copied!", description: "Share this link so others can view the lottery results." });
      }).catch(() => {
        toast({ title: "Share link generated", description: url });
      });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (
      lottery.status === "completed" &&
      isWeightedLottery &&
      totalResults > 0 &&
      !hasStartedReveal.current
    ) {
      hasStartedReveal.current = true;
      setIsRevealing(true);
      setRevealedCount(0);

      const interval = setInterval(() => {
        setRevealedCount(prev => {
          const next = prev + 1;
          if (next >= totalResults) {
            clearInterval(interval);
            setIsRevealing(false);
            return totalResults;
          }
          return next;
        });
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [lottery.status, isWeightedLottery, totalResults]);

  const revealComplete = revealedCount >= totalResults;

  const visibleResults = isWeightedLottery && lottery.results
    ? [...lottery.results].reverse().slice(0, revealedCount).reverse()
    : lottery.results || [];

  const seedDisplay = lottery.seed || generateHashFromTimestamp(lottery.executedAt);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-primary text-primary-foreground">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>{info.name}</CardTitle>
                <CardDescription>{lottery.season} Season Draft Lottery</CardDescription>
              </div>
            </div>
            <Badge 
              variant={lottery.status === "completed" ? "default" : "secondary"}
              data-testid="badge-lottery-status"
            >
              {lottery.status === "completed" ? "Completed" : "Pending"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <span>Format: {lottery.roundFormat.replace(/_/g, " ")}</span>
            <span>Rounds: {lottery.totalRounds}</span>
          </div>
          
          {lottery.status === "pending" && (
            <div className="mt-6">
              <Button 
                size="lg" 
                onClick={onRun} 
                disabled={isRunning}
                className="w-full"
                data-testid="button-run-lottery"
              >
                {isRunning ? (
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <Play className="h-5 w-5 mr-2" />
                )}
                Run Lottery
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      
      {lottery.status === "completed" && lottery.results && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-yellow-500" />
              Draft Order Results
            </CardTitle>
            {isWeightedLottery && isRevealing && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span data-testid="text-revealing-picks">Revealing picks... ({revealedCount} / {totalResults})</span>
                </div>
                <Progress value={(revealedCount / totalResults) * 100} className="h-2" data-testid="progress-reveal" />
              </div>
            )}
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {visibleResults.map((result, idx) => {
                const member = memberMap.get(result.originalOwnerId);
                const actualIdx = lottery.results!.indexOf(result);
                return (
                  <div 
                    key={result.pick} 
                    className={`flex items-center gap-4 p-3 bg-muted/50 rounded-md transition-all duration-300 ${
                      isWeightedLottery && !revealComplete ? "animate-in fade-in slide-in-from-bottom-2" : ""
                    }`}
                    data-testid={`result-pick-${result.pick}`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                      actualIdx === 0 ? "bg-yellow-500 text-yellow-950" :
                      actualIdx === 1 ? "bg-gray-300 text-gray-800" :
                      actualIdx === 2 ? "bg-amber-600 text-amber-50" :
                      "bg-muted-foreground/20"
                    }`}>
                      {result.pick}
                    </div>
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={member?.avatarUrl || undefined} />
                      <AvatarFallback>{result.teamName[0]}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <div className="font-medium">{result.teamName}</div>
                      <div className="text-xs text-muted-foreground">{result.reason}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            {revealComplete && (
              <div className="mt-4 flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => shareResultsMutation.mutate()}
                  disabled={shareResultsMutation.isPending}
                  data-testid="button-share-results"
                >
                  {shareResultsMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Share2 className="h-4 w-4 mr-2" />
                  )}
                  Share Results
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {lottery.status === "completed" && lottery.results && revealComplete && (
        <Card>
          <Collapsible open={fairnessOpen} onOpenChange={setFairnessOpen}>
            <CollapsibleTrigger asChild>
              <CardHeader className="cursor-pointer">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="h-5 w-5 text-green-600 dark:text-green-400" />
                    Fairness Proof
                  </CardTitle>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${fairnessOpen ? "rotate-180" : ""}`} />
                </div>
              </CardHeader>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="pt-0">
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-md">
                    <ShieldCheck className="h-5 w-5 text-green-600 dark:text-green-400 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium" data-testid="text-lottery-seed">
                        Lottery Seed: <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">{seedDisplay}</code>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {lottery.seed
                          ? "This seed was generated server-side before results were calculated."
                          : "This hash was derived from the lottery execution timestamp."}
                      </p>
                    </div>
                  </div>
                  {lottery.executedAt && (
                    <p className="text-xs text-muted-foreground">
                      Executed: {new Date(lottery.executedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </CardContent>
            </CollapsibleContent>
          </Collapsible>
        </Card>
      )}
      
      {lottery.method === "animated_race" && lottery.raceReplay && lottery.status === "completed" && (
        <RaceReplayViewer replay={lottery.raceReplay} />
      )}
    </div>
  );
}

const RUNNER_COLORS = [
  "#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899",
  "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#a855f7",
];

const YARD_LABELS = ["G", "10", "20", "30", "40", "50", "40", "30", "20", "10", "G"];

function RaceReplayViewer({ replay }: { replay: NonNullable<DraftLottery["raceReplay"]> }) {
  const [currentTurn, setCurrentTurn] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [commentary, setCommentary] = useState("🏈 Hit Play to start the race!");
  const [speed, setSpeed] = useState<RaceSpeed>((replay.config.speed as RaceSpeed) || "normal");
  const [isComplete, setIsComplete] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const confettiFiredRef = useRef(false);

  const FIELD_LENGTH = replay.config.fieldLength || 100;

  const speedMs: Record<RaceSpeed, number> = { normal: 650, fast: 450, faster: 300, fastest: 175 };

  // Pre-compute per-turn events for commentary
  const turnEvents = useMemo(() => {
    const avg = (replay.config.minYards + replay.config.maxYards) / 2;
    const events: Record<number, string> = {};
    let firstFinisherTurn = -1;

    for (let t = 0; t < replay.turns.length; t++) {
      const turn = replay.turns[t];
      const prevTurn = t > 0 ? replay.turns[t - 1] : null;

      // First turn
      if (t === 0) { events[t] = "🏈 AND THEY'RE OFF!"; continue; }

      // New finishers
      const newFinishers = turn.results.filter(r => {
        const prev = prevTurn?.results.find(p => p.teamId === r.teamId);
        return r.finished && !prev?.finished;
      });
      if (newFinishers.length > 0) {
        const runner = replay.runners.find(r => r.teamId === newFinishers[0].teamId);
        if (firstFinisherTurn === -1) {
          firstFinisherTurn = t;
          events[t] = `🏆 ${runner?.teamName?.split(" ")[0] ?? "Someone"} CROSSES FIRST!`;
          continue;
        } else if (newFinishers.length === replay.runners.length - t + firstFinisherTurn) {
          events[t] = `🏁 ${runner?.teamName?.split(" ")[0] ?? "Last team"} finishes the race!`;
          continue;
        }
      }

      // Speed boost (top gainer this turn, well above average)
      const active = turn.results.filter(r => !r.finished);
      if (active.length === 0) continue;
      const topGainer = active.reduce((mx, r) => r.yards > mx.yards ? r : mx, active[0]);
      const bottomGainer = active.reduce((mn, r) => r.yards < mn.yards ? r : mn, active[0]);

      if (topGainer.yards > avg * 1.55) {
        const runner = replay.runners.find(r => r.teamId === topGainer.teamId);
        const bursts = ["BURSTS ahead!", "goes FULL SPEED!", "hits the jets! ⚡"];
        events[t] = `⚡ ${runner?.teamName?.split(" ")[0] ?? "Someone"} ${bursts[t % bursts.length]}`;
        continue;
      }

      if (bottomGainer.yards < avg * 0.4) {
        const runner = replay.runners.find(r => r.teamId === bottomGainer.teamId);
        const hits = ["gets ROCKED!", "takes a BIG HIT! 💥", "loses ground!"];
        events[t] = `💥 Oh no! ${runner?.teamName?.split(" ")[0] ?? "Someone"} ${hits[t % hits.length]}`;
        continue;
      }

      // Photo finish check (two runners within 3 yards near finish)
      const nearFinish = turn.results.filter(r => r.position > FIELD_LENGTH * 0.82 && !r.finished);
      if (nearFinish.length >= 2) {
        const sorted = [...nearFinish].sort((a, b) => b.position - a.position);
        if (sorted[0].position - sorted[1].position < 4) {
          events[t] = "📸 TOO CLOSE TO CALL! Neck and neck!";
          continue;
        }
      }

      // Generic leader shoutout every 4 turns
      if (t % 4 === 0 && active.length > 0) {
        const leader = turn.results.reduce((mx, r) => r.position > mx.position ? r : mx, turn.results[0]);
        const runner = replay.runners.find(r => r.teamId === leader.teamId);
        const quips = [
          `${runner?.teamName?.split(" ")[0] ?? "The leader"} setting the pace!`,
          `${runner?.teamName?.split(" ")[0] ?? "The leader"} out front — can anyone catch them?`,
          `${runner?.teamName?.split(" ")[0] ?? "The leader"} looking strong!`,
        ];
        events[t] = quips[Math.floor(t / 4) % quips.length];
      }
    }
    return events;
  }, [replay, FIELD_LENGTH]);

  // Current positions at the given turn
  const positions = useMemo(() => {
    if (currentTurn < 0) {
      return replay.runners.map(r => ({ ...r, position: 0, finished: false, yards: 0 }));
    }
    const turnData = replay.turns[currentTurn];
    if (!turnData) return replay.runners.map(r => ({ ...r, position: 0, finished: false, yards: 0 }));
    return replay.runners.map(r => {
      const res = turnData.results.find(res => res.teamId === r.teamId);
      return { ...r, position: res?.position ?? 0, finished: res?.finished ?? false, yards: res?.yards ?? 0 };
    });
  }, [currentTurn, replay]);

  // Leaderboard sorted by position desc
  const leaderboard = useMemo(
    () => [...positions].sort((a, b) => b.position - a.position),
    [positions]
  );

  // Final podium order
  const finalOrder = replay.finalOrder.map((id, idx) => ({
    teamId: id,
    teamName: replay.runners.find(r => r.teamId === id)?.teamName ?? "Unknown",
    avatar: replay.runners.find(r => r.teamId === id)?.avatar ?? null,
    pick: idx + 1,
    color: RUNNER_COLORS[replay.runners.findIndex(r => r.teamId === id) % RUNNER_COLORS.length],
  }));

  const stopRace = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const playRace = useCallback(() => {
    stopRace();
    setCurrentTurn(-1);
    setIsComplete(false);
    confettiFiredRef.current = false;
    setCommentary("🏈 AND THEY'RE OFF!");
    setIsPlaying(true);

    let turn = 0;
    intervalRef.current = setInterval(() => {
      if (turn >= replay.turns.length) {
        setIsPlaying(false);
        setIsComplete(true);
        setCommentary("🏁 Race complete! Check the final standings below.");
        stopRace();
        return;
      }

      setCurrentTurn(turn);

      // Commentary
      if (turnEvents[turn]) setCommentary(turnEvents[turn]);

      // Confetti on first finisher
      if (!confettiFiredRef.current) {
        const turnData = replay.turns[turn];
        const hasFinisher = turnData.results.some(r => r.finished);
        if (hasFinisher) {
          confettiFiredRef.current = true;
          confetti({ particleCount: 200, spread: 80, origin: { x: 0.85, y: 0.55 }, colors: ["#22c55e", "#ffffff", "#fbbf24", "#3b82f6"] });
        }
      }

      turn++;
    }, speedMs[speed]);
  }, [replay, speed, turnEvents, stopRace]);

  useEffect(() => () => stopRace(), [stopRace]);

  const progress = currentTurn < 0 ? 0 : ((currentTurn + 1) / replay.turns.length) * 100;

  return (
    <Card className="overflow-hidden" data-testid="card-race-replay">
      {/* Header */}
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-green-500" />
            Race Replay
          </CardTitle>
          <div className="flex items-center gap-2">
            <Select value={speed} onValueChange={(v) => setSpeed(v as RaceSpeed)} disabled={isPlaying}>
              <SelectTrigger className="w-28 h-8 text-xs" data-testid="select-race-speed-replay">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SPEED_OPTIONS.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              onClick={playRace}
              disabled={isPlaying}
              data-testid="button-replay-race"
            >
              {isPlaying
                ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Racing...</>
                : <><Play className="h-4 w-4 mr-1" />{currentTurn < 0 ? "Play Race" : "Replay"}</>
              }
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {/* Commentary banner */}
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-center gap-2 min-h-[40px]">
          {isPlaying && (
            <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
          )}
          <span className="text-sm font-semibold text-center">{commentary}</span>
        </div>

        {/* Field + Leaderboard */}
        <div className="flex">
          {/* Football Field */}
          <div className="flex-1 min-w-0 overflow-hidden">
            {/* Top yard markers */}
            <div className="bg-green-950 flex border-b border-green-800">
              {YARD_LABELS.map((label, i) => (
                <div key={i} className="flex-1 text-center text-xs font-bold text-green-400 py-1 leading-none">
                  {label}
                </div>
              ))}
            </div>

            {/* Race lanes */}
            <div
              className="bg-green-800 relative"
              style={{ minHeight: `${Math.max(replay.runners.length * 38, 160)}px` }}
            >
              {/* Vertical yard lines */}
              {[10, 20, 30, 40, 50, 60, 70, 80, 90].map(pct => (
                <div
                  key={pct}
                  className="absolute top-0 bottom-0 border-l border-white/15 pointer-events-none"
                  style={{ left: `${pct}%` }}
                />
              ))}

              {/* End zones */}
              <div className="absolute inset-y-0 left-0 w-[5%] bg-green-950/50 border-r border-white/20 pointer-events-none" />
              <div className="absolute inset-y-0 right-0 w-[5%] bg-green-950/50 border-l border-white/20 pointer-events-none" />

              {/* Finish line + flag */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white/80 pointer-events-none"
                style={{ right: "5%", zIndex: 8 }}
              >
                <span className="absolute -top-1 left-1 text-base leading-none select-none">🏁</span>
              </div>

              {/* Lane dividers */}
              {replay.runners.map((_, idx) => idx > 0 && (
                <div
                  key={idx}
                  className="absolute left-0 right-0 border-t border-white/5 pointer-events-none"
                  style={{ top: `${(idx / replay.runners.length) * 100}%` }}
                />
              ))}

              {/* Runners */}
              {replay.runners.map((runner, idx) => {
                const pos = positions.find(p => p.teamId === runner.teamId);
                const rawPct = pos ? (pos.position / FIELD_LENGTH) * 90 + 2 : 2;
                const xPct = Math.min(rawPct, 93.5);
                const color = RUNNER_COLORS[idx % RUNNER_COLORS.length];
                const laneTopPct = ((idx + 0.15) / replay.runners.length) * 100;
                const laneHeightPct = (0.7 / replay.runners.length) * 100;

                return (
                  <div
                    key={runner.teamId}
                    className="absolute flex items-center"
                    style={{
                      top: `${laneTopPct}%`,
                      height: `${laneHeightPct}%`,
                      left: `${xPct}%`,
                      transition: isPlaying ? `left ${speedMs[speed] * 0.8}ms cubic-bezier(0.25, 0.46, 0.45, 0.94)` : "none",
                      zIndex: 5,
                    }}
                    data-testid={`runner-${runner.teamId}`}
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold shadow-lg border-2 border-white/40 overflow-hidden shrink-0"
                      style={{ backgroundColor: color, fontSize: "11px" }}
                      title={runner.teamName}
                    >
                      {runner.avatar
                        ? <img src={runner.avatar} className="w-full h-full object-cover" alt={runner.teamName} />
                        : runner.teamName.charAt(0).toUpperCase()
                      }
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom yard markers */}
            <div className="bg-green-950 flex border-t border-green-800">
              {YARD_LABELS.map((label, i) => (
                <div key={i} className="flex-1 text-center text-xs font-bold text-green-400 py-1 leading-none">
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* Live Leaderboard Sidebar */}
          <div className="w-36 bg-slate-900 text-white flex flex-col shrink-0 border-l border-slate-700">
            <div className="text-xs font-bold px-3 py-1.5 text-slate-400 uppercase tracking-wider border-b border-slate-700 shrink-0">
              Positions
            </div>
            <div className="flex-1 overflow-hidden">
              {leaderboard.map((runner, idx) => {
                const runnerIdx = replay.runners.findIndex(r => r.teamId === runner.teamId);
                const color = RUNNER_COLORS[runnerIdx % RUNNER_COLORS.length];
                return (
                  <div
                    key={runner.teamId}
                    className="flex items-center gap-1.5 px-2 py-1 border-b border-slate-800/60"
                    style={{ transition: "all 0.35s ease" }}
                    data-testid={`leaderboard-row-${runner.teamId}`}
                  >
                    <span className="w-4 text-slate-500 font-bold text-center text-xs shrink-0">
                      {idx + 1}
                    </span>
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center text-white font-bold shrink-0 overflow-hidden"
                      style={{ backgroundColor: color, fontSize: "9px" }}
                    >
                      {runner.avatar
                        ? <img src={runner.avatar} className="w-full h-full object-cover" alt="" />
                        : runner.teamName.charAt(0).toUpperCase()
                      }
                    </div>
                    <span className="truncate text-slate-200 text-xs flex-1 min-w-0">
                      {runner.teamName.split(" ")[0]}
                    </span>
                    <span className="text-slate-500 text-xs shrink-0 tabular-nums">
                      {Math.round(runner.position)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="px-4 py-2 bg-muted/30 flex items-center gap-3 border-t">
          <span className="text-xs text-muted-foreground tabular-nums w-24 shrink-0">
            Turn {Math.max(0, currentTurn + 1)} / {replay.turns.length}
          </span>
          <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300 rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-xs text-muted-foreground capitalize shrink-0">{speed}</span>
        </div>

        {/* Winner Podium */}
        {isComplete && finalOrder.length > 0 && (
          <div className="p-4 border-t space-y-3">
            <h3 className="text-center font-bold text-lg">🏆 Final Draft Order</h3>

            {/* Top 3 podium */}
            <div className="grid grid-cols-3 gap-2">
              {[1, 0, 2].map((podiumIdx) => {
                const team = finalOrder[podiumIdx];
                if (!team) return <div key={podiumIdx} />;
                const medals = ["🥇", "🥈", "🥉"];
                const heights = ["h-20", "h-16", "h-14"];
                const actualRank = podiumIdx;
                return (
                  <div key={team.teamId} className={`flex flex-col items-center gap-1 ${podiumIdx === 0 ? "order-2" : podiumIdx === 1 ? "order-1" : "order-3"}`}>
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm border-2 border-white/30 overflow-hidden shadow-lg"
                      style={{ backgroundColor: team.color }}
                    >
                      {team.avatar
                        ? <img src={team.avatar} className="w-full h-full object-cover" alt={team.teamName} />
                        : team.teamName.charAt(0).toUpperCase()
                      }
                    </div>
                    <span className="text-xs font-semibold text-center leading-tight max-w-[80px] truncate">{team.teamName}</span>
                    <Badge variant="outline" className="text-xs">Pick #{team.pick}</Badge>
                    <div
                      className={`w-full ${heights[actualRank]} rounded-t-md flex items-end justify-center pb-2 font-bold text-2xl ${
                        actualRank === 0 ? "bg-yellow-500/20 border border-yellow-500/30" :
                        actualRank === 1 ? "bg-slate-400/15 border border-slate-400/25" :
                        "bg-amber-700/15 border border-amber-700/25"
                      }`}
                    >
                      {medals[actualRank]}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Rest of the field */}
            {finalOrder.length > 3 && (
              <div className="grid grid-cols-2 gap-1.5">
                {finalOrder.slice(3).map((team) => (
                  <div
                    key={team.teamId}
                    className="flex items-center gap-2 px-3 py-1.5 bg-muted/40 rounded-md"
                    data-testid={`podium-pick-${team.pick}`}
                  >
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white font-bold shrink-0 overflow-hidden"
                      style={{ backgroundColor: team.color, fontSize: "10px" }}
                    >
                      {team.avatar
                        ? <img src={team.avatar} className="w-full h-full object-cover" alt="" />
                        : team.teamName.charAt(0).toUpperCase()
                      }
                    </div>
                    <span className="text-sm truncate flex-1">{team.teamName}</span>
                    <Badge variant="secondary" className="text-xs shrink-0">#{team.pick}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SharedResultsView({ shareCode, data, isLoading }: { shareCode: string; data?: SharedLotteryResult; isLoading: boolean }) {
  const { toast } = useToast();

  const handleCopyLink = () => {
    const url = `${window.location.origin}/draft-lottery?results=${shareCode}`;
    navigator.clipboard.writeText(url).then(() => {
      toast({ title: "Results link copied!" });
    }).catch(() => {
      toast({ title: "Link", description: url });
    });
  };

  if (isLoading) {
    return (
      <div className="container max-w-4xl py-6 space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Card>
          <CardContent className="py-8 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data || !data.results) {
    return (
      <div className="container max-w-4xl py-6 space-y-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Trophy className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2" data-testid="text-not-found">Results Not Found</h2>
            <p className="text-muted-foreground mb-6">
              This shared results link is invalid or has expired.
            </p>
            <Link href="/">
              <Button data-testid="button-go-home">Go Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const methodKey = data.method as LotteryMethod | null;
  const methodName = methodKey && METHOD_INFO[methodKey] ? METHOD_INFO[methodKey].name : "Draft Lottery";

  return (
    <div className="container max-w-4xl py-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-shared-title">Draft Lottery Results</h1>
          <p className="text-muted-foreground">
            {data.leagueName && <span>{data.leagueName} - </span>}
            {data.season && <span>{data.season} Season - </span>}
            {methodName}
          </p>
        </div>
        <Button variant="outline" onClick={handleCopyLink} data-testid="button-copy-share-link">
          <Copy className="h-4 w-4 mr-2" />
          Copy Link
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-yellow-500" />
            Final Draft Order
          </CardTitle>
          {data.timestamp && (
            <p className="text-xs text-muted-foreground">
              Generated: {new Date(data.timestamp).toLocaleString()}
            </p>
          )}
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {data.results.map((result) => (
              <div
                key={result.pick}
                className="flex items-center gap-4 p-3 bg-muted/50 rounded-md"
                data-testid={`shared-result-pick-${result.pick}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                  result.pick === 1 ? "bg-yellow-500 text-yellow-950" :
                  result.pick === 2 ? "bg-gray-300 text-gray-800" :
                  result.pick === 3 ? "bg-amber-600 text-amber-50" :
                  "bg-muted-foreground/20"
                }`}>
                  {result.pick}
                </div>
                <div className="flex-1">
                  <div className="font-medium">{result.teamName}</div>
                  <div className="text-xs text-muted-foreground">{result.reason}</div>
                </div>
                {result.odds !== undefined && result.odds > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {result.odds}%
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
