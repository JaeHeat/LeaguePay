import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation, useSearch, Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { PublicHeader } from "@/components/public-header";
import { 
  ArrowLeft, 
  Users, 
  Calendar, 
  DollarSign, 
  Trophy, 
  CheckCircle, 
  Clock, 
  Share2,
  Copy,
  ExternalLink,
  Shield,
  LogIn,
  Crown,
  MessageCircle,
  MessageSquare,
  Pencil,
  Trash2,
  Globe,
  Send,
  UserCheck,
  AlertTriangle,
  Settings,
  History,
  Shirt,
  Bookmark,
  X,
  CheckCircle2,
  Flag,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { MarketplaceListing, League, ListingType } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface PendingClaimWithDetails {
  id: string;
  listingId: string;
  userId: string;
  status: string;
  amount: number;
  platformFee: number;
  paidAt: string | null;
  createdAt: string;
  applicationMessage?: string | null;
  listing: any;
  claimUser: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    leagueCount: number;
    accountAge: number | null;
  } | null;
}

interface ListingWithLeague extends MarketplaceListing {
  league: League | null;
  trustSignals?: {
    memberCount: number;
    paidCount: number;
    collectionRate: number;
    commissionerName: string | null;
    commissionerSleeperId: string | null;
    sleeperLeagueId: string | null;
    leagueCreatedAt: string | null;
    season: string;
  } | null;
  rosterPreview?: { displayName: string; isCommissioner: boolean }[];
  sleeperSettings?: {
    rosterPositions?: string[];
    scoringSettings?: Record<string, number>;
    tradeDeadline?: number;
    previousLeagueId?: string | null;
  } | null;
  orphanRoster?: { playerId: string; fullName: string; position: string; team: string | null }[];
  isSaved?: boolean;
}

const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  new_league: "New League",
  open_spots: "Open Spots",
  orphan: "Orphan Team",
  team_sale: "Team Sale",
};

interface ClaimWithListing {
  id: string;
  listingId: string;
  userId: string;
  status: string;
  amount: number;
  platformFee: number;
  paidAt: string | null;
  createdAt: string;
  listing: any;
  league: any;
}

const STATUS_STEPS = ["Applied", "Under Review", "Approved", "Payment", "Complete"] as const;

function getStepIndex(claimStatus: string): number {
  switch (claimStatus) {
    case "pending_approval":
    case "paid_pending_approval":
      return 1;
    case "approved":
    case "approved_pending_payment":
      return 2;
    case "pending_payment":
      return 3;
    case "completed":
      return 4;
    default:
      return 0;
  }
}

