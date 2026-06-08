import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { ChevronDown, Trophy, Medal, DollarSign, Zap, Award, BookOpen } from "lucide-react";
import { useState } from "react";

interface LeagueRecords {
  leagueId: string;
  leagueName: string;
  leagueType: string;
  totalSeasons: number;
  champions: Array<{
    season: string;
    year: number;
    memberId: number;
    memberName: string;
  }>;
  mostChampionships: Array<{
    memberId: number;
    memberName: string;
    championships: number;
  }>;
  mostWeeklyWins: Array<{
    memberId: number;
    memberName: string;
    weeklyWins: number;
  }>;
  allTimeEarnings: Array<{
    memberId: number;
    memberName: string;
    totalEarnings: number;
  }>;
  awardsByType: Record<string, Array<{
    season: string;
    memberId: number;
    memberName: string;
  }>>;
  records: {
    totalPrizePoolPaid: number;
    totalWeeklyWinners: number;
    totalSeasonAwards: number;
  };
}

interface LeagueRecordsProps {
  leagueId: string;
  leagueType: string;
}

export function LeagueRecords({ leagueId, leagueType }: LeagueRecordsProps) {
  const [isOpen, setIsOpen] = useState(false);
  
  const { data: records, isLoading, error } = useQuery<LeagueRecords>({
    queryKey: ["/api/leagues", leagueId, "records"],
    enabled: isOpen,
  });

  if (leagueType !== "dynasty") {
    return null;
  }

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover-elevate" data-testid="trigger-league-records">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-amber-500" />
                <CardTitle className="text-lg">League Record Book</CardTitle>
              </div>
              <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </div>
            <CardDescription>
              All-time records, champions, and achievements
            </CardDescription>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-6">
            {isLoading && (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            )}
            
            {error && (
              <div className="text-center py-4 text-muted-foreground">
                Failed to load records
              </div>
            )}
            
            {records && (
              <>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 rounded-lg bg-muted/50">
                    <p className="text-2xl font-bold" data-testid="text-total-seasons">
                      {records.totalSeasons}
                    </p>
                    <p className="text-xs text-muted-foreground">Seasons</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-muted/50">
                    <p className="text-2xl font-bold text-green-500" data-testid="text-total-paid">
                      ${(records.records.totalPrizePoolPaid / 100).toLocaleString()}
                    </p>
                    <p className="text-xs text-muted-foreground">Total Paid Out</p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-muted/50">
                    <p className="text-2xl font-bold" data-testid="text-weekly-winners">
                      {records.records.totalWeeklyWinners}
                    </p>
                    <p className="text-xs text-muted-foreground">Weekly Wins</p>
                  </div>
                </div>

                {records.mostChampionships.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-medium flex items-center gap-2 text-sm">
                      <Trophy className="w-4 h-4 text-yellow-500" />
                      Most Championships
                    </h4>
                    <div className="space-y-1">
                      {records.mostChampionships.map((member, index) => (
                        <div 
                          key={member.memberId} 
                          className="flex items-center justify-between p-2 rounded bg-muted/30"
                          data-testid={`record-championships-${member.memberId}`}
                        >
                          <div className="flex items-center gap-2">
                            {index === 0 && <Medal className="w-4 h-4 text-yellow-500" />}
                            {index === 1 && <Medal className="w-4 h-4 text-slate-400" />}
                            {index === 2 && <Medal className="w-4 h-4 text-amber-600" />}
                            <span className="text-sm">{member.memberName}</span>
                          </div>
                          <Badge variant="secondary" className="text-xs">
                            {member.championships} {member.championships === 1 ? 'title' : 'titles'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {records.allTimeEarnings.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-medium flex items-center gap-2 text-sm">
                      <DollarSign className="w-4 h-4 text-green-500" />
                      All-Time Earnings
                    </h4>
                    <div className="space-y-1">
                      {records.allTimeEarnings.slice(0, 5).map((member, index) => (
                        <div 
                          key={member.memberId} 
                          className="flex items-center justify-between p-2 rounded bg-muted/30"
                          data-testid={`record-earnings-${member.memberId}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground text-xs w-4">#{index + 1}</span>
                            <span className="text-sm">{member.memberName}</span>
                          </div>
                          <span className="text-sm font-medium text-green-500">
                            ${(member.totalEarnings / 100).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {records.mostWeeklyWins.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-medium flex items-center gap-2 text-sm">
                      <Zap className="w-4 h-4 text-blue-500" />
                      Most Weekly High Scores
                    </h4>
                    <div className="space-y-1">
                      {records.mostWeeklyWins.map((member, index) => (
                        <div 
                          key={member.memberId} 
                          className="flex items-center justify-between p-2 rounded bg-muted/30"
                          data-testid={`record-weekly-${member.memberId}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground text-xs w-4">#{index + 1}</span>
                            <span className="text-sm">{member.memberName}</span>
                          </div>
                          <Badge variant="outline" className="text-xs">
                            {member.weeklyWins} wins
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {records.champions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-medium flex items-center gap-2 text-sm">
                      <Award className="w-4 h-4 text-purple-500" />
                      Championship History
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {records.champions.map((champion) => (
                        <Badge 
                          key={`${champion.season}-${champion.memberId}`}
                          variant="outline"
                          className="flex items-center gap-1"
                          data-testid={`champion-${champion.season}`}
                        >
                          <Trophy className="w-3 h-3 text-yellow-500" />
                          {champion.year}: {champion.memberName}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {records.totalSeasons === 0 && records.champions.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p>No records yet. Complete your first season to start building history!</p>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
