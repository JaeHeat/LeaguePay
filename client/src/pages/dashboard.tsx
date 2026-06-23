import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Trophy, Plus, DollarSign, Users, Clock, ArrowRight, LogOut, Wallet, BarChart3, Globe, Grid3X3, Search, Store, Tag, ShoppingBag, Gavel, CheckCircle2, UserCheck, X, Menu, ExternalLink, AlertCircle, MessageSquare, Banknote, TrendingUp, AlertTriangle, Vote, UserPlus, TimerOff, Activity, CreditCard, Bell, Star, HelpCircle, User, Command, Megaphone, Stars, ChevronRight, ChevronDown, Calendar, Copy } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDistanceToNow } from "date-fns";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import logoIcon from "@/assets/images/logo-icon.png";
import { Link } from "wouter";
import { motion } from "framer-motion";
import type { League, Member } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useCurrency } from "@/hooks/use-currency";
import { convertAmount, formatCurrency } from "@shared/currencies";
import { MyDuesWidget } from "@/components/my-dues-widget";
import { WelcomeModal, useWelcomeModal } from "@/components/welcome-modal";
import { AnimatedStatsCard } from "@/components/animated-stats-card";
import { QuickActionsBar } from "@/components/quick-actions-bar";
import { EmptyLeaguesState } from "@/components/empty-states";
import { PaymentStatusBadge, CollectionProgressBadge } from "@/components/status-badges";
import { WalletBadge } from "@/components/wallet-badge";
import { NotificationBell } from "@/components/notification-bell";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PushNotificationBanner } from "@/components/push-notification-banner";

interface CommissionerActivityItem {
  id: string;
  type: "payment_received" | "deadline_expired" | "new_applicant" | "payout_vote" | "general";
  title: string;
  description: string;
  leagueName: string;
  leagueId: string | null;
  timestamp: string;
  actionUrl: string | null;
}

interface LeagueWithMembers extends League {
  members: Member[];
  paidCount: number;
  totalMembers: number;
  payoutStatus: string | null;
}

interface MyMarketplaceListing {
  id: string;
  title: string;
  status: string;
  price: number;
  league: { id: string; name: string } | null;
  claimCount: number;
  pendingClaims: number;
  createdAt: string;
  expiresAt: string | null;
  sellerId: string;
}

interface MyMarketplaceClaim {
  id: string;
  status: string;
  amount: number;
  platformFee: number;
  paidAt: string | null;
  createdAt: string;
  requiresApproval: boolean;
  approvedAt: string | null;
  deniedAt: string | null;
  denialReason: string | null;
  paymentDeadline: string | null;
  sleeperInviteLink: string | null;
  queuePosition: number | null;
  queueTotal: number | null;
  listing: {
    id: string;
    title: string;
    type: string;
    status: string;
    format: string;
    sport: string;
    platform: string;
    teamCount: number;
    buyIn: number;
    isSuperflex: boolean;
    isTEP: boolean;
    pprType: string | null;
  } | null;
  league: {
    id: string;
    name: string;
    sleeperLeagueId: string | null;
  } | null;
}

interface PendingClaimDetail {
  id: string;
  listingId: string;
  userId: string;
  status: string;
  amount: number;
  platformFee: number;
  paidAt: string | null;
  createdAt: string;
  applicationMessage: string | null;
  paymentDeadline: string | null;
  deadlineHours: number | null;
  sleeperInviteLink: string | null;
  listing: { id: string; title: string; type: string; leagueId: string } | null;
  claimUser: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    leagueCount: number;
    accountAge: number | null;
  } | null;
}

interface RecentLeagueEntry {
  leagueId: string;
  leagueName: string;
  visitedAt: string;
}

