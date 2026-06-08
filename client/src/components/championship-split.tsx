import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Trophy, ArrowRight, Clock, Check, X, MessageSquare, AlertTriangle, AlertCircle, Undo2 } from "lucide-react";
import { formatCurrency, convertAmount } from "@shared/currencies";
import { SPLIT_CONSTRAINTS } from "@shared/schema";

function useCountdown(expiresAt: string | null | undefined) {
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; expired: boolean } | null>(null);

  useEffect(() => {
    if (!expiresAt) {
      setTimeLeft(null);
      return;
    }

    const calculate = () => {
      const now = Date.now();
      const expiry = new Date(expiresAt).getTime();
      const diff = expiry - now;

      if (diff <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, expired: true });
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      setTimeLeft({ hours, minutes, expired: false });
    };

    calculate();
    const interval = setInterval(calculate, 60000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  return timeLeft;
}

function CountdownDisplay({ expiresAt }: { expiresAt: string }) {
  const timeLeft = useCountdown(expiresAt);

  if (!timeLeft) return null;

  if (timeLeft.expired) {
    return (
      <p className="text-xs flex items-center gap-1 text-red-600 dark:text-red-400" data-testid="text-proposal-expired">
        <Clock className="h-3 w-3" />
        Expired
      </p>
    );
  }

  const totalHours = timeLeft.hours + timeLeft.minutes / 60;
  const colorClass = totalHours > 12
    ? "text-green-600 dark:text-green-400"
    : totalHours >= 2
      ? "text-amber-600 dark:text-amber-400"
      : "text-red-600 dark:text-red-400";

  return (
    <p className={`text-xs flex items-center gap-1 ${colorClass}`} data-testid="text-proposal-countdown">
      <Clock className="h-3 w-3" />
      {timeLeft.hours}h {timeLeft.minutes}m remaining
    </p>
  );
}

interface ChampionshipSplitProps {
  leagueId: string;
  season: number;
  matchupType?: string;
  currentUserId: string;
  currentMemberId: string;
  opponentUserId: string;
  opponentMemberId: string;
  opponentRosterId: number;
  opponentName: string;
  myRosterId: number;
  myName: string;
  originalWinnerPayoutCents: number;
  originalRunnerUpPayoutCents: number;
  totalPoolCents: number;
  lockDeadline?: string;
  currency?: string;
  userPreferredCurrency?: string;
}

export function ChampionshipSplit({
  leagueId,
  season,
  matchupType = "championship",
  currentUserId,
  currentMemberId,
  opponentUserId,
  opponentMemberId,
  opponentRosterId,
  opponentName,
  myRosterId,
  myName,
  originalWinnerPayoutCents,
  originalRunnerUpPayoutCents,
  totalPoolCents,
  lockDeadline,
  currency = "USD",
  userPreferredCurrency = "USD",
}: ChampionshipSplitProps) {
  const { toast } = useToast();
  const [proposeDialogOpen, setProposeDialogOpen] = useState(false);
  const [counterDialogOpen, setCounterDialogOpen] = useState(false);
  const [proposedWinnerDollars, setProposedWinnerDollars] = useState((originalWinnerPayoutCents / 100).toString());
  const [proposedMessage, setProposedMessage] = useState("");

  const formatWithConversion = (cents: number, leagueCurrency: string) => {
    const formatted = formatCurrency(cents, leagueCurrency);
    if (leagueCurrency !== userPreferredCurrency) {
      const converted = convertAmount(cents, leagueCurrency, userPreferredCurrency);
      const convertedFormatted = formatCurrency(converted, userPreferredCurrency);
      return `${formatted} (~${convertedFormatted})`;
    }
    return formatted;
  };

  const { data: splitData, isLoading } = useQuery({
    queryKey: ["/api/leagues", leagueId, "championship-split", season, matchupType],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/championship-split?season=${season}&matchupType=${matchupType}`);
      if (!res.ok) throw new Error("Failed to fetch split");
      return res.json();
    },
    refetchInterval: 30000,
  });

  const proposeMutation = useMutation({
    mutationFn: async (data: { winnerPayoutCents: number; runnerUpPayoutCents: number; message?: string }) => {
      const isNewSplit = !splitData?.exists;
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/championship-split/propose`, {
        season,
        matchupType,
        winnerPayoutCents: data.winnerPayoutCents,
        runnerUpPayoutCents: data.runnerUpPayoutCents,
        message: data.message,
        ...(isNewSplit && {
          originalWinnerPayoutCents,
          originalRunnerUpPayoutCents,
          totalPoolCents,
          teamAUserId: currentUserId,
          teamAMemberId: currentMemberId,
          teamARosterId: myRosterId,
          teamAName: myName,
          teamBUserId: opponentUserId,
          teamBMemberId: opponentMemberId,
          teamBRosterId: opponentRosterId,
          teamBName: opponentName,
          lockDeadline,
        }),
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Proposal sent", description: "Your split proposal has been sent to your opponent" });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "championship-split"] });
      setProposeDialogOpen(false);
      setCounterDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to send proposal", variant: "destructive" });
    },
  });

  const retractMutation = useMutation({
    mutationFn: async (splitId: string) => {
      const res = await apiRequest("PATCH", `/api/leagues/${leagueId}/championship-split/${splitId}/retract`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Proposal retracted", description: "Your split proposal has been retracted" });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "championship-split"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to retract proposal", variant: "destructive" });
    },
  });

  const respondMutation = useMutation({
    mutationFn: async (data: { splitId: string; response: "accept" | "decline" }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/championship-split/respond`, data);
      return res.json();
    },
    onSuccess: (_, variables) => {
      toast({ 
        title: variables.response === "accept" ? "Split accepted" : "Split declined", 
        description: variables.response === "accept" 
          ? "The championship pot split has been confirmed!" 
          : "You declined the proposal. Original payouts will apply." 
      });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "championship-split"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to respond", variant: "destructive" });
    },
  });

  const handlePropose = () => {
    const winnerCents = Math.round(parseFloat(proposedWinnerDollars) * 100);
    const runnerUpCents = totalPoolCents - winnerCents;
    
    if (winnerCents < totalPoolCents * 0.1 || winnerCents > totalPoolCents * 0.9) {
      toast({ title: "Invalid split", description: "Each team must receive between 10% and 90% of the pool", variant: "destructive" });
      return;
    }
    
    proposeMutation.mutate({
      winnerPayoutCents: winnerCents,
      runnerUpPayoutCents: runnerUpCents,
      message: proposedMessage || undefined,
    });
  };

  const split = splitData?.split;
  const hasAgreed = split?.status === "agreed";
  const hasPendingProposal = split?.status === "pending_response" || split?.status === "countered";
  const isLocked = split?.isLocked;
  const isExpired = split?.isExpired;
  const canPropose = !splitData?.exists || split?.canPropose;
  const canRespond = split?.canRespond;

  const proposedWinnerCents = Math.round(parseFloat(proposedWinnerDollars || "0") * 100);
  const proposedRunnerUpCents = totalPoolCents - proposedWinnerCents;
  const guaranteedMinCents = Math.min(proposedWinnerCents, proposedRunnerUpCents);

  if (isLoading) {
    return (
      <Card data-testid="card-championship-split-loading">
        <CardContent className="pt-6">
          <div className="animate-pulse space-y-3">
            <div className="h-6 bg-muted rounded w-3/4"></div>
            <div className="h-4 bg-muted rounded w-1/2"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (hasAgreed) {
    return (
      <Card className="border-green-500 dark:border-green-700" data-testid="card-championship-split-agreed">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-yellow-500" />
            <CardTitle className="text-lg">Championship Split Agreed</CardTitle>
            <Badge variant="default" className="bg-green-500 text-white ml-auto">Confirmed</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="bg-green-50 dark:bg-green-950/30 rounded-lg p-4">
              <p className="text-sm font-medium mb-2">New Payout Structure:</p>
              <div className="flex justify-between items-center">
                <span>Winner:</span>
                <span className="font-bold">{formatWithConversion(split.agreedWinnerPayoutCents, currency)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>Runner-up:</span>
                <span className="font-bold">{formatWithConversion(split.agreedRunnerUpPayoutCents, currency)}</span>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Both teams are guaranteed at least {formatWithConversion(Math.min(split.agreedWinnerPayoutCents, split.agreedRunnerUpPayoutCents), currency)}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isLocked) {
    return (
      <Card className="border-yellow-500 dark:border-yellow-700" data-testid="card-championship-split-locked">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-500" />
            <CardTitle className="text-lg">Championship Week</CardTitle>
            <Badge variant="outline" className="ml-auto">Locked</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Games have started. Pot split negotiations are no longer available.
          </p>
          <div className="mt-3 p-3 bg-muted rounded-lg">
            <p className="text-sm font-medium">Original Payout Structure:</p>
            <div className="flex justify-between text-sm mt-1">
              <span>Winner: {formatWithConversion(originalWinnerPayoutCents, currency)}</span>
              <span>Runner-up: {formatWithConversion(originalRunnerUpPayoutCents, currency)}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card data-testid="card-championship-split">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Trophy className="h-5 w-5 text-yellow-500" />
            <CardTitle className="text-lg">Championship Week</CardTitle>
            {hasPendingProposal && (
              <Badge variant="outline" className="border-blue-500 text-blue-600 dark:text-blue-400 ml-auto">
                Proposal Pending
              </Badge>
            )}
          </div>
          <CardDescription>You've made the championship game!</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-3 bg-muted rounded-lg">
            <p className="text-sm font-medium mb-2">Current Payout Structure:</p>
            <div className="flex justify-between text-sm">
              <span>Winner: {formatWithConversion(originalWinnerPayoutCents, currency)}</span>
              <span>Runner-up: {formatWithConversion(originalRunnerUpPayoutCents, currency)}</span>
            </div>
          </div>

          {hasPendingProposal && split?.proposedByUserId !== currentUserId && (
            <div className="border border-blue-200 dark:border-blue-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-blue-500" />
                <span className="text-sm font-medium">{opponentName} proposed a pot split</span>
              </div>
              
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">If YOU win:</p>
                  <p className="font-medium">You: {formatWithConversion(split.proposedRunnerUpPayoutCents, currency)}</p>
                  <p className="text-muted-foreground text-xs">(was {formatWithConversion(originalWinnerPayoutCents, currency)})</p>
                </div>
                <div>
                  <p className="text-muted-foreground">If THEY win:</p>
                  <p className="font-medium">You: {formatWithConversion(split.proposedWinnerPayoutCents, currency)}</p>
                  <p className="text-muted-foreground text-xs">(was {formatWithConversion(originalRunnerUpPayoutCents, currency)})</p>
                </div>
              </div>

              {split.proposedMessage && (
                <div className="bg-muted/50 rounded p-2">
                  <p className="text-sm italic">"{split.proposedMessage}"</p>
                </div>
              )}

              <p className="text-sm text-green-600 dark:text-green-400">
                Your guaranteed minimum: {formatWithConversion(Math.min(split.proposedWinnerPayoutCents, split.proposedRunnerUpPayoutCents), currency)}
              </p>

              {split.proposalExpiresAt && (
                <CountdownDisplay expiresAt={split.proposalExpiresAt} />
              )}

              <div className="flex gap-2 flex-wrap">
                <Button 
                  onClick={() => respondMutation.mutate({ splitId: split.id, response: "accept" })}
                  disabled={respondMutation.isPending}
                  className="bg-green-600 hover:bg-green-700"
                  data-testid="button-accept-split"
                >
                  <Check className="h-4 w-4 mr-1" />
                  Accept
                </Button>
                <Button 
                  variant="outline"
                  onClick={() => {
                    setProposedWinnerDollars((split.proposedWinnerPayoutCents / 100).toString());
                    setCounterDialogOpen(true);
                  }}
                  disabled={split.counterCount >= 6}
                  data-testid="button-counter-split"
                >
                  Counter
                </Button>
                <Button 
                  variant="ghost"
                  onClick={() => respondMutation.mutate({ splitId: split.id, response: "decline" })}
                  disabled={respondMutation.isPending}
                  data-testid="button-decline-split"
                >
                  <X className="h-4 w-4 mr-1" />
                  Decline
                </Button>
              </div>
            </div>
          )}

          {hasPendingProposal && split?.proposedByUserId === currentUserId && (
            <div className="border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
              <p className="text-sm">
                Waiting for {opponentName} to respond to your proposal...
              </p>
              <div className="mt-2 text-sm text-muted-foreground">
                <p>Proposed: Winner {formatWithConversion(split.proposedWinnerPayoutCents, currency)} / Runner-up {formatWithConversion(split.proposedRunnerUpPayoutCents, currency)}</p>
              </div>
              {split.proposalExpiresAt && (
                <div className="mt-2">
                  <CountdownDisplay expiresAt={split.proposalExpiresAt} />
                </div>
              )}
              <div className="mt-3">
                <Button
                  variant="outline"
                  className="border-destructive text-destructive"
                  onClick={() => retractMutation.mutate(split.id)}
                  disabled={retractMutation.isPending}
                  data-testid="button-retract-proposal"
                >
                  <Undo2 className="h-4 w-4 mr-1" />
                  {retractMutation.isPending ? "Retracting..." : "Retract Proposal"}
                </Button>
              </div>
            </div>
          )}

          {split && split.counterCount >= SPLIT_CONSTRAINTS.maxCountersEach * 2 && (
            <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30" data-testid="card-max-counters-reached">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 dark:text-amber-300">
                Maximum counter-proposals reached ({SPLIT_CONSTRAINTS.maxCountersEach} per finalist). The original payout structure will be used unless a proposal is accepted.
              </p>
            </div>
          )}

          {canPropose && !hasPendingProposal && (
            <Button 
              onClick={() => setProposeDialogOpen(true)}
              variant="outline"
              className="w-full"
              data-testid="button-propose-split"
            >
              Propose Pot Split with Opponent
            </Button>
          )}

          <p className="text-xs text-muted-foreground">
            Both teams must agree to any split change. Original payouts remain if no agreement is reached. No fees for pot splits.
          </p>
        </CardContent>
      </Card>

      <Dialog open={proposeDialogOpen} onOpenChange={setProposeDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Propose Championship Split</DialogTitle>
            <DialogDescription>
              Total prize pool: {formatWithConversion(totalPoolCents, currency)}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg text-sm">
              <p className="font-medium mb-1">Current structure:</p>
              <p>Winner: {formatWithConversion(originalWinnerPayoutCents, currency)} ({Math.round(originalWinnerPayoutCents / totalPoolCents * 100)}%)</p>
              <p>Runner-up: {formatWithConversion(originalRunnerUpPayoutCents, currency)} ({Math.round(originalRunnerUpPayoutCents / totalPoolCents * 100)}%)</p>
            </div>

            <div className="space-y-2">
              <Label>Your proposed split:</Label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs text-muted-foreground">If YOU win:</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input 
                      type="number"
                      value={proposedWinnerDollars}
                      onChange={(e) => setProposedWinnerDollars(e.target.value)}
                      className="pl-7"
                      data-testid="input-proposed-winner"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">If THEY win:</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input 
                      type="number"
                      value={(proposedRunnerUpCents / 100).toFixed(2)}
                      readOnly
                      className="pl-7 bg-muted"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 border rounded-lg space-y-2 text-sm">
              <p className="font-medium">What this means:</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-muted-foreground">YOU WIN:</p>
                  <p>You get: {formatWithConversion(proposedWinnerCents, currency)}</p>
                  <p>They get: {formatWithConversion(proposedRunnerUpCents, currency)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">THEY WIN:</p>
                  <p>You get: {formatWithConversion(proposedRunnerUpCents, currency)}</p>
                  <p>They get: {formatWithConversion(proposedWinnerCents, currency)}</p>
                </div>
              </div>
              <p className="text-green-600 dark:text-green-400 mt-2">
                Guaranteed minimum for both: {formatWithConversion(guaranteedMinCents, currency)}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Optional message:</Label>
              <Textarea 
                value={proposedMessage}
                onChange={(e) => setProposedMessage(e.target.value)}
                placeholder="Let's both lock in some guaranteed money!"
                rows={2}
                data-testid="input-proposal-message"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setProposeDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handlePropose}
              disabled={proposeMutation.isPending}
              data-testid="button-send-proposal"
            >
              Send Proposal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={counterDialogOpen} onOpenChange={setCounterDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Counter Proposal</DialogTitle>
            <DialogDescription>
              Their proposal: {split ? formatWithConversion(split.proposedWinnerPayoutCents, currency) : ""} / {split ? formatWithConversion(split.proposedRunnerUpPayoutCents, currency) : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Your counter:</Label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs text-muted-foreground">If YOU win:</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input 
                      type="number"
                      value={proposedWinnerDollars}
                      onChange={(e) => setProposedWinnerDollars(e.target.value)}
                      className="pl-7"
                      data-testid="input-counter-winner"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">If THEY win:</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input 
                      type="number"
                      value={(proposedRunnerUpCents / 100).toFixed(2)}
                      readOnly
                      className="pl-7 bg-muted"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="text-sm">
              <p>Your guaranteed minimum: {formatWithConversion(guaranteedMinCents, currency)}</p>
              <p>Their guaranteed minimum: {formatWithConversion(guaranteedMinCents, currency)}</p>
            </div>

            <div className="space-y-2">
              <Label>Message:</Label>
              <Textarea 
                value={proposedMessage}
                onChange={(e) => setProposedMessage(e.target.value)}
                placeholder="How about this instead?"
                rows={2}
                data-testid="input-counter-message"
              />
            </div>

            {split && (
              <p className="text-xs text-muted-foreground">
                Counter proposals remaining: {6 - split.counterCount}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setCounterDialogOpen(false)}>Cancel</Button>
            <Button 
              onClick={handlePropose}
              disabled={proposeMutation.isPending}
              data-testid="button-send-counter"
            >
              Send Counter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
