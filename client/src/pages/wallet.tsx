import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { motion } from "framer-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Wallet, ArrowDownCircle, ArrowUpCircle, History, DollarSign, AlertCircle, ArrowLeft, Trophy, CreditCard, Bell, Zap, Info, Download, Search, Shield, Banknote, ExternalLink, Loader2, Clock, Send, CheckCircle2, TrendingUp, TrendingDown, CalendarDays, BarChart3, Plus, RefreshCw, AlertTriangle, Settings } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { PayoutOptions } from "@/components/payout-options";
import { EmptyWalletState } from "@/components/empty-states";
import { PAYOUT_FEES } from "@shared/schema";
import { WalletSkeleton } from "@/components/loading-skeletons";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { useAuth } from "@/hooks/use-auth";

interface WalletTransaction {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  leagueId: string | null;
  leagueName: string | null;
  relatedWithdrawalId?: string | null;
  createdAt: string;
}

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  leagueId: string | null;
  leagueName: string | null;
  amount: number | null;
  isRead: boolean;
  createdAt: string;
}

interface StripeConnectStatus {
  status: "not_started" | "started" | "verifying" | "needs_info" | "ready";
  connectId: string | null;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
  requiresInfo?: boolean;
  pastDue?: boolean;
}

interface YearSummary {
  year: string;
  totalWinnings: number;
  totalBuyIns: number;
  totalWithdrawals: number;
  totalRefunds: number;
  totalDeposits: number;
  netPnL: number;
  leaguesWon: number;
  transactionCount: number;
}

