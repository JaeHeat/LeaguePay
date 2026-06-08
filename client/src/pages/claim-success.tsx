import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicHeader } from "@/components/public-header";
import { useConfetti } from "@/components/confetti-celebration";
import {
  Check,
  CheckCircle,
  Clock,
  ShoppingBag,
  ArrowRight,
  Search,
  DollarSign,
  Shield,
  ListChecks,
  Loader2,
  AlertCircle,
  Gift,
  MessageSquare,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Copy,
  Share2,
  Bell,
  Home,
} from "lucide-react";

interface ClaimDetail {
  id: string;
  status: string;
  amount: number;
  platformFee: number;
  requiresApproval: boolean;
  paidAt: string | null;
  approvedAt: string | null;
  deniedAt: string | null;
  denialReason: string | null;
  createdAt: string;
  listing: {
    id: string;
    title: string;
    type: string;
    format: string;
    sport: string;
    platform: string;
    teamCount: number;
    buyIn: number;
    welcomeMessage?: string | null;
    groupChatLink?: string | null;
  } | null;
  league: {
    id: string;
    name: string;
    sleeperLeagueId: string | null;
  } | null;
  timeline: {
    step: string;
    label: string;
    timestamp: string | null;
    completed: boolean;
    active?: boolean;
    denied?: boolean;
  }[];
}

