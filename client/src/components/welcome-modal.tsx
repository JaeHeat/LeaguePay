import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Trophy, DollarSign, Shield, Zap, ChevronRight, 
  ChevronLeft, Sparkles, Users, Wallet,
  Store, TrendingUp, ArrowRightLeft, BarChart3, Search, Star
} from "lucide-react";

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
}

type ReferralSource = "marketplace" | "dynasty" | "default";

interface WelcomeStep {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bgColor: string;
  highlights?: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }[];
}

const defaultSteps: WelcomeStep[] = [
  {
    title: "Welcome to LeaguePay!",
    description: "The easiest way to collect league dues and pay out winners. Let's get you started!",
    icon: Trophy,
    color: "text-primary",
    bgColor: "bg-primary/10",
    highlights: [
      { icon: Users, label: "Import Leagues", value: "Sleeper" },
      { icon: DollarSign, label: "Collect Dues", value: "One Link" },
      { icon: Wallet, label: "Auto Payouts", value: "Instant" },
    ],
  },
  {
    title: "Import Your Leagues",
    description: "Connect your Sleeper account to instantly import all your fantasy leagues with rosters and settings.",
    icon: Users,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  {
    title: "Collect Dues Effortlessly",
    description: "Share payment links with your league members. They can pay with cards or wallets - no chasing people down!",
    icon: DollarSign,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
  {
    title: "Automatic Payouts",
    description: "Winners get paid automatically when the season ends. No more waiting for the commissioner!",
    icon: Zap,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10",
  },
  {
    title: "Secure & Transparent",
    description: "Bank-level security with Stripe. Full audit trail so everyone can see where the money goes.",
    icon: Shield,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
  },
];

const marketplaceSteps: WelcomeStep[] = [
  {
    title: "Welcome to the Marketplace!",
    description: "Browse and join open fantasy leagues, or list your own spot for sale. Let's show you around!",
    icon: Store,
    color: "text-primary",
    bgColor: "bg-primary/10",
    highlights: [
      { icon: Search, label: "Browse Leagues", value: "Open Spots" },
      { icon: Star, label: "Verified Commish", value: "Reputation" },
      { icon: DollarSign, label: "Secure Payment", value: "Stripe" },
    ],
  },
  {
    title: "Find Your Perfect League",
    description: "Filter by sport, buy-in amount, scoring format, and more. Find a league that fits your play style.",
    icon: Search,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  {
    title: "Commissioner Reputation",
    description: "Every commissioner has a reputation score based on payout history and league member reviews. Join with confidence.",
    icon: Star,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10",
  },
  {
    title: "Sell Your Spot",
    description: "Need to leave a league? List your spot on the marketplace and transfer ownership seamlessly.",
    icon: Store,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
  {
    title: "Secure Transactions",
    description: "All marketplace payments are processed through Stripe with buyer protection. No scams, no hassle.",
    icon: Shield,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
  },
];

const dynastySteps: WelcomeStep[] = [
  {
    title: "Dynasty Tools Suite",
    description: "Powerful valuation and trade analysis tools to dominate your dynasty leagues. Here's what you can do!",
    icon: TrendingUp,
    color: "text-primary",
    bgColor: "bg-primary/10",
    highlights: [
      { icon: BarChart3, label: "Player Values", value: "Real-Time" },
      { icon: ArrowRightLeft, label: "Trade Calc", value: "Fair Deals" },
      { icon: TrendingUp, label: "Portfolio", value: "Track ROI" },
    ],
  },
  {
    title: "Player Valuations",
    description: "Get real-time dynasty player values powered by expert consensus rankings. Know exactly what your roster is worth.",
    icon: BarChart3,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  {
    title: "Trade Calculator",
    description: "Analyze any trade before you make it. See value comparisons, positional needs, and win-now vs. rebuild impacts.",
    icon: ArrowRightLeft,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
  {
    title: "Dynasty Portfolio",
    description: "Track your dynasty assets across all leagues. Monitor value trends and identify buy-low, sell-high opportunities.",
    icon: TrendingUp,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10",
  },
  {
    title: "Trade Enforcement",
    description: "Commissioners can set trade rules and value thresholds. Prevent lopsided trades from ruining your league.",
    icon: Shield,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
  },
];

function detectReferralSource(): ReferralSource {
  const urlParams = new URLSearchParams(window.location.search);
  const refParam = urlParams.get("ref") || urlParams.get("from") || "";

  if (refParam === "marketplace") return "marketplace";
  if (refParam === "dynasty" || refParam === "valuation" || refParam === "trade-calculator") return "dynasty";

  const storedRef = localStorage.getItem("leaguepay_referral_source");
  if (storedRef === "marketplace") return "marketplace";
  if (storedRef === "dynasty") return "dynasty";

  const referrer = document.referrer || "";
  const currentPath = window.location.pathname;

  if (currentPath.includes("/marketplace") || referrer.includes("/marketplace")) return "marketplace";
  if (
    currentPath.includes("/valuation") ||
    currentPath.includes("/trade-calculator") ||
    currentPath.includes("/dynasty") ||
    referrer.includes("/valuation") ||
    referrer.includes("/trade-calculator") ||
    referrer.includes("/dynasty")
  ) return "dynasty";

  return "default";
}

function getStepsForSource(source: ReferralSource): WelcomeStep[] {
  switch (source) {
    case "marketplace": return marketplaceSteps;
    case "dynasty": return dynastySteps;
    default: return defaultSteps;
  }
}

export function WelcomeModal({ isOpen, onClose, userName }: WelcomeModalProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const referralSource = useMemo(() => detectReferralSource(), []);
  const steps = useMemo(() => getStepsForSource(referralSource), [referralSource]);

  const isLastStep = currentStep === steps.length - 1;

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (referralSource !== "default") {
      localStorage.setItem("leaguepay_referral_source", referralSource);
    }
  }, [referralSource]);

  const handleNext = () => {
    if (isLastStep) {
      localStorage.setItem("leaguepay_welcomed", "true");
      onClose();
    } else {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleSkip = () => {
    localStorage.setItem("leaguepay_welcomed", "true");
    onClose();
  };

  const currentStepData = steps[currentStep];
  const Icon = currentStepData.icon;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleSkip()}>
      <DialogContent
        className="sm:max-w-lg p-0 overflow-hidden"
        data-testid="modal-welcome"
        data-referral-source={referralSource}
      >
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary/10 pointer-events-none" />
          
          <div className="p-6 pb-0">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
              <div className="flex gap-1" data-testid="welcome-step-indicators">
                {steps.map((_, idx) => (
                  <motion.div
                    key={idx}
                    className={`h-1 rounded-full transition-colors ${
                      idx <= currentStep ? "bg-primary" : "bg-muted"
                    }`}
                    initial={{ width: 20 }}
                    animate={{ width: idx === currentStep ? 32 : 20 }}
                    transition={{ duration: 0.2 }}
                    data-testid={`welcome-step-indicator-${idx}`}
                  />
                ))}
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleSkip}
                className="text-muted-foreground text-xs"
                data-testid="button-skip-welcome"
              >
                Skip
              </Button>
            </div>
          </div>

          <div className="p-6 pt-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="flex justify-center">
                  <motion.div 
                    className={`w-20 h-20 rounded-2xl ${currentStepData.bgColor} flex items-center justify-center`}
                    initial={{ scale: 0.8, rotate: -10 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 200, damping: 15 }}
                    data-testid="welcome-step-icon"
                  >
                    <Icon className={`w-10 h-10 ${currentStepData.color}`} />
                  </motion.div>
                </div>

                <div className="text-center space-y-2">
                  <h2 className="text-2xl font-bold" data-testid="welcome-step-title">
                    {currentStep === 0 && userName 
                      ? `Welcome, ${userName}!`
                      : currentStepData.title}
                  </h2>
                  <p className="text-muted-foreground" data-testid="welcome-step-description">
                    {currentStepData.description}
                  </p>
                </div>

                {currentStep === 0 && currentStepData.highlights && (
                  <motion.div 
                    className="grid grid-cols-3 gap-3"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    data-testid="welcome-highlights"
                  >
                    {currentStepData.highlights.map((item, idx) => (
                      <Card key={idx} className="bg-muted/50">
                        <CardContent className="p-3 text-center">
                          <item.icon className="w-5 h-5 mx-auto mb-1 text-primary" />
                          <p className="text-xs text-muted-foreground">{item.label}</p>
                          <p className="text-sm font-medium" data-testid={`welcome-highlight-value-${idx}`}>{item.value}</p>
                        </CardContent>
                      </Card>
                    ))}
                  </motion.div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="p-6 pt-0 flex items-center justify-between gap-2 flex-wrap">
            <Button
              variant="ghost"
              onClick={handlePrev}
              disabled={currentStep === 0}
              className="gap-1"
              data-testid="button-prev-step"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </Button>

            <span className="text-xs text-muted-foreground" data-testid="welcome-step-counter">
              {currentStep + 1} / {steps.length}
            </span>

            <Button
              onClick={handleNext}
              className="gap-2 min-w-[120px]"
              data-testid="button-next-step"
            >
              {isLastStep ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  Get Started
                </>
              ) : (
                <>
                  Next
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function useWelcomeModal() {
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    const hasBeenWelcomed = localStorage.getItem("leaguepay_welcomed");
    if (!hasBeenWelcomed) {
      const timer = setTimeout(() => setShowWelcome(true), 500);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    const handler = () => setShowWelcome(true);
    window.addEventListener("leaguepay:open-welcome", handler);
    return () => window.removeEventListener("leaguepay:open-welcome", handler);
  }, []);

  return {
    showWelcome,
    openWelcome: () => setShowWelcome(true),
    closeWelcome: () => setShowWelcome(false),
  };
}
