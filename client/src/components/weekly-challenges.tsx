import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sword, Trophy, Clock, Check, X, ArrowLeftRight, Flame, Target, Loader2, Zap, Users, BarChart3, TrendingUp, TrendingDown, DollarSign, Percent, Wallet, UserCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useCurrency } from "@/hooks/use-currency";
import type { Member, WeeklyChallenge, BetType, BettingTier } from "@shared/schema";
import { SIDE_BET_LIMITS, BETTING_TIER_FEES } from "@shared/schema";

interface LeaderboardEntry {
  memberId: string;
  name: string;
  avatarUrl?: string;
  betsWon: number;
  betsLost: number;
  winPct: number;
  netProfitCents: number;
}

interface MyBetStats {
  totalBets: number;
  betsWon: number;
  betsLost: number;
  winRate: number;
  totalWageredCents: number;
  netProfitCents: number;
}

interface WeeklyChallengesProps {
  leagueId: string;
  members: Member[];
  currentUserId: string;
  currentWeek?: number;
  seasonYear: string;
  currency: string;
}

interface EnrichedChallenge extends WeeklyChallenge {
  challengerName: string;
  challengerAvatar?: string;
  opponentName: string;
  opponentAvatar?: string;
  winnerName?: string;
  handicapFavorName?: string;
}

interface SleeperMatchupData {
  matchupId: number;
  team1: { memberId: string | null; displayName: string; avatarUrl: string | null; points: number };
  team2: { memberId: string | null; displayName: string; avatarUrl: string | null; points: number };
}

