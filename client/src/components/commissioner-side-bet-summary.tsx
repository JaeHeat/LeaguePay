import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Shield, Activity, DollarSign, TrendingUp, Calendar, Users } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";

interface SummaryData {
  thisWeek: {
    activeBets: number;
    totalWageredCents: number;
  };
  season: {
    totalBets: number;
    totalVolumeCents: number;
    feesGeneratedCents: number;
  };
  seasonYear: string;
  week?: number;
}

interface CommissionerSideBetSummaryProps {
  leagueId: string;
  currentWeek: number;
  currency: string;
}

export function CommissionerSideBetSummary({ leagueId, currentWeek, currency }: CommissionerSideBetSummaryProps) {
  const { formatWithConversion } = useCurrency();

  const { data: summary, isLoading } = useQuery<SummaryData>({
    queryKey: ["/api/leagues", leagueId, "sidebets/summary", currentWeek],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/sidebets/summary?week=${currentWeek}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch summary");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <Card data-testid="card-commissioner-summary">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            Side Bet Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-24 flex items-center justify-center text-muted-foreground">
            Loading...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <Card data-testid="card-commissioner-summary">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <CardTitle className="text-lg">Side Bet Summary</CardTitle>
              <CardDescription>Commissioner view (read-only)</CardDescription>
            </div>
          </div>
          <Badge variant="outline">{summary.seasonYear} Season</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium mb-2">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            Week {currentWeek}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-muted/50">
              <div className="text-2xl font-bold">{summary.thisWeek.activeBets}</div>
              <div className="text-xs text-muted-foreground">Active Bets</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/50">
              <div className="text-2xl font-bold">{formatWithConversion(summary.thisWeek.totalWageredCents, currency)}</div>
              <div className="text-xs text-muted-foreground">In Play</div>
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <div className="flex items-center gap-2 text-sm font-medium mb-2">
            <TrendingUp className="w-4 h-4 text-muted-foreground" />
            Season Totals
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <div className="text-xl font-bold">{summary.season.totalBets}</div>
              <div className="text-xs text-muted-foreground">Settled</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <div className="text-xl font-bold">{formatWithConversion(summary.season.totalVolumeCents, currency)}</div>
              <div className="text-xs text-muted-foreground">Volume</div>
            </div>
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <div className="text-xl font-bold">{formatWithConversion(summary.season.feesGeneratedCents, currency)}</div>
              <div className="text-xs text-muted-foreground">Fees</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-muted-foreground pt-2 border-t">
          Commissioners can view betting activity but cannot create, modify, or settle side bets. 
          All side bet actions are user-controlled.
        </div>
      </CardContent>
    </Card>
  );
}
