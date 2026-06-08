import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, Link, useSearch, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { 
  Trophy, ArrowLeft, DollarSign, Users, Clock, Check, X, Info, 
  Copy, Share2, ExternalLink, Calendar, Award, Loader2, LogOut,
  Crown, Plus, History, FileText, AlertTriangle, UserX, UserPlus,
  Settings, Shield, Vote, ScrollText, Trash2, ArrowRightLeft, Target, ChevronRight, Dice6, Lock, RefreshCw,
  MessageCircle, Pin, TrendingUp, Store, Bell, Mail, Download, RotateCcw,
  CheckCircle, AlertCircle, CreditCard, Sparkles
} from "lucide-react";
import logoIcon from "@/assets/images/logo-icon.png";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { format, formatDistanceToNow, isPast } from "date-fns";
import { PayoutBreakdownDisplay } from "@/components/payout-breakdown";
import { EmpirePotTracker, EmperorWatchBadge, EmpirePotBadge } from "@/components/empire-pot-tracker";
import { WeeklyChallenges } from "@/components/weekly-challenges";
import { MyActiveBets } from "@/components/my-active-bets";
import { SideBetLeaderboard } from "@/components/side-bet-leaderboard";
import { CommissionerSideBetSummary } from "@/components/commissioner-side-bet-summary";
import { ChampionshipSplit } from "@/components/championship-split";
import { CommissionerReputationCard, type CommissionerProfile } from "@/components/commissioner-reputation";
import type { League, Member, LeagueSeason } from "@shared/schema";
import { LeagueRecords } from "@/components/league-records";
import { ReputationBadge } from "@/components/reputation-score";
import { PaymentCollectionHub } from "@/components/payment-collection-hub";
import { useCurrency } from "@/hooks/use-currency";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CopyPaymentLink } from "@/components/copy-payment-link";
import { SmartReminders } from "@/components/smart-reminders";
import { BulkActions } from "@/components/bulk-actions";
import { FeatureTooltip, FEATURE_TOOLTIPS } from "@/components/feature-tooltip";

interface MemberWithSeasonPayments extends Member {
  paidThroughYear?: number | null;
  paidYears?: string[];
  unpaidYears?: string[];
}

interface LeagueWithMembers extends League {
  members: MemberWithSeasonPayments[];
  paidCount: number;
  totalMembers: number;
  isCommissioner: boolean;
}

interface PendingMember {
  id: string;
  leagueId: string;
  sleeperUsername: string;
  email: string;
  displayName: string;
  status: string;
  amountPaidCents: number;
  yearsPaid: number;
  createdAt: string;
}

const addSeasonSchema = z.object({
  year: z.string().min(4, "Year is required"),
  buyIn: z.number().min(1, "Buy-in must be at least $1"),
});

function VoteActions({ proposalId, voteMutation }: { proposalId: string; voteMutation: any }) {
  const [showDenyForm, setShowDenyForm] = useState(false);
  const [counterProposal, setCounterProposal] = useState("");

  if (showDenyForm) {
    return (
      <div className="space-y-2" data-testid={`deny-form-${proposalId}`}>
        <Textarea
          placeholder="Suggest alternative payout split (optional)"
          value={counterProposal}
          onChange={(e) => setCounterProposal(e.target.value)}
          className="text-sm"
          rows={3}
          data-testid={`textarea-counter-proposal-${proposalId}`}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => {
              setShowDenyForm(false);
              setCounterProposal("");
            }}
            data-testid={`button-cancel-deny-${proposalId}`}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1 text-destructive hover:text-destructive"
            disabled={voteMutation.isPending}
            onClick={() => voteMutation.mutate({ proposalId, vote: "deny", reason: counterProposal || undefined })}
            data-testid={`button-confirm-deny-${proposalId}`}
          >
            <X className="w-3 h-3" />
            Submit Deny
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant="outline"
        className="flex-1 gap-1"
        disabled={voteMutation.isPending}
        onClick={() => voteMutation.mutate({ proposalId, vote: "approve" })}
        data-testid={`button-vote-approve-${proposalId}`}
      >
        <Check className="w-3 h-3" />
        Approve
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="flex-1 gap-1 text-destructive hover:text-destructive"
        disabled={voteMutation.isPending}
        onClick={() => setShowDenyForm(true)}
        data-testid={`button-vote-deny-${proposalId}`}
      >
        <X className="w-3 h-3" />
        Deny
      </Button>
    </div>
  );
}

