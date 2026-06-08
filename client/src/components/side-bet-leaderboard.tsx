import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Trophy, Medal, TrendingUp, TrendingDown } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

interface LeaderboardEntry {
  memberId: string;
  displayName: string;
  avatarUrl: string | null;
  record: string;
  wins: number;
  losses: number;
  winRate: number;
  profitCents: number;
  totalWageredCents: number;
}

interface LeaderboardResponse {
  rankings: LeaderboardEntry[];
  leagueTotals: {
    totalPotCents: number;
    feesCollectedCents: number;
    totalBets: number;
  };
  seasonYear: string;
}

interface SideBetLeaderboardProps {
  leagueId: string;
  seasonYear: string;
  currency: string;
}

export function SideBetLeaderboard({ leagueId, seasonYear, currency }: SideBetLeaderboardProps) {
  const { formatWithConversion } = useCurrency();

  const { data: leaderboard, isLoading } = useQuery<LeaderboardResponse>({
    queryKey: ["/api/leagues", leagueId, "sidebets/leaderboard", seasonYear],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/sidebets/leaderboard?seasonYear=${seasonYear}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch leaderboard");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <Card data-testid="card-leaderboard">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Trophy className="w-5 h-5 text-primary" />
            Side Bet Leaderboard
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-32 flex items-center justify-center text-muted-foreground">
            Loading...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!leaderboard || leaderboard.rankings.length === 0) {
    return (
      <Card data-testid="card-leaderboard">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Trophy className="w-5 h-5 text-primary" />
            Side Bet Leaderboard
          </CardTitle>
          <CardDescription>No settled bets yet this season</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card data-testid="card-leaderboard">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <div>
              <CardTitle className="text-lg">Side Bet Leaderboard</CardTitle>
              <CardDescription>{seasonYear} Season</CardDescription>
            </div>
          </div>
          <Badge variant="outline" data-testid="badge-total-bets">
            {leaderboard.leagueTotals.totalBets} bets settled
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {leaderboard.rankings.slice(0, 10).map((entry, index) => (
            <div 
              key={entry.memberId}
              className="flex items-center gap-3 p-2 rounded-lg hover-elevate"
              data-testid={`row-leaderboard-${entry.memberId}`}
            >
              <div className="w-6 text-center font-bold">
                {index === 0 && <span className="text-yellow-500">1</span>}
                {index === 1 && <span className="text-gray-400">2</span>}
                {index === 2 && <span className="text-amber-700">3</span>}
                {index > 2 && <span className="text-muted-foreground">{index + 1}</span>}
              </div>
              <Avatar className="w-8 h-8">
                <AvatarImage src={entry.avatarUrl || undefined} />
                <AvatarFallback>{entry.displayName[0]}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{entry.displayName}</div>
                <div className="text-xs text-muted-foreground">
                  {entry.record} ({entry.winRate}% win rate)
                </div>
              </div>
              <div className="text-right">
                <div className={`font-medium flex items-center gap-1 ${entry.profitCents >= 0 ? "text-green-600" : "text-red-500"}`}>
                  {entry.profitCents >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                  {entry.profitCents >= 0 ? "+" : ""}{formatWithConversion(entry.profitCents, currency)}
                </div>
                <div className="text-xs text-muted-foreground">
                  wagered {formatWithConversion(entry.totalWageredCents, currency)}
                </div>
              </div>
            </div>
          ))}
        </div>
        
        <div className="mt-4 pt-3 border-t text-sm text-muted-foreground">
          <div className="flex justify-between">
            <span>Total Pot:</span>
            <span className="font-medium text-foreground">
              {formatWithConversion(leaderboard.leagueTotals.totalPotCents, currency)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