export default function ClaimSuccess() {
  usePageMeta({ title: "Spot Claimed! | LeaguePay", description: "You've successfully claimed a spot in the league. Welcome aboard!" });
  const { fireSuccess } = useConfetti();
  const { toast } = useToast();
  const [location] = useLocation();
  const [linkCopied, setLinkCopied] = useState(false);

  const params = useMemo(() => {
    const search = location.split("?")[1] || "";
    return new URLSearchParams(search);
  }, [location]);

  const claimId = params.get("claimId");
  const isApplication = params.get("type") === "application";

  const { data: claim, isLoading, isError } = useQuery<ClaimDetail>({
    queryKey: ["/api/marketplace/claims", claimId],
    enabled: !!claimId,
  });

  const listingTitle = claim?.listing?.title || params.get("title") || "Marketplace Listing";
  const amountCents = claim?.amount || parseInt(params.get("amount") || "0", 10);
  const feeCents = claim?.platformFee || parseInt(params.get("fee") || "0", 10);
  const requiresApproval = claim?.requiresApproval ?? params.get("requiresApproval") === "true";
  const listingType = claim?.listing?.type || params.get("type") || "open_spots";
  const leagueName = claim?.league?.name || params.get("league") || "";

  const baseCents = amountCents - feeCents;
  const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  const isAutoApproved = !requiresApproval && !isApplication;
  const isDenied = claim?.status === "denied" || claim?.status === "rejected";
  const isPendingApproval = isApplication || claim?.status === "pending_approval";

  useEffect(() => {
    if (isAutoApproved && !isLoading) {
      fireSuccess();
    }
  }, [isAutoApproved, isLoading, fireSuccess]);

  const listingTypeLabel: Record<string, string> = {
    new_league: "New League",
    open_spots: "Open Spots",
    orphan: "Orphan Team",
    team_sale: "Team Sale",
  };

  const timelineSteps = claim?.timeline || (isApplication ? [
    { step: "applied", label: "Application Submitted", completed: true, timestamp: null },
    { step: "review", label: "Commissioner Review", completed: false, active: true, timestamp: null },
    { step: "payment", label: "Payment", completed: false, timestamp: null },
    { step: "joined", label: "Joined League", completed: false, timestamp: null },
  ] : [
    { step: "claimed", label: "Claim Submitted", completed: true, timestamp: null },
    { step: "paid", label: "Payment Received", completed: true, timestamp: null },
    ...(requiresApproval
      ? [{ step: "review", label: "Commissioner Review", completed: false, active: true, timestamp: null }]
      : []),
    { step: "joined", label: "Approved & Joined", completed: isAutoApproved, timestamp: null },
  ]);

  if (!claimId) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Marketplace" />
        <main className="max-w-lg mx-auto px-4 py-16 text-center">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h1 className="text-xl font-semibold mb-2">Claim Not Found</h1>
          <p className="text-muted-foreground mb-4">No claim information available.</p>
          <Link href="/marketplace">
            <Button data-testid="button-back-to-marketplace">Browse Marketplace</Button>
          </Link>
        </main>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Marketplace" />
        <main className="max-w-lg mx-auto px-4 py-16">
          <Card className="p-8">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-32 w-full" />
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Marketplace" />

      <main className="max-w-lg mx-auto px-4 py-16">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <Card className="text-center p-8" data-testid="card-claim-success">
            <motion.div
              className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${
                isDenied
                  ? "bg-destructive/20"
                  : isAutoApproved
                    ? "bg-green-500/20"
                    : "bg-amber-500/20"
              }`}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{
                type: "spring",
                stiffness: 200,
                damping: 15,
                delay: 0.2,
              }}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
              >
                {isDenied ? (
                  <AlertCircle className="w-10 h-10 text-destructive" />
                ) : isAutoApproved ? (
                  <Check className="w-10 h-10 text-green-500" />
                ) : (
                  <Clock className="w-10 h-10 text-amber-500" />
                )}
              </motion.div>
            </motion.div>

            <motion.div
              className="flex items-center justify-center gap-2 mb-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <h1
                className="text-2xl font-bold"
                data-testid="text-claim-success-title"
              >
                {isDenied
                  ? "Application Denied"
                  : isPendingApproval
                    ? "Application Submitted!"
                    : isAutoApproved
                      ? "You're In!"
                      : "Pending Commissioner Approval"}
              </h1>
            </motion.div>

            <motion.p
              className="text-muted-foreground mb-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              data-testid="text-claim-success-message"
            >
              {isDenied
                ? `Your application was denied.${claim?.denialReason ? ` Reason: ${claim.denialReason}` : ""}`
                : isPendingApproval
                  ? "Your application has been sent to the commissioner for review. You'll be notified when they respond, and you'll only pay after approval."
                  : isAutoApproved
                    ? "Your payment was successful and you've been approved to join the league."
                    : "Your payment was successful. The commissioner will review your claim shortly."}
            </motion.p>

            <motion.div
              className="text-left mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
            >
              <Card className="p-4" data-testid="section-claim-details">
                <div className="flex items-center gap-2 mb-3">
                  <ShoppingBag className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium text-sm">Claim Details</span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Listing</span>
                    <span
                      className="font-medium text-right max-w-[60%] truncate"
                      data-testid="text-listing-title"
                    >
                      {listingTitle}
                    </span>
                  </div>
                  {leagueName && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">League</span>
                      <span data-testid="text-league-name">{leagueName}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Type</span>
                    <Badge variant="secondary" data-testid="badge-listing-type">
                      {listingTypeLabel[listingType] || listingType}
                    </Badge>
                  </div>

                  <Separator className="my-2" />

                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Listing Price</span>
                    <span data-testid="text-base-price">
                      {formatPrice(baseCents)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      Marketplace Fee (5%)
                    </span>
                    <span data-testid="text-platform-fee">
                      {formatPrice(feeCents)}
                    </span>
                  </div>
                  <Separator className="my-2" />
                  <div className="flex justify-between text-sm font-semibold">
                    <span>{isPendingApproval ? "Total Due (upon approval)" : "Total Paid"}</span>
                    <span data-testid="text-total-paid">
                      {formatPrice(amountCents)}
                    </span>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div
              className="text-left mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.48 }}
              data-testid="section-claim-timeline"
            >
              <ClaimTimeline steps={timelineSteps} />
            </motion.div>

            {(isPendingApproval || (requiresApproval && !isAutoApproved)) && !isDenied && (
              <motion.div
                className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-lg mb-6 text-left"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                data-testid="section-pending-approval"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-amber-500" />
                  <span className="font-medium text-sm">
                    {isPendingApproval ? "What Happens Next" : "Awaiting Commissioner Review"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  {isPendingApproval
                    ? "The commissioner will review your application. If approved, you'll receive a payment link with a deadline to complete your purchase."
                    : "The commissioner will review your claim. This typically takes 24-48 hours."}
                </p>
                <div className="space-y-2">
                  <div className="flex items-start gap-2 text-sm">
                    <div className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Clock className="w-3 h-3 text-amber-500" />
                    </div>
                    <span className="text-muted-foreground">
                      You'll be notified once the commissioner makes a decision
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <div className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <DollarSign className="w-3 h-3 text-amber-500" />
                    </div>
                    <span className="text-muted-foreground">
                      {isPendingApproval
                        ? "No payment is taken until the commissioner approves your application"
                        : "If denied, your payment will be refunded automatically"}
                    </span>
                  </div>
                  {isPendingApproval && (
                    <div className="flex items-start gap-2 text-sm">
                      <div className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <CheckCircle className="w-3 h-3 text-amber-500" />
                      </div>
                      <span className="text-muted-foreground">
                        Check your dashboard for status updates and payment instructions
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {isAutoApproved && (
              <motion.div
                className="p-4 bg-green-500/5 border border-green-500/20 rounded-lg mb-6 text-left"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                data-testid="section-next-steps"
              >
                <div className="flex items-center gap-2 mb-3">
                  <ListChecks className="w-4 h-4 text-green-600 dark:text-green-400" />
                  <span className="font-medium text-sm">Next Steps</span>
                </div>
                <ol className="text-sm text-muted-foreground space-y-3 list-decimal list-inside">
                  <li>
                    <span className="font-medium text-foreground">
                      Join the league on Sleeper
                    </span>
                    <p className="ml-5 mt-1">
                      The commissioner will send you an invite or add you
                      directly
                    </p>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">
                      Prepare for the draft
                    </span>
                    <p className="ml-5 mt-1">
                      Review league settings and start your research
                    </p>
                  </li>
                  <li>
                    <span className="font-medium text-foreground">
                      Check your email
                    </span>
                    <p className="ml-5 mt-1">
                      Your commissioner has been notified about your
                      claim
                    </p>
                  </li>
                </ol>
              </motion.div>
            )}

            {isAutoApproved && (claim?.listing?.welcomeMessage || claim?.listing?.groupChatLink) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55 }}
                className="mb-6"
              >
                <Card className="text-left" data-testid="card-welcome-packet">
                  <div className="p-4 space-y-4">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-primary" />
                      <span className="font-medium text-sm" data-testid="text-welcome-packet-title">Welcome Packet</span>
                    </div>

                    {claim.listing.welcomeMessage && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MessageSquare className="w-3 h-3" />
                          <span>Commissioner's Welcome Message</span>
                        </div>
                        <p
                          className="text-sm whitespace-pre-wrap bg-muted/50 rounded-lg p-3"
                          data-testid="text-welcome-message"
                        >
                          {claim.listing.welcomeMessage}
                        </p>
                      </div>
                    )}

                    {claim.listing.groupChatLink && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <ExternalLink className="w-3 h-3" />
                          <span>Group Chat</span>
                        </div>
                        <a
                          href={claim.listing.groupChatLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button
                            variant="outline"
                            className="w-full gap-2"
                            data-testid="link-group-chat"
                          >
                            <ExternalLink className="w-4 h-4" />
                            Join Group Chat
                          </Button>
                        </a>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
            )}

            <motion.div
              className="p-4 bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 rounded-lg mb-6 text-left"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 }}
              data-testid="section-pro-tips"
            >
              <div className="flex items-center gap-2 mb-3">
                <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <p className="text-sm font-medium" data-testid="text-pro-tips-title">Pro Tips</p>
              </div>
              <ul className="space-y-2">
                <li className="flex items-start gap-2 text-sm">
                  <Bell className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground" data-testid="text-tip-notifications">Enable notifications to get updates on your claim status</span>
                </li>
                <li className="flex items-start gap-2 text-sm">
                  <ListChecks className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground" data-testid="text-tip-dashboard">Check your dashboard regularly for commissioner responses</span>
                </li>
                <li className="flex items-start gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground" data-testid="text-tip-welcome">Once approved, you will receive a welcome message with next steps</span>
                </li>
              </ul>
            </motion.div>

            <motion.div
              className="p-4 bg-primary/5 border border-primary/10 rounded-lg mb-6 text-left"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.58 }}
              data-testid="section-share-listing"
            >
              <div className="flex items-center gap-2 mb-3">
                <Share2 className="w-4 h-4 text-primary" />
                <p className="text-sm font-medium">Share with Friends</p>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                Know someone looking for a league? Share this listing with them.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1 gap-2"
                  onClick={() => {
                    const listingId = claim?.listing?.id || params.get("listingId");
                    const shareUrl = listingId
                      ? `${window.location.origin}/marketplace/${listingId}`
                      : `${window.location.origin}/marketplace`;
                    navigator.clipboard.writeText(shareUrl).then(() => {
                      setLinkCopied(true);
                      toast({ title: "Link copied!", description: "Share it with your friends." });
                      setTimeout(() => setLinkCopied(false), 3000);
                    });
                  }}
                  data-testid="button-copy-listing-link"
                >
                  {linkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {linkCopied ? "Copied" : "Copy Link"}
                </Button>
              </div>
            </motion.div>

            <motion.div
              className="text-left mb-6"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
            >
              <Card className="p-4" data-testid="section-need-help">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <HelpCircle className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium" data-testid="text-need-help-title">Need Help?</p>
                    <p className="text-xs text-muted-foreground mt-1" data-testid="text-need-help-message">
                      Questions about joining? Reach out to your league commissioner for help getting set up.
                    </p>
                  </div>
                </div>
              </Card>
            </motion.div>

            <motion.div
              className="space-y-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.65 }}
            >
              <Link href="/dashboard">
                <Button
                  className="w-full gap-2"
                  data-testid="button-go-dashboard"
                >
                  <Home className="w-4 h-4" />
                  Go to Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>

              <Link href="/dashboard">
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  data-testid="button-track-claims"
                >
                  <ListChecks className="w-4 h-4" />
                  Track Your Claim
                </Button>
              </Link>

              <Link href="/marketplace">
                <Button
                  variant="ghost"
                  className="w-full gap-2 text-muted-foreground"
                  data-testid="button-browse-more"
                >
                  <Search className="w-4 h-4" />
                  Browse More Listings
                </Button>
              </Link>
            </motion.div>
          </Card>
        </motion.div>

        <motion.div
          className="mt-8 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 text-green-600 dark:text-green-400 text-sm">
            <Check className="w-4 h-4" />
            Payment secured with Stripe
          </div>
        </motion.div>
      </main>
    </div>
  );
}

interface TimelineStep {
  step: string;
  label: string;
  completed: boolean;
  active?: boolean;
  denied?: boolean;
  timestamp?: string | null;
}

function ClaimTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <div className="space-y-0" data-testid="claim-timeline">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <div key={step.step} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                  step.denied
                    ? "bg-destructive/20"
                    : step.completed
                      ? "bg-green-500/20"
                      : step.active
                        ? "bg-amber-500/20"
                        : "bg-muted"
                }`}
              >
                {step.denied ? (
                  <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                ) : step.completed ? (
                  <Check className="w-3.5 h-3.5 text-green-500" />
                ) : step.active ? (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                  </span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                )}
              </div>
              {!isLast && (
                <div className={`w-0.5 h-6 ${step.completed ? "bg-green-500/30" : "bg-muted"}`} />
              )}
            </div>
            <div className="pb-4">
              <span
                className={`text-sm ${
                  step.denied
                    ? "font-medium text-destructive"
                    : step.completed
                      ? "font-medium text-foreground"
                      : step.active
                        ? "font-medium text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground"
                }`}
              >
                {step.label}
              </span>
              {step.timestamp && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {new Date(step.timestamp).toLocaleString()}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
