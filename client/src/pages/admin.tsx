import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useLocation } from "wouter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart3, Users, DollarSign, TrendingUp, Wallet, PiggyBank, Shield, Activity,
  Search, ChevronLeft, ChevronRight, Ban, ShieldCheck, Trash2, ArrowRightLeft,
  Store, Eye, Server, Clock, Database, Cpu, ScrollText, RefreshCw, LifeBuoy, MessageSquare, Send, UserCheck,
} from "lucide-react";

interface PlatformStats {
  totalWalletBalance: number;
  totalUsers: number;
  usersWithBalance: number;
  totalLeagues: number;
  totalPaidMembers: number;
  totalPot: number;
  totalWalletBalanceDollars: number;
  totalPotDollars: number;
  totalFundsInSystem: number;
  estimatedAnnualInterest: number;
  totalEstimatedInterest: number;
  interestRateUsed: number;
}

interface RevenueData {
  totalPlatformFees: number;
  totalPaymentVolume: number;
  totalPaymentCount: number;
  totalWithdrawalFees: number;
  totalWithdrawals: number;
  monthlyRevenue: { month: string; fees: number; count: number }[];
}

interface UserGrowthData {
  totalUsers: number;
  activeLastMonth: number;
  commissioners: number;
  withStripe: number;
  suspended: number;
  monthlyGrowth: { month: string; newUsers: number }[];
}

interface AdminUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  walletBalance: number;
  isAdmin: boolean;
  isSuspended: boolean;
  suspendedReason: string | null;
  leaguesCommissioned: number;
  stripeConnectAccountId: string | null;
  createdAt: string;
}

interface AdminLeague {
  id: string;
  name: string;
  buyIn: number;
  totalPot: number;
  status: string;
  leagueType: string;
  currency: string;
  memberCount: number;
  paidCount: number;
  commissioner: { email: string; name: string } | null;
  createdAt: string;
}

interface HealthData {
  status: string;
  uptime: number;
  uptimeFormatted: string;
  memory: { heapUsed: number; heapTotal: number; rss: number };
  database: string;
  nodeVersion: string;
}

