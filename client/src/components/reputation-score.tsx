import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, Shield, Clock, UserCheck, AlertTriangle, Star, Award, TrendingUp, Calendar } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface ReputationData {
  userId: string;
  displayName: string;
  profileImageUrl: string | null;
  overallScore: number;
  totalLeagues: number;
  yearsActive: number;
  paymentHistory: {
    totalPayments: number;
    onTimePayments: number;
    latePayments: number;
    onTimeRate: number;
  };
  orphanHistory: {
    teamsAbandoned: number;
    dishonorable: boolean;
  };
  badges: string[];
}

interface ReputationScoreProps {
  userId?: string;
  compact?: boolean;
}

function getScoreColor(score: number): string {
  if (score >= 90) return "text-green-500";
  if (score >= 70) return "text-yellow-500";
  if (score >= 50) return "text-orange-500";
  return "text-red-500";
}

function getScoreLabel(score: number): string {
  if (score >= 95) return "Excellent";
  if (score >= 80) return "Good";
  if (score >= 60) return "Fair";
  if (score >= 40) return "Poor";
  return "At Risk";
}

function getBadgeVariant(badge: string): "default" | "secondary" | "destructive" | "outline" {
  if (badge.includes("Elite") || badge.includes("Always On Time") || badge.includes("Veteran")) {
    return "default";
  }
  if (badge.includes("At Risk") || badge.includes("Abandonment")) {
    return "destructive";
  }
  if (badge.includes("Good") || badge.includes("Reliable") || badge.includes("Committed")) {
    return "secondary";
  }
  return "outline";
}

export function ReputationScore({ userId, compact = false }: ReputationScoreProps) {
  const endpoint = userId ? `/api/user/${userId}/reputation` : "/api/user/reputation";
  
  const { data: reputation, isLoading, error } = useQuery<ReputationData>({
    queryKey: [endpoint],
  });

  if (isLoading) {
    return compact ? (
      <div className="flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    ) : (
      <Card>
        <CardContent className="pt-6 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (error || !reputation) {
    return null;
  }

  if (compact) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1 cursor-help" data-testid="reputation-compact">
            <Shield className={`w-4 h-4 ${getScoreColor(reputation.overallScore)}`} />
            <span className={`text-sm font-medium ${getScoreColor(reputation.overallScore)}`}>
              {reputation.overallScore}
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[250px]">
          <div className="space-y-2">
            <div className="font-medium">{getScoreLabel(reputation.overallScore)} Reputation</div>
            <div className="text-xs text-muted-foreground">
              {reputation.paymentHistory.onTimeRate}% on-time payments
              {reputation.orphanHistory.teamsAbandoned > 0 && (
                <span className="text-destructive"> · {reputation.orphanHistory.teamsAbandoned} abandoned</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {reputation.badges.slice(0, 3).map((badge) => (
                <Badge key={badge} variant={getBadgeVariant(badge)} className="text-xs">
                  {badge}
                </Badge>
              ))}
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Card data-testid="reputation-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarImage src={reputation.profileImageUrl || undefined} />
              <AvatarFallback>{reputation.displayName[0]}</AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-base">{reputation.displayName}</CardTitle>
              <CardDescription className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {reputation.yearsActive > 0 
                  ? `${reputation.yearsActive} year${reputation.yearsActive !== 1 ? 's' : ''} on platform`
                  : 'New member'}
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Shield className={`w-6 h-6 ${getScoreColor(reputation.overallScore)}`} />
            <div className="text-right">
              <p className={`text-2xl font-bold ${getScoreColor(reputation.overallScore)}`}>
                {reputation.overallScore}
              </p>
              <p className="text-xs text-muted-foreground">{getScoreLabel(reputation.overallScore)}</p>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-muted-foreground">Reputation Score</span>
            <span className="text-sm font-medium">{reputation.overallScore}/100</span>
          </div>
          <Progress 
            value={reputation.overallScore} 
            className="h-2"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Clock className="w-4 h-4" />
              Payment History
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold">{reputation.paymentHistory.onTimeRate}%</span>
              <span className="text-xs text-muted-foreground">on-time</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {reputation.paymentHistory.onTimePayments}/{reputation.paymentHistory.totalPayments} payments
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <TrendingUp className="w-4 h-4" />
              League Activity
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold">{reputation.totalLeagues}</span>
              <span className="text-xs text-muted-foreground">leagues</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {reputation.yearsActive} year{reputation.yearsActive !== 1 ? 's' : ''} active
            </p>
          </div>
        </div>

        {reputation.orphanHistory.teamsAbandoned > 0 && (
          <div className="flex items-center gap-2 p-2 rounded bg-destructive/10 border border-destructive/20">
            <AlertTriangle className="w-4 h-4 text-destructive" />
            <div className="text-sm">
              <span className="font-medium text-destructive">
                {reputation.orphanHistory.teamsAbandoned} team{reputation.orphanHistory.teamsAbandoned !== 1 ? 's' : ''} abandoned
              </span>
              {reputation.orphanHistory.dishonorable && (
                <span className="text-destructive"> (dishonorable)</span>
              )}
            </div>
          </div>
        )}

        {reputation.badges.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground flex items-center gap-1">
              <Award className="w-4 h-4" />
              Badges
            </p>
            <div className="flex flex-wrap gap-2">
              {reputation.badges.map((badge) => (
                <Badge 
                  key={badge} 
                  variant={getBadgeVariant(badge)}
                  data-testid={`badge-${badge.toLowerCase().replace(/\s+/g, '-')}`}
                >
                  {badge}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ReputationBadge({ userId }: { userId: string }) {
  return <ReputationScore userId={userId} compact={true} />;
}
