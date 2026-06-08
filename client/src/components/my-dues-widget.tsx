import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Trophy, Clock, ArrowRight, 
  AlertTriangle, CreditCard
} from "lucide-react";
import { formatDistanceToNow, isPast } from "date-fns";
import type { Member } from "@shared/schema";

interface LeagueWithDues {
  id: string;
  name: string;
  avatarUrl?: string | null;
  season: string;
  sport?: string | null;
  currency?: string | null;
  buyIn: number;
  requiredYearsUpfront?: number | null;
  draftDate?: string | null;
  currentMember?: Member;
  amountDue: number;
}

interface MyDuesWidgetProps {
  userId: string;
  formatWithConversion: (amount: number, currency: string) => string;
}

export function MyDuesWidget({ userId, formatWithConversion }: MyDuesWidgetProps) {
  const { data: duesData, isLoading } = useQuery<{
    unpaidLeagues: LeagueWithDues[];
    totalDue: number;
  }>({
    queryKey: ["/api/my-dues"],
    enabled: !!userId,
  });

  if (isLoading) {
    return (
      <Card data-testid="card-my-dues-loading">
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-60" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!duesData || duesData.unpaidLeagues.length === 0) {
    return null;
  }

  const { unpaidLeagues } = duesData;
  
  const totalsByCurrency = unpaidLeagues.reduce((acc, league) => {
    const currency = league.currency || "USD";
    acc[currency] = (acc[currency] || 0) + league.amountDue;
    return acc;
  }, {} as Record<string, number>);
  
  const currencies = Object.keys(totalsByCurrency);
  const hasMultipleCurrencies = currencies.length > 1;

  return (
    <Card className="border-warning/50 bg-warning/5" data-testid="card-my-dues">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="w-5 h-5 text-warning" />
              Outstanding Dues
            </CardTitle>
            <CardDescription className="mt-1" data-testid="text-dues-count">
              You have unpaid buy-ins in {unpaidLeagues.length} league{unpaidLeagues.length !== 1 ? "s" : ""}
            </CardDescription>
          </div>
          <div className="text-right">
            {hasMultipleCurrencies ? (
              <div className="space-y-1" data-testid="text-total-due">
                {currencies.map(currency => (
                  <p key={currency} className="text-lg font-bold text-warning">
                    {formatWithConversion(totalsByCurrency[currency] * 100, currency)}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-2xl font-bold text-warning" data-testid="text-total-due">
                {formatWithConversion(totalsByCurrency[currencies[0]] * 100, currencies[0])}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Total due</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {unpaidLeagues.map((league) => {
          const draftDate = league.draftDate ? new Date(league.draftDate) : null;
          const draftPassed = draftDate ? isPast(draftDate) : false;
          const isUrgent = draftDate && !draftPassed;

          return (
            <div 
              key={league.id}
              className="flex items-center justify-between p-4 rounded-lg border bg-card flex-wrap gap-3"
              data-testid={`row-due-${league.id}`}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {league.avatarUrl ? (
                    <img 
                      src={league.avatarUrl} 
                      alt={league.name}
                      className="w-12 h-12 rounded-lg object-cover"
                    />
                  ) : (
                    <Trophy className="w-6 h-6 text-primary" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium" data-testid={`text-league-name-${league.id}`}>{league.name}</p>
                    {isUrgent && (
                      <Badge variant="outline" className="text-warning border-warning gap-1" data-testid={`badge-urgent-${league.id}`}>
                        <Clock className="w-3 h-3" />
                        Due soon
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {league.season} {league.sport?.toUpperCase()}
                    {draftDate && !draftPassed && (
                      <span className="ml-2" data-testid={`text-draft-${league.id}`}>
                        • Draft {formatDistanceToNow(draftDate, { addSuffix: true })}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="font-bold text-lg" data-testid={`text-amount-${league.id}`}>
                    {formatWithConversion(league.amountDue * 100, league.currency || "USD")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(league.requiredYearsUpfront || 1) > 1 
                      ? `${league.requiredYearsUpfront} years` 
                      : "1 year"}
                  </p>
                </div>
                <Link 
                  href={`/pay/${league.id}${league.currentMember ? `?member=${league.currentMember.id}` : ""}`}
                  data-testid={`link-pay-${league.id}`}
                >
                  <Button className="gap-2" data-testid={`button-pay-${league.id}`}>
                    <CreditCard className="w-4 h-4" />
                    Pay Now
                  </Button>
                </Link>
              </div>
            </div>
          );
        })}

        {unpaidLeagues.length > 3 && (
          <Link href="/wallet" data-testid="link-view-all-dues">
            <Button variant="outline" className="w-full gap-2" data-testid="button-view-all-dues">
              View All Dues
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
