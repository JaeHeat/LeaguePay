import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, DollarSign, Target, Check, X, TrendingUp, TrendingDown, Trophy, Activity, Loader2 } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";
import { BettingTierCard } from "./betting-tier-card";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface Challenge {
  id: string;
  challengerId: string;
  challengerName: string;
  challengerAvatarUrl: string | null;
  opponentId: string;
  opponentName: string;
  opponentAvatarUrl: string | null;
  week: number;
  betType: string;
  amountCents: number;
  handicapPoints: number | null;
  handicapFavorId: string | null;
  overUnderLine: number | null;
  overUnderPick: string | null;
  marginRequired: number | null;
  status: string;
  winnerId: string | null;
  challengerScore: number | null;
  opponentScore: number | null;
  payoutAmountCents: number | null;
  feeAmountCents: number | null;
  createdAt: string;
  expiresAt: string;
}

interface BettingStats {
  wins: number;
  losses: number;
  totalWagered: number;
  profit: number;
}

interface MyBetsData {
  activeBets: Challenge[];
  pendingChallenges: Challenge[];
  seasonStats: BettingStats;
}

interface MyActiveBetsProps {
  leagueId: string;
  currentWeek: number;
  seasonYear: string;
  currency: string;
  currentMemberId: string;
}

const betTypeLabels: Record<string, string> = {
  straight_up: "Straight Up",
  point_spread: "Point Spread",
  over_under: "Over/Under",
  margin: "Margin of Victory",
  highest_player: "Highest Player",
};

function formatTimeRemaining(expiresAt: string): string {
  const now = new Date();
  const expires = new Date(expiresAt);
  const diffMs = expires.getTime() - now.getTime();
  
  if (diffMs < 0) return "Expired";
  
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  
  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  
  return `${hours}h ${minutes}m`;
}

