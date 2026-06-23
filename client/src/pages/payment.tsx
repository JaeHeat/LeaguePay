import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, useLocation, Link } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { StepProgress } from "@/components/step-progress";
import { StripeBadge } from "@/components/stripe-badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { motion, AnimatePresence } from "framer-motion";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  Trophy, DollarSign, Users, Clock, Check, 
  CreditCard, Loader2, Shield, Calendar, Lock, Wallet,
  ArrowRight, ArrowLeft, User, Sparkles, CheckCircle2, UserPlus,
  Crown, ScrollText, Timer, Star, Search, ChevronDown, HelpCircle, Info,
  AlertCircle, Mail
} from "lucide-react";
import logoIcon from "@/assets/images/logo-icon.png";
import { useAuth } from "@/hooks/use-auth";
import { queryClient } from "@/lib/queryClient";
import { format, formatDistanceToNow, isPast } from "date-fns";
import type { League, Member } from "@shared/schema";
import { useCurrency } from "@/hooks/use-currency";

interface PaymentLeague extends League {
  members: Member[];
  paidCount: number;
  totalMembers: number;
  commissionerName?: string;
}

const PLATFORM_FEE_PERCENT = 3.99;

function calculateTotal(league: PaymentLeague): number {
  const yearsRequired = league.requiredYearsUpfront || 1;
  const totalBuyIn = league.buyIn * yearsRequired;
  const platformFee = totalBuyIn * (PLATFORM_FEE_PERCENT / 100);
  return totalBuyIn + platformFee;
}

const STEPS = [
  { id: "welcome", label: "Welcome" },
  { id: "identity", label: "Your Identity" },
  { id: "account", label: "Account" },
  { id: "payment", label: "Payment" },
];

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 300 : -300,
    opacity: 0,
  }),
};