function formatDollars(amount: number) {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function BarChartSimple({ data, labelKey, valueKey, color = "bg-primary" }: { data: any[]; labelKey: string; valueKey: string; color?: string }) {
  if (!data.length) return <p className="text-sm text-muted-foreground">No data yet</p>;
  const max = Math.max(...data.map(d => d[valueKey]), 1);
  return (
    <div className="space-y-2">
      {data.map((item, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground w-16 shrink-0">{item[labelKey]?.slice(5) || item[labelKey]}</span>
          <div className="flex-1 bg-muted rounded-full h-5 overflow-hidden">
            <div
              className={`h-full ${color} rounded-full transition-all`}
              style={{ width: `${Math.max((item[valueKey] / max) * 100, 2)}%` }}
            />
          </div>
          <span className="text-xs font-medium w-16 text-right">{typeof item[valueKey] === "number" && valueKey.includes("fee") ? formatDollars(item[valueKey]) : item[valueKey]}</span>
        </div>
      ))}
    </div>
  );
}

function OverviewTab() {
  const { data: stats, isLoading } = useQuery<PlatformStats>({ queryKey: ["/api/platform/stats"] });
  const { data: health } = useQuery<HealthData>({ queryKey: ["/api/admin/health"] });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="w-5 h-5 text-primary" />
            Float Potential
          </CardTitle>
          <CardDescription>Total funds in the system that could earn interest</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total Float</p>
              <p className="text-3xl font-bold text-primary" data-testid="text-total-float">{formatDollars(stats.totalFundsInSystem)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Est. Annual Interest (5% APY)</p>
              <p className="text-3xl font-bold text-green-600" data-testid="text-annual-interest">{formatDollars(stats.totalEstimatedInterest)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Monthly Interest</p>
              <p className="text-3xl font-bold text-green-600" data-testid="text-monthly-interest">{formatDollars(stats.totalEstimatedInterest / 12)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Wallet className="w-4 h-4 text-muted-foreground" />
              Wallet Balances
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatDollars(stats.totalWalletBalanceDollars)}</p>
            <p className="text-xs text-muted-foreground mt-1">{stats.usersWithBalance} users with balance</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-muted-foreground" />
              Active League Pots
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatDollars(stats.totalPotDollars)}</p>
            <p className="text-xs text-muted-foreground mt-1">Across {stats.totalLeagues} leagues</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              Total Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold" data-testid="text-total-users">{stats.totalUsers}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-muted-foreground" />
              Total Leagues
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.totalLeagues}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-muted-foreground" />
              Paid Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.totalPaidMembers}</p>
          </CardContent>
        </Card>
        {health && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Server className="w-4 h-4 text-muted-foreground" />
                System Health
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant={health.status === "healthy" ? "default" : "destructive"} className="mb-1" data-testid="badge-health">
                {health.status}
              </Badge>
              <p className="text-xs text-muted-foreground">Uptime: {health.uptimeFormatted}</p>
            </CardContent>
          </Card>
        )}
      </div>

      {health && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Cpu className="w-4 h-4" />
              Server Resources
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Heap Used</p>
                <p className="text-lg font-medium">{health.memory.heapUsed} MB / {health.memory.heapTotal} MB</p>
                <div className="bg-muted rounded-full h-2 mt-1">
                  <div className="bg-primary rounded-full h-2" style={{ width: `${(health.memory.heapUsed / health.memory.heapTotal) * 100}%` }} />
                </div>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">RSS Memory</p>
                <p className="text-lg font-medium">{health.memory.rss} MB</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Node.js</p>
                <p className="text-lg font-medium">{health.nodeVersion}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function RevenueTab() {
  const { data, isLoading } = useQuery<RevenueData>({ queryKey: ["/api/admin/revenue"] });

  if (isLoading) {
    return <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>;
  }
  if (!data) return null;

  const totalRevenue = data.totalPlatformFees + data.totalWithdrawalFees;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600" data-testid="text-total-revenue">{formatDollars(totalRevenue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Platform Fees</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatDollars(data.totalPlatformFees)}</p>
            <p className="text-xs text-muted-foreground">{data.totalPaymentCount} payments</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Withdrawal Fees</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatDollars(data.totalWithdrawalFees)}</p>
            <p className="text-xs text-muted-foreground">{data.totalWithdrawals} withdrawals</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Payment Volume</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatDollars(data.totalPaymentVolume)}</p>
            <p className="text-xs text-muted-foreground">Total processed</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monthly Revenue (Last 12 Months)</CardTitle>
        </CardHeader>
        <CardContent>
          <BarChartSimple data={data.monthlyRevenue} labelKey="month" valueKey="fees" color="bg-green-500" />
        </CardContent>
      </Card>
    </div>
  );
}

function UserGrowthTab() {
  const { data, isLoading } = useQuery<UserGrowthData>({ queryKey: ["/api/admin/user-growth"] });

  if (isLoading) {
    return <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>;
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Users</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.totalUsers}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Active (30d)</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.activeLastMonth}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Commissioners</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.commissioners}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Stripe Connected</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.withStripe}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Suspended</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-destructive">{data.suspended}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monthly Signups (Last 12 Months)</CardTitle>
        </CardHeader>
        <CardContent>
          <BarChartSimple data={data.monthlyGrowth} labelKey="month" valueKey="newUsers" color="bg-blue-500" />
        </CardContent>
      </Card>
    </div>
  );
}

