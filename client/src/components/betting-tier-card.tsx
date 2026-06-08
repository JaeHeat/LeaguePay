import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Crown, Star, Medal, Award, TrendingUp } from "lucide-react";
import type { BettingTier } from "@shared/schema";
import { BETTING_TIER_FEES, BETTING_TIER_THRESHOLDS } from "@shared/schema";

interface BettingTierResponse {
  currentTier: BettingTier;
  feeRate: number;
  rolling30DayVolumeCents: number;
  nextTier: BettingTier | null;
  volumeToNextTier: number | null;
}

const tierInfo: Record<BettingTier, { name: string; color: string; icon: typeof Crown }> = {
  bronze: { name: "Bronze", color: "bg-amber-700 text-white", icon: Medal },
  silver: { name: "Silver", color: "bg-gray-400 text-white", icon: Star },
  gold: { name: "Gold", color: "bg-yellow-500 text-white", icon: Crown },
  platinum: { name: "Platinum", color: "bg-cyan-500 text-white", icon: Award },
  diamond: { name: "Diamond", color: "bg-blue-500 text-white", icon: Crown },
};

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function BettingTierCard() {
  const { data: tier, isLoading } = useQuery<BettingTierResponse>({
    queryKey: ["/api/users/me/betting-tier"],
  });

  if (isLoading) {
    return (
      <Card data-testid="card-betting-tier">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-muted-foreground" />
            <CardTitle className="text-lg">Your Betting Tier</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-24 flex items-center justify-center text-muted-foreground">
            Loading...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!tier) {
    return null;
  }

  const { currentTier, feeRate, rolling30DayVolumeCents, nextTier, volumeToNextTier } = tier;
  const info = tierInfo[currentTier];
  const TierIcon = info.icon;
  
  let progressPercent = 100;
  if (nextTier && volumeToNextTier !== null) {
    const currentThreshold = BETTING_TIER_THRESHOLDS[currentTier];
    const nextThreshold = BETTING_TIER_THRESHOLDS[nextTier];
    const range = nextThreshold - currentThreshold;
    const progress = rolling30DayVolumeCents - currentThreshold;
    progressPercent = Math.min(100, Math.max(0, (progress / range) * 100));
  }

  return (
    <Card data-testid="card-betting-tier">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            <div>
              <CardTitle className="text-lg">Your Betting Tier</CardTitle>
              <CardDescription>Lower fees for more volume</CardDescription>
            </div>
          </div>
          <Badge className={`${info.color} gap-1`} data-testid="badge-current-tier">
            <TierIcon className="w-3 h-3" />
            {info.name}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-muted-foreground">Current Fee</div>
            <div className="text-xl font-semibold">{(feeRate * 100).toFixed(1)}%</div>
          </div>
          <div>
            <div className="text-muted-foreground">30-Day Volume</div>
            <div className="text-xl font-semibold">{formatCurrency(rolling30DayVolumeCents)}</div>
          </div>
        </div>
        
        {nextTier && volumeToNextTier !== null && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Progress to {tierInfo[nextTier].name}</span>
              <span className="font-medium">{formatCurrency(volumeToNextTier)} to go</span>
            </div>
            <Progress value={progressPercent} className="h-2" data-testid="progress-tier" />
          </div>
        )}
        
        {!nextTier && (
          <div className="p-3 rounded-lg bg-primary/10 text-center">
            <span className="text-primary font-medium">You've reached the highest tier!</span>
          </div>
        )}
        
        <div className="text-xs text-muted-foreground">
          Tier resets based on rolling 30-day betting volume. Higher volume = lower fees.
        </div>
      </CardContent>
    </Card>
  );
}
