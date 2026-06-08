import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";
import { StripeBadge } from "@/components/stripe-badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { 
  Trophy, 
  DollarSign, 
  Users, 
  Zap, 
  Check, 
  ArrowRight,
  X,
  Dice5,
  Bot,
  Store,
  Target,
  TrendingUp,
  BarChart3,
  Share2,
  Search,
  Ghost,
  MessageSquare,
  CreditCard,
  Clock,
  ShieldCheck,
  Moon as SleeperIcon,
  Shuffle,
  Heart,
  Star,
  Quote,
  Code,
  Gamepad2,
  Flame,
  Stars,
  Link2,
  Banknote,
  PlusCircle
} from "lucide-react";
import { SiX, SiDiscord } from "react-icons/si";
import logoIcon from "@/assets/images/logo-icon.png";
import { usePageMeta } from "@/hooks/use-page-meta";

function formatDollarAmount(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) {
    return `$${(dollars / 1_000_000).toFixed(1)}M`;
  }
  if (dollars >= 1_000) {
    return `$${(dollars / 1_000).toFixed(1)}K`;
  }
  return `$${dollars.toFixed(0)}`;
}

function AnimatedStat({ 
  icon: Icon, 
  value, 
  label, 
  formatter, 
  testId 
}: { 
  icon: typeof Trophy;
  value: number; 
  label: string; 
  formatter?: (v: number) => string;
  testId: string;
}) {
  const [displayValue, setDisplayValue] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (value <= 0 || hasAnimated.current) return;

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated.current) {
          hasAnimated.current = true;
          el.style.opacity = "1";
          el.style.transform = "translateY(0)";

          const duration = 1500;
          const startTime = performance.now();
          const animate = (now: number) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplayValue(Math.round(eased * value));
            if (progress < 1) {
              requestAnimationFrame(animate);
            }
          };
          requestAnimationFrame(animate);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div
      ref={ref}
      className="flex flex-col items-center gap-2 transition-all duration-700"
      style={{ opacity: 0, transform: "translateY(20px)" }}
      data-testid={testId}
    >
      <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-1">
        <Icon className="w-6 h-6 text-primary" />
      </div>
      <span className="text-3xl sm:text-4xl font-bold" data-testid={`${testId}-value`}>
        {formatter ? formatter(displayValue) : displayValue.toLocaleString()}
      </span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

function SocialProofStats() {
  const { data } = useQuery<{ leaguesManaged: number; totalCollected: number; happyMembers: number }>({
    queryKey: ["/api/stats/public"],
  });

  const stats = data || { leaguesManaged: 0, totalCollected: 0, happyMembers: 0 };

  return (
    <section className="py-12 bg-muted/50 border-y" data-testid="section-social-proof-stats">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
          <AnimatedStat
            icon={Trophy}
            value={stats.leaguesManaged}
            label="Leagues Managed"
            testId="stat-leagues-managed"
          />
          <AnimatedStat
            icon={DollarSign}
            value={stats.totalCollected}
            label="Collected"
            formatter={formatDollarAmount}
            testId="stat-total-collected"
          />
          <AnimatedStat
            icon={Heart}
            value={stats.happyMembers}
            label="Happy Members"
            testId="stat-happy-members"
          />
        </div>
      </div>
    </section>
  );
}

const platformPillars = [
  {
    icon: DollarSign,
    title: "Payments & Payouts",
    description: "Collect dues, track payments, pay winners instantly"
  },
  {
    icon: Dice5,
    title: "Side Bets & Pools",
    description: "Weekly challenges, squares, survivor, draft lottery"
  },
  {
    icon: Bot,
    title: "AI Recaps",
    description: "Jarvis roasts your league every week"
  },
  {
    icon: Store,
    title: "Marketplace",
    description: "Find leagues, fill orphans, sell your spot"
  }
];