export function MyActiveBets({ leagueId, currentWeek, seasonYear, currency, currentMemberId }: MyActiveBetsProps) {
  const { formatWithConversion } = useCurrency();
  const { toast } = useToast();

  const { data, isLoading, refetch } = useQuery<MyBetsData>({
    queryKey: ["/api/leagues", leagueId, "sidebets/my-bets"],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/sidebets/my-bets`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch my bets");
      return res.json();
    },
  });

  const respondMutation = useMutation({
    mutationFn: async ({ challengeId, action }: { challengeId: string; action: "accept" | "decline" }) => {
      await apiRequest("POST", `/api/leagues/${leagueId}/challenges/${challengeId}/${action}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "sidebets/my-bets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "challenges"] });
      toast({
        title: "Response recorded",
        description: "The challenge has been updated.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <Card data-testid="card-my-active-bets">
        <CardContent className="p-8 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const activeBets = data?.activeBets || [];
  const pendingChallenges = data?.pendingChallenges || [];
  const stats = data?.seasonStats || { wins: 0, losses: 0, totalWagered: 0, profit: 0 };

  const incomingChallenges = pendingChallenges.filter(c => c.opponentId === currentMemberId);
  const outgoingChallenges = pendingChallenges.filter(c => c.challengerId === currentMemberId);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <Card data-testid="card-season-stats">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Trophy className="w-5 h-5 text-primary" />
              Season Record
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className="text-2xl font-bold">
                  {stats.wins}-{stats.losses}
                </div>
                <div className="text-sm text-muted-foreground">Record</div>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <div className={`text-2xl font-bold flex items-center justify-center gap-1 ${stats.profit >= 0 ? "text-green-600" : "text-red-500"}`}>
                  {stats.profit >= 0 ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                  {stats.profit >= 0 ? "+" : ""}{formatWithConversion(stats.profit, currency)}
                </div>
                <div className="text-sm text-muted-foreground">Profit/Loss</div>
              </div>
            </div>
            <div className="mt-3 text-sm text-muted-foreground text-center">
              Total wagered: {formatWithConversion(stats.totalWagered, currency)}
            </div>
          </CardContent>
        </Card>

        <BettingTierCard />
      </div>

      <Tabs defaultValue="active" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="active" data-testid="tab-active-bets">
            Active ({activeBets.length})
          </TabsTrigger>
          <TabsTrigger value="incoming" data-testid="tab-incoming">
            Incoming ({incomingChallenges.length})
          </TabsTrigger>
          <TabsTrigger value="outgoing" data-testid="tab-outgoing">
            Sent ({outgoingChallenges.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4 space-y-3">
          {activeBets.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">
                <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                No active bets this week
              </CardContent>
            </Card>
          ) : (
            activeBets.map((bet) => (
              <BetCard 
                key={bet.id} 
                bet={bet} 
                currency={currency} 
                currentMemberId={currentMemberId}
                formatWithConversion={formatWithConversion}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="incoming" className="mt-4 space-y-3">
          {incomingChallenges.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">
                <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                No pending challenges
              </CardContent>
            </Card>
          ) : (
            incomingChallenges.map((challenge) => (
              <ChallengeCard
                key={challenge.id}
                challenge={challenge}
                currency={currency}
                formatWithConversion={formatWithConversion}
                onRespond={(action) => respondMutation.mutate({ challengeId: challenge.id, action })}
                isPending={respondMutation.isPending}
                type="incoming"
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="outgoing" className="mt-4 space-y-3">
          {outgoingChallenges.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-muted-foreground">
                <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                No sent challenges
              </CardContent>
            </Card>
          ) : (
            outgoingChallenges.map((challenge) => (
              <ChallengeCard
                key={challenge.id}
                challenge={challenge}
                currency={currency}
                formatWithConversion={formatWithConversion}
                type="outgoing"
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function BetCard({ bet, currency, currentMemberId, formatWithConversion }: {
  bet: Challenge;
  currency: string;
  currentMemberId: string;
  formatWithConversion: (cents: number, currency: string) => string;
}) {
  const isChallenger = bet.challengerId === currentMemberId;
  const opponentName = isChallenger ? bet.opponentName : bet.challengerName;
  const opponentAvatar = isChallenger ? bet.opponentAvatarUrl : bet.challengerAvatarUrl;

  return (
    <Card data-testid={`card-bet-${bet.id}`} className="hover-elevate">
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={opponentAvatar || undefined} />
              <AvatarFallback>{opponentName[0]}</AvatarFallback>
            </Avatar>
            <div>
              <div className="font-medium">vs {opponentName}</div>
              <div className="text-sm text-muted-foreground flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {betTypeLabels[bet.betType] || bet.betType}
                </Badge>
                <span>Week {bet.week}</span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-semibold">{formatWithConversion(bet.amountCents, currency)}</div>
            <div className="text-sm text-muted-foreground">
              {bet.status === "accepted" && (
                <Badge variant="secondary">In Progress</Badge>
              )}
              {bet.status === "settled" && (
                <Badge variant={bet.winnerId === currentMemberId ? "default" : "secondary"}>
                  {bet.winnerId === currentMemberId ? "Won" : "Lost"}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ChallengeCard({ 
  challenge, 
  currency, 
  formatWithConversion, 
  onRespond, 
  isPending,
  type 
}: {
  challenge: Challenge;
  currency: string;
  formatWithConversion: (cents: number, currency: string) => string;
  onRespond?: (action: "accept" | "decline") => void;
  isPending?: boolean;
  type: "incoming" | "outgoing";
}) {
  const otherName = type === "incoming" ? challenge.challengerName : challenge.opponentName;
  const otherAvatar = type === "incoming" ? challenge.challengerAvatarUrl : challenge.opponentAvatarUrl;
  const timeRemaining = formatTimeRemaining(challenge.expiresAt);

  return (
    <Card data-testid={`card-challenge-${challenge.id}`} className="hover-elevate">
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={otherAvatar || undefined} />
              <AvatarFallback>{otherName[0]}</AvatarFallback>
            </Avatar>
            <div>
              <div className="font-medium">
                {type === "incoming" ? `From ${otherName}` : `To ${otherName}`}
              </div>
              <div className="text-sm text-muted-foreground flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="text-xs">
                  {betTypeLabels[challenge.betType] || challenge.betType}
                </Badge>
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {timeRemaining}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right mr-2">
              <div className="font-semibold">{formatWithConversion(challenge.amountCents, currency)}</div>
            </div>
            {type === "incoming" && onRespond && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onRespond("decline")}
                  disabled={isPending}
                  data-testid={`button-decline-${challenge.id}`}
                >
                  <X className="w-4 h-4" />
                </Button>
                <Button
                  size="sm"
                  onClick={() => onRespond("accept")}
                  disabled={isPending}
                  data-testid={`button-accept-${challenge.id}`}
                >
                  <Check className="w-4 h-4 mr-1" />
                  Accept
                </Button>
              </>
            )}
            {type === "outgoing" && (
              <Badge variant="outline">Pending</Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