function UsersTab() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [suspendDialog, setSuspendDialog] = useState<AdminUser | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [walletDialog, setWalletDialog] = useState<AdminUser | null>(null);
  const [walletAmount, setWalletAmount] = useState("");
  const [walletReason, setWalletReason] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<AdminUser | null>(null);

  const { data, isLoading } = useQuery<{ users: AdminUser[]; total: number; page: number; totalPages: number }>({
    queryKey: ["/api/admin/users", page, search],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      const res = await fetch(`/api/admin/users?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const suspendMutation = useMutation({
    mutationFn: async ({ userId, suspended, reason }: { userId: string; suspended: boolean; reason?: string }) => {
      await apiRequest("PATCH", `/api/admin/users/${userId}/suspend`, { suspended, reason });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "User status updated" });
      setSuspendDialog(null);
      setSuspendReason("");
    },
  });

  const adminToggleMutation = useMutation({
    mutationFn: async ({ userId, isAdmin }: { userId: string; isAdmin: boolean }) => {
      await apiRequest("PATCH", `/api/admin/users/${userId}/admin`, { isAdmin });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Admin role updated" });
    },
  });

  const walletMutation = useMutation({
    mutationFn: async ({ userId, amount, reason }: { userId: string; amount: string; reason: string }) => {
      await apiRequest("POST", `/api/admin/users/${userId}/wallet-adjust`, { amount: parseFloat(amount), reason });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/platform/stats"] });
      toast({ title: "Wallet adjusted" });
      setWalletDialog(null);
      setWalletAmount("");
      setWalletReason("");
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { setSearch(searchInput); setPage(1); } }}
            className="pl-9"
            data-testid="input-user-search"
          />
        </div>
        <Button variant="outline" onClick={() => { setSearch(searchInput); setPage(1); }} data-testid="button-search-users">Search</Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <>
          <div className="rounded-lg border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left p-3 font-medium">User</th>
                    <th className="text-left p-3 font-medium">Balance</th>
                    <th className="text-left p-3 font-medium">Leagues</th>
                    <th className="text-left p-3 font-medium">Status</th>
                    <th className="text-right p-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.users.map((user) => (
                    <tr key={user.id} className="border-t" data-testid={`row-user-${user.id}`}>
                      <td className="p-3">
                        <div>
                          <p className="font-medium">{user.firstName || ""} {user.lastName || ""}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </td>
                      <td className="p-3">{formatDollars(user.walletBalance / 100)}</td>
                      <td className="p-3">{user.leaguesCommissioned}</td>
                      <td className="p-3">
                        <div className="flex gap-1 flex-wrap">
                          {user.isAdmin && <Badge variant="default" className="text-xs">Admin</Badge>}
                          {user.isSuspended && <Badge variant="destructive" className="text-xs">Suspended</Badge>}
                          {user.stripeConnectAccountId && <Badge variant="outline" className="text-xs">Stripe</Badge>}
                          {!user.isAdmin && !user.isSuspended && <Badge variant="secondary" className="text-xs">Active</Badge>}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1 justify-end">
                          {user.isSuspended ? (
                            <Button variant="ghost" size="sm" onClick={() => suspendMutation.mutate({ userId: user.id, suspended: false })} data-testid={`button-unsuspend-${user.id}`}>
                              <ShieldCheck className="w-4 h-4" />
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" onClick={() => setSuspendDialog(user)} data-testid={`button-suspend-${user.id}`}>
                              <Ban className="w-4 h-4" />
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => setWalletDialog(user)} data-testid={`button-wallet-${user.id}`}>
                            <Wallet className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => adminToggleMutation.mutate({ userId: user.id, isAdmin: !user.isAdmin })}
                            data-testid={`button-toggle-admin-${user.id}`}
                          >
                            <Shield className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages} ({data.total} users)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)} data-testid="button-prev-page">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage(p => p + 1)} data-testid="button-next-page">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={!!suspendDialog} onOpenChange={() => setSuspendDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend User</DialogTitle>
            <DialogDescription>Suspend {suspendDialog?.email}. They will be unable to log in.</DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Reason for suspension..." value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} data-testid="input-suspend-reason" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendDialog(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => suspendDialog && suspendMutation.mutate({ userId: suspendDialog.id, suspended: true, reason: suspendReason })} data-testid="button-confirm-suspend">
              Suspend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!walletDialog} onOpenChange={() => setWalletDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust Wallet Balance</DialogTitle>
            <DialogDescription>
              Current balance: {walletDialog ? formatDollars(walletDialog.walletBalance / 100) : "$0.00"} — {walletDialog?.email}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input type="number" step="0.01" placeholder="Amount (positive to add, negative to deduct)" value={walletAmount} onChange={(e) => setWalletAmount(e.target.value)} data-testid="input-wallet-amount" />
            <Input placeholder="Reason for adjustment" value={walletReason} onChange={(e) => setWalletReason(e.target.value)} data-testid="input-wallet-reason" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWalletDialog(null)}>Cancel</Button>
            <Button onClick={() => walletDialog && walletMutation.mutate({ userId: walletDialog.id, amount: walletAmount, reason: walletReason })} disabled={!walletAmount || !walletReason} data-testid="button-confirm-wallet">
              Adjust
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LeaguesTab() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [deleteLeague, setDeleteLeague] = useState<AdminLeague | null>(null);

  const { data, isLoading } = useQuery<{ leagues: AdminLeague[]; total: number; page: number; totalPages: number }>({
    queryKey: ["/api/admin/leagues", page, search],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      const res = await fetch(`/api/admin/leagues?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (leagueId: string) => {
      await apiRequest("DELETE", `/api/admin/leagues/${leagueId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/leagues"] });
      toast({ title: "League deleted" });
      setDeleteLeague(null);
    },
    onError: () => {
      toast({ title: "Error", description: "Could not delete league", variant: "destructive" });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search leagues by name..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { setSearch(searchInput); setPage(1); } }}
            className="pl-9"
            data-testid="input-league-search"
          />
        </div>
        <Button variant="outline" onClick={() => { setSearch(searchInput); setPage(1); }} data-testid="button-search-leagues">Search</Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <>
          <div className="rounded-lg border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-left p-3 font-medium">League</th>
                    <th className="text-left p-3 font-medium">Commissioner</th>
                    <th className="text-left p-3 font-medium">Members</th>
                    <th className="text-left p-3 font-medium">Buy-In</th>
                    <th className="text-left p-3 font-medium">Pot</th>
                    <th className="text-left p-3 font-medium">Type</th>
                    <th className="text-right p-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.leagues.map((league) => (
                    <tr key={league.id} className="border-t" data-testid={`row-league-${league.id}`}>
                      <td className="p-3">
                        <p className="font-medium">{league.name}</p>
                        <p className="text-xs text-muted-foreground">{new Date(league.createdAt).toLocaleDateString()}</p>
                      </td>
                      <td className="p-3 text-xs">{league.commissioner?.name || league.commissioner?.email || "—"}</td>
                      <td className="p-3">{league.paidCount}/{league.memberCount}</td>
                      <td className="p-3">{formatDollars(league.buyIn)}</td>
                      <td className="p-3">{formatDollars(league.totalPot)}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-xs">{league.leagueType}</Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setDeleteLeague(league)} data-testid={`button-delete-league-${league.id}`}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Page {data.page} of {data.totalPages} ({data.total} leagues)</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage(p => p + 1)}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <AlertDialog open={!!deleteLeague} onOpenChange={() => setDeleteLeague(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete League</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleteLeague?.name}" and all associated payments, members, and data. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => deleteLeague && deleteMutation.mutate(deleteLeague.id)} data-testid="button-confirm-delete-league">
              Delete League
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MarketplaceTab() {
  const { toast } = useToast();

  const { data, isLoading } = useQuery<{
    totalListings: number; activeListings: number; filledListings: number; totalViews: number;
    recentListings: { id: string; title: string; type: string; status: string; price: number; viewCount: number; createdAt: string }[];
  }>({ queryKey: ["/api/admin/marketplace"] });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/marketplace/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/marketplace"] });
      toast({ title: "Listing archived" });
    },
  });

  if (isLoading) return <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}</div>;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Total Listings</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.totalListings}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{data.activeListings}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Filled</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.filledListings}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Total Views</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.totalViews.toLocaleString()}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Listings</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {data.recentListings.map((listing) => (
              <div key={listing.id} className="flex items-center justify-between p-3 border rounded-lg" data-testid={`listing-${listing.id}`}>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{listing.title}</p>
                  <div className="flex gap-2 mt-1">
                    <Badge variant="outline" className="text-xs">{listing.type}</Badge>
                    <Badge variant={listing.status === "active" ? "default" : "secondary"} className="text-xs">{listing.status}</Badge>
                    <span className="text-xs text-muted-foreground flex items-center gap-1"><Eye className="w-3 h-3" />{listing.viewCount}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <span className="text-sm font-medium">{formatDollars(listing.price)}</span>
                  {listing.status === "active" && (
                    <Button variant="ghost" size="sm" onClick={() => removeMutation.mutate(listing.id)} data-testid={`button-archive-listing-${listing.id}`}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function DisputesTab() {
  const { data: disputes, isLoading } = useQuery<any[]>({ queryKey: ["/api/admin/disputes"] });

  const statusColor = (s: string) =>
    s === "won" ? "bg-green-500/10 text-green-600 border-green-500/30"
    : s === "lost" ? "bg-red-500/10 text-red-600 border-red-500/30"
    : s.includes("warning") ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
    : "bg-blue-500/10 text-blue-600 border-blue-500/30";

  if (isLoading) return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  const open = (disputes || []).filter((d) => ["needs_response", "warning_needs_response", "under_review", "warning_under_review"].includes(d.status));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="w-4 h-4" /> Chargebacks &amp; Disputes
          </CardTitle>
          <CardDescription>
            {open.length > 0
              ? `${open.length} open dispute${open.length === 1 ? "" : "s"} need attention — respond before the evidence deadline. Affected users' withdrawals are frozen.`
              : "No open disputes. Chargebacks appear here automatically via Stripe webhooks."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(!disputes || disputes.length === 0) ? (
            <p className="text-sm text-muted-foreground text-center py-8">No disputes recorded</p>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {disputes.map((d: any, i: number) => (
                <div key={d.id || i} className="flex items-start justify-between gap-3 p-3 border rounded-lg text-sm" data-testid={`dispute-row-${i}`}>
                  <div className="min-w-0">
                    <p className="font-medium">${(d.amount / 100).toFixed(2)} · {d.reason || "dispute"}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.evidenceDueBy ? `Evidence due ${new Date(d.evidenceDueBy).toLocaleDateString()}` : "No deadline"}
                      {d.createdAt ? ` · opened ${new Date(d.createdAt).toLocaleDateString()}` : ""}
                    </p>
                  </div>
                  <span className={`text-[11px] font-medium border rounded-full px-2 py-0.5 shrink-0 ${statusColor(d.status)}`}>
                    {d.status.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AuditLogTab() {
  const { data, isLoading } = useQuery<{ entries: any[] }>({ queryKey: ["/api/admin/audit-log"] });

  if (isLoading) return <div className="space-y-2">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ScrollText className="w-4 h-4" />
            System Activity Log
          </CardTitle>
          <CardDescription>Recent actions across the platform</CardDescription>
        </CardHeader>
        <CardContent>
          {(!data?.entries || data.entries.length === 0) ? (
            <p className="text-sm text-muted-foreground text-center py-8">No audit log entries yet</p>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {data.entries.map((entry: any, i: number) => (
                <div key={entry.id || i} className="flex items-start gap-3 p-3 border rounded-lg text-sm" data-testid={`audit-entry-${i}`}>
                  <Activity className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">{entry.action}</p>
                    <p className="text-xs text-muted-foreground">
                      {entry.user_email || "System"} · {entry.entity_type || ""} · {entry.created_at ? new Date(entry.created_at).toLocaleString() : ""}
                    </p>
                    {entry.details && (
                      <p className="text-xs text-muted-foreground mt-1 truncate">{typeof entry.details === "string" ? entry.details : JSON.stringify(entry.details)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TicketsTab() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [page, setPage] = useState(1);

  const { data: ticketList, isLoading } = useQuery<{
    tickets: any[];
    total: number;
    page: number;
    totalPages: number;
    statusCounts: Record<string, number>;
  }>({
    queryKey: ["/api/admin/tickets", page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/admin/tickets?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: ticketDetail } = useQuery<any>({
    queryKey: ["/api/tickets", selectedTicket],
    queryFn: async () => {
      const res = await fetch(`/api/tickets/${selectedTicket}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: !!selectedTicket,
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/tickets/${selectedTicket}/reply`, { message: reply });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", selectedTicket] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets"] });
      setReply("");
      toast({ title: "Reply sent" });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ ticketId, status }: { ticketId: string; status: string }) => {
      await apiRequest("PATCH", `/api/admin/tickets/${ticketId}/status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", selectedTicket] });
      toast({ title: "Status updated" });
    },
  });

  const assignMutation = useMutation({
    mutationFn: async (ticketId: string) => {
      await apiRequest("PATCH", `/api/admin/tickets/${ticketId}/assign`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/tickets"] });
      toast({ title: "Ticket assigned to you" });
    },
  });

  const priorityColors: Record<string, string> = {
    low: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    medium: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
    high: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
    urgent: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  };

  if (selectedTicket && ticketDetail) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => setSelectedTicket(null)} className="-ml-2 gap-2" data-testid="button-back-tickets">
          ← Back to Tickets
        </Button>
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle>{ticketDetail.subject}</CardTitle>
                <CardDescription className="flex flex-wrap gap-2 mt-1">
                  <Badge>{ticketDetail.status.replace("_", " ")}</Badge>
                  <Badge className={priorityColors[ticketDetail.priority]}>{ticketDetail.priority}</Badge>
                  <Badge variant="outline">{ticketDetail.category}</Badge>
                  <span className="text-xs">by {ticketDetail.user?.email}</span>
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Select value={ticketDetail.status} onValueChange={(status) => statusMutation.mutate({ ticketId: selectedTicket, status })}>
                  <SelectTrigger className="w-[160px]" data-testid="select-ticket-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="waiting_on_user">Waiting on User</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
        </Card>

        <div className="space-y-3">
          {ticketDetail.messages?.map((msg: any) => (
            <div
              key={msg.id}
              className={`p-4 rounded-lg border ${msg.isAdminReply ? "bg-primary/5 border-primary/20 ml-4" : "bg-muted/50 mr-4"}`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sm font-medium">
                  {msg.isAdminReply ? "Support Team" : msg.senderEmail || "User"}
                </span>
                {msg.isAdminReply && <Badge variant="default" className="text-xs">Staff</Badge>}
                <span className="text-xs text-muted-foreground ml-auto">{new Date(msg.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{msg.message}</p>
            </div>
          ))}
        </div>

        <Card>
          <CardContent className="pt-4">
            <Textarea placeholder="Type admin reply..." value={reply} onChange={(e) => setReply(e.target.value)} rows={3} data-testid="input-admin-reply" />
            <div className="flex justify-end mt-3">
              <Button onClick={() => replyMutation.mutate()} disabled={!reply.trim() || replyMutation.isPending} data-testid="button-admin-reply">
                <Send className="w-4 h-4 mr-2" /> Send Reply
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  const counts = ticketList?.statusCounts || {};

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
        {[
          { key: "all", label: "All", count: ticketList?.total || 0 },
          { key: "open", label: "Open", count: counts.open || 0 },
          { key: "in_progress", label: "In Progress", count: counts.in_progress || 0 },
          { key: "waiting_on_user", label: "Waiting", count: counts.waiting_on_user || 0 },
          { key: "resolved", label: "Resolved", count: counts.resolved || 0 },
        ].map(({ key, label, count }) => (
          <Button
            key={key}
            variant={statusFilter === key ? "default" : "outline"}
            size="sm"
            onClick={() => { setStatusFilter(key); setPage(1); }}
            className="text-xs"
            data-testid={`filter-${key}`}
          >
            {label} ({count})
          </Button>
        ))}
      </div>

      {(!ticketList?.tickets || ticketList.tickets.length === 0) ? (
        <Card>
          <CardContent className="py-12 text-center">
            <MessageSquare className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No tickets found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-lg border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left p-3 font-medium">Subject</th>
                  <th className="text-left p-3 font-medium">User</th>
                  <th className="text-left p-3 font-medium">Category</th>
                  <th className="text-left p-3 font-medium">Priority</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-right p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {ticketList.tickets.map((ticket: any) => (
                  <tr key={ticket.id} className="border-t cursor-pointer hover:bg-muted/30" onClick={() => setSelectedTicket(ticket.id)} data-testid={`admin-ticket-${ticket.id}`}>
                    <td className="p-3">
                      <p className="font-medium truncate max-w-[200px]">{ticket.subject}</p>
                      <p className="text-xs text-muted-foreground">{new Date(ticket.updatedAt).toLocaleDateString()}</p>
                    </td>
                    <td className="p-3 text-xs">{ticket.userEmail}</td>
                    <td className="p-3"><Badge variant="outline" className="text-xs">{ticket.category}</Badge></td>
                    <td className="p-3"><Badge className={`text-xs ${priorityColors[ticket.priority]}`}>{ticket.priority}</Badge></td>
                    <td className="p-3"><Badge className="text-xs">{ticket.status.replace("_", " ")}</Badge></td>
                    <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="sm" onClick={() => assignMutation.mutate(ticket.id)} title="Assign to me" data-testid={`assign-ticket-${ticket.id}`}>
                        <UserCheck className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {ticketList && ticketList.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Page {ticketList.page} of {ticketList.totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="sm" disabled={page >= ticketList.totalPages} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function BootstrapBanner() {
  const { toast } = useToast();

  const bootstrapMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/admin/bootstrap");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Admin access granted", description: "Refresh the page to see the admin panel." });
      window.location.reload();
    },
    onError: () => {
      toast({ title: "Could not enable admin", description: "An admin already exists.", variant: "destructive" });
    },
  });

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Breadcrumbs items={[{ label: "Admin" }]} />
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Admin Access Required
          </CardTitle>
          <CardDescription>
            No admin has been set up yet. As the first user to access this page, you can claim admin access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => bootstrapMutation.mutate()} disabled={bootstrapMutation.isPending} data-testid="button-bootstrap-admin">
            {bootstrapMutation.isPending ? "Setting up..." : "Become Admin"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  usePageMeta({ title: "Admin Panel | LeaguePay", description: "Platform administration and oversight tools." });
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!authLoading && !user) {
      setLocation("/auth?returnUrl=/admin");
    }
  }, [user, authLoading, setLocation]);

  if (!user) return null;

  if (!user.isAdmin) {
    return <BootstrapBanner />;
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <Breadcrumbs items={[{ label: "Admin" }]} />
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-admin-title">
          <Shield className="w-6 h-6 text-primary" />
          Admin Panel
        </h1>
        <p className="text-muted-foreground">Platform analytics, user management, and system administration</p>
      </div>

      <Tabs defaultValue={new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("tab") || "overview"} className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="overview" className="flex items-center gap-1.5" data-testid="tab-overview">
            <BarChart3 className="w-4 h-4" /> Overview
          </TabsTrigger>
          <TabsTrigger value="revenue" className="flex items-center gap-1.5" data-testid="tab-revenue">
            <DollarSign className="w-4 h-4" /> Revenue
          </TabsTrigger>
          <TabsTrigger value="growth" className="flex items-center gap-1.5" data-testid="tab-growth">
            <TrendingUp className="w-4 h-4" /> Growth
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-1.5" data-testid="tab-users">
            <Users className="w-4 h-4" /> Users
          </TabsTrigger>
          <TabsTrigger value="leagues" className="flex items-center gap-1.5" data-testid="tab-leagues">
            <BarChart3 className="w-4 h-4" /> Leagues
          </TabsTrigger>
          <TabsTrigger value="marketplace" className="flex items-center gap-1.5" data-testid="tab-marketplace">
            <Store className="w-4 h-4" /> Marketplace
          </TabsTrigger>
          <TabsTrigger value="disputes" className="flex items-center gap-1.5" data-testid="tab-disputes">
            <Shield className="w-4 h-4" /> Disputes
          </TabsTrigger>
          <TabsTrigger value="audit" className="flex items-center gap-1.5" data-testid="tab-audit">
            <ScrollText className="w-4 h-4" /> Audit Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview"><OverviewTab /></TabsContent>
        <TabsContent value="revenue"><RevenueTab /></TabsContent>
        <TabsContent value="growth"><UserGrowthTab /></TabsContent>
        <TabsContent value="users"><UsersTab /></TabsContent>
        <TabsContent value="leagues"><LeaguesTab /></TabsContent>
        <TabsContent value="marketplace"><MarketplaceTab /></TabsContent>
        <TabsContent value="disputes"><DisputesTab /></TabsContent>
        <TabsContent value="audit"><AuditLogTab /></TabsContent>
      </Tabs>
    </div>
  );
}