export default function WalletPage() {
  usePageMeta({ title: "My Wallet | LeaguePay", description: "Manage your LeaguePay wallet — deposit funds, withdraw winnings, and track transactions." });
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState<"amount" | "comparison" | "options">("amount");
  const [selectedWithdrawType, setSelectedWithdrawType] = useState<"standard" | "instant">("standard");

  const [lowBalanceEnabled, setLowBalanceEnabled] = useState(() => {
    try {
      return localStorage.getItem("lowBalanceAlertEnabled") === "true";
    } catch { return false; }
  });
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState(() => {
    try {
      const stored = localStorage.getItem("lowBalanceThreshold");
      return stored ? parseFloat(stored) : 25;
    } catch { return 25; }
  });
  const [reminderFrequency, setReminderFrequency] = useState<"weekly" | "monthly">(() => {
    try {
      const stored = localStorage.getItem("reminderFrequency");
      return stored === "monthly" ? "monthly" : "weekly";
    } catch { return "weekly"; }
  });
  const [autoDepositAmount, setAutoDepositAmount] = useState(() => {
    try {
      const stored = localStorage.getItem("autoDepositAmount");
      return stored ? parseFloat(stored) : 50;
    } catch { return 50; }
  });
  const [lastReminderDismissed, setLastReminderDismissed] = useState(() => {
    try {
      return localStorage.getItem("lastReminderDismissed") || "";
    } catch { return ""; }
  });
  const [depositAmount, setDepositAmount] = useState("");
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  const [filterType, setFilterType] = useState("all");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "highest" | "lowest">("newest");
  const [summaryYear, setSummaryYear] = useState(String(new Date().getFullYear()));
  const [payoutModalDismissed, setPayoutModalDismissed] = useState(() => {
    try { return localStorage.getItem("payoutModalDismissed") === "true"; } catch { return false; }
  });
  const [payoutNextStepsOpen, setPayoutNextStepsOpen] = useState(false);

  const { data: walletData, isLoading: balanceLoading, isError: walletError, refetch: refetchWallet } = useQuery<{ balance: number; available?: number; pending?: number; source?: "stripe" | "local" }>({
    queryKey: ["/api/wallet"],
    refetchInterval: 60000,
  });
  // "stripe" = the balance is a live reflection of what Stripe holds in the user's connected account.
  const stripeHeld = walletData?.source === "stripe";
  const pendingDollars = (walletData?.pending ?? 0) / 100;

  const { data: transactions, isLoading: transactionsLoading } = useQuery<WalletTransaction[]>({
    queryKey: ["/api/wallet/transactions"],
  });

  // Real payout records (status, timestamps, ETA, fees) — drives the live Payout Tracker so winners
  // can watch their cash-out the whole way instead of wondering where their money is.
  // NB: the endpoint returns { withdrawals, totals } — unwrap to the array.
  const { data: withdrawalsData } = useQuery<{ withdrawals: any[]; totals?: any }>({
    queryKey: ["/api/wallet/withdrawals"],
    refetchInterval: 60000,
  });
  const withdrawals = withdrawalsData?.withdrawals;

  // Tax summary (YTD payouts + 1099-K threshold status) for the tax-info card.
  const { data: taxSummary } = useQuery<any>({
    queryKey: ["/api/wallet/tax-summary"],
  });

  const { data: notifications } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
  });

  const { data: connectStatus, isLoading: connectStatusLoading, refetch: refetchConnectStatus } = useQuery<StripeConnectStatus>({
    queryKey: ["/api/stripe-connect/status"],
  });

  const { data: yearSummary, isLoading: summaryLoading } = useQuery<YearSummary>({
    queryKey: ["/api/wallet/year-summary", summaryYear],
    queryFn: async () => {
      const res = await fetch(`/api/wallet/year-summary?year=${summaryYear}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch year summary");
      return res.json();
    },
  });

  const onboardingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/stripe-connect/onboarding-url");
      return res.json();
    },
    onSuccess: (data: { url: string }) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: any) => {
      toast({
        title: "Setup Failed",
        description: error.message || "Could not start Stripe Connect setup. Please try again.",
        variant: "destructive",
      });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/notifications/read-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
    },
  });

  const depositMutation = useMutation({
    mutationFn: async (amount: number) => {
      const res = await apiRequest("POST", "/api/wallet/deposit", { amount });
      return res.json();
    },
    onSuccess: (data: { url: string }) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: any) => {
      toast({
        title: "Deposit Failed",
        description: error.message || "Could not initiate deposit. Please try again.",
        variant: "destructive",
      });
    },
  });

  const depositAmountNum = parseFloat(depositAmount) || 0;

  const handleLowBalanceToggle = (enabled: boolean) => {
    setLowBalanceEnabled(enabled);
    localStorage.setItem("lowBalanceAlertEnabled", String(enabled));
  };

  const handleThresholdChange = (val: string) => {
    const num = parseFloat(val) || 25;
    setLowBalanceThreshold(num);
    localStorage.setItem("lowBalanceThreshold", String(num));
  };

  const handleFrequencyChange = (val: string) => {
    const freq = val === "monthly" ? "monthly" : "weekly";
    setReminderFrequency(freq);
    localStorage.setItem("reminderFrequency", freq);
  };

  const handleAutoDepositAmountChange = (val: string) => {
    const num = parseFloat(val) || 50;
    setAutoDepositAmount(num);
    localStorage.setItem("autoDepositAmount", String(num));
  };

  const monthlyTrends = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    const now = new Date();
    const months: { label: string; spending: number; earnings: number; month: number; year: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        label: d.toLocaleString("default", { month: "short" }),
        month: d.getMonth(),
        year: d.getFullYear(),
        spending: 0,
        earnings: 0,
      });
    }
    transactions.forEach((tx) => {
      const txDate = new Date(tx.createdAt);
      const txMonth = txDate.getMonth();
      const txYear = txDate.getFullYear();
      const entry = months.find((m) => m.month === txMonth && m.year === txYear);
      if (!entry) return;
      if (tx.type === "league_payment") {
        entry.spending += Math.abs(tx.amount);
      } else if (tx.type === "winnings") {
        entry.earnings += Math.abs(tx.amount);
      }
    });
    return months;
  }, [transactions]);

  const trendsMax = useMemo(() => {
    if (monthlyTrends.length === 0) return 1;
    return Math.max(1, ...monthlyTrends.map((m) => Math.max(m.spending, m.earnings)));
  }, [monthlyTrends]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connect") === "complete") {
      toast({
        title: "Setup Complete",
        description: "Checking your Stripe Connect account status...",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/stripe-connect/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      window.history.replaceState({}, "", "/wallet");
    }
    if (params.get("connect") === "refresh") {
      toast({
        title: "Session Expired",
        description: "Your Stripe onboarding session expired. Please try again.",
        variant: "destructive",
      });
      window.history.replaceState({}, "", "/wallet");
    }
    if (params.get("deposit") === "success") {
      const amountCents = parseInt(params.get("amount") || "0", 10);
      const amountDisplay = amountCents > 0 ? `$${(amountCents / 100).toFixed(2)}` : "your funds";
      toast({
        title: "Deposit Successful",
        description: `${amountDisplay} will be added to your wallet shortly.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet/transactions"] });
      window.history.replaceState({}, "", "/wallet");
    }
  }, []);

  const balance = walletData?.balance ?? 0;
  const balanceDollars = balance / 100;
  const withdrawAmountNum = parseFloat(withdrawAmount) || 0;
  const stripeStatus = connectStatus?.status ?? "not_started";
  const showConnectOnboarding = stripeStatus === "not_started";
  const showVerificationInProgress = stripeStatus === "started" || stripeStatus === "verifying";
  const showNeedsInfo = stripeStatus === "needs_info";

  const shouldShowReminder = useMemo(() => {
    if (!lowBalanceEnabled || balanceDollars >= lowBalanceThreshold) return false;
    if (!lastReminderDismissed) return true;
    const dismissed = new Date(lastReminderDismissed);
    const now = new Date();
    const diffMs = now.getTime() - dismissed.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    if (reminderFrequency === "weekly" && diffDays < 7) return false;
    if (reminderFrequency === "monthly" && diffDays < 30) return false;
    return true;
  }, [lowBalanceEnabled, balanceDollars, lowBalanceThreshold, lastReminderDismissed, reminderFrequency]);

  const dismissReminder = () => {
    const now = new Date().toISOString();
    setLastReminderDismissed(now);
    localStorage.setItem("lastReminderDismissed", now);
  };

  const unreadNotifications = notifications?.filter(n => !n.isRead) ?? [];

  const hasAnyWinnings = useMemo(() => transactions?.some(t => t.type === "winnings") ?? false, [transactions]);

  const recentWinningsTx = useMemo(() => {
    if (!transactions) return null;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    return transactions.find(t => t.type === "winnings" && new Date(t.createdAt).getTime() > cutoff) ?? null;
  }, [transactions]);

  useEffect(() => {
    if (recentWinningsTx && !payoutModalDismissed) {
      setPayoutNextStepsOpen(true);
    }
  }, [recentWinningsTx, payoutModalDismissed]);

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    return transactions.filter((tx) => {
      if (filterType !== "all") {
        const typeMap: Record<string, string> = {
          winnings: "winnings",
          withdrawal: "withdrawal",
          payment: "league_payment",
          refund: "refund",
          deposit: "deposit",
        };
        if (tx.type !== typeMap[filterType]) return false;
      }
      if (filterSearch) {
        const search = filterSearch.toLowerCase();
        const matchDesc = tx.description?.toLowerCase().includes(search);
        const matchLeague = tx.leagueName?.toLowerCase().includes(search);
        if (!matchDesc && !matchLeague) return false;
      }
      if (filterDateFrom) {
        const from = new Date(filterDateFrom);
        from.setHours(0, 0, 0, 0);
        if (new Date(tx.createdAt) < from) return false;
      }
      if (filterDateTo) {
        const to = new Date(filterDateTo);
        to.setHours(23, 59, 59, 999);
        if (new Date(tx.createdAt) > to) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortOrder === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortOrder === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortOrder === "highest") return Math.abs(b.amount) - Math.abs(a.amount);
      if (sortOrder === "lowest") return Math.abs(a.amount) - Math.abs(b.amount);
      return 0;
    });
  }, [transactions, filterType, filterSearch, filterDateFrom, filterDateTo, sortOrder]);

  const exportCsv = () => {
    const headers = ["Date", "Type", "Description", "League", "Amount", "Balance After"];
    const rows = filteredTransactions.map((tx) => [
      new Date(tx.createdAt).toLocaleString(),
      tx.type,
      tx.description ?? "",
      tx.leagueName ?? "",
      (tx.amount / 100).toFixed(2),
      (tx.balanceAfter / 100).toFixed(2),
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "transactions.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "winnings":
        return <Trophy className="w-4 h-4 text-green-500" />;
      case "withdrawal":
        return <ArrowUpCircle className="w-4 h-4 text-red-500" />;
      case "league_payment":
        return <CreditCard className="w-4 h-4 text-blue-500" />;
      case "refund":
        return <ArrowDownCircle className="w-4 h-4 text-green-500" />;
      case "deposit":
        return <Plus className="w-4 h-4 text-primary" />;
      default:
        return <DollarSign className="w-4 h-4 text-muted-foreground" />;
    }
  };

  // Index real withdrawal records by id so transaction rows can show the *actual* payout status
  // (pending → processing → paid / failed) with real timestamps, not a guess based on elapsed time.
  const withdrawalsById = useMemo(() => {
    const map: Record<string, any> = {};
    (withdrawals || []).forEach((w) => { map[w.id] = w; });
    return map;
  }, [withdrawals]);

  // Map a real withdrawal record to a step index on the Requested → Processing → Paid timeline.
  const payoutStage = (w: any): { index: number; failed: boolean } => {
    if (w?.status === "failed") return { index: 0, failed: true };
    if (w?.status === "completed") return { index: 2, failed: false };
    if (w?.status === "processing") return { index: 1, failed: false };
    return { index: 0, failed: false }; // pending / requested
  };

  const PayoutStatusTracker = ({ withdrawal }: { withdrawal: any }) => {
    const { index: currentIndex, failed } = payoutStage(withdrawal);
    const steps = [
      { label: "Requested", icon: Clock, at: withdrawal?.createdAt },
      { label: "Processing", icon: Send, at: withdrawal?.processedAt },
      { label: "Paid", icon: CheckCircle2, at: withdrawal?.completedAt },
    ];
    if (failed) {
      return (
        <div className="flex items-center gap-1 mt-1.5 text-destructive" data-testid="withdrawal-status-failed">
          <AlertTriangle className="w-3 h-3" />
          <span className="text-[10px] font-medium">
            Payout failed — funds returned to your wallet{withdrawal?.failureReason ? `: ${withdrawal.failureReason}` : ""}
          </span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1 mt-1.5" data-testid={`withdrawal-status-${withdrawal?.status || "pending"}`}>
        {steps.map((step, i) => {
          const reached = i <= currentIndex;
          const StepIcon = step.icon;
          return (
            <div key={step.label} className="flex items-center gap-1">
              {i > 0 && <div className={`w-4 h-px ${i <= currentIndex ? "bg-primary" : "bg-muted-foreground/30"}`} />}
              <div className="flex items-center gap-0.5" title={step.at ? new Date(step.at).toLocaleString() : undefined}>
                <StepIcon className={`w-3 h-3 ${reached ? "text-primary" : "text-muted-foreground/40"}`} />
                <span className={`text-[10px] ${reached ? "text-primary font-medium" : "text-muted-foreground/40"}`}>
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
        {withdrawal?.status !== "completed" && withdrawal?.estimatedArrival && (
          <span className="text-[10px] text-muted-foreground ml-1">
            · ETA {new Date(withdrawal.estimatedArrival).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </span>
        )}
      </div>
    );
  };

  const getTransactionBadge = (type: string) => {
    switch (type) {
      case "winnings":
        return <Badge variant="outline" className="bg-green-500/10 text-green-500 border-green-500/30">Winnings</Badge>;
      case "withdrawal":
        return <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/30">Withdrawal</Badge>;
      case "league_payment":
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/30">Buy-In</Badge>;
      case "refund":
        return <Badge variant="outline" className="bg-purple-500/10 text-purple-500 border-purple-500/30">Refund</Badge>;
      case "deposit":
        return <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">Deposit</Badge>;
      default:
        return <Badge variant="outline">{type}</Badge>;
    }
  };

  useEffect(() => {
    if (!user) {
      setLocation("/auth?returnUrl=/wallet");
    }
  }, [user, setLocation]);

  if (!user) return null;

  if (balanceLoading) {
    return (
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="max-w-4xl mx-auto">
          <WalletSkeleton />
        </div>
      </div>
    );
  }

  if (walletError) {
    return (
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setLocation("/dashboard")} data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="text-2xl font-bold">My Wallet</h1>
          </div>
          <Card className="border-destructive/30" data-testid="error-wallet">
            <CardContent className="flex flex-col items-center justify-center text-center py-16 gap-3">
              <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-destructive" />
              </div>
              <div>
                <h3 className="font-semibold">Couldn't load your wallet</h3>
                <p className="text-sm text-muted-foreground mt-1">Something went wrong while loading your balance. Please try again.</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetchWallet()} data-testid="button-retry-wallet">
                Try again
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      {/* T014: Payout Next Steps Modal */}
      <Dialog open={payoutNextStepsOpen} onOpenChange={(open) => {
        if (!open) {
          setPayoutNextStepsOpen(false);
          setPayoutModalDismissed(true);
          try { localStorage.setItem("payoutModalDismissed", "true"); } catch {}
        }
      }}>
        <DialogContent data-testid="dialog-payout-next-steps">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-primary" />
              Payout Received!
            </DialogTitle>
            <DialogDescription>
              {recentWinningsTx ? `You received ${(recentWinningsTx.amount / 100).toFixed(2)} in your wallet` : "A payout was just added to your wallet"} — what would you like to do with it?
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <Button
              className="h-auto flex flex-col gap-1.5 py-4"
              onClick={() => {
                setPayoutNextStepsOpen(false);
                setPayoutModalDismissed(true);
                try { localStorage.setItem("payoutModalDismissed", "true"); } catch {}
                if (showConnectOnboarding) {
                  onboardingMutation.mutate();
                } else {
                  setWithdrawDialogOpen(true);
                }
              }}
              data-testid="button-payout-withdraw"
            >
              <ArrowUpCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Withdraw to Bank</span>
              <span className="text-xs text-primary-foreground/70">Transfer to your account</span>
            </Button>
            <Button
              variant="outline"
              className="h-auto flex flex-col gap-1.5 py-4"
              onClick={() => {
                setPayoutNextStepsOpen(false);
                setPayoutModalDismissed(true);
                try { localStorage.setItem("payoutModalDismissed", "true"); } catch {}
              }}
              data-testid="button-payout-keep-wallet"
            >
              <Wallet className="w-5 h-5" />
              <span className="text-sm font-medium">Keep in Wallet</span>
              <span className="text-xs text-muted-foreground">Use for league dues</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="max-w-4xl mx-auto space-y-6">
        <Breadcrumbs items={[{ label: "My Wallet" }]} />

        {shouldShowReminder && !stripeHeld && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            data-testid="banner-low-balance"
          >
            <div className="flex items-center justify-between gap-3 p-3 rounded-md border border-amber-500/30 bg-amber-500/10 flex-wrap">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-sm" data-testid="text-low-balance-message">
                  Your balance is low (${balanceDollars.toFixed(2)}). Suggested deposit: ${autoDepositAmount.toFixed(2)}.{" "}
                  <span className="text-xs text-muted-foreground">({reminderFrequency} reminder)</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={dismissReminder}
                  data-testid="button-dismiss-reminder"
                >
                  Dismiss
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setDepositAmount(String(autoDepositAmount));
                    setDepositDialogOpen(true);
                  }}
                  data-testid="button-low-balance-deposit"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Deposit ${autoDepositAmount.toFixed(0)}
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        <motion.div 
          className="flex items-center gap-4 mb-6"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Button variant="ghost" size="icon" onClick={() => setLocation("/dashboard")} data-testid="button-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">My Wallet</h1>
            <p className="text-muted-foreground">Manage your funds and withdrawals</p>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" data-testid="button-wallet-settings">
                <Settings className="w-5 h-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72" align="end">
              <div className="space-y-4">
                <h4 className="text-sm font-semibold">Wallet Preferences</h4>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="low-balance-toggle" className="text-sm">Low Balance Alert</Label>
                  <Switch
                    id="low-balance-toggle"
                    checked={lowBalanceEnabled}
                    onCheckedChange={handleLowBalanceToggle}
                    data-testid="switch-low-balance"
                  />
                </div>
                {lowBalanceEnabled && (
                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1 block">Alert threshold ($)</Label>
                      <Input
                        type="number"
                        value={lowBalanceThreshold}
                        onChange={(e) => handleThresholdChange(e.target.value)}
                        min={1}
                        max={1000}
                        data-testid="input-low-balance-threshold"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1 block">Reminder frequency</Label>
                      <Select value={reminderFrequency} onValueChange={handleFrequencyChange}>
                        <SelectTrigger data-testid="select-reminder-frequency">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1 block">Auto-deposit amount ($)</Label>
                      <Input
                        type="number"
                        value={autoDepositAmount}
                        onChange={(e) => handleAutoDepositAmountChange(e.target.value)}
                        min={5}
                        max={10000}
                        data-testid="input-auto-deposit-amount"
                      />
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Pre-filled when you deposit from a reminder
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </motion.div>

        {taxSummary && (
          <Card data-testid="card-tax-summary">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="w-4 h-4" /> Tax & 1099-K · {taxSummary.year}
              </CardTitle>
              <CardDescription>Gross payouts this year and your tax-reporting status.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-xs text-muted-foreground">Gross paid out ({taxSummary.year})</p>
                  <p className="text-lg font-bold">${(taxSummary.grossCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  <p className="text-xs text-muted-foreground">{taxSummary.txnCount} payout{taxSummary.txnCount === 1 ? "" : "s"}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-xs text-muted-foreground">1099-K status</p>
                  <p className={`text-sm font-semibold ${taxSummary.federalThresholdMet ? "text-amber-600" : "text-muted-foreground"}`}>
                    {taxSummary.federalThresholdMet
                      ? "Federal threshold met"
                      : taxSummary.stateThresholdMet
                        ? "Below federal, may meet state"
                        : "Below reporting thresholds"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Federal: &gt;${taxSummary.thresholds.federalDollars.toLocaleString()} &amp; &gt;{taxSummary.thresholds.federalTxns} txns</p>
                </div>
              </div>
              <div className={`flex items-start gap-2 p-3 rounded-lg text-xs ${taxSummary.w9OnFile ? "bg-muted/50" : "border border-amber-500/30 bg-amber-500/5"}`}>
                {taxSummary.w9OnFile ? <Shield className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />}
                <span>{taxSummary.note}</span>
              </div>
            </CardContent>
          </Card>
        )}

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          data-testid="section-year-in-review"
        >
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <CardTitle className="flex items-center gap-2" data-testid="text-year-review-title">
                    <BarChart3 className="w-5 h-5" />
                    Year in Review
                  </CardTitle>
                  <CardDescription>Your financial summary</CardDescription>
                </div>
                <Select value={summaryYear} onValueChange={setSummaryYear}>
                  <SelectTrigger className="w-[120px]" data-testid="select-summary-year">
                    <CalendarDays className="w-4 h-4 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 5 }, (_, i) => {
                      const y = String(new Date().getFullYear() - i);
                      return <SelectItem key={y} value={y}>{y}</SelectItem>;
                    })}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {summaryLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="p-3 rounded-md bg-muted/50 animate-pulse h-20" />
                  ))}
                </div>
              ) : yearSummary && yearSummary.transactionCount > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-3 rounded-md border" data-testid="stat-net-pnl">
                      <div className="flex items-center gap-1.5 mb-1">
                        {yearSummary.netPnL >= 0 ? (
                          <TrendingUp className="w-4 h-4 text-green-500" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-red-500" />
                        )}
                        <span className="text-xs text-muted-foreground font-medium">Net P&L</span>
                      </div>
                      <p className={`text-lg font-bold ${yearSummary.netPnL >= 0 ? 'text-green-500' : 'text-red-500'}`} data-testid="text-net-pnl-value">
                        {yearSummary.netPnL >= 0 ? '+' : '-'}${(Math.abs(yearSummary.netPnL) / 100).toFixed(2)}
                      </p>
                    </div>
                    <div className="p-3 rounded-md border" data-testid="stat-total-winnings">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Trophy className="w-4 h-4 text-green-500" />
                        <span className="text-xs text-muted-foreground font-medium">Winnings</span>
                      </div>
                      <p className="text-lg font-bold" data-testid="text-winnings-value">
                        ${(yearSummary.totalWinnings / 100).toFixed(2)}
                      </p>
                    </div>
                    <div className="p-3 rounded-md border" data-testid="stat-total-buyins">
                      <div className="flex items-center gap-1.5 mb-1">
                        <CreditCard className="w-4 h-4 text-blue-500" />
                        <span className="text-xs text-muted-foreground font-medium">Buy-Ins</span>
                      </div>
                      <p className="text-lg font-bold" data-testid="text-buyins-value">
                        ${(yearSummary.totalBuyIns / 100).toFixed(2)}
                      </p>
                    </div>
                    <div className="p-3 rounded-md border" data-testid="stat-leagues-won">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Trophy className="w-4 h-4 text-primary" />
                        <span className="text-xs text-muted-foreground font-medium">Payouts</span>
                      </div>
                      <p className="text-lg font-bold" data-testid="text-leagues-won-value">
                        {yearSummary.leaguesWon}
                      </p>
                    </div>
                  </div>
                  {(yearSummary.totalWithdrawals > 0 || yearSummary.totalRefunds > 0) && (
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap" data-testid="section-additional-stats">
                      {yearSummary.totalWithdrawals > 0 && (
                        <span data-testid="text-withdrawals-total">Withdrawn: ${(yearSummary.totalWithdrawals / 100).toFixed(2)}</span>
                      )}
                      {yearSummary.totalRefunds > 0 && (
                        <span data-testid="text-refunds-total">Refunds: ${(yearSummary.totalRefunds / 100).toFixed(2)}</span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground" data-testid="text-no-activity">
                    No wallet activity in {summaryYear}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.07 }}
            data-testid="section-spending-trends"
          >
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2" data-testid="text-spending-trends-title">
                  <BarChart3 className="w-5 h-5" />
                  Spending Trends
                </CardTitle>
                <CardDescription>Spending vs earnings over the last 6 months</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
                  <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-sm bg-orange-500" />
                      <span>Spending (Buy-Ins)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-sm bg-green-500" />
                      <span>Earnings (Winnings)</span>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground" data-testid="text-trends-total">
                    {(() => {
                      const totalSpending = monthlyTrends.reduce((s, m) => s + m.spending, 0);
                      const totalEarnings = monthlyTrends.reduce((s, m) => s + m.earnings, 0);
                      const net = totalEarnings - totalSpending;
                      return (
                        <span className={net >= 0 ? "text-green-500 font-medium" : "text-red-500 font-medium"}>
                          6-mo net: {net >= 0 ? "+" : "-"}${(Math.abs(net) / 100).toFixed(2)}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex items-end gap-3 h-44">
                  {monthlyTrends.map((m, i) => {
                    const net = m.earnings - m.spending;
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full">
                        <div className="flex items-end gap-0.5 flex-1 w-full">
                          <div
                            className="flex-1 bg-orange-500 rounded-t-sm min-h-[2px] transition-all"
                            style={{ height: `${(m.spending / trendsMax) * 100}%` }}
                            title={`Spending: $${(m.spending / 100).toFixed(2)}`}
                            data-testid={`bar-spending-${i}`}
                          />
                          <div
                            className="flex-1 bg-green-500 rounded-t-sm min-h-[2px] transition-all"
                            style={{ height: `${(m.earnings / trendsMax) * 100}%` }}
                            title={`Earnings: $${(m.earnings / 100).toFixed(2)}`}
                            data-testid={`bar-earnings-${i}`}
                          />
                        </div>
                        <span className="text-xs text-muted-foreground" data-testid={`label-month-${i}`}>{m.label}</span>
                        {(m.spending > 0 || m.earnings > 0) && (
                          <span
                            className={`text-[10px] font-medium ${net >= 0 ? "text-green-500" : "text-red-500"}`}
                            data-testid={`label-net-${i}`}
                          >
                            {net >= 0 ? "+" : "-"}${(Math.abs(net) / 100).toFixed(0)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              {monthlyTrends.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-6">No transaction history yet. Your spending trends will appear here once you start transacting.</p>
              )}
              </CardContent>
            </Card>
          </motion.div>

        {showConnectOnboarding && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            data-testid="section-stripe-connect-onboarding"
          >
            <Card className={balance > 0 || hasAnyWinnings ? "border-primary/40" : ""}>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30" data-testid="badge-setup-required">
                    {balance > 0 || hasAnyWinnings ? "Action Required" : "Setup Required"}
                  </Badge>
                  {hasAnyWinnings && (
                    <Badge variant="outline" className="bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30" data-testid="badge-winnings-waiting">
                      <Trophy className="w-3 h-3 mr-1" />
                      You have winnings to withdraw!
                    </Badge>
                  )}
                </div>
                <CardTitle className="flex items-center gap-2" data-testid="text-connect-title">
                  <Banknote className="w-5 h-5" />
                  {hasAnyWinnings ? "Set Up Your Bank Account to Withdraw Winnings" : "Set Up Withdrawals with Stripe Connect"}
                </CardTitle>
                <CardDescription data-testid="text-connect-description">
                  {hasAnyWinnings
                    ? "You've received winnings! Connect your bank account to transfer them directly."
                    : "Connect your bank account to withdraw your funds securely"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Stepper progress indicator */}
                {(() => {
                  const steps = [
                    { label: "Start Setup", statuses: ["not_started"] },
                    { label: "Submit Info", statuses: ["started", "needs_info"] },
                    { label: "Verifying", statuses: ["verifying"] },
                    { label: "Live", statuses: ["ready"] },
                  ];
                  const activeIdx = steps.findIndex((s) => s.statuses.includes(stripeStatus));
                  return (
                    <div className="flex items-center gap-0 mb-6" data-testid="stripe-connect-stepper">
                      {steps.map((s, i) => {
                        const isDone = i < activeIdx;
                        const isCurrent = i === activeIdx || (activeIdx === -1 && i === 0);
                        return (
                          <div key={s.label} className="flex items-center flex-1 min-w-0">
                            <div className="flex flex-col items-center gap-1 shrink-0">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                                isDone
                                  ? "bg-primary border-primary text-primary-foreground"
                                  : isCurrent
                                  ? "border-primary text-primary bg-primary/10"
                                  : "border-muted-foreground/30 text-muted-foreground/50 bg-transparent"
                              }`}>
                                {isDone ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                              </div>
                              <span className={`text-[10px] font-medium whitespace-nowrap ${isCurrent ? "text-primary" : isDone ? "text-muted-foreground" : "text-muted-foreground/40"}`}>{s.label}</span>
                            </div>
                            {i < steps.length - 1 && (
                              <div className={`flex-1 h-0.5 mx-1 mb-4 rounded transition-colors ${isDone ? "bg-primary" : "bg-muted-foreground/20"}`} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                <div className="space-y-4">
                  <div className="flex items-start gap-4" data-testid="step-1-stripe-info">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0" data-testid="step-number-1">
                      1
                    </div>
                    <div>
                      <p className="font-medium" data-testid="text-step-1-title">Secure Payment Platform</p>
                      <p className="text-sm text-muted-foreground" data-testid="text-step-1-description">
                        Stripe Connect is a trusted, industry-leading payment platform used by millions of businesses worldwide. Your financial data is encrypted and protected with bank-level security.
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex items-start gap-4" data-testid="step-2-why-needed">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0" data-testid="step-number-2">
                      2
                    </div>
                    <div>
                      <p className="font-medium" data-testid="text-step-2-title">Receive Payouts & Withdrawals</p>
                      <p className="text-sm text-muted-foreground" data-testid="text-step-2-description">
                        To withdraw your wallet balance to your bank account, you need to link a payout method through Stripe Connect. This enables both standard and instant withdrawal options.
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex items-start gap-4" data-testid="step-3-connect-cta">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0" data-testid="step-number-3">
                      3
                    </div>
                    <div className="flex-1">
                      <p className="font-medium" data-testid="text-step-3-title">Connect Your Account</p>
                      <p className="text-sm text-muted-foreground mb-3" data-testid="text-step-3-description">
                        Click below to securely link your bank account through Stripe. The process takes just a few minutes and you'll be able to withdraw funds immediately after.
                      </p>
                      <Button
                        data-testid="button-start-stripe-connect"
                        disabled={onboardingMutation.isPending}
                        onClick={() => onboardingMutation.mutate()}
                      >
                        {onboardingMutation.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <ExternalLink className="w-4 h-4 mr-2" />
                        )}
                        {onboardingMutation.isPending ? "Redirecting..." : "Connect with Stripe"}
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground" data-testid="text-security-note">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Your information is secured with 256-bit encryption</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {showVerificationInProgress && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            data-testid="section-verification-in-progress"
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/30" data-testid="badge-verification-pending">
                    Verification Pending
                  </Badge>
                </div>
                <CardTitle className="flex items-center gap-2" data-testid="text-verification-title">
                  <Clock className="w-5 h-5" />
                  Verification in Progress
                </CardTitle>
                <CardDescription data-testid="text-verification-description">
                  Your account is being verified by Stripe. This usually takes 1-2 business days.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 py-3" data-testid="stepper-verification">
                    {[
                      { key: "started", label: "Started", icon: ExternalLink },
                      { key: "verifying", label: "Verifying", icon: Clock },
                      { key: "ready", label: "Ready", icon: CheckCircle2 },
                    ].map((step, i, arr) => {
                      const stepOrder = ["started", "verifying", "ready"];
                      const currentIdx = stepOrder.indexOf(stripeStatus === "started" ? "started" : "verifying");
                      const stepIdx = stepOrder.indexOf(step.key);
                      const isCompleted = stepIdx < currentIdx;
                      const isCurrent = stepIdx === currentIdx;
                      const StepIcon = step.icon;
                      return (
                        <div key={step.key} className="flex items-center gap-2 flex-1">
                          {i > 0 && (
                            <div className={`flex-1 h-px ${isCompleted || isCurrent ? "bg-primary" : "bg-muted-foreground/20"}`} />
                          )}
                          <div className="flex flex-col items-center gap-1">
                            <div className={`flex items-center justify-center w-8 h-8 rounded-full shrink-0 ${
                              isCompleted ? "bg-primary text-primary-foreground" :
                              isCurrent ? "bg-primary/10 text-primary border-2 border-primary" :
                              "bg-muted text-muted-foreground"
                            }`} data-testid={`step-${step.key}`}>
                              <StepIcon className="w-4 h-4" />
                            </div>
                            <span className={`text-xs font-medium ${
                              isCompleted || isCurrent ? "text-primary" : "text-muted-foreground"
                            }`}>
                              {step.label}
                            </span>
                          </div>
                          {i < arr.length - 1 && (
                            <div className={`flex-1 h-px ${isCompleted ? "bg-primary" : "bg-muted-foreground/20"}`} />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-3 rounded-md bg-muted/50 border border-border">
                    <div className="flex items-center gap-2 mb-1">
                      <Info className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm font-medium">What happens next?</span>
                    </div>
                    <p className="text-sm text-muted-foreground" data-testid="text-verification-info">
                      Stripe is reviewing your submitted information. Once verified, you'll be able to withdraw funds directly to your bank account. You'll receive a notification when your account is ready.
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    onClick={() => {
                      refetchConnectStatus();
                      toast({
                        title: "Checking Status",
                        description: "Refreshing your verification status...",
                      });
                    }}
                    data-testid="button-check-status"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Check Status
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {showNeedsInfo && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            data-testid="section-complete-verification"
          >
            <Card className="border-amber-500/40">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30" data-testid="badge-action-needed">
                    Action Needed
                  </Badge>
                </div>
                <CardTitle className="flex items-center gap-2" data-testid="text-needs-info-title">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  Complete Verification
                </CardTitle>
                <CardDescription data-testid="text-needs-info-description">
                  Your Stripe account needs additional information to process payouts.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="p-3 rounded-md bg-amber-500/5 border border-amber-500/20">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium" data-testid="text-needs-info-detail">
                          Additional information required
                        </p>
                        <p className="text-sm text-muted-foreground mt-1" data-testid="text-needs-info-explanation">
                          Stripe requires additional details to verify your identity or banking information. This may include updated documents or corrected information. Please complete the setup to enable payouts.
                        </p>
                      </div>
                    </div>
                  </div>

                  <Button
                    disabled={onboardingMutation.isPending}
                    onClick={() => onboardingMutation.mutate()}
                    data-testid="button-complete-setup"
                  >
                    {onboardingMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <ExternalLink className="w-4 h-4 mr-2" />
                    )}
                    {onboardingMutation.isPending ? "Redirecting..." : "Complete Setup"}
                  </Button>

                  <div className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="text-needs-info-security">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Your information is secured with 256-bit encryption</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="w-5 h-5" />
                  Balance
                </CardTitle>
                <CardDescription>{stripeHeld ? "Held securely by Stripe in your connected account" : "Available funds in your wallet"}</CardDescription>
              </CardHeader>
              <CardContent>
                <motion.div
                  className="text-4xl font-bold text-primary"
                  data-testid="text-wallet-balance"
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
                >
                  ${balanceDollars.toFixed(2)}
                  {stripeHeld && <span className="text-sm font-normal text-muted-foreground ml-2">available</span>}
                </motion.div>
              {stripeHeld && pendingDollars > 0 && (
                <p className="text-xs text-muted-foreground mt-1">+ ${pendingDollars.toFixed(2)} pending (clearing with Stripe)</p>
              )}
              <p className="text-sm text-muted-foreground mt-2">
                {stripeHeld
                  ? "Your winnings are held by Stripe and paid out to your bank — LeaguePay never holds your money."
                  : "Use your wallet balance for league buy-ins or withdraw to your bank"}
              </p>
              {balance === 0 && (
                <p className="text-xs text-muted-foreground mt-1 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  {stripeHeld
                    ? "Your balance grows when you win — payouts settle into your Stripe account, then withdraw to your bank."
                    : "Your balance grows from league winnings, refunds, and manual deposits. Buy-ins paid from your wallet have no platform fee."}
                </p>
              )}
              {(withdrawals || []).filter((w) => w.status === "pending" || w.status === "processing").length > 0 && (
                <div className="mt-4 p-3 rounded-md bg-primary/5 border border-primary/20" data-testid="section-active-payouts">
                  <div className="flex items-center gap-2 mb-2">
                    <Zap className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium">Payouts in progress</span>
                  </div>
                  <div className="space-y-2">
                    {(withdrawals || [])
                      .filter((w) => w.status === "pending" || w.status === "processing")
                      .slice(0, 3)
                      .map((w) => (
                        <div key={w.id} data-testid={`active-payout-${w.id}`}>
                          <div className="flex items-center justify-between text-sm">
                            <span>${(w.netAmount / 100).toFixed(2)} {w.payoutType === "instant" ? "instant" : "to bank"}</span>
                            <span className="text-xs text-muted-foreground">
                              {w.estimatedArrival ? `ETA ${new Date(w.estimatedArrival).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}
                            </span>
                          </div>
                          <PayoutStatusTracker withdrawal={w} />
                        </div>
                      ))}
                  </div>
                </div>
              )}
              <div className="mt-4 p-3 rounded-md bg-muted/50 border border-border" data-testid="section-withdrawal-fees">
                <div className="flex items-center gap-2 mb-2">
                  <Info className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Withdrawal Options</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Standard (1–3 business days)</span>
                    <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-xs">1% fee</Badge>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Zap className="w-3 h-3" />
                      <span>Instant (minutes)</span>
                    </div>
                    <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-xs">2.5% total fee</Badge>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                {!stripeHeld && (
                <Dialog open={depositDialogOpen} onOpenChange={(open) => {
                  setDepositDialogOpen(open);
                  if (!open) {
                    setDepositAmount("");
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="flex-1"
                      data-testid="button-add-funds"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Funds
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Add Funds to Wallet</DialogTitle>
                      <DialogDescription>
                        Deposit funds via card to use for league buy-ins
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div>
                        <label className="text-sm font-medium mb-2 block">Deposit Amount</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                          <Input
                            type="number"
                            placeholder="0.00"
                            className="pl-7"
                            value={depositAmount}
                            onChange={(e) => setDepositAmount(e.target.value)}
                            min={5}
                            max={10000}
                            data-testid="input-deposit-amount"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Minimum $5.00, maximum $10,000.00
                        </p>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {[25, 50, 100, 250].map((preset) => (
                          <Button
                            key={preset}
                            variant="outline"
                            size="sm"
                            onClick={() => setDepositAmount(String(preset))}
                            data-testid={`button-deposit-preset-${preset}`}
                          >
                            ${preset}
                          </Button>
                        ))}
                      </div>
                      {depositAmountNum > 0 && depositAmountNum < 5 && (
                        <div className="flex items-center gap-2 text-destructive text-sm">
                          <AlertCircle className="w-4 h-4" />
                          Minimum deposit is $5.00
                        </div>
                      )}
                      {depositAmountNum > 10000 && (
                        <div className="flex items-center gap-2 text-destructive text-sm">
                          <AlertCircle className="w-4 h-4" />
                          Maximum deposit is $10,000.00
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Secure payment processed by Stripe</span>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setDepositDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        onClick={() => depositMutation.mutate(depositAmountNum)}
                        disabled={depositAmountNum < 5 || depositAmountNum > 10000 || depositMutation.isPending}
                        data-testid="button-confirm-deposit"
                      >
                        {depositMutation.isPending ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4 mr-2" />
                        )}
                        {depositMutation.isPending ? "Processing..." : `Deposit $${depositAmountNum.toFixed(2)}`}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
                )}
                <Dialog open={withdrawDialogOpen} onOpenChange={(open) => {
                  setWithdrawDialogOpen(open);
                  if (!open) {
                    setWithdrawStep("amount");
                    setWithdrawAmount("");
                    setSelectedWithdrawType("standard");
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button 
                      className="flex-1" 
                      disabled={balance === 0}
                      data-testid="button-withdraw"
                    >
                      <ArrowUpCircle className="w-4 h-4 mr-2" />
                      Withdraw Funds
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    {withdrawStep === "amount" ? (
                      <>
                        <DialogHeader>
                          <DialogTitle>Withdraw Funds</DialogTitle>
                          <DialogDescription>
                            Enter the amount you want to withdraw
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div>
                            <label className="text-sm font-medium mb-2 block">Withdrawal Amount</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                              <Input
                                type="number"
                                placeholder="0.00"
                                className="pl-7"
                                value={withdrawAmount}
                                onChange={(e) => setWithdrawAmount(e.target.value)}
                                max={balanceDollars}
                                data-testid="input-withdraw-amount"
                              />
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              Available: ${balanceDollars.toFixed(2)} · Minimum withdrawal: $1.00
                            </p>
                          </div>

                          {withdrawAmountNum > balanceDollars && (
                            <div className="flex items-center gap-2 text-destructive text-sm">
                              <AlertCircle className="w-4 h-4" />
                              Insufficient balance
                            </div>
                          )}

                          <div className="flex items-start gap-2 p-3 rounded-lg bg-muted/50 text-xs text-muted-foreground" data-testid="text-withdrawal-timeline-info">
                            <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>Standard withdrawals typically arrive within <strong>1–3 business days</strong>. Choose Instant on the next step for delivery within <strong>30 minutes</strong> (higher fee).</span>
                          </div>
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setWithdrawDialogOpen(false)}>
                            Cancel
                          </Button>
                          <Button
                            onClick={() => setWithdrawStep("comparison")}
                            disabled={withdrawAmountNum <= 0 || withdrawAmountNum > balanceDollars}
                            data-testid="button-continue-withdraw"
                          >
                            Continue
                          </Button>
                        </DialogFooter>
                      </>
                    ) : withdrawStep === "comparison" ? (
                      <>
                        <DialogHeader>
                          <DialogTitle>Choose Withdrawal Method</DialogTitle>
                          <DialogDescription>
                            Compare options and select your preferred method
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4" data-testid="section-fee-comparison">
                          {(() => {
                            const amountCents = Math.round(withdrawAmountNum * 100);
                            const standardFeeCents = Math.round(amountCents * (PAYOUT_FEES.standardWithdrawalPercent / 100));
                            const instantFeeCents = Math.round(amountCents * (PAYOUT_FEES.totalInstantPercent / 100));
                            const standardNet = (amountCents - standardFeeCents) / 100;
                            const instantNet = (amountCents - instantFeeCents) / 100;
                            const savings = (instantFeeCents - standardFeeCents) / 100;

                            return (
                              <>
                                <div className="grid grid-cols-2 gap-3">
                                  <div
                                    className={`p-4 rounded-md border-2 cursor-pointer transition-colors ${
                                      selectedWithdrawType === "standard"
                                        ? "border-primary bg-primary/5"
                                        : "border-border"
                                    }`}
                                    onClick={() => setSelectedWithdrawType("standard")}
                                    data-testid="card-compare-standard"
                                  >
                                    <div className="flex items-center justify-between gap-1 mb-2 flex-wrap">
                                      <span className="text-sm font-semibold">Standard</span>
                                      <Badge variant="outline" className="bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30 text-[10px]">
                                        {PAYOUT_FEES.standardWithdrawalPercent}% Fee
                                      </Badge>
                                    </div>
                                    <div className="space-y-1.5 text-sm">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">Amount</span>
                                        <span>${withdrawAmountNum.toFixed(2)}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">Fee ({PAYOUT_FEES.standardWithdrawalPercent}%)</span>
                                        <span className="text-red-500">-${(standardFeeCents / 100).toFixed(2)}</span>
                                      </div>
                                      <Separator />
                                      <div className="flex justify-between font-semibold">
                                        <span>You get</span>
                                        <span className="text-green-500">${standardNet.toFixed(2)}</span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                                      <Clock className="w-3 h-3" />
                                      <span>1–3 business days</span>
                                    </div>
                                  </div>

                                  <div
                                    className={`p-4 rounded-md border-2 cursor-pointer transition-colors ${
                                      selectedWithdrawType === "instant"
                                        ? "border-primary bg-primary/5"
                                        : "border-border"
                                    }`}
                                    onClick={() => setSelectedWithdrawType("instant")}
                                    data-testid="card-compare-instant"
                                  >
                                    <div className="flex items-center gap-1 mb-2">
                                      <Zap className="w-3.5 h-3.5 text-yellow-500" />
                                      <span className="text-sm font-semibold">Instant</span>
                                    </div>
                                    <div className="space-y-1.5 text-sm">
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">Amount</span>
                                        <span>${withdrawAmountNum.toFixed(2)}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-muted-foreground">Fee ({PAYOUT_FEES.totalInstantPercent}%)</span>
                                        <span className="text-red-500">-${(instantFeeCents / 100).toFixed(2)}</span>
                                      </div>
                                      <Separator />
                                      <div className="flex justify-between font-semibold">
                                        <span>You get</span>
                                        <span className="text-green-500">${instantNet.toFixed(2)}</span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                                      <Zap className="w-3 h-3 text-yellow-500" />
                                      <span>Typically within ~30 minutes</span>
                                    </div>
                                  </div>
                                </div>

                                {selectedWithdrawType === "standard" && savings > 0 && (
                                  <p className="text-xs text-muted-foreground text-center" data-testid="text-savings-note">
                                    You save ${savings.toFixed(2)} with Standard withdrawal
                                  </p>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <DialogFooter>
                          <Button variant="outline" onClick={() => setWithdrawStep("amount")} data-testid="button-back-to-amount">
                            Back
                          </Button>
                          <Button
                            onClick={() => setWithdrawStep("options")}
                            data-testid="button-confirm-method"
                          >
                            Continue with {selectedWithdrawType === "standard" ? "Standard" : "Instant"}
                          </Button>
                        </DialogFooter>
                      </>
                    ) : (
                      <PayoutOptions
                        amount={withdrawAmountNum}
                        preSelectedType={selectedWithdrawType}
                        onSuccess={() => {
                          setWithdrawDialogOpen(false);
                          setWithdrawStep("amount");
                          setWithdrawAmount("");
                          setSelectedWithdrawType("standard");
                        }}
                        onCancel={() => setWithdrawStep("comparison")}
                      />
                    )}
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Bell className="w-5 h-5" />
                      Notifications
                    </CardTitle>
                  <CardDescription>Recent activity and updates</CardDescription>
                </div>
                {unreadNotifications.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => markAllReadMutation.mutate()}
                    data-testid="button-mark-all-read"
                  >
                    Mark all read
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {!notifications || notifications.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No notifications yet
                </p>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {notifications.slice(0, 5).map((notification) => (
                    <div 
                      key={notification.id} 
                      className={`p-3 rounded-md border ${notification.isRead ? 'bg-background' : 'bg-primary/5 border-primary/20'}`}
                      data-testid={`notification-${notification.id}`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm font-medium">{notification.title}</p>
                          <p className="text-xs text-muted-foreground mt-1">{notification.message}</p>
                        </div>
                        {!notification.isRead && (
                          <Badge variant="secondary" className="text-xs">New</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        {new Date(notification.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            </Card>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <History className="w-5 h-5" />
                    Transaction History
                  </CardTitle>
                  <CardDescription>Your wallet activity</CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportCsv}
                  disabled={filteredTransactions.length === 0}
                  data-testid="button-export-csv"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export CSV
                </Button>
              </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-3 mb-4 flex-wrap" data-testid="section-transaction-filters">
              <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as typeof sortOrder)}>
                <SelectTrigger className="sm:w-[150px]" data-testid="select-sort-order">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                  <SelectItem value="highest">Highest Amount</SelectItem>
                  <SelectItem value="lowest">Lowest Amount</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="sm:w-[160px]" data-testid="select-filter-type">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="winnings">Winnings</SelectItem>
                  <SelectItem value="withdrawal">Withdrawal</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                  <SelectItem value="deposit">Deposit</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search transactions..."
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  className="pl-9"
                  data-testid="input-filter-search"
                />
              </div>
              <Input
                type="date"
                value={filterDateFrom}
                onChange={(e) => setFilterDateFrom(e.target.value)}
                className="sm:w-[150px]"
                data-testid="input-filter-date-from"
              />
              <Input
                type="date"
                value={filterDateTo}
                onChange={(e) => setFilterDateTo(e.target.value)}
                className="sm:w-[150px]"
                data-testid="input-filter-date-to"
              />
            </div>
            {transactionsLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : !transactions || transactions.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                  <DollarSign className="w-8 h-8 text-muted-foreground" />
                </div>
                <p className="font-medium">No transactions yet</p>
                <p className="text-sm text-muted-foreground max-w-xs mx-auto">
                  When you pay league dues, receive payouts, or make deposits, they'll show up here.
                </p>
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                  <Search className="w-8 h-8 text-muted-foreground" />
                </div>
                <p className="font-medium">No matching transactions</p>
                <p className="text-sm text-muted-foreground">Try adjusting your filters or date range.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTransactions.map((tx) => (
                  <div 
                    key={tx.id} 
                    className="flex items-center justify-between p-3 rounded-md border hover-elevate"
                    data-testid={`transaction-${tx.id}`}
                  >
                    <div className="flex items-center gap-3">
                      {getTransactionIcon(tx.type)}
                      <div>
                        <div className="flex items-center gap-2">
                          {getTransactionBadge(tx.type)}
                          {tx.leagueName && (
                            <span className="text-xs text-muted-foreground">{tx.leagueName}</span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">{tx.description}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(tx.createdAt).toLocaleDateString()} at {new Date(tx.createdAt).toLocaleTimeString()}
                        </p>
                        {tx.type === "withdrawal" && tx.relatedWithdrawalId && withdrawalsById[tx.relatedWithdrawalId] && (
                          <PayoutStatusTracker withdrawal={withdrawalsById[tx.relatedWithdrawalId]} />
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-medium ${tx.amount > 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {tx.amount > 0 ? '+' : ''}{(tx.amount / 100).toFixed(2)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Balance: ${(tx.balanceAfter / 100).toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