function useRecentLeagues() {
  const [recentLeagues, setRecentLeagues] = useState<RecentLeagueEntry[]>(() => {
    try {
      const stored = localStorage.getItem("leaguepay_recent_leagues");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const addRecentLeague = (leagueId: string, leagueName: string) => {
    setRecentLeagues((prev) => {
      const filtered = prev.filter((r) => r.leagueId !== leagueId);
      const updated = [{ leagueId, leagueName, visitedAt: new Date().toISOString() }, ...filtered].slice(0, 5);
      localStorage.setItem("leaguepay_recent_leagues", JSON.stringify(updated));
      return updated;
    });
  };

  return { recentLeagues, addRecentLeague };
}

function useFavoriteLeagues() {
  const [favoriteLeagues, setFavoriteLeagues] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem("leaguepay_favorite_leagues");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const toggleFavorite = (leagueId: string) => {
    setFavoriteLeagues((prev) => {
      const updated = prev.includes(leagueId)
        ? prev.filter((id) => id !== leagueId)
        : [...prev, leagueId];
      localStorage.setItem("leaguepay_favorite_leagues", JSON.stringify(updated));
      return updated;
    });
  };

  const isFavorite = (leagueId: string) => favoriteLeagues.includes(leagueId);

  return { favoriteLeagues, toggleFavorite, isFavorite };
}

function FirstRunBanner({ leagues, user, suppressed }: { leagues: any[] | undefined; user: any; suppressed?: boolean }) {
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem("lp_first_run_dismissed") === "1"; } catch { return false; }
  });

  // Onboarding popups are mutually exclusive: if the WelcomeModal is showing this
  // load, suppress the first-run banner so brand-new users aren't double-prompted.
  if (suppressed || dismissed || !user || (leagues && leagues.length > 0)) return null;

  const isNewUser = user.createdAt
    ? Date.now() - new Date(user.createdAt).getTime() < 14 * 24 * 60 * 60 * 1000
    : true;

  if (!isNewUser) return null;

  const dismiss = () => {
    try { localStorage.setItem("lp_first_run_dismissed", "1"); } catch {}
    setDismissed(true);
  };

  const steps = [
    { num: 1, label: "Create a League", sub: "Import from Sleeper or add manually", href: "/leagues/new" },
    { num: 2, label: "Share Payment Link", sub: "Members pay in one click — no account needed", href: null },
    { num: 3, label: "Pay Out Winners", sub: "Instant payouts directly to their bank", href: null },
  ];

  return (
    <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-5 relative" data-testid="banner-first-run">
      <button
        onClick={dismiss}
        className="absolute top-3 right-3 text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Dismiss"
        data-testid="button-dismiss-first-run"
      >
        <X className="w-4 h-4" />
      </button>
      <h3 className="font-semibold text-sm mb-3 text-foreground">
        Welcome to <span className="text-foreground">League</span><span className="text-primary">Pay</span>! Here's how to get started:
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {steps.map((s) => (
          <div key={s.num} className="flex items-start gap-3 p-3 rounded-lg bg-background border border-border">
            <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              {s.num}
            </div>
            <div>
              <p className="text-sm font-medium">{s.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{s.sub}</p>
              {s.href && (
                <Button size="sm" className="mt-2 h-7 px-3 text-xs" data-testid={`button-first-run-step-${s.num}`} asChild><Link href={s.href}>
                    Get started
                </Link></Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  usePageMeta({ title: "My Dashboard | LeaguePay", description: "Manage your fantasy leagues, track payments, and view standings." });
  const { user, logout, isLoading: authLoading } = useAuth();
  const { formatWithConversion, userCurrency } = useCurrency();
  const { showWelcome, closeWelcome } = useWelcomeModal();
  const { toast } = useToast();
  const { recentLeagues, addRecentLeague } = useRecentLeagues();
  const { favoriteLeagues, toggleFavorite, isFavorite } = useFavoriteLeagues();

  const { data: leagues, isLoading: leaguesLoading, isError: leaguesError, refetch: refetchLeagues } = useQuery<LeagueWithMembers[]>({
    queryKey: ["/api/leagues"],
    enabled: !!user,
  });

  const { data: myListings } = useQuery<MyMarketplaceListing[]>({
    queryKey: ["/api/marketplace/my-listings"],
    enabled: !!user,
  });

  const { data: myClaims } = useQuery<MyMarketplaceClaim[]>({
    queryKey: ["/api/marketplace/my-claims"],
    enabled: !!user,
  });

  const { data: pendingClaims } = useQuery<PendingClaimDetail[]>({
    queryKey: ["/api/marketplace/claims/pending"],
    enabled: !!user,
    refetchInterval: 60000,
  });

  const { data: activityFeed, isLoading: activityLoading } = useQuery<CommissionerActivityItem[]>({
    queryKey: ["/api/commissioner/activity-feed"],
    enabled: !!user,
    refetchInterval: 60000,
  });

  const approveClaimMutation = useMutation({
    mutationFn: async ({ claimId, deadlineHours, sleeperInviteLink }: { claimId: string; deadlineHours?: number; sleeperInviteLink?: string }) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/approve`, { deadlineHours, sleeperInviteLink });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/claims/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/my-listings"] });
      toast({
        title: "Application Approved",
        description: "The applicant has been notified and given a payment deadline.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Approve",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const denyClaimMutation = useMutation({
    mutationFn: async ({ claimId, reason }: { claimId: string; reason?: string }) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/deny`, { reason });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/claims/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/my-listings"] });
      toast({
        title: "Application Denied",
        description: "The applicant has been notified.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Deny",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const WHATS_NEW_VERSION = "v12";
  const [whatsNewSeen, setWhatsNewSeen] = useState(() => {
    try { return localStorage.getItem("lp_whats_new_seen") === WHATS_NEW_VERSION; } catch { return false; }
  });

  // De-conflict onboarding popups: show at most one attention-grabber per load.
  // Priority is (1) WelcomeModal, (2) first-run banner, (3) "What's New" dot.
  // When a higher-priority onboarding prompt is active, suppress the lower ones.
  const firstRunEligible = (() => {
    try { if (localStorage.getItem("lp_first_run_dismissed") === "1") return false; } catch {}
    if (!user || (leagues && leagues.length > 0)) return false;
    const isNewUser = user.createdAt
      ? Date.now() - new Date(user.createdAt).getTime() < 14 * 24 * 60 * 60 * 1000
      : true;
    return isNewUser;
  })();
  const onboardingActive = showWelcome || (!showWelcome && firstRunEligible);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [payAllConfirm, setPayAllConfirm] = useState(false);
  const [remindConfirmId, setRemindConfirmId] = useState<string | null>(null);
  const [globalRemindConfirm, setGlobalRemindConfirm] = useState(false);

  const remindAllMutation = useMutation({
    mutationFn: async (leagueId: string) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/remind-all`);
      return res.json();
    },
    onSuccess: (data: { count: number }) => {
      setRemindConfirmId(null);
      toast({
        title: "Reminders Sent",
        description: `Reminders sent to ${data.count} members`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues"] });
    },
    onError: (error: Error) => {
      setRemindConfirmId(null);
      toast({
        title: "Failed to Send Reminders",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const globalRemindAllMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/leagues/remind-all-global");
      return res.json();
    },
    onSuccess: (data: { totalReminded: number; leagueCount: number }) => {
      setGlobalRemindConfirm(false);
      toast({
        title: "All Reminders Sent",
        description: `Sent ${data.totalReminded} reminders across ${data.leagueCount} leagues`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues"] });
    },
    onError: () => {
      setGlobalRemindConfirm(false);
      toast({ title: "Failed", description: "Could not send reminders", variant: "destructive" });
    },
  });

  const payAllDuesMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/wallet/pay-all-dues");
      return res.json();
    },
    onSuccess: (data: { paid: number; totalDeducted: number }) => {
      toast({
        title: data.paid > 0 ? `Paid ${data.paid} league${data.paid > 1 ? "s" : ""}!` : "No dues to pay",
        description: data.paid > 0 ? `$${(data.totalDeducted / 100).toFixed(2)} deducted from your wallet` : "You're all caught up!",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
    },
    onError: () => {
      toast({ title: "Failed", description: "Could not process dues", variant: "destructive" });
    },
  });

  const WHATS_NEW_ITEMS = [
    { title: "How It Works on Landing Page", desc: "A new 4-step visual walkthrough (Create → Share → Pay → Payout) now appears on the landing page so new visitors instantly understand the product." },
    { title: "Payment Page — All Paid State", desc: "When every league member has paid, the payment link now shows a friendly 'Everyone's Paid Up!' screen instead of an empty member grid." },
    { title: "Wallet Withdrawal Minimum", desc: "The withdraw dialog now shows 'Minimum withdrawal: $1.00' next to your available balance so there's no guesswork." },
    { title: "Post-Payment Sign-Up Pre-filled", desc: "The 'Create Free Account' button on the payment success page now drops guests directly into the register form." },
    { title: "Register in One Click", desc: "All 'Get Started' buttons now land you directly on the sign-up form — no extra step." },
    { title: "Inline Email Change", desc: "Change your email address directly on the Profile page — no support ticket required." },
    { title: "Copy Payment Link on Every League Card", desc: "A clipboard icon now appears on every league card in your dashboard for instant link sharing." },
  ];

  const [leagueSearchQuery, setLeagueSearchQuery] = useState("");
  const [leagueSortBy, setLeagueSortBy] = useState<string>("urgency");
  const [showCompletedLeagues, setShowCompletedLeagues] = useState(false);

  const totalPendingClaims = myListings?.reduce((sum, l) => sum + l.pendingClaims, 0) || 0;

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  const userInitials = user?.firstName && user?.lastName 
    ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
    : user?.email?.[0]?.toUpperCase() || "U";

  const totalCollectedInUserCurrency = leagues?.reduce((sum, l) => {
    const leagueCurrency = l.currency || "USD";
    const amountCents = l.paidCount * l.buyIn * 100;
    return sum + convertAmount(amountCents, leagueCurrency, userCurrency);
  }, 0) || 0;
  const totalLeagues = leagues?.length || 0;
  const pendingPayments = leagues?.reduce((sum, l) => sum + (l.totalMembers - l.paidCount), 0) || 0;
  const pendingAmountInUserCurrency = leagues?.reduce((sum, l) => {
    const leagueCurrency = l.currency || "USD";
    const unpaidCents = (l.totalMembers - l.paidCount) * l.buyIn * 100;
    return sum + convertAmount(unpaidCents, leagueCurrency, userCurrency);
  }, 0) || 0;

  return (
    <div className="min-h-screen bg-background">
      <WelcomeModal 
        isOpen={showWelcome} 
        onClose={closeWelcome} 
        userName={user?.firstName || undefined}
      />

      <Dialog open={showWhatsNew} onOpenChange={setShowWhatsNew}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto" data-testid="dialog-whats-new">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Stars className="w-5 h-5 text-primary" />
              What's New in LeaguePay
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            {WHATS_NEW_ITEMS.map((item, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/40" data-testid={`whats-new-item-${i}`}>
                <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <ChevronRight className="w-3 h-3 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/" data-testid="link-home">
              <div className="flex items-center gap-2 cursor-pointer">
                <motion.img 
                  src={logoIcon}
                  alt="LeaguePay"
                  className="w-8 h-8 rounded-md"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
            </Link>
            
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" className="hidden md:flex gap-1.5 text-xs" data-testid="button-profit-tracker" asChild><Link href="/year-in-review">
                  <TrendingUp className="w-3.5 h-3.5 text-primary" />
                  Profit Tracker
              </Link></Button>
              <Button
                variant="ghost"
                size="sm"
                className="hidden sm:flex gap-1.5 text-xs relative"
                onClick={() => {
                  setShowWhatsNew(true);
                  setWhatsNewSeen(true);
                  try { localStorage.setItem("lp_whats_new_seen", WHATS_NEW_VERSION); } catch {}
                }}
                data-testid="button-whats-new"
              >
                <Stars className="w-3.5 h-3.5 text-primary" />
                What's New
                {!whatsNewSeen && !onboardingActive && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-primary rounded-full" />}
              </Button>
              <ThemeToggle />
              <NotificationBell />
              <WalletBadge />
              <div className="hidden md:flex items-center gap-1">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-career" asChild><Link href="/career">
                          <Trophy className="w-4 h-4" />
                      </Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>Career Stats</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-leaderboard" asChild><Link href="/leaderboard">
                          <Globe className="w-4 h-4" />
                      </Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>Leaderboard</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-squares" asChild><Link href="/squares">
                          <Grid3X3 className="w-4 h-4" />
                      </Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>Super Bowl Squares</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-marketplace" asChild><Link href="/marketplace">
                          <Search className="w-4 h-4" />
                      </Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>Marketplace</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-admin" asChild><Link href="/admin">
                          <BarChart3 className="w-4 h-4" />
                      </Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>Admin Panel</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <div className="md:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" data-testid="button-mobile-menu">
                      <Menu className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <Link href="/career">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-career">
                        <Trophy className="w-4 h-4" /> Career Stats
                      </DropdownMenuItem>
                    </Link>
                    <Link href="/leaderboard">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-leaderboard">
                        <Globe className="w-4 h-4" /> Leaderboard
                      </DropdownMenuItem>
                    </Link>
                    <Link href="/squares">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-squares">
                        <Grid3X3 className="w-4 h-4" /> Super Bowl Squares
                      </DropdownMenuItem>
                    </Link>
                    <Link href="/marketplace">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-marketplace">
                        <Search className="w-4 h-4" /> Marketplace
                      </DropdownMenuItem>
                    </Link>
                    <Link href="/profile">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-profile-mobile">
                        <User className="w-4 h-4" /> Profile
                      </DropdownMenuItem>
                    </Link>
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer"
                      onClick={() => window.dispatchEvent(new CustomEvent("leaguepay:open-welcome"))}
                      data-testid="menu-getting-started-mobile"
                    >
                      <HelpCircle className="w-4 h-4" /> Getting Started
                    </DropdownMenuItem>
                    <Link href="/admin">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-admin">
                        <BarChart3 className="w-4 h-4" /> Admin
                      </DropdownMenuItem>
                    </Link>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="pl-2 border-l">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="gap-2 px-2 h-auto py-1.5" data-testid="button-user-menu">
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={user?.profileImageUrl || undefined} />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">
                          {userInitials}
                        </AvatarFallback>
                      </Avatar>
                      <span className="hidden sm:block text-sm font-medium">
                        {user?.firstName || user?.email?.split("@")[0]}
                      </span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <Link href="/profile">
                      <DropdownMenuItem className="gap-2 cursor-pointer" data-testid="menu-profile">
                        <User className="w-4 h-4" /> Profile
                      </DropdownMenuItem>
                    </Link>
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer"
                      onClick={() => window.dispatchEvent(new CustomEvent("leaguepay:open-welcome"))}
                      data-testid="sidebar-link-getting-started"
                    >
                      <HelpCircle className="w-4 h-4" /> Getting Started
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer"
                      onClick={() => window.dispatchEvent(new CustomEvent("leaguepay:open-command-palette"))}
                      data-testid="menu-command-palette"
                    >
                      <Command className="w-4 h-4" /> Command Palette <kbd className="ml-auto text-[10px] bg-muted px-1 rounded">⌘K</kbd>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                      onClick={() => logout()}
                      data-testid="button-logout"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <PushNotificationBanner />
        <FirstRunBanner leagues={leagues} user={user} suppressed={showWelcome} />
        <motion.div 
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              Welcome back{user?.firstName ? `, ${user.firstName}` : ""}!
            </h1>
            <p className="text-muted-foreground mt-1">
              Manage your fantasy leagues and payments
            </p>
          </div>
          <Button className="gap-2" data-testid="button-create-league" asChild><Link href="/leagues/new">
              <Plus className="w-4 h-4" />
              Create League
          </Link></Button>
        </motion.div>

        <div className="mb-8">
          <QuickActionsBar />
        </div>

        {leagues && leagues.length > 0 && (
          <motion.div
            className="mb-8"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            data-testid="section-collections-overview"
          >
            <CollectionsOverview
              leagues={leagues}
              formatWithConversion={formatWithConversion}
              userCurrency={userCurrency}
            />
          </motion.div>
        )}

        {totalPendingClaims > 0 && (
          <motion.div
            className="mb-8"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            data-testid="marketplace-activity-indicator"
          >
            <Popover>
              <PopoverTrigger asChild>
                <Card className="border-amber-500/30 bg-amber-500/5 cursor-pointer hover-elevate">
                  <CardContent className="flex items-center gap-3 py-3 px-4">
                    <Store className="w-4 h-4 text-amber-500" />
                    <span className="text-sm font-medium">Marketplace Activity</span>
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30" data-testid="badge-pending-claims-total">
                      {totalPendingClaims} pending {totalPendingClaims === 1 ? "claim" : "claims"}
                    </Badge>
                    <Button variant="ghost" size="sm" className="gap-1" data-testid="link-marketplace-activity" asChild><Link href="/marketplace" className="ml-auto" onClick={(e) => e.stopPropagation()}>
                      
                        View <ArrowRight className="w-3 h-3" />
                    </Link></Button>
                  </CardContent>
                </Card>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="start" data-testid="popover-marketplace-claims">
                <div className="p-3 border-b">
                  <p className="text-sm font-medium">Latest Pending Claims</p>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {pendingClaims && pendingClaims.length > 0 ? (
                    pendingClaims.slice(0, 5).map((claim) => {
                      const applicantName = claim.claimUser
                        ? [claim.claimUser.firstName, claim.claimUser.lastName].filter(Boolean).join(" ") || claim.claimUser.email
                        : "Unknown";
                      return (
                        <div key={claim.id} className="p-3 border-b last:border-b-0" data-testid={`popover-claim-${claim.id}`}>
                          <p className="text-sm font-medium truncate" data-testid={`popover-claim-title-${claim.id}`}>
                            {claim.listing?.title || "Listing"}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5" data-testid={`popover-claim-applicant-${claim.id}`}>
                            Applicant: {applicantName}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5" data-testid={`popover-claim-date-${claim.id}`}>
                            {claim.createdAt && formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3 text-sm text-muted-foreground">No pending claims</div>
                  )}
                </div>
                {pendingClaims && pendingClaims.length > 5 && (
                  <div className="p-2 border-t">
                    <Button variant="ghost" size="sm" className="w-full gap-1 text-xs" data-testid="popover-view-all-claims" asChild><Link href="/marketplace">
                        View all {pendingClaims.length} claims <ArrowRight className="w-3 h-3" />
                    </Link></Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </motion.div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          <AnimatedStatsCard
            title="Total Collected"
            value={formatCurrency(Math.round(totalCollectedInUserCurrency), userCurrency)}
            subtitle={`Across all leagues (${userCurrency})`}
            icon={DollarSign}
            delay={0}
            testId="card-total-collected"
          />
          
          <AnimatedStatsCard
            title="Active Leagues"
            value={totalLeagues}
            subtitle="Leagues you manage"
            icon={Trophy}
            delay={0.1}
            testId="card-active-leagues"
          />
          
          <div className="sm:col-span-2 lg:col-span-1">
            <AnimatedStatsCard
              title="Pending Payments"
              value={pendingPayments}
              subtitle={pendingAmountInUserCurrency > 0 ? `${formatCurrency(Math.round(pendingAmountInUserCurrency), userCurrency)} uncollected` : "All members paid up"}
              icon={Clock}
              delay={0.2}
              testId="card-pending-payments"
            />
          </div>
        </div>

        {user?.id && (
          <motion.div 
            className="mb-6"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <MyDuesWidget userId={user.id} formatWithConversion={formatWithConversion} />
            <div className="flex justify-end mt-2">
              {payAllConfirm ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-amber-600 dark:text-amber-400">Pay all outstanding dues now?</span>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="text-xs h-7 px-2"
                    disabled={payAllDuesMutation.isPending}
                    onClick={() => { setPayAllConfirm(false); payAllDuesMutation.mutate(); }}
                    data-testid="button-pay-all-dues-confirm"
                  >
                    {payAllDuesMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Yes, Pay All"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7 px-2"
                    onClick={() => setPayAllConfirm(false)}
                    data-testid="button-pay-all-dues-cancel"
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5"
                  disabled={payAllDuesMutation.isPending}
                  onClick={() => setPayAllConfirm(true)}
                  data-testid="button-pay-all-dues"
                >
                  <Wallet className="w-3 h-3" />
                  Pay All Dues from Wallet
                </Button>
              )}
            </div>
          </motion.div>
        )}

        {activityFeed && activityFeed.length > 0 && (
          <motion.div
            className="mb-6"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32 }}
            data-testid="section-commissioner-activity"
          >
            <CommissionerActivityFeed items={activityFeed} isLoading={activityLoading} />
          </motion.div>
        )}

        {pendingPayments > 0 && leagues && leagues.length > 0 && (
          <motion.div
            className="mb-6"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
          >
            <Card data-testid="card-unpaid-nudge">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    Unpaid Members
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {globalRemindConfirm ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-amber-600">Send to all leagues?</span>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="text-xs h-7 px-2"
                          disabled={globalRemindAllMutation.isPending}
                          onClick={() => globalRemindAllMutation.mutate()}
                          data-testid="button-global-remind-all-confirm"
                        >
                          {globalRemindAllMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Yes, send"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 px-2"
                          onClick={() => setGlobalRemindConfirm(false)}
                          data-testid="button-global-remind-all-cancel"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs gap-1 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                        onClick={() => setGlobalRemindConfirm(true)}
                        data-testid="button-global-remind-all"
                      >
                        <Megaphone className="w-3 h-3" />
                        Remind All Leagues
                      </Button>
                    )}
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30" data-testid="badge-total-unpaid">
                      {pendingPayments} unpaid
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                {leagues
                  .filter(l => l.totalMembers - l.paidCount > 0)
                  .map(league => {
                    const unpaidCount = league.totalMembers - league.paidCount;
                    const unpaidMembers = league.members.filter(m => m.paymentStatus !== "paid");
                    const unpaidDollars = unpaidCount * league.buyIn;
                    return (
                      <div key={league.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/30" data-testid={`unpaid-league-${league.id}`}>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-sm truncate">{league.name}</p>
                            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0" data-testid={`text-unpaid-amount-${league.id}`}>
                              ${unpaidDollars.toFixed(0)} owed
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {unpaidCount} of {league.totalMembers} unpaid
                            {unpaidMembers.length <= 3 && (
                              <span className="ml-1">
                                — {unpaidMembers.map(m => m.displayName).join(", ")}
                              </span>
                            )}
                          </p>
                          {league.nextReminderDate && new Date(league.nextReminderDate) > new Date() && (
                            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Auto-reminder {formatDistanceToNow(new Date(league.nextReminderDate), { addSuffix: true })}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {remindConfirmId === league.id ? (
                            <>
                              <Button
                                variant="destructive"
                                size="sm"
                                className="text-xs h-7 px-2"
                                disabled={remindAllMutation.isPending}
                                onClick={() => remindAllMutation.mutate(league.id)}
                                data-testid={`button-remind-all-confirm-${league.id}`}
                              >
                                {remindAllMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs h-7 px-2"
                                onClick={() => setRemindConfirmId(null)}
                                data-testid={`button-remind-all-cancel-${league.id}`}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-xs gap-1"
                              onClick={() => setRemindConfirmId(league.id)}
                              data-testid={`button-remind-all-${league.id}`}
                            >
                              <Bell className="w-3 h-3" />
                              Remind All
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs gap-1"
                            onClick={() => {
                              const url = `${window.location.origin}/pay/${league.id}`;
                              navigator.clipboard.writeText(url);
                              toast({ title: "Payment link copied", description: `Share this link with unpaid members of ${league.name}` });
                            }}
                            data-testid={`button-copy-link-${league.id}`}
                          >
                            <ExternalLink className="w-3 h-3" />
                            Copy Link
                          </Button>
                          <Button variant="ghost" size="sm" className="text-xs gap-1" data-testid={`button-view-league-${league.id}`} asChild><Link href={`/leagues/${league.id}`}>
                              View <ArrowRight className="w-3 h-3" />
                          </Link></Button>
                        </div>
                      </div>
                    );
                  })}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {(() => {
          const favoriteItems = leagues
            ? leagues.filter((l) => isFavorite(l.id))
            : [];
          const recentItems = recentLeagues.filter(
            (r) => !isFavorite(r.leagueId)
          );
          const hasItems = favoriteItems.length > 0 || recentItems.length > 0;
          if (!hasItems) return null;
          return (
            <motion.div
              className="mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.38 }}
              data-testid="section-recent-favorites"
            >
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Star className="w-4 h-4 text-primary" />
                    Recent & Favorites
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {favoriteItems.map((league) => (
                      <Link key={league.id} href={`/leagues/${league.id}`} data-testid={`link-favorite-league-${league.id}`}>
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 hover-elevate cursor-pointer">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
                          <span className="text-sm font-medium truncate" data-testid={`text-favorite-league-name-${league.id}`}>
                            {league.name}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground ml-auto shrink-0" />
                        </div>
                      </Link>
                    ))}
                    {recentItems.map((entry) => (
                      <Link key={entry.leagueId} href={`/leagues/${entry.leagueId}`} data-testid={`link-recent-league-${entry.leagueId}`}>
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 hover-elevate cursor-pointer">
                          <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium truncate" data-testid={`text-recent-league-name-${entry.leagueId}`}>
                            {entry.leagueName}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground ml-auto shrink-0" />
                        </div>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })()}

        <motion.div 
          className="space-y-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Your Leagues</h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap" data-testid="input-league-search-wrapper">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search leagues..."
                value={leagueSearchQuery}
                onChange={(e) => setLeagueSearchQuery(e.target.value)}
                className="pl-9"
                disabled={!leagues || leagues.length === 0}
                data-testid="input-league-search"
              />
            </div>
            <Select value={leagueSortBy} onValueChange={setLeagueSortBy} disabled={!leagues || leagues.length === 0}>
              <SelectTrigger className="w-[170px]" data-testid="select-league-sort">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="urgency">Most urgent first</SelectItem>
                <SelectItem value="name">Name (A–Z)</SelectItem>
                <SelectItem value="buyInDesc">Buy-in: High to Low</SelectItem>
                <SelectItem value="buyInAsc">Buy-in: Low to High</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {leaguesLoading ? (
            <div className="grid gap-4">
              {[1, 2].map((i) => (
                <Card key={i} className="p-6">
                  <div className="flex items-start gap-4">
                    <Skeleton className="w-12 h-12 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-48" />
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-full mt-4" />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : leaguesError ? (
            <Card className="border-destructive/30" data-testid="error-leagues">
              <CardContent className="flex flex-col items-center justify-center text-center py-12 gap-3">
                <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-destructive" />
                </div>
                <div>
                  <h3 className="font-semibold">Couldn't load your leagues</h3>
                  <p className="text-sm text-muted-foreground mt-1">Something went wrong while fetching your leagues. Please try again.</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => refetchLeagues()} data-testid="button-retry-leagues">
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : leagues && leagues.length > 0 ? (
            <motion.div 
              className="grid gap-4"
              initial="hidden"
              animate="visible"
              variants={{
                hidden: { opacity: 0 },
                visible: {
                  opacity: 1,
                  transition: { staggerChildren: 0.1 }
                }
              }}
            >
              {(() => {
                const searchFiltered = leagueSearchQuery.trim()
                  ? leagues.filter(l => l.name.toLowerCase().includes(leagueSearchQuery.toLowerCase()))
                  : leagues;
                if (searchFiltered.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground py-4 text-center" data-testid="text-no-search-results">
                      No leagues matching "{leagueSearchQuery}"
                    </p>
                  );
                }
                const urgencyScore = (l: LeagueWithMembers) => {
                  if (l.status === "completed") return 3;
                  const pct = l.totalMembers > 0 ? l.paidCount / l.totalMembers : 0;
                  if (pct === 1) return 2;
                  if ((l as any).collectionDeadline) {
                    const daysLeft = (new Date((l as any).collectionDeadline).getTime() - Date.now()) / 86400000;
                    if (daysLeft < 3) return 0;
                    if (daysLeft < 7) return 0.5;
                  }
                  return 1;
                };
                const sortedLeagues = [...searchFiltered].sort((a, b) => {
                  if (leagueSortBy === "name") return a.name.localeCompare(b.name);
                  if (leagueSortBy === "buyInDesc") return (b.buyIn || 0) - (a.buyIn || 0);
                  if (leagueSortBy === "buyInAsc") return (a.buyIn || 0) - (b.buyIn || 0);
                  return urgencyScore(a) - urgencyScore(b);
                });
                const activeLeagues = sortedLeagues.filter(l => l.status !== "completed");
                const completedLeagues = sortedLeagues.filter(l => l.status === "completed");
                return (
                  <>
                    {activeLeagues.map((league) => (
                      <motion.div key={league.id} variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }}>
                        <LeagueCard
                          league={league}
                          currentUserId={user?.id}
                          isFavorite={isFavorite(league.id)}
                          onToggleFavorite={() => toggleFavorite(league.id)}
                          onClickLeague={() => addRecentLeague(league.id, league.name)}
                        />
                      </motion.div>
                    ))}
                    {completedLeagues.length > 0 && (
                      <div data-testid="section-completed-leagues">
                        <button
                          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
                          onClick={() => setShowCompletedLeagues(v => !v)}
                          data-testid="button-toggle-completed-leagues"
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform ${showCompletedLeagues ? "" : "-rotate-90"}`} />
                          {completedLeagues.length} completed league{completedLeagues.length > 1 ? "s" : ""}
                        </button>
                        {showCompletedLeagues && completedLeagues.map((league) => (
                          <motion.div key={league.id} variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="mt-3">
                            <LeagueCard
                              league={league}
                              currentUserId={user?.id}
                              isFavorite={isFavorite(league.id)}
                              onToggleFavorite={() => toggleFavorite(league.id)}
                              onClickLeague={() => addRecentLeague(league.id, league.name)}
                            />
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </motion.div>
          ) : (
            <EmptyLeaguesState />
          )}
        </motion.div>

        {pendingClaims && pendingClaims.length > 0 && (
          <motion.div
            className="space-y-4 mt-8"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 }}
            data-testid="section-pending-approvals"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Gavel className="w-5 h-5" />
                Claims Awaiting Your Approval
              </h2>
            </div>
            <div className="grid gap-3">
              {pendingClaims.map((claim) => (
                <PendingClaimCard
                  key={claim.id}
                  claim={claim}
                  onApprove={(claimId, deadlineHours, sleeperInviteLink) =>
                    approveClaimMutation.mutate({ claimId, deadlineHours, sleeperInviteLink })
                  }
                  onDeny={(claimId, reason) =>
                    denyClaimMutation.mutate({ claimId, reason })
                  }
                  isApproving={approveClaimMutation.isPending}
                  isDenying={denyClaimMutation.isPending}
                />
              ))}
            </div>
          </motion.div>
        )}

        {myListings && myListings.length > 0 && (
          <motion.div
            className="space-y-4 mt-8"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            data-testid="section-my-listings"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Store className="w-5 h-5" />
                My Marketplace Listings
              </h2>
              <Button variant="ghost" size="sm" className="gap-1" data-testid="link-view-all-listings" asChild><Link href="/marketplace">
                  View All <ArrowRight className="w-3 h-3" />
              </Link></Button>
            </div>
            <div className="grid gap-3">
              {myListings.map((listing) => (
                <Card key={listing.id} className="p-4 hover-elevate" data-testid={`card-listing-${listing.id}`}>
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-medium truncate" data-testid={`text-listing-title-${listing.id}`}>
                          {listing.title}
                        </h3>
                        <Badge
                          variant={listing.status === "active" ? "default" : listing.status === "filled" ? "secondary" : "outline"}
                          data-testid={`badge-listing-status-${listing.id}`}
                        >
                          {listing.status}
                        </Badge>
                        {listing.pendingClaims > 0 && (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30" data-testid={`badge-pending-${listing.id}`}>
                            {listing.pendingClaims} pending
                          </Badge>
                        )}
                        {listing.expiresAt && listing.status === "active" && (() => {
                          const daysLeft = Math.ceil((new Date(listing.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                          if (daysLeft <= 0) return null;
                          const isUrgent = daysLeft <= 1;
                          const isWarning = daysLeft <= 3;
                          return (
                            <Badge
                              variant="outline"
                              className={isUrgent ? "bg-destructive/10 text-destructive border-destructive/30" : isWarning ? "bg-amber-500/10 text-amber-600 border-amber-500/30" : "bg-muted text-muted-foreground"}
                              data-testid={`badge-expiry-${listing.id}`}
                            >
                              {isUrgent ? `Expires today` : `Expires in ${daysLeft}d`}
                            </Badge>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Trophy className="w-3 h-3" />
                          {listing.league?.name || "League"}
                        </span>
                        <span className="flex items-center gap-1">
                          <DollarSign className="w-3 h-3" />
                          ${(listing.price / 100).toFixed(2)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          {listing.claimCount} {listing.claimCount === 1 ? "claim" : "claims"}
                        </span>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" data-testid={`link-manage-listing-${listing.id}`} asChild><Link href={`/marketplace/${listing.id}`}>
                        Manage
                    </Link></Button>
                  </div>
                </Card>
              ))}
            </div>
          </motion.div>
        )}

        <motion.div
          className="space-y-4 mt-8"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          data-testid="section-my-claims"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" />
              My Claims
              {myClaims && myClaims.length > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  {myClaims.length} {myClaims.length === 1 ? "claim" : "claims"}
                  {(() => {
                    const pending = myClaims.filter(c => ["paid_pending_approval", "pending_approval"].includes(c.status)).length;
                    const awaitingPayment = myClaims.filter(c => c.status === "approved_pending_payment").length;
                    const approved = myClaims.filter(c => ["approved", "completed"].includes(c.status)).length;
                    const parts = [];
                    if (pending > 0) parts.push(`${pending} pending`);
                    if (awaitingPayment > 0) parts.push(`${awaitingPayment} pay now`);
                    if (approved > 0) parts.push(`${approved} approved`);
                    return parts.length > 0 ? ` — ${parts.join(", ")}` : "";
                  })()}
                </span>
              )}
            </h2>
            <Button variant="ghost" size="sm" className="gap-1" data-testid="link-browse-marketplace" asChild><Link href="/marketplace">
                Browse <ArrowRight className="w-3 h-3" />
            </Link></Button>
          </div>
          {myClaims && myClaims.length > 0 ? (
            <div className="grid gap-3">
              {myClaims.map((claim) => {
                const LISTING_TYPE_LABELS: Record<string, string> = {
                  new_league: "New League",
                  open_spots: "Open Spots",
                  orphan: "Orphan Team",
                  team_sale: "Team Sale",
                };
                const LISTING_TYPE_COLORS: Record<string, string> = {
                  new_league: "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30",
                  open_spots: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
                  orphan: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30",
                  team_sale: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30",
                };
                return (
                  <Card key={claim.id} className="p-4 hover-elevate" data-testid={`card-claim-${claim.id}`}>
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link href={`/marketplace/${claim.listing?.id || ""}`}>
                              <h3 className="font-medium truncate hover:underline cursor-pointer" data-testid={`text-claim-title-${claim.id}`}>
                                {claim.listing?.title || "Listing"}
                              </h3>
                            </Link>
                            {claim.listing?.type && (
                              <Badge variant="outline" className={`text-xs ${LISTING_TYPE_COLORS[claim.listing.type] || ""}`}>
                                {LISTING_TYPE_LABELS[claim.listing.type] || claim.listing.type}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1 flex-wrap">
                            {claim.league && (
                              <span className="flex items-center gap-1">
                                <Trophy className="w-3 h-3" />
                                {claim.league.name}
                              </span>
                            )}
                            {claim.listing?.format && (
                              <span className="capitalize">{claim.listing.format}</span>
                            )}
                            {claim.listing?.platform && (
                              <span className="capitalize">{claim.listing.platform}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            {claim.paidAt
                              ? `Paid ${formatDistanceToNow(new Date(claim.paidAt), { addSuffix: true })}`
                              : claim.approvedAt
                                ? `Approved ${formatDistanceToNow(new Date(claim.approvedAt), { addSuffix: true })}`
                                : claim.createdAt
                                  ? `Applied ${formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}`
                                  : ""}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span className="font-semibold text-primary" data-testid={`text-claim-amount-${claim.id}`}>
                            ${(claim.amount / 100).toFixed(2)}
                          </span>
                          <div className="flex items-center gap-1">
                            {["paid_pending_approval", "pending_approval", "approved_pending_payment"].includes(claim.status) && (
                              <span className="relative flex h-2 w-2 mr-1">
                                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${claim.status === "approved_pending_payment" ? "bg-green-400" : "bg-amber-400"} opacity-75`} />
                                <span className={`relative inline-flex rounded-full h-2 w-2 ${claim.status === "approved_pending_payment" ? "bg-green-500" : "bg-amber-500"}`} />
                              </span>
                            )}
                            <ClaimStatusBadge status={claim.status} claimId={claim.id} />
                          </div>
                        </div>
                      </div>
                      <div className="border-t pt-2">
                        {claim.status === "pending_approval" && (
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Application submitted. Waiting for commissioner review.
                            </p>
                            {claim.queuePosition && claim.queueTotal && (
                              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-1.5 py-0.5 shrink-0" data-testid={`text-queue-position-${claim.id}`}>
                                #{claim.queuePosition} of {claim.queueTotal}
                              </span>
                            )}
                          </div>
                        )}
                        {claim.status === "paid_pending_approval" && (
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Payment received. Waiting for commissioner approval.
                            </p>
                            {claim.queuePosition && claim.queueTotal && (
                              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-1.5 py-0.5 shrink-0" data-testid={`text-queue-position-paid-${claim.id}`}>
                                #{claim.queuePosition} of {claim.queueTotal}
                              </span>
                            )}
                          </div>
                        )}
                        {claim.status === "approved_pending_payment" && (
                          <div className="space-y-2">
                            <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Approved! Complete payment to secure your spot.
                            </p>
                            {claim.paymentDeadline && (
                              <PaymentCountdown deadline={claim.paymentDeadline} claimId={claim.id} />
                            )}
                            <Button size="sm" className="h-7 text-xs gap-1" data-testid={`button-pay-now-${claim.id}`} asChild><Link href={`/marketplace/${claim.listing?.id || ""}?payClaimId=${claim.id}`}>
                                <DollarSign className="w-3 h-3" />
                                Pay Now — ${(claim.amount / 100).toFixed(2)}
                            </Link></Button>
                            {claim.sleeperInviteLink && (
                              <p className="text-xs text-muted-foreground">Sleeper invite will be available after payment.</p>
                            )}
                          </div>
                        )}
                        {(claim.status === "approved" || claim.status === "completed") && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              You're in! {claim.approvedAt && `Approved ${formatDistanceToNow(new Date(claim.approvedAt), { addSuffix: true })}`}
                            </p>
                            {claim.sleeperInviteLink ? (
                              <a href={claim.sleeperInviteLink} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                <Button variant="outline" size="sm" className="h-6 text-xs gap-1" data-testid={`button-join-sleeper-${claim.id}`}>
                                  <ExternalLink className="w-3 h-3" />
                                  Join on Sleeper
                                </Button>
                              </a>
                            ) : claim.league?.sleeperLeagueId ? (
                              <a
                                href={`https://sleeper.com/leagues/${claim.league.sleeperLeagueId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Button variant="outline" size="sm" className="h-6 text-xs gap-1" data-testid={`button-join-sleeper-${claim.id}`}>
                                  <ExternalLink className="w-3 h-3" />
                                  Join on Sleeper
                                </Button>
                              </a>
                            ) : null}
                          </div>
                        )}
                        {(claim.status === "denied" || claim.status === "rejected") && (
                          <div className="text-xs">
                            <p className="text-destructive flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              Application denied{claim.denialReason ? `: ${claim.denialReason}` : ""}
                            </p>
                            <Button variant="ghost" size="sm" className="h-auto p-0 text-xs mt-1 text-muted-foreground hover:text-foreground" data-testid={`link-browse-more-${claim.id}`} asChild><Link href="/marketplace">
                                Browse more listings
                            </Link></Button>
                          </div>
                        )}
                        {claim.status === "payment_expired" && (
                          <div className="text-xs">
                            <p className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Payment deadline expired. The spot may be offered to someone else.
                            </p>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              {claim.listing?.id && claim.listing?.status === "active" && (
                                <Button variant="outline" size="sm" className="h-auto py-1 text-xs gap-1" data-testid={`button-reapply-${claim.id}`} asChild><Link href={`/marketplace/${claim.listing.id}`}>
                                    <ArrowRight className="w-3 h-3" />
                                    Re-apply
                                </Link></Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground" data-testid={`link-browse-more-expired-${claim.id}`} asChild><Link href="/marketplace">
                                  Browse more listings
                              </Link></Button>
                            </div>
                          </div>
                        )}
                        {claim.status === "pending_payment" && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <DollarSign className="w-3 h-3" />
                            Complete payment to secure your spot.
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="p-8 text-center" data-testid="empty-claims">
              <ShoppingBag className="w-10 h-10 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground mb-3">No marketplace claims yet</p>
              <Button variant="outline" size="sm" data-testid="button-browse-marketplace-empty" asChild><Link href="/marketplace">
                  Browse Marketplace
              </Link></Button>
            </Card>
          )}
        </motion.div>
      </main>

      {/* Compact App Footer */}
      <footer className="border-t border-border/40 bg-muted/20 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <span className="text-foreground font-semibold">League</span><span className="text-primary font-semibold">Pay</span>
            <span className="ml-1">© {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-foreground transition-colors" data-testid="footer-link-terms">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors" data-testid="footer-link-privacy">Privacy</Link>
            <Link href="/support" className="hover:text-foreground transition-colors" data-testid="footer-link-support">Support</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PaymentCountdown({ deadline, claimId }: { deadline: string; claimId: string }) {
  const [timeLeft, setTimeLeft] = useState("");
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    const update = () => {
      const now = Date.now();
      const end = new Date(deadline).getTime();
      const diff = end - now;
      if (diff <= 0) {
        setTimeLeft("Expired");
        setIsExpired(true);
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      if (hours > 0) {
        setTimeLeft(`${hours}h ${mins}m remaining`);
      } else {
        setTimeLeft(`${mins}m ${secs}s remaining`);
      }
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [deadline]);

  if (isExpired) {
    return (
      <span className="text-xs text-destructive font-medium" data-testid={`text-deadline-expired-${claimId}`}>
        Payment deadline has expired
      </span>
    );
  }

  return (
    <span className={`text-xs font-medium ${timeLeft.includes("m ") && !timeLeft.includes("h") ? "text-destructive" : "text-amber-600 dark:text-amber-400"}`} data-testid={`text-deadline-${claimId}`}>
      {timeLeft}
    </span>
  );
}

function ClaimStatusBadge({ status, claimId }: { status: string; claimId: string }) {
  const config: Record<string, { variant: "outline" | "default" | "secondary" | "destructive"; label: string; className?: string }> = {
    pending_payment: { variant: "outline", label: "Awaiting Payment" },
    pending_approval: { variant: "outline", label: "Under Review", className: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
    paid_pending_approval: { variant: "outline", label: "Pending Approval", className: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
    approved_pending_payment: { variant: "outline", label: "Pay Now", className: "bg-green-500/10 text-green-600 border-green-500/30" },
    approved: { variant: "outline", label: "Approved", className: "bg-green-500/10 text-green-600 border-green-500/30" },
    completed: { variant: "outline", label: "Completed", className: "bg-green-500/10 text-green-600 border-green-500/30" },
    denied: { variant: "destructive", label: "Denied" },
    rejected: { variant: "destructive", label: "Denied" },
    refunded: { variant: "secondary", label: "Refunded" },
    payment_expired: { variant: "outline", label: "Expired", className: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
  };
  const c = config[status] || { variant: "outline" as const, label: status };
  return (
    <Badge variant={c.variant} className={c.className} data-testid={`badge-claim-status-${claimId}`}>
      {c.label}
    </Badge>
  );
}

function LeagueCard({ league, currentUserId, isFavorite, onToggleFavorite, onClickLeague }: {
  league: LeagueWithMembers;
  currentUserId?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onClickLeague?: () => void;
}) {
  const { formatWithConversion } = useCurrency();
  const { toast } = useToast();
  const paymentProgress = league.totalMembers > 0 
    ? (league.paidCount / league.totalMembers) * 100 
    : 0;

  const currentUserMember = currentUserId
    ? league.members.find(m => m.userId === currentUserId)
    : null;
  const isCurrentUserUnpaid = currentUserMember && currentUserMember.paymentStatus !== "paid";

  return (
    <Link href={`/leagues/${league.id}`} data-testid={`link-league-${league.id}`} onClick={() => onClickLeague?.()}>
      <Card className="p-6 hover-elevate cursor-pointer transition-all relative">
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const url = `${window.location.origin}/pay/${league.id}`;
              navigator.clipboard.writeText(url);
              toast({ title: "Payment link copied!", description: `Share with ${league.name} members` });
            }}
            data-testid={`button-copy-link-card-${league.id}`}
            title="Copy payment link"
          >
            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
          {onToggleFavorite && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite();
              }}
              data-testid="button-favorite-league"
            >
              <Star className={`w-4 h-4 ${isFavorite ? "text-amber-500 fill-amber-500" : "text-muted-foreground"}`} />
            </Button>
          )}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-start gap-4 flex-1">
            <motion.div 
              className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0"
              whileHover={{ scale: 1.05 }}
            >
              {league.avatarUrl ? (
                <img 
                  src={league.avatarUrl} 
                  alt={league.name}
                  className="w-12 h-12 rounded-lg object-cover"
                />
              ) : (
                <Trophy className="w-6 h-6 text-primary" />
              )}
            </motion.div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold truncate" data-testid={`text-league-name-${league.id}`}>
                  {league.name}
                </h3>
                <PaymentStatusBadge 
                  status={league.status === "collecting" ? "pending" : league.status === "completed" ? "paid" : "pending"} 
                  size="sm"
                />
                {isCurrentUserUnpaid && (
                  <Button variant="outline" size="sm" className="gap-1" data-testid={`button-pay-dues-${league.id}`} asChild><Link href={`/pay/${league.id}`} onClick={(e) => e.stopPropagation()} data-testid={`link-pay-dues-${league.id}`}>
                    
                      <CreditCard className="w-3 h-3" />
                      Pay
                  </Link></Button>
                )}
              </div>
              
              <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <DollarSign className="w-3 h-3" />
                  {formatWithConversion(league.buyIn * 100, league.currency || "USD")} buy-in
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {league.totalMembers} members
                </span>
                <CollectionProgressBadge paid={league.paidCount} total={league.totalMembers} />
                {league.payoutStatus && (
                  <PayoutStatusIndicator status={league.payoutStatus} leagueId={league.id} />
                )}
                {league.draftDate && new Date(league.draftDate) > new Date() && (
                  <span className="flex items-center gap-1 text-primary font-medium" data-testid={`text-draft-date-${league.id}`}>
                    <Calendar className="w-3 h-3" />
                    Draft {new Date(league.draftDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                )}
              </div>
              
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-muted-foreground">Payment progress</span>
                  <span className="font-medium">
                    {league.paidCount} of {league.totalMembers} paid
                  </span>
                </div>
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  style={{ transformOrigin: "left" }}
                >
                  <Progress value={paymentProgress} className="h-2" />
                </motion.div>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-4 sm:flex-col sm:items-end">
            <div className="text-right">
              <p className="text-2xl font-bold text-primary">
                {formatWithConversion(league.paidCount * league.buyIn * 100, league.currency || "USD")}
              </p>
              <p className="text-xs text-muted-foreground">collected</p>
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground hidden sm:block" />
          </div>
        </div>
      </Card>
    </Link>
  );
}

function PayoutStatusIndicator({ status, leagueId }: { status: string; leagueId?: string }) {
  const config: Record<string, { label: string; className: string }> = {
    pending: { label: "Payout Pending", className: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
    voting: { label: "Vote Needed", className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" },
    approved: { label: "Payout Approved", className: "bg-green-500/10 text-green-600 border-green-500/30" },
    processing: { label: "Payout Processing", className: "bg-blue-500/10 text-blue-600 border-blue-500/30" },
    completed: { label: "Paid Out", className: "bg-green-500/10 text-green-600 border-green-500/30" },
    denied: { label: "Payout Denied", className: "bg-destructive/10 text-destructive border-destructive/30" },
  };
  const c = config[status] || { label: `Payout: ${status}`, className: "" };
  const isClickable = leagueId && (status === "voting" || status === "approved");
  const badge = (
    <Badge variant="outline" className={`text-xs ${c.className} ${isClickable ? "cursor-pointer" : ""}`} data-testid="badge-payout-status">
      <Banknote className="w-3 h-3 mr-1" />
      {c.label}
    </Badge>
  );
  if (isClickable) {
    return (
      <Link href={`/leagues/${leagueId}?tab=payments`} onClick={(e) => e.stopPropagation()} data-testid={`link-payout-status-${leagueId}`}>
        {badge}
      </Link>
    );
  }
  return badge;
}

function PendingClaimCard({ claim, onApprove, onDeny, isApproving, isDenying }: {
  claim: PendingClaimDetail;
  onApprove: (claimId: string, deadlineHours: number, sleeperInviteLink?: string) => void;
  onDeny: (claimId: string, reason?: string) => void;
  isApproving: boolean;
  isDenying: boolean;
}) {
  const [deadlineHours, setDeadlineHours] = useState("24");
  const [inviteLink, setInviteLink] = useState("");
  const [showDenyReason, setShowDenyReason] = useState(false);
  const [denyReason, setDenyReason] = useState("");

  const buyerName = claim.claimUser
    ? [claim.claimUser.firstName, claim.claimUser.lastName].filter(Boolean).join(" ") || claim.claimUser.email
    : "Unknown";

  const isPendingApproval = claim.status === "pending_approval";
  const isApprovedPending = claim.status === "approved_pending_payment";
  const isExpired = claim.status === "payment_expired";

  return (
    <Card className="p-4" data-testid={`card-pending-claim-${claim.id}`}>
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <Link href={`/marketplace/${claim.listing?.id || ""}`}>
              <h3 className="font-medium truncate hover:underline cursor-pointer" data-testid={`text-pending-claim-title-${claim.id}`}>
                {claim.listing?.title || "Listing"}
              </h3>
            </Link>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-sm font-medium">{buyerName}</span>
              {claim.claimUser && (
                <span className="text-xs text-muted-foreground">({claim.claimUser.email})</span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {claim.claimUser && (
                <Badge variant="outline" className="text-xs">
                  In {claim.claimUser.leagueCount} {claim.claimUser.leagueCount === 1 ? "league" : "leagues"}
                </Badge>
              )}
              {claim.claimUser && claim.claimUser.leagueCount >= 3 && (
                <Badge variant="outline" className="text-xs bg-green-500/10 text-green-600 border-green-500/30">
                  <UserCheck className="w-3 h-3 mr-1" />
                  Experienced
                </Badge>
              )}
              {claim.claimUser?.accountAge != null && claim.claimUser.accountAge < 7 && (
                <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-500/30">
                  New Account
                </Badge>
              )}
              {claim.claimUser?.accountAge != null && claim.claimUser.accountAge >= 7 && (
                <span className="text-xs text-muted-foreground">Account age: {claim.claimUser.accountAge} days</span>
              )}
              <Badge variant="outline" className="text-xs">
                {isPendingApproval ? "Applied" : isApprovedPending ? "Awaiting Payment" : isExpired ? "Payment Expired" : claim.status}
              </Badge>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold text-primary" data-testid={`text-pending-claim-amount-${claim.id}`}>
              ${(claim.amount / 100).toFixed(2)}
            </p>
            <p className="text-xs text-muted-foreground">
              {claim.createdAt && formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })}
            </p>
          </div>
        </div>

        {claim.applicationMessage && (
          <div className="p-3 bg-muted/50 rounded-lg">
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
              <MessageSquare className="w-3 h-3" />
              Applicant's message
            </div>
            <p className="text-sm">{claim.applicationMessage}</p>
          </div>
        )}

        {isApprovedPending && claim.paymentDeadline && (
          <div className="p-2 bg-amber-500/5 border border-amber-500/20 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs text-amber-600 dark:text-amber-400">Awaiting payment</span>
              <PaymentCountdown deadline={claim.paymentDeadline} claimId={claim.id} />
            </div>
          </div>
        )}

        {isExpired && (
          <div className="p-2 bg-amber-500/5 border border-amber-500/20 rounded-lg">
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Payment deadline expired. You can approve another applicant for this spot.
            </p>
          </div>
        )}

        {isPendingApproval && (
          <div className="space-y-3 border-t pt-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground whitespace-nowrap">Payment deadline:</label>
                <Select value={deadlineHours} onValueChange={setDeadlineHours}>
                  <SelectTrigger className="h-8 w-[140px]" data-testid={`select-deadline-${claim.id}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 hour</SelectItem>
                    <SelectItem value="4">4 hours</SelectItem>
                    <SelectItem value="24">1 day</SelectItem>
                    <SelectItem value="48">2 days</SelectItem>
                    <SelectItem value="72">3 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 min-w-[200px]">
                <Input
                  placeholder="Sleeper invite link (required)"
                  className={`h-8 text-sm ${!inviteLink.trim() ? "border-amber-500/50" : ""}`}
                  value={inviteLink}
                  onChange={(e) => setInviteLink(e.target.value)}
                  data-testid={`input-invite-link-${claim.id}`}
                  required
                />
              </div>
            </div>
            <div className="flex items-center gap-2 justify-end flex-wrap">
              {showDenyReason ? (
                <div className="flex items-center gap-2 flex-1">
                  <Input
                    placeholder="Denial reason (optional)"
                    className="h-8 text-sm flex-1"
                    value={denyReason}
                    onChange={(e) => setDenyReason(e.target.value)}
                    data-testid={`input-deny-reason-${claim.id}`}
                  />
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => { onDeny(claim.id, denyReason); setShowDenyReason(false); }}
                    disabled={isDenying}
                    data-testid={`button-confirm-deny-${claim.id}`}
                  >
                    Confirm Deny
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowDenyReason(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowDenyReason(true)}
                    disabled={isDenying || isApproving}
                    data-testid={`button-deny-claim-${claim.id}`}
                  >
                    <X className="w-3 h-3 mr-1" />
                    Deny
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onApprove(claim.id, parseInt(deadlineHours), inviteLink.trim())}
                    disabled={isApproving || isDenying || !inviteLink.trim()}
                    data-testid={`button-approve-claim-${claim.id}`}
                  >
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Approve
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function CollectionsOverview({ leagues, formatWithConversion, userCurrency }: {
  leagues: LeagueWithMembers[];
  formatWithConversion: (amountCents: number, fromCurrency: string) => string;
  userCurrency: string;
}) {
  const totalCollected = leagues.reduce((sum, l) => {
    const leagueCurrency = l.currency || "USD";
    const collectedCents = l.paidCount * l.buyIn * 100;
    return sum + convertAmount(collectedCents, leagueCurrency, userCurrency);
  }, 0);

  const totalExpected = leagues.reduce((sum, l) => {
    const leagueCurrency = l.currency || "USD";
    const expectedCents = l.totalMembers * l.buyIn * 100;
    return sum + convertAmount(expectedCents, leagueCurrency, userCurrency);
  }, 0);

  const overallPercent = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;
  const leaguesNeedingAttention = leagues.filter(l => l.paidCount < l.totalMembers).length;

  return (
    <Card data-testid="card-collections-overview">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            Collections Overview
          </CardTitle>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="text-right" data-testid="stat-total-collected-overview">
              <p className="text-xs text-muted-foreground">Total Collected</p>
              <p className="text-sm font-semibold">{formatCurrency(Math.round(totalCollected), userCurrency)}</p>
            </div>
            <div className="text-right" data-testid="stat-overall-collection-pct">
              <p className="text-xs text-muted-foreground">Collection Rate</p>
              <p className="text-sm font-semibold">{overallPercent}%</p>
            </div>
            {leaguesNeedingAttention > 0 && (
              <div className="text-right" data-testid="stat-leagues-needing-attention">
                <p className="text-xs text-muted-foreground">Needs Attention</p>
                <p className="text-sm font-semibold flex items-center gap-1 justify-end">
                  <AlertTriangle className="w-3 h-3 text-amber-500" />
                  {leaguesNeedingAttention}
                </p>
              </div>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {leagues.map((league) => {
            const pct = league.totalMembers > 0 ? Math.round((league.paidCount / league.totalMembers) * 100) : 0;
            const isComplete = pct === 100;
            return (
              <Link key={league.id} href={`/leagues/${league.id}`}>
                <div
                  className="p-3 rounded-lg bg-muted/30 hover-elevate cursor-pointer"
                  data-testid={`collections-league-card-${league.id}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-medium truncate" data-testid={`collections-league-name-${league.id}`}>
                      {league.name}
                    </p>
                    <Badge
                      variant="outline"
                      className={`text-xs shrink-0 ${isComplete ? "bg-green-500/10 text-green-600 border-green-500/30" : "bg-amber-500/10 text-amber-600 border-amber-500/30"}`}
                      data-testid={`collections-league-pct-${league.id}`}
                    >
                      {pct}%
                    </Badge>
                  </div>
                  <Progress value={pct} className="h-1.5" data-testid={`collections-league-progress-${league.id}`} />
                  <p className="text-xs text-muted-foreground mt-1.5" data-testid={`collections-league-count-${league.id}`}>
                    {league.paidCount} / {league.totalMembers} paid
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

const activityTypeConfig: Record<string, { icon: typeof DollarSign; color: string; bgColor: string }> = {
  payment_received: { icon: DollarSign, color: "text-green-500", bgColor: "bg-green-500/10" },
  deadline_expired: { icon: TimerOff, color: "text-amber-500", bgColor: "bg-amber-500/10" },
  new_applicant: { icon: UserPlus, color: "text-blue-500", bgColor: "bg-blue-500/10" },
  payout_vote: { icon: Vote, color: "text-purple-500", bgColor: "bg-purple-500/10" },
  general: { icon: Activity, color: "text-muted-foreground", bgColor: "bg-muted" },
};

function CommissionerActivityFeed({ items, isLoading }: { items: CommissionerActivityItem[]; isLoading?: boolean }) {
  if (isLoading) {
    return (
      <Card data-testid="card-commissioner-activity">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="w-8 h-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-commissioner-activity">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            Recent Activity
          </CardTitle>
          <Badge variant="outline" className="text-xs" data-testid="badge-activity-count">
            {items.length} events
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="relative">
          <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
          <div className="space-y-1">
            {items.map((item) => {
              const config = activityTypeConfig[item.type] || activityTypeConfig.general;
              const Icon = config.icon;
              const content = (
                <div
                  className={`flex items-start gap-3 p-2.5 rounded-lg relative ${item.actionUrl ? "hover-elevate cursor-pointer" : ""}`}
                  data-testid={`activity-item-${item.id}`}
                >
                  <div className={`w-8 h-8 rounded-full ${config.bgColor} flex items-center justify-center flex-shrink-0 z-10`}>
                    <Icon className={`w-4 h-4 ${config.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate" data-testid={`activity-title-${item.id}`}>
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground truncate" data-testid={`activity-desc-${item.id}`}>
                      {item.description}
                    </p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <Badge variant="outline" className="text-xs" data-testid={`activity-league-${item.id}`}>
                        {item.leagueName}
                      </Badge>
                      <span className="text-xs text-muted-foreground" data-testid={`activity-time-${item.id}`}>
                        {formatDistanceToNow(new Date(item.timestamp), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                  {item.actionUrl && (
                    <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-1" />
                  )}
                </div>
              );

              if (item.actionUrl) {
                return (
                  <Link key={item.id} href={item.actionUrl} data-testid={`activity-link-${item.id}`}>
                    {content}
                  </Link>
                );
              }
              return <div key={item.id}>{content}</div>;
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Skeleton className="w-32 h-8" />
            <Skeleton className="w-8 h-8 rounded-full" />
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Skeleton className="w-64 h-8 mb-2" />
        <Skeleton className="w-48 h-5 mb-8" />
        <div className="grid grid-cols-4 gap-3 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-lg" />
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-4 mb-8">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-6">
              <Skeleton className="w-full h-16" />
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
