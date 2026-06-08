import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Shield, Star, Calendar, Users, DollarSign, MessageSquare, Clock, Scale, Folder } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { AuditLog } from "@shared/schema";

export interface CommissionerProfile {
  id: string;
  firstName: string | null;
  lastName?: string | null;
  email: string | null;
  profileImageUrl: string | null;
  commissionerSince: Date | string | null;
  leaguesCommissioned: number;
  seasonsCommissioned: number;
  totalPayoutsProcessed: number;
  commissionerRating: number | null;
  commissionerReviewCount: number;
}

interface CommissionerReputationProps {
  commissioner: CommissionerProfile;
  leagueId?: string;
  showAuditTrail?: boolean;
}

function getRatingStars(rating: number | null | undefined): number {
  if (!rating) return 0;
  return Math.round(rating / 20);
}

function getReputationBadge(seasonsCommissioned: number): { label: string; color: string } {
  if (seasonsCommissioned >= 20) return { label: "Legendary", color: "bg-amber-500" };
  if (seasonsCommissioned >= 10) return { label: "Veteran", color: "bg-purple-500" };
  if (seasonsCommissioned >= 5) return { label: "Experienced", color: "bg-blue-500" };
  if (seasonsCommissioned >= 2) return { label: "Established", color: "bg-green-500" };
  return { label: "New", color: "bg-gray-500" };
}

export function CommissionerReputationCard({ commissioner, leagueId, showAuditTrail = false }: CommissionerReputationProps) {
  const stars = getRatingStars(commissioner.commissionerRating);
  const badge = getReputationBadge(commissioner.seasonsCommissioned || 0);
  
  const { data: auditLogs } = useQuery<AuditLog[]>({
    queryKey: ["/api/leagues", leagueId, "audit-log"],
    enabled: showAuditTrail && !!leagueId,
  });
  
  const commissionerSince = commissioner.commissionerSince 
    ? new Date(commissioner.commissionerSince).getFullYear()
    : null;
  
  return (
    <Card data-testid="card-commissioner-reputation">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          Commissioner Profile
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-3">
          <Avatar className="w-12 h-12">
            <AvatarImage src={commissioner.profileImageUrl || undefined} />
            <AvatarFallback>
              {(commissioner.firstName?.[0] || commissioner.email?.[0] || "C").toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium">
                {commissioner.firstName || commissioner.email?.split("@")[0] || "Commissioner"}
              </p>
              <Badge className={`${badge.color} text-white`}>
                {badge.label}
              </Badge>
            </div>
            {commissionerSince && (
              <p className="text-xs text-muted-foreground">
                Commissioner since {commissionerSince}
              </p>
            )}
          </div>
        </div>
        
        {commissioner.commissionerRating && commissioner.commissionerReviewCount > 0 && (
          <div className="flex items-center gap-2">
            <div className="flex">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className={`w-4 h-4 ${i <= stars ? "text-amber-500 fill-amber-500" : "text-muted-foreground"}`}
                />
              ))}
            </div>
            <span className="text-sm text-muted-foreground">
              ({commissioner.commissionerReviewCount} review{commissioner.commissionerReviewCount !== 1 ? "s" : ""})
            </span>
          </div>
        )}
        
        <div className="grid grid-cols-2 gap-3">
          <div className="p-2 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Leagues</span>
            </div>
            <p className="text-lg font-semibold">{commissioner.leaguesCommissioned || 0}</p>
          </div>
          <div className="p-2 rounded-lg bg-muted/50">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Seasons</span>
            </div>
            <p className="text-lg font-semibold">{commissioner.seasonsCommissioned || 0}</p>
          </div>
          <div className="p-2 rounded-lg bg-muted/50 col-span-2">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Payouts Processed</span>
            </div>
            <p className="text-lg font-semibold">{commissioner.totalPayoutsProcessed || 0}</p>
          </div>
        </div>
        
        {showAuditTrail && auditLogs && auditLogs.length > 0 && (
          <div className="pt-3 border-t">
            <p className="text-sm font-medium mb-2 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Recent Activity
            </p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="text-xs p-2 rounded bg-muted/30">
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-medium">{log.action}</span>
                    <span className="text-muted-foreground whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : ""}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{log.entityType}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CommissionerBadge({ commissioner }: { commissioner: CommissionerProfile }) {
  const badge = getReputationBadge(commissioner.seasonsCommissioned || 0);
  const stars = getRatingStars(commissioner.commissionerRating);
  
  return (
    <div className="flex items-center gap-2" data-testid="badge-commissioner">
      <Badge className={`${badge.color} text-white`}>
        <Shield className="w-3 h-3 mr-1" />
        {badge.label}
      </Badge>
      {stars > 0 && (
        <div className="flex">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star
              key={i}
              className={`w-3 h-3 ${i <= stars ? "text-amber-500 fill-amber-500" : "text-muted-foreground/30"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