function ApplicationStatusTracker({ listingId, user }: { listingId: string; user: any }) {
  const { data: myClaims } = useQuery<ClaimWithListing[]>({
    queryKey: ["/api/marketplace/my-claims"],
    enabled: !!user,
  });

  const claim = myClaims?.find((c) => c.listingId === listingId);

  if (!claim) return null;

  const isRejected = claim.status === "rejected";
  const currentStep = getStepIndex(claim.status);

  return (
    <Card className="mb-6" data-testid="section-application-status">
      <CardContent className="pt-6 pb-6">
        <h3 className="text-sm font-semibold mb-4 text-muted-foreground">Your Application Status</h3>
        <div className="flex items-center justify-between">
          {STATUS_STEPS.map((step, index) => {
            const isCompleted = !isRejected && index <= currentStep;
            const isCurrent = !isRejected && index === currentStep;
            const isDenied = isRejected && step === "Under Review";

            return (
              <div key={step} className="flex items-center flex-1 last:flex-initial">
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-colors ${
                      isDenied
                        ? "bg-red-500 border-red-500 text-white"
                        : isCompleted
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-muted-foreground/30 text-muted-foreground"
                    }`}
                    data-testid={`step-circle-${index}`}
                  >
                    {isDenied ? (
                      <X className="h-4 w-4" />
                    ) : isCompleted ? (
                      <CheckCircle className="h-4 w-4" />
                    ) : (
                      index + 1
                    )}
                  </div>
                  <span
                    className={`text-xs whitespace-nowrap ${
                      isDenied
                        ? "text-red-500 font-semibold"
                        : isCurrent
                        ? "font-semibold text-foreground"
                        : isCompleted
                        ? "text-foreground"
                        : "text-muted-foreground"
                    }`}
                    data-testid={`step-label-${index}`}
                  >
                    {isDenied ? "Denied" : step}
                  </span>
                </div>
                {index < STATUS_STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 mt-[-1.25rem] ${
                      !isRejected && index < currentStep
                        ? "bg-primary"
                        : "bg-muted-foreground/20"
                    }`}
                    data-testid={`step-line-${index}`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export default function MarketplaceListingPage() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const searchString = useSearch();
  const { toast } = useToast();
  const { user } = useAuth();
  const [applicationMessage, setApplicationMessage] = useState("");
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);

  const { data: listing, isLoading } = useQuery<ListingWithLeague>({
    queryKey: ["/api/marketplace/listings", id],
  });

  const requiresApproval = listing?.type === "orphan" || listing?.type === "team_sale";

  const { data: similarListings } = useQuery<ListingWithLeague[]>({
    queryKey: ["/api/marketplace/listings", id, "similar"],
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/listings/${id}/similar`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!id && !!listing,
  });

  const { data: commStats } = useQuery<{ responseTimeLabel: string | null; claimsHandled: number }>({
    queryKey: ["/api/marketplace/listings", id, "commissioner-stats"],
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/listings/${id}/commissioner-stats`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!id,
  });

  const { data: waitlistStatus, refetch: refetchWaitlist } = useQuery<{ onWaitlist: boolean; position: number | null; total: number }>({
    queryKey: ["/api/marketplace/listings", id, "waitlist-status"],
    enabled: !!user && !!id,
  });

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [showMessages, setShowMessages] = useState(false);
  const [activeMsgClaimId, setActiveMsgClaimId] = useState<string | null>(null);

  const joinWaitlistMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/marketplace/listings/${id}/waitlist`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Added to Waitlist", description: "We'll notify you if this spot opens up." });
      refetchWaitlist();
    },
    onError: () => toast({ title: "Error", description: "Could not join waitlist", variant: "destructive" }),
  });

  const leaveWaitlistMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", `/api/marketplace/listings/${id}/waitlist`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Removed from Waitlist" });
      refetchWaitlist();
    },
    onError: () => toast({ title: "Error", description: "Could not leave waitlist", variant: "destructive" }),
  });

  const cancelClaimMutation = useMutation({
    mutationFn: async (claimId: string) => {
      const res = await apiRequest("DELETE", `/api/marketplace/claims/${claimId}`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Application withdrawn", description: "Your application has been cancelled." });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/my-claims"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
    },
    onError: (err: any) => toast({ title: "Could not withdraw", description: err.message || "Try again later.", variant: "destructive" }),
  });

  const sendMessageMutation = useMutation({
    mutationFn: async ({ claimId, message }: { claimId: string; message: string }) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/messages`, { message });
      return res.json();
    },
    onSuccess: (newMsg) => {
      setMessages(prev => [...prev, newMsg]);
      setNewMessage("");
    },
    onError: () => toast({ title: "Error", description: "Could not send message", variant: "destructive" }),
  });

  const loadMessages = async (claimId: string) => {
    setActiveMsgClaimId(claimId);
    setShowMessages(true);
    try {
      const res = await fetch(`/api/marketplace/claims/${claimId}/messages`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data);
      }
    } catch {}
  };

  const { data: myClaims } = useQuery<ClaimWithListing[]>({
    queryKey: ["/api/marketplace/my-claims"],
    enabled: !!user,
  });

  const myClaimForListing = myClaims?.find((c) => c.listingId === listing?.id);

  useEffect(() => {
    const params = new URLSearchParams(searchString);
    const success = params.get("success");
    const claimId = params.get("claimId");
    const payClaimId = params.get("payClaimId");
    
    if (success === "true" && claimId) {
      apiRequest("POST", `/api/marketplace/claims/${claimId}/verify`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
            navigate(`/marketplace/claim-success?claimId=${claimId}`, { replace: true });
          } else {
            toast({
              title: "Payment pending",
              description: "Your payment has not been completed yet.",
              variant: "destructive",
            });
            navigate(`/marketplace/${id}`, { replace: true });
          }
        })
        .catch((err) => {
          console.error("Verify claim error:", err);
          navigate(`/marketplace/${id}`, { replace: true });
        });
    }

    if (payClaimId) {
      apiRequest("POST", `/api/marketplace/claims/${payClaimId}/pay`)
        .then((res) => res.json())
        .then((data) => {
          if (data.sessionUrl) {
            window.location.href = data.sessionUrl;
          } else {
            toast({
              title: "Payment Error",
              description: data.error || "Could not start payment session.",
              variant: "destructive",
            });
            navigate(`/marketplace/${id}`, { replace: true });
          }
        })
        .catch((err: any) => {
          toast({
            title: "Payment Error",
            description: err.message || "Payment deadline may have expired.",
            variant: "destructive",
          });
          navigate(`/marketplace/${id}`, { replace: true });
        });
    }
  }, [searchString, id, navigate, toast]);

  const claimMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, string> = {};
      if (requiresApproval && applicationMessage.trim()) {
        body.applicationMessage = applicationMessage.trim();
      }
      const res = await apiRequest("POST", `/api/marketplace/listings/${id}/claim`, Object.keys(body).length > 0 ? body : undefined);
      return res.json();
    },
    onSuccess: async (data) => {
      if (data.requiresApproval) {
        setApplicationSubmitted(true);
        navigate(`/marketplace/claim-success?claimId=${data.claim.id}&type=application`, { replace: true });
      } else {
        try {
          const payRes = await apiRequest("POST", `/api/marketplace/claims/${data.claim.id}/pay`);
          const payData = await payRes.json();
          if (payData.sessionUrl) {
            window.location.href = payData.sessionUrl;
          }
        } catch (err: any) {
          toast({
            title: "Payment Error",
            description: err.message || "Failed to start payment session",
            variant: "destructive",
          });
        }
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to submit claim",
        variant: "destructive",
      });
    },
  });

  const saveListingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/marketplace/listings/${id}/save`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/saved"] });
      toast({
        title: data.saved ? "Listing saved!" : "Listing unsaved",
        description: data.saved ? "Added to your saved listings." : "Removed from saved listings.",
      });
    },
  });

  const generateRedditPost = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/marketplace/listings/${id}/generate-reddit-post`, {
        subreddit: "findaleague",
      });
      return res.json();
    },
    onSuccess: (data) => {
      navigator.clipboard.writeText(data.markdown);
      toast({
        title: "Copied to clipboard!",
        description: "Reddit post content copied. Opening Reddit...",
      });
      window.open(data.redditUrl, "_blank");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to generate post",
        variant: "destructive",
      });
    },
  });

  const formatPrice = (cents: number) => `$${(cents / 100).toFixed(0)}`;

  const listingOgTitle = listing ? listing.title : "Marketplace Listing | LeaguePay";
  const listingOgDescription = listing
    ? `${listing.teamCount}-team ${listing.format} ${listing.sport.toUpperCase()} league. Buy-in: ${formatPrice(listing.buyIn)}. ${listing.spotsAvailable} spot${listing.spotsAvailable !== 1 ? "s" : ""} available.`
    : "Find and join fantasy leagues on the LeaguePay Marketplace.";

  usePageMeta({
    title: listingOgTitle,
    description: listingOgDescription,
    ogTitle: listingOgTitle,
    ogDescription: listingOgDescription,
    ogType: "website",
    ogUrl: listing ? `${window.location.origin}/marketplace/${id}` : undefined,
  });

  const isCommissioner = !!(user && listing && listing.league && (listing.league as any).commissionerId === user.id);

  const { data: pendingClaims } = useQuery<PendingClaimWithDetails[]>({
    queryKey: ["/api/marketplace/claims/pending"],
    enabled: !!user && isCommissioner,
  });

  const listingPendingClaims = (pendingClaims || []).filter(
    (claim) => claim.listing?.id === listing?.id || claim.listingId === listing?.id
  );

  const approveMutation = useMutation({
    mutationFn: async ({ claimId, deadlineHours, sleeperInviteLink }: { claimId: string; deadlineHours: number; sleeperInviteLink: string }) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/approve`, { deadlineHours, sleeperInviteLink });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Application approved", description: "The applicant has been notified with a payment deadline and invite link." });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/claims/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to approve claim", variant: "destructive" });
    },
  });

  const denyMutation = useMutation({
    mutationFn: async (claimId: string) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/deny`, { reason: "" });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Claim denied", description: "The claim has been denied." });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/claims/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to deny claim", variant: "destructive" });
    },
  });

  const extendDeadlineMutation = useMutation({
    mutationFn: async ({ claimId, deadlineHours }: { claimId: string; deadlineHours: number }) => {
      const res = await apiRequest("POST", `/api/marketplace/claims/${claimId}/extend-deadline`, { deadlineHours });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Deadline extended", description: "The applicant has been notified of the new deadline." });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/claims/pending"] });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to extend deadline", variant: "destructive" });
    },
  });

  const [editPrice, setEditPrice] = useState("");
  const [editMessage, setEditMessage] = useState("");
  const [editInitialized, setEditInitialized] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const reportMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tickets", {
        subject: `Marketplace listing report: ${listing?.title || id}`,
        message: `Reporting listing ID: ${id}\nListing: ${listing?.title}\nReason: ${reportReason}`,
        category: "other",
        priority: "medium",
      });
      return res.json();
    },
    onSuccess: () => {
      setReportSubmitted(true);
      setReportReason("");
    },
    onError: () => {
      toast({ title: "Could not submit report", description: "Please contact support directly.", variant: "destructive" });
    },
  });

  useEffect(() => {
    if (listing && !editInitialized) {
      setEditPrice((listing.price / 100).toFixed(0));
      setEditMessage(listing.sellerMessage || "");
      setEditInitialized(true);
    }
  }, [listing, editInitialized]);

  const updateListingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/marketplace/listings/${id}`, {
        price: Math.round(parseFloat(editPrice) * 100),
        sellerMessage: editMessage,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Listing updated", description: "Your changes have been saved." });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/listings", id] });
      setEditInitialized(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to update listing", variant: "destructive" });
    },
  });

  const deleteListingMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/marketplace/listings/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Listing removed", description: "Your listing has been deleted." });
      navigate("/marketplace");
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message || "Failed to remove listing", variant: "destructive" });
    },
  });

  const formatDate = (date: string | null) => {
    if (!date) return null;
    return new Date(date).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };



  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Marketplace" />
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          <Button variant="ghost" className="mb-6" onClick={() => navigate("/marketplace")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Marketplace
          </Button>
          <Card>
            <CardHeader>
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-40 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Marketplace" />
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          <Button variant="ghost" className="mb-6" onClick={() => navigate("/marketplace")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Marketplace
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <h3 className="text-lg font-semibold mb-2">Listing not found</h3>
              <p className="text-muted-foreground">
                This listing may have been removed or filled.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Marketplace" />
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Breadcrumbs
        items={[
          { label: "Marketplace", href: "/marketplace" },
          { label: listing.title },
        ]}
        className="mb-4"
      />
      <Button 
        variant="outline" 
        className="mb-6" 
        onClick={() => navigate("/marketplace")}
        data-testid="button-back"
      >
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Marketplace
      </Button>

      <ApplicationStatusTracker listingId={listing.id} user={user} />

      {user && myClaimForListing && ["pending", "pending_approval", "paid_pending_approval"].includes(myClaimForListing.status) && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-md border p-3 bg-muted/30" data-testid="banner-withdraw-application">
          <p className="text-sm text-muted-foreground">
            Changed your mind? You can withdraw your application while it's still pending.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" data-testid="button-withdraw-application">
                <X className="h-3.5 w-3.5 mr-1" />
                Withdraw
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent data-testid="dialog-confirm-withdraw">
              <AlertDialogHeader>
                <AlertDialogTitle>Withdraw your application?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will cancel your application for this listing. You can re-apply later if the spot is still open.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel data-testid="button-cancel-withdraw">Keep Application</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => cancelClaimMutation.mutate(myClaimForListing.id)}
                  disabled={cancelClaimMutation.isPending}
                  data-testid="button-confirm-withdraw"
                >
                  {cancelClaimMutation.isPending ? "Withdrawing..." : "Yes, Withdraw"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {/* T010: In-app messaging between applicant and commissioner */}
      {user && myClaimForListing && (
        <Card data-testid="card-messages">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <MessageCircle className="h-4 w-4" />
                Messages
              </CardTitle>
              {!showMessages && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadMessages(myClaimForListing.id)}
                  data-testid="button-open-messages"
                >
                  View Thread
                </Button>
              )}
            </div>
          </CardHeader>
          {showMessages && (
            <CardContent className="space-y-3">
              <div className="min-h-[80px] max-h-60 overflow-y-auto space-y-2 rounded-md border p-3 bg-muted/30" data-testid="messages-thread">
                {messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No messages yet. Start the conversation!</p>
                ) : (
                  messages.map((msg: any) => (
                    <div
                      key={msg.id}
                      className={`flex gap-2 ${msg.senderId === user.id ? "justify-end" : "justify-start"}`}
                      data-testid={`message-${msg.id}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                          msg.senderId === user.id
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        }`}
                      >
                        <p>{msg.message}</p>
                        <p className="text-[10px] mt-1 opacity-60">
                          {formatDistanceToNow(new Date(msg.createdAt), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && newMessage.trim() && activeMsgClaimId) {
                      e.preventDefault();
                      sendMessageMutation.mutate({ claimId: activeMsgClaimId, message: newMessage.trim() });
                    }
                  }}
                  data-testid="input-message"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    if (newMessage.trim() && activeMsgClaimId) {
                      sendMessageMutation.mutate({ claimId: activeMsgClaimId, message: newMessage.trim() });
                    }
                  }}
                  disabled={!newMessage.trim() || sendMessageMutation.isPending}
                  data-testid="button-send-message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Badge className="mb-2">
                    {LISTING_TYPE_LABELS[listing.type]}
                  </Badge>
                  <CardTitle className="text-2xl" data-testid="text-listing-title">
                    {listing.title}
                  </CardTitle>
                  <CardDescription className="text-base">
                    {listing.league?.name || "Fantasy League"}
                  </CardDescription>
                  {listing.createdAt && (
                    <p className="text-sm text-muted-foreground mt-1" data-testid="text-listing-age">
                      Listed {formatDistanceToNow(new Date(listing.createdAt), { addSuffix: true })}
                    </p>
                  )}
                  {commStats?.responseTimeLabel && (
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1" data-testid="text-response-time-badge">
                      <Clock className="w-3 h-3" />
                      {commStats.responseTimeLabel}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2">
                  {listing.status === "active" && (
                    <Badge variant="outline" className="bg-green-500/10 text-green-600 dark:text-green-400">
                      <CheckCircle className="mr-1 h-3 w-3" />
                      Active
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{listing.sport.toUpperCase()}</Badge>
                <Badge variant="secondary">{listing.format}</Badge>
                {listing.isSuperflex && <Badge variant="secondary">Superflex</Badge>}
                {listing.pprType && (
                  <Badge variant="secondary">
                    {listing.pprType === "full" ? "Full PPR" : listing.pprType === "half" ? "Half PPR" : "Standard"}
                  </Badge>
                )}
                {listing.isTEP && <Badge variant="secondary">TEP</Badge>}
                <Badge variant="secondary">{listing.platform}</Badge>
              </div>

              {listing.description && (
                <div>
                  <h3 className="font-semibold mb-2">Description</h3>
                  <p className="text-muted-foreground whitespace-pre-wrap">
                    {listing.description}
                  </p>
                </div>
              )}

              <Separator />

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-4 rounded-lg bg-muted/50">
                  <Users className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                  <div className="text-2xl font-bold">{listing.teamCount}</div>
                  <div className="text-xs text-muted-foreground">Teams</div>
                </div>
                <div className="text-center p-4 rounded-lg bg-muted/50">
                  <DollarSign className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                  <div className="text-2xl font-bold" data-testid="text-annual-dues">{formatPrice(listing.buyIn)}/yr</div>
                  <div className="text-xs text-muted-foreground">Annual Dues</div>
                </div>
                <div className="text-center p-4 rounded-lg bg-muted/50">
                  <Trophy className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                  <div className="text-2xl font-bold">{listing.spotsAvailable}</div>
                  <div className="text-xs text-muted-foreground">Spots Left</div>
                </div>
                {listing.draftDate && (
                  <div className="text-center p-4 rounded-lg bg-muted/50">
                    <Calendar className="h-5 w-5 mx-auto mb-2 text-muted-foreground" />
                    <div className="text-lg font-bold">
                      {new Date(listing.draftDate).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                    <div className="text-xs text-muted-foreground">Draft Date</div>
                  </div>
                )}
              </div>

              {listing.league?.payoutStructure && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold mb-3">Payout Structure</h3>
                    <div className="grid grid-cols-3 gap-2">
                      {listing.league.payoutStructure.map((payout, i) => (
                        <div
                          key={i}
                          className="text-center p-3 rounded-lg bg-muted/50"
                        >
                          <div className="text-sm text-muted-foreground">
                            {payout.place === 1 ? "1st" : payout.place === 2 ? "2nd" : payout.place === 3 ? "3rd" : `${payout.place}th`}
                          </div>
                          <div className="font-bold">
                            {payout.percentage ? `${payout.percentage}%` : formatPrice(payout.amount || 0)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {listing.sellerMessage && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold mb-2">Commissioner Notes</h3>
                    <div className="p-4 rounded-lg bg-muted/50 italic">
                      "{listing.sellerMessage}"
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card data-testid="card-league-settings">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Settings className="h-4 w-4" />
                League Settings
              </CardTitle>
              {listing.league?.foundedYear && (
                <CardDescription className="flex items-center gap-1" data-testid="text-league-age">
                  <History className="h-3.5 w-3.5" />
                  Est. {listing.league.foundedYear}
                  {" \u00B7 "}
                  {new Date().getFullYear() - listing.league.foundedYear} seasons
                </CardDescription>
              )}
              {!listing.league?.foundedYear && listing.league?.createdAt && (
                <CardDescription className="flex items-center gap-1" data-testid="text-league-age">
                  <History className="h-3.5 w-3.5" />
                  Created {formatDistanceToNow(new Date(listing.league.createdAt), { addSuffix: true })}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/50">
                  <div className="text-xs text-muted-foreground mb-1">Format</div>
                  <div className="text-sm font-medium capitalize" data-testid="text-league-format">{listing.format}</div>
                </div>
                <div className="p-3 rounded-lg bg-muted/50">
                  <div className="text-xs text-muted-foreground mb-1">Scoring</div>
                  <div className="text-sm font-medium" data-testid="text-scoring-type">
                    {listing.pprType === "full" ? "Full PPR" : listing.pprType === "half" ? "Half PPR" : "Standard"}
                    {listing.isTEP && " + TEP"}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-muted/50">
                  <div className="text-xs text-muted-foreground mb-1">Teams</div>
                  <div className="text-sm font-medium" data-testid="text-team-count">{listing.teamCount}-team</div>
                </div>
                <div className="p-3 rounded-lg bg-muted/50">
                  <div className="text-xs text-muted-foreground mb-1">QB Setup</div>
                  <div className="text-sm font-medium" data-testid="text-qb-setup">{listing.isSuperflex ? "Superflex" : "1QB"}</div>
                </div>
              </div>

              {listing.sleeperSettings?.rosterPositions && listing.sleeperSettings.rosterPositions.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-2">Roster Positions</h4>
                  <div className="flex flex-wrap gap-1" data-testid="list-roster-positions">
                    {(() => {
                      const posCount: Record<string, number> = {};
                      listing.sleeperSettings!.rosterPositions!.filter(p => p !== "BN").forEach(p => {
                        const label = p.replace("SUPER_FLEX", "SF").replace("FLEX", "FLX").replace("REC_FLEX", "RF").replace("WRRB_FLEX", "W/R");
                        posCount[label] = (posCount[label] || 0) + 1;
                      });
                      const bnCount = listing.sleeperSettings!.rosterPositions!.filter(p => p === "BN").length;
                      return (
                        <>
                          {Object.entries(posCount).map(([pos, count]) => (
                            <Badge key={pos} variant="secondary" className="text-xs">
                              {count > 1 ? `${count}x ` : ""}{pos}
                            </Badge>
                          ))}
                          {bnCount > 0 && (
                            <Badge variant="secondary" className="text-xs">
                              {bnCount} BN
                            </Badge>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {listing.sleeperSettings?.tradeDeadline != null && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Trade Deadline</span>
                  <span className="font-medium" data-testid="text-trade-deadline">Week {listing.sleeperSettings.tradeDeadline}</span>
                </div>
              )}

              {listing.league?.leagueType === "dynasty" && listing.sleeperSettings?.previousLeagueId && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <History className="h-3.5 w-3.5" />
                  <span>Multi-season history available</span>
                </div>
              )}
            </CardContent>
          </Card>

          {listing.rosterPreview && listing.rosterPreview.length > 0 && (
            <Card data-testid="card-league-preview">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  League Members ({listing.rosterPreview.length})
                </CardTitle>
                <CardDescription>Current members in this league</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2" data-testid="list-league-members">
                  {listing.rosterPreview.map((member, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 py-1.5"
                      data-testid={`text-member-${idx}`}
                    >
                      <span className="text-sm">{member.displayName}</span>
                      {member.isCommissioner && (
                        <Badge variant="secondary" className="text-xs">
                          <Crown className="mr-1 h-3 w-3" />
                          Commish
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {(listing.type === "orphan" || listing.type === "team_sale") && listing.orphanRoster && listing.orphanRoster.length > 0 && (
            <Card data-testid="card-team-roster">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Shirt className="h-4 w-4" />
                  Team Roster ({listing.orphanRoster.length} players)
                </CardTitle>
                <CardDescription>
                  {listing.type === "orphan" ? "Players on this orphan team" : "Players included in this sale"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-1" data-testid="list-team-roster">
                  {(() => {
                    const grouped: Record<string, typeof listing.orphanRoster> = {};
                    listing.orphanRoster!.forEach(p => {
                      if (!grouped[p.position]) grouped[p.position] = [];
                      grouped[p.position]!.push(p);
                    });
                    return Object.entries(grouped).map(([pos, players]) => (
                      <div key={pos} className="mb-3">
                        <div className="text-xs font-semibold text-muted-foreground mb-1">{pos}</div>
                        {players!.map((player) => (
                          <div
                            key={player.playerId}
                            className="flex items-center justify-between py-1"
                            data-testid={`text-player-${player.playerId}`}
                          >
                            <span className="text-sm">{player.fullName}</span>
                            {player.team && (
                              <span className="text-xs text-muted-foreground">{player.team}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    ));
                  })()}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {isCommissioner && listingPendingClaims.length >= 2 && (
            <ApplicantComparisonTable claims={listingPendingClaims} />
          )}

          {isCommissioner && listingPendingClaims.length > 0 && (
            <Card data-testid="section-pending-claims">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <UserCheck className="h-4 w-4" />
                  Pending Claims ({listingPendingClaims.length})
                </CardTitle>
                <CardDescription>Review and approve buyer claims</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {listingPendingClaims.map((claim) => (
                  <ListingPendingClaimCard
                    key={claim.id}
                    claim={claim}
                    onApprove={(claimId, deadlineHours, sleeperInviteLink) =>
                      approveMutation.mutate({ claimId, deadlineHours, sleeperInviteLink })
                    }
                    onDeny={(claimId) => denyMutation.mutate(claimId)}
                    onExtendDeadline={(claimId, deadlineHours) =>
                      extendDeadlineMutation.mutate({ claimId, deadlineHours })
                    }
                    isApproving={approveMutation.isPending}
                    isDenying={denyMutation.isPending}
                    isExtending={extendDeadlineMutation.isPending}
                  />
                ))}
              </CardContent>
            </Card>
          )}

          {user?.id === listing.sellerId && (
            <Card data-testid="card-edit-listing">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Pencil className="h-4 w-4" />
                  Edit Listing
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-price">Price</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="edit-price"
                      type="number"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="pl-9"
                      data-testid="input-edit-price"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-message">Seller Message</Label>
                  <Textarea
                    id="edit-message"
                    value={editMessage}
                    onChange={(e) => setEditMessage(e.target.value)}
                    data-testid="input-edit-message"
                  />
                </div>
                <Button
                  className="w-full"
                  onClick={() => updateListingMutation.mutate()}
                  disabled={updateListingMutation.isPending}
                  data-testid="button-save-listing"
                >
                  {updateListingMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
                <Button
                  variant="destructive"
                  className="w-full"
                  onClick={() => deleteListingMutation.mutate()}
                  disabled={deleteListingMutation.isPending}
                  data-testid="button-remove-listing"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  {deleteListingMutation.isPending ? "Removing..." : "Remove Listing"}
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {requiresApproval ? "Apply to Join" : listing.type === "team_sale" ? "Buy This Team" : "Claim This Spot"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                {(listing.type === "team_sale" || listing.type === "orphan") && listing.price !== listing.buyIn ? (
                  <>
                    <div className="flex justify-between font-bold" data-testid="text-transfer-fee">
                      <span>Transfer Fee</span>
                      <span>{formatPrice(listing.price)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-muted-foreground" data-testid="text-claim-annual-dues">
                      <span>Annual Dues</span>
                      <span>{formatPrice(listing.buyIn)}/yr</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between font-bold" data-testid="text-claim-annual-dues">
                    <span>Annual Dues</span>
                    <span>{formatPrice(listing.price)}/yr</span>
                  </div>
                )}
              </div>

              {requiresApproval && !applicationSubmitted && user && (
                <div className="space-y-3 p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MessageCircle className="h-4 w-4" />
                    This is an application, not a payment
                  </div>
                  <Label htmlFor="application-message" className="text-sm text-muted-foreground">
                    Tell the commissioner about yourself (optional)
                  </Label>
                  <Textarea
                    id="application-message"
                    placeholder="Tell the commissioner about your experience level, commitment, and why you want to join this league..."
                    value={applicationMessage}
                    onChange={(e) => setApplicationMessage(e.target.value)}
                    data-testid="input-application-message"
                  />
                  <div className="flex flex-wrap gap-1.5" data-testid="suggestion-chips">
                    {[
                      { label: "Experienced player", testId: "chip-experienced" },
                      { label: "Committed for long-term", testId: "chip-committed" },
                      { label: "Active in trade discussions", testId: "chip-active-trades" },
                    ].map((chip) => (
                      <Badge
                        key={chip.testId}
                        variant="outline"
                        className="cursor-pointer"
                        data-testid={chip.testId}
                        onClick={() => {
                          setApplicationMessage((prev) => {
                            const trimmed = prev.trim();
                            if (trimmed.length === 0) return chip.label;
                            if (trimmed.endsWith(".") || trimmed.endsWith("!") || trimmed.endsWith(",")) return `${trimmed} ${chip.label}`;
                            return `${trimmed}. ${chip.label}`;
                          });
                        }}
                      >
                        {chip.label}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Shield className="h-3 w-3" />
                    No payment required until approved
                  </p>
                </div>
              )}

              {applicationSubmitted ? (
                <div className="p-4 rounded-lg bg-green-500/10 text-center space-y-2">
                  <CheckCircle className="h-6 w-6 mx-auto text-green-600 dark:text-green-400" />
                  <p className="font-semibold text-green-600 dark:text-green-400">Application Submitted</p>
                  <p className="text-xs text-muted-foreground">
                    The commissioner will review your application and get back to you.
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                    <Clock className="h-3 w-3" />
                    Commissioners typically respond within 2–3 days.
                  </p>
                </div>
              ) : user ? (
                <>
                  <Button
                    className="w-full"
                    size="lg"
                    onClick={() => claimMutation.mutate()}
                    disabled={listing.status !== "active" || claimMutation.isPending}
                    data-testid="button-claim"
                  >
                    {claimMutation.isPending ? (
                      "Processing..."
                    ) : listing.status !== "active" ? (
                      "No Longer Available"
                    ) : requiresApproval ? (
                      "Apply to Join"
                    ) : (
                      `Claim Spot - ${formatPrice(listing.price)}`
                    )}
                  </Button>
                  {listing.status !== "active" && (
                    <div className="space-y-1.5">
                      <Button
                        variant="outline"
                        className="w-full gap-2"
                        onClick={() => waitlistStatus?.onWaitlist ? leaveWaitlistMutation.mutate() : joinWaitlistMutation.mutate()}
                        disabled={joinWaitlistMutation.isPending || leaveWaitlistMutation.isPending}
                        data-testid="button-waitlist-toggle"
                      >
                        <Bookmark className={`h-4 w-4 ${waitlistStatus?.onWaitlist ? "fill-primary text-primary" : ""}`} />
                        {waitlistStatus?.onWaitlist ? "Leave Waitlist" : "Notify Me If This Opens Up"}
                      </Button>
                      {waitlistStatus?.onWaitlist && waitlistStatus.position && (
                        <p className="text-xs text-muted-foreground text-center" data-testid="text-waitlist-position">
                          You're #{waitlistStatus.position} of {waitlistStatus.total} on the waitlist
                        </p>
                      )}
                      {!waitlistStatus?.onWaitlist && waitlistStatus && waitlistStatus.total > 0 && (
                        <p className="text-xs text-muted-foreground text-center" data-testid="text-waitlist-count">
                          {waitlistStatus.total} {waitlistStatus.total === 1 ? "person is" : "people are"} waiting
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <Button className="w-full" size="lg" data-testid="button-sign-in-to-claim" asChild>
                  <Link href={`/auth?returnUrl=${encodeURIComponent(`/marketplace/${id}`)}`} className="w-full block">
                    <LogIn className="mr-2 h-4 w-4" />
                    Sign In to {requiresApproval ? "Apply" : "Claim"}
                  </Link>
                </Button>
              )}

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Shield className="h-3.5 w-3.5" />
                <span>Payment secured by LeaguePay + Stripe</span>
              </div>

              {requiresApproval && (
                <>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Requires commissioner approval</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Commissioners typically respond within 24-48 hours</span>
                  </div>
                </>
              )}

              {user && (
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() => saveListingMutation.mutate()}
                  disabled={saveListingMutation.isPending}
                  data-testid="button-bookmark-listing"
                >
                  <Bookmark className={`h-4 w-4 ${listing.isSaved ? "fill-primary text-primary" : ""}`} />
                  {listing.isSaved ? "Saved" : "Save for Later"}
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Share This Listing</CardTitle>
              <CardDescription>Copy pre-built messages for different platforms</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => {
                  const listingUrl = `${window.location.origin}/marketplace/${listing.id}`;
                  const price = (listing.price / 100).toFixed(0);
                  const message = `[${LISTING_TYPE_LABELS[listing.type]}] ${listing.title} - $${price} | ${listing.format} | ${listing.teamCount} teams | ${listing.platform}\n\n${listing.description || ""}\n\nClaim your spot: ${listingUrl}`;
                  navigator.clipboard.writeText(message);
                  toast({ title: "Message copied!", description: "Paste it in Reddit" });
                }}
                data-testid="button-share-reddit"
              >
                <Globe className="mr-2 h-4 w-4" />
                Reddit
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => {
                  const listingUrl = `${window.location.origin}/marketplace/${listing.id}`;
                  const price = (listing.price / 100).toFixed(0);
                  const message = `Looking for owners! ${listing.title} - $${price}\n${listing.description || ""}\nJoin here: ${listingUrl}`;
                  navigator.clipboard.writeText(message);
                  toast({ title: "Message copied!", description: "Paste it in Discord" });
                }}
                data-testid="button-share-discord"
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                Discord
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => {
                  const listingUrl = `${window.location.origin}/marketplace/${listing.id}`;
                  const price = (listing.price / 100).toFixed(0);
                  const message = `Hey! I have a spot available in my league: ${listing.title} ($${price}). Check it out: ${listingUrl}`;
                  navigator.clipboard.writeText(message);
                  toast({ title: "Message copied!", description: "Paste it in Sleeper" });
                }}
                data-testid="button-share-sleeper"
              >
                <Send className="mr-2 h-4 w-4" />
                Sleeper / General
              </Button>
              <Separator />
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/marketplace/${listing.id}`);
                  toast({
                    title: "Link copied!",
                    description: "Share this link with potential league members.",
                  });
                }}
                data-testid="button-copy-link"
              >
                <Copy className="mr-2 h-4 w-4" />
                Copy Link
              </Button>
              {typeof navigator !== "undefined" && !!navigator.share && (
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={async () => {
                    const listingUrl = `${window.location.origin}/marketplace/${listing.id}`;
                    try {
                      await navigator.share({
                        title: listing.title,
                        text: `Check out this fantasy league: ${listing.title} - ${listing.teamCount}-team ${listing.format} ${listing.sport.toUpperCase()} league. Buy-in: ${formatPrice(listing.buyIn)}.`,
                        url: listingUrl,
                      });
                    } catch (err: any) {
                      if (err?.name !== "AbortError") {
                        navigator.clipboard.writeText(listingUrl);
                        toast({
                          title: "Link copied!",
                          description: "Share this link with potential league members.",
                        });
                      }
                    }
                  }}
                  data-testid="button-share-native"
                >
                  <Share2 className="mr-2 h-4 w-4" />
                  Share
                </Button>
              )}
            </CardContent>
          </Card>

          {listing.trustSignals && (
            <Card data-testid="card-trust-signals">
              <CardHeader>
                <CardTitle className="text-lg">League Trust Signals</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {listing.trustSignals.commissionerName && (
                  <div className="flex items-center gap-2 text-sm">
                    <Crown className="h-4 w-4 text-muted-foreground" />
                    <span>{listing.trustSignals.commissionerName}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span>{listing.trustSignals.memberCount} members</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <span>{listing.trustSignals.collectionRate}% payment rate</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{listing.trustSignals.season}</span>
                </div>
                {listing.trustSignals.collectionRate >= 80 && (
                  <Badge className="bg-green-500/10 text-green-600 dark:text-green-400">
                    <CheckCircle className="mr-1 h-3 w-3" />
                    Trusted League
                  </Badge>
                )}
              </CardContent>
            </Card>
          )}

          <Card data-testid="card-contact-commissioner">
            <CardHeader>
              <CardTitle className="text-lg">Have a question about this league?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {listing.trustSignals?.sleeperLeagueId && (
                <a
                  href={`https://sleeper.com/leagues/${listing.trustSignals.sleeperLeagueId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    data-testid="button-open-sleeper-league"
                  >
                    <ExternalLink className="h-4 w-4" />
                    View League on Sleeper
                  </Button>
                </a>
              )}
              {listing.trustSignals?.commissionerSleeperId && (
                <a
                  href={`https://sleeper.com/user/${listing.trustSignals.commissionerSleeperId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    data-testid="button-contact-sleeper"
                  >
                    <Send className="h-4 w-4" />
                    Contact Commissioner on Sleeper
                  </Button>
                </a>
              )}
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={() => {
                  const message = `Hi! I saw your listing '${listing.title}' on the LeaguePay marketplace and had a few questions about the league. [Your question here]`;
                  navigator.clipboard.writeText(message);
                  toast({
                    title: "Message copied!",
                    description: "Paste this message to send to the commissioner.",
                  });
                }}
                data-testid="button-message-commissioner"
              >
                <MessageCircle className="h-4 w-4" />
                Copy Message Template
              </Button>
              <p className="text-xs text-muted-foreground">
                {listing.trustSignals?.sleeperLeagueId
                  ? "Open the league on Sleeper to message the commissioner directly"
                  : "Copy this message and send it to the commissioner on Sleeper or your league's group chat"}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-4 flex justify-center">
        <button
          onClick={() => setReportDialogOpen(true)}
          className="text-xs text-muted-foreground hover:text-destructive transition-colors flex items-center gap-1"
          data-testid="button-report-listing"
        >
          <Flag className="w-3 h-3" />
          Report this listing
        </button>
      </div>

      <Dialog open={reportDialogOpen} onOpenChange={(open) => { setReportDialogOpen(open); if (!open) setReportSubmitted(false); }}>
        <DialogContent data-testid="dialog-report-listing">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-destructive" />
              Report Listing
            </DialogTitle>
            <DialogDescription>
              Help us keep the marketplace safe. Reports are reviewed by our team within 24 hours.
            </DialogDescription>
          </DialogHeader>
          {reportSubmitted ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
              <p className="font-medium">Report submitted</p>
              <p className="text-sm text-muted-foreground">Thank you — we'll review this listing shortly.</p>
            </div>
          ) : (
            <>
              <div className="space-y-3 py-2">
                <Label htmlFor="report-reason">Why are you reporting this listing?</Label>
                <Textarea
                  id="report-reason"
                  placeholder="e.g. Suspicious pricing, misleading description, suspected scam..."
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  rows={4}
                  data-testid="textarea-report-reason"
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setReportDialogOpen(false)} data-testid="button-cancel-report">Cancel</Button>
                <Button
                  variant="destructive"
                  disabled={!reportReason.trim() || reportMutation.isPending || !user}
                  onClick={() => reportMutation.mutate()}
                  data-testid="button-submit-report"
                >
                  {reportMutation.isPending ? "Submitting..." : "Submit Report"}
                </Button>
              </DialogFooter>
              {!user && (
                <p className="text-xs text-muted-foreground text-center">
                  You must be signed in to submit a report.{" "}
                  <Link href="/auth" className="text-primary hover:underline">Sign in</Link>
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {similarListings && similarListings.length > 0 && (
        <div className="mt-8" data-testid="section-similar-leagues">
          <h2 className="text-xl font-semibold mb-4">Similar Leagues</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {similarListings.slice(0, 3).map((similar) => (
              <Link
                key={similar.id}
                href={`/marketplace/${similar.id}`}
                className="block"
                data-testid={`link-similar-${similar.id}`}
              >
                <Card
                  className="hover-elevate cursor-pointer h-full"
                  data-testid={`card-similar-${similar.id}`}
                >
                  <CardContent className="pt-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <Badge>{LISTING_TYPE_LABELS[similar.type]}</Badge>
                      <span className="font-bold text-lg" data-testid={`text-price-${similar.id}`}>
                        {similar.type === "team_sale" || similar.type === "orphan"
                          ? formatPrice(similar.price)
                          : `${formatPrice(similar.price)}/yr`}
                      </span>
                    </div>
                    <h3 className="font-semibold text-sm line-clamp-2" data-testid={`text-title-${similar.id}`}>{similar.title}</h3>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary" className="text-xs" data-testid={`text-sport-${similar.id}`}>{similar.sport.toUpperCase()}</Badge>
                      <Badge variant="secondary" className="text-xs" data-testid={`text-format-${similar.id}`}>{similar.format}</Badge>
                      <Badge variant="secondary" className="text-xs">{similar.teamCount} teams</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span data-testid={`text-buyin-${similar.id}`}>
                        <DollarSign className="inline h-3 w-3" />
                        Buy-in: {formatPrice(similar.buyIn)}
                      </span>
                      <span data-testid={`text-spots-${similar.id}`}>
                        {similar.spotsAvailable} spot{similar.spotsAvailable !== 1 ? "s" : ""} available
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 mb-4">
        <Button 
          variant="outline" 
          onClick={() => navigate("/marketplace")}
          data-testid="button-back-bottom"
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Marketplace
        </Button>
      </div>
    </div>
    </div>
  );
}

function ListingPendingClaimCard({ claim, onApprove, onDeny, onExtendDeadline, isApproving, isDenying, isExtending }: {
  claim: any;
  onApprove: (claimId: string, deadlineHours: number, sleeperInviteLink: string) => void;
  onDeny: (claimId: string) => void;
  onExtendDeadline?: (claimId: string, deadlineHours: number) => void;
  isApproving: boolean;
  isDenying: boolean;
  isExtending?: boolean;
}) {
  const [deadlineHours, setDeadlineHours] = useState("24");
  const [inviteLink, setInviteLink] = useState("");

  const buyerName = claim.claimUser?.firstName || claim.claimUser?.lastName
    ? `${claim.claimUser.firstName || ""} ${claim.claimUser.lastName || ""}`.trim()
    : "Anonymous Buyer";

  return (
    <Card data-testid={`card-claim-${claim.id}`}>
      <CardContent className="pt-4 space-y-3">
        <div>
          <p className="font-semibold">{buyerName}</p>
          {claim.claimUser?.email && (
            <p className="text-sm text-muted-foreground">{claim.claimUser.email}</p>
          )}
        </div>
        <div className="rounded-lg bg-muted/50 p-3 space-y-1">
          <p className="text-sm">Member of {claim.claimUser?.leagueCount ?? 0} leagues</p>
          <p className="text-sm">Account age: {claim.claimUser?.accountAge ?? 0} days</p>
          <div className="flex flex-wrap gap-1 mt-1">
            {(claim.claimUser?.leagueCount ?? 0) >= 3 && (
              <Badge className="bg-green-500/10 text-green-600 dark:text-green-400">
                <CheckCircle className="mr-1 h-3 w-3" />
                Experienced
              </Badge>
            )}
            {(claim.claimUser?.accountAge ?? 0) < 7 && (
              <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="mr-1 h-3 w-3" />
                New Account
              </Badge>
            )}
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
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Amount</span>
          <span className="font-semibold">${(claim.amount / 100).toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Applied</span>
          <span>{claim.createdAt ? formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true }) : "Unknown"}</span>
        </div>
        {claim.status === "pending_approval" && (
          <div className="space-y-3 border-t pt-3">
            <div>
              <Label className="text-xs text-muted-foreground">Sleeper invite link (required)</Label>
              <Input
                placeholder="https://sleeper.com/i/..."
                className={`h-8 text-sm mt-1 ${!inviteLink.trim() ? "border-amber-500/50" : ""}`}
                value={inviteLink}
                onChange={(e) => setInviteLink(e.target.value)}
                data-testid={`input-invite-link-${claim.id}`}
                required
              />
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground whitespace-nowrap">Payment deadline:</Label>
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
            <div className="flex gap-2">
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                onClick={() => onApprove(claim.id, parseInt(deadlineHours), inviteLink.trim())}
                disabled={isApproving || isDenying || !inviteLink.trim()}
                data-testid={`button-approve-${claim.id}`}
              >
                <CheckCircle2 className="w-3 h-3 mr-1" />
                Approve
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onClick={() => onDeny(claim.id)}
                disabled={isApproving || isDenying}
                data-testid={`button-deny-${claim.id}`}
              >
                <X className="w-3 h-3 mr-1" />
                Deny
              </Button>
            </div>
          </div>
        )}
        {(claim.status === "payment_expired" || claim.status === "approved_pending_payment") && onExtendDeadline && (
          <div className="space-y-3 border-t pt-3">
            {claim.status === "payment_expired" ? (
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
                <span className="text-sm font-medium">Payment deadline expired</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span className="text-sm">Awaiting payment</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground whitespace-nowrap">New deadline:</Label>
              <Select value={deadlineHours} onValueChange={setDeadlineHours}>
                <SelectTrigger className="h-8 w-[140px]" data-testid={`select-extend-deadline-${claim.id}`}>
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
            <Button
              className="w-full"
              onClick={() => onExtendDeadline(claim.id, parseInt(deadlineHours))}
              disabled={isExtending}
              data-testid={`button-extend-deadline-${claim.id}`}
            >
              <Clock className="w-3 h-3 mr-1" />
              Extend Deadline
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface ReputationData {
  score: number;
  badge: string;
  accountAgeDays: number;
  completedPayments: number;
  leaguesJoined: number;
}

function ApplicantReputationCell({ userId }: { userId: string }) {
  const { data, isLoading } = useQuery<ReputationData>({
    queryKey: ["/api/users", userId, "reputation"],
    queryFn: async () => {
      const res = await fetch(`/api/users/${userId}/reputation`);
      if (!res.ok) return { score: 0, badge: "New", accountAgeDays: 0, completedPayments: 0, leaguesJoined: 0 };
      return res.json();
    },
    enabled: !!userId,
  });

  if (isLoading) {
    return (
      <>
        <TableCell><Skeleton className="h-5 w-16" /></TableCell>
        <TableCell><Skeleton className="h-5 w-12" /></TableCell>
        <TableCell><Skeleton className="h-5 w-8" /></TableCell>
      </>
    );
  }

  const badgeColorMap: Record<string, string> = {
    New: "bg-muted text-muted-foreground",
    Active: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    Verified: "bg-green-500/10 text-green-600 dark:text-green-400",
    Trusted: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  };

  const badge = data?.badge || "New";

  return (
    <>
      <TableCell data-testid={`text-reputation-badge-${userId}`}>
        <Badge className={badgeColorMap[badge] || badgeColorMap.New}>
          {badge === "Trusted" && <Shield className="mr-1 h-3 w-3" />}
          {badge === "Verified" && <CheckCircle className="mr-1 h-3 w-3" />}
          {badge}
        </Badge>
      </TableCell>
      <TableCell data-testid={`text-account-age-${userId}`}>
        {data?.accountAgeDays ?? 0}d
      </TableCell>
      <TableCell data-testid={`text-completed-payments-${userId}`}>
        {data?.completedPayments ?? 0}
      </TableCell>
    </>
  );
}

function ApplicantComparisonTable({ claims }: { claims: PendingClaimWithDetails[] }) {
  return (
    <Card data-testid="section-applicant-comparison">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Users className="h-4 w-4" />
          Applicant Comparison ({claims.length})
        </CardTitle>
        <CardDescription>Compare all applicants side by side</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table data-testid="table-applicant-comparison">
            <TableHeader>
              <TableRow>
                <TableHead>Applicant</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Applied</TableHead>
                <TableHead>Reputation</TableHead>
                <TableHead>Account Age</TableHead>
                <TableHead>Payments</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {claims.map((claim) => {
                const name = claim.claimUser?.firstName || claim.claimUser?.lastName
                  ? `${claim.claimUser.firstName || ""} ${claim.claimUser.lastName || ""}`.trim()
                  : "Anonymous";
                return (
                  <TableRow key={claim.id} data-testid={`row-applicant-${claim.id}`}>
                    <TableCell data-testid={`text-applicant-name-${claim.id}`}>
                      <span className="font-medium">{name}</span>
                    </TableCell>
                    <TableCell data-testid={`text-applicant-message-${claim.id}`}>
                      <span className="text-sm text-muted-foreground line-clamp-2 max-w-[200px]">
                        {claim.applicationMessage || "No message"}
                      </span>
                    </TableCell>
                    <TableCell data-testid={`text-applicant-date-${claim.id}`}>
                      <span className="text-sm whitespace-nowrap">
                        {claim.createdAt
                          ? formatDistanceToNow(new Date(claim.createdAt), { addSuffix: true })
                          : "Unknown"}
                      </span>
                    </TableCell>
                    <ApplicantReputationCell userId={claim.userId} />
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
