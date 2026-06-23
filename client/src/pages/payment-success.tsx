import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Trophy, Check, PartyPopper, Home, Wallet, ArrowRight, Copy, MessageCircle, Share2, Users, Calendar, Shield, Lightbulb, CreditCard, Gift, Bell, UserPlus, Download, Mail, Send, Search, Loader2, Clock, AlertCircle, Bookmark, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import logoIcon from "@/assets/images/logo-icon.png";
import { useConfetti } from "@/components/confetti-celebration";
import { useAuth } from "@/hooks/use-auth";

export default function PaymentSuccess() {
  usePageMeta({ title: "Payment Successful | LeaguePay", description: "Your league dues payment was successful. You're all set!" });
  const { fireSuccess } = useConfetti();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const [linkCopied, setLinkCopied] = useState(false);
  const [forwardEmail, setForwardEmail] = useState("");

  const [isForwarding, setIsForwarding] = useState(false);

  useEffect(() => {
    if (user?.email) setForwardEmail(user.email);
  }, [user?.email]);

  const params = new URLSearchParams(window.location.search);
  const leagueId = params.get("league");
  const years = parseInt(params.get("years") || "1", 10);
  const season = params.get("season") || new Date().getFullYear().toString();
  const isDynasty = years > 1;
  const paidViaStripe = params.get("method") !== "wallet";
  const sessionId = params.get("session_id") || params.get("payment_id") || leagueId || "N/A";
  const amount = params.get("amount") || "N/A";
  const leagueName = params.get("league_name") || `League ${leagueId || ""}`.trim();
  const memberName = params.get("member_name") || "";
  const paymentMethod = paidViaStripe ? "Credit/Debit Card (Stripe)" : "LeaguePay Wallet";

  const draftDateStr = params.get("draft");
  const draftDate = draftDateStr ? new Date(draftDateStr) : null;
  const draftDateValid = draftDate && !isNaN(draftDate.getTime()) && draftDate > new Date();

  const buildGoogleCalendarUrl = (date: Date, title: string) => {
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const end = new Date(date.getTime() + 4 * 60 * 60 * 1000);
    const urlParams = new URLSearchParams({
      action: "TEMPLATE",
      text: `${title} — Draft Day`,
      dates: `${fmt(date)}/${fmt(end)}`,
      details: "Fantasy sports draft day! Managed via LeaguePay.",
    });
    return `https://calendar.google.com/calendar/render?${urlParams.toString()}`;
  };

  const handleEmailReceipt = async () => {
    if (!forwardEmail.trim() || !forwardEmail.includes("@")) {
      toast({ title: "Invalid email", description: "Please enter a valid email address", variant: "destructive" });
      return;
    }
    setIsForwarding(true);
    try {
      const res = await apiRequest("POST", "/api/payment-receipt/forward", {
        toEmail: forwardEmail.trim(),
        memberName: memberName || user?.firstName ? `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "League Member" : "League Member",
        leagueName,
        amount: amount !== "N/A" ? `$${amount}` : "See confirmation",
        confirmationNumber: sessionId,
        paidAt: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: "Receipt sent!", description: `Receipt emailed to ${forwardEmail}` });
        setForwardEmail("");
      } else {
        toast({ title: "Email not sent", description: "Resend may not be configured. Try downloading instead.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Failed", description: "Could not send the receipt email", variant: "destructive" });
    } finally {
      setIsForwarding(false);
    }
  };

  const handleDownloadReceipt = () => {
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    const timeStr = now.toLocaleTimeString("en-US");
    const fileDate = now.toISOString().split("T")[0];

    const receiptContent = [
      "========================================",
      "         LEAGUEPAY RECEIPT",
      "========================================",
      "",
      `Date:              ${dateStr}`,
      `Time:              ${timeStr}`,
      "",
      `League:            ${leagueName}`,
      `Season:            ${season}${isDynasty ? ` - ${parseInt(season) + years - 1}` : ""}`,
      `Amount Paid:       ${amount !== "N/A" ? `$${amount}` : "See email confirmation"}`,
      `Payment Method:    ${paymentMethod}`,
      `Reference #:       ${sessionId}`,
      "",
      "========================================",
      "        Thank you for your payment!",
      "========================================",
      "",
      "Questions? Contact your league commissioner.",
      "Powered by LeaguePay - leaguepay.com",
    ].join("\n");

    const blob = new Blob([receiptContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leaguepay-receipt-${fileDate}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    fireSuccess();
  }, [fireSuccess]);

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
          <Card className="text-center p-8" data-testid="card-payment-success">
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
              <motion.div
                animate={{ rotate: [-10, 10, -10, 10, 0] }}
                transition={{ delay: 0.5, duration: 0.5 }}
              >
                <PartyPopper className="w-6 h-6 text-yellow-500" />
              </motion.div>
              <h1 className="text-2xl font-bold" data-testid="text-success-title">Payment Successful!</h1>
              <motion.div
                animate={{ rotate: [10, -10, 10, -10, 0] }}
                transition={{ delay: 0.5, duration: 0.5 }}
              >
                <PartyPopper className="w-6 h-6 text-yellow-500 transform scale-x-[-1]" />
              </motion.div>
            </motion.div>
            
            <motion.p 
              className="text-muted-foreground mb-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              data-testid="text-success-message"
            >
              {isDynasty ? (
                <>Your buy-in has been received for {years} seasons ({season}–{parseInt(season) + years - 1}). You're locked in!</>
              ) : (
                <>Your buy-in has been received. You're all set for the season!</>
              )}
              {" "}A confirmation email has been sent to your inbox.
            </motion.p>

            {paidViaStripe && (
              <motion.div
                className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 border border-border rounded-lg px-3 py-2 mb-6"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                data-testid="text-webhook-delay-note"
              >
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse shrink-0" />
                Payment confirming — your status will update in the league within about 30 seconds.
              </motion.div>
            )}

            {!authLoading && !isAuthenticated && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.42 }}
              >
                <Card className="p-6 mb-6 border-primary/20 bg-primary/5 text-left" data-testid="card-create-account">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <UserPlus className="w-5 h-5 text-primary" />
                    </div>
                    <h2 className="text-lg font-bold" data-testid="text-create-account-heading">Create Your Account</h2>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4" data-testid="text-create-account-description">
                    Unlock the full LeaguePay experience with a free account.
                  </p>
                  <ul className="space-y-3 mb-5">
                    <li className="flex items-center gap-3 text-sm" data-testid="text-benefit-track-payments">
                      <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                        <CreditCard className="w-3.5 h-3.5 text-green-500" />
                      </div>
                      <span>Track all your payments in one place</span>
                    </li>
                    <li className="flex items-center gap-3 text-sm" data-testid="text-benefit-wallet-credit">
                      <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                        <Gift className="w-3.5 h-3.5 text-green-500" />
                      </div>
                      <span>Earn wallet credit on winnings</span>
                    </li>
                    <li className="flex items-center gap-3 text-sm" data-testid="text-benefit-notifications">
                      <div className="w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                        <Bell className="w-3.5 h-3.5 text-green-500" />
                      </div>
                      <span>Get notified about payouts and deadlines</span>
                    </li>
                  </ul>
                  <Button className="w-full gap-2" data-testid="button-create-account" asChild><Link href="/auth?mode=register">
                      <UserPlus className="w-4 h-4" />
                      Create Free Account
                      <ArrowRight className="w-4 h-4" />
                  </Link></Button>
                </Card>
              </motion.div>
            )}

            {isDynasty && (
              <motion.div 
                className="p-4 border border-primary/20 bg-primary/5 rounded-lg mb-6"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45 }}
                data-testid="section-dynasty-commitment"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-primary" />
                  <p className="text-sm font-medium">Dynasty Commitment Secured</p>
                </div>
                <div className="space-y-2">
                  {Array.from({ length: years }, (_, i) => {
                    const yr = parseInt(season) + i;
                    return (
                      <div key={yr} className="flex items-center gap-2 text-sm" data-testid={`text-dynasty-year-${yr}`}>
                        <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                          <Check className="w-3 h-3 text-green-500" />
                        </div>
                        <span>{yr} Season</span>
                        <span className="text-muted-foreground">— Paid</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            <motion.div
              className="p-4 bg-muted/50 rounded-lg mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <p className="text-sm text-muted-foreground">What happens next?</p>
              <p className="font-medium mt-1">
                Your commissioner has been notified. When the season ends,
                winners will be paid out automatically.
              </p>
            </motion.div>

            {!authLoading && !isAuthenticated && (
              <motion.div
                className="p-4 border border-border rounded-lg mb-6 text-left"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                data-testid="section-find-payment-later"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Bookmark className="w-4 h-4 text-primary" />
                  <p className="text-sm font-medium">Find this payment again</p>
                </div>
                <div className="space-y-1.5 mb-3 text-xs text-muted-foreground" data-testid="text-payment-summary">
                  <div className="flex items-center justify-between gap-2">
                    <span>League</span>
                    <span className="font-medium text-foreground truncate">{leagueName}</span>
                  </div>
                  {memberName && (
                    <div className="flex items-center justify-between gap-2">
                      <span>Member</span>
                      <span className="font-medium text-foreground truncate">{memberName}</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  No account? <strong>Bookmark this page</strong> or keep your email receipt — you can also re-check your status anytime with your email below.
                </p>
                {leagueId && <GuestStatusLookup leagueId={leagueId} defaultEmail={forwardEmail} />}
              </motion.div>
            )}

            {draftDateValid && draftDate && (
              <motion.div
                className="p-4 bg-primary/5 border border-primary/20 rounded-lg mb-4 flex items-center justify-between gap-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.52 }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Draft is coming up</p>
                    <p className="text-xs text-muted-foreground">
                      {draftDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} at {draftDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
                <a
                  href={buildGoogleCalendarUrl(draftDate, leagueName)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="outline" size="sm" className="gap-1.5 shrink-0 text-xs" data-testid="button-add-to-calendar">
                    <Calendar className="w-3.5 h-3.5" />
                    Add to Calendar
                  </Button>
                </a>
              </motion.div>
            )}

            <motion.div
              className="space-y-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.51 }}
            >
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="flex-1 gap-2"
                  onClick={handleDownloadReceipt}
                  data-testid="button-download-receipt"
                >
                  <Download className="w-4 h-4" />
                  Download Receipt
                </Button>
              </div>
              <div className="flex items-center gap-2" data-testid="section-email-receipt">
                <Input
                  type="email"
                  placeholder="Email receipt to..."
                  value={forwardEmail}
                  onChange={(e) => setForwardEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleEmailReceipt()}
                  className="flex-1 h-9 text-sm"
                  data-testid="input-forward-email"
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1 whitespace-nowrap"
                  onClick={handleEmailReceipt}
                  disabled={isForwarding || !forwardEmail}
                  data-testid="button-email-receipt"
                >
                  {isForwarding ? (
                    <span className="text-xs">Sending...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span className="text-xs">Send</span>
                    </>
                  )}
                </Button>
              </div>
              <Dialog>
                <DialogTrigger asChild>
                  <button
                    className="text-xs text-muted-foreground underline hover:text-foreground transition-colors"
                    data-testid="link-refund-policy-success"
                  >
                    Refund Policy
                  </button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Refund Policy</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 text-sm text-muted-foreground" data-testid="text-refund-policy-content">
                    <p>All payments are processed through Stripe's secure platform. Funds are held until your commissioner initiates a payout or refund — LeaguePay does not control or pocket your money.</p>
                    <p>Refund requests must be submitted to your commissioner, who can approve them through their dashboard. LeaguePay cannot issue refunds on the commissioner's behalf.</p>
                    <p>Platform fees (3.99%) are non-refundable once payment is processed.</p>
                  </div>
                </DialogContent>
              </Dialog>
            </motion.div>

            {paidViaStripe && (
              <motion.div 
                className="p-4 bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 rounded-lg mb-6"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.52 }}
                data-testid="section-wallet-tip"
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-medium" data-testid="text-pro-tip-title">Pro Tip</p>
                    <p className="text-xs text-muted-foreground mt-1" data-testid="text-pro-tip-message">
                      Pay from your LeaguePay wallet next time to skip the 3.99% platform fee.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            <motion.div 
              className="p-4 bg-primary/5 border border-primary/10 rounded-lg mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 }}
              data-testid="section-share-payment"
            >
              <div className="flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-primary" />
                <p className="text-sm font-medium">Tell your leaguemates to pay up</p>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                Share the payment link so everyone can get locked in before the draft.
              </p>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  className="flex-1 gap-2"
                  onClick={() => {
                    const params = new URLSearchParams(window.location.search);
                    const leagueId = params.get("league");
                    const paymentUrl = leagueId 
                      ? `${window.location.origin}/pay/${leagueId}`
                      : window.location.origin;
                    navigator.clipboard.writeText(paymentUrl).then(() => {
                      setLinkCopied(true);
                      toast({ title: "Link copied!", description: "Share it with your leaguemates." });
                      setTimeout(() => setLinkCopied(false), 3000);
                    });
                  }}
                  data-testid="button-copy-link"
                >
                  {linkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {linkCopied ? "Copied" : "Copy Link"}
                </Button>
                <Button 
                  variant="outline" 
                  className="flex-1 gap-2"
                  onClick={() => {
                    const params = new URLSearchParams(window.location.search);
                    const leagueId = params.get("league");
                    const url = leagueId 
                      ? `${window.location.origin}/pay/${leagueId}`
                      : window.location.origin;
                    const text = "I just paid my league dues on LeaguePay! Time for you to pay up too. Click here to pay:";
                    if (navigator.share) {
                      navigator.share({ title: "Pay your league dues!", text, url });
                    } else {
                      window.open(`sms:?body=${encodeURIComponent(`${text} ${url}`)}`);
                    }
                  }}
                  data-testid="button-share-sms"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </Button>
              </div>
            </motion.div>

            <motion.div 
              className="space-y-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
            >
              <Button className="w-full gap-2" data-testid="button-go-dashboard" asChild><Link href="/dashboard">
                  <Home className="w-4 h-4" />
                  Go to Dashboard
                  <ArrowRight className="w-4 h-4" />
              </Link></Button>
              
              <Button variant="outline" className="w-full gap-2" data-testid="button-view-wallet" asChild><Link href="/wallet">
                  <Wallet className="w-4 h-4" />
                  View Wallet
              </Link></Button>
              
              {leagueId && (
                <Button variant="ghost" className="w-full gap-2 text-muted-foreground" data-testid="button-view-league" asChild><Link href={`/league/${leagueId}`}>
                    <Users className="w-4 h-4" />
                    View League
                </Link></Button>
              )}
            </motion.div>
          </Card>
        </motion.div>

        <motion.div 
          className="mt-8 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 text-green-600 text-sm">
            <Check className="w-4 h-4" />
            Payment secured with Stripe
          </div>
        </motion.div>
      </main>

      <footer className="border-t py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <div className="w-5 h-5 rounded bg-primary flex items-center justify-center">
              <Trophy className="w-3 h-3 text-primary-foreground" />
            </div>
            <span>Powered by LeaguePay</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function GuestStatusLookup({ leagueId, defaultEmail }: { leagueId: string; defaultEmail?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [lookupEmail, setLookupEmail] = useState(defaultEmail || "");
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

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="text-xs text-primary hover:underline inline-flex items-center gap-1.5"
        data-testid="link-guest-status-lookup"
      >
        <Search className="w-3.5 h-3.5" />
        Look up a payment by email
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="email"
            placeholder="Enter your email"
            value={lookupEmail}
            onChange={(e) => setLookupEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCheck()}
            className="pl-9 h-9 text-sm"
            data-testid="input-guest-status-email"
          />
        </div>
        <Button
          onClick={handleCheck}
          disabled={!lookupEmail || isChecking}
          size="sm"
          data-testid="button-guest-check-status"
        >
          {isChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : "Check"}
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-destructive" data-testid="text-guest-status-error">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {result && (
        <div
          className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
            result.status === "paid"
              ? "bg-green-500/10 text-green-600 dark:text-green-400"
              : result.status === "pending"
                ? "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400"
                : "bg-muted text-muted-foreground"
          }`}
          data-testid="guest-status-result"
        >
          {result.status === "paid" && (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {result.memberName ? `${result.memberName} — ` : ""}Payment confirmed
                {result.paidAt && ` on ${format(new Date(result.paidAt), "MMM d, yyyy")}`}
              </span>
            </>
          )}
          {result.status === "pending" && (
            <>
              <Clock className="w-4 h-4 shrink-0" />
              <span>{result.memberName ? `${result.memberName} — ` : ""}Payment pending</span>
            </>
          )}
          {result.status === "not_found" && (
            <>
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>No payment found for this email</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
