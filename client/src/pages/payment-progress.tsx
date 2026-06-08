import { useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicHeader } from "@/components/public-header";
import { Link2, DollarSign, Users, Calendar, Trophy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

interface PaymentProgressData {
  leagueName: string;
  totalMembers: number;
  paidCount: number;
  progressPercent: number;
  buyIn: number;
  currency: string;
  collectionDeadline: string | null;
  status: string;
}

function CircularProgress({ percent }: { percent: number }) {
  const radius = 80;
  const stroke = 10;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" data-testid="progress-circular">
      <svg height={radius * 2} width={radius * 2}>
        <circle
          stroke="currentColor"
          className="text-muted"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          stroke="currentColor"
          className="text-primary transition-all duration-700 ease-out"
          fill="transparent"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset }}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
          transform={`rotate(-90 ${radius} ${radius})`}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-4xl font-bold" data-testid="text-progress-percent">{percent}%</span>
        <span className="text-sm text-muted-foreground">collected</span>
      </div>
    </div>
  );
}

export default function PaymentProgress() {
  usePageMeta({ title: "Payment Progress | LeaguePay", description: "Track who has paid their league dues and who still owes." });
  const [, params] = useRoute("/leagues/:id/progress");
  const leagueId = params?.id;
  const { toast } = useToast();

  const { data, isLoading, isError } = useQuery<PaymentProgressData>({
    queryKey: ["/api/leagues", leagueId, "payment-progress"],
    enabled: !!leagueId,
  });

  const handleShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({
      title: "Link Copied",
      description: "Payment progress link copied to clipboard.",
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Payment Progress" />
        <main className="max-w-lg mx-auto px-4 py-12">
          <div className="flex flex-col items-center gap-6">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-40 w-40 rounded-full" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-6 w-40" />
          </div>
        </main>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Payment Progress" />
        <main className="max-w-lg mx-auto px-4 py-12 text-center">
          <Card className="p-8">
            <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">League Not Found</h2>
            <p className="text-muted-foreground">This league doesn't exist or progress data is unavailable.</p>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Payment Progress" />
      <main className="max-w-lg mx-auto px-4 py-12">
        <Card>
          <CardContent className="pt-8 pb-8 flex flex-col items-center gap-6">
            <h1 className="text-2xl font-bold text-center" data-testid="text-league-name">
              {data.leagueName}
            </h1>

            <Badge variant="outline" className="capitalize" data-testid="badge-league-status">
              {data.status}
            </Badge>

            <CircularProgress percent={data.progressPercent} />

            <p className="text-lg font-medium" data-testid="text-paid-count">
              {data.paidCount} of {data.totalMembers} members paid
            </p>

            <div className="flex items-center gap-6 flex-wrap justify-center">
              <div className="flex items-center gap-2 text-muted-foreground" data-testid="text-buy-in">
                <DollarSign className="w-4 h-4" />
                <span>${data.buyIn} buy-in</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground" data-testid="text-total-members">
                <Users className="w-4 h-4" />
                <span>{data.totalMembers} members</span>
              </div>
            </div>

            {data.collectionDeadline && (
              <div className="flex items-center gap-2 text-muted-foreground" data-testid="text-collection-deadline">
                <Calendar className="w-4 h-4" />
                <span>Deadline: {format(new Date(data.collectionDeadline), "PPP")}</span>
              </div>
            )}

            <Button onClick={handleShareLink} className="mt-2" data-testid="button-share-link">
              <Link2 className="w-4 h-4 mr-2" />
              Share Link
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}