const featureDeepDives = [
  {
    id: "payments",
    headline: "One League. Forever.",
    subheadline: "On LeagueSafe, you create a new league every year just to collect dues. With LeaguePay, one league handles multi-year dynasty payments automatically.",
    bullets: [
      { icon: Check, text: "Collect multi-year dynasty dues upfront" },
      { icon: Check, text: "No yearly league recreation" },
      { icon: Clock, text: "Instant payouts to winners (~30 min)" },
      { icon: Zap, text: "Automatic payouts when season ends" },
      { icon: ShieldCheck, text: "Stripe-powered security" }
    ],
    visual: "payment"
  },
  {
    id: "sidebets",
    headline: "Side Bets. Squares. Survivor. Built In.",
    subheadline: "Add excitement without the spreadsheet headaches.",
    bullets: [
      { icon: Target, text: "Weekly high score challenges" },
      { icon: Trophy, text: "Super Bowl Squares (live scoring, auto-payout)" },
      { icon: Users, text: "Survivor pools with multi-entry" },
      { icon: TrendingUp, text: "March Madness brackets" },
      { icon: Dice5, text: "Animated draft lottery" }
    ],
    visual: "sidebets"
  },
  {
    id: "ai",
    headline: "Meet Jarvis. Your League's AI Roast Master.",
    subheadline: "Every Tuesday, Jarvis writes a recap that roasts the losers, celebrates the winners, and tracks every storyline.",
    bullets: [
      { icon: Bot, text: "Personalized weekly recaps" },
      { icon: Zap, text: "Savage roasts (opt-out available)" },
      { icon: BarChart3, text: "Live playoff probability" },
      { icon: TrendingUp, text: "Streaks, records, rivalries" },
      { icon: Share2, text: "Shareable to group chat" }
    ],
    visual: "ai"
  },
  {
    id: "marketplace",
    headline: "Build a Dynasty. Sell It for Profit.",
    subheadline: "The only fantasy marketplace with integrated payments. Build a championship roster over years, then cash out when you're ready.",
    bullets: [
      { icon: TrendingUp, text: "Dynasty teams appreciate in value over time" },
      { icon: DollarSign, text: "Sell your team for what it's worth" },
      { icon: Search, text: "Browse leagues by format, buy-in, platform" },
      { icon: Ghost, text: "Full roster visibility for orphan teams" },
      { icon: CreditCard, text: "Payment = commitment (no flakes)" }
    ],
    visual: "marketplace"
  }
];

const comparisonFeatures = [
  { feature: "Collect dues", leagueSafe: true, leaguePay: true },
  { feature: "One league forever (no yearly recreation)", leagueSafe: false, leaguePay: true },
  { feature: "Instant payouts (~30 min)", leagueSafe: false, leaguePay: true },
  { feature: "Automatic payouts", leagueSafe: false, leaguePay: true },
  { feature: "Marketplace (buy/sell teams)", leagueSafe: false, leaguePay: true },
  { feature: "Sleeper sync", leagueSafe: false, leaguePay: true },
  { feature: "Side bets & squares", leagueSafe: false, leaguePay: true },
  { feature: "AI weekly recaps", leagueSafe: false, leaguePay: true },
  { feature: "Playoff probability", leagueSafe: false, leaguePay: true },
  { feature: "Draft lottery", leagueSafe: false, leaguePay: true }
];

const faqItems = [
  {
    question: "How does LeaguePay make money?",
    answer: "We charge a small fee only when money moves — 3.99% on league dues and 5% on side bet pools. No subscriptions, no monthly fees, no hidden charges. If your league doesn't use us, you pay nothing."
  },
  {
    question: "Is my money safe?",
    answer: "Yes. All payments are processed through Stripe — the same platform trusted by Amazon, Shopify, and millions of businesses. Funds are held securely and never commingled with company funds."
  },
  {
    question: "What fantasy platforms do you support?",
    answer: "We fully integrate with Sleeper for automatic roster and member sync. ESPN, Yahoo, and other platform leagues can be added manually — just enter your league info and members pay the same way."
  },
  {
    question: "How do I migrate from LeagueSafe or another service?",
    answer: "We recommend keeping your existing funds in your old service for the current season. Import your league to LeaguePay, collect next year's dues here, and use our side bets and marketplace features right away."
  },
  {
    question: "How do instant payouts work?",
    answer: "Once the commissioner approves a payout, winners can receive funds in ~30 minutes via Stripe's instant transfer (2.5% total fee) or 1–3 business days via standard transfer (1% fee)."
  },
  {
    question: "Can non-Sleeper members pay dues?",
    answer: "Yes! Anyone with a payment link can pay their dues — no account required. They'll just enter their name and email to confirm their spot."
  },
  {
    question: "What happens if someone doesn't pay?",
    answer: "Commissioners get automated payment reminders and can set a collection deadline. Unpaid members are clearly flagged on the dashboard, and you can send individual or bulk reminders with one click."
  },
  {
    question: "Does LeaguePay work for dynasty leagues?",
    answer: "Absolutely — dynasty leagues are a core use case. Track multi-year dues, manage orphan team transfers, run draft lotteries, and see dynasty team valuations all in one place."
  }
];

