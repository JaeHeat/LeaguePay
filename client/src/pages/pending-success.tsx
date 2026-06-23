import { useEffect, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { usePageMeta } from "@/hooks/use-page-meta";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { Check, UserPlus, Home, ExternalLink, Copy, Clock, LayoutDashboard, Trophy, Printer, Mail, Bookmark } from "lucide-react";
import logoIcon from "@/assets/images/logo-icon.png";
import { useConfetti } from "@/components/confetti-celebration";
import { useToast } from "@/hooks/use-toast";

interface PendingMember {
  id: string;
  leagueId: string;
  sleeperUsername: string;
  email: string;
  status: string;
  amountPaidCents: number;
  yearsPaid: number;
}

interface League {
  id: string;
  name: string;
  sleeperId: string;
  season: string;
}

export default function PendingSuccess() {
  usePageMeta({ title: "Application Submitted | LeaguePay", description: "Your application to join the league has been submitted. The commissioner will review it soon." });
  const { fireSuccess } = useConfetti();
  const { toast } = useToast();
  const [location] = useLocation();

  const pendingId = useMemo(() => {
    const params = new URLSearchParams(location.split("?")[1] || "");
    return params.get("pendingId");
  }, [location]);

  const leagueId = useMemo(() => {
    const match = location.match(/\/pay\/([^/]+)\//);
    return match ? match[1] : null;
  }, [location]);

  const { data: league } = useQuery<League>({
    queryKey: ["/api/leagues", leagueId, "public"],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/public`);
      if (!res.ok) throw new Error("League not found");
      return res.json();
    },
    enabled: !!leagueId,
  });

  useEffect(() => {
    fireSuccess();
  }, [fireSuccess]);

  const sleeperLeagueUrl = league?.sleeperId 
    ? `https://sleeper.app/leagues/${league.sleeperId}`
    : null;

  const copyInviteLink = () => {
    if (sleeperLeagueUrl) {
      navigator.clipboard.writeText(sleeperLeagueUrl);
      toast({
        title: "Link Copied!",
        description: "Sleeper league link copied to clipboard",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/" data-testid="link-home">
              <div className="flex items-center gap-2 cursor-pointer">
                <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-16">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <Card className="text-center p-8" data-testid="card-pending-success">
            <motion.div 
              className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-6"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ 
                type: "spring", 
                stiffness: 200, 
                damping: 15, 
                delay: 0.2 
              }}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
              >
                <Check className="w-10 h-10 text-green-500" />
              </motion.div>
            </motion.div>
            
            <motion.div 
              className="flex items-center justify-center gap-2 mb-4"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <UserPlus className="w-6 h-6 text-primary" />
              <h1 className="text-2xl font-bold" data-testid="text-success-title">Spot Reserved!</h1>
            </motion.div>
            
            <motion.p 
              className="text-muted-foreground mb-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
            >
              Your payment has been received and your spot in {league?.name || "the league"} is secured!
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
              className="mb-6"
            >
              <Badge variant="secondary" className="gap-1">
                <Clock className="w-3 h-3" />
                Pending Sleeper Join
              </Badge>
            </motion.div>

            <motion.div 
              className="p-4 bg-primary/5 border border-primary/20 rounded-lg mb-6 text-left"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <h3 className="font-medium mb-3 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-primary" />
                Next Steps
              </h3>
              <ol className="text-sm text-muted-foreground space-y-3 list-decimal list-inside">
                <li>
                  <span className="font-medium text-foreground">Join the league on Sleeper</span>
                  <p className="ml-5 mt-1">The commissioner will add you, or use the link below</p>
                </li>
                <li>
                  <span className="font-medium text-foreground">Your payment will be matched</span>
                  <p className="ml-5 mt-1">Once you join, your payment will be linked to your roster spot</p>
                </li>
                <li>
                  <span className="font-medium text-foreground">You're all set!</span>
                  <p className="ml-5 mt-1">Start preparing for the draft</p>
                </li>
              </ol>
            </motion.div>

            {sleeperLeagueUrl && (
              <motion.div 
                className="flex gap-2 mb-6"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55 }}
              >
                <Button
                  variant="outline"
                  className="flex-1 gap-2"
                  onClick={copyInviteLink}
                  data-testid="button-copy-link"
                >
                  <Copy className="w-4 h-4" />
                  Copy Sleeper Link
                </Button>
                <Button
                  className="flex-1 gap-2"
                  asChild
                >
                  <a 
                    href={sleeperLeagueUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    data-testid="link-open-sleeper"
                  >
                    Open in Sleeper
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </Button>
              </motion.div>
            )}

            <motion.div
              className="p-4 bg-muted/50 rounded-lg mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
            >
              <p className="text-sm text-muted-foreground">Need help joining?</p>
              <p className="font-medium mt-1">
                Contact your league commissioner - they can add you directly
              </p>
            </motion.div>

            <motion.div
              className="flex items-start gap-2 p-3 mb-6 rounded-lg border border-border text-left"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.62 }}
              data-testid="hint-bookmark-pending"
            >
              <Bookmark className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">
                <strong className="text-foreground">Bookmark this page</strong> or print your receipt so you can find your reservation again. Your confirmation was also emailed to you.
              </p>
            </motion.div>
            
            <motion.div 
              className="flex flex-col gap-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.65 }}
            >
              <Button className="w-full gap-2" data-testid="button-go-dashboard" asChild><Link href="/dashboard">
                  <LayoutDashboard className="w-4 h-4" />
                  Go to Dashboard
              </Link></Button>
              {leagueId && (
                <Button variant="outline" className="w-full gap-2" data-testid="button-view-league" asChild><Link href={`/leagues/${leagueId}`}>
                    <Trophy className="w-4 h-4" />
                    View League
                </Link></Button>
              )}
              <Button variant="outline" className="w-full gap-2" data-testid="button-go-home" asChild><Link href="/">
                  <Home className="w-4 h-4" />
                  Go to Home
              </Link></Button>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2"
                  onClick={() => window.print()}
                  data-testid="button-print-receipt"
                >
                  <Printer className="w-4 h-4" />
                  Print Receipt
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2"
                  onClick={() => {
                    const subject = encodeURIComponent(`LeaguePay Application - ${league?.name || "League"}`);
                    const body = encodeURIComponent(`I just reserved a spot in ${league?.name || "the league"} via LeaguePay.\n\nView league: ${window.location.origin}/leagues/${leagueId || ""}`);
                    window.location.href = `mailto:?subject=${subject}&body=${body}`;
                  }}
                  data-testid="button-email-receipt"
                >
                  <Mail className="w-4 h-4" />
                  Email Me a Copy
                </Button>
              </div>
            </motion.div>
          </Card>
        </motion.div>
      </main>
    </div>
  );
}