function getStatusBadge(status: string) {
  switch (status) {
    case "pending":
      return <Badge variant="outline" className="gap-1"><Clock className="w-3 h-3" />Pending</Badge>;
    case "accepted":
      return <Badge className="bg-green-500 text-white gap-1"><Check className="w-3 h-3" />Accepted</Badge>;
    case "funded":
      return <Badge className="bg-green-600 text-white gap-1"><Check className="w-3 h-3" />Funded</Badge>;
    case "declined":
    case "denied":
      return <Badge variant="destructive" className="gap-1"><X className="w-3 h-3" />Declined</Badge>;
    case "countered":
      return <Badge className="bg-amber-500 text-white gap-1"><ArrowLeftRight className="w-3 h-3" />Countered</Badge>;
    case "locked":
      return <Badge className="bg-blue-500 text-white gap-1"><Flame className="w-3 h-3" />Live</Badge>;
    case "settled":
      return <Badge className="bg-primary text-primary-foreground gap-1"><Trophy className="w-3 h-3" />Settled</Badge>;
    case "expired":
      return <Badge variant="secondary" className="gap-1"><Clock className="w-3 h-3" />Expired</Badge>;
    case "cancelled":
      return <Badge variant="secondary" className="gap-1"><X className="w-3 h-3" />Cancelled</Badge>;
    case "disputed":
      return <Badge variant="destructive" className="gap-1">Disputed</Badge>;
    case "refunded":
      return <Badge variant="outline" className="gap-1">Refunded</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

function getBetTypeLabel(betType: string): string {
  switch (betType) {
    case "straight_up": return "Straight Up";
    case "point_spread": return "Point Spread";
    case "over_under": return "Over/Under";
    case "margin": return "Margin of Victory";
    case "highest_player": return "Highest Player";
    default: return betType;
  }
}

function SettlementMath({ challenge, formatCurrencyFn }: { challenge: EnrichedChallenge; formatCurrencyFn: (cents: number) => string }) {
  if (challenge.status !== "settled") return null;

  const cScore = (challenge.challengerScore ?? 0) / 10;
  const oScore = (challenge.opponentScore ?? 0) / 10;
  const adjCScore = challenge.adjustedChallengerScore != null ? challenge.adjustedChallengerScore / 10 : null;
  const adjOScore = challenge.adjustedOpponentScore != null ? challenge.adjustedOpponentScore / 10 : null;
  const betType = challenge.betType;

  if (betType === "straight_up") return null;

  const lines: { label: string; value: string; highlight?: boolean }[] = [];

  if (betType === "point_spread") {
    const spread = (challenge.handicapPoints ?? 0);
    const favorName = challenge.handicapFavorName || "Favored";
    lines.push({ label: "Raw Score", value: `${challenge.challengerName} ${cScore.toFixed(1)} - ${oScore.toFixed(1)} ${challenge.opponentName}` });
    lines.push({ label: "Spread", value: `${favorName} -${spread} pts` });
    if (adjCScore != null && adjOScore != null) {
      lines.push({ label: "Adjusted Score", value: `${challenge.challengerName} ${adjCScore.toFixed(1)} - ${adjOScore.toFixed(1)} ${challenge.opponentName}`, highlight: true });
    }
  } else if (betType === "over_under") {
    const line = (challenge.overUnderLine ?? 0) / 10;
    const pick = challenge.overUnderPick || "over";
    const combined = cScore + oScore;
    lines.push({ label: "Scores", value: `${cScore.toFixed(1)} + ${oScore.toFixed(1)} = ${combined.toFixed(1)}` });
    lines.push({ label: "Line", value: `${pick.toUpperCase()} ${line.toFixed(1)}` });
    const result = combined > line ? "OVER" : combined < line ? "UNDER" : "PUSH";
    lines.push({ label: "Result", value: `${combined.toFixed(1)} is ${result} ${line.toFixed(1)}`, highlight: true });
  } else if (betType === "margin") {
    const marginReq = (challenge.marginRequired ?? 0) / 10;
    const margin = Math.abs(cScore - oScore);
    const leader = cScore > oScore ? challenge.challengerName : challenge.opponentName;
    lines.push({ label: "Raw Score", value: `${challenge.challengerName} ${cScore.toFixed(1)} - ${oScore.toFixed(1)} ${challenge.opponentName}` });
    lines.push({ label: "Margin Needed", value: `${marginReq.toFixed(1)} pts` });
    lines.push({ label: "Actual Margin", value: `${leader} won by ${margin.toFixed(1)} pts`, highlight: true });
  }

  if (challenge.payoutAmountCents != null) {
    lines.push({ label: "Payout", value: formatCurrencyFn(challenge.payoutAmountCents) });
  }
  if (challenge.feeAmountCents != null && challenge.feeRate != null) {
    lines.push({ label: `Fee (${(challenge.feeRate / 100).toFixed(1)}%)`, value: formatCurrencyFn(challenge.feeAmountCents) });
  }

  return (
    <div className="mt-1 space-y-0.5" data-testid={`settlement-math-${challenge.id}`}>
      {lines.map((line, i) => (
        <div key={i} className={`flex items-center justify-between text-xs ${line.highlight ? "font-medium text-foreground" : "text-muted-foreground"}`}>
          <span>{line.label}</span>
          <span>{line.value}</span>
        </div>
      ))}
    </div>
  );
}

export function WeeklyChallenges({ leagueId, members, currentUserId, currentWeek = 1, seasonYear, currency }: WeeklyChallengesProps) {
  const { toast } = useToast();
  const { formatWithConversion, getCurrency } = useCurrency();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [respondDialogOpen, setRespondDialogOpen] = useState(false);
  const [selectedChallenge, setSelectedChallenge] = useState<EnrichedChallenge | null>(null);
  const [selectedWeek, setSelectedWeek] = useState(currentWeek);
  
  const [newChallenge, setNewChallenge] = useState({
    opponentId: "",
    amountCents: SIDE_BET_LIMITS.minBetCents,
    betType: "straight_up" as BetType,
    handicapPoints: 0,
    handicapFavorId: "",
    overUnderLine: 280,
    overUnderPick: "over" as "over" | "under",
    marginRequired: 10,
    message: "",
  });

  const [counterOffer, setCounterOffer] = useState({
    amountCents: 0,
    handicapPoints: 0,
    handicapFavorId: "",
    message: "",
  });

  const [showCounterForm, setShowCounterForm] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: "send" | "accept" | "counter" | "accept_counter";
    challengeId?: string;
    opponentName?: string;
    amountCents?: number;
    betType?: string;
    handicapPoints?: number;
    handicapFavorName?: string;
    overUnderLine?: number;
    overUnderPick?: string;
    marginRequired?: number;
    potentialPayout?: number;
  } | null>(null);

  const currentMember = members.find(m => m.userId === currentUserId);

  const { data: walletData } = useQuery<{ balance: number }>({
    queryKey: ["/api/wallet"],
  });
  const walletBalance = walletData?.balance ?? 0;

  const { data: tierData } = useQuery<{
    currentTier: BettingTier;
    feeRate: number;
    rolling30DayVolumeCents: number;
    volumeToNextTier: number | null;
  }>({
    queryKey: ["/api/users/me/betting-tier"],
  });
  const currentTier = tierData?.currentTier ?? "bronze";
  const feeRate = tierData?.feeRate ?? BETTING_TIER_FEES.bronze;

  const calcPayout = (wagerCents: number) => {
    return Math.round(wagerCents * 2 * (1 - feeRate));
  };

  const feeLabel = `${(feeRate * 100).toFixed(feeRate * 100 % 1 === 0 ? 0 : 1)}%`;
  const tierLabel = currentTier.charAt(0).toUpperCase() + currentTier.slice(1);

  const { data: challenges = [], isLoading } = useQuery<EnrichedChallenge[]>({
    queryKey: ["/api/leagues", leagueId, "challenges", selectedWeek, seasonYear],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/challenges?week=${selectedWeek}&seasonYear=${seasonYear}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch challenges");
      return res.json();
    },
    enabled: !!leagueId,
  });

  const { data: matchups = [], isLoading: matchupsLoading } = useQuery<SleeperMatchupData[]>({
    queryKey: ["/api/leagues", leagueId, "sleeper-matchups", selectedWeek],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/sleeper-matchups/${selectedWeek}`, {
        credentials: "include",
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!leagueId,
  });

  const myMatchup = matchups.find(
    m => currentMember && (m.team1.memberId === currentMember.id || m.team2.memberId === currentMember.id)
  );

  const handleSuggestedBet = (opponentMemberId: string) => {
    setNewChallenge({
      ...newChallenge,
      opponentId: opponentMemberId,
    });
    setCreateDialogOpen(true);
  };

  const createChallengeMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/challenges`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "challenges"] });
      toast({ title: "Challenge sent!", description: "Waiting for opponent to respond." });
      setCreateDialogOpen(false);
      setNewChallenge({ 
        opponentId: "", 
        amountCents: SIDE_BET_LIMITS.minBetCents, 
        betType: "straight_up", 
        handicapPoints: 0, 
        handicapFavorId: "", 
        overUnderLine: 280, 
        overUnderPick: "over", 
        marginRequired: 10, 
        message: "" 
      });
    },
    onError: (error: any) => {
      toast({ title: "Failed to send challenge", description: error.message, variant: "destructive" });
    },
  });

  const respondMutation = useMutation({
    mutationFn: async ({ challengeId, action, data }: { challengeId: string; action: string; data?: any }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/challenges/${challengeId}/respond`, { action, ...data });
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "challenges"] });
      const actionText = variables.action === "accept" ? "accepted" : variables.action === "deny" ? "denied" : "countered";
      toast({ title: `Challenge ${actionText}!` });
      setRespondDialogOpen(false);
      setSelectedChallenge(null);
    },
    onError: (error: any) => {
      toast({ title: "Failed to respond", description: error.message, variant: "destructive" });
    },
  });

  const acceptCounterMutation = useMutation({
    mutationFn: async (challengeId: string) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/challenges/${challengeId}/accept-counter`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "challenges"] });
      toast({ title: "Counter accepted!", description: "The challenge is now active." });
    },
    onError: (error: any) => {
      toast({ title: "Failed to accept counter", description: error.message, variant: "destructive" });
    },
  });

  const [playerSelectDialogOpen, setPlayerSelectDialogOpen] = useState(false);
  const [playerSelectChallenge, setPlayerSelectChallenge] = useState<EnrichedChallenge | null>(null);
  const [selectedPlayerName, setSelectedPlayerName] = useState("");

  const selectPlayerMutation = useMutation({
    mutationFn: async ({ challengeId, playerName }: { challengeId: string; playerName: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/challenges/${challengeId}/select-player`, { playerName });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "challenges"] });
      toast({ title: "Player selected!", description: "Your player pick has been locked in." });
      setPlayerSelectDialogOpen(false);
      setPlayerSelectChallenge(null);
      setSelectedPlayerName("");
    },
    onError: (error: any) => {
      toast({ title: "Failed to select player", description: error.message, variant: "destructive" });
    },
  });

  const handleOpenPlayerSelect = (challenge: EnrichedChallenge) => {
    setPlayerSelectChallenge(challenge);
    setSelectedPlayerName("");
    setPlayerSelectDialogOpen(true);
  };

  const handleSubmitPlayerSelect = () => {
    if (!playerSelectChallenge || !selectedPlayerName.trim()) {
      toast({ title: "Enter a player name", variant: "destructive" });
      return;
    }
    selectPlayerMutation.mutate({ challengeId: playerSelectChallenge.id, playerName: selectedPlayerName.trim() });
  };

  const needsPlayerSelection = (c: EnrichedChallenge) => {
    if (c.betType !== "highest_player") return false;
    if (!["accepted", "funded"].includes(c.status)) return false;
    if (!currentMember) return false;
    if (c.challengerId === currentMember.id && !c.challengerPlayerName) return true;
    if (c.opponentId === currentMember.id && !c.opponentPlayerName) return true;
    return false;
  };

  const playerSelectChallenges = challenges.filter(c =>
    currentMember && needsPlayerSelection(c)
  );

  const handleCreateChallenge = () => {
    if (!newChallenge.opponentId) {
      toast({ title: "Select an opponent", variant: "destructive" });
      return;
    }
    if (newChallenge.amountCents < SIDE_BET_LIMITS.minBetCents) {
      toast({ title: `Minimum bet is ${formatWithConversion(SIDE_BET_LIMITS.minBetCents, currency)}`, variant: "destructive" });
      return;
    }
    if (newChallenge.amountCents > SIDE_BET_LIMITS.maxBetCents) {
      toast({ title: `Maximum bet is ${formatWithConversion(SIDE_BET_LIMITS.maxBetCents, currency)}`, variant: "destructive" });
      return;
    }
    if (newChallenge.betType === "point_spread" && newChallenge.handicapPoints > 0 && !newChallenge.handicapFavorId) {
      toast({ title: "Select who gets the spread advantage", variant: "destructive" });
      return;
    }

    const opponent = members.find(m => m.id === newChallenge.opponentId);
    const handicapFavor = newChallenge.handicapFavorId ? members.find(m => m.id === newChallenge.handicapFavorId) : null;
    setConfirmAction({
      type: "send",
      opponentName: opponent?.displayName || "Unknown",
      amountCents: newChallenge.amountCents,
      betType: newChallenge.betType,
      handicapPoints: newChallenge.betType === "point_spread" ? newChallenge.handicapPoints : undefined,
      handicapFavorName: handicapFavor?.displayName,
      overUnderLine: newChallenge.betType === "over_under" ? newChallenge.overUnderLine : undefined,
      overUnderPick: newChallenge.betType === "over_under" ? newChallenge.overUnderPick : undefined,
      marginRequired: newChallenge.betType === "margin" ? newChallenge.marginRequired : undefined,
      potentialPayout: calcPayout(newChallenge.amountCents),
    });
  };

  const executeCreateChallenge = () => {
    const payload: any = {
      week: selectedWeek,
      seasonYear,
      opponentId: newChallenge.opponentId,
      amountCents: newChallenge.amountCents,
      betType: newChallenge.betType,
      message: newChallenge.message || undefined,
    };
    
    if (newChallenge.betType === "point_spread") {
      payload.handicapPoints = newChallenge.handicapPoints;
      payload.handicapFavorId = newChallenge.handicapFavorId;
    } else if (newChallenge.betType === "over_under") {
      payload.overUnderLine = newChallenge.overUnderLine * 10;
      payload.overUnderPick = newChallenge.overUnderPick;
    } else if (newChallenge.betType === "margin") {
      payload.marginRequired = newChallenge.marginRequired * 10;
    }
    
    createChallengeMutation.mutate(payload);
    setConfirmAction(null);
  };

  const handleRespond = (action: "accept" | "deny" | "counter") => {
    if (!selectedChallenge) return;

    if (action === "deny") {
      respondMutation.mutate({
        challengeId: selectedChallenge.id,
        action,
        data: { responseMessage: counterOffer.message || undefined },
      });
      return;
    }

    if (action === "counter") {
      if (counterOffer.handicapPoints > 0 && !counterOffer.handicapFavorId) {
        toast({ title: "Select who gets the handicap advantage", variant: "destructive" });
        return;
      }
      const counterHandicapFavor = counterOffer.handicapFavorId ? members.find(m => m.id === counterOffer.handicapFavorId) : null;
      setConfirmAction({
        type: "counter",
        challengeId: selectedChallenge.id,
        opponentName: selectedChallenge.challengerName,
        amountCents: counterOffer.amountCents,
        betType: selectedChallenge.betType,
        handicapPoints: counterOffer.handicapPoints > 0 ? counterOffer.handicapPoints : undefined,
        handicapFavorName: counterHandicapFavor?.displayName,
        potentialPayout: calcPayout(counterOffer.amountCents),
      });
      return;
    }

    if (action === "accept") {
      setConfirmAction({
        type: "accept",
        challengeId: selectedChallenge.id,
        opponentName: selectedChallenge.challengerName,
        amountCents: selectedChallenge.amountCents,
        betType: selectedChallenge.betType,
        handicapPoints: selectedChallenge.handicapPoints > 0 ? selectedChallenge.handicapPoints : undefined,
        handicapFavorName: selectedChallenge.handicapFavorName || undefined,
        potentialPayout: calcPayout(selectedChallenge.amountCents),
      });
    }
  };

  const executeRespond = () => {
    if (!confirmAction || !selectedChallenge) return;

    if (confirmAction.type === "accept") {
      respondMutation.mutate({
        challengeId: selectedChallenge.id,
        action: "accept",
        data: { responseMessage: counterOffer.message || undefined },
      });
    } else if (confirmAction.type === "counter") {
      respondMutation.mutate({
        challengeId: selectedChallenge.id,
        action: "counter",
        data: {
          counterAmountCents: counterOffer.amountCents,
          counterHandicapPoints: counterOffer.handicapPoints,
          counterHandicapFavorId: counterOffer.handicapFavorId || undefined,
          responseMessage: counterOffer.message || undefined,
        },
      });
    }
    setConfirmAction(null);
  };

  const handleAcceptCounter = (challenge: EnrichedChallenge) => {
    setConfirmAction({
      type: "accept_counter",
      challengeId: challenge.id,
      opponentName: challenge.opponentName,
      amountCents: challenge.counterAmountCents || 0,
      betType: challenge.betType,
      handicapPoints: (challenge.counterHandicapPoints || 0) > 0 ? (challenge.counterHandicapPoints ?? undefined) : undefined,
      potentialPayout: calcPayout(challenge.counterAmountCents || 0),
    });
  };

  const executeConfirmedAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === "send") {
      executeCreateChallenge();
    } else if (confirmAction.type === "accept" || confirmAction.type === "counter") {
      executeRespond();
    } else if (confirmAction.type === "accept_counter" && confirmAction.challengeId) {
      acceptCounterMutation.mutate(confirmAction.challengeId);
      setConfirmAction(null);
    }
  };

  const [activeTab, setActiveTab] = useState("challenges");

  const { data: leaderboard = [], isLoading: leaderboardLoading } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/leagues", leagueId, "bet-leaderboard"],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/bet-leaderboard`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch leaderboard");
      return res.json();
    },
    enabled: !!leagueId && activeTab === "leaderboard",
  });

  const { data: myStats, isLoading: myStatsLoading } = useQuery<MyBetStats>({
    queryKey: ["/api/leagues", leagueId, "my-bet-stats"],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/my-bet-stats`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
    enabled: !!leagueId && activeTab === "leaderboard",
  });

  const formatCurrency = (cents: number) => {
    return formatWithConversion(Math.abs(cents), currency);
  };

  const myChallenges = challenges.filter(c => 
    currentMember && (c.challengerId === currentMember.id || c.opponentId === currentMember.id)
  );

  const pendingForMe = myChallenges.filter(c => 
    currentMember && c.opponentId === currentMember.id && c.status === "pending"
  );

  const countersForMe = myChallenges.filter(c => 
    currentMember && c.challengerId === currentMember.id && c.status === "countered"
  );

  const eligibleOpponents = members.filter(m => 
    m.paymentStatus === "paid" && m.userId !== currentUserId
  );

  return (
    <Card data-testid="card-weekly-challenges">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-full bg-primary/10">
              <Sword className="w-5 h-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">Weekly Challenges</CardTitle>
              <CardDescription>Issue side bets against your opponents</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={selectedWeek.toString()} onValueChange={(v) => setSelectedWeek(parseInt(v))}>
              <SelectTrigger className="w-[100px]" data-testid="select-week">
                <SelectValue placeholder="Week" />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 18 }, (_, i) => (
                  <SelectItem key={i + 1} value={(i + 1).toString()}>Week {i + 1}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1" data-testid="button-new-challenge">
                  <Target className="w-4 h-4" />
                  Challenge
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-amber-500" />
                    Issue Challenge
                  </DialogTitle>
                  <DialogDescription>
                    Challenge your week {selectedWeek} opponent to a side bet
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Select Opponent</Label>
                    <Select value={newChallenge.opponentId} onValueChange={(v) => setNewChallenge({ ...newChallenge, opponentId: v })}>
                      <SelectTrigger data-testid="select-opponent">
                        <SelectValue placeholder="Choose opponent..." />
                      </SelectTrigger>
                      <SelectContent>
                        {eligibleOpponents.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            <div className="flex items-center gap-2">
                              <Avatar className="w-6 h-6">
                                <AvatarImage src={m.avatarUrl || undefined} />
                                <AvatarFallback>{m.displayName[0]}</AvatarFallback>
                              </Avatar>
                              {m.displayName}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Wager Amount</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{getCurrency(currency)?.symbol || "$"}</span>
                      <Input
                        type="number"
                        min={SIDE_BET_LIMITS.minBetCents / 100}
                        max={SIDE_BET_LIMITS.maxBetCents / 100}
                        value={newChallenge.amountCents / 100}
                        onChange={(e) => setNewChallenge({ ...newChallenge, amountCents: parseFloat(e.target.value) * 100 || 0 })}
                        className="pl-8"
                        data-testid="input-wager-amount"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Winner takes up to {formatWithConversion(Math.round(newChallenge.amountCents * 2 * 0.98), currency)} (2-5% tier-based fee on winnings)
                    </p>
                    <div className={`flex items-center gap-1 mt-2 text-xs ${walletBalance < newChallenge.amountCents ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`} data-testid="text-create-wallet-balance">
                      <Wallet className="w-3 h-3" />
                      Your balance: {formatWithConversion(walletBalance, currency)}
                      {walletBalance < newChallenge.amountCents && (
                        <span className="ml-1">(insufficient)</span>
                      )}
                    </div>
                  </div>
                  
                  <div>
                    <Label>Bet Type</Label>
                    <Select 
                      value={newChallenge.betType} 
                      onValueChange={(v) => setNewChallenge({ ...newChallenge, betType: v as BetType })}
                    >
                      <SelectTrigger data-testid="select-bet-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="straight_up">Straight Up (Winner Takes All)</SelectItem>
                        <SelectItem value="point_spread">Point Spread (Handicap)</SelectItem>
                        <SelectItem value="over_under">Over/Under (Combined Score)</SelectItem>
                        <SelectItem value="margin">Margin of Victory</SelectItem>
                        <SelectItem value="highest_player">Highest Player Score</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      {newChallenge.betType === "straight_up" && "Simple head-to-head. Whoever wins the matchup wins the bet."}
                      {newChallenge.betType === "point_spread" && "Favored team gives points. Great for lopsided matchups."}
                      {newChallenge.betType === "over_under" && "Bet on total combined points for both teams."}
                      {newChallenge.betType === "margin" && "Bet on winning by X+ points."}
                      {newChallenge.betType === "highest_player" && "Each player picks one player. Highest scorer wins."}
                    </p>
                  </div>
                  
                  {newChallenge.betType === "point_spread" && (
                    <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                      <div>
                        <Label>Spread Points</Label>
                        <Input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={newChallenge.handicapPoints}
                          onChange={(e) => setNewChallenge({ ...newChallenge, handicapPoints: parseFloat(e.target.value) || 0 })}
                          data-testid="input-handicap-points"
                        />
                      </div>
                      <div>
                        <Label>Who Gives Points?</Label>
                        <Select value={newChallenge.handicapFavorId} onValueChange={(v) => setNewChallenge({ ...newChallenge, handicapFavorId: v })}>
                          <SelectTrigger data-testid="select-handicap-favor">
                            <SelectValue placeholder="Select who gives points..." />
                          </SelectTrigger>
                          <SelectContent>
                            {currentMember && <SelectItem value={currentMember.id}>I give {newChallenge.handicapPoints} points</SelectItem>}
                            {newChallenge.opponentId && (
                              <SelectItem value={newChallenge.opponentId}>
                                Opponent gives {newChallenge.handicapPoints} points
                              </SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                  
                  {newChallenge.betType === "over_under" && (
                    <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                      <div>
                        <Label>Combined Score Line</Label>
                        <Input
                          type="number"
                          min={100}
                          max={400}
                          step={0.5}
                          value={newChallenge.overUnderLine}
                          onChange={(e) => setNewChallenge({ ...newChallenge, overUnderLine: parseFloat(e.target.value) || 280 })}
                          data-testid="input-over-under-line"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          Total combined points for both teams
                        </p>
                      </div>
                      <div>
                        <Label>Your Pick</Label>
                        <Select value={newChallenge.overUnderPick} onValueChange={(v) => setNewChallenge({ ...newChallenge, overUnderPick: v as "over" | "under" })}>
                          <SelectTrigger data-testid="select-over-under-pick">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="over">OVER {newChallenge.overUnderLine}</SelectItem>
                            <SelectItem value="under">UNDER {newChallenge.overUnderLine}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                  
                  {newChallenge.betType === "margin" && (
                    <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                      <div>
                        <Label>Win By At Least</Label>
                        <Input
                          type="number"
                          min={1}
                          step={0.5}
                          value={newChallenge.marginRequired}
                          onChange={(e) => setNewChallenge({ ...newChallenge, marginRequired: parseFloat(e.target.value) || 10 })}
                          data-testid="input-margin-required"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          You must win by {newChallenge.marginRequired}+ points to win the bet
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {newChallenge.betType === "highest_player" && (
                    <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                      <p className="text-sm text-muted-foreground">
                        Both players pick one rostered player. Whoever's player scores more wins.
                        Player selections will be made after the challenge is accepted.
                      </p>
                    </div>
                  )}
                  <div>
                    <Label>Message (optional)</Label>
                    <Textarea
                      placeholder="Talk some trash..."
                      value={newChallenge.message}
                      onChange={(e) => setNewChallenge({ ...newChallenge, message: e.target.value })}
                      data-testid="input-challenge-message"
                    />
                  </div>
                  <Button 
                    className="w-full gap-2" 
                    onClick={handleCreateChallenge}
                    disabled={createChallengeMutation.isPending || walletBalance < newChallenge.amountCents}
                    data-testid="button-send-challenge"
                  >
                    {createChallengeMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Sword className="w-4 h-4" />
                        Send Challenge
                      </>
                    )}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full mb-4">
            <TabsTrigger value="challenges" className="flex-1 gap-1" data-testid="tab-challenges">
              <Sword className="w-4 h-4" />
              Challenges
            </TabsTrigger>
            <TabsTrigger value="leaderboard" className="flex-1 gap-1" data-testid="tab-leaderboard">
              <Trophy className="w-4 h-4" />
              Leaderboard
            </TabsTrigger>
          </TabsList>

          <TabsContent value="challenges">
        {pendingForMe.length > 0 && (
          <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <p className="text-sm font-medium text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1">
              <Flame className="w-4 h-4" />
              You have {pendingForMe.length} pending challenge{pendingForMe.length > 1 ? "s" : ""}!
            </p>
            <div className="space-y-2">
              {pendingForMe.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-2 bg-background rounded-md">
                  <div className="flex items-center gap-2">
                    <Avatar className="w-8 h-8">
                      <AvatarImage src={c.challengerAvatar} />
                      <AvatarFallback>{c.challengerName[0]}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{c.challengerName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatWithConversion(c.amountCents, currency)}
                        {c.handicapPoints > 0 && ` • ${c.handicapPoints}pt handicap`}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedChallenge(c);
                      setCounterOffer({ amountCents: c.amountCents, handicapPoints: c.handicapPoints, handicapFavorId: "", message: "" });
                      setShowCounterForm(false);
                      setRespondDialogOpen(true);
                    }}
                    data-testid={`button-respond-${c.id}`}
                  >
                    Respond
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {countersForMe.length > 0 && (
          <div className="mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
            <p className="text-sm font-medium text-blue-600 dark:text-blue-400 mb-2 flex items-center gap-1">
              <ArrowLeftRight className="w-4 h-4" />
              You have {countersForMe.length} counter offer{countersForMe.length > 1 ? "s" : ""} to review
            </p>
            <div className="space-y-2">
              {countersForMe.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-2 bg-background rounded-md">
                  <div className="flex items-center gap-2">
                    <Avatar className="w-8 h-8">
                      <AvatarImage src={c.opponentAvatar} />
                      <AvatarFallback>{c.opponentName[0]}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{c.opponentName}</p>
                      <p className="text-xs text-muted-foreground">
                        Counter: {formatWithConversion(c.counterAmountCents || 0, currency)}
                        {(c.counterHandicapPoints || 0) > 0 && ` • ${c.counterHandicapPoints}pt handicap`}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAcceptCounter(c)}
                      disabled={acceptCounterMutation.isPending}
                      data-testid={`button-accept-counter-${c.id}`}
                    >
                      Accept
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {playerSelectChallenges.length > 0 && (
          <div className="mb-4 p-3 rounded-lg bg-purple-500/10 border border-purple-500/20">
            <p className="text-sm font-medium text-purple-600 dark:text-purple-400 mb-2 flex items-center gap-1">
              <UserCheck className="w-4 h-4" />
              Select your player for {playerSelectChallenges.length} Highest Player bet{playerSelectChallenges.length > 1 ? "s" : ""}
            </p>
            <div className="space-y-2">
              {playerSelectChallenges.map((c) => {
                const isChallenger = currentMember && c.challengerId === currentMember.id;
                const opponentDisplayName = isChallenger ? c.opponentName : c.challengerName;
                return (
                  <div key={c.id} className="flex items-center justify-between p-2 bg-background rounded-md">
                    <div className="flex items-center gap-2">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={isChallenger ? c.opponentAvatar : c.challengerAvatar} />
                        <AvatarFallback>{opponentDisplayName[0]}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium">vs {opponentDisplayName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatWithConversion(c.amountCents, currency)} • Pick your player
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleOpenPlayerSelect(c)}
                      data-testid={`button-select-player-${c.id}`}
                    >
                      <UserCheck className="w-4 h-4 mr-1" />
                      Select
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {myMatchup && (
          <div className="mb-4" data-testid="section-suggested-matchup">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <p className="text-sm font-medium">This Week's Matchup</p>
            </div>
            {(() => {
              const isTeam1 = currentMember && myMatchup.team1.memberId === currentMember.id;
              const myTeam = isTeam1 ? myMatchup.team1 : myMatchup.team2;
              const opponent = isTeam1 ? myMatchup.team2 : myMatchup.team1;
              const hasExistingBet = challenges.some(c =>
                currentMember &&
                opponent.memberId &&
                ((c.challengerId === currentMember.id && c.opponentId === opponent.memberId) ||
                 (c.opponentId === currentMember.id && c.challengerId === opponent.memberId)) &&
                !["cancelled", "expired", "settled", "refunded"].includes(c.status)
              );

              return (
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-dashed border-muted-foreground/20">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center -space-x-2">
                      <Avatar className="w-8 h-8 border-2 border-background">
                        <AvatarImage src={myTeam.avatarUrl || undefined} />
                        <AvatarFallback>{myTeam.displayName[0]}</AvatarFallback>
                      </Avatar>
                      <Avatar className="w-8 h-8 border-2 border-background">
                        <AvatarImage src={opponent.avatarUrl || undefined} />
                        <AvatarFallback>{opponent.displayName[0]}</AvatarFallback>
                      </Avatar>
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {myTeam.displayName} vs {opponent.displayName}
                      </p>
                      {(myTeam.points > 0 || opponent.points > 0) && (
                        <p className="text-xs text-muted-foreground">
                          {myTeam.points.toFixed(2)} - {opponent.points.toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>
                  {opponent.memberId && !hasExistingBet ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => handleSuggestedBet(opponent.memberId!)}
                      data-testid="button-bet-matchup"
                    >
                      <Sword className="w-3 h-3" />
                      Bet
                    </Button>
                  ) : hasExistingBet ? (
                    <Badge variant="secondary" className="gap-1">
                      <Check className="w-3 h-3" />
                      Bet Active
                    </Badge>
                  ) : null}
                </div>
              );
            })()}
          </div>
        )}

        {matchups.length > 0 && !myMatchup && (
          <div className="mb-4" data-testid="section-all-matchups">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              <p className="text-sm font-medium">Week {selectedWeek} Matchups</p>
            </div>
            <div className="space-y-1">
              {matchups.slice(0, 3).map((m) => (
                <div key={m.matchupId} className="flex items-center justify-between p-2 rounded-md bg-muted/20 text-xs text-muted-foreground">
                  <span>{m.team1.displayName} vs {m.team2.displayName}</span>
                  {(m.team1.points > 0 || m.team2.points > 0) && (
                    <span>{m.team1.points.toFixed(1)} - {m.team2.points.toFixed(1)}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : challenges.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Sword className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p>No challenges for week {selectedWeek}</p>
            <p className="text-xs">Be the first to throw down!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {challenges.map((c) => (
              <div 
                key={c.id} 
                className="p-3 rounded-lg bg-muted/30 hover-elevate"
                data-testid={`challenge-row-${c.id}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center -space-x-2">
                      <Avatar className="w-8 h-8 border-2 border-background">
                        <AvatarImage src={c.challengerAvatar} />
                        <AvatarFallback>{c.challengerName[0]}</AvatarFallback>
                      </Avatar>
                      <Avatar className="w-8 h-8 border-2 border-background">
                        <AvatarImage src={c.opponentAvatar} />
                        <AvatarFallback>{c.opponentName[0]}</AvatarFallback>
                      </Avatar>
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {c.challengerName} vs {c.opponentName}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                        <span>{formatWithConversion(c.amountCents, currency)}</span>
                        <span>• {getBetTypeLabel(c.betType)}</span>
                        {c.handicapPoints > 0 && (
                          <span>• {c.handicapFavorName} +{c.handicapPoints}</span>
                        )}
                        {c.status === "settled" && c.winnerName && (
                          <span className="text-primary font-medium">• Winner: {c.winnerName}</span>
                        )}
                        {c.betType === "highest_player" && (c.challengerPlayerName || c.opponentPlayerName) && (
                          <span>• {c.challengerPlayerName || "?"} vs {c.opponentPlayerName || "?"}</span>
                        )}
                        {needsPlayerSelection(c) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1 ml-1"
                            onClick={(e) => { e.stopPropagation(); handleOpenPlayerSelect(c); }}
                            data-testid={`button-pick-player-inline-${c.id}`}
                          >
                            <UserCheck className="w-3 h-3" />
                            Pick Player
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {c.status === "settled" && (
                      <span className="text-xs text-muted-foreground">
                        {((c.challengerScore ?? 0) / 10).toFixed(1)} - {((c.opponentScore ?? 0) / 10).toFixed(1)}
                      </span>
                    )}
                    {getStatusBadge(c.status)}
                  </div>
                </div>
                {c.status === "settled" && c.betType !== "straight_up" && (
                  <SettlementMath challenge={c} formatCurrencyFn={(cents) => formatWithConversion(cents, currency)} />
                )}
              </div>
            ))}
          </div>
        )}

          </TabsContent>

          <TabsContent value="leaderboard" data-testid="tab-content-leaderboard">
            {myStats && (
              <Card className="mb-4" data-testid="card-my-bet-stats">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    My Stats
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="space-y-1" data-testid="stat-win-rate">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Percent className="w-3 h-3" />
                        Win Rate
                      </p>
                      <p className="text-lg font-semibold">{myStats.winRate.toFixed(1)}%</p>
                    </div>
                    <div className="space-y-1" data-testid="stat-total-wagered">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <DollarSign className="w-3 h-3" />
                        Total Wagered
                      </p>
                      <p className="text-lg font-semibold">{formatCurrency(myStats.totalWageredCents)}</p>
                    </div>
                    <div className="space-y-1" data-testid="stat-net-pl">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        {myStats.netProfitCents >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        Net P&L
                      </p>
                      <p className={`text-lg font-semibold ${myStats.netProfitCents >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                        {myStats.netProfitCents >= 0 ? "+" : "-"}{formatCurrency(myStats.netProfitCents)}
                      </p>
                    </div>
                    <div className="space-y-1" data-testid="stat-total-bets">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Sword className="w-3 h-3" />
                        Total Bets
                      </p>
                      <p className="text-lg font-semibold">{myStats.totalBets}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {myStatsLoading && (
              <div className="flex justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            )}

            {leaderboardLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Trophy className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No betting data yet</p>
                <p className="text-xs">Complete some challenges to see rankings</p>
              </div>
            ) : (
              <Table data-testid="table-bet-leaderboard">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Rank</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-center">Won</TableHead>
                    <TableHead className="text-center">Lost</TableHead>
                    <TableHead className="text-center">Win %</TableHead>
                    <TableHead className="text-right">Net P/L</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leaderboard.map((entry, index) => (
                    <TableRow key={entry.memberId} data-testid={`leaderboard-row-${index}`}>
                      <TableCell className="font-medium" data-testid={`leaderboard-rank-${index}`}>
                        {index === 0 ? (
                          <span className="flex items-center gap-1">
                            <Trophy className="w-4 h-4 text-amber-500" />
                            {index + 1}
                          </span>
                        ) : (
                          index + 1
                        )}
                      </TableCell>
                      <TableCell data-testid={`leaderboard-name-${index}`}>
                        <div className="flex items-center gap-2">
                          <Avatar className="w-6 h-6">
                            <AvatarImage src={entry.avatarUrl} />
                            <AvatarFallback>{entry.name[0]}</AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium">{entry.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center" data-testid={`leaderboard-won-${index}`}>
                        {entry.betsWon}
                      </TableCell>
                      <TableCell className="text-center" data-testid={`leaderboard-lost-${index}`}>
                        {entry.betsLost}
                      </TableCell>
                      <TableCell className="text-center" data-testid={`leaderboard-winpct-${index}`}>
                        {entry.winPct.toFixed(1)}%
                      </TableCell>
                      <TableCell
                        className={`text-right font-medium ${entry.netProfitCents >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
                        data-testid={`leaderboard-profit-${index}`}
                      >
                        {entry.netProfitCents >= 0 ? "+" : "-"}{formatCurrency(entry.netProfitCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>

        <Dialog open={respondDialogOpen} onOpenChange={setRespondDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Respond to Challenge</DialogTitle>
              <DialogDescription>
                {selectedChallenge?.challengerName} is challenging you for {selectedChallenge && formatWithConversion(selectedChallenge.amountCents, currency)}
              </DialogDescription>
            </DialogHeader>
            {selectedChallenge && (
              <div className="space-y-4">
                <div className="p-3 bg-muted/50 rounded-lg">
                  <p className="text-sm font-medium">Original Terms:</p>
                  <p className="text-sm text-muted-foreground">
                    Wager: {formatWithConversion(selectedChallenge.amountCents, currency)}
                  </p>
                  {selectedChallenge.handicapPoints > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Handicap: {selectedChallenge.handicapFavorName} +{selectedChallenge.handicapPoints} pts
                    </p>
                  )}
                  {selectedChallenge.message && (
                    <p className="text-sm italic mt-2">"{selectedChallenge.message}"</p>
                  )}
                  <div className={`flex items-center gap-1 mt-2 text-xs ${walletBalance < selectedChallenge.amountCents ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`} data-testid="text-respond-wallet-balance">
                    <Wallet className="w-3 h-3" />
                    Your balance: {formatWithConversion(walletBalance, currency)}
                    {walletBalance < selectedChallenge.amountCents && (
                      <span className="ml-1">(insufficient to accept)</span>
                    )}
                  </div>
                </div>
                
                <div>
                  <Label>Your Response Message (optional)</Label>
                  <Textarea
                    placeholder="Talk back..."
                    value={counterOffer.message}
                    onChange={(e) => setCounterOffer({ ...counterOffer, message: e.target.value })}
                    data-testid="input-response-message"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    className="gap-1"
                    onClick={() => handleRespond("accept")}
                    disabled={respondMutation.isPending || (selectedChallenge ? walletBalance < selectedChallenge.amountCents : false)}
                    data-testid="button-accept-challenge"
                  >
                    <Check className="w-4 h-4" />
                    Accept
                  </Button>
                  <Button
                    variant="destructive"
                    className="gap-1"
                    onClick={() => handleRespond("deny")}
                    disabled={respondMutation.isPending}
                    data-testid="button-deny-challenge"
                  >
                    <X className="w-4 h-4" />
                    Deny
                  </Button>
                  <Button
                    variant="secondary"
                    className="gap-1"
                    onClick={() => setShowCounterForm(!showCounterForm)}
                    data-testid="button-show-counter"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    Counter
                  </Button>
                </div>

                {showCounterForm && (
                <div className="space-y-3 p-3 border rounded-lg">
                  <p className="text-sm font-medium">Counter Offer Details:</p>
                  <div>
                    <Label>Your Counter Amount</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{getCurrency(currency)?.symbol || "$"}</span>
                      <Input
                        type="number"
                        min={1}
                        value={counterOffer.amountCents / 100}
                        onChange={(e) => setCounterOffer({ ...counterOffer, amountCents: parseFloat(e.target.value) * 100 || 0 })}
                        className="pl-8"
                        data-testid="input-counter-amount"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Counter Handicap Points (optional)</Label>
                    <Input
                      type="number"
                      min={0}
                      step={0.5}
                      value={counterOffer.handicapPoints}
                      onChange={(e) => setCounterOffer({ ...counterOffer, handicapPoints: parseFloat(e.target.value) || 0 })}
                      data-testid="input-counter-handicap"
                    />
                  </div>
                  {counterOffer.handicapPoints > 0 && selectedChallenge && (
                    <div>
                      <Label>Who Gets the Points?</Label>
                      <Select
                        value={counterOffer.handicapFavorId}
                        onValueChange={(v) => setCounterOffer({ ...counterOffer, handicapFavorId: v })}
                      >
                        <SelectTrigger data-testid="select-counter-handicap-favor">
                          <SelectValue placeholder="Select who gets the advantage" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={selectedChallenge.challengerId}>
                            {selectedChallenge.challengerName || "Challenger"}
                          </SelectItem>
                          <SelectItem value={selectedChallenge.opponentId}>
                            {selectedChallenge.opponentName || "You"}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <Button
                    className="w-full gap-1"
                    onClick={() => handleRespond("counter")}
                    disabled={respondMutation.isPending}
                    data-testid="button-send-counter"
                  >
                    {respondMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <ArrowLeftRight className="w-4 h-4" />
                        Send Counter Offer
                      </>
                    )}
                  </Button>
                </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
        <Dialog open={playerSelectDialogOpen} onOpenChange={setPlayerSelectDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-purple-500" />
                Select Your Player
              </DialogTitle>
              <DialogDescription>
                Choose which rostered player you want to compete with. The player with the highest individual score wins the bet.
              </DialogDescription>
            </DialogHeader>
            {playerSelectChallenge && (
              <div className="space-y-4">
                <div className="p-3 bg-muted/50 rounded-lg space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Opponent</span>
                    <span className="text-sm font-medium" data-testid="text-player-select-opponent">
                      {currentMember && playerSelectChallenge.challengerId === currentMember.id
                        ? playerSelectChallenge.opponentName
                        : playerSelectChallenge.challengerName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Wager</span>
                    <span className="text-sm font-medium">{formatWithConversion(playerSelectChallenge.amountCents, currency)}</span>
                  </div>
                  {(() => {
                    const otherPlayerName = currentMember && playerSelectChallenge.challengerId === currentMember.id
                      ? playerSelectChallenge.opponentPlayerName
                      : playerSelectChallenge.challengerPlayerName;
                    if (otherPlayerName) {
                      return (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">Opponent's Pick</span>
                          <span className="text-sm font-medium">{otherPlayerName}</span>
                        </div>
                      );
                    }
                    return (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Opponent's Pick</span>
                        <span className="text-sm text-muted-foreground italic">Not yet selected</span>
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <Label>Your Player</Label>
                  <Input
                    placeholder="e.g. Patrick Mahomes"
                    value={selectedPlayerName}
                    onChange={(e) => setSelectedPlayerName(e.target.value)}
                    data-testid="input-player-name"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Enter the name of the player from your roster you want to compete with.
                  </p>
                </div>
                <Button
                  className="w-full gap-2"
                  onClick={handleSubmitPlayerSelect}
                  disabled={selectPlayerMutation.isPending || !selectedPlayerName.trim()}
                  data-testid="button-confirm-player-select"
                >
                  {selectPlayerMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      Lock In Player
                    </>
                  )}
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
        <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
          <AlertDialogContent data-testid="dialog-confirm-bet">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {confirmAction?.type === "send" && "Confirm Challenge"}
                {confirmAction?.type === "accept" && "Accept Challenge"}
                {confirmAction?.type === "counter" && "Confirm Counter Offer"}
                {confirmAction?.type === "accept_counter" && "Accept Counter Offer"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {confirmAction?.type === "send" && "You are about to send a side bet challenge. Please review the details below."}
                {confirmAction?.type === "accept" && "You are about to accept this challenge. Funds will be held in escrow."}
                {confirmAction?.type === "counter" && "You are about to send a counter offer with new terms."}
                {confirmAction?.type === "accept_counter" && "You are about to accept the counter offer terms."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {confirmAction && (
              <div className="space-y-2 py-2">
                <div className="p-3 rounded-lg bg-muted/50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Opponent</span>
                    <span className="text-sm font-medium" data-testid="text-confirm-opponent">{confirmAction.opponentName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Wager</span>
                    <span className="text-sm font-medium" data-testid="text-confirm-amount">{formatWithConversion(confirmAction.amountCents || 0, currency)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Bet Type</span>
                    <span className="text-sm font-medium" data-testid="text-confirm-bet-type">{getBetTypeLabel(confirmAction.betType || "straight_up")}</span>
                  </div>
                  {confirmAction.handicapPoints != null && confirmAction.handicapPoints > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Handicap</span>
                      <span className="text-sm font-medium" data-testid="text-confirm-handicap">
                        {confirmAction.handicapFavorName ? `${confirmAction.handicapFavorName} +${confirmAction.handicapPoints} pts` : `${confirmAction.handicapPoints} pts`}
                      </span>
                    </div>
                  )}
                  {confirmAction.overUnderLine != null && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Line</span>
                      <span className="text-sm font-medium" data-testid="text-confirm-line">
                        {confirmAction.overUnderPick?.toUpperCase()} {confirmAction.overUnderLine}
                      </span>
                    </div>
                  )}
                  {confirmAction.marginRequired != null && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Margin</span>
                      <span className="text-sm font-medium" data-testid="text-confirm-margin">Win by {confirmAction.marginRequired}+ pts</span>
                    </div>
                  )}
                  <div className="border-t pt-1.5 mt-1.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Your Tier</span>
                      <span className="text-sm font-medium capitalize" data-testid="text-confirm-tier">{tierLabel}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Platform Fee</span>
                      <span className="text-sm font-medium" data-testid="text-confirm-fee">{feeLabel}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Potential Payout</span>
                      <span className="text-sm font-semibold text-green-600 dark:text-green-400" data-testid="text-confirm-payout">
                        {formatWithConversion(confirmAction.potentialPayout || 0, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-confirm-cancel">Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={executeConfirmedAction} data-testid="button-confirm-proceed">
                {confirmAction?.type === "send" && "Send Challenge"}
                {confirmAction?.type === "accept" && "Accept Challenge"}
                {confirmAction?.type === "counter" && "Send Counter"}
                {confirmAction?.type === "accept_counter" && "Accept Counter"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