export default function Payment() {
  usePageMeta({ title: "Pay League Dues | LeaguePay", description: "Securely pay your fantasy league dues and get in the game." });
  const [, params] = useRoute("/pay/:leagueId");
  const [location] = useLocation();
  const { toast } = useToast();
  const { user, isLoading: authLoading } = useAuth();
  const { formatWithConversion } = useCurrency();
  const leagueId = params?.leagueId;
  
  const [currentStep, setCurrentStep] = useState(0);
  const [direction, setDirection] = useState(0);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [hasAutoSelected, setHasAutoSelected] = useState(false);
  const [isNewMember, setIsNewMember] = useState(false);
  const [sleeperUsername, setSleeperUsername] = useState("");
  
  const memberIdFromUrl = useMemo(() => {
    const searchParams = new URLSearchParams(location.split("?")[1] || "");
    return searchParams.get("member");
  }, [location]);

  const { data: walletData } = useQuery<{ balance: number }>({
    queryKey: ["/api/wallet"],
    enabled: !!user,
  });

  const { data: league, isLoading, isError: leagueError } = useQuery<PaymentLeague>({
    queryKey: ["/api/leagues", leagueId, "public"],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${leagueId}/public`);
      if (!res.ok) throw new Error("League not found");
      return res.json();
    },
    enabled: !!leagueId,
    retry: false,
  });

  const paymentMutation = useMutation({
    mutationFn: async () => {
      if (!selectedMemberId || !email) throw new Error("Missing data");
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/pay`, {
        memberId: selectedMemberId,
        email,
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Payment Failed",
        description: error.message || "Could not process payment",
        variant: "destructive",
      });
    },
  });

  const [, navigate] = useLocation();

  const walletPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!selectedMemberId) throw new Error("No member selected");
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/pay-with-wallet`, {
        memberId: selectedMemberId,
      });
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Payment Successful!",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "public"] });
      const season = league?.season || new Date().getFullYear().toString();
      const years = league?.requiredYearsUpfront || 1;
      const draftParam = league?.draftDate ? `&draft=${encodeURIComponent(new Date(league.draftDate).toISOString())}` : "";
      navigate(`/payment/success?league=${leagueId}&season=${season}&years=${years}&method=wallet${draftParam}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Wallet Payment Failed",
        description: error.message || "Could not process wallet payment",
        variant: "destructive",
      });
    },
  });

  const quickPayMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/pay-with-wallet`, {
        memberId,
      });
      return res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Payment Successful!",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "public"] });
      const season = league?.season || new Date().getFullYear().toString();
      const years = league?.requiredYearsUpfront || 1;
      const draftParam = league?.draftDate ? `&draft=${encodeURIComponent(new Date(league.draftDate).toISOString())}` : "";
      navigate(`/payment/success?league=${leagueId}&season=${season}&years=${years}&method=wallet${draftParam}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Wallet Payment Failed",
        description: error.message || "Could not process wallet payment",
        variant: "destructive",
      });
    },
  });

  const pendingMemberMutation = useMutation({
    mutationFn: async () => {
      if (!sleeperUsername || !email) throw new Error("Missing data");
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/pending-member`, {
        sleeperUsername,
        email,
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Reservation Failed",
        description: error.message || "Could not reserve your spot",
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (!hasAutoSelected && league?.members && memberIdFromUrl) {
      const memberExists = league.members.some(m => m.id === memberIdFromUrl);
      if (memberExists) {
        setSelectedMemberId(memberIdFromUrl);
        setHasAutoSelected(true);
      }
    }
  }, [league?.members, memberIdFromUrl, hasAutoSelected]);
  
  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  const goToStep = (step: number) => {
    setDirection(step > currentStep ? 1 : -1);
    setCurrentStep(step);
  };

  const nextStep = () => {
    if (currentStep < STEPS.length - 1) {
      goToStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      goToStep(currentStep - 1);
    }
  };

  const getActiveSteps = () => {
    if (user) {
      return STEPS.filter(s => s.id !== "account");
    }
    return STEPS;
  };

  const activeSteps = getActiveSteps();
  const actualCurrentStep = Math.min(currentStep, activeSteps.length - 1);

  if (isLoading || authLoading) {
    return <PaymentSkeleton />;
  }

  if (leagueError || !league) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md mx-auto text-center p-8" data-testid="card-league-not-found">
          <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">League Not Found</h2>
          <p className="text-muted-foreground mb-6">
            This payment link is invalid or has expired. Double-check the link with your commissioner, or try one of the options below.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button className="gap-2 w-full sm:w-auto" data-testid="button-not-found-dashboard" asChild>
              <Link href="/dashboard">
                <Trophy className="w-4 h-4" />
                Go to Dashboard
              </Link>
            </Button>
            <Button variant="outline" className="gap-2 w-full sm:w-auto" data-testid="button-not-found-home" asChild>
              <Link href="/">
                <ArrowLeft className="w-4 h-4" />
                Back to Home
              </Link>
            </Button>
          </div>
          <a href="mailto:support@leaguepay.com" className="block mt-4 text-xs text-muted-foreground hover:text-primary" data-testid="link-not-found-support">
            Need help? Contact support
          </a>
          <div className="mt-6 pt-4 border-t flex justify-center">
            <StripeBadge variant="footer" />
          </div>
        </Card>
      </div>
    );
  }

  const unpaidMembers = league.members.filter(m => m.paymentStatus !== "paid");
  const selectedMember = league.members.find(m => m.id === selectedMemberId);
  const paymentProgress = league.totalMembers > 0 
    ? (league.paidCount / league.totalMembers) * 100 
    : 0;
  const draftDate = league.draftDate ? new Date(league.draftDate) : null;
  const draftPassed = draftDate ? isPast(draftDate) : false;
  const yearsRequired = league.requiredYearsUpfront || 1;
  const totalBuyIn = league.buyIn * yearsRequired;
  const currency = league.currency || "USD";

  if (unpaidMembers.length === 0) {
    return (
      <PaymentLayout>
        <Card className="text-center p-8 max-w-md mx-auto">
          <CheckCircle2 className="w-16 h-16 text-primary mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">All Paid Up!</h2>
          <p className="text-muted-foreground">
            Everyone in {league.name} has already paid their buy-in.
          </p>
        </Card>
      </PaymentLayout>
    );
  }

  const currentUserMember = user ? league.members.find(m => m.userId === user.id) : null;
  if (currentUserMember?.paymentStatus === "paid") {
    return (
      <PaymentLayout>
        <Card className="text-center p-8 max-w-md mx-auto" data-testid="card-already-paid">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-9 h-9 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold mb-2">You're already paid ✓</h2>
          <p className="text-muted-foreground mb-1">
            Your ${league.buyIn} buy-in for <strong>{league.name}</strong> is confirmed.
          </p>
          {currentUserMember.paidAt && (
            <p className="text-xs text-muted-foreground mb-6">
              Paid {format(new Date(currentUserMember.paidAt), "MMMM d, yyyy")}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button className="gap-2" data-testid="button-go-dashboard" asChild>
              <Link href="/dashboard">
                <Trophy className="w-4 h-4" />
                Go to Dashboard
              </Link>
            </Button>
            <Button variant="outline" className="gap-2" data-testid="button-view-league" asChild>
              <Link href={`/leagues/${league.id}`}>
                <Users className="w-4 h-4" />
                View League
              </Link>
            </Button>
          </div>
        </Card>
      </PaymentLayout>
    );
  }

  return (
    <PaymentLayout onBack={() => currentStep > 0 ? prevStep() : (window.history.length > 1 ? window.history.back() : (window.location.href = "/"))}>
      <div className="max-w-2xl mx-auto">
        <StepProgress 
          steps={activeSteps} 
          currentStep={actualCurrentStep}
          className="mb-8"
        />

        <AnimatePresence mode="wait" custom={direction}>
          {currentStep === 0 && (
            <motion.div
              key="welcome"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <WelcomeStep 
                league={league}
                formatWithConversion={formatWithConversion}
                draftDate={draftDate}
                draftPassed={draftPassed}
                paymentProgress={paymentProgress}
                yearsRequired={yearsRequired}
                totalBuyIn={totalBuyIn}
                currency={currency}
                onNext={nextStep}
                user={user}
                walletData={walletData}
                onQuickPay={(memberId) => quickPayMutation.mutate(memberId)}
                isQuickPayPending={quickPayMutation.isPending}
              />
            </motion.div>
          )}

          {currentStep === 1 && (
            <motion.div
              key="identity"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <IdentityStep
                league={league}
                unpaidMembers={unpaidMembers}
                selectedMemberId={selectedMemberId}
                onSelectMember={setSelectedMemberId}
                onNext={() => {
                  if (user) {
                    goToStep(3);
                  } else {
                    nextStep();
                  }
                }}
                onBack={prevStep}
                isNewMember={isNewMember}
                onNewMemberToggle={setIsNewMember}
                sleeperUsername={sleeperUsername}
                onSleeperUsernameChange={setSleeperUsername}
              />
            </motion.div>
          )}

          {currentStep === 2 && !user && (
            <motion.div
              key="account"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <AccountStep
                email={email}
                onEmailChange={setEmail}
                onNext={nextStep}
                onBack={prevStep}
                onSkip={nextStep}
              />
            </motion.div>
          )}

          {((currentStep === 2 && user) || currentStep === 3) && (
            <motion.div
              key="payment"
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <PaymentStep
                league={league}
                selectedMember={selectedMember}
                email={email}
                onEmailChange={setEmail}
                walletData={walletData}
                user={user}
                formatWithConversion={formatWithConversion}
                paymentMutation={paymentMutation}
                walletPaymentMutation={walletPaymentMutation}
                pendingMemberMutation={pendingMemberMutation}
                onBack={() => goToStep(user ? 1 : 2)}
                isNewMember={isNewMember}
                sleeperUsername={sleeperUsername}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-8 text-center">
          <div className="flex items-center gap-4 justify-center text-sm text-muted-foreground mb-4">
            <span>Who's paid?</span>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {league.members.map((member) => (
              <div
                key={member.id}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
                  member.paymentStatus === "paid"
                    ? "bg-primary/20 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                <Avatar className="w-5 h-5">
                  <AvatarImage src={member.avatarUrl || undefined} />
                  <AvatarFallback className="text-[10px]">
                    {member.displayName[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span>{member.displayName}</span>
                {member.paymentStatus === "paid" && (
                  <Check className="w-3 h-3" />
                )}
              </div>
            ))}
          </div>
        </div>

        <PaymentStatusLookup leagueId={leagueId!} />
      </div>
    </PaymentLayout>
  );
}

function PaymentLayout({ children, onBack }: { children: React.ReactNode; onBack?: () => void }) {
  const defaultBack = () => window.history.length > 1 ? window.history.back() : (window.location.href = "/");
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={onBack ?? defaultBack}
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-payment-back"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <div className="w-px h-5 bg-border" />
              <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
              <span className="font-semibold text-lg hidden sm:inline"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8">
        {children}
      </main>

      <footer className="border-t py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded bg-primary flex items-center justify-center">
                <Trophy className="w-3 h-3 text-primary-foreground" />
              </div>
              <span>Powered by LeaguePay</span>
            </div>
            <StripeBadge variant="footer" />
            <Link href="/" className="text-primary hover:underline text-xs" data-testid="link-learn-about">
              Learn more about LeaguePay
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface WelcomeStepProps {
  league: PaymentLeague;
  formatWithConversion: (amount: number, currency: string) => string;
  draftDate: Date | null;
  draftPassed: boolean;
  paymentProgress: number;
  yearsRequired: number;
  totalBuyIn: number;
  currency: string;
  onNext: () => void;
  user: any;
  walletData: { balance: number } | undefined;
  onQuickPay: (memberId: string) => void;
  isQuickPayPending: boolean;
}

function WelcomeStep({ 
  league, 
  formatWithConversion, 
  draftDate, 
  draftPassed, 
  paymentProgress,
  yearsRequired,
  totalBuyIn,
  currency,
  onNext,
  user,
  walletData,
  onQuickPay,
  isQuickPayPending
}: WelcomeStepProps) {
  const unpaidMembers = league.members.filter(m => m.paymentStatus !== "paid");
  const totalBuyInCents = totalBuyIn * 100;
  const hasEnoughBalance = walletData && walletData.balance >= totalBuyInCents;
  
  const userMember = user ? unpaidMembers.find(m => 
    m.email?.toLowerCase() === user.email?.toLowerCase() ||
    m.displayName?.toLowerCase() === user.username?.toLowerCase()
  ) : null;
  
  const canQuickPay = user && hasEnoughBalance && (userMember || unpaidMembers.length === 1);
  const quickPayMember = userMember || (unpaidMembers.length === 1 ? unpaidMembers[0] : null);

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-primary/20 via-primary/10 to-transparent p-6 border-b">
        <div className="flex items-start gap-4">
          <motion.div 
            className="w-16 h-16 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0 border-2 border-primary/30"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", delay: 0.1 }}
          >
            {league.avatarUrl ? (
              <img 
                src={league.avatarUrl} 
                alt={league.name}
                className="w-16 h-16 rounded-xl object-cover"
              />
            ) : (
              <Trophy className="w-8 h-8 text-primary" />
            )}
          </motion.div>
          <div className="flex-1">
            <motion.div
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.15 }}
            >
              <Badge variant="secondary" className="mb-2">
                {league.season} Season
              </Badge>
              <h1 className="text-2xl font-bold" data-testid="text-league-name">
                {league.name}
              </h1>
              <p className="text-muted-foreground flex items-center gap-2 mt-1">
                <Users className="w-4 h-4" />
                {league.totalMembers} members
                <span className="text-muted-foreground/50">•</span>
                {league.sport?.toUpperCase()}
              </p>
              {league.paidCount > 0 && (
                <div className="inline-flex items-center gap-1.5 mt-2 bg-green-500/10 border border-green-500/20 text-green-600 dark:text-green-400 text-xs font-medium px-2.5 py-1 rounded-full" data-testid="badge-social-proof">
                  <Check className="w-3 h-3" />
                  {league.paidCount === league.totalMembers
                    ? "All members have paid!"
                    : `${league.paidCount} of ${league.totalMembers} already paid`}
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </div>

      <CardContent className="p-6 space-y-6">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-center py-4"
        >
          {(() => {
            const platformFee = totalBuyIn * (PLATFORM_FEE_PERCENT / 100);
            const totalWithFee = totalBuyIn + platformFee;
            return (
              <>
                <p className="text-sm text-muted-foreground mb-2">Total Due</p>
                <p className="text-5xl font-bold text-primary" data-testid="text-total-due">
                  {formatWithConversion(totalWithFee * 100, currency)}
                </p>
                <div className="mt-3 inline-flex flex-col items-start gap-1 text-sm bg-muted/50 rounded-lg px-4 py-3" data-testid="section-fee-breakdown">
                  <div className="flex items-center justify-between w-full gap-6">
                    <span className="text-muted-foreground">Buy-in</span>
                    <span className="font-medium">{formatWithConversion(totalBuyIn * 100, currency)}</span>
                  </div>
                  <div className="flex items-center justify-between w-full gap-6">
                    <span className="text-muted-foreground">
                      Platform Fee
                      <span className="ml-1 text-xs">({PLATFORM_FEE_PERCENT}% · +{formatWithConversion(platformFee * 100, currency)})</span>
                    </span>
                    <span className="font-medium text-amber-500 dark:text-amber-400">+{formatWithConversion(platformFee * 100, currency)}</span>
                  </div>
                  <div className="w-full border-t my-1" />
                  <div className="flex items-center justify-between w-full gap-6">
                    <span className="font-semibold">Total</span>
                    <span className="font-semibold text-primary">{formatWithConversion(totalWithFee * 100, currency)}</span>
                  </div>
                </div>
                {league.buyIn >= 100 && (
                  <p className="mt-3 text-xs text-muted-foreground flex items-center gap-1.5 justify-center" data-testid="text-installment-note">
                    <Info className="w-3.5 h-3.5 flex-shrink-0" />
                    This league has a high buy-in. Consider discussing installment options with your commissioner before paying.
                  </p>
                )}
                <Dialog>
                  <DialogTrigger asChild>
                    <button
                      className="text-xs text-muted-foreground underline hover:text-foreground transition-colors mt-2"
                      data-testid="link-refund-policy"
                    >
                      Refund Policy
                    </button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Refund Policy</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 text-sm text-muted-foreground" data-testid="dialog-refund-policy-content">
                      <p>All payments are processed through Stripe's secure platform. Funds are held until your commissioner initiates a payout or refund — LeaguePay does not control or pocket your money.</p>
                      <p>Refund requests must be submitted to your commissioner, who can approve them through their dashboard. LeaguePay cannot issue refunds on the commissioner's behalf.</p>
                      <p>Platform fees (3.99%) are non-refundable once payment is processed.</p>
                      <p>Approved refunds are returned to your original payment method within 5–10 business days.</p>
                    </div>
                  </DialogContent>
                </Dialog>
              </>
            );
          })()}
          {yearsRequired > 1 && (
            <div className="mt-4 space-y-0" data-testid="section-dynasty-timeline">
              {Array.from({ length: yearsRequired }, (_, i) => {
                const startYear = parseInt(league.season) || new Date().getFullYear();
                const year = startYear + i;
                return (
                  <div key={year} className="flex items-center gap-3 py-1.5">
                    <div className="flex flex-col items-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-primary" />
                      {i < yearsRequired - 1 && <div className="w-px h-4 bg-primary/30" />}
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {year} Season
                    </span>
                    <span className="text-sm font-medium ml-auto">
                      {formatWithConversion(league.buyIn * 100, currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>

        {draftDate && !draftPassed && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.25 }}
            className="p-4 bg-warning/10 border border-warning/20 rounded-lg"
          >
            <div className="flex items-center gap-3 mb-2">
              <Timer className="w-5 h-5 text-warning flex-shrink-0" />
              <p className="font-semibold text-sm">Draft Countdown</p>
            </div>
            {(() => {
              const now = new Date();
              const diff = draftDate.getTime() - now.getTime();
              const days = Math.floor(diff / (1000 * 60 * 60 * 24));
              const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
              const isUrgent = days <= 3;
              
              return (
                <div className="flex items-center gap-3">
                  <div className={`flex items-center gap-2 ${isUrgent ? "text-destructive" : ""}`}>
                    <div className="text-center p-2 bg-background rounded-lg min-w-[3rem]">
                      <p className={`text-xl font-bold ${isUrgent ? "text-destructive" : ""}`}>{days}</p>
                      <p className="text-[10px] text-muted-foreground uppercase">Days</p>
                    </div>
                    <span className="text-muted-foreground">:</span>
                    <div className="text-center p-2 bg-background rounded-lg min-w-[3rem]">
                      <p className={`text-xl font-bold ${isUrgent ? "text-destructive" : ""}`}>{hours}</p>
                      <p className="text-[10px] text-muted-foreground uppercase">Hours</p>
                    </div>
                  </div>
                  <div className="flex-1 ml-2">
                    <p className={`text-sm font-medium ${isUrgent ? "text-destructive" : ""}`}>
                      {isUrgent ? "Pay before it's too late!" : "Pay before the draft"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format(draftDate, "EEEE, MMM d 'at' h:mm a")}
                    </p>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-muted-foreground">Payment Progress</span>
            <span className="font-medium">{league.paidCount} of {league.totalMembers} paid</span>
          </div>
          <Progress value={paymentProgress} className="h-2" />
          {(() => {
            const paidMembers = league.members.filter(m => m.paymentStatus === "paid");
            if (paidMembers.length === 0) return null;
            let text = "";
            if (paidMembers.length <= 3) {
              const names = paidMembers.map(m => m.displayName);
              if (names.length === 1) text = `${names[0]} already paid`;
              else if (names.length === 2) text = `${names[0]} and ${names[1]} already paid`;
              else text = `${names[0]}, ${names[1]}, and ${names[2]} already paid`;
            } else {
              text = `${paidMembers[0].displayName}, ${paidMembers[1].displayName}, and ${paidMembers.length - 2} others already paid`;
            }
            return (
              <p className="text-xs text-muted-foreground mt-1.5" data-testid="text-social-proof">
                {text}
              </p>
            );
          })()}
        </motion.div>

        {league.payoutStructure && league.payoutStructure.length > 0 && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.35 }}
            className="p-4 bg-muted/50 rounded-lg"
            data-testid="section-payout-preview"
          >
            <p className="text-sm font-medium mb-3 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-primary" />
              What You Could Win
            </p>
            <div className="grid grid-cols-3 gap-3 text-center">
              {league.payoutStructure
                .sort((a, b) => a.place - b.place)
                .slice(0, 3)
                .map((payout) => {
                  const totalPot = league.buyIn * league.totalMembers;
                  const amount = payout.amount 
                    ? payout.amount 
                    : Math.round(totalPot * (payout.percentage || 0) / 100);
                  const placeLabels = ["1st", "2nd", "3rd"];
                  const placeColors = ["text-primary", "text-foreground", "text-foreground"];
                  return (
                    <div key={payout.place}>
                      <p className="text-xs text-muted-foreground">{placeLabels[payout.place - 1] || `${payout.place}th`} Place</p>
                      <p className={`text-xl font-bold ${placeColors[payout.place - 1] || ""}`}>
                        {formatWithConversion(amount * 100, currency)}
                      </p>
                      {payout.percentage && (
                        <p className="text-[10px] text-muted-foreground">{payout.percentage}% of pot</p>
                      )}
                    </div>
                  );
                })}
            </div>
            <p className="text-xs text-muted-foreground text-center mt-2">
              Total Prize Pool: {formatWithConversion(league.buyIn * league.totalMembers * 100, currency)}
            </p>
          </motion.div>
        )}

        {league.commissionerName && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.38 }}
            className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg"
            data-testid="section-commissioner-info"
          >
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Crown className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1">
              <p className="text-xs text-muted-foreground">Commissioner</p>
              <p className="text-sm font-medium">{league.commissionerName}</p>
            </div>
            <Badge variant="secondary" className="text-xs gap-1">
              <Shield className="w-3 h-3" />
              Verified
            </Badge>
          </motion.div>
        )}

        {league.rules && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="p-4 border rounded-lg bg-muted/30"
            data-testid="section-league-rules"
          >
            <h3 className="font-semibold text-sm flex items-center gap-2 mb-3">
              <ScrollText className="w-4 h-4 text-primary" />
              League Rules & Bylaws
            </h3>
            <div
              className={`p-3 border rounded-md bg-background text-sm text-muted-foreground whitespace-pre-wrap ${
                league.rules.length > 500 ? "max-h-[200px] overflow-y-auto" : ""
              }`}
            >
              {league.rules}
            </div>
          </motion.div>
        )}

        {canQuickPay && quickPayMember && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.35 }}
            className="p-4 bg-green-500/10 border border-green-500/20 rounded-lg space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-green-600" />
                <span className="font-medium text-green-600">Quick Pay Available</span>
              </div>
              <Badge variant="secondary" className="bg-green-500/20 text-green-600">
                No Fees
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Pay instantly using your wallet balance of {formatWithConversion(walletData!.balance, currency)}
            </p>
            <Button
              className="w-full gap-2 bg-green-600 hover:bg-green-700"
              size="lg"
              disabled={isQuickPayPending}
              onClick={() => onQuickPay(quickPayMember.id)}
              data-testid="button-quick-pay"
            >
              {isQuickPayPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Wallet className="w-4 h-4" />
                  Pay {formatWithConversion(totalBuyInCents, currency)} from Wallet
                </>
              )}
            </Button>
            <p className="text-xs text-center text-muted-foreground">
              Paying as {quickPayMember.displayName}
            </p>
          </motion.div>
        )}

        {canQuickPay && (
          <div className="flex items-center gap-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">or continue with card</span>
            <div className="flex-1 h-px bg-border" />
          </div>
        )}

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: canQuickPay ? 0.45 : 0.35 }}
        >
          <Button 
            className="w-full gap-2" 
            size="lg"
            variant={canQuickPay ? "outline" : "default"}
            onClick={onNext}
            data-testid="button-get-started"
          >
            {canQuickPay ? "Pay with Card Instead" : "Get Started"}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </motion.div>
      </CardContent>
    </Card>
  );
}

interface IdentityStepProps {
  league: PaymentLeague;
  unpaidMembers: Member[];
  selectedMemberId: string | null;
  onSelectMember: (id: string) => void;
  onNext: () => void;
  onBack: () => void;
  isNewMember: boolean;
  onNewMemberToggle: (isNew: boolean) => void;
  sleeperUsername: string;
  onSleeperUsernameChange: (username: string) => void;
}

function IdentityStep({ 
  league,
  unpaidMembers, 
  selectedMemberId, 
  onSelectMember, 
  onNext, 
  onBack,
  isNewMember,
  onNewMemberToggle,
  sleeperUsername,
  onSleeperUsernameChange
}: IdentityStepProps) {
  const isSleeperLeague = !!league.sleeperId;
  const [searchQuery, setSearchQuery] = useState("");

  const filteredUnpaidMembers = searchQuery
    ? unpaidMembers.filter(m => m.displayName.toLowerCase().includes(searchQuery.toLowerCase()))
    : unpaidMembers;
  
  if (unpaidMembers.length === 0 && !isNewMember) {
    return (
      <Card>
        <CardContent className="pt-10 pb-10 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-green-500/15 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          </div>
          <div>
            <h3 className="text-lg font-bold mb-1">Everyone's Paid Up!</h3>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              All members in <strong>{league.name}</strong> have already paid their dues for this season. Nothing left to collect.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 mt-2">
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => onNewMemberToggle(true)}
              data-testid="button-new-member-all-paid"
            >
              <UserPlus className="w-4 h-4" />
              I'm New to This League
            </Button>
            <Button className="gap-2" data-testid="button-go-dashboard-all-paid" asChild><Link href="/dashboard">
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
            </Link></Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isNewMember) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            New Member Registration
          </CardTitle>
          <CardDescription>
            Reserve your spot in {league.name} by paying upfront
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
            <h4 className="font-medium mb-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              How it works
            </h4>
            <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
              <li>Enter your Sleeper username below</li>
              <li>Complete your payment to reserve your spot</li>
              <li>Join the league on Sleeper (the commissioner will add you)</li>
              <li>Your payment will be matched to your roster spot</li>
            </ol>
          </div>

          <div className="space-y-2">
            <Label htmlFor="sleeper-username">Sleeper Username</Label>
            <Input
              id="sleeper-username"
              placeholder="Enter your Sleeper username"
              value={sleeperUsername}
              onChange={(e) => onSleeperUsernameChange(e.target.value)}
              data-testid="input-sleeper-username"
            />
            <p className="text-xs text-muted-foreground">
              This is the username you use on the Sleeper app
            </p>
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => onNewMemberToggle(false)}
              data-testid="button-back-to-roster"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Roster
            </Button>
            <Button 
              className="flex-1 gap-2"
              disabled={!sleeperUsername.trim()}
              onClick={onNext}
              data-testid="button-continue-new-member"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <User className="w-5 h-5 text-primary" />
          Who Are You?
        </CardTitle>
        <CardDescription>
          {isSleeperLeague 
            ? "Select your name from the Sleeper roster below"
            : "Select your name from the league roster"
          }
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {unpaidMembers.length >= 4 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
              data-testid="input-search-member"
            />
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredUnpaidMembers.map((member, index) => (
            <motion.button
              key={member.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              onClick={() => onSelectMember(member.id)}
              className={`p-4 rounded-xl border-2 text-left transition-all ${
                selectedMemberId === member.id
                  ? "border-primary bg-primary/10 shadow-md"
                  : "border-border hover:border-primary/50 hover:bg-muted/50"
              }`}
              data-testid={`button-select-member-${member.id}`}
            >
              <div className="flex flex-col items-center gap-2 text-center">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={member.avatarUrl || undefined} />
                  <AvatarFallback className="text-lg">
                    {member.displayName[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm font-medium truncate w-full">
                  {member.displayName}
                </span>
                {selectedMemberId === member.id && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute top-2 right-2"
                  >
                    <CheckCircle2 className="w-5 h-5 text-primary" />
                  </motion.div>
                )}
              </div>
            </motion.button>
          ))}
        </div>

        <button
          onClick={() => onNewMemberToggle(true)}
          className="w-full p-4 rounded-xl border-2 border-dashed border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/50 transition-all flex items-center justify-center gap-2 text-muted-foreground hover:text-foreground"
          data-testid="button-new-member"
        >
          <UserPlus className="w-5 h-5" />
          <span className="font-medium">I'm new to this league</span>
        </button>

        <div className="text-center space-y-1">
          <p className="text-xs text-muted-foreground" data-testid="text-not-me-hint">
            Don't see your name? Your commissioner may need to add you to the roster on Sleeper first.
          </p>
          <NotifyCommissionerDialog league={league} />
        </div>

        {selectedMemberId && !isNewMember && (() => {
          const selected = unpaidMembers.find(m => m.id === selectedMemberId);
          if (!selected) return null;
          return (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-xl border border-primary/30 bg-primary/5"
              data-testid="member-confirmation"
            >
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={selected.avatarUrl || undefined} />
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {selected.displayName[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <p className="font-medium text-sm">Paying as <strong>{selected.displayName}</strong></p>
                  <p className="text-xs text-muted-foreground">Make sure this is your team</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground"
                  onClick={() => onSelectMember("")}
                  data-testid="button-change-member"
                >
                  Not you? Change
                </Button>
              </div>
            </motion.div>
          );
        })()}

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="gap-2"
            onClick={onBack}
            data-testid="button-back"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <Button 
            className="flex-1 gap-2"
            disabled={!selectedMemberId}
            onClick={onNext}
            data-testid="button-continue"
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface AccountStepProps {
  email: string;
  onEmailChange: (email: string) => void;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

function AccountStep({ email, onEmailChange, onNext, onBack, onSkip }: AccountStepProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          Create Your Account
        </CardTitle>
        <CardDescription>
          Join LeaguePay to track your payments, winnings, and league history
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="p-4 bg-green-500/5 border border-green-500/30 rounded-lg space-y-3">
          <h4 className="font-medium flex items-center gap-2 text-green-700 dark:text-green-400">
            <CheckCircle2 className="w-4 h-4" />
            Free account — huge benefits
          </h4>
          <ul className="text-sm text-muted-foreground space-y-2 ml-6">
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
              <span><strong className="text-foreground">Skip the {PLATFORM_FEE_PERCENT}% platform fee</strong> — pay future buy-ins from your wallet, fee-free</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
              <span>Winnings land in your wallet instantly — no bank wait</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
              <span>Track your full fantasy career: payments, wins, and P&L</span>
            </li>
          </ul>
        </div>

        <Button 
          className="w-full gap-2" 
          size="lg"
          onClick={() => {
            const currentUrl = window.location.pathname + window.location.search;
            window.location.href = `/auth?returnUrl=${encodeURIComponent(currentUrl)}`;
          }}
          data-testid="button-sign-up"
        >
          <User className="w-4 h-4" />
          Create Account
        </Button>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">or continue as guest</span>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="guest-email">Email Address</Label>
          <Input
            id="guest-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            data-testid="input-guest-email"
          />
          <p className="text-xs text-muted-foreground">
            We'll send your payment confirmation to this email
          </p>
        </div>

        <div className="p-4 bg-muted/50 border border-border rounded-lg" data-testid="callout-guest-tracking-warning">
          <div className="flex items-start gap-3">
            <ScrollText className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-medium">Paying as a guest</p>
              <p className="text-xs text-muted-foreground">
                You'll receive an email confirmation. Create a free account above to unlock payment tracking, wallet winnings, and fee-free future pay-ins.
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="gap-2"
            onClick={onBack}
            data-testid="button-back"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <Button 
            variant="secondary"
            className="flex-1 gap-2"
            disabled={!email}
            onClick={onSkip}
            data-testid="button-continue-guest"
          >
            Continue as Guest
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface PaymentStepProps {
  league: PaymentLeague;
  selectedMember: Member | undefined;
  email: string;
  onEmailChange: (email: string) => void;
  walletData: { balance: number } | undefined;
  user: any;
  formatWithConversion: (amount: number, currency: string) => string;
  paymentMutation: any;
  walletPaymentMutation: any;
  pendingMemberMutation?: any;
  onBack: () => void;
  isNewMember?: boolean;
  sleeperUsername?: string;
}

function PaymentStep({
  league,
  selectedMember,
  email,
  onEmailChange,
  walletData,
  user,
  formatWithConversion,
  paymentMutation,
  walletPaymentMutation,
  pendingMemberMutation,
  onBack,
  isNewMember = false,
  sleeperUsername = "",
}: PaymentStepProps) {
  const yearsRequired = league.requiredYearsUpfront || 1;
  const totalBuyIn = league.buyIn * yearsRequired;
  const platformFee = totalBuyIn * (PLATFORM_FEE_PERCENT / 100);
  const total = totalBuyIn + platformFee;
  const currency = league.currency || "USD";
  const [agreedToBylaws, setAgreedToBylaws] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  return (
    <Card aria-labelledby="payment-step-title" aria-describedby="payment-step-desc">
      <CardHeader>
        <CardTitle id="payment-step-title" className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-primary" />
          Complete Payment
        </CardTitle>
        <CardDescription id="payment-step-desc">
          Review your payment details and complete checkout. Total due: {formatWithConversion(total * 100, currency)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isNewMember ? (
          <div className="flex items-center gap-3 p-3 bg-primary/5 border border-primary/20 rounded-lg">
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
              <UserPlus className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-medium">@{sleeperUsername}</p>
              <p className="text-sm text-muted-foreground">New member reservation</p>
            </div>
            <Badge variant="secondary" className="ml-auto">
              Pending Join
            </Badge>
          </div>
        ) : selectedMember && (
          <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
            <Avatar className="h-10 w-10">
              <AvatarImage src={selectedMember.avatarUrl || undefined} />
              <AvatarFallback>
                {selectedMember.displayName[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium">{selectedMember.displayName}</p>
              <p className="text-sm text-muted-foreground">{league.name}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={onBack}
              data-testid="button-change-member"
            >
              Change
            </Button>
          </div>
        )}

        <div className="p-4 bg-muted/50 rounded-lg space-y-3">
          <h4 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
            Payment Summary
          </h4>
          
          {yearsRequired > 1 ? (
            <>
              <div className="flex items-center justify-between">
                <span>Annual Buy-In</span>
                <span className="font-medium">{formatWithConversion(league.buyIn * 100, currency)}</span>
              </div>
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  Years Required
                </span>
                <span>x {yearsRequired}</span>
              </div>
              <div className="flex items-center justify-between border-t pt-2">
                <span>Subtotal</span>
                <span className="font-medium">{formatWithConversion(totalBuyIn * 100, currency)}</span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between">
              <span>Buy-In ({league.season})</span>
              <span className="font-medium">{formatWithConversion(league.buyIn * 100, currency)}</span>
            </div>
          )}
          
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="flex items-center gap-1 cursor-help underline decoration-dotted" data-testid="text-platform-fee-label">
                    Platform Fee ({PLATFORM_FEE_PERCENT}%)
                    <Info className="w-3 h-3" />
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-[220px] text-xs">
                  Covers Stripe payment processing and LeaguePay platform costs. Your commissioner receives the full buy-in amount.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span>{formatWithConversion(Math.round(platformFee * 100), currency)}</span>
          </div>
          
          <div className="border-t pt-3 flex items-center justify-between text-xl font-bold">
            <span>Total</span>
            <span className="text-primary">{formatWithConversion(Math.round(total * 100), currency)}</span>
          </div>
          <div className="flex items-start gap-2 p-2 rounded-md bg-muted/30 text-xs text-muted-foreground" data-testid="text-escrow-note">
            <Shield className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" />
            <span>Your payment is processed securely through Stripe and held until your commissioner distributes winnings.</span>
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <button
                className="text-xs text-muted-foreground underline hover:text-foreground transition-colors mt-1"
                data-testid="link-refund-policy-payment-step"
              >
                Refund Policy
              </button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Refund Policy</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-sm text-muted-foreground" data-testid="dialog-refund-policy-payment-content">
                <p>All payments are processed through Stripe's secure platform. Funds are held until your commissioner initiates a payout or refund — LeaguePay does not control or pocket your money.</p>
                <p>Refund requests must be submitted to your commissioner, who can approve them through their dashboard. LeaguePay cannot issue refunds on the commissioner's behalf.</p>
                <p>Platform fees (3.99%) are non-refundable once payment is processed.</p>
                <p>Approved refunds are returned to your original payment method within 5–10 business days.</p>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {user && (!walletData || walletData.balance === 0) && (
          <div className="flex items-center gap-3 p-3 bg-green-500/10 border border-green-500/20 rounded-lg" data-testid="banner-wallet-nudge">
            <Wallet className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-green-700 dark:text-green-400">Save {PLATFORM_FEE_PERCENT}% with your wallet</p>
              <p className="text-xs text-green-600/80 dark:text-green-500/80">Fund your LeaguePay wallet to skip the platform fee on this and all future payments.</p>
            </div>
            <Link href="/wallet" className="text-xs font-medium text-green-700 dark:text-green-400 underline whitespace-nowrap" data-testid="link-fund-wallet">
              Fund wallet
            </Link>
          </div>
        )}

        {user && walletData && walletData.balance > 0 && (
          <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" />
                <span className="font-medium">Pay with Wallet</span>
              </div>
              <span className="text-sm text-muted-foreground">
                Balance: {formatWithConversion(walletData.balance, currency)}
              </span>
            </div>
            
            {(() => {
              const totalBuyInCents = totalBuyIn * 100;
              const hasEnoughBalance = walletData.balance >= totalBuyInCents;
              
              return (
                <>
                  <p className="text-sm text-muted-foreground">
                    {hasEnoughBalance 
                      ? "Use your wallet balance to pay without platform fees!" 
                      : `You need ${formatWithConversion(totalBuyInCents, currency)} but only have ${formatWithConversion(walletData.balance, currency)}`
                    }
                  </p>
                  <Button
                    variant="outline"
                    className="w-full gap-2 border-primary/30"
                    disabled={!hasEnoughBalance || walletPaymentMutation.isPending}
                    onClick={() => walletPaymentMutation.mutate()}
                    data-testid="button-pay-with-wallet"
                  >
                    {walletPaymentMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Wallet className="w-4 h-4" />
                        Pay {formatWithConversion(totalBuyIn * 100, currency)} from Wallet
                      </>
                    )}
                  </Button>
                </>
              );
            })()}
          </div>
        )}

        {user && walletData && walletData.balance > 0 && (
          <div className="flex items-center gap-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">or pay with card</span>
            <div className="flex-1 h-px bg-border" />
          </div>
        )}

        {!user && (
          <div className="space-y-2">
            <Label htmlFor="email">Your Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              data-testid="input-email"
            />
            <p className="text-xs text-muted-foreground">
              We'll send your payment confirmation here
            </p>
          </div>
        )}

        <div className="space-y-3">
          {league.rules && (
            <div className="flex items-start gap-2" data-testid="checkbox-agree-bylaws">
              <Checkbox
                id="agree-bylaws"
                checked={agreedToBylaws}
                onCheckedChange={(checked) => setAgreedToBylaws(checked === true)}
              />
              <label htmlFor="agree-bylaws" className="text-sm text-muted-foreground cursor-pointer leading-tight">
                I have read and agree to the league bylaws
              </label>
            </div>
          )}
          <div className="flex items-start gap-2" data-testid="checkbox-agree-terms">
            <Checkbox
              id="agree-terms"
              checked={agreedToTerms}
              onCheckedChange={(checked) => setAgreedToTerms(checked === true)}
            />
            <label htmlFor="agree-terms" className="text-sm text-muted-foreground cursor-pointer leading-tight">
              I agree to the payment terms. Payments are processed by Stripe. Refunds are subject to commissioner approval.
            </label>
          </div>
        </div>

        {league.buyIn >= 100 && (
          <div className="flex items-start gap-3 p-3 bg-muted/50 border border-border rounded-lg" data-testid="text-installment-note-payment-step">
            <Info className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <p className="text-sm text-muted-foreground">
              This league has a high buy-in. Consider discussing installment options with your commissioner before paying.
            </p>
          </div>
        )}

        <Collapsible>
          <CollapsibleTrigger asChild>
            <button
              className="flex items-center gap-2 w-full text-sm text-muted-foreground hover:text-foreground transition-colors py-2"
              data-testid="button-refund-policy-toggle"
            >
              <HelpCircle className="w-4 h-4 flex-shrink-0" />
              <span>How Refunds Work</span>
              <ChevronDown className="w-4 h-4 ml-auto transition-transform duration-200 [[data-state=open]>&]:rotate-180" />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="p-4 bg-muted/50 rounded-lg space-y-3 text-sm text-muted-foreground" data-testid="section-refund-policy">
              <div className="flex items-start gap-2">
                <Shield className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-foreground">Commissioner-Approved Refunds</p>
                  <p>All refund requests are reviewed and approved by your league commissioner. Contact them directly to initiate a refund.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-foreground">Processing Time</p>
                  <p>Once approved, refunds are typically processed within 5-10 business days back to your original payment method.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <DollarSign className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-foreground">Platform Fees</p>
                  <p>Platform fees are non-refundable. Only the buy-in amount is eligible for a refund.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <ScrollText className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-foreground">After the Season Starts</p>
                  <p>Refunds after the season has started are at the sole discretion of the league commissioner and may be partial or denied.</p>
                </div>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <Button
          className="w-full gap-2"
          size="lg"
          disabled={!email || paymentMutation.isPending || pendingMemberMutation?.isPending || !agreedToTerms || (!!league.rules && !agreedToBylaws)}
          onClick={() => isNewMember && pendingMemberMutation ? pendingMemberMutation.mutate() : paymentMutation.mutate()}
          data-testid="button-pay-now"
        >
          {(paymentMutation.isPending || pendingMemberMutation?.isPending) ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <CreditCard className="w-4 h-4" />
              {isNewMember ? "Reserve Spot & Pay" : "Pay"} {formatWithConversion(Math.round(total * 100), currency)}
            </>
          )}
        </Button>

        <div className="flex items-center justify-center gap-3 flex-wrap text-[10px] font-semibold tracking-wide text-muted-foreground">
          <span className="px-2 py-1 rounded border bg-muted/30">VISA</span>
          <span className="px-2 py-1 rounded border bg-muted/30">MASTERCARD</span>
          <span className="px-2 py-1 rounded border bg-muted/30">AMEX</span>
          <span className="px-2 py-1 rounded border bg-muted/30">DISCOVER</span>
          <span className="px-2 py-1 rounded border bg-muted/30">APPLE PAY</span>
          <span className="px-2 py-1 rounded border bg-muted/30">GOOGLE PAY</span>
        </div>

        <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Shield className="w-3 h-3" />
            Secure Payment
          </div>
          <div className="flex items-center gap-1">
            <Lock className="w-3 h-3" />
            256-bit Encryption
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground" data-testid="text-safe-to-leave">
          Safe to close this page — your spot won't be charged until you complete checkout.
        </p>
      </CardContent>
    </Card>
  );
}

function NotifyCommissionerDialog({ league }: { league: PaymentLeague }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [notifyEmail, setNotifyEmail] = useState("");

  // No public support/notify endpoint exists for unauthenticated payers, so we
  // honestly hand off to email (pre-filled to support) rather than invent one.
  const handleSubmit = () => {
    if (!name.trim() || !notifyEmail.trim()) {
      toast({
        title: "Missing details",
        description: "Please enter your name and email so the commissioner can reach you.",
        variant: "destructive",
      });
      return;
    }
    const subject = `Can't find my name — ${league.name}`;
    const body =
      `Member can't find themselves: ${name.trim()} ${notifyEmail.trim()}\n\n` +
      `League: ${league.name}\n` +
      `Payment link: ${window.location.origin}/pay/${league.id}\n` +
      (league.commissionerName ? `Commissioner: ${league.commissionerName}\n` : "") +
      `\nPlease add me to the roster so I can pay my dues.`;
    window.location.href = `mailto:support@leaguepay.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    toast({
      title: "Opening your email app",
      description: "Send the pre-filled message and your commissioner will be notified to add you.",
    });
    setOpen(false);
    setName("");
    setNotifyEmail("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
          data-testid="link-notify-commissioner"
        >
          <Mail className="w-3 h-3" />
          Notify the commissioner
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            Notify the commissioner
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Can't find your name in {league.name}? Send your details and your commissioner will be asked to add you to the roster.
          </p>
          <div className="space-y-2">
            <Label htmlFor="notify-name">Your Name</Label>
            <Input
              id="notify-name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="input-notify-name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notify-email">Your Email</Label>
            <Input
              id="notify-email"
              type="email"
              placeholder="you@example.com"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              data-testid="input-notify-email"
            />
          </div>
          <Button
            className="w-full gap-2"
            onClick={handleSubmit}
            data-testid="button-submit-notify"
          >
            <Mail className="w-4 h-4" />
            Send to Commissioner
          </Button>
          <p className="text-[11px] text-center text-muted-foreground">
            This opens your email app with a pre-filled message to LeaguePay support, who will loop in your commissioner.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentStatusLookup({ leagueId }: { leagueId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [lookupEmail, setLookupEmail] = useState("");
  const [result, setResult] = useState<{
    found: boolean;
    status: "paid" | "pending" | "not_found";
    memberName?: string;
    paidAt?: string;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCheck = async () => {
    if (!lookupEmail) return;
    setIsChecking(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(
        `/api/leagues/${leagueId}/payment-status?email=${encodeURIComponent(lookupEmail)}`
      );
      if (!res.ok) throw new Error("Could not check payment status");
      const data = await res.json();
      setResult(data);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="mt-6 text-center">
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1.5"
          data-testid="link-check-payment-status"
        >
          <Search className="w-3.5 h-3.5" />
          Already paid? Check your status
        </button>
      ) : (
        <div className="max-w-sm mx-auto space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="email"
                placeholder="Enter your email"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCheck()}
                className="pl-9"
                data-testid="input-status-email"
              />
            </div>
            <Button
              onClick={handleCheck}
              disabled={!lookupEmail || isChecking}
              data-testid="button-check-status"
            >
              {isChecking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Check"
              )}
            </Button>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive justify-center" data-testid="text-status-error">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          {result && (
            <div
              className={`p-3 rounded-lg text-sm flex items-center gap-2 justify-center ${
                result.status === "paid"
                  ? "bg-green-500/10 text-green-600 dark:text-green-400"
                  : result.status === "pending"
                    ? "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400"
                    : "bg-muted text-muted-foreground"
              }`}
              data-testid="status-payment-result"
            >
              {result.status === "paid" && (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {result.memberName ? `${result.memberName} - ` : ""}Payment confirmed
                    {result.paidAt && ` on ${format(new Date(result.paidAt), "MMM d, yyyy")}`}
                  </span>
                </>
              )}
              {result.status === "pending" && (
                <>
                  <Clock className="w-4 h-4" />
                  <span>
                    {result.memberName ? `${result.memberName} - ` : ""}Payment pending
                  </span>
                </>
              )}
              {result.status === "not_found" && (
                <>
                  <AlertCircle className="w-4 h-4" />
                  <span>No payment found for this email</span>
                </>
              )}
            </div>
          )}

          <button
            onClick={() => {
              setIsOpen(false);
              setResult(null);
              setError(null);
              setLookupEmail("");
            }}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-close-status-lookup"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}

function PaymentSkeleton() {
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
      <main className="max-w-2xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center">
              <Skeleton className="w-10 h-10 rounded-full" />
              {i < 4 && <Skeleton className="w-16 h-1 mx-2" />}
            </div>
          ))}
        </div>
        <Card className="p-6">
          <div className="flex items-start gap-4 mb-6">
            <Skeleton className="w-16 h-16 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <div className="text-center py-4">
            <Skeleton className="h-4 w-20 mx-auto mb-2" />
            <Skeleton className="h-12 w-32 mx-auto" />
          </div>
          <Skeleton className="h-2 w-full mt-4" />
          <Skeleton className="h-12 w-full mt-6" />
        </Card>
      </main>
    </div>
  );
}