export default function LeagueDetail() {
  const [, params] = useRoute("/leagues/:id");
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const { formatWithConversion, userCurrency } = useCurrency();
  const leagueId = params?.id;

  const { data: league, isLoading } = useQuery<LeagueWithMembers>({
    queryKey: ["/api/leagues", leagueId],
    enabled: !!leagueId,
  });
  usePageMeta({
    title: league?.name ? `${league.name} | LeaguePay` : "League Details | LeaguePay",
    description: "Manage your fantasy league, track member payments, and configure payouts.",
  });

  const [addSeasonOpen, setAddSeasonOpen] = useState(false);
  const [orphanDialogOpen, setOrphanDialogOpen] = useState(false);
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [newOwnerName, setNewOwnerName] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [coCommissionerDialogOpen, setCoCommissionerDialogOpen] = useState(false);
  const [newCoCommissionerName, setNewCoCommissionerName] = useState("");
  const [auditLogOpen, setAuditLogOpen] = useState(false);
  const [proposalDialogOpen, setProposalDialogOpen] = useState(false);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [transferReason, setTransferReason] = useState("");
  const [proposalPayouts, setProposalPayouts] = useState<{place: number; memberId: string; amount: number}[]>([
    { place: 1, memberId: "", amount: 0 },
    { place: 2, memberId: "", amount: 0 },
    { place: 3, memberId: "", amount: 0 },
  ]);
  const [proposalNotes, setProposalNotes] = useState("");
  const [dynastyPrizesOpen, setDynastyPrizesOpen] = useState(false);
  const [dynastyPrizesConfig, setDynastyPrizesConfig] = useState({
    weeklyHighScorer: { enabled: false, amount: 25 },
    mostPointsScored: { enabled: false, amount: 50 },
    bestRecord: { enabled: false, amount: 50 },
    playoffWinner: { enabled: false, amount: 0 },
    toiletBowlWinner: { enabled: false, amount: 25 },
    playoffAppearance: { enabled: false, amount: 10 },
    playoffWin: { enabled: false, amount: 25 },
    championshipRunnerUp: { enabled: false, amount: 50 },
  });
  const [addWeeklyWinnerOpen, setAddWeeklyWinnerOpen] = useState(false);
  const [weeklyWinnerData, setWeeklyWinnerData] = useState({ week: 1, memberId: "", points: 0 });
  const [addSeasonAwardOpen, setAddSeasonAwardOpen] = useState(false);
  const [seasonAwardData, setSeasonAwardData] = useState({ awardType: "most_points_scored", memberId: "", statValue: "" });
  const [tradeSettingsOpen, setTradeSettingsOpen] = useState(false);
  const [tradeSettings, setTradeSettings] = useState({
    allowFuturePickTrades: false,
    tradePaymentDeadlineDays: 3,
    tradeReminderSchedule: [1, 2],
  });
  const [addTradeOpen, setAddTradeOpen] = useState(false);
  const [newTradeData, setNewTradeData] = useState({
    seasonYear: String(new Date().getFullYear() + 1),
    fromMemberId: "",
    toMemberId: "",
    round: 1,
    notes: "",
  });
  const searchString = useSearch();
  const [, setLocation] = useLocation();
  const urlTab = new URLSearchParams(searchString).get("tab");
  const isJustCreated = new URLSearchParams(searchString).get("created") === "true";
  const validTabs = ["overview", "payments", "bets", "history", "settings"];
  const [activeTab, setActiveTabState] = useState(validTabs.includes(urlTab || "") ? urlTab! : "overview");
  const [showCreatedBanner, setShowCreatedBanner] = useState(isJustCreated);
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    const base = window.location.pathname;
    setLocation(`${base}?tab=${tab}`);
  };
  const [memberFilter, setMemberFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [memberSearch, setMemberSearch] = useState("");
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [messageCopied, setMessageCopied] = useState(false);
  const [confirmRemoveCoCommissioner, setConfirmRemoveCoCommissioner] = useState<{ id: string; name: string } | null>(null);
  const [confirmTransferTo, setConfirmTransferTo] = useState<{ id: string; userId: string; name: string } | null>(null);
  const [confirmOrphanMember, setConfirmOrphanMember] = useState(false);
  const [reminderFrequency, setReminderFrequency] = useState<string>("none");
  const [reminderDeadline, setReminderDeadline] = useState<string>("");
  const [reminderMessage, setReminderMessage] = useState<string>("");
  const [announcementDialogOpen, setAnnouncementDialogOpen] = useState(false);
  const [announcementMessage, setAnnouncementMessage] = useState("");

  const { data: seasons } = useQuery<LeagueSeason[]>({
    queryKey: ["/api/leagues", leagueId, "seasons"],
    enabled: !!leagueId && league?.leagueType === "dynasty",
  });

  const { data: orphanData } = useQuery<{ orphanMembers: Member[] }>({
    queryKey: ["/api/leagues", leagueId, "orphans"],
    enabled: !!leagueId && league?.isCommissioner && league?.leagueType === "dynasty",
  });

  const { data: auditLogs } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "audit-log"],
    enabled: !!leagueId && league?.isCommissioner && auditLogOpen,
  });

  const { data: memberActivityLog } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "audit-log"],
    enabled: !!leagueId && activeTab === "history",
  });

  const { data: payoutProposals } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "payout-proposals"],
    enabled: !!leagueId && !!league,
  });

  const { data: weeklyWinners } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "weekly-winners"],
    enabled: !!leagueId && league?.leagueType === "dynasty",
  });

  const { data: seasonAwards } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "season-awards"],
    enabled: !!leagueId && league?.leagueType === "dynasty",
  });

  const [dynastyStatsOpen, setDynastyStatsOpen] = useState(false);

  const { data: trades } = useQuery<any[]>({
    queryKey: ["/api/leagues", leagueId, "trades"],
    enabled: !!leagueId && league?.leagueType === "dynasty" && !!league?.isCommissioner,
  });

  const { data: dynastyStats } = useQuery<{
    leaderboard: { memberId: string; memberName: string; avatarUrl: string | null; totalWinnings: number; championships: number; weeklyWins: number; awards: string[] }[];
    dynastyChampions: { memberId: string; memberName: string; avatarUrl: string | null; championships: number }[];
    historicalPayouts: { seasonId: string; year: string; status: string; championName: string | null; championId: string | null; totalPot: number; weeklyWinnerCount: number; weeklyWinnerTotal: number; awards: { type: string; memberName: string; amount: number; statValue: string }[] }[];
    totalSeasons: number;
    foundedYear: number | null;
  }>({
    queryKey: ["/api/leagues", leagueId, "dynasty-stats"],
    enabled: !!leagueId && league?.leagueType === "dynasty" && dynastyStatsOpen,
  });

  const { data: commissionerProfile } = useQuery<CommissionerProfile>({
    queryKey: ["/api/leagues", leagueId, "commissioner-profile"],
    enabled: !!leagueId && !!league,
  });

  const { data: pendingMembers } = useQuery<PendingMember[]>({
    queryKey: ["/api/leagues", leagueId, "pending-members"],
    enabled: !!leagueId && !!league?.isCommissioner,
  });

  const [refundingPendingId, setRefundingPendingId] = useState<string | null>(null);

  const refundPendingMutation = useMutation({
    mutationFn: async ({ pendingId, reason }: { pendingId: string; reason?: string }) => {
      setRefundingPendingId(pendingId);
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/pending-members/${pendingId}/refund`, { reason });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "pending-members"] });
      toast({
        title: "Refund Processed",
        description: "The pending member's payment has been refunded.",
      });
      setRefundingPendingId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Refund Failed",
        description: error.message,
        variant: "destructive",
      });
      setRefundingPendingId(null);
    },
  });

  const markOrphanMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${memberId}/orphan`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "orphans"] });
      toast({
        title: "Team Marked as Orphan",
        description: "The team has been marked as orphan and funds are held in escrow.",
      });
      setOrphanDialogOpen(false);
      setSelectedMember(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Mark Orphan",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const claimOrphanMutation = useMutation({
    mutationFn: async ({ memberId, newOwnerName }: { memberId: string; newOwnerName: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${memberId}/claim`, { newOwnerName });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "orphans"] });
      toast({
        title: "Team Claimed",
        description: "The orphan team has been transferred to the new owner with prepaid years.",
      });
      setClaimDialogOpen(false);
      setSelectedMember(null);
      setNewOwnerName("");
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Claim Team",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (settings: { payoutApprovalMode?: string; votingDeadlineDays?: number; fundsLockDate?: string | null; seasonEndDate?: string | null }) => {
      const res = await apiRequest("PATCH", `/api/leagues/${leagueId}/settings`, settings);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      toast({
        title: "Settings Updated",
        description: "League settings have been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Settings",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addCoCommissionerMutation = useMutation({
    mutationFn: async ({ memberId, memberName }: { memberId: string; memberName: string }) => {
      const member = league?.members.find(m => m.id === memberId);
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/co-commissioners`, { 
        coCommissionerId: member?.userId || memberId,
        coCommissionerName: memberName,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Co-Commissioner Added",
        description: "Member has been promoted to co-commissioner.",
      });
      setCoCommissionerDialogOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Co-Commissioner",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const removeCoCommissionerMutation = useMutation({
    mutationFn: async (coCommissionerId: string) => {
      const res = await apiRequest("DELETE", `/api/leagues/${leagueId}/co-commissioners/${coCommissionerId}`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Co-Commissioner Removed",
        description: "Co-commissioner privileges have been revoked.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Remove Co-Commissioner",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const createProposalMutation = useMutation({
    mutationFn: async (data: { payouts: any[]; notes?: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/payout-proposals`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "payout-proposals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Payout Proposal Created",
        description: league?.payoutApprovalMode === "majority_vote" 
          ? "Members can now vote on this proposal." 
          : "Awaiting commissioner approval.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Create Proposal",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const voteMutation = useMutation({
    mutationFn: async ({ proposalId, vote, reason }: { proposalId: string; vote: string; reason?: string }) => {
      const res = await apiRequest("POST", `/api/payout-proposals/${proposalId}/vote`, { vote, reason });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "payout-proposals"] });
      toast({
        title: "Vote Recorded",
        description: "Your vote has been submitted.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Vote",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const commissionerApproveMutation = useMutation({
    mutationFn: async (proposalId: string) => {
      const res = await apiRequest("POST", `/api/payout-proposals/${proposalId}/commissioner-approve`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "payout-proposals"] });
      toast({
        title: "Payout Approved",
        description: "Winnings have been credited to members' wallets.",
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

  const addSeasonForm = useForm<z.infer<typeof addSeasonSchema>>({
    resolver: zodResolver(addSeasonSchema),
    defaultValues: {
      year: String(new Date().getFullYear() + 1),
      buyIn: league?.buyIn || 100,
    },
  });

  const addSeasonMutation = useMutation({
    mutationFn: async (data: z.infer<typeof addSeasonSchema>) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/seasons`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "seasons"] });
      toast({
        title: "Season Added",
        description: "New season has been created successfully",
      });
      setAddSeasonOpen(false);
      addSeasonForm.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Season",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const transferCommissionerMutation = useMutation({
    mutationFn: async ({ newCommissionerId, newCommissionerName, reason }: { newCommissionerId: string; newCommissionerName: string; reason?: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/transfer-commissioner`, {
        newCommissionerId,
        newCommissionerName,
        reason,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      toast({
        title: "Commissioner Transferred",
        description: "League ownership has been transferred successfully",
      });
      setTransferDialogOpen(false);
      setTransferReason("");
    },
    onError: (error: Error) => {
      toast({
        title: "Transfer Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const sendAnnouncementMutation = useMutation({
    mutationFn: async (message: string) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/announce`, { message });
      return res.json();
    },
    onSuccess: (data: { sent: number }) => {
      toast({
        title: "Announcement Sent",
        description: `Announcement sent to ${data.sent} members`,
      });
      setAnnouncementDialogOpen(false);
      setAnnouncementMessage("");
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Send Announcement",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateDynastyPrizesMutation = useMutation({
    mutationFn: async (dynastyPrizes: any) => {
      const res = await apiRequest("PATCH", `/api/leagues/${leagueId}/dynasty-prizes`, { dynastyPrizes });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Dynasty Prizes Updated",
        description: "Prize configuration has been saved.",
      });
      setDynastyPrizesOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Prizes",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addWeeklyWinnerMutation = useMutation({
    mutationFn: async (data: { week: number; memberId: string; memberName: string; points: number; amount: number }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/weekly-winners`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "weekly-winners"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Weekly Winner Added",
        description: "The weekly high scorer has been recorded.",
      });
      setAddWeeklyWinnerOpen(false);
      setWeeklyWinnerData({ week: 1, memberId: "", points: 0 });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Winner",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addSeasonAwardMutation = useMutation({
    mutationFn: async (data: { awardType: string; memberId: string; memberName: string; statValue: string; amount: number }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/season-awards`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "season-awards"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Season Award Added",
        description: "The award has been recorded.",
      });
      setAddSeasonAwardOpen(false);
      setSeasonAwardData({ awardType: "most_points_scored", memberId: "", statValue: "" });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Award",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateTradeSettingsMutation = useMutation({
    mutationFn: async (settings: { allowFuturePickTrades?: boolean; tradePaymentDeadlineDays?: number; tradeReminderSchedule?: number[] }) => {
      const res = await apiRequest("PUT", `/api/leagues/${leagueId}/trade-settings`, settings);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      setTradeSettings({
        allowFuturePickTrades: data.allowFuturePickTrades,
        tradePaymentDeadlineDays: data.tradePaymentDeadlineDays,
        tradeReminderSchedule: data.tradeReminderSchedule || [1, 2],
      });
      toast({
        title: "Trade Settings Updated",
        description: "Draft pick trade settings have been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Settings",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addTradeMutation = useMutation({
    mutationFn: async (data: { seasonYear: string; fromMemberId: string; toMemberId: string; pickDetails: { round: number }; notes?: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/trades`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Trade Recorded",
        description: "The draft pick trade has been added. If payment is required, the member will be notified.",
      });
      setAddTradeOpen(false);
      setNewTradeData({
        seasonYear: String(new Date().getFullYear() + 1),
        fromMemberId: "",
        toMemberId: "",
        round: 1,
        notes: "",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Trade",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resolveTradeMutation = useMutation({
    mutationFn: async ({ tradeId, action, reason }: { tradeId: string; action: "approve" | "deny" | "reverse"; reason?: string }) => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/trades/${tradeId}/resolve`, { action, reason });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId, "audit-log"] });
      toast({
        title: "Trade Updated",
        description: "The trade status has been updated.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Trade",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateReminderSettingsMutation = useMutation({
    mutationFn: async (data: { reminderFrequencyDays?: number | null; collectionDeadline?: string | null; reminderMessageTemplate?: string | null }) => {
      const res = await apiRequest("PATCH", `/api/leagues/${leagueId}/reminder-settings`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      toast({
        title: "Reminder Settings Updated",
        description: "Payment reminder settings have been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Reminder Settings",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const syncRostersMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/sync-rosters`);
      return res.json();
    },
    onSuccess: (data: { added: number; total: number }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      toast({
        title: data.added > 0 ? "Rosters Synced" : "Rosters Up to Date",
        description: data.added > 0
          ? `${data.added} new member${data.added > 1 ? "s" : ""} added (${data.total} total)`
          : "Rosters already up to date",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (league) {
      setReminderFrequency(league.reminderFrequencyDays ? String(league.reminderFrequencyDays) : "none");
      setReminderDeadline(league.collectionDeadline ? new Date(league.collectionDeadline).toISOString().split('T')[0] : "");
      setReminderMessage((league as any).reminderMessageTemplate || "");
    }
  }, [league]);

  if (isLoading) {
    return <LeagueDetailSkeleton />;
  }

  if (!league) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md mx-auto text-center p-8">
          <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">League Not Found</h2>
          <p className="text-muted-foreground mb-6">
            This league doesn't exist or you don't have access.
          </p>
          <Link href="/">
            <Button>Go to Dashboard</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const paymentProgress = league.totalMembers > 0 
    ? (league.paidCount / league.totalMembers) * 100 
    : 0;

  const totalPot = league.paidCount * league.buyIn;
  const draftDate = league.draftDate ? new Date(league.draftDate) : null;
  const draftPassed = draftDate ? isPast(draftDate) : false;
  const currentMember = user?.id ? league.members.find(m => m.userId === user.id) : null;
  const fundsAreLocked = league.fundsLockDate && league.seasonEndDate && 
    new Date() >= new Date(league.fundsLockDate) && 
    new Date() < new Date(league.seasonEndDate);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/">
              <div className="flex items-center gap-2 cursor-pointer">
                <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
            </Link>
            
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => logout()}
                data-testid="button-logout"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Breadcrumbs 
          items={[{ label: league.name }]} 
          className="mb-4"
        />

        {showCreatedBanner && (
          <div className="mb-6 rounded-xl border border-primary/30 bg-primary/5 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-4" data-testid="banner-league-created">
            <div className="flex items-center gap-3 flex-1">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-primary">Your league is live! 🎉</p>
                <p className="text-sm text-muted-foreground">Share the payment link with your members to start collecting dues.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
                onClick={() => {
                  const link = `${window.location.origin}/pay/${leagueId}`;
                  navigator.clipboard.writeText(link).then(() => toast({ title: "Payment link copied!", description: "Share this with your members to collect dues." }));
                }}
                data-testid="button-copy-payment-link-banner"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Payment Link
              </Button>
              <button
                onClick={() => setShowCreatedBanner(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded"
                data-testid="button-dismiss-created-banner"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    {league.avatarUrl ? (
                      <img 
                        src={league.avatarUrl} 
                        alt={league.name}
                        className="w-16 h-16 rounded-lg object-cover"
                      />
                    ) : (
                      <Trophy className="w-8 h-8 text-primary" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-2xl" data-testid="text-league-name">
                        {league.name}
                      </CardTitle>
                      {league.leagueType === "dynasty" && (
                        <div className="flex items-center gap-1">
                          <Badge className="bg-gradient-to-r from-amber-500 to-yellow-500 text-white gap-1">
                            <Crown className="w-3 h-3" />
                            Dynasty
                          </Badge>
                          <FeatureTooltip {...FEATURE_TOOLTIPS.dynastyLeague} />
                        </div>
                      )}
                      {league.isEmpireLeague && (
                        <div className="flex items-center gap-1">
                          <EmpirePotBadge league={league} />
                          <FeatureTooltip {...FEATURE_TOOLTIPS.empireLeague} />
                        </div>
                      )}
                      {league.isEmpireLeague && <EmperorWatchBadge league={league} />}
                      <Badge variant="outline" className="capitalize">
                        {league.status}
                      </Badge>
                      {league.isCommissioner && (
                        <Badge className="bg-accent">Commissioner</Badge>
                      )}
                      {fundsAreLocked && (
                        <Badge variant="destructive" className="gap-1" data-testid="badge-funds-locked">
                          <Lock className="w-3 h-3" />
                          Funds Locked
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="mt-2 flex items-center gap-4 flex-wrap">
                      <span className="flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        {formatWithConversion(league.buyIn * 100, league.currency || "USD")}/year buy-in
                      </span>
                      {league.leagueType === "dynasty" && league.requiredYearsUpfront && league.requiredYearsUpfront > 1 && (
                        <Badge variant="secondary" data-testid="badge-years-upfront">
                          {league.requiredYearsUpfront} years upfront ({formatWithConversion(league.buyIn * league.requiredYearsUpfront * 100, league.currency || "USD")})
                        </Badge>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="w-4 h-4" />
                        {league.totalMembers} members
                      </span>
                      <span>{league.season} {league.sport?.toUpperCase()}</span>
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-muted-foreground">Payment Progress</span>
                    <span className="text-sm font-medium">
                      {league.paidCount} of {league.totalMembers} paid
                    </span>
                  </div>
                  <Progress value={paymentProgress} className="h-3" />
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold text-primary">{formatWithConversion(totalPot * 100, league.currency || "USD")}</p>
                    <p className="text-sm text-muted-foreground">Collected</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold">{formatWithConversion(league.buyIn * league.totalMembers * 100, league.currency || "USD")}</p>
                    <p className="text-sm text-muted-foreground">Total Pot</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg text-center">
                    <p className="text-2xl font-bold text-warning">
                      {league.totalMembers - league.paidCount}
                    </p>
                    <p className="text-sm text-muted-foreground">Unpaid</p>
                  </div>
                </div>

                {draftDate && (
                  <div className={`p-4 rounded-lg flex items-center gap-3 ${
                    draftPassed ? "bg-muted" : "bg-primary/10"
                  }`}>
                    <Calendar className={`w-5 h-5 ${draftPassed ? "text-muted-foreground" : "text-primary"}`} />
                    <div>
                      <p className="font-medium">
                        {draftPassed ? "Draft Completed" : "Draft Date"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {format(draftDate, "PPp")}
                        {!draftPassed && (
                          <span className="ml-2 text-primary">
                            ({formatDistanceToNow(draftDate, { addSuffix: true })})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {league.isEmpireLeague && (
                  <EmpirePotTracker 
                    league={league} 
                    members={league.members}
                    showCard={false}
                  />
                )}


                {/* Dynasty: League Info */}
                {league.leagueType === "dynasty" && (() => {
                  const currentMember = league.members.find(m => m.userId === user?.id);
                  const yearsRequired = league.requiredYearsUpfront || 1;
                  const isPaid = currentMember?.paymentStatus === "paid";
                  
                  return (
                    <div className="border-t pt-6">
                      <h4 className="font-medium mb-3 flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-primary" />
                        Dynasty League
                      </h4>
                      <div className="bg-primary/5 p-4 rounded-lg">
                        <p className="text-sm text-muted-foreground">
                          This is a dynasty league! Your roster carries over year-to-year.
                          {yearsRequired > 1 && (
                            <span className="block mt-1 font-medium text-foreground">
                              {yearsRequired} years paid upfront is required.
                            </span>
                          )}
                        </p>
                      </div>
                      
                      {currentMember && !isPaid && (
                        <div className="mt-4">
                          <a href={`/pay/${leagueId}`}>
                            <Button className="w-full gap-2" data-testid="button-pay-dynasty">
                              <DollarSign className="w-4 h-4" />
                              Pay {yearsRequired > 1 ? `${yearsRequired} Years Upfront` : "League Dues"}
                            </Button>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            <div className="flex gap-1 p-1 bg-muted rounded-lg flex-wrap mt-2" data-testid="league-detail-tabs">
              <Button
                variant={activeTab === "overview" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("overview")}
                data-testid="tab-overview"
              >
                Overview
              </Button>
              <Button
                variant={activeTab === "payments" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("payments")}
                data-testid="tab-payments"
              >
                Payments
              </Button>
              <Button
                variant={activeTab === "bets" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("bets")}
                data-testid="tab-bets"
              >
                Bets & Games
              </Button>
              <Button
                variant={activeTab === "history" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("history")}
                data-testid="tab-history"
              >
                History
              </Button>
              {league.isCommissioner && (
                <Button
                  variant={activeTab === "settings" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setActiveTab("settings")}
                  data-testid="tab-settings"
                >
                  Settings
                </Button>
              )}
            </div>

            {activeTab === "overview" && currentMember && (
              <div
                className={`flex items-center justify-between gap-3 p-4 rounded-lg border ${
                  currentMember.paymentStatus === "paid"
                    ? "bg-green-500/5 border-green-500/30"
                    : "bg-amber-500/5 border-amber-500/30"
                }`}
                data-testid="banner-my-payment-status"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    currentMember.paymentStatus === "paid" ? "bg-green-500/10" : "bg-amber-500/10"
                  }`}>
                    {currentMember.paymentStatus === "paid"
                      ? <CheckCircle className="w-4 h-4 text-green-500" />
                      : <AlertCircle className="w-4 h-4 text-amber-500" />
                    }
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      {currentMember.paymentStatus === "paid" ? "You're all paid up ✓" : "Your dues are outstanding"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {currentMember.paymentStatus === "paid"
                        ? currentMember.paidAt
                          ? `Paid ${new Date(currentMember.paidAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                          : "Payment received"
                        : league.collectionDeadline && new Date(league.collectionDeadline) > new Date()
                          ? `$${league.buyIn} due by ${new Date(league.collectionDeadline).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                          : `$${league.buyIn} buy-in for ${league.season} season`
                      }
                    </p>
                  </div>
                </div>
                {currentMember.paymentStatus !== "paid" && (
                  <a href={`/pay/${leagueId}`}>
                    <Button size="sm" className="gap-1.5 shrink-0" data-testid="button-pay-dues-banner">
                      <CreditCard className="w-3.5 h-3.5" />
                      Pay Now
                    </Button>
                  </a>
                )}
              </div>
            )}

            {activeTab === "overview" && league.isCommissioner && (() => {
              const paymentLink = `${window.location.origin}/pay/${leagueId}`;
              const seasonLabel = league.season || new Date().getFullYear().toString();
              const shareMessage = `Hey everyone! Time to pay your league dues for ${league.name}. Buy-in is $${league.buyIn} for the ${seasonLabel} season. Click here to pay: ${paymentLink}`;

              const handleCopyMessage = async () => {
                try {
                  await navigator.clipboard.writeText(shareMessage);
                  setMessageCopied(true);
                  toast({
                    title: "Message copied!",
                    description: "Paste it in your group chat to collect payments",
                  });
                  setTimeout(() => setMessageCopied(false), 2500);
                } catch {
                  toast({
                    title: "Failed to copy",
                    description: "Please copy the message manually",
                    variant: "destructive",
                  });
                }
              };

              return (
                <>
                  <Card data-testid="card-share-with-league">
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <Pin className="w-5 h-5 text-primary" />
                        Pin this to your groupchat
                      </CardTitle>
                      <CardDescription>Share the payment link so your league can pay up</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-lg border bg-muted/50 p-3 text-center" data-testid="text-payment-link-display">
                        <p className="text-xs text-muted-foreground mb-1">Payment Link</p>
                        <p className="text-sm font-mono font-medium break-all select-all">{paymentLink}</p>
                      </div>

                      <div className="rounded-lg border p-3 space-y-2" data-testid="text-share-message-preview">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Pre-made message</span>
                        </div>
                        <p className="text-sm leading-relaxed">{shareMessage}</p>
                      </div>

                      <div className="flex flex-col gap-2">
                        <Button
                          onClick={handleCopyMessage}
                          className="w-full gap-2"
                          data-testid="button-copy-share-message"
                        >
                          {messageCopied ? (
                            <>
                              <Check className="w-4 h-4" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Copy Message
                            </>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full gap-2"
                          onClick={() => window.open(`/pay/${leagueId}`, "_blank")}
                          data-testid="button-preview-payment-page"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Preview Payment Page
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {(!league.draftDate || !league.rules || !league.fundsLockDate) && (
                    <Card className="border-primary/30 bg-primary/5" data-testid="card-league-checklist">
                      <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <Target className="w-5 h-5 text-primary" />
                          Get Your League Ready
                        </CardTitle>
                        <CardDescription>Complete these steps to start collecting payments</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {(() => {
                          const hasPaymentLink = true;
                          const hasDraftDate = !!league.draftDate;
                          const hasRules = !!league.rules;
                          const hasFundLock = !!league.fundsLockDate;
                          const hasCoCommissioner = !!(league as any).coCommissioners?.length;

                          const handleChecklistAction = (action: string) => {
                            switch (action) {
                              case "copy-link": {
                                const url = `${window.location.origin}/pay/${leagueId}`;
                                navigator.clipboard.writeText(url);
                                toast({
                                  title: "Payment Link Copied",
                                  description: "Share this link with your league members to collect payments.",
                                });
                                break;
                              }
                              case "settings":
                                setSettingsOpen(true);
                                break;
                              case "co-commissioner":
                                setCoCommissionerDialogOpen(true);
                                break;
                            }
                          };

                          const items = [
                            { done: hasPaymentLink, label: "Share payment link with your league", action: "copy-link", priority: true },
                            { done: hasDraftDate, label: "Set a draft date for payment urgency", action: "settings" },
                            { done: hasFundLock, label: "Set fund lock dates for security", action: "settings" },
                            { done: hasRules, label: "Add league rules & bylaws", action: "settings" },
                            { done: hasCoCommissioner, label: "Add a co-commissioner (optional)", action: "co-commissioner" },
                          ];

                          const completedCount = items.filter(i => i.done).length;

                          return (
                            <>
                              <div className="flex items-center gap-2 mb-2">
                                <Progress value={(completedCount / items.length) * 100} className="h-1.5 flex-1" />
                                <span className="text-xs text-muted-foreground">{completedCount}/{items.length}</span>
                              </div>
                              {items.map((item, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  className={`flex items-center gap-3 p-2.5 rounded-lg w-full text-left transition-colors hover-elevate cursor-pointer ${item.done ? "bg-primary/10" : "bg-muted/50"}`}
                                  onClick={() => handleChecklistAction(item.action)}
                                  data-testid={`button-checklist-${item.action}-${i}`}
                                >
                                  <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${item.done ? "bg-primary text-primary-foreground" : "border-2 border-muted-foreground/30"}`}>
                                    {item.done && <Check className="w-3 h-3" />}
                                  </div>
                                  <span className={`text-sm flex-1 ${item.done ? "line-through text-muted-foreground" : "font-medium"}`}>
                                    {item.label}
                                  </span>
                                  {item.priority && !item.done && (
                                    <Badge variant="secondary" className="text-xs">Priority</Badge>
                                  )}
                                  {!item.done && (
                                    <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                                  )}
                                </button>
                              ))}
                            </>
                          );
                        })()}
                      </CardContent>
                    </Card>
                  )}
                </>
              );
            })()}

            {activeTab === "payments" && league.isCommissioner && (
              <>
                <PaymentCollectionHub 
                  league={league}
                  formatWithConversion={formatWithConversion}
                />
                <SmartReminders
                  members={league.members}
                  draftDate={league.draftDate ? new Date(league.draftDate).toISOString() : null}
                  leagueName={league.name}
                  onSendReminder={(memberIds) => {
                    toast({
                      title: "Reminders Sent",
                      description: `Sent payment reminders to ${memberIds.length} member(s)`,
                    });
                  }}
                />
                <CopyPaymentLink 
                  leagueId={leagueId!}
                  leagueName={league.name}
                  buyIn={league.buyIn}
                />
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Share Payment Progress</CardTitle>
                    <Share2 className="w-4 h-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      Share a public link showing {league.paidCount}/{league.totalMembers} members paid ({Math.round((league.paidCount / league.totalMembers) * 100)}% collected).
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        data-testid="button-copy-progress-link"
                        onClick={() => {
                          const url = `${window.location.origin}/leagues/${leagueId}/progress`;
                          navigator.clipboard.writeText(url);
                          toast({
                            title: "Progress Link Copied",
                            description: "Share this link so anyone can view payment progress.",
                          });
                        }}
                      >
                        <Copy className="w-4 h-4 mr-2" />
                        Copy Link
                      </Button>
                      <Button
                        variant="default"
                        className="flex-1"
                        data-testid="button-share-progress"
                        onClick={async () => {
                          const url = `${window.location.origin}/leagues/${leagueId}/progress`;
                          const shareText = `${league.name} payment progress: ${league.paidCount}/${league.totalMembers} members paid.`;
                          if (navigator.share) {
                            try {
                              await navigator.share({ title: `${league.name} - Payment Progress`, text: shareText, url });
                            } catch (e) {
                              // user cancelled share
                            }
                          } else {
                            navigator.clipboard.writeText(`${shareText} ${url}`);
                            toast({
                              title: "Progress Link Copied",
                              description: "Share this with your league members.",
                            });
                          }
                        }}
                      >
                        <Share2 className="w-4 h-4 mr-2" />
                        Share
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {activeTab === "overview" && league.isCommissioner && (
              <Dialog open={announcementDialogOpen} onOpenChange={setAnnouncementDialogOpen}>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    data-testid="button-send-announcement"
                  >
                    <Bell className="w-4 h-4" />
                    Send Announcement
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Send League Announcement</DialogTitle>
                    <DialogDescription>
                      Send a notification to all members in {league.name}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <Textarea
                      data-testid="textarea-announcement"
                      placeholder="Type your announcement message..."
                      value={announcementMessage}
                      onChange={(e) => {
                        if (e.target.value.length <= 500) {
                          setAnnouncementMessage(e.target.value);
                        }
                      }}
                      rows={4}
                      maxLength={500}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {announcementMessage.length}/500 characters
                      </span>
                      <Button
                        disabled={sendAnnouncementMutation.isPending || announcementMessage.trim().length === 0}
                        onClick={() => sendAnnouncementMutation.mutate(announcementMessage)}
                        data-testid="button-submit-announcement"
                      >
                        {sendAnnouncementMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Sending...
                          </>
                        ) : (
                          "Send Announcement"
                        )}
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {activeTab === "overview" && league.isCommissioner && (() => {
              const hasStandings = league.members.some((m: any) => m.finalStanding != null && m.finalStanding > 0);
              const hasProposal = payoutProposals && payoutProposals.length > 0;
              const hasFundsDistributed = payoutProposals && payoutProposals.some((p: any) => p.status === "approved");
              const hasArchived = seasons && seasons.length > 1;

              const checklistItems = [
                {
                  label: "Finalize Standings",
                  done: hasStandings,
                  action: () => setActiveTab("settings"),
                  actionLabel: "Go to Settings",
                },
                {
                  label: "Propose Payouts",
                  done: !!hasProposal,
                  action: () => {
                    setActiveTab("payments");
                    setTimeout(() => setProposalDialogOpen(true), 300);
                  },
                  actionLabel: "Create Proposal",
                },
                {
                  label: "Distribute Funds",
                  done: !!hasFundsDistributed,
                  action: () => setActiveTab("payments"),
                  actionLabel: "View Proposals",
                },
                {
                  label: "Archive Season",
                  done: !!hasArchived,
                  action: () => {
                    setActiveTab("history");
                    setAddSeasonOpen(true);
                  },
                  actionLabel: "Add Season",
                },
              ];

              return (
                <Card data-testid="card-season-checklist">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <ScrollText className="w-5 h-5 text-primary" />
                      Close Season
                    </CardTitle>
                    <CardDescription>Season-end checklist to wrap up and distribute winnings</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {checklistItems.map((item, i) => (
                      <button
                        type="button"
                        key={i}
                        className={`flex items-center gap-3 p-2.5 rounded-lg w-full text-left transition-colors hover-elevate cursor-pointer ${item.done ? "bg-primary/10" : "bg-muted/50"}`}
                        onClick={() => { if (!item.done && item.action) item.action(); }}
                        data-testid={`season-checklist-step-${i}`}
                      >
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${item.done ? "bg-green-500 text-white" : "border-2 border-muted-foreground/30"}`}>
                          {item.done && <Check className="w-3 h-3" />}
                        </div>
                        <span className={`text-sm flex-1 ${item.done ? "line-through text-muted-foreground" : "font-medium"}`}>
                          {item.label}
                        </span>
                        {!item.done && (
                          <span className="text-xs text-primary flex items-center gap-1">
                            {item.actionLabel}
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    ))}
                  </CardContent>
                </Card>
              );
            })()}

            {activeTab === "overview" && commissionerProfile && (
              <CommissionerReputationCard 
                commissioner={commissionerProfile}
                leagueId={leagueId}
                showAuditTrail={false}
              />
            )}

            {activeTab === "bets" && user?.id && currentMember && league.status === "active" && league.payoutStructure.length >= 2 && (() => {
              const winnerPayout = league.payoutStructure.find(p => p.place === 1);
              const runnerUpPayout = league.payoutStructure.find(p => p.place === 2);
              if (!winnerPayout || !runnerUpPayout) return null;
              
              const winnerCents = winnerPayout.amount 
                ? winnerPayout.amount * 100 
                : Math.round((league.buyIn * 100 * league.totalMembers * (winnerPayout.percentage || 0)) / 100);
              const runnerUpCents = runnerUpPayout.amount 
                ? runnerUpPayout.amount * 100 
                : Math.round((league.buyIn * 100 * league.totalMembers * (runnerUpPayout.percentage || 0)) / 100);
              const totalPoolCents = winnerCents + runnerUpCents;

              const otherFinalists = league.members.filter(m => m.id !== currentMember.id && m.userId);
              if (otherFinalists.length === 0) return null;
              
              const opponent = otherFinalists[0];
              
              return (
                <ChampionshipSplit
                  leagueId={league.id}
                  season={parseInt(league.season) || new Date().getFullYear()}
                  matchupType="championship"
                  currentUserId={user.id}
                  currentMemberId={currentMember.id}
                  opponentUserId={opponent.userId!}
                  opponentMemberId={opponent.id}
                  opponentRosterId={parseInt(opponent.sleeperId) || 0}
                  opponentName={opponent.displayName}
                  myRosterId={parseInt(currentMember.sleeperId) || 0}
                  myName={currentMember.displayName}
                  originalWinnerPayoutCents={winnerCents}
                  originalRunnerUpPayoutCents={runnerUpCents}
                  totalPoolCents={totalPoolCents}
                  currency={league.currency || "USD"}
                  userPreferredCurrency={userCurrency}
                />
              );
            })()}

            {activeTab === "overview" && (
              <Card className="hover-elevate cursor-pointer" data-testid="card-playoff-probabilities">
                <Link href={`/leagues/${league.id}/probabilities`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <Target className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-base">Playoff Probability Machine</CardTitle>
                          <CardDescription>Monte Carlo simulation for playoff odds</CardDescription>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground" />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-sm text-muted-foreground">
                      Calculate playoff, bye, #1 seed, and championship odds for every team based on 10,000 simulations.
                    </p>
                  </CardContent>
                </Link>
              </Card>
            )}

            {activeTab === "overview" && league.leagueType === "dynasty" && (
              <Card className="hover-elevate cursor-pointer" data-testid="card-draft-lottery">
                <Link href={`/leagues/${league.id}/draft-lottery`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                          <Dice6 className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                          <CardTitle className="text-base">Draft Lottery</CardTitle>
                          <CardDescription>Determine rookie draft order</CardDescription>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground" />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-sm text-muted-foreground">
                      Run a weighted lottery, random draw, animated race, or Max PF anti-tank to set draft order.
                    </p>
                  </CardContent>
                </Link>
              </Card>
            )}

            {activeTab === "overview" && league.leagueType === "dynasty" && (
              <Card data-testid="card-dynasty-tools">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <TrendingUp className="w-5 h-5 text-primary" />
                    Analyze with Dynasty Tools
                  </CardTitle>
                  <CardDescription>
                    Evaluate trades, track your portfolio, and see power rankings
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Link href={`/trade-calculator${league.sleeperId ? `?league=${league.sleeperId}` : ""}`}>
                    <div className="flex items-center justify-between p-3 rounded-lg hover-elevate cursor-pointer" data-testid="link-dynasty-trade-calculator">
                      <div className="flex items-center gap-3">
                        <ArrowRightLeft className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Trade Calculator</p>
                          <p className="text-xs text-muted-foreground">Evaluate trade fairness with dynasty values</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </Link>
                  <Link href={`/dynasty-portfolio${league.sleeperId ? `?league=${league.sleeperId}` : ""}`}>
                    <div className="flex items-center justify-between p-3 rounded-lg hover-elevate cursor-pointer" data-testid="link-dynasty-portfolio">
                      <div className="flex items-center gap-3">
                        <DollarSign className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Dynasty Portfolio</p>
                          <p className="text-xs text-muted-foreground">Track your roster value over time</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </Link>
                  <Link href={`/power-rankings/${league.sleeperId || league.id}`}>
                    <div className="flex items-center justify-between p-3 rounded-lg hover-elevate cursor-pointer" data-testid="link-dynasty-power-rankings">
                      <div className="flex items-center gap-3">
                        <Trophy className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Power Rankings</p>
                          <p className="text-xs text-muted-foreground">See how your team stacks up in the league</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </Link>
                  <Link href={`/valuation${league.sleeperId ? `?league=${league.sleeperId}` : ""}`}>
                    <div className="flex items-center justify-between p-3 rounded-lg hover-elevate cursor-pointer" data-testid="link-dynasty-valuation">
                      <div className="flex items-center gap-3">
                        <Target className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Player Valuations</p>
                          <p className="text-xs text-muted-foreground">Browse current dynasty player values</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </Link>
                </CardContent>
              </Card>
            )}

            {activeTab === "bets" && user?.id && (
              <WeeklyChallenges
                leagueId={league.id}
                members={league.members}
                currentUserId={user.id}
                currentWeek={1}
                seasonYear={league.season}
                currency={league.currency || "USD"}
              />
            )}

            {activeTab === "bets" && user?.id && currentMember && (
              <MyActiveBets
                leagueId={league.id}
                currentWeek={1}
                seasonYear={league.season}
                currency={league.currency || "USD"}
                currentMemberId={currentMember.id}
              />
            )}

            {activeTab === "bets" && (
              <SideBetLeaderboard
                leagueId={league.id}
                seasonYear={league.season}
                currency={league.currency || "USD"}
              />
            )}

            {activeTab === "bets" && league.isCommissioner && (
              <CommissionerSideBetSummary
                leagueId={league.id}
                currentWeek={1}
                currency={league.currency || "USD"}
              />
            )}

            {activeTab === "payments" && league.leagueType === "dynasty" && seasons && seasons.length > 1 && (
              <Card data-testid="card-multiyear-payment-grid">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="w-5 h-5" />
                    Multi-Year Payment Overview
                  </CardTitle>
                  <CardDescription>Payment activity across all dynasty seasons</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left font-medium text-muted-foreground py-2 pr-4">Season</th>
                          <th className="text-center font-medium text-muted-foreground py-2 px-2">Buy-In</th>
                          <th className="text-center font-medium text-muted-foreground py-2 px-2">Total Pot</th>
                          <th className="text-left font-medium text-muted-foreground py-2 pl-2">Champion</th>
                          <th className="text-center font-medium text-muted-foreground py-2 px-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...seasons].reverse().map((season) => (
                          <tr key={season.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                            <td className="py-2.5 pr-4 font-medium">{season.year}</td>
                            <td className="py-2.5 px-2 text-center text-muted-foreground">
                              {formatWithConversion(season.buyIn * 100, league.currency || "USD")}
                            </td>
                            <td className="py-2.5 px-2 text-center font-medium">
                              {season.totalPot ? formatWithConversion(season.totalPot, league.currency || "USD") : "—"}
                            </td>
                            <td className="py-2.5 pl-2">
                              {season.championName ? (
                                <span className="flex items-center gap-1 text-primary">
                                  <Trophy className="w-3 h-3 text-yellow-500" />
                                  {season.championName}
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-xs">In progress</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <Badge
                                variant="outline"
                                className={`text-xs capitalize ${
                                  season.status === "completed"
                                    ? "bg-green-500/10 text-green-600 border-green-500/30"
                                    : season.status === "in_progress"
                                    ? "bg-yellow-500/10 text-yellow-600 border-yellow-500/30"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {season.status?.replace(/_/g, " ")}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "payments" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    Payout Structure
                  </CardTitle>
                  <CardDescription>
                    {league.payoutMode === "amount" ? "Fixed amounts" : "Percentage of pot"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                <div className="space-y-3">
                  {league.payoutStructure.map((payout) => {
                    const amount = payout.amount ?? Math.round((league.buyIn * league.totalMembers * (payout.percentage || 0)) / 100);
                    const percentage = payout.percentage;
                    return (
                      <div 
                        key={payout.place}
                        className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                            payout.place === 1 ? "bg-yellow-500/20 text-yellow-500" :
                            payout.place === 2 ? "bg-gray-400/20 text-gray-400" :
                            "bg-amber-700/20 text-amber-700"
                          }`}>
                            {payout.place}
                          </div>
                          <span className="font-medium">
                            {payout.place === 1 ? "1st Place" : 
                             payout.place === 2 ? "2nd Place" : 
                             `${payout.place}rd Place`}
                          </span>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{formatWithConversion(amount * 100, league.currency || "USD")}</p>
                          {percentage !== undefined && (
                            <p className="text-xs text-muted-foreground">{percentage}%</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                
                {league.payoutStructure[0] && (
                  <div className="mt-4 pt-4 border-t">
                    <p className="text-xs text-muted-foreground mb-3">
                      Sample payout breakdown for 1st place (fees may vary):
                    </p>
                    <PayoutBreakdownDisplay
                      grossAmountCents={(league.payoutStructure[0].amount ?? Math.round((league.buyIn * league.totalMembers * (league.payoutStructure[0].percentage || 0)) / 100)) * 100}
                      leagueCurrency={league.currency || "USD"}
                      recipientCurrency={userCurrency}
                      stripeAccountCountry={(user as any)?.stripeAccountCountry || user?.country || "US"}
                      showCard={false}
                    />
                  </div>
                )}
              </CardContent>
              </Card>
            )}

            {activeTab === "overview" && league.rules && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    League Rules & Bylaws
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground" data-testid="text-league-rules">
                      {league.rules}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "history" && league.leagueType === "dynasty" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2">
                      <History className="w-5 h-5" />
                      Season History
                    </span>
                    {league.isCommissioner && (
                      <Dialog open={addSeasonOpen} onOpenChange={setAddSeasonOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline" className="gap-1" data-testid="button-add-season">
                            <Plus className="w-4 h-4" />
                            Add Season
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Add New Season</DialogTitle>
                            <DialogDescription>
                              Create a new season for your dynasty league
                            </DialogDescription>
                          </DialogHeader>
                          <Form {...addSeasonForm}>
                            <form onSubmit={addSeasonForm.handleSubmit((d) => addSeasonMutation.mutate(d))} className="space-y-4">
                              {seasons && seasons.length > 0 && (
                                <div className="p-3 rounded-md bg-muted/50 flex items-center justify-between gap-3">
                                  <p className="text-xs text-muted-foreground">
                                    Last season: <span className="font-medium">{seasons[seasons.length - 1]?.year}</span> — ${seasons[seasons.length - 1]?.buyIn}/member
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs shrink-0"
                                    data-testid="button-copy-last-season"
                                    onClick={() => {
                                      const lastSeason = seasons[seasons.length - 1];
                                      if (lastSeason) {
                                        addSeasonForm.setValue("buyIn", lastSeason.buyIn);
                                        addSeasonForm.setValue("year", String(parseInt(lastSeason.year) + 1));
                                      }
                                    }}
                                  >
                                    Copy Settings
                                  </Button>
                                </div>
                              )}
                              <FormField
                                control={addSeasonForm.control}
                                name="year"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Season Year</FormLabel>
                                    <FormControl>
                                      <Input {...field} placeholder="2025" data-testid="input-season-year" />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={addSeasonForm.control}
                                name="buyIn"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Buy-In Amount</FormLabel>
                                    <FormControl>
                                      <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                                        <Input 
                                          {...field}
                                          type="number"
                                          min={1}
                                          className="pl-8"
                                          onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                          data-testid="input-season-buy-in"
                                        />
                                      </div>
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              <div className="flex gap-2 justify-end">
                                <Button type="button" variant="outline" onClick={() => setAddSeasonOpen(false)}>
                                  Cancel
                                </Button>
                                <Button type="submit" disabled={addSeasonMutation.isPending} data-testid="button-submit-season">
                                  {addSeasonMutation.isPending ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    "Add Season"
                                  )}
                                </Button>
                              </div>
                            </form>
                          </Form>
                        </DialogContent>
                      </Dialog>
                    )}
                  </CardTitle>
                  {league.foundedYear && (
                    <CardDescription>
                      Est. {league.foundedYear} • {seasons?.length || 1} season{(seasons?.length || 1) !== 1 ? "s" : ""}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent>
                  {seasons && seasons.length > 0 ? (
                    <div className="space-y-3">
                      {seasons.map((season) => (
                        <div 
                          key={season.id}
                          className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                              season.status === "completed" 
                                ? "bg-primary/20 text-primary" 
                                : season.status === "in_progress"
                                ? "bg-yellow-500/20 text-yellow-500"
                                : "bg-muted text-muted-foreground"
                            }`}>
                              {season.year.slice(-2)}
                            </div>
                            <div>
                              <p className="font-medium">{season.year} Season</p>
                              {season.championName ? (
                                <p className="text-sm text-primary flex items-center gap-1">
                                  <Trophy className="w-3 h-3" />
                                  {season.championName}
                                </p>
                              ) : (
                                <p className="text-sm text-muted-foreground capitalize">{season.status}</p>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">{formatWithConversion(season.buyIn * 100, league.currency || "USD")}</p>
                            <Badge variant="outline" className="capitalize text-xs">
                              {season.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-muted-foreground">
                      <History className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>First season in progress</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === "history" && league.leagueType === "dynasty" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-yellow-500" />
                      Dynasty Stats
                    </span>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="gap-1"
                      onClick={() => setDynastyStatsOpen(!dynastyStatsOpen)}
                      data-testid="button-view-dynasty-stats"
                    >
                      {dynastyStatsOpen ? "Hide Stats" : "View Stats"}
                    </Button>
                  </CardTitle>
                  <CardDescription>
                    All-time winnings, championship history, and payout records
                  </CardDescription>
                </CardHeader>
                {dynastyStatsOpen && (
                  <CardContent className="space-y-6">
                    {dynastyStats ? (
                      <>
                        <div>
                          <h4 className="text-sm font-semibold mb-3 flex items-center gap-2" data-testid="heading-leaderboard">
                            <Crown className="w-4 h-4 text-yellow-500" />
                            All-Time Winnings Leaderboard
                          </h4>
                          {dynastyStats.leaderboard.length > 0 ? (
                            <div className="space-y-2">
                              {dynastyStats.leaderboard.map((member, idx) => (
                                <div 
                                  key={member.memberId}
                                  className={`flex items-center justify-between p-3 rounded-lg ${idx === 0 ? 'bg-yellow-500/10 border border-yellow-500/20' : 'bg-muted/50'}`}
                                  data-testid={`leaderboard-row-${idx}`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                                      idx === 0 ? 'bg-yellow-500 text-black' : 
                                      idx === 1 ? 'bg-gray-400 text-black' : 
                                      idx === 2 ? 'bg-amber-700 text-white' : 'bg-muted text-muted-foreground'
                                    }`}>
                                      {idx + 1}
                                    </div>
                                    <Avatar className="h-8 w-8">
                                      <AvatarImage src={member.avatarUrl || undefined} />
                                      <AvatarFallback>{member.memberName[0]}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                      <p className="font-medium text-sm">{member.memberName}</p>
                                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        {member.championships > 0 && (
                                          <span className="flex items-center gap-0.5">
                                            <Trophy className="w-3 h-3 text-yellow-500" />
                                            {member.championships}x Champ
                                          </span>
                                        )}
                                        {member.weeklyWins > 0 && (
                                          <span>{member.weeklyWins} weekly wins</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="font-bold text-primary">{formatWithConversion(member.totalWinnings, league.currency || "USD")}</p>
                                    {member.awards.length > 0 && (
                                      <p className="text-xs text-muted-foreground">{member.awards.length} award{member.awards.length !== 1 ? 's' : ''}</p>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">No winnings recorded yet</p>
                          )}
                        </div>

                        {dynastyStats.dynastyChampions.length > 0 && (
                          <div className="pt-4 border-t">
                            <h4 className="text-sm font-semibold mb-3 flex items-center gap-2" data-testid="heading-champions">
                              <Trophy className="w-4 h-4 text-primary" />
                              Dynasty Champions
                            </h4>
                            <div className="grid grid-cols-2 gap-2">
                              {dynastyStats.dynastyChampions.slice(0, 4).map((champion) => (
                                <div 
                                  key={champion.memberId}
                                  className="flex items-center gap-2 p-2 bg-primary/5 rounded-lg"
                                  data-testid={`champion-${champion.memberId}`}
                                >
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={champion.avatarUrl || undefined} />
                                    <AvatarFallback className="bg-primary/20">{champion.memberName[0]}</AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <p className="font-medium text-sm">{champion.memberName}</p>
                                    <p className="text-xs text-primary">{champion.championships} title{champion.championships !== 1 ? 's' : ''}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {dynastyStats.historicalPayouts.length > 0 && (
                          <div className="pt-4 border-t">
                            <h4 className="text-sm font-semibold mb-3 flex items-center gap-2" data-testid="heading-historical">
                              <History className="w-4 h-4" />
                              Historical Payout Records
                            </h4>
                            <div className="space-y-3 max-h-[300px] overflow-y-auto">
                              {dynastyStats.historicalPayouts.map((season) => (
                                <div 
                                  key={season.seasonId}
                                  className="p-3 bg-muted/30 rounded-lg"
                                  data-testid={`historical-season-${season.year}`}
                                >
                                  <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                      <Badge variant={season.status === "completed" ? "default" : "secondary"} className="capitalize">
                                        {season.year}
                                      </Badge>
                                      {season.championName && (
                                        <span className="text-sm flex items-center gap-1">
                                          <Trophy className="w-3 h-3 text-yellow-500" />
                                          {season.championName}
                                        </span>
                                      )}
                                    </div>
                                    <Badge variant="outline">{season.status}</Badge>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                                    <div>
                                      <span className="block text-foreground font-medium">{formatWithConversion(season.totalPot, league.currency || "USD")}</span>
                                      Prize Pool
                                    </div>
                                    <div>
                                      <span className="block text-foreground font-medium">{season.weeklyWinnerCount}</span>
                                      Weekly Winners
                                    </div>
                                    <div>
                                      <span className="block text-foreground font-medium">{season.awards.length}</span>
                                      Awards
                                    </div>
                                  </div>
                                  {season.awards.length > 0 && (
                                    <div className="mt-2 pt-2 border-t border-muted flex flex-wrap gap-1">
                                      {season.awards.map((award, i) => (
                                        <Badge key={i} variant="secondary" className="text-xs">
                                          {award.memberName}: {award.type.replace(/_/g, " ")}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            )}

            {activeTab === "history" && (
              <Card data-testid="card-activity-log">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <ScrollText className="w-5 h-5 text-primary" />
                    Audit Trail
                  </CardTitle>
                  <CardDescription>
                    {league.isCommissioner
                      ? "Complete history of league actions and changes"
                      : "Read-only history of league activity"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {memberActivityLog && memberActivityLog.length > 0 ? (
                    <div className="space-y-2 max-h-[400px] overflow-y-auto">
                      {memberActivityLog
                        .slice(0, 50)
                        .map((log: any) => {
                          let description = log.action.replace(/_/g, " ");
                          let icon: JSX.Element = <History className="w-4 h-4 text-muted-foreground" />;
                          if (log.action === "mark_paid" && log.details?.memberName) {
                            description = `Marked ${log.details.memberName} as paid`;
                            icon = <DollarSign className="w-4 h-4 text-green-600 dark:text-green-400" />;
                          } else if (log.action === "payout_proposed") {
                            description = "Payout proposal created";
                            icon = <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
                          } else if (log.action === "payout_approved") {
                            description = "Payout approved and distributed";
                            icon = <Check className="w-4 h-4 text-green-600 dark:text-green-400" />;
                          } else if (log.action === "vote_cast") {
                            description = "Vote cast on payout proposal";
                            icon = <Vote className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
                          } else if (log.action === "co_commissioner_added") {
                            description = `Co-commissioner added${log.details?.name ? `: ${log.details.name}` : ""}`;
                            icon = <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
                          } else if (log.action === "co_commissioner_removed") {
                            description = `Co-commissioner removed${log.details?.name ? `: ${log.details.name}` : ""}`;
                            icon = <UserX className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
                          } else if (log.action === "season_added") {
                            description = `New season added${log.details?.year ? ` (${log.details.year})` : ""}`;
                            icon = <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
                          } else if (log.action === "member_orphaned") {
                            description = `Team marked as orphan${log.details?.memberName ? `: ${log.details.memberName}` : ""}`;
                            icon = <UserX className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
                          } else if (log.action === "member_claimed") {
                            description = `Orphan team claimed${log.details?.newOwnerName ? ` by ${log.details.newOwnerName}` : ""}`;
                            icon = <UserPlus className="w-4 h-4 text-green-600 dark:text-green-400" />;
                          } else if (log.action === "trade_recorded") {
                            description = "Draft pick trade recorded";
                            icon = <ArrowRightLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
                          } else if (log.action === "weekly_winner_added") {
                            description = `Weekly winner: ${log.details?.memberName || "recorded"}${log.details?.week ? ` (Week ${log.details.week})` : ""}`;
                            icon = <Trophy className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />;
                          } else if (log.action === "season_award_added") {
                            description = `Season award: ${log.details?.awardType?.replace(/_/g, " ") || "granted"}`;
                            icon = <Award className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />;
                          } else if (log.action === "commissioner_transferred") {
                            description = `Commissioner transferred${log.details?.newCommissionerName ? ` to ${log.details.newCommissionerName}` : ""}`;
                            icon = <Crown className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />;
                          } else if (log.action === "settings_updated") {
                            description = "League settings updated";
                            icon = <Settings className="w-4 h-4 text-muted-foreground" />;
                          } else if (log.action === "announcement_sent") {
                            description = "League announcement sent";
                            icon = <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
                          }
                          return (
                            <div
                              key={log.id}
                              className="flex items-start gap-3 p-3 rounded-lg bg-muted/50"
                              data-testid={`audit-trail-${log.id}`}
                            >
                              <div className="mt-0.5 flex-shrink-0">{icon}</div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm">{description}</p>
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  {log.userName && (
                                    <span className="text-xs text-muted-foreground">
                                      by {log.userName}
                                    </span>
                                  )}
                                  <span className="text-xs text-muted-foreground">
                                    {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs text-muted-foreground flex-shrink-0 mt-0.5">
                                {format(new Date(log.createdAt), "MMM d, yyyy")}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <ScrollText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p className="text-muted-foreground text-sm">
                        No activity recorded yet
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === "history" && league.leagueType === "dynasty" && (
              <LeagueRecords leagueId={league.id} leagueType={league.leagueType} />
            )}

            {activeTab === "history" && league.leagueType === "dynasty" && league.isCommissioner && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-warning" />
                    Orphan Team Protection
                  </CardTitle>
                  <CardDescription>
                    Manage teams that have been abandoned. Prepaid years transfer to new owner.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {orphanData?.orphanMembers && orphanData.orphanMembers.length > 0 ? (
                    <div className="space-y-3">
                      <p className="text-sm font-medium text-warning flex items-center gap-1">
                        <UserX className="w-4 h-4" />
                        {orphanData.orphanMembers.length} orphan team{orphanData.orphanMembers.length > 1 ? "s" : ""}
                      </p>
                      {orphanData.orphanMembers.map((member) => (
                        <div 
                          key={member.id}
                          className="flex items-center justify-between p-3 bg-warning/10 border border-warning/20 rounded-lg"
                          data-testid={`orphan-team-${member.id}`}
                        >
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={member.avatarUrl || undefined} />
                              <AvatarFallback className="bg-warning/20 text-warning">
                                {member.displayName[0]?.toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{member.displayName}</p>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                {member.paidYearsRemaining && member.paidYearsRemaining > 0 && (
                                  <Badge variant="secondary" className="text-xs">
                                    {member.paidYearsRemaining} year{member.paidYearsRemaining > 1 ? "s" : ""} prepaid
                                  </Badge>
                                )}
                                {member.escrowAmount && (
                                  <span className="text-primary">{formatWithConversion(member.escrowAmount, league.currency || "USD")} in escrow</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <Button 
                            size="sm" 
                            variant="outline"
                            className="gap-1"
                            onClick={() => {
                              setSelectedMember(member);
                              setClaimDialogOpen(true);
                            }}
                            data-testid={`button-claim-${member.id}`}
                          >
                            <UserPlus className="w-3 h-3" />
                            Assign
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-muted-foreground">
                      <Check className="w-6 h-6 mx-auto mb-2 text-primary opacity-50" />
                      <p className="text-sm">No orphan teams</p>
                    </div>
                  )}
                  
                  <div className="pt-2 border-t">
                    <p className="text-xs text-muted-foreground mb-3">
                      Mark a member's team as orphan if they've abandoned the league. Their prepaid years transfer to the new owner.
                    </p>
                    <Dialog open={orphanDialogOpen} onOpenChange={setOrphanDialogOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="w-full gap-1" data-testid="button-mark-orphan">
                          <UserX className="w-4 h-4" />
                          Mark Team as Orphan
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Mark Team as Orphan</DialogTitle>
                          <DialogDescription>
                            Select a member whose team will be marked as orphan. Their prepaid dues will be held in escrow.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-3 max-h-[300px] overflow-y-auto">
                          {league.members
                            .filter(m => m.paymentStatus === "paid" && !m.isOrphan)
                            .map((member) => (
                              <div 
                                key={member.id}
                                className="flex items-center justify-between p-3 border rounded-lg hover-elevate cursor-pointer"
                                onClick={() => {
                                  setSelectedMember(member);
                                }}
                                data-testid={`select-orphan-${member.id}`}
                              >
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={member.avatarUrl || undefined} />
                                    <AvatarFallback>{member.displayName[0]}</AvatarFallback>
                                  </Avatar>
                                  <span className="font-medium">{member.displayName}</span>
                                </div>
                                {selectedMember?.id === member.id && (
                                  <Check className="w-5 h-5 text-primary" />
                                )}
                              </div>
                            ))}
                        </div>
                        <div className="flex gap-2 justify-end pt-4">
                          <Button variant="outline" onClick={() => setOrphanDialogOpen(false)}>
                            Cancel
                          </Button>
                          <AlertDialog open={confirmOrphanMember} onOpenChange={setConfirmOrphanMember}>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="destructive"
                                disabled={!selectedMember || markOrphanMutation.isPending}
                                data-testid="button-confirm-orphan"
                              >
                                {markOrphanMutation.isPending ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  "Mark as Orphan"
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Mark this member as orphan?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Their roster will be available for new managers.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel data-testid="button-cancel-orphan-confirm">Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => {
                                    if (selectedMember) {
                                      markOrphanMutation.mutate(selectedMember.id);
                                    }
                                    setConfirmOrphanMember(false);
                                  }}
                                  data-testid="button-confirm-orphan-action"
                                >
                                  Confirm
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "settings" && league.leagueType === "dynasty" && league.isCommissioner && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-primary" />
                    Dynasty Prizes
                  </CardTitle>
                  <CardDescription>
                    Configure optional weekly and cumulative prizes for your dynasty league.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium">Weekly High Scorer</p>
                        <p className="text-xs text-muted-foreground">Prize for highest scoring team each week</p>
                      </div>
                      <Badge variant={(league.dynastyPrizes as any)?.weeklyHighScorer?.enabled ? "default" : "secondary"}>
                        {(league.dynastyPrizes as any)?.weeklyHighScorer?.enabled 
                          ? `${formatWithConversion(((league.dynastyPrizes as any)?.weeklyHighScorer?.amount || 0) * 100, league.currency || "USD")}/wk` 
                          : "Off"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium">Most Points Scored</p>
                        <p className="text-xs text-muted-foreground">Season-end prize for highest total points</p>
                      </div>
                      <Badge variant={(league.dynastyPrizes as any)?.mostPointsScored?.enabled ? "default" : "secondary"}>
                        {(league.dynastyPrizes as any)?.mostPointsScored?.enabled 
                          ? formatWithConversion(((league.dynastyPrizes as any)?.mostPointsScored?.amount || 0) * 100, league.currency || "USD")
                          : "Off"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium">Best Record</p>
                        <p className="text-xs text-muted-foreground">Season-end prize for best regular season record</p>
                      </div>
                      <Badge variant={(league.dynastyPrizes as any)?.bestRecord?.enabled ? "default" : "secondary"}>
                        {(league.dynastyPrizes as any)?.bestRecord?.enabled 
                          ? formatWithConversion(((league.dynastyPrizes as any)?.bestRecord?.amount || 0) * 100, league.currency || "USD")
                          : "Off"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium">Toilet Bowl Winner</p>
                        <p className="text-xs text-muted-foreground">Consolation prize for last place</p>
                      </div>
                      <Badge variant={(league.dynastyPrizes as any)?.toiletBowlWinner?.enabled ? "default" : "secondary"}>
                        {(league.dynastyPrizes as any)?.toiletBowlWinner?.enabled 
                          ? formatWithConversion(((league.dynastyPrizes as any)?.toiletBowlWinner?.amount || 0) * 100, league.currency || "USD")
                          : "Off"}
                      </Badge>
                    </div>

                    {((league.dynastyPrizes as any)?.playoffAppearance?.enabled ||
                      (league.dynastyPrizes as any)?.playoffWin?.enabled ||
                      (league.dynastyPrizes as any)?.championshipRunnerUp?.enabled) && (
                      <div className="pt-3 mt-3 border-t">
                        <p className="text-sm font-medium mb-2 flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-primary" />
                          Playoff Bonus Pool
                        </p>
                        <div className="grid gap-2">
                          {(league.dynastyPrizes as any)?.playoffAppearance?.enabled && (
                            <div className="flex items-center justify-between p-2 bg-muted/30 rounded">
                              <span className="text-sm">Playoff Appearance</span>
                              <Badge variant="secondary">
                                {formatWithConversion(((league.dynastyPrizes as any)?.playoffAppearance?.amount || 0) * 100, league.currency || "USD")}
                              </Badge>
                            </div>
                          )}
                          {(league.dynastyPrizes as any)?.playoffWin?.enabled && (
                            <div className="flex items-center justify-between p-2 bg-muted/30 rounded">
                              <span className="text-sm">Per Playoff Win</span>
                              <Badge variant="secondary">
                                {formatWithConversion(((league.dynastyPrizes as any)?.playoffWin?.amount || 0) * 100, league.currency || "USD")}/win
                              </Badge>
                            </div>
                          )}
                          {(league.dynastyPrizes as any)?.championshipRunnerUp?.enabled && (
                            <div className="flex items-center justify-between p-2 bg-muted/30 rounded">
                              <span className="text-sm">Championship Runner-Up</span>
                              <Badge variant="secondary">
                                {formatWithConversion(((league.dynastyPrizes as any)?.championshipRunnerUp?.amount || 0) * 100, league.currency || "USD")}
                              </Badge>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Dialog open={dynastyPrizesOpen} onOpenChange={setDynastyPrizesOpen}>
                      <DialogTrigger asChild>
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="flex-1 gap-1"
                          onClick={() => {
                            const prizes = (league.dynastyPrizes as any) || {};
                            setDynastyPrizesConfig({
                              weeklyHighScorer: prizes.weeklyHighScorer || { enabled: false, amount: 25 },
                              mostPointsScored: prizes.mostPointsScored || { enabled: false, amount: 50 },
                              bestRecord: prizes.bestRecord || { enabled: false, amount: 50 },
                              playoffWinner: prizes.playoffWinner || { enabled: false, amount: 0 },
                              toiletBowlWinner: prizes.toiletBowlWinner || { enabled: false, amount: 25 },
                              playoffAppearance: prizes.playoffAppearance || { enabled: false, amount: 10 },
                              playoffWin: prizes.playoffWin || { enabled: false, amount: 25 },
                              championshipRunnerUp: prizes.championshipRunnerUp || { enabled: false, amount: 50 },
                            });
                          }}
                          data-testid="button-configure-prizes"
                        >
                          <Settings className="w-4 h-4" />
                          Configure Prizes
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md">
                        <DialogHeader>
                          <DialogTitle>Configure Dynasty Prizes</DialogTitle>
                          <DialogDescription>
                            Enable optional prizes and set amounts. Prizes are paid at season end.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="flex items-center justify-between p-3 border rounded-lg">
                            <div className="flex-1">
                              <p className="font-medium text-sm">Weekly High Scorer</p>
                              <p className="text-xs text-muted-foreground">Highest scoring team each week</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                <span className="text-sm">$</span>
                                <Input
                                  type="number"
                                  className="w-16 h-8"
                                  value={dynastyPrizesConfig.weeklyHighScorer.amount}
                                  onChange={(e) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    weeklyHighScorer: { ...prev.weeklyHighScorer, amount: Number(e.target.value) }
                                  }))}
                                  disabled={!dynastyPrizesConfig.weeklyHighScorer.enabled}
                                />
                              </div>
                              <Switch
                                checked={dynastyPrizesConfig.weeklyHighScorer.enabled}
                                onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                  ...prev,
                                  weeklyHighScorer: { ...prev.weeklyHighScorer, enabled: checked }
                                }))}
                                data-testid="switch-weekly-high-scorer"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 border rounded-lg">
                            <div className="flex-1">
                              <p className="font-medium text-sm">Most Points Scored</p>
                              <p className="text-xs text-muted-foreground">Season total points leader</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                <span className="text-sm">$</span>
                                <Input
                                  type="number"
                                  className="w-16 h-8"
                                  value={dynastyPrizesConfig.mostPointsScored.amount}
                                  onChange={(e) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    mostPointsScored: { ...prev.mostPointsScored, amount: Number(e.target.value) }
                                  }))}
                                  disabled={!dynastyPrizesConfig.mostPointsScored.enabled}
                                />
                              </div>
                              <Switch
                                checked={dynastyPrizesConfig.mostPointsScored.enabled}
                                onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                  ...prev,
                                  mostPointsScored: { ...prev.mostPointsScored, enabled: checked }
                                }))}
                                data-testid="switch-most-points"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 border rounded-lg">
                            <div className="flex-1">
                              <p className="font-medium text-sm">Best Record</p>
                              <p className="text-xs text-muted-foreground">Best regular season record</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                <span className="text-sm">$</span>
                                <Input
                                  type="number"
                                  className="w-16 h-8"
                                  value={dynastyPrizesConfig.bestRecord.amount}
                                  onChange={(e) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    bestRecord: { ...prev.bestRecord, amount: Number(e.target.value) }
                                  }))}
                                  disabled={!dynastyPrizesConfig.bestRecord.enabled}
                                />
                              </div>
                              <Switch
                                checked={dynastyPrizesConfig.bestRecord.enabled}
                                onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                  ...prev,
                                  bestRecord: { ...prev.bestRecord, enabled: checked }
                                }))}
                                data-testid="switch-best-record"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 border rounded-lg">
                            <div className="flex-1">
                              <p className="font-medium text-sm">Toilet Bowl Winner</p>
                              <p className="text-xs text-muted-foreground">Consolation bracket winner</p>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                <span className="text-sm">$</span>
                                <Input
                                  type="number"
                                  className="w-16 h-8"
                                  value={dynastyPrizesConfig.toiletBowlWinner.amount}
                                  onChange={(e) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    toiletBowlWinner: { ...prev.toiletBowlWinner, amount: Number(e.target.value) }
                                  }))}
                                  disabled={!dynastyPrizesConfig.toiletBowlWinner.enabled}
                                />
                              </div>
                              <Switch
                                checked={dynastyPrizesConfig.toiletBowlWinner.enabled}
                                onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                  ...prev,
                                  toiletBowlWinner: { ...prev.toiletBowlWinner, enabled: checked }
                                }))}
                                data-testid="switch-toilet-bowl"
                              />
                            </div>
                          </div>

                          <div className="pt-3 mt-3 border-t">
                            <p className="text-sm font-medium mb-2 flex items-center gap-2">
                              <Trophy className="w-4 h-4 text-primary" />
                              Playoff Bonus Pool
                            </p>
                            
                            <div className="flex items-center justify-between p-3 border rounded-lg mb-2">
                              <div className="flex-1">
                                <p className="font-medium text-sm">Playoff Appearance</p>
                                <p className="text-xs text-muted-foreground">Bonus for making playoffs</p>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1">
                                  <span className="text-sm">$</span>
                                  <Input
                                    type="number"
                                    className="w-16 h-8"
                                    value={dynastyPrizesConfig.playoffAppearance.amount}
                                    onChange={(e) => setDynastyPrizesConfig(prev => ({
                                      ...prev,
                                      playoffAppearance: { ...prev.playoffAppearance, amount: Number(e.target.value) }
                                    }))}
                                    disabled={!dynastyPrizesConfig.playoffAppearance.enabled}
                                    data-testid="input-playoff-appearance"
                                  />
                                </div>
                                <Switch
                                  checked={dynastyPrizesConfig.playoffAppearance.enabled}
                                  onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    playoffAppearance: { ...prev.playoffAppearance, enabled: checked }
                                  }))}
                                  data-testid="switch-playoff-appearance"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between p-3 border rounded-lg mb-2">
                              <div className="flex-1">
                                <p className="font-medium text-sm">Per Playoff Win</p>
                                <p className="text-xs text-muted-foreground">Bonus for each playoff victory</p>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1">
                                  <span className="text-sm">$</span>
                                  <Input
                                    type="number"
                                    className="w-16 h-8"
                                    value={dynastyPrizesConfig.playoffWin.amount}
                                    onChange={(e) => setDynastyPrizesConfig(prev => ({
                                      ...prev,
                                      playoffWin: { ...prev.playoffWin, amount: Number(e.target.value) }
                                    }))}
                                    disabled={!dynastyPrizesConfig.playoffWin.enabled}
                                    data-testid="input-playoff-win"
                                  />
                                </div>
                                <Switch
                                  checked={dynastyPrizesConfig.playoffWin.enabled}
                                  onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    playoffWin: { ...prev.playoffWin, enabled: checked }
                                  }))}
                                  data-testid="switch-playoff-win"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between p-3 border rounded-lg">
                              <div className="flex-1">
                                <p className="font-medium text-sm">Championship Runner-Up</p>
                                <p className="text-xs text-muted-foreground">Prize for 2nd in championship</p>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1">
                                  <span className="text-sm">$</span>
                                  <Input
                                    type="number"
                                    className="w-16 h-8"
                                    value={dynastyPrizesConfig.championshipRunnerUp.amount}
                                    onChange={(e) => setDynastyPrizesConfig(prev => ({
                                      ...prev,
                                      championshipRunnerUp: { ...prev.championshipRunnerUp, amount: Number(e.target.value) }
                                    }))}
                                    disabled={!dynastyPrizesConfig.championshipRunnerUp.enabled}
                                    data-testid="input-championship-runner-up"
                                  />
                                </div>
                                <Switch
                                  checked={dynastyPrizesConfig.championshipRunnerUp.enabled}
                                  onCheckedChange={(checked) => setDynastyPrizesConfig(prev => ({
                                    ...prev,
                                    championshipRunnerUp: { ...prev.championshipRunnerUp, enabled: checked }
                                  }))}
                                  data-testid="switch-championship-runner-up"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onClick={() => setDynastyPrizesOpen(false)}>
                            Cancel
                          </Button>
                          <Button 
                            onClick={() => updateDynastyPrizesMutation.mutate(dynastyPrizesConfig)}
                            disabled={updateDynastyPrizesMutation.isPending}
                            data-testid="button-save-prizes"
                          >
                            {updateDynastyPrizesMutation.isPending ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "Save Prizes"
                            )}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {weeklyWinners && weeklyWinners.length > 0 && (
                    <div className="pt-4 border-t">
                      <p className="text-sm font-medium mb-2 flex items-center gap-1">
                        <Trophy className="w-4 h-4 text-yellow-500" />
                        Weekly Winners ({league.season})
                      </p>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto">
                        {weeklyWinners.slice(0, 6).map((winner: any) => (
                          <div key={winner.id} className="flex items-center justify-between text-sm p-2 bg-muted/30 rounded">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">Wk {winner.week}</Badge>
                              <span>{winner.memberName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span>{winner.points} pts</span>
                              <span className="text-primary">{formatWithConversion(winner.amount, league.currency || "USD")}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {seasonAwards && seasonAwards.length > 0 && (
                    <div className="pt-4 border-t">
                      <p className="text-sm font-medium mb-2 flex items-center gap-1">
                        <Award className="w-4 h-4 text-primary" />
                        Season Awards ({league.season})
                      </p>
                      <div className="space-y-2">
                        {seasonAwards.map((award: any) => (
                          <div key={award.id} className="flex items-center justify-between text-sm p-2 bg-muted/30 rounded">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="text-xs">
                                {award.awardType.replace(/_/g, " ")}
                              </Badge>
                              <span>{award.memberName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span>{award.statValue}</span>
                              <span className="text-primary">{formatWithConversion(award.amount, league.currency || "USD")}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <Dialog open={addWeeklyWinnerOpen} onOpenChange={setAddWeeklyWinnerOpen}>
                      <DialogTrigger asChild>
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="flex-1 gap-1"
                          disabled={!(league.dynastyPrizes as any)?.weeklyHighScorer?.enabled}
                          data-testid="button-add-weekly-winner"
                        >
                          <Plus className="w-4 h-4" />
                          Add Weekly Winner
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add Weekly Winner</DialogTitle>
                          <DialogDescription>
                            Record this week's highest scoring team.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label>Week</Label>
                            <Input
                              type="number"
                              min={1}
                              max={17}
                              value={weeklyWinnerData.week}
                              onChange={(e) => setWeeklyWinnerData(prev => ({ ...prev, week: Number(e.target.value) }))}
                              data-testid="input-week"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Winner</Label>
                            <Select
                              value={weeklyWinnerData.memberId}
                              onValueChange={(value) => setWeeklyWinnerData(prev => ({ ...prev, memberId: value }))}
                            >
                              <SelectTrigger data-testid="select-winner">
                                <SelectValue placeholder="Select member" />
                              </SelectTrigger>
                              <SelectContent>
                                {league.members.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.displayName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Points Scored</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={weeklyWinnerData.points}
                              onChange={(e) => setWeeklyWinnerData(prev => ({ ...prev, points: Number(e.target.value) }))}
                              data-testid="input-points"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onClick={() => setAddWeeklyWinnerOpen(false)}>
                            Cancel
                          </Button>
                          <Button
                            onClick={() => {
                              const member = league.members.find(m => m.id === weeklyWinnerData.memberId);
                              if (member) {
                                addWeeklyWinnerMutation.mutate({
                                  week: weeklyWinnerData.week,
                                  memberId: weeklyWinnerData.memberId,
                                  memberName: member.displayName,
                                  points: weeklyWinnerData.points,
                                  amount: ((league.dynastyPrizes as any)?.weeklyHighScorer?.amount || 0) * 100,
                                });
                              }
                            }}
                            disabled={!weeklyWinnerData.memberId || addWeeklyWinnerMutation.isPending}
                            data-testid="button-save-weekly-winner"
                          >
                            {addWeeklyWinnerMutation.isPending ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "Save Winner"
                            )}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>

                    <Dialog open={addSeasonAwardOpen} onOpenChange={setAddSeasonAwardOpen}>
                      <DialogTrigger asChild>
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="flex-1 gap-1"
                          data-testid="button-add-season-award"
                        >
                          <Plus className="w-4 h-4" />
                          Add Season Award
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add Season Award</DialogTitle>
                          <DialogDescription>
                            Record a cumulative season award winner.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <Label>Award Type</Label>
                            <Select
                              value={seasonAwardData.awardType}
                              onValueChange={(value) => setSeasonAwardData(prev => ({ ...prev, awardType: value }))}
                            >
                              <SelectTrigger data-testid="select-award-type">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="most_points_scored">Most Points Scored</SelectItem>
                                <SelectItem value="best_record">Best Record</SelectItem>
                                <SelectItem value="playoff_winner">Playoff Winner</SelectItem>
                                <SelectItem value="toilet_bowl_winner">Toilet Bowl Winner</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Winner</Label>
                            <Select
                              value={seasonAwardData.memberId}
                              onValueChange={(value) => setSeasonAwardData(prev => ({ ...prev, memberId: value }))}
                            >
                              <SelectTrigger data-testid="select-award-winner">
                                <SelectValue placeholder="Select member" />
                              </SelectTrigger>
                              <SelectContent>
                                {league.members.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.displayName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Stat Value (e.g., "1,542.5 pts" or "12-2")</Label>
                            <Input
                              value={seasonAwardData.statValue}
                              onChange={(e) => setSeasonAwardData(prev => ({ ...prev, statValue: e.target.value }))}
                              placeholder="e.g., 1,542.5 pts"
                              data-testid="input-stat-value"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onClick={() => setAddSeasonAwardOpen(false)}>
                            Cancel
                          </Button>
                          <Button
                            onClick={() => {
                              const member = league.members.find(m => m.id === seasonAwardData.memberId);
                              const prizeKey = seasonAwardData.awardType === "most_points_scored" ? "mostPointsScored" 
                                : seasonAwardData.awardType === "best_record" ? "bestRecord"
                                : seasonAwardData.awardType === "playoff_winner" ? "playoffWinner"
                                : "toiletBowlWinner";
                              if (member) {
                                addSeasonAwardMutation.mutate({
                                  awardType: seasonAwardData.awardType,
                                  memberId: seasonAwardData.memberId,
                                  memberName: member.displayName,
                                  statValue: seasonAwardData.statValue,
                                  amount: ((league.dynastyPrizes as any)?.[prizeKey]?.amount || 0) * 100,
                                });
                              }
                            }}
                            disabled={!seasonAwardData.memberId || addSeasonAwardMutation.isPending}
                            data-testid="button-save-season-award"
                          >
                            {addSeasonAwardMutation.isPending ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "Save Award"
                            )}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "settings" && league.isCommissioner && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="w-5 h-5" />
                    Commissioner Settings
                  </CardTitle>
                  <CardDescription>
                    Manage co-commissioners, payout approvals, and view audit trail.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium flex items-center gap-1">
                          <Vote className="w-4 h-4" />
                          Payout Approval Mode
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {league.payoutApprovalMode === "majority_vote" 
                            ? "Payouts require majority member approval" 
                            : "Commissioner approves payouts directly"}
                        </p>
                      </div>
                      <Select 
                        value={league.payoutApprovalMode || "commissioner"}
                        onValueChange={(value) => updateSettingsMutation.mutate({ payoutApprovalMode: value })}
                      >
                        <SelectTrigger className="w-40" data-testid="select-approval-mode">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="commissioner">Commissioner</SelectItem>
                          <SelectItem value="majority_vote">Majority Vote</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {league.payoutApprovalMode === "majority_vote" && (
                      <>
                        <div className="flex items-center justify-between pl-5">
                          <div>
                            <p className="text-sm">Voting Deadline</p>
                            <p className="text-xs text-muted-foreground">Days members have to vote</p>
                          </div>
                          <Select 
                            value={String(league.votingDeadlineDays || 3)}
                            onValueChange={(value) => updateSettingsMutation.mutate({ votingDeadlineDays: parseInt(value) })}
                          >
                            <SelectTrigger className="w-20" data-testid="select-voting-days">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {[1, 2, 3, 5, 7, 14].map(days => (
                                <SelectItem key={days} value={String(days)}>{days}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center justify-between pl-5">
                          <div>
                            <p className="text-sm">Show Votes Publicly</p>
                            <p className="text-xs text-muted-foreground">Members can see who voted and how</p>
                          </div>
                          <Switch
                            checked={!!league.showVotesPublicly}
                            onCheckedChange={(checked) => updateSettingsMutation.mutate({ showVotesPublicly: checked } as any)}
                            data-testid="switch-show-votes-publicly"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="border-t pt-4 space-y-4">
                    <div>
                      <p className="font-medium flex items-center gap-2">
                        <Lock className="w-4 h-4" />
                        Fund Security Lock
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Lock funds to prevent payouts until season ends. All payments remain open during lock period.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Lock Funds On</label>
                        <input
                          type="date"
                          className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                          value={league.fundsLockDate ? new Date(league.fundsLockDate).toISOString().split('T')[0] : ''}
                          onChange={(e) => updateSettingsMutation.mutate({ fundsLockDate: e.target.value || null })}
                          data-testid="input-lock-date"
                        />
                        <p className="text-xs text-muted-foreground">Date when funds become locked</p>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Season End Date</label>
                        <input
                          type="date"
                          className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                          value={league.seasonEndDate ? new Date(league.seasonEndDate).toISOString().split('T')[0] : ''}
                          onChange={(e) => updateSettingsMutation.mutate({ seasonEndDate: e.target.value || null })}
                          data-testid="input-season-end-date"
                        />
                        <p className="text-xs text-muted-foreground">Date when payouts can resume</p>
                      </div>
                    </div>
                    {league.fundsLockDate && league.seasonEndDate && (
                      <div className="flex items-center gap-2 text-xs p-2 rounded-md bg-muted">
                        <Lock className="w-3 h-3" />
                        <span>
                          {new Date() >= new Date(league.fundsLockDate) && new Date() < new Date(league.seasonEndDate)
                            ? `Funds are currently LOCKED until ${new Date(league.seasonEndDate).toLocaleDateString()}`
                            : new Date() < new Date(league.fundsLockDate)
                              ? `Funds will lock on ${new Date(league.fundsLockDate).toLocaleDateString()}`
                              : `Lock period ended ${new Date(league.seasonEndDate).toLocaleDateString()}`
                          }
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="border-t pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="font-medium flex items-center gap-1">
                          <Shield className="w-4 h-4" />
                          Co-Commissioners
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Members with commissioner privileges
                        </p>
                      </div>
                      <Dialog open={coCommissionerDialogOpen} onOpenChange={setCoCommissionerDialogOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline" className="gap-1" data-testid="button-add-co-commissioner">
                            <Plus className="w-3 h-3" />
                            Add
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Add Co-Commissioner</DialogTitle>
                            <DialogDescription>
                              Select a paid member to grant co-commissioner privileges.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-3 max-h-[300px] overflow-y-auto">
                            {league.members
                              .filter(m => 
                                m.paymentStatus === "paid" && 
                                m.userId && 
                                m.userId !== league.commissionerId &&
                                !(league.coCommissionerIds as string[] || []).includes(m.userId)
                              )
                              .map((member) => (
                                <div 
                                  key={member.id}
                                  className="flex items-center justify-between p-3 border rounded-lg hover-elevate cursor-pointer"
                                  onClick={() => addCoCommissionerMutation.mutate({ memberId: member.id, memberName: member.displayName })}
                                  data-testid={`select-co-commissioner-${member.id}`}
                                >
                                  <div className="flex items-center gap-3">
                                    <Avatar className="h-8 w-8">
                                      <AvatarImage src={member.avatarUrl || undefined} />
                                      <AvatarFallback>{member.displayName[0]}</AvatarFallback>
                                    </Avatar>
                                    <span className="font-medium">{member.displayName}</span>
                                  </div>
                                  {addCoCommissionerMutation.isPending && (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  )}
                                </div>
                              ))}
                            {league.members.filter(m => 
                              m.paymentStatus === "paid" && 
                              m.userId && 
                              m.userId !== league.commissionerId &&
                              !(league.coCommissionerIds as string[] || []).includes(m.userId)
                            ).length === 0 && (
                              <p className="text-sm text-muted-foreground text-center py-4">
                                No eligible members to add as co-commissioner
                              </p>
                            )}
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                    
                    {(league.coCommissionerIds as string[] || []).length > 0 ? (
                      <div className="space-y-2">
                        {(league.coCommissionerIds as string[]).map((coCommId) => {
                          const member = league.members.find(m => m.userId === coCommId);
                          return (
                            <div 
                              key={coCommId}
                              className="flex items-center justify-between p-2 bg-muted/30 rounded-lg"
                              data-testid={`co-commissioner-${coCommId}`}
                            >
                              <div className="flex items-center gap-2">
                                <Avatar className="h-6 w-6">
                                  <AvatarImage src={member?.avatarUrl || undefined} />
                                  <AvatarFallback className="text-xs">
                                    {member?.displayName?.[0] || "?"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-sm">{member?.displayName || "Unknown"}</span>
                                <Badge variant="secondary" className="text-xs">Co-Commissioner</Badge>
                              </div>
                              <AlertDialog open={confirmRemoveCoCommissioner?.id === coCommId} onOpenChange={(open) => { if (!open) setConfirmRemoveCoCommissioner(null); }}>
                                <AlertDialogTrigger asChild>
                                  <Button 
                                    size="icon" 
                                    variant="ghost"
                                    onClick={() => setConfirmRemoveCoCommissioner({ id: coCommId, name: member?.displayName || "Unknown" })}
                                    disabled={removeCoCommissionerMutation.isPending}
                                    data-testid={`button-remove-co-commissioner-${coCommId}`}
                                  >
                                    {removeCoCommissionerMutation.isPending ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3 h-3 text-destructive" />
                                    )}
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Remove {confirmRemoveCoCommissioner?.name} as co-commissioner?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      They will lose all commissioner privileges.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel data-testid={`button-cancel-remove-co-commissioner-${coCommId}`}>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => {
                                        removeCoCommissionerMutation.mutate(coCommId);
                                        setConfirmRemoveCoCommissioner(null);
                                      }}
                                      data-testid={`button-confirm-remove-co-commissioner-${coCommId}`}
                                    >
                                      Remove
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-2">
                        No co-commissioners assigned
                      </p>
                    )}
                  </div>

                  <div className="border-t pt-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium flex items-center gap-1">
                          <ArrowRightLeft className="w-4 h-4" />
                          Transfer Commissioner
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Hand over all commissioner powers to another member
                        </p>
                      </div>
                      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline" className="gap-1" data-testid="button-transfer-commissioner">
                            Transfer
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Transfer Commissioner Powers</DialogTitle>
                            <DialogDescription>
                              This will transfer all commissioner powers to the selected member. You will no longer be the commissioner of this league. This action cannot be undone.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div>
                              <Label className="text-sm font-medium">Reason (optional)</Label>
                              <Textarea
                                placeholder="Why are you transferring commissioner powers?"
                                value={transferReason}
                                onChange={(e) => setTransferReason(e.target.value)}
                                className="mt-1"
                                data-testid="input-transfer-reason"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-sm font-medium">Select New Commissioner</Label>
                              <div className="max-h-[250px] overflow-y-auto space-y-2">
                                {league.members
                                  .filter(m => m.userId && m.userId !== league.commissionerId)
                                  .map((member) => (
                                    <AlertDialog key={member.id} open={confirmTransferTo?.id === member.id} onOpenChange={(open) => { if (!open) setConfirmTransferTo(null); }}>
                                      <AlertDialogTrigger asChild>
                                        <div
                                          className="flex items-center justify-between p-3 border rounded-lg hover-elevate cursor-pointer"
                                          onClick={() => setConfirmTransferTo({ id: member.id, userId: member.userId!, name: member.displayName })}
                                          data-testid={`select-new-commissioner-${member.id}`}
                                        >
                                          <div className="flex items-center gap-3">
                                            <Avatar className="h-8 w-8">
                                              <AvatarImage src={member.avatarUrl || undefined} />
                                              <AvatarFallback>{member.displayName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div>
                                              <span className="font-medium">{member.displayName}</span>
                                              {member.paymentStatus === "paid" && (
                                                <Badge variant="secondary" className="ml-2 text-xs">Paid</Badge>
                                              )}
                                            </div>
                                          </div>
                                          {transferCommissionerMutation.isPending && (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                          )}
                                        </div>
                                      </AlertDialogTrigger>
                                      <AlertDialogContent>
                                        <AlertDialogHeader>
                                          <AlertDialogTitle>Transfer ownership to {confirmTransferTo?.name}?</AlertDialogTitle>
                                          <AlertDialogDescription>
                                            This action cannot be undone. You will become a regular member.
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel data-testid={`button-cancel-transfer-${member.id}`}>Cancel</AlertDialogCancel>
                                          <AlertDialogAction
                                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                            onClick={() => {
                                              if (confirmTransferTo) {
                                                transferCommissionerMutation.mutate({
                                                  newCommissionerId: confirmTransferTo.userId,
                                                  newCommissionerName: confirmTransferTo.name,
                                                  reason: transferReason || undefined,
                                                });
                                              }
                                              setConfirmTransferTo(null);
                                            }}
                                            data-testid={`button-confirm-transfer-${member.id}`}
                                          >
                                            Transfer Ownership
                                          </AlertDialogAction>
                                        </AlertDialogFooter>
                                      </AlertDialogContent>
                                    </AlertDialog>
                                  ))}
                                {league.members.filter(m => m.userId && m.userId !== league.commissionerId).length === 0 && (
                                  <p className="text-sm text-muted-foreground text-center py-4">
                                    No eligible members to transfer to
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <Dialog open={auditLogOpen} onOpenChange={setAuditLogOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="w-full gap-1" data-testid="button-view-audit-log">
                          <ScrollText className="w-4 h-4" />
                          View Audit Trail
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl">
                        <DialogHeader>
                          <DialogTitle>Audit Trail</DialogTitle>
                          <DialogDescription>
                            Complete history of commissioner actions
                          </DialogDescription>
                        </DialogHeader>
                        <div className="max-h-[400px] overflow-y-auto space-y-2">
                          {auditLogs && auditLogs.length > 0 ? (
                            auditLogs.map((log: any) => (
                              <div 
                                key={log.id}
                                className="p-3 border rounded-lg text-sm"
                                data-testid={`audit-log-${log.id}`}
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-medium">{log.userName}</span>
                                  <span className="text-xs text-muted-foreground">
                                    {format(new Date(log.createdAt), "MMM d, h:mm a")}
                                  </span>
                                </div>
                                <p className="text-muted-foreground capitalize">
                                  {log.action.replace(/_/g, " ")}
                                </p>
                                {log.details && (
                                  <pre className="text-xs mt-1 p-2 bg-muted rounded overflow-x-auto">
                                    {JSON.stringify(log.details, null, 2)}
                                  </pre>
                                )}
                              </div>
                            ))
                          ) : (
                            <p className="text-center text-muted-foreground py-8">
                              No audit trail entries yet
                            </p>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "settings" && league.isCommissioner && (
              <Card data-testid="card-sync-rosters">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <RefreshCw className="w-5 h-5" />
                    Sleeper Roster Sync
                  </CardTitle>
                  <CardDescription>
                    Import any new members from your Sleeper league that aren't already in the roster.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    onClick={() => syncRostersMutation.mutate()}
                    disabled={syncRostersMutation.isPending}
                    className="gap-2"
                    data-testid="button-sync-rosters"
                  >
                    {syncRostersMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    Sync Rosters from Sleeper
                  </Button>
                </CardContent>
              </Card>
            )}

            {activeTab === "settings" && league.isCommissioner && (
              <Card data-testid="card-payment-reminders">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="w-5 h-5" />
                    Payment Reminders
                  </CardTitle>
                  <CardDescription>
                    Configure automatic reminders for unpaid members.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>Reminder Frequency</Label>
                    <Select
                      value={reminderFrequency}
                      onValueChange={(value) => {
                        setReminderFrequency(value);
                        updateReminderSettingsMutation.mutate({
                          reminderFrequencyDays: value === "none" ? null : parseInt(value),
                          collectionDeadline: reminderDeadline || null,
                          reminderMessageTemplate: reminderMessage || null,
                        });
                      }}
                    >
                      <SelectTrigger data-testid="select-reminder-frequency">
                        <SelectValue placeholder="Select frequency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="3">Every 3 days</SelectItem>
                        <SelectItem value="7">Every 7 days</SelectItem>
                        <SelectItem value="14">Every 14 days</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">How often unpaid members receive payment reminders</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Collection Deadline</Label>
                    <input
                      type="date"
                      className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
                      value={reminderDeadline}
                      onChange={(e) => {
                        setReminderDeadline(e.target.value);
                        updateReminderSettingsMutation.mutate({
                          reminderFrequencyDays: reminderFrequency === "none" ? null : parseInt(reminderFrequency),
                          collectionDeadline: e.target.value || null,
                          reminderMessageTemplate: reminderMessage || null,
                        });
                      }}
                      data-testid="input-collection-deadline"
                    />
                    <p className="text-xs text-muted-foreground">Final date to collect all payments</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Custom Reminder Message</Label>
                    <Textarea
                      value={reminderMessage}
                      onChange={(e) => setReminderMessage(e.target.value)}
                      onBlur={() => {
                        updateReminderSettingsMutation.mutate({
                          reminderFrequencyDays: reminderFrequency === "none" ? null : parseInt(reminderFrequency),
                          collectionDeadline: reminderDeadline || null,
                          reminderMessageTemplate: reminderMessage || null,
                        });
                      }}
                      placeholder="Hi {memberName}, your payment of {amount} for {leagueName} is due. Please pay as soon as possible."
                      className="min-h-[100px]"
                      data-testid="textarea-reminder-message"
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs text-muted-foreground">Available merge fields:</p>
                      <Badge variant="secondary" data-testid="badge-merge-memberName">{"{memberName}"}</Badge>
                      <Badge variant="secondary" data-testid="badge-merge-leagueName">{"{leagueName}"}</Badge>
                      <Badge variant="secondary" data-testid="badge-merge-amount">{"{amount}"}</Badge>
                    </div>
                  </div>

                  {updateReminderSettingsMutation.isPending && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === "payments" && league.isCommissioner && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="w-5 h-5 text-amber-500" />
                    Pending New Members
                    {pendingMembers && pendingMembers.filter(p => p.status === "paid").length > 0 && (
                      <Badge variant="secondary">{pendingMembers.filter(p => p.status === "paid").length}</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    People who paid to reserve a spot but haven't joined on Sleeper yet
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingMembers && pendingMembers.filter(p => p.status === "paid").length > 0 ? (
                    pendingMembers.filter(p => p.status === "paid").map((pending) => (
                      <PendingMemberCard 
                        key={pending.id}
                        pending={pending}
                        leagueId={leagueId!}
                        onRefund={(pendingId, reason) => refundPendingMutation.mutate({ pendingId, reason })}
                        isRefunding={refundingPendingId === pending.id}
                      />
                    ))
                  ) : (
                    <div className="text-center py-8">
                      <Clock className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-muted-foreground">No pending members awaiting Sleeper join</p>
                      <p className="text-sm text-muted-foreground/70 mt-1">
                        New members who pay before joining the Sleeper league will appear here
                      </p>
                    </div>
                  )}
                  {pendingMembers && pendingMembers.some(p => p.status === "refunded") && (
                    <details className="mt-4">
                      <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
                        Show refunded ({pendingMembers.filter(p => p.status === "refunded").length})
                      </summary>
                      <div className="mt-2 space-y-2">
                        {pendingMembers.filter(p => p.status === "refunded").map((pending) => (
                          <div 
                            key={pending.id} 
                            className="flex items-center justify-between p-2 border rounded-lg opacity-60"
                          >
                            <span className="text-sm">{pending.sleeperUsername}</span>
                            <Badge variant="outline">Refunded</Badge>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === "settings" && league.isCommissioner && league.leagueType === "dynasty" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2">
                      <ArrowRightLeft className="w-5 h-5" />
                      Draft Pick Trade Tracker
                    </span>
                    <Dialog open={addTradeOpen} onOpenChange={setAddTradeOpen}>
                      <DialogTrigger asChild>
                        <Button size="sm" className="gap-1" data-testid="button-add-trade">
                          <Plus className="w-3 h-3" />
                          Add Trade
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add Draft Pick Trade</DialogTitle>
                          <DialogDescription>
                            Record a future draft pick trade. Payment will be required if the trading team hasn't paid for that season yet.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label>Season Year</Label>
                            <Input
                              type="number"
                              value={newTradeData.seasonYear}
                              onChange={(e) => setNewTradeData({ ...newTradeData, seasonYear: e.target.value })}
                              min={new Date().getFullYear() + 1}
                              data-testid="input-trade-year"
                            />
                          </div>
                          <div>
                            <Label>Pick Round</Label>
                            <Select
                              value={String(newTradeData.round)}
                              onValueChange={(value) => setNewTradeData({ ...newTradeData, round: parseInt(value) })}
                            >
                              <SelectTrigger data-testid="select-trade-round">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {[1, 2, 3, 4, 5, 6].map(round => (
                                  <SelectItem key={round} value={String(round)}>Round {round}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Original Owner (trading away pick)</Label>
                            <Select
                              value={newTradeData.fromMemberId}
                              onValueChange={(value) => setNewTradeData({ ...newTradeData, fromMemberId: value })}
                            >
                              <SelectTrigger data-testid="select-trade-from">
                                <SelectValue placeholder="Select team trading pick" />
                              </SelectTrigger>
                              <SelectContent>
                                {league.members.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.displayName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Receiving Team (acquiring pick)</Label>
                            <Select
                              value={newTradeData.toMemberId}
                              onValueChange={(value) => setNewTradeData({ ...newTradeData, toMemberId: value })}
                            >
                              <SelectTrigger data-testid="select-trade-to">
                                <SelectValue placeholder="Select team receiving pick" />
                              </SelectTrigger>
                              <SelectContent>
                                {league.members.filter(m => m.id !== newTradeData.fromMemberId).map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.displayName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Notes (optional)</Label>
                            <Textarea
                              value={newTradeData.notes}
                              onChange={(e) => setNewTradeData({ ...newTradeData, notes: e.target.value })}
                              placeholder="Additional trade details..."
                              data-testid="input-trade-notes"
                            />
                          </div>
                          <Button
                            className="w-full"
                            disabled={!newTradeData.fromMemberId || !newTradeData.toMemberId || addTradeMutation.isPending}
                            onClick={() => addTradeMutation.mutate({
                              seasonYear: newTradeData.seasonYear,
                              fromMemberId: newTradeData.fromMemberId,
                              toMemberId: newTradeData.toMemberId,
                              pickDetails: { round: newTradeData.round },
                              notes: newTradeData.notes || undefined,
                            })}
                            data-testid="button-submit-trade"
                          >
                            {addTradeMutation.isPending ? (
                              <><Loader2 className="w-4 h-4 animate-spin mr-2" />Recording...</>
                            ) : (
                              "Record Trade"
                            )}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </CardTitle>
                  <CardDescription>
                    Track future draft pick trades and enforce payment requirements.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div>
                      <p className="font-medium text-sm">Allow Future Pick Trades</p>
                      <p className="text-xs text-muted-foreground">
                        Enable automatic tracking of trades involving future draft picks
                      </p>
                    </div>
                    <Switch
                      checked={league.allowFuturePickTrades || tradeSettings.allowFuturePickTrades}
                      onCheckedChange={(checked) => {
                        setTradeSettings(prev => ({ ...prev, allowFuturePickTrades: checked }));
                        updateTradeSettingsMutation.mutate({ allowFuturePickTrades: checked });
                      }}
                      data-testid="switch-allow-trades"
                    />
                  </div>

                  {(league.allowFuturePickTrades || tradeSettings.allowFuturePickTrades) && (
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">Payment Deadline</p>
                        <p className="text-xs text-muted-foreground">
                          Days to pay before trade is denied
                        </p>
                      </div>
                      <Select
                        value={String(league.tradePaymentDeadlineDays || tradeSettings.tradePaymentDeadlineDays)}
                        onValueChange={(value) => {
                          const days = parseInt(value);
                          setTradeSettings(prev => ({ ...prev, tradePaymentDeadlineDays: days }));
                          updateTradeSettingsMutation.mutate({ tradePaymentDeadlineDays: days });
                        }}
                      >
                        <SelectTrigger className="w-24" data-testid="select-deadline-days">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 2, 3, 5, 7, 14].map(days => (
                            <SelectItem key={days} value={String(days)}>{days} days</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {trades && trades.length > 0 ? (
                    <div className="space-y-3 border-t pt-4">
                      <p className="text-sm font-medium">Recent Trades</p>
                      {trades.map((trade: any) => (
                        <div 
                          key={trade.id} 
                          className="p-3 border rounded-lg space-y-2"
                          data-testid={`trade-${trade.id}`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Badge variant={
                                trade.status === "approved" ? "default" :
                                trade.status === "denied" ? "destructive" :
                                trade.status === "reversed" ? "outline" :
                                "secondary"
                              }>
                                {trade.status.replace("_", " ")}
                              </Badge>
                              <span className="text-sm font-medium">
                                {trade.seasonYear} Round {trade.pickDetails?.round}
                              </span>
                            </div>
                            {trade.paymentDeadline && trade.status === "pending_payment" && (
                              <span className="text-xs text-muted-foreground">
                                Due: {format(new Date(trade.paymentDeadline), "MMM d")}
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <span className="font-medium">{trade.fromMemberName}</span>
                            {" → "}
                            <span className="font-medium">{trade.toMemberName}</span>
                          </div>
                          {trade.requiresPayment && trade.status === "pending_payment" && (
                            <div className="flex items-center gap-2 mt-2">
                              <Badge variant="outline" className="gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Payment Required: {formatWithConversion(trade.paymentAmount || 0, league.currency || "USD")}
                              </Badge>
                              <div className="flex gap-1 ml-auto">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => resolveTradeMutation.mutate({ tradeId: trade.id, action: "approve" })}
                                  data-testid={`approve-trade-${trade.id}`}
                                >
                                  <Check className="w-3 h-3" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    const reason = prompt("Reason for denial:");
                                    if (reason !== null) {
                                      resolveTradeMutation.mutate({ tradeId: trade.id, action: "deny", reason });
                                    }
                                  }}
                                  data-testid={`deny-trade-${trade.id}`}
                                >
                                  <X className="w-3 h-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                          {trade.notes && (
                            <p className="text-xs text-muted-foreground mt-1">{trade.notes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-muted-foreground text-sm">
                      No draft pick trades recorded yet
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === "payments" && league.status !== "draft" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2">
                      <DollarSign className="w-5 h-5" />
                      Payout Proposals
                    </span>
                    {league.isCommissioner && !fundsAreLocked && (
                      <Dialog open={proposalDialogOpen} onOpenChange={(open) => {
                        setProposalDialogOpen(open);
                        if (open && league.payoutStructure && league.payoutStructure.length > 0) {
                          const totalPotValue = league.totalPot || (league.buyIn * league.totalMembers);
                          const prefilled = league.payoutStructure.map((ps) => ({
                            place: ps.place,
                            memberId: "",
                            amount: ps.amount ? ps.amount : (ps.percentage ? Math.round(totalPotValue * ps.percentage / 100) : 0),
                          }));
                          if (prefilled.length > 0) {
                            setProposalPayouts(prefilled);
                          }
                        }
                      }}>
                        <DialogTrigger asChild>
                          <Button size="sm" className="gap-1" data-testid="button-create-proposal">
                            <Plus className="w-3 h-3" />
                            Create
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-lg">
                          <DialogHeader>
                            <DialogTitle>Create Payout Proposal</DialogTitle>
                            <DialogDescription>
                              {league.payoutApprovalMode === "majority_vote"
                                ? "Members will vote to approve this proposal."
                                : "You will need to approve this payout after creating it."}
                            </DialogDescription>
                          </DialogHeader>
                          {league.payoutStructure && league.payoutStructure.length > 0 && (
                            <div className="flex items-center gap-2 p-2 rounded-md bg-muted/50 text-xs text-muted-foreground" data-testid="text-autofill-notice">
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Amounts auto-filled from league payout structure. Adjust as needed.</span>
                            </div>
                          )}
                          {(() => {
                            const potValue = league.totalPot || (league.buyIn * league.totalMembers);
                            const presets = [
                              {
                                label: "Winner-Take-All",
                                apply: () => setProposalPayouts([{ place: 1, memberId: proposalPayouts[0]?.memberId || "", amount: potValue }]),
                              },
                              {
                                label: "Top 2 (60/40)",
                                apply: () => setProposalPayouts([
                                  { place: 1, memberId: proposalPayouts[0]?.memberId || "", amount: Math.round(potValue * 0.6) },
                                  { place: 2, memberId: proposalPayouts[1]?.memberId || "", amount: Math.round(potValue * 0.4) },
                                ]),
                              },
                              {
                                label: "Top 3 (50/30/20)",
                                apply: () => setProposalPayouts([
                                  { place: 1, memberId: proposalPayouts[0]?.memberId || "", amount: Math.round(potValue * 0.5) },
                                  { place: 2, memberId: proposalPayouts[1]?.memberId || "", amount: Math.round(potValue * 0.3) },
                                  { place: 3, memberId: proposalPayouts[2]?.memberId || "", amount: Math.round(potValue * 0.2) },
                                ]),
                              },
                              {
                                label: "Last Place −$20",
                                apply: () => {
                                  const current = proposalPayouts.length > 0 ? [...proposalPayouts] : [
                                    { place: 1, memberId: "", amount: 0 },
                                    { place: 2, memberId: "", amount: 0 },
                                    { place: 3, memberId: "", amount: 0 },
                                  ];
                                  const lastPlace = current.length + 1;
                                  setProposalPayouts([...current, { place: lastPlace, memberId: "", amount: -20 }]);
                                },
                              },
                            ];
                            return (
                              <div className="space-y-1" data-testid="section-payout-presets">
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Info className="w-3 h-3" />
                                  Quick presets — click to auto-fill amounts
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {presets.map((preset) => (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={preset.apply}
                                      className="px-2.5 py-1 rounded-md border border-border text-xs font-medium hover:bg-muted/70 transition-colors"
                                      data-testid={`preset-${preset.label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
                                    >
                                      {preset.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                          <div className="space-y-4 max-h-[400px] overflow-y-auto">
                            {proposalPayouts.map((payout, index) => (
                              <div key={index} className="flex items-center gap-3">
                                <div className="w-16">
                                  <Badge variant="outline">{index + 1}{index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"}</Badge>
                                </div>
                                <Select 
                                  value={payout.memberId} 
                                  onValueChange={(value) => {
                                    const updated = [...proposalPayouts];
                                    updated[index].memberId = value;
                                    setProposalPayouts(updated);
                                  }}
                                >
                                  <SelectTrigger className="flex-1" data-testid={`select-winner-${index}`}>
                                    <SelectValue placeholder="Select winner" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {league.members.filter(m => m.paymentStatus === "paid").map((member) => (
                                      <SelectItem key={member.id} value={member.id}>
                                        {member.displayName}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <div className="flex items-center gap-1">
                                  <span className="text-muted-foreground">$</span>
                                  <Input 
                                    type="number" 
                                    className="w-24"
                                    value={payout.amount || ""}
                                    onChange={(e) => {
                                      const updated = [...proposalPayouts];
                                      updated[index].amount = parseInt(e.target.value) || 0;
                                      setProposalPayouts(updated);
                                    }}
                                    placeholder="Amount"
                                    data-testid={`input-amount-${index}`}
                                  />
                                </div>
                                {index >= 3 && (
                                  <Button 
                                    size="icon" 
                                    variant="ghost"
                                    onClick={() => {
                                      const updated = proposalPayouts.filter((_, i) => i !== index);
                                      setProposalPayouts(updated);
                                    }}
                                  >
                                    <X className="w-3 h-3" />
                                  </Button>
                                )}
                              </div>
                            ))}
                            <Button 
                              variant="outline" 
                              size="sm"
                              className="w-full gap-1"
                              onClick={() => setProposalPayouts([...proposalPayouts, { place: proposalPayouts.length + 1, memberId: "", amount: 0 }])}
                            >
                              <Plus className="w-3 h-3" />
                              Add Place
                            </Button>
                            
                            {(() => {
                              const totalPot = league.totalPot || 0;
                              const assignedTotal = proposalPayouts.reduce((sum, p) => sum + (p.amount || 0), 0);
                              const remaining = totalPot - assignedTotal;
                              const isOverBudget = remaining < 0;
                              
                              return (
                                <div className={`p-3 rounded-lg border ${isOverBudget ? "bg-destructive/10 border-destructive/20" : "bg-muted/50 border-muted"}`} data-testid="pot-balance-display">
                                  <div className="flex items-center justify-between text-sm mb-2">
                                    <span className="text-muted-foreground">Total Pot</span>
                                    <span className="font-medium">{formatWithConversion(totalPot * 100, league.currency || "USD")}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-sm mb-2">
                                    <span className="text-muted-foreground">Assigned</span>
                                    <span className="font-medium">{formatWithConversion(assignedTotal * 100, league.currency || "USD")}</span>
                                  </div>
                                  <div className={`flex items-center justify-between text-sm font-medium pt-2 border-t ${isOverBudget ? "text-destructive" : remaining === 0 ? "text-green-600" : "text-primary"}`}>
                                    <span>Remaining</span>
                                    <span>{formatWithConversion(Math.abs(remaining) * 100, league.currency || "USD")}{isOverBudget && " over"}</span>
                                  </div>
                                  {isOverBudget && (
                                    <p className="text-xs text-destructive mt-2">
                                      Payouts exceed total pot. Please adjust amounts.
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                            
                            <div>
                              <label className="text-sm font-medium mb-2 block">Notes (optional)</label>
                              <Input 
                                value={proposalNotes}
                                onChange={(e) => setProposalNotes(e.target.value)}
                                placeholder="Any notes about this payout..."
                                data-testid="input-proposal-notes"
                              />
                            </div>
                          </div>
                          <div className="flex gap-2 justify-end pt-4">
                            <Button variant="outline" onClick={() => setProposalDialogOpen(false)}>
                              Cancel
                            </Button>
                            <Button 
                              disabled={createProposalMutation.isPending || proposalPayouts.filter(p => p.memberId && p.amount > 0).length === 0}
                              onClick={() => {
                                const validPayouts = proposalPayouts
                                  .filter(p => p.memberId && p.amount > 0)
                                  .map(p => ({
                                    place: p.place,
                                    memberId: p.memberId,
                                    memberName: league.members.find(m => m.id === p.memberId)?.displayName,
                                    amount: p.amount * 100,
                                  }));
                                createProposalMutation.mutate({ payouts: validPayouts, notes: proposalNotes || undefined });
                                setProposalDialogOpen(false);
                                setProposalPayouts([
                                  { place: 1, memberId: "", amount: 0 },
                                  { place: 2, memberId: "", amount: 0 },
                                  { place: 3, memberId: "", amount: 0 },
                                ]);
                                setProposalNotes("");
                              }}
                              data-testid="button-submit-proposal"
                            >
                              {createProposalMutation.isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                "Create Proposal"
                              )}
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {league.payoutApprovalMode === "majority_vote"
                      ? "Payouts require majority approval from paid members"
                      : "Commissioner-approved payouts"}
                  </CardDescription>
                </CardHeader>
                {fundsAreLocked && (
                  <LockCountdown seasonEndDate={new Date(league.seasonEndDate!)} />
                )}
                <CardContent>
                  {/* Awaiting-vote banner for members */}
                  {!isCommissioner && payoutProposals && payoutProposals.some((p: any) => {
                    const hasVoted = p.votes?.some((v: any) => v.userId === user?.id);
                    return p.status === "pending" && !hasVoted && league.payoutApprovalMode === "majority_vote";
                  }) && (
                    <div className="flex items-center gap-3 p-3 mb-4 rounded-lg bg-amber-500/10 border border-amber-500/30" data-testid="banner-awaiting-vote">
                      <Vote className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-amber-700 dark:text-amber-400">Your vote is needed</p>
                        <p className="text-xs text-muted-foreground">A payout proposal is awaiting your approval below.</p>
                      </div>
                    </div>
                  )}
                  {payoutProposals && payoutProposals.length > 0 ? (
                    <div className="space-y-4">
                      {payoutProposals.map((proposal: any) => {
                        const userMember = league.members.find(m => m.userId === user?.id);
                        const hasVoted = proposal.votes?.some((v: any) => v.userId === user?.id);
                        const approveVotes = proposal.votes?.filter((v: any) => v.vote === "approve").length || 0;
                        const denyVotes = proposal.votes?.filter((v: any) => v.vote === "deny").length || 0;
                        const isPending = proposal.status === "pending";
                        const isApproved = proposal.status === "approved";
                        const isDenied = proposal.status === "denied";
                        const deadlinePassed = isPast(new Date(proposal.votingDeadline));

                        return (
                          <div 
                            key={proposal.id}
                            className={`p-4 border rounded-lg ${isApproved ? "border-primary/30 bg-primary/5" : isDenied ? "border-destructive/30 bg-destructive/5" : ""}`}
                            data-testid={`proposal-${proposal.id}`}
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm text-muted-foreground">
                                    By {proposal.proposedByName}
                                  </span>
                                  <Badge variant={isApproved ? "default" : isDenied ? "destructive" : "secondary"}>
                                    {proposal.status}
                                    {proposal.autoApproved && " (auto)"}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {format(new Date(proposal.createdAt), "MMM d, h:mm a")}
                                </p>
                              </div>
                              {isPending && league.payoutApprovalMode === "majority_vote" && (
                                <div className="text-right">
                                  <p className="text-xs text-muted-foreground">Voting ends</p>
                                  <p className={`text-sm ${deadlinePassed ? "text-destructive" : ""}`}>
                                    {deadlinePassed ? "Deadline passed" : formatDistanceToNow(new Date(proposal.votingDeadline), { addSuffix: true })}
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="space-y-1 mb-3">
                              {(proposal.payouts as any[]).map((payout: any, idx: number) => (
                                <div key={idx} className="flex items-center justify-between text-sm">
                                  <span>{idx + 1}. {payout.memberName}</span>
                                  <span className="font-medium">{formatWithConversion(payout.amount, league.currency || "USD")}</span>
                                </div>
                              ))}
                            </div>

                            {proposal.notes && (
                              <p className="text-xs text-muted-foreground italic mb-3">{proposal.notes}</p>
                            )}

                            {isPending && league.payoutApprovalMode === "majority_vote" && (
                              <div className="border-t pt-3">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-sm" data-testid={`text-vote-totals-${proposal.id}`}>Votes: {approveVotes} approve, {denyVotes} deny</span>
                                </div>
                                {league.showVotesPublicly && proposal.votes && proposal.votes.length > 0 && (
                                  <div className="mb-3 space-y-1" data-testid={`votes-public-list-${proposal.id}`}>
                                    {proposal.votes.map((v: any) => (
                                      <div key={v.id} className="flex items-center justify-between text-xs p-1.5 rounded bg-muted">
                                        <span className="font-medium" data-testid={`text-voter-name-${v.id}`}>{v.userName || "Member"}</span>
                                        <div className="flex items-center gap-2">
                                          <Badge variant={v.vote === "approve" ? "default" : "destructive"} data-testid={`badge-vote-${v.id}`}>
                                            {v.vote === "approve" ? "Approve" : "Deny"}
                                          </Badge>
                                          {v.reason && (
                                            <span className="text-muted-foreground italic max-w-[200px] truncate" data-testid={`text-vote-reason-${v.id}`} title={v.reason}>
                                              {v.reason}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {userMember && userMember.paymentStatus === "paid" && !hasVoted && (
                                  <VoteActions proposalId={proposal.id} voteMutation={voteMutation} />
                                )}
                                {hasVoted && (
                                  <p className="text-sm text-muted-foreground text-center">
                                    <Check className="w-4 h-4 inline mr-1" />
                                    You have voted
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Commissioner approval mode - include co-commissioners */}
                            {isPending && league.payoutApprovalMode === "commissioner" && (league.isCommissioner || (league.coCommissionerIds as string[] || []).includes(user?.id || "")) && (
                              <div className="border-t pt-3">
                                <p className="text-sm text-muted-foreground mb-2">
                                  As commissioner, you must approve this payout before funds are distributed.
                                </p>
                                <Button 
                                  className="w-full gap-2"
                                  disabled={commissionerApproveMutation.isPending}
                                  onClick={() => commissionerApproveMutation.mutate(proposal.id)}
                                  data-testid={`button-commissioner-approve-${proposal.id}`}
                                >
                                  {commissionerApproveMutation.isPending ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Check className="w-4 h-4" />
                                  )}
                                  Approve Payout
                                </Button>
                              </div>
                            )}
                            
                            {isPending && league.payoutApprovalMode === "commissioner" && !(league.isCommissioner || (league.coCommissionerIds as string[] || []).includes(user?.id || "")) && (
                              <div className="border-t pt-3">
                                <p className="text-sm text-muted-foreground text-center">
                                  Waiting for commissioner approval
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-muted-foreground">
                      <DollarSign className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>No payout proposals yet</p>
                      {league.isCommissioner && (
                        <p className="text-sm mt-1">Create one when the season ends</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            <Dialog open={claimDialogOpen} onOpenChange={setClaimDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Assign Orphan Team</DialogTitle>
                  <DialogDescription>
                    {selectedMember && (
                      <>
                        Transfer {selectedMember.displayName}'s team to a new owner.
                        {selectedMember.paidYearsRemaining && selectedMember.paidYearsRemaining > 0 && (
                          <span className="block mt-1 text-primary">
                            {selectedMember.paidYearsRemaining} prepaid year{selectedMember.paidYearsRemaining > 1 ? "s" : ""} will transfer to new owner.
                          </span>
                        )}
                      </>
                    )}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">New Owner Name</label>
                    <Input 
                      placeholder="Enter new owner's name"
                      value={newOwnerName}
                      onChange={(e) => setNewOwnerName(e.target.value)}
                      data-testid="input-new-owner-name"
                    />
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" onClick={() => {
                      setClaimDialogOpen(false);
                      setSelectedMember(null);
                      setNewOwnerName("");
                    }}>
                      Cancel
                    </Button>
                    <Button 
                      disabled={!newOwnerName.trim() || claimOrphanMutation.isPending}
                      onClick={() => selectedMember && claimOrphanMutation.mutate({ 
                        memberId: selectedMember.id, 
                        newOwnerName: newOwnerName.trim() 
                      })}
                      data-testid="button-confirm-claim"
                    >
                      {claimOrphanMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Transfer Team"
                      )}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <div className="lg:w-96 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2">
                    Members
                    {league.isCommissioner && pendingMembers && pendingMembers.filter(p => p.status === "paid").length > 0 && (
                      <Badge variant="destructive" data-testid="badge-pending-members-attention">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        {pendingMembers.filter(p => p.status === "paid").length} pending {pendingMembers.filter(p => p.status === "paid").length === 1 ? "member needs" : "members need"} attention
                      </Badge>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    {league.isCommissioner && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs h-7 px-2"
                        title="Export member list as CSV"
                        data-testid="button-export-members-csv"
                        onClick={() => {
                          window.location.href = `/api/leagues/${leagueId}/members/export-csv`;
                        }}
                      >
                        <Download className="w-3 h-3 mr-1" />
                        CSV
                      </Button>
                    )}
                    <Badge variant="outline">
                      {league.paidCount}/{league.totalMembers} Paid
                    </Badge>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-1 p-1 bg-muted rounded-lg" data-testid="member-filter">
                  <Button
                    variant={memberFilter === "all" ? "secondary" : "ghost"}
                    size="sm"
                    className="flex-1 h-8"
                    onClick={() => setMemberFilter("all")}
                    data-testid="button-filter-all"
                  >
                    All ({league.totalMembers})
                  </Button>
                  <Button
                    variant={memberFilter === "paid" ? "secondary" : "ghost"}
                    size="sm"
                    className="flex-1 h-8"
                    onClick={() => setMemberFilter("paid")}
                    data-testid="button-filter-paid"
                  >
                    <Check className="w-3 h-3 mr-1" />
                    Paid ({league.paidCount})
                  </Button>
                  <Button
                    variant={memberFilter === "unpaid" ? "secondary" : "ghost"}
                    size="sm"
                    className="flex-1 h-8"
                    onClick={() => setMemberFilter("unpaid")}
                    data-testid="button-filter-unpaid"
                  >
                    <X className="w-3 h-3 mr-1" />
                    Unpaid ({league.totalMembers - league.paidCount})
                  </Button>
                </div>
                <Input
                  placeholder="Search members..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="mb-3"
                  data-testid="input-member-search"
                />
                {league.isCommissioner && (
                  <BulkActions
                    members={league.members}
                    onSendReminders={(memberIds) => {
                      toast({
                        title: "Bulk Reminders Sent",
                        description: `Sent payment reminders to ${memberIds.length} unpaid member(s)`,
                      });
                    }}
                  />
                )}
                {(() => {
                  const filteredMembers = league.members
                    .filter((member) => {
                      if (memberFilter === "paid") return member.paymentStatus === "paid";
                      if (memberFilter === "unpaid") return member.paymentStatus !== "paid";
                      return true;
                    })
                    .filter((member) => {
                      if (!memberSearch.trim()) return true;
                      return member.displayName.toLowerCase().includes(memberSearch.toLowerCase());
                    })
                    .sort((a, b) => {
                      if (a.paymentStatus === "paid" && b.paymentStatus !== "paid") return -1;
                      if (a.paymentStatus !== "paid" && b.paymentStatus === "paid") return 1;
                      return a.displayName.localeCompare(b.displayName);
                    });

                  const shouldCollapse = league.totalMembers >= 12 && !showAllMembers && !memberSearch.trim();
                  const displayedMembers = shouldCollapse ? filteredMembers.slice(0, 6) : filteredMembers;

                  return (
                    <div className="space-y-2">
                      {displayedMembers.map((member) => (
                        <MemberRow key={member.id} member={member} isDynasty={league.leagueType === "dynasty"} isCommissioner={league.isCommissioner} leagueId={league.id} />
                      ))}
                      {shouldCollapse && filteredMembers.length > 6 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full"
                          onClick={() => setShowAllMembers(true)}
                          data-testid="button-show-all-members"
                        >
                          Show all {filteredMembers.length} members
                        </Button>
                      )}
                      {showAllMembers && league.totalMembers >= 12 && !memberSearch.trim() && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full"
                          onClick={() => setShowAllMembers(false)}
                          data-testid="button-collapse-members"
                        >
                          Show less
                        </Button>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {league.isCommissioner && (
              <Card className="border-dashed" data-testid="card-find-owners">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Users className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm" data-testid="text-find-owners-heading">Need new owners?</p>
                      <p className="text-xs text-muted-foreground">List your league on the marketplace</p>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <Store className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <p>Post your league on the LeaguePay Marketplace to find owners for open spots, orphan teams, or promote your new league.</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Target className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <p>Set your price, add details, and reach buyers across the platform.</p>
                    </div>
                  </div>

                  <Link href={`/leagues/${league.id}/list-league`}>
                    <Button variant="outline" className="w-full gap-2" data-testid="button-list-on-marketplace">
                      <Store className="w-4 h-4" />
                      List on Marketplace
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {!league.isCommissioner && league.leagueType === "dynasty" && (
              <Card className="border-dashed" data-testid="card-sell-your-team">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Store className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm" data-testid="text-sell-team-heading">Want to sell your team?</p>
                      <p className="text-xs text-muted-foreground">Cash out your dynasty investment</p>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <TrendingUp className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <p>List your team on the LeaguePay Marketplace and set your own price — get your buy-in back or sell for a profit.</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Users className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <p>Buyers browse open teams across all leagues. Your listing stays live until someone claims it.</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <p>Payments are secured through Stripe. Your commissioner approves the transfer to keep the league safe.</p>
                    </div>
                  </div>

                  <Link href={`/sell-spot/${league.id}`}>
                    <Button variant="outline" className="w-full gap-2" data-testid="button-sell-your-team">
                      <DollarSign className="w-4 h-4" />
                      List My Team for Sale
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function LockCountdown({ seasonEndDate }: { seasonEndDate: Date }) {
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number } | null>(null);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date();
      const diff = seasonEndDate.getTime() - now.getTime();
      
      if (diff <= 0) {
        setTimeLeft(null);
        return;
      }
      
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      
      setTimeLeft({ days, hours, minutes });
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 60000);
    return () => clearInterval(interval);
  }, [seasonEndDate]);

  return (
    <div className="mx-6 mb-4 p-4 rounded-md bg-destructive/10 border border-destructive/20" data-testid="alert-funds-locked">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-destructive">
          <Lock className="w-4 h-4" />
          <span className="font-medium">Funds Locked</span>
        </div>
        {timeLeft && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Unlocks in:</span>
            <div className="flex gap-1">
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.days}d
              </div>
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.hours}h
              </div>
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.minutes}m
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground mt-2">
        Payouts cannot be created or approved until the season ends on {seasonEndDate.toLocaleDateString()}.
      </p>
    </div>
  );
}

interface PendingMemberCardProps {
  pending: PendingMember;
  leagueId: string;
  onRefund: (pendingId: string, reason: string) => void;
  isRefunding: boolean;
}

function PendingMemberCard({ pending, leagueId, onRefund, isRefunding }: PendingMemberCardProps) {
  const [sleeperStatus, setSleeperStatus] = useState<{ hasJoined: boolean; checking: boolean }>({ hasJoined: false, checking: false });
  const { toast } = useToast();

  const checkSleeperStatus = async () => {
    setSleeperStatus({ ...sleeperStatus, checking: true });
    try {
      const res = await fetch(`/api/leagues/${leagueId}/pending-members/${pending.id}/sleeper-status`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setSleeperStatus({ hasJoined: data.hasJoined, checking: false });
        if (data.hasJoined) {
          toast({
            title: "Member Found!",
            description: `${pending.sleeperUsername} has joined the Sleeper league.`,
          });
        } else {
          toast({
            title: "Not Found",
            description: `${pending.sleeperUsername} hasn't joined the Sleeper league yet.`,
            variant: "destructive",
          });
        }
      }
    } catch (e) {
      setSleeperStatus({ hasJoined: false, checking: false });
    }
  };

  return (
    <div 
      className="flex items-center justify-between p-3 border rounded-lg"
      data-testid={`pending-member-${pending.id}`}
    >
      <div className="flex items-center gap-3">
        <Avatar className="h-9 w-9">
          <AvatarFallback className={sleeperStatus.hasJoined ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300" : "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300"}>
            {(pending.sleeperUsername || "?")[0].toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-medium">{pending.sleeperUsername}</p>
          <p className="text-xs text-muted-foreground">{pending.email}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          {sleeperStatus.hasJoined ? (
            <Badge className="bg-green-500/20 text-green-600 border-green-300">
              <Check className="w-3 h-3 mr-1" />
              Joined Sleeper
            </Badge>
          ) : (
            <Badge variant="outline" className="text-amber-600 border-amber-300">
              Awaiting Sleeper Join
            </Badge>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Paid ${(pending.amountPaidCents / 100).toFixed(2)} ({pending.yearsPaid}yr)
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={checkSleeperStatus}
          disabled={sleeperStatus.checking}
          data-testid={`button-check-status-${pending.id}`}
        >
          {sleeperStatus.checking ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button 
              size="sm" 
              variant="destructive"
              data-testid={`button-refund-${pending.id}`}
            >
              Refund
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Refund Pending Member</DialogTitle>
              <DialogDescription>
                This will refund the payment to {pending.sleeperUsername} and remove their reservation.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-3 bg-destructive/10 rounded-lg">
                <p className="text-sm font-medium">Amount to refund</p>
                <p className="text-2xl font-bold">${(pending.amountPaidCents / 100).toFixed(2)}</p>
              </div>
              <Button 
                onClick={() => onRefund(pending.id, "Member did not join on Sleeper")}
                disabled={isRefunding}
                variant="destructive"
                className="w-full"
                data-testid={`button-confirm-refund-${pending.id}`}
              >
                {isRefunding ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  "Process Refund"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function MemberRow({ member, isDynasty, isCommissioner, leagueId }: { member: MemberWithSeasonPayments; isDynasty?: boolean; isCommissioner?: boolean; leagueId?: string }) {
  const isPaid = member.paymentStatus === "paid";
  const { toast } = useToast();
  const [showConfirm, setShowConfirm] = useState(false);
  const [markPaidNote, setMarkPaidNote] = useState("");
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [invoiceEmail, setInvoiceEmail] = useState(member.email || "");

  const sendInvoiceMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/send-invoice`, {
        email: invoiceEmail.trim() || undefined,
      });
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: data.success ? "Invoice Sent!" : "Could Not Send", description: data.message });
      if (data.success) setShowInvoiceDialog(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Could not send invoice", variant: "destructive" });
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: async () => {
      const note = markPaidNote.trim() || "Marked as paid by commissioner (offline/cash payment)";
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/mark-paid`, {
        note,
      });
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Member marked as paid", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      setShowConfirm(false);
      setMarkPaidNote("");
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const revertPaidMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/revert-paid`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Payment reverted", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div className={`flex flex-col gap-2 p-3 rounded-lg bg-muted/30 ${showConfirm ? "" : ""}`}>
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarImage src={member.avatarUrl || undefined} />
          <AvatarFallback className={isPaid ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}>
            {member.displayName[0]?.toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium truncate" data-testid={`text-member-name-${member.id}`}>
              {member.displayName}
            </p>
            {member.userId && (
              <ReputationBadge userId={member.userId} />
            )}
          </div>
          {member.paidAt ? (
            <p className="text-xs text-muted-foreground">
              Paid {format(new Date(member.paidAt), "MMM d")}
            </p>
          ) : !isPaid ? (
            <p className="text-xs text-destructive">Payment due</p>
          ) : null}
        </div>
        {isPaid && isCommissioner && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground hover:text-destructive shrink-0"
            onClick={() => revertPaidMutation.mutate()}
            disabled={revertPaidMutation.isPending}
            title="Revert to unpaid"
            data-testid={`button-revert-paid-${member.id}`}
          >
            {revertPaidMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
          </Button>
        )}

        {!isPaid && isCommissioner && !showConfirm && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setShowConfirm(true)}
              data-testid={`button-mark-paid-${member.id}`}
            >
              <DollarSign className="w-3 h-3 mr-1" />
              Mark Paid
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => setShowInvoiceDialog(true)}
              data-testid={`button-send-invoice-${member.id}`}
              title="Send payment invoice by email"
            >
              <Mail className="w-3 h-3 mr-1" />
              Invoice
            </Button>
            {leagueId && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                title="Copy payment link"
                data-testid={`button-copy-payment-link-${member.id}`}
                onClick={() => {
                  const link = `${window.location.origin}/pay/${leagueId}?member=${member.id}`;
                  navigator.clipboard.writeText(link).then(() => {
                    toast({ title: "Link copied!", description: `Payment link for ${member.displayName} copied to clipboard.` });
                  });
                }}
              >
                <Copy className="w-3 h-3" />
              </Button>
            )}
          </div>
        )}

        <Dialog open={showInvoiceDialog} onOpenChange={setShowInvoiceDialog}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Send Payment Invoice</DialogTitle>
              <DialogDescription>
                Send a payment link to {member.displayName} by email.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <div>
                <label className="text-sm font-medium">Email Address</label>
                <Input
                  type="email"
                  placeholder="member@example.com"
                  value={invoiceEmail}
                  onChange={(e) => setInvoiceEmail(e.target.value)}
                  className="mt-1"
                  data-testid={`input-invoice-email-${member.id}`}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {member.email ? `Pre-filled from member record` : "Enter the member's email address"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  onClick={() => sendInvoiceMutation.mutate()}
                  disabled={sendInvoiceMutation.isPending || !invoiceEmail}
                  data-testid={`button-confirm-invoice-${member.id}`}
                >
                  {sendInvoiceMutation.isPending ? "Sending..." : "Send Invoice"}
                </Button>
                <Button variant="outline" onClick={() => setShowInvoiceDialog(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
          isPaid 
            ? "bg-primary/20 text-primary" 
            : "bg-destructive/20 text-destructive"
        }`}>
          {isPaid ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
        </div>
      </div>
      {!isPaid && isCommissioner && showConfirm && (
        <div className="flex flex-col gap-2 pl-13">
          <Input
            placeholder='Optional note, e.g. "Paid via Venmo 2/15"'
            value={markPaidNote}
            onChange={(e) => setMarkPaidNote(e.target.value)}
            className="text-sm"
            data-testid={`input-mark-paid-note-${member.id}`}
          />
          <div className="flex items-center gap-1.5">
            <Button
              variant="default"
              size="sm"
              className="text-xs"
              onClick={() => markPaidMutation.mutate()}
              disabled={markPaidMutation.isPending}
              data-testid={`button-confirm-mark-paid-${member.id}`}
            >
              {markPaidMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => { setShowConfirm(false); setMarkPaidNote(""); }}
              data-testid={`button-cancel-mark-paid-${member.id}`}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LeagueDetailSkeleton() {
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
        <Skeleton className="w-32 h-10 mb-6" />
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 space-y-6">
            <Card className="p-6">
              <div className="flex items-start gap-4 mb-6">
                <Skeleton className="w-16 h-16 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-8 w-48" />
                  <Skeleton className="h-4 w-64" />
                </div>
              </div>
              <Skeleton className="h-3 w-full mb-4" />
              <div className="grid sm:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 rounded-lg" />
                ))}
              </div>
            </Card>
          </div>
          <div className="lg:w-96">
            <Card className="p-6">
              <Skeleton className="h-6 w-24 mb-4" />
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-14 rounded-lg" />
                ))}
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