function FaqSection() {
  const [query, setQuery] = useState("");
  const filtered = query.trim()
    ? faqItems.filter(
        (f) =>
          f.question.toLowerCase().includes(query.toLowerCase()) ||
          f.answer.toLowerCase().includes(query.toLowerCase())
      )
    : faqItems;
  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search questions…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-9 pr-4 py-2 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          data-testid="input-faq-search"
        />
      </div>
      {filtered.length === 0 ? (
        <p className="text-center text-muted-foreground text-sm py-6" data-testid="text-faq-no-results">No results for "{query}"</p>
      ) : (
        <Accordion type="single" collapsible className="w-full">
          {filtered.map((item, index) => (
            <AccordionItem key={index} value={`item-${index}`}>
              <AccordionTrigger className="text-left" data-testid={`faq-trigger-${index}`}>
                {item.question}
              </AccordionTrigger>
              <AccordionContent data-testid={`faq-content-${index}`}>
                {item.answer}
                {faqItems.indexOf(item) === 2 && <WaitlistForm />}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
  );
}

const pricingFeatures = [
  "Unlimited leagues",
  "Sleeper integration",
  "Side bets & pools",
  "AI weekly recaps",
  "Playoff probability",
  "Draft lottery",
  "Marketplace access",
  "Instant payouts"
];

function WaitlistForm() {
  const [email, setEmail] = useState("");
  const { toast } = useToast();
  const waitlistMutation = useMutation({
    mutationFn: async (emailAddr: string) => {
      await apiRequest("POST", "/api/waitlist", { email: emailAddr });
    },
    onSuccess: () => {
      toast({ title: "You're on the list!", description: "We'll notify you when ESPN and Yahoo support launches." });
      setEmail("");
    },
    onError: () => {
      toast({ title: "Something went wrong", description: "Please try again.", variant: "destructive" });
    },
  });

  return (
    <div className="mt-4 p-4 rounded-md bg-muted/50" data-testid="waitlist-form-container">
      <p className="text-sm text-muted-foreground mb-3">Get notified when ESPN & Yahoo support launches:</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) waitlistMutation.mutate(email.trim());
        }}
      >
        <Input
          type="email"
          placeholder="your@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          data-testid="input-waitlist-email"
        />
        <Button type="submit" disabled={waitlistMutation.isPending} data-testid="button-join-waitlist">
          {waitlistMutation.isPending ? "Joining..." : "Join Waitlist"}
        </Button>
      </form>
    </div>
  );
}

export default function Landing() {
  usePageMeta({ title: "LeaguePay — Fantasy League Dues, Simplified", description: "Automate league dues collection, instant payouts, and payment tracking for your fantasy sports leagues. Free for commissioners." });
  return (
    <div className="min-h-screen bg-background">
      <nav className="fixed top-0 left-0 right-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-2">
              <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
              <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
            </div>
            <div className="hidden md:flex items-center gap-6">
              <a href="#features" className="text-muted-foreground hover:text-foreground transition-colors text-sm" data-testid="link-features">Features</a>
              <a href="#comparison" className="text-muted-foreground hover:text-foreground transition-colors text-sm" data-testid="link-comparison">Compare</a>
              <a href="#pricing" className="text-muted-foreground hover:text-foreground transition-colors text-sm" data-testid="link-pricing">Pricing</a>
              <div className="h-4 w-px bg-border" />
              <a href="/valuation" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-medium" data-testid="link-valuation">Valuation</a>
              <a href="/trade-calculator" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-medium" data-testid="link-trade-calculator">Trade Calc</a>
              <a href="/year-in-review" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-medium" data-testid="link-profit-tracker">Profit Tracker</a>
              <a href="/marketplace" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-medium" data-testid="link-marketplace">Marketplace</a>
            </div>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <a href="/auth?returnUrl=%2Fdashboard">
                <Button variant="ghost" data-testid="button-sign-in">Sign In</Button>
              </a>
              <a href="/auth?mode=register&returnUrl=%2Fdashboard">
                <Button data-testid="button-get-started">Get Started</Button>
              </a>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Tools Bar */}
      <div className="fixed top-16 left-0 right-0 z-40 md:hidden glass border-b">
        <div className="flex items-center justify-around px-2 py-2">
          <a href="/valuation" className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-md hover-elevate" data-testid="mobile-link-valuation">
            <BarChart3 className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium">Valuation</span>
          </a>
          <a href="/trade-calculator" className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-md hover-elevate" data-testid="mobile-link-trade-calculator">
            <Shuffle className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium">Trade Calc</span>
          </a>
          <a href="/year-in-review" className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-md hover-elevate" data-testid="mobile-link-profit-tracker">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span className="text-xs font-medium text-primary">Profit Tracker</span>
          </a>
          <a href="/marketplace" className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-md hover-elevate" data-testid="mobile-link-marketplace">
            <Store className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium">Marketplace</span>
          </a>
        </div>
      </div>

      <main className="pt-16 md:pt-16">
        {/* Add extra padding on mobile for the tools bar */}
        <div className="h-14 md:hidden" />
        {/* Hero Section */}
        <section className="relative overflow-hidden py-20 sm:py-32">
          <div className="absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-accent/10" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl" />
          </div>
          
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8">
                <Zap className="w-4 h-4" />
                Now integrated with Sleeper
              </div>
              
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
                More Than Payments.{" "}
                <span className="gradient-text">It's Your League HQ.</span>
              </h1>
              
              <p className="text-lg sm:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
                Collect dues. Instant payouts. One league forever—no yearly recreations. 
                Plus a marketplace to buy and sell dynasty teams.
              </p>
              
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 text-primary text-sm font-semibold border border-primary/20" data-testid="badge-free-forever">
                  <Check className="w-3.5 h-3.5" />
                  One league free forever — no credit card needed
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <a href="/auth?mode=register&returnUrl=%2Fdashboard">
                  <Button size="lg" className="gap-2" data-testid="button-hero-get-started">
                    Get Started Free
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </a>
                <a href="#features">
                  <Button size="lg" variant="outline" data-testid="button-hero-see-features">
                    See Features
                  </Button>
                </a>
              </div>
              
              <div className="flex flex-wrap items-center justify-center gap-6 mt-8 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-primary" />
                  One league, forever
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-primary" />
                  Instant payouts in 30 min
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-primary" />
                  Syncs with Sleeper
                </div>
              </div>

              <div className="flex justify-center mt-6">
                <StripeBadge variant="full" data-testid="badge-stripe-hero" />
              </div>

              {/* Free Tools - Visible on all screen sizes */}
              <div className="mt-10 pt-8 border-t border-border/50">
                <p className="text-sm text-muted-foreground text-center mb-4">Try our free tools - no sign-up required</p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <a href="/marketplace">
                    <Button variant="outline" size="sm" data-testid="button-hero-marketplace">
                      <Store className="w-4 h-4 mr-2" />
                      Browse Marketplace
                    </Button>
                  </a>
                  <a href="/year-in-review">
                    <Button variant="outline" size="sm" data-testid="button-hero-tracker" className="border-primary/40 text-primary hover:bg-primary/10">
                      <TrendingUp className="w-4 h-4 mr-2" />
                      Profit Tracker
                    </Button>
                  </a>
                </div>
              </div>
            </div>

            {/* Hero Visual with Floating Badges */}
            <div className="mt-16 relative">
              <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent z-10 pointer-events-none" />
              
              {/* Floating badges */}
              <div className="hidden lg:block absolute -left-4 top-1/4 z-20">
                <Card className="p-3 bg-card/90 backdrop-blur border-primary/20">
                  <div className="flex items-center gap-2">
                    <Dice5 className="w-5 h-5 text-primary" />
                    <span className="text-sm font-medium">Side Bets</span>
                  </div>
                </Card>
              </div>
              <div className="hidden lg:block absolute -left-4 top-1/2 z-20">
                <Card className="p-3 bg-card/90 backdrop-blur border-primary/20">
                  <div className="flex items-center gap-2">
                    <Bot className="w-5 h-5 text-primary" />
                    <span className="text-sm font-medium">AI Recaps</span>
                  </div>
                </Card>
              </div>
              <div className="hidden lg:block absolute -right-4 top-1/4 z-20">
                <Card className="p-3 bg-card/90 backdrop-blur border-primary/20">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-primary" />
                    <span className="text-sm font-medium">Playoff Odds</span>
                  </div>
                </Card>
              </div>
              <div className="hidden lg:block absolute -right-4 top-1/2 z-20">
                <Card className="p-3 bg-card/90 backdrop-blur border-primary/20">
                  <div className="flex items-center gap-2">
                    <Zap className="w-5 h-5 text-primary" />
                    <span className="text-sm font-medium">Instant Payouts</span>
                  </div>
                </Card>
              </div>

              <Card className="max-w-4xl mx-auto overflow-hidden border-2">
                <div className="bg-card p-6">
                  <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center">
                        <Trophy className="w-6 h-6 text-primary" />
                      </div>
                      <div>
                        <h3 className="font-semibold">Dynasty League 2025</h3>
                        <p className="text-sm text-muted-foreground">$100 Buy-In</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-primary" data-testid="text-total-pot">$1,200</p>
                      <p className="text-sm text-muted-foreground">Total Pot</p>
                    </div>
                  </div>
                  
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-sm mb-2 gap-2">
                      <span className="text-muted-foreground">Payment Progress</span>
                      <span className="font-medium">10 of 12 paid</span>
                    </div>
                    <div className="h-3 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full transition-all duration-500" style={{ width: "83%" }} />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div
                        key={i}
                        className={`aspect-square rounded-lg flex items-center justify-center text-xs font-medium ${
                          i < 10 
                            ? "bg-primary/20 text-primary border border-primary/30" 
                            : "bg-destructive/20 text-destructive border border-destructive/30"
                        }`}
                      >
                        {i < 10 ? <Check className="w-4 h-4" /> : "?"}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-20 bg-muted/30" data-testid="section-how-it-works">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-14">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">How It Works</h2>
              <p className="text-lg text-muted-foreground max-w-xl mx-auto">
                Get your league finances running in minutes — no spreadsheets, no Venmo chasing.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 relative">
              {/* Connector line on desktop */}
              <div className="hidden lg:block absolute top-10 left-[12.5%] right-[12.5%] h-px bg-border z-0" />
              {[
                {
                  step: 1,
                  icon: PlusCircle,
                  title: "Create Your League",
                  desc: "Import from Sleeper in seconds or set up manually. Configure buy-ins, payouts, and draft date.",
                },
                {
                  step: 2,
                  icon: Link2,
                  title: "Share Your Link",
                  desc: "Every league gets a unique payment link. Send it to your members — no app download required.",
                },
                {
                  step: 3,
                  icon: CreditCard,
                  title: "Members Pay Online",
                  desc: "Members pay instantly via card or LeaguePay wallet. You see the status update in real time.",
                },
                {
                  step: 4,
                  icon: Banknote,
                  title: "Winners Get Paid",
                  desc: "Propose payouts at season end and funds transfer automatically — straight to bank accounts.",
                },
              ].map(({ step, icon: Icon, title, desc }) => (
                <div key={step} className="relative z-10 flex flex-col items-center text-center" data-testid={`how-it-works-step-${step}`}>
                  <div className="w-20 h-20 rounded-2xl bg-card border-2 border-border flex flex-col items-center justify-center mb-5 shadow-sm">
                    <span className="text-xs font-bold text-muted-foreground mb-1">STEP {step}</span>
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-base mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 text-center">
              <a href="/auth?mode=register">
                <Button size="lg" className="gap-2" data-testid="button-how-it-works-cta">
                  Get Started Free
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </a>
            </div>
          </div>
        </section>

        {/* Social Proof Stats */}
        <SocialProofStats />

        {/* Platform Overview - 4 Pillars */}
        <section id="features" className="py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Everything Your League Needs
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                LeaguePay isn't just for collecting dues. 
                It's the command center for your entire league.
              </p>
            </div>
            
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {platformPillars.map((pillar) => (
                <Card key={pillar.title} className="p-6 hover-elevate text-center" data-testid={`card-pillar-${pillar.title.toLowerCase().replace(/\s+/g, '-')}`}>
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4 mx-auto">
                    <pillar.icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{pillar.title}</h3>
                  <p className="text-muted-foreground text-sm">{pillar.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Feature Deep Dives */}
        {featureDeepDives.map((feature, index) => (
          <section 
            key={feature.id} 
            id={feature.id}
            className={`py-20 ${index % 2 === 0 ? 'bg-muted/30' : ''}`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className={`grid lg:grid-cols-2 gap-12 items-center ${index % 2 === 1 ? 'lg:flex-row-reverse' : ''}`}>
                <div className={index % 2 === 1 ? 'lg:order-2' : ''}>
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4">{feature.headline}</h2>
                  <p className="text-lg text-muted-foreground mb-8">{feature.subheadline}</p>
                  <ul className="space-y-4">
                    {feature.bullets.map((bullet, i) => (
                      <li key={i} className="flex items-center gap-3">
                        <bullet.icon className="w-5 h-5 text-primary flex-shrink-0" />
                        <span>{bullet.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={index % 2 === 1 ? 'lg:order-1' : ''}>
                  {feature.visual === "payment" && (
                    <Card className="p-6 border-2">
                      <div className="flex items-center justify-between mb-4 flex-wrap gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
                            <Trophy className="w-5 h-5 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">Dynasty League</p>
                            <p className="text-sm text-muted-foreground">$100/yr</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-bold text-primary">$1,200</p>
                          <p className="text-xs text-muted-foreground">pot</p>
                        </div>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden mb-2">
                        <div className="h-full bg-primary rounded-full" style={{ width: "83%" }} />
                      </div>
                      <p className="text-sm text-muted-foreground text-center">10 of 12 paid</p>
                    </Card>
                  )}
                  {feature.visual === "sidebets" && (
                    <div className="grid grid-cols-2 gap-4">
                      <Card className="p-4 border-primary/20">
                        <div className="flex items-center gap-2 mb-3">
                          <Target className="w-5 h-5 text-primary" />
                          <span className="font-medium text-sm">WEEKLY HIGH</span>
                        </div>
                        <p className="text-2xl font-bold text-primary mb-1">$50</p>
                        <p className="text-sm text-muted-foreground">Leader: @Josh</p>
                        <p className="text-sm text-muted-foreground">187.4 pts</p>
                      </Card>
                      <Card className="p-4 border-primary/20">
                        <div className="flex items-center gap-2 mb-3">
                          <Trophy className="w-5 h-5 text-primary" />
                          <span className="font-medium text-sm">SQUARES</span>
                        </div>
                        <p className="text-2xl font-bold text-primary mb-1">$10/sq</p>
                        <p className="text-sm text-muted-foreground">67/100 sold</p>
                        <Button size="sm" className="mt-2 w-full" data-testid="button-buy-squares-mockup">Buy Squares</Button>
                      </Card>
                    </div>
                  )}
                  {feature.visual === "ai" && (
                    <Card className="p-6 border-2">
                      <div className="flex items-center gap-2 mb-4">
                        <Bot className="w-5 h-5 text-primary" />
                        <span className="font-semibold">WEEK 7 RECAP</span>
                      </div>
                      <p className="text-muted-foreground italic mb-4">
                        "Josh's undefeated streak came to a crashing halt this week, 
                        courtesy of Sarah and her suspiciously well-timed Jayden Daniels pickup."
                      </p>
                      <div className="flex items-center justify-between flex-wrap gap-2 text-sm">
                        <div className="flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-primary" />
                          <span>High: Sarah (156)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <X className="w-4 h-4 text-destructive" />
                          <span>Low: Mike (98)</span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-sm text-muted-foreground flex items-center gap-2">
                          <TrendingUp className="w-4 h-4" />
                          Mike's playoff odds: 23% (-18%)
                        </p>
                      </div>
                    </Card>
                  )}
                  {feature.visual === "marketplace" && (
                    <div className="space-y-4">
                      <Card className="p-4 border-primary/20">
                        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                          <span className="font-medium">Dynasty SF Startup</span>
                          <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">NEW LEAGUE</span>
                        </div>
                        <p className="text-sm text-muted-foreground mb-3">$100/yr | 12-team | 4 spots left</p>
                        <div className="flex gap-2 flex-wrap">
                          <Button variant="outline" size="sm" data-testid="button-view-details-mockup">View Details</Button>
                          <Button size="sm" data-testid="button-join-mockup">Join - $105</Button>
                        </div>
                      </Card>
                      <Card className="p-4 border-primary/20">
                        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                          <span className="font-medium">Competitive Dynasty</span>
                          <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded">ORPHAN</span>
                        </div>
                        <p className="text-sm text-muted-foreground mb-3">$75/yr | Rebuilder w/ 2 '27 1sts</p>
                        <div className="flex gap-2 flex-wrap">
                          <Button variant="outline" size="sm" data-testid="button-view-team-mockup">View Team</Button>
                          <Button size="sm" data-testid="button-claim-mockup">Claim - $78.75</Button>
                        </div>
                      </Card>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        ))}

        {/* Fantasy Profit Tracker Feature */}
        <section className="py-20" data-testid="section-profit-tracker">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl overflow-hidden border border-primary/20 bg-gradient-to-br from-card to-primary/5">
              <div className="grid lg:grid-cols-2 gap-0">
                {/* Left — copy */}
                <div className="p-10 lg:p-14 space-y-6">
                  <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary text-xs font-bold tracking-widest px-3 py-1.5 rounded-full">
                    <Stars className="w-3.5 h-3.5" />
                    FREE STANDALONE TOOL
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
                    Know your <span className="text-primary">real ROI</span> across every fantasy league you've ever played
                  </h2>
                  <p className="text-muted-foreground text-lg">
                    Track dues paid and winnings earned — across Sleeper, ESPN, Yahoo, and any other platform — then see your true profit or loss for every season going back years.
                  </p>
                  <ul className="space-y-3 text-sm">
                    {[
                      "Works with any platform — Sleeper, ESPN, Yahoo, or manual entry",
                      "Multi-year history — see your all-time P&L at a glance",
                      "Shareable link — send your stats to your league or post on socials",
                      "Download a season recap card to flex on your timeline",
                      "No account required — start in 30 seconds",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <Check className="w-3 h-3 text-primary" />
                        </div>
                        <span className="text-muted-foreground">{item}</span>
                      </li>
                    ))}
                  </ul>
                  <a href="/year-in-review">
                    <Button size="lg" className="gap-2 mt-2" data-testid="button-try-tracker">
                      <TrendingUp className="w-5 h-5" />
                      Try the Profit Tracker — It's Free
                    </Button>
                  </a>
                </div>
                {/* Right — card mockup */}
                <div className="bg-gradient-to-br from-[#0d1117] to-[#0f1f14] p-10 flex items-center justify-center">
                  <div className="w-full max-w-sm space-y-4 text-white">
                    <div className="inline-flex items-center gap-1.5 bg-green-500/15 border border-green-500/30 text-green-400 text-[10px] font-bold tracking-widest px-2.5 py-1 rounded-full">
                      <Flame className="w-3 h-3" />
                      2024 FANTASY SEASON RECAP
                    </div>
                    <div>
                      <p className="text-2xl font-bold">CommishKing</p>
                      <p className="text-white/40 text-xs mt-0.5">3 leagues tracked</p>
                    </div>
                    <div className="h-px bg-white/10" />
                    <div className="grid grid-cols-3 gap-3">
                      <div><p className="text-white/40 text-[9px] font-bold tracking-widest">DUES</p><p className="text-red-400 font-bold mt-0.5">$650</p></div>
                      <div><p className="text-white/40 text-[9px] font-bold tracking-widest">WON</p><p className="text-green-400 font-bold mt-0.5">$995</p></div>
                      <div><p className="text-white/40 text-[9px] font-bold tracking-widest">NET P&amp;L</p><p className="text-green-400 font-bold mt-0.5">+$345</p></div>
                    </div>
                    <div className="inline-flex items-center gap-2 bg-green-500/15 border border-green-500/30 text-green-400 text-xs font-bold px-3 py-1.5 rounded-full">
                      <Trophy className="w-3.5 h-3.5" />
                      Up $345 this season
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                      <span className="text-green-400 text-xs font-bold">LeaguePay</span>
                      <span className="text-white/20 text-[10px]">• leaguepay.com</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Testimonials */}
        <section className="py-20 bg-muted/30" data-testid="section-testimonials">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Commissioners Love LeaguePay
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Real feedback from commissioners who made the switch.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  quote: "LeaguePay eliminated the headache of chasing down league dues. Everyone pays before draft day now.",
                  name: "Mike R.",
                  context: "12-team dynasty commissioner",
                },
                {
                  quote: "The marketplace helped me fill two orphan spots in 48 hours. The old way took weeks of posting on Reddit.",
                  name: "Sarah K.",
                  context: "16-team league founder",
                },
                {
                  quote: "Being able to lock funds and automate payouts gives my leaguemates total confidence their money is safe.",
                  name: "James T.",
                  context: "3-league commissioner",
                },
              ].map((testimonial, i) => (
                <Card key={i} className="p-6" data-testid={`card-testimonial-${i}`}>
                  <div className="flex gap-1 mb-4">
                    {Array.from({ length: 5 }).map((_, j) => (
                      <Star key={j} className="w-4 h-4 text-primary fill-primary" />
                    ))}
                  </div>
                  <Quote className="w-6 h-6 text-muted-foreground/40 mb-2" />
                  <p className="text-foreground mb-6 leading-relaxed">
                    {testimonial.quote}
                  </p>
                  <div className="border-t pt-4">
                    <p className="font-semibold" data-testid={`text-testimonial-name-${i}`}>{testimonial.name}</p>
                    <p className="text-sm text-muted-foreground">{testimonial.context}</p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* LeagueSafe Comparison */}
        <section id="comparison" className="py-20 bg-muted/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Cheaper Than LeagueSafe. 10x The Features.
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                LeagueSafe charges 4% + $5 withdrawal. We charge 3.99% + 1%. And we actually do things.
              </p>
            </div>
            
            <div className="max-w-3xl mx-auto">
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left p-4 font-semibold">Feature</th>
                        <th className="text-center p-4 font-semibold">LeagueSafe</th>
                        <th className="text-center p-4 font-semibold bg-primary/5">LeaguePay</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonFeatures.map((row) => (
                        <tr key={row.feature} className="border-b last:border-b-0">
                          <td className="p-4">{row.feature}</td>
                          <td className="text-center p-4">
                            {row.leagueSafe ? (
                              <Check className="w-5 h-5 text-primary mx-auto" />
                            ) : (
                              <X className="w-5 h-5 text-muted-foreground mx-auto" />
                            )}
                          </td>
                          <td className="text-center p-4 bg-primary/5">
                            <Check className="w-5 h-5 text-primary mx-auto" />
                          </td>
                        </tr>
                      ))}
                      <tr className="border-b bg-muted/50">
                        <td className="p-4 font-semibold">Payment fee (card)</td>
                        <td className="text-center p-4 font-semibold">4%</td>
                        <td className="text-center p-4 font-semibold bg-primary/5 text-primary">3.99%</td>
                      </tr>
                      <tr className="bg-muted/50">
                        <td className="p-4 font-semibold">Withdrawal fee</td>
                        <td className="text-center p-4 font-semibold">$5 flat</td>
                        <td className="text-center p-4 font-semibold bg-primary/5 text-primary">1%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Fee comparison example */}
              <Card className="mt-8 p-6">
                <h3 className="font-semibold text-lg mb-4 text-center">Example: $100 buy-in league</h3>
                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="text-center p-4 rounded-lg bg-muted/50">
                    <p className="text-muted-foreground mb-2">LeagueSafe</p>
                    <p className="text-sm text-muted-foreground">Pay with card: $4.00</p>
                    <p className="text-sm text-muted-foreground">Withdraw: $5.00</p>
                    <p className="text-xl font-bold mt-2">Total: $9.00</p>
                  </div>
                  <div className="text-center p-4 rounded-lg bg-primary/10 border border-primary/20">
                    <p className="text-primary font-medium mb-2">LeaguePay</p>
                    <p className="text-sm text-muted-foreground">Pay with card: $3.99</p>
                    <p className="text-sm text-muted-foreground">Withdraw: $1.00</p>
                    <p className="text-xl font-bold text-primary mt-2">Total: $4.99</p>
                  </div>
                </div>
                <p className="text-center text-sm text-muted-foreground mt-4 italic">
                  Cheaper fees. 10x the features. Do the math.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-20 bg-muted/30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Simple, Transparent Pricing
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                No subscriptions. No hidden fees. You only pay when money moves.
              </p>
            </div>
            
            <div className="max-w-md mx-auto">
              <Card className="p-8 border-2 border-primary">
                <div className="text-center mb-6">
                  <h3 className="text-2xl font-bold mb-2">Pay Only When Money Moves</h3>
                  <p className="text-4xl font-bold text-primary">$0 to Start</p>
                </div>
                
                <div className="space-y-2 mb-6 text-center text-sm text-muted-foreground">
                  <p>3.99% fee on dues collection</p>
                  <p>5% fee on pools & marketplace</p>
                  <p>1% withdrawal (2.5% instant)</p>
                </div>

                <div className="border-t pt-6 mb-8">
                  <ul className="space-y-3">
                    {pricingFeatures.map((feature) => (
                      <li key={feature} className="flex items-center gap-3">
                        <Check className="w-5 h-5 text-primary flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                
                <a href="/auth?mode=register&returnUrl=%2Fdashboard" className="block">
                  <Button className="w-full" size="lg" data-testid="button-pricing-get-started">
                    Get Started Free
                  </Button>
                </a>

                <p className="text-center text-sm text-muted-foreground mt-4">
                  Example: $100 buy-in league<br />
                  Member pays $103.99 → League pot gets $100
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Questions?
              </h2>
            </div>
            
            <div className="max-w-2xl mx-auto">
              <FaqSection /></div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-20 bg-primary/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Ready to Level Up Your League?
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              Join commissioners who've upgraded from spreadsheets and Venmo requests.
            </p>
            
            <a href="/auth?mode=register&returnUrl=%2Fdashboard">
              <Button size="lg" className="gap-2" data-testid="button-final-cta">
                Get Started Free
                <ArrowRight className="w-4 h-4" />
              </Button>
            </a>
            
            <div className="flex flex-wrap items-center justify-center gap-6 mt-8 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-primary" />
                One league, forever
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-primary" />
                Instant payouts
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-primary" />
                2 min setup
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Built by Fantasy Players */}
      <section className="py-20 bg-muted/30" data-testid="section-built-by">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Built by Fantasy Players
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              We built the tool we wished existed. LeaguePay was born from the frustration of managing league finances across spreadsheets and Venmo.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-6 max-w-3xl mx-auto">
            {[
              {
                name: "Joshua Molnar",
                title: "Founder, Commissioner & Builder",
                icon: Trophy,
              },
              {
                name: "Alex M.",
                title: "Dynasty Addict & Lead Developer",
                icon: Code,
              },
              {
                name: "Ryan C.",
                title: "Commissioner Turned Product Designer",
                icon: Gamepad2,
              },
            ].map((member, i) => (
              <Card key={i} className="p-6 text-center" data-testid={`card-team-member-${i}`}>
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                  <member.icon className="w-6 h-6 text-primary" />
                </div>
                <p className="font-semibold" data-testid={`text-team-name-${i}`}>{member.name}</p>
                <p className="text-sm text-muted-foreground mt-1">{member.title}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
              <p className="text-sm text-muted-foreground">
                Built by dynasty players.
              </p>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#features" className="hover:text-foreground transition-colors">Features</a></li>
                <li><a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a></li>
                <li><a href="/marketplace" className="hover:text-foreground transition-colors">Marketplace</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Resources</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#faq" className="hover:text-foreground transition-colors">FAQ</a></li>
                <li><a href="/support" className="hover:text-foreground transition-colors">Help Center</a></li>
                <li><a href="/support" className="hover:text-foreground transition-colors">Contact</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="/terms" className="hover:text-foreground transition-colors">Terms of Service</a></li>
                <li><a href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</a></li>
              </ul>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 border-t">
            <p className="text-sm text-muted-foreground">
              &copy; {new Date().getFullYear()} LeaguePay. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <StripeBadge variant="footer" />
              <a href="https://twitter.com/leaguepayapp" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors" data-testid="link-social-x">
                <SiX className="w-5 h-5" />
              </a>
              <a href="https://discord.gg/leaguepay" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors" data-testid="link-social-discord">
                <SiDiscord className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
