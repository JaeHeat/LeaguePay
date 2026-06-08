import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Crown, Trophy, Timer, TrendingUp, Flame, Target } from "lucide-react";
import { useCurrency } from "@/hooks/use-currency";
import type { League, Member } from "@shared/schema";

interface EmpirePotTrackerProps {
  league: League;
  members?: Member[];
  showCard?: boolean;
}

export function EmpirePotTracker({ league, members, showCard = true }: EmpirePotTrackerProps) {
  const { formatWithConversion } = useCurrency();
  
  if (!league.isEmpireLeague) return null;
  
  const currentYear = new Date().getFullYear();
  const startYear = league.empireStartYear || league.foundedYear || currentYear;
  const sunsetYear = startYear + (league.empireSunsetYears || 10);
  const yearsRemaining = sunsetYear - currentYear;
  const yearsElapsed = currentYear - startYear;
  const totalYears = league.empireSunsetYears || 10;
  const progressPercent = Math.min(100, (yearsElapsed / totalYears) * 100);
  
  const reigningChampion = members?.find(m => m.id === league.reigningChampionId);
  const isOneWinAway = league.consecutiveChampionships === 1;
  const empireWon = !!league.empireWonBy;
  
  const content = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-full bg-amber-500/10">
            <Crown className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <p className="text-sm font-medium">Empire Pot</p>
            <p className="text-2xl font-bold">
              {formatWithConversion(league.empirePotCents, league.currency || "USD")}
            </p>
          </div>
        </div>
        {empireWon ? (
          <Badge className="bg-amber-500 text-white">
            <Trophy className="w-3 h-3 mr-1" />
            Won in {league.empireWonYear}
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            <Timer className="w-3 h-3 mr-1" />
            {yearsRemaining} years left
          </Badge>
        )}
      </div>
      
      {!empireWon && (
        <>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Year {yearsElapsed + 1} of {totalYears}</span>
              <span>Sunset: {sunsetYear}</span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>
          
          {reigningChampion && (
            <div className={`p-3 rounded-lg ${isOneWinAway ? 'bg-amber-500/10 border border-amber-500/20' : 'bg-muted/50'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isOneWinAway ? (
                    <Flame className="w-4 h-4 text-amber-500" />
                  ) : (
                    <Target className="w-4 h-4 text-muted-foreground" />
                  )}
                  <div>
                    <p className="text-sm font-medium">Reigning Champion</p>
                    <p className="text-xs text-muted-foreground">{reigningChampion.displayName}</p>
                  </div>
                </div>
                <div className="text-right">
                  {isOneWinAway ? (
                    <Badge className="bg-amber-500 text-white animate-pulse">
                      1 WIN AWAY
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      {league.consecutiveChampionships || 0} consecutive
                    </Badge>
                  )}
                </div>
              </div>
              {isOneWinAway && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                  Another championship wins the entire Empire Pot!
                </p>
              )}
            </div>
          )}
          
          {!reigningChampion && (
            <div className="p-3 rounded-lg bg-muted/50">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No reigning champion yet</p>
              </div>
            </div>
          )}
          
          <div className="pt-2 border-t">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Contribution per season</span>
              <span className="font-medium">{league.empireContributionPercent || 50}% of pot</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Win back-to-back championships to claim the Empire Pot
            </p>
          </div>
        </>
      )}
      
      {empireWon && (
        <div className="p-3 rounded-lg bg-amber-500/10">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <p className="text-sm">
              <span className="font-medium">Empire conquered!</span>
              {" "}The league can restart with a new pot.
            </p>
          </div>
        </div>
      )}
    </div>
  );
  
  if (!showCard) return content;
  
  return (
    <Card data-testid="card-empire-pot">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Crown className="w-5 h-5 text-amber-500" />
          Empire League
        </CardTitle>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}

export function EmperorWatchBadge({ league }: { league: League }) {
  if (!league.isEmpireLeague || !league.reigningChampionId) return null;
  
  const isOneWinAway = league.consecutiveChampionships === 1;
  
  if (!isOneWinAway) return null;
  
  return (
    <Badge className="bg-amber-500 text-white animate-pulse" data-testid="badge-emperor-watch">
      <Flame className="w-3 h-3 mr-1" />
      Emperor Watch
    </Badge>
  );
}

export function EmpirePotBadge({ league }: { league: League }) {
  const { formatWithConversion } = useCurrency();
  
  if (!league.isEmpireLeague) return null;
  
  return (
    <Badge variant="outline" className="text-amber-600 border-amber-500/50" data-testid="badge-empire-pot">
      <Crown className="w-3 h-3 mr-1" />
      {formatWithConversion(league.empirePotCents, league.currency || "USD")}
    </Badge>
  );
}
