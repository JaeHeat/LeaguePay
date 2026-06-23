import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Copy, DollarSign, Calendar, Users, Trophy, Clock, AlertTriangle, Share2, Shuffle, Play, Check, X, Minus, Plus, CreditCard, Wallet, LogIn, Link as LinkIcon, Mail, MessageSquare, RefreshCw, Info, List, Grid } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { usePageMeta } from "@/hooks/use-page-meta";
import { PublicHeader } from "@/components/public-header";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { LiveIndicator } from "@/components/live-indicator";
import { useAutoRefresh, useVisibilityRefresh } from "@/hooks/use-auto-refresh";
import type { SquaresGrid, SquaresPayout } from "@shared/schema";

interface SquareData {
  id: string;
  row: number;
  col: number;
  userId: string | null;
  ownerName: string | null;
  ownerInitials: string | null;
  homeNumber: number | null;
  awayNumber: number | null;
  purchasedAt: string | null;
}

interface GridResponse {
  grid: SquaresGrid;
  squares: SquareData[];
  payouts: SquaresPayout[];
  stats: {
    sold: number;
    available: number;
    totalPot: number;
    platformFee: number;
    prizePool: number;
  };
  userSquares: { id: string; row: number; col: number; homeNumber: number | null; awayNumber: number | null }[];
  isCreator: boolean;
  participants: { userId: string; name: string }[];
}

export default function SquaresGridPage() {
  usePageMeta({ title: "Squares Grid | LeaguePay", description: "View and manage your Super Bowl squares grid — track payments, assign squares, and see live quarter results." });
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  
  const [selectedSquares, setSelectedSquares] = useState<{ row: number; col: number }[]>([]);
  const [listView, setListView] = useState(false);
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false);
  const [randomCount, setRandomCount] = useState(1);
  const [scoreDialogOpen, setScoreDialogOpen] = useState(false);
  const [scoreQuarter, setScoreQuarter] = useState<"q1" | "q2" | "q3" | "final">("q1");
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "card">("wallet");
  const [batchAssignDialogOpen, setBatchAssignDialogOpen] = useState(false);
  const [batchAssignUserId, setBatchAssignUserId] = useState("");
  const [batchAssignCount, setBatchAssignCount] = useState(1);
  const [batchAssignRandom, setBatchAssignRandom] = useState(true);

  const { data, isLoading, dataUpdatedAt } = useQuery<GridResponse>({
    queryKey: ["/api/squares/grids", id],
  });
  
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [countdown, setCountdown] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);
  
  const { refresh } = useAutoRefresh({
    queryKey: ["/api/squares/grids", id!],
    interval: 30000,
    enabled: !!id && (data?.grid?.status === "live" || data?.grid?.status === "open"),
    onRefresh: () => {
      setLastUpdated(new Date());
      setIsRefreshing(true);
      setTimeout(() => setIsRefreshing(false), 1000);
    }
  });
  
  useVisibilityRefresh({
    queryKey: ["/api/squares/grids", id!],
    enabled: !!id
  });
  
  const walletBalance = user?.walletBalance || 0;
  
  // Auto-select card payment when wallet balance is insufficient
  const squareCount = data?.grid?.assignmentType === "player_pick" ? selectedSquares.length : randomCount;
  const totalCost = (squareCount || 1) * (data?.grid?.pricePerSquare || 0);
  
  useEffect(() => {
    if (walletBalance < totalCost && paymentMethod === "wallet") {
      setPaymentMethod("card");
    }
  }, [walletBalance, totalCost, paymentMethod]);

  useEffect(() => {
    if (!data?.grid?.gameDate) return;
    const status = data.grid.status;
    if (status !== "open" && status !== "locked") {
      setCountdown(null);
      return;
    }

    const updateCountdown = () => {
      const now = new Date().getTime();
      const gameTime = new Date(data.grid.gameDate).getTime();
      const diff = gameTime - now;

      if (diff <= 0) {
        setCountdown(null);
        return;
      }

      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
      });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [data?.grid?.gameDate, data?.grid?.status]);

  const purchaseMutation = useMutation({
    mutationFn: async (body: any) => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/purchase`, body);
      return res.json();
    },
    onSuccess: (result) => {
      toast({ title: "Success", description: result.message });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setSelectedSquares([]);
      setPurchaseDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (body: any) => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/checkout`, body);
      return res.json();
    },
    onSuccess: (result) => {
      if (result.url) {
        window.location.href = result.url;
      }
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const assignNumbersMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/assign-numbers`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Numbers Assigned", description: "Numbers have been randomly assigned to the grid!" });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const shrinkGridMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/shrink`);
      return res.json();
    },
    onSuccess: (result) => {
      toast({ title: "Grid Shrunk", description: result.message });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateScoreMutation = useMutation({
    mutationFn: async (body: any) => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/update-score`, body);
      return res.json();
    },
    onSuccess: (result) => {
      toast({ title: "Score Updated", description: result.message });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
      setScoreDialogOpen(false);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const cancelGridMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/cancel`);
      return res.json();
    },
    onSuccess: (result) => {
      toast({ title: "Grid Cancelled", description: result.message });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids"] });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const batchAssignMutation = useMutation({
    mutationFn: async (body: { targetUserId: string; count: number }) => {
      const res = await apiRequest("POST", `/api/squares/grids/${id}/batch-assign`, body);
      return res.json();
    },
    onSuccess: (result) => {
      toast({ title: "Squares Assigned", description: result.message });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids", id] });
      setBatchAssignDialogOpen(false);
      setBatchAssignUserId("");
      setBatchAssignCount(1);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Super Bowl Squares" />
        <div className="container mx-auto p-6 max-w-6xl">
          <div className="text-center py-12 text-muted-foreground">Loading grid...</div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <PublicHeader title="Super Bowl Squares" />
        <div className="container mx-auto p-6 max-w-6xl">
          <div className="text-center py-12">
            <h2 className="text-xl font-semibold mb-2">Grid Not Found</h2>
            <Button onClick={() => navigate("/squares")}>Back to Squares</Button>
          </div>
        </div>
      </div>
    );
  }

  const { grid, squares, payouts, stats, userSquares, isCreator, participants } = data;
  const numbersAssigned = !!grid.numbersAssignedAt;
  const homeNumbers = (grid.homeNumbers as number[]) || [];
  const awayNumbers = (grid.awayNumbers as number[]) || [];

  const getSquareAt = (row: number, col: number): SquareData | undefined => {
    return squares.find(s => s.row === row && s.col === col);
  };

  const isUserSquare = (row: number, col: number): boolean => {
    return userSquares.some(s => s.row === row && s.col === col);
  };

  const isSelected = (row: number, col: number): boolean => {
    return selectedSquares.some(s => s.row === row && s.col === col);
  };

  const toggleSquare = (row: number, col: number) => {
    if (grid.status !== "open") return;
    const sq = getSquareAt(row, col);
    if (sq?.userId) return;

    if (isSelected(row, col)) {
      setSelectedSquares(selectedSquares.filter(s => !(s.row === row && s.col === col)));
    } else {
      setSelectedSquares([...selectedSquares, { row, col }]);
    }
  };

  const handlePurchase = () => {
    const body = grid.assignmentType === "player_pick" 
      ? { squares: selectedSquares }
      : { randomCount: randomCount };
    
    if (paymentMethod === "wallet") {
      purchaseMutation.mutate(body);
    } else {
      checkoutMutation.mutate(body);
    }
  };

  const formatPrice = (cents: number) => `$${(cents / 100).toFixed(0)}`;
  const formatMoney = (cents: number) => `$${(cents / 100).toLocaleString()}`;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "open": return <Badge className="bg-green-500/20 text-green-600 border-green-500/30">Open for Entry</Badge>;
      case "locked": return <Badge className="bg-yellow-500/20 text-yellow-600 border-yellow-500/30">Numbers Locked</Badge>;
      case "live": return <Badge className="bg-red-500/20 text-red-600 border-red-500/30">Game Live</Badge>;
      case "completed": return <Badge className="bg-blue-500/20 text-blue-600 border-blue-500/30">Completed</Badge>;
      case "cancelled": return <Badge variant="destructive">Cancelled</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  const getWinningSquare = (quarter: "q1" | "q2" | "q3" | "final"): { row: number; col: number } | null => {
    let homeScore: number | null = null;
    let awayScore: number | null = null;
    
    switch (quarter) {
      case "q1": homeScore = grid.q1HomeScore; awayScore = grid.q1AwayScore; break;
      case "q2": homeScore = grid.q2HomeScore; awayScore = grid.q2AwayScore; break;
      case "q3": homeScore = grid.q3HomeScore; awayScore = grid.q3AwayScore; break;
      case "final": homeScore = grid.finalHomeScore; awayScore = grid.finalAwayScore; break;
    }
    
    if (homeScore === null || awayScore === null || !numbersAssigned) return null;
    
    const homeDigit = homeScore % 10;
    const awayDigit = awayScore % 10;
    const row = homeNumbers.indexOf(homeDigit);
    const col = awayNumbers.indexOf(awayDigit);
    
    return { row, col };
  };

  const getReverseWinningSquare = (quarter: "q1" | "q2" | "q3" | "final"): { row: number; col: number } | null => {
    if (!grid.reverseEnabled) return null;
    
    let homeScore: number | null = null;
    let awayScore: number | null = null;
    
    switch (quarter) {
      case "q1": homeScore = grid.q1HomeScore; awayScore = grid.q1AwayScore; break;
      case "q2": homeScore = grid.q2HomeScore; awayScore = grid.q2AwayScore; break;
      case "q3": homeScore = grid.q3HomeScore; awayScore = grid.q3AwayScore; break;
      case "final": homeScore = grid.finalHomeScore; awayScore = grid.finalAwayScore; break;
    }
    
    if (homeScore === null || awayScore === null || !numbersAssigned) return null;
    
    const homeDigit = homeScore % 10;
    const awayDigit = awayScore % 10;
    const row = homeNumbers.indexOf(awayDigit);
    const col = awayNumbers.indexOf(homeDigit);
    
    return { row, col };
  };

  const winningSquares = {
    q1: getWinningSquare("q1"),
    q2: getWinningSquare("q2"),
    q3: getWinningSquare("q3"),
    final: getWinningSquare("final"),
  };

  const reverseWinningSquares = {
    q1: getReverseWinningSquare("q1"),
    q2: getReverseWinningSquare("q2"),
    q3: getReverseWinningSquare("q3"),
    final: getReverseWinningSquare("final"),
  };

  const isWinningSquare = (row: number, col: number): string | null => {
    if (winningSquares.final?.row === row && winningSquares.final?.col === col) return "final";
    if (winningSquares.q3?.row === row && winningSquares.q3?.col === col) return "q3";
    if (winningSquares.q2?.row === row && winningSquares.q2?.col === col) return "q2";
    if (winningSquares.q1?.row === row && winningSquares.q1?.col === col) return "q1";
    return null;
  };

  const isReverseWinningSquare = (row: number, col: number): string | null => {
    if (!grid.reverseEnabled) return null;
    if (reverseWinningSquares.final?.row === row && reverseWinningSquares.final?.col === col) return "final";
    if (reverseWinningSquares.q3?.row === row && reverseWinningSquares.q3?.col === col) return "q3";
    if (reverseWinningSquares.q2?.row === row && reverseWinningSquares.q2?.col === col) return "q2";
    if (reverseWinningSquares.q1?.row === row && reverseWinningSquares.q1?.col === col) return "q1";
    return null;
  };

  const getGridLink = () => window.location.href;

  const copyGridLink = async () => {
    try {
      await navigator.clipboard.writeText(getGridLink());
      toast({ title: "Link Copied", description: "Share this link with friends to join!" });
    } catch {
      toast({ title: "Failed to copy", description: "Please copy the link manually", variant: "destructive" });
    }
  };

  const shareGridViaEmail = () => {
    const link = getGridLink();
    const subject = encodeURIComponent(`Join my Super Bowl Squares grid: ${grid.name}`);
    const body = encodeURIComponent(
      `Join my Super Bowl Squares grid!\n\n` +
      `${grid.homeTeam} vs ${grid.awayTeam}\n` +
      `Price per square: ${formatPrice(grid.pricePerSquare)}\n\n` +
      `Click here to join: ${link}`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  };

  const shareGridViaSMS = () => {
    const link = getGridLink();
    const message = encodeURIComponent(
      `Join my Super Bowl Squares: ${grid.name} (${grid.homeTeam} vs ${grid.awayTeam}) - ${formatPrice(grid.pricePerSquare)}/square! ${link}`
    );
    window.open(`sms:?body=${message}`);
  };

  const maxCanBuy = grid.maxPerPerson ? grid.maxPerPerson - userSquares.length : stats.available;

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Super Bowl Squares" />
      <div className="container mx-auto p-6 max-w-6xl">
        <Breadcrumbs
          items={[
            { label: "Super Bowl Squares", href: "/squares" },
            { label: grid.name || "Grid" },
          ]}
          className="mb-4"
        />
        <Button variant="ghost" onClick={() => navigate("/squares")} className="mb-4" data-testid="button-back">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Squares
        </Button>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold">{grid.name}</h1>
                {getStatusBadge(grid.status)}
              </div>
              <p className="text-muted-foreground">
                {grid.homeTeam} vs {grid.awayTeam} | {new Date(grid.gameDate).toLocaleDateString()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(grid.status === "live" || grid.status === "open") && (
                <LiveIndicator
                  isLive={true}
                  isRefreshing={isRefreshing}
                  lastUpdated={lastUpdated}
                  interval={30000}
                  onManualRefresh={refresh}
                />
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" data-testid="button-share-grid">
                    <Share2 className="w-4 h-4 mr-2" />
                    Share Grid
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={copyGridLink} data-testid="menu-item-copy-grid-link">
                    <LinkIcon className="w-4 h-4 mr-2" />
                    Copy link
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={shareGridViaEmail} data-testid="menu-item-share-grid-email">
                    <Mail className="w-4 h-4 mr-2" />
                    Share via email
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={shareGridViaSMS} data-testid="menu-item-share-grid-sms">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Share via SMS
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 mb-4">
            <Card>
              <CardContent className="p-3 text-center">
                <div className="text-2xl font-bold">{stats.sold}/{(grid.gridRows || 10) * (grid.gridCols || 10)}</div>
                <div className="text-xs text-muted-foreground">Sold</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <div className="text-2xl font-bold">{formatPrice(grid.pricePerSquare)}</div>
                <div className="text-xs text-muted-foreground">Per Square</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <div className="text-2xl font-bold">{formatMoney(stats.prizePool)}</div>
                <div className="text-xs text-muted-foreground">Prize Pool</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <div className="text-2xl font-bold">{userSquares.length}</div>
                <div className="text-xs text-muted-foreground">Your Squares</div>
              </CardContent>
            </Card>
          </div>

          {(grid.status === "live" || grid.status === "completed") && (
            <Card className="mb-4">
              <CardContent className="p-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="text-lg font-bold">
                      {grid.homeTeam} {grid.finalHomeScore ?? grid.q3HomeScore ?? grid.q2HomeScore ?? grid.q1HomeScore ?? 0} - {grid.finalAwayScore ?? grid.q3AwayScore ?? grid.q2AwayScore ?? grid.q1AwayScore ?? 0} {grid.awayTeam}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {grid.status === "live" ? "Game in Progress" : "Final Score"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {grid.status === "live" && (
                      <Badge className="bg-red-500/20 text-red-600 border-red-500/30 animate-pulse">LIVE</Badge>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIsRefreshing(true);
                        refresh();
                        setTimeout(() => setIsRefreshing(false), 1000);
                      }}
                      disabled={isRefreshing}
                      data-testid="button-refresh-scores"
                    >
                      <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
                      Refresh Scores
                    </Button>
                  </div>
                </div>
                <div className="mt-2 text-xs text-muted-foreground" data-testid="text-scores-last-updated">
                  Last updated: {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : "Never"}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-end mb-2 md:hidden">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setListView(!listView)}
              data-testid="button-toggle-view"
            >
              {listView ? <Grid className="w-4 h-4 mr-2" /> : <List className="w-4 h-4 mr-2" />}
              {listView ? "Grid View" : "List View"}
            </Button>
          </div>

          {listView ? (
            <div className="md:hidden">
              <div className="border rounded overflow-hidden">
                <div className="grid grid-cols-3 gap-0 bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
                  <span>Position</span>
                  <span>Owner</span>
                  <span>Status</span>
                </div>
                {Array.from({ length: (grid.gridRows || 10) * (grid.gridCols || 10) }).map((_, index) => {
                  const row = Math.floor(index / (grid.gridCols || 10));
                  const col = index % (grid.gridCols || 10);
                  const sq = getSquareAt(row, col);
                  const isOwned = !!sq?.userId;
                  const isMine = isUserSquare(row, col);
                  const winningQ = isWinningSquare(row, col);
                  const reverseQ = isReverseWinningSquare(row, col);

                  let status = "Available";
                  let statusClass = "text-green-600";
                  if (winningQ) {
                    status = `Winner (${winningQ.toUpperCase()})`;
                    statusClass = "text-green-600 font-bold";
                  } else if (reverseQ) {
                    status = `Reverse (${reverseQ.toUpperCase()})`;
                    statusClass = "text-blue-600 font-bold";
                  } else if (isMine) {
                    status = "Yours";
                    statusClass = "text-primary font-medium";
                  } else if (isOwned) {
                    status = "Taken";
                    statusClass = "text-muted-foreground";
                  }

                  const canSelect = grid.status === "open" && grid.assignmentType === "player_pick" && !isOwned;

                  return (
                    <div
                      key={`list-${row}-${col}`}
                      className={`grid grid-cols-3 gap-0 px-3 py-2 text-sm border-t ${canSelect ? "cursor-pointer hover-elevate" : ""} ${isSelected(row, col) ? "bg-yellow-500/10" : ""}`}
                      onClick={() => canSelect && toggleSquare(row, col)}
                      data-testid={`list-square-${row}-${col}`}
                    >
                      <span>Row {row + 1}, Col {col + 1}</span>
                      <span className="truncate">{isMine ? "You" : sq?.ownerName || "-"}</span>
                      <span className={statusClass}>{status}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
          <div className="overflow-x-auto">
            <div className="inline-block min-w-[400px]">
              <div className="flex">
                <div className="w-10" />
                <div className="flex-1">
                  <div className="text-center font-bold mb-1">{grid.awayTeam.toUpperCase()}</div>
                  <div 
                    className="grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${grid.gridCols || 10}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: grid.gridCols || 10 }).map((_, col) => (
                      <div key={col} className="h-8 flex items-center justify-center text-sm font-bold">
                        {numbersAssigned ? awayNumbers[col] : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help" data-testid={`tooltip-away-${col}`}>?</span>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Numbers will be randomly assigned by the commissioner after all squares are claimed.</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              
              <div className="flex">
                <div className="w-10 flex flex-col items-center justify-center">
                  <div className="writing-mode-vertical text-center font-bold" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
                    {grid.homeTeam.toUpperCase()}
                  </div>
                </div>
                <div className="w-10">
                  <div 
                    className="grid gap-1"
                    style={{ gridTemplateRows: `repeat(${grid.gridRows || 10}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: grid.gridRows || 10 }).map((_, row) => (
                      <div key={row} className="h-10 flex items-center justify-center text-sm font-bold">
                        {numbersAssigned ? homeNumbers[row] : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help" data-testid={`tooltip-home-${row}`}>?</span>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Numbers will be randomly assigned by the commissioner after all squares are claimed.</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex-1">
                  <div 
                    className="grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${grid.gridCols || 10}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: (grid.gridRows || 10) * (grid.gridCols || 10) }).map((_, index) => {
                      const row = Math.floor(index / (grid.gridCols || 10));
                      const col = index % (grid.gridCols || 10);
                      const sq = getSquareAt(row, col);
                      const isOwned = !!sq?.userId;
                      const isMine = isUserSquare(row, col);
                      const isSelectedSquare = isSelected(row, col);
                      const winningQ = isWinningSquare(row, col);
                      const reverseQ = isReverseWinningSquare(row, col);
                      
                      let bgClass = "bg-card border";
                      if (winningQ && reverseQ) {
                        bgClass = "bg-gradient-to-br from-green-500/30 to-blue-500/30 border-green-500";
                      } else if (winningQ) {
                        bgClass = "bg-green-500/30 border-green-500";
                      } else if (reverseQ) {
                        bgClass = "bg-blue-500/30 border-blue-500";
                      } else if (isSelectedSquare) {
                        bgClass = "bg-yellow-500/30 border-yellow-500";
                      } else if (isMine) {
                        bgClass = "bg-primary/20 border-primary";
                      } else if (isOwned) {
                        bgClass = "bg-muted border-muted-foreground/20";
                      }
                      
                      const canSelect = grid.status === "open" && grid.assignmentType === "player_pick" && !isOwned;
                      
                      return (
                        <div
                          key={`${row}-${col}`}
                          className={`h-10 flex items-center justify-center text-xs font-medium rounded ${bgClass} ${canSelect ? "cursor-pointer hover-elevate" : ""} relative`}
                          onClick={() => canSelect && toggleSquare(row, col)}
                          data-testid={`square-${row}-${col}`}
                        >
                          {winningQ && (
                            <Trophy className="w-3 h-3 absolute top-0.5 right-0.5 text-green-600" />
                          )}
                          {reverseQ && !winningQ && (
                            <Trophy className="w-3 h-3 absolute top-0.5 right-0.5 text-blue-600" />
                          )}
                          {isMine ? (
                            <span className="text-primary font-bold">YOU</span>
                          ) : isOwned ? (
                            sq?.ownerInitials || "?"
                          ) : isSelectedSquare ? (
                            <Check className="w-4 h-4 text-yellow-600" />
                          ) : (
                            ""
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
          )}

          <div className="flex items-center gap-4 mt-4 text-sm flex-wrap">
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded bg-muted border" />
              <span>Taken</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded bg-card border" />
              <span>Available</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded bg-primary/20 border-primary border" />
              <span>Yours</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded bg-yellow-500/30 border-yellow-500 border" />
              <span>Selected</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-4 h-4 rounded bg-green-500/30 border-green-500 border" />
              <span>Winner</span>
            </div>
            {grid.reverseEnabled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 cursor-help" data-testid="legend-reverse-winner">
                    <div className="w-4 h-4 rounded bg-blue-500/30 border-blue-500 border" />
                    <span>Reverse Winner</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>Reverse winners are determined by swapping the home and away score digits. For example, if the score is 14-7, the primary winner has coordinates (4,7) and the reverse winner has (7,4).</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {grid.status === "open" && (
            <div className="mt-4">
              {!user ? (
                <div className="flex items-center gap-4">
                  <Button data-testid="button-sign-in-to-buy" asChild>
                    <Link href={`/auth?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
                      <LogIn className="w-4 h-4 mr-2" />
                      Sign In to Buy Squares
                    </Link>
                  </Button>
                </div>
              ) : grid.assignmentType === "player_pick" ? (
                <div className="flex items-center gap-4">
                  <span className="text-sm">
                    Selected: {selectedSquares.length} square(s) = {formatMoney(selectedSquares.length * grid.pricePerSquare)}
                  </span>
                  <Button 
                    onClick={() => setPurchaseDialogOpen(true)}
                    disabled={selectedSquares.length === 0}
                    data-testid="button-buy-selected"
                  >
                    Buy {selectedSquares.length} Square(s)
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Button 
                      variant="outline" 
                      size="icon"
                      onClick={() => setRandomCount(Math.max(1, randomCount - 1))}
                      disabled={randomCount <= 1}
                      data-testid="button-decrease"
                    >
                      <Minus className="w-4 h-4" />
                    </Button>
                    <span className="w-12 text-center font-bold text-lg">{randomCount}</span>
                    <Button 
                      variant="outline" 
                      size="icon"
                      onClick={() => setRandomCount(Math.min(maxCanBuy, randomCount + 1))}
                      disabled={randomCount >= maxCanBuy}
                      data-testid="button-increase"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    = {formatMoney(randomCount * grid.pricePerSquare)}
                  </span>
                  <Button 
                    onClick={() => setPurchaseDialogOpen(true)}
                    data-testid="button-buy-random"
                  >
                    Buy {randomCount} Random Square(s)
                  </Button>
                </div>
              )}
              {user && grid.maxPerPerson && (
                <p className="text-sm text-muted-foreground mt-1">
                  You can buy up to {maxCanBuy} more (max {grid.maxPerPerson} per person)
                </p>
              )}
            </div>
          )}
        </div>

        <div className="lg:w-80">
          {countdown && (grid.status === "open" || grid.status === "locked") && (
            <Card className="mb-4" data-testid="card-countdown">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Game Countdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center" data-testid="text-countdown">
                  <div className="text-lg font-bold" data-testid="text-countdown-value">
                    Game starts in {countdown.days}d {countdown.hours}h {countdown.minutes}m
                  </div>
                  <div className="grid grid-cols-4 gap-2 mt-3">
                    <div className="text-center">
                      <div className="text-2xl font-bold" data-testid="text-countdown-days">{countdown.days}</div>
                      <div className="text-xs text-muted-foreground">Days</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold" data-testid="text-countdown-hours">{countdown.hours}</div>
                      <div className="text-xs text-muted-foreground">Hours</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold" data-testid="text-countdown-minutes">{countdown.minutes}</div>
                      <div className="text-xs text-muted-foreground">Minutes</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold" data-testid="text-countdown-seconds">{countdown.seconds}</div>
                      <div className="text-xs text-muted-foreground">Seconds</div>
                    </div>
                  </div>
                  <div className="text-sm text-muted-foreground mt-2" data-testid="text-game-date">
                    {new Date(grid.gameDate).toLocaleString()}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="mb-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Payout Structure</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: "Q1", percent: grid.q1Payout, score: grid.q1HomeScore !== null ? `${grid.q1HomeScore}-${grid.q1AwayScore}` : null },
                { label: "Q2 (Halftime)", percent: grid.q2Payout, score: grid.q2HomeScore !== null ? `${grid.q2HomeScore}-${grid.q2AwayScore}` : null },
                { label: "Q3", percent: grid.q3Payout, score: grid.q3HomeScore !== null ? `${grid.q3HomeScore}-${grid.q3AwayScore}` : null },
                { label: "Final", percent: grid.finalPayout, score: grid.finalHomeScore !== null ? `${grid.finalHomeScore}-${grid.finalAwayScore}` : null },
              ].map((q) => {
                const amount = Math.round(stats.prizePool * (q.percent / 100));
                const payout = payouts.find(p => p.quarter === q.label.toLowerCase().split(" ")[0] && !p.isReverse);
                return (
                  <div key={q.label} className="flex items-center justify-between">
                    <div>
                      <span className="font-medium">{q.label}</span>
                      {q.score && <span className="text-sm text-muted-foreground ml-2">({q.score})</span>}
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{formatMoney(amount)}</div>
                      <div className="text-xs text-muted-foreground">{q.percent}%</div>
                    </div>
                  </div>
                );
              })}
              {grid.reverseEnabled && (
                <>
                  <div className="pt-2 border-t">
                    <div className="text-sm font-medium text-blue-600 dark:text-blue-400 mb-2">Reverse Payouts ({grid.reversePercent}%)</div>
                    {[
                      { label: "Q1", percent: grid.q1Payout },
                      { label: "Q2 (Halftime)", percent: grid.q2Payout },
                      { label: "Q3", percent: grid.q3Payout },
                      { label: "Final", percent: grid.finalPayout },
                    ].map((q) => {
                      const reverseAmount = Math.round(stats.prizePool * (q.percent / 100) * ((grid.reversePercent || 0) / 100));
                      return (
                        <div key={`reverse-${q.label}`} className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">{q.label}</span>
                          <span className="font-medium text-blue-600 dark:text-blue-400">{formatMoney(reverseAmount)}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="flex items-center gap-2 mt-3 pt-3 border-t text-xs text-muted-foreground" data-testid="text-platform-fee-note">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>A 5% platform fee applies to payouts.</span>
              </div>
            </CardContent>
          </Card>

          {userSquares.length > 0 && (
            <Card className="mb-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Your Squares</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 text-sm">
                  {userSquares.map((sq) => (
                    <div key={sq.id} className="flex items-center justify-between">
                      <span>Row {sq.row + 1}, Col {sq.col + 1}</span>
                      {numbersAssigned && (
                        <span className="text-muted-foreground">
                          {sq.homeNumber}-{sq.awayNumber}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {isCreator && (
            <Card className="mb-4" data-testid="card-financial-summary">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <DollarSign className="w-4 h-4" />
                  Financial Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Total Collected</span>
                  <span className="font-bold" data-testid="text-total-collected">{formatMoney(stats.totalPot)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Platform Fee</span>
                  <span className="font-medium text-muted-foreground" data-testid="text-platform-fee">-{formatMoney(stats.platformFee)}</span>
                </div>
                <div className="border-t pt-2 flex items-center justify-between">
                  <span className="text-sm font-medium">Prize Pool</span>
                  <span className="font-bold" data-testid="text-prize-pool">{formatMoney(stats.prizePool)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Paid Out</span>
                  <span className="font-medium" data-testid="text-paid-out">
                    {formatMoney(payouts.filter(p => p.paidAt).reduce((sum, p) => sum + (p.amount || 0), 0))}
                  </span>
                </div>
                <div className="border-t pt-2 flex items-center justify-between">
                  <span className="text-sm font-medium">Remaining</span>
                  <span className="font-bold" data-testid="text-remaining">
                    {formatMoney(stats.prizePool - payouts.filter(p => p.paidAt).reduce((sum, p) => sum + (p.amount || 0), 0))}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {isCreator && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Commissioner Controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {grid.status === "open" && stats.available > 0 && (
                  <Button 
                    variant="outline"
                    className="w-full" 
                    onClick={() => setBatchAssignDialogOpen(true)}
                    data-testid="button-batch-assign"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Batch Assign
                  </Button>
                )}
                {grid.status === "open" && stats.sold > 0 && stats.available > 0 && (
                  <Button 
                    variant="outline"
                    className="w-full" 
                    onClick={() => {
                      if (confirm(`Shrink grid to fit ${stats.sold} purchased squares? Empty squares will be removed.`)) {
                        shrinkGridMutation.mutate();
                      }
                    }}
                    disabled={shrinkGridMutation.isPending}
                    data-testid="button-shrink-grid"
                  >
                    <Minus className="w-4 h-4 mr-2" />
                    {shrinkGridMutation.isPending ? "Shrinking..." : `Shrink to ${stats.sold} Squares`}
                  </Button>
                )}
                {grid.status === "open" && (
                  <Button 
                    className="w-full" 
                    onClick={() => assignNumbersMutation.mutate()}
                    disabled={assignNumbersMutation.isPending}
                    data-testid="button-assign-numbers"
                  >
                    <Shuffle className="w-4 h-4 mr-2" />
                    {assignNumbersMutation.isPending ? "Assigning..." : "Assign Numbers"}
                  </Button>
                )}
                {(grid.status === "locked" || grid.status === "live") && (
                  <Button 
                    className="w-full" 
                    onClick={() => setScoreDialogOpen(true)}
                    data-testid="button-update-score"
                  >
                    <Play className="w-4 h-4 mr-2" />
                    Update Score
                  </Button>
                )}
                {grid.status !== "completed" && grid.status !== "cancelled" && (
                  <Button 
                    variant="destructive" 
                    className="w-full"
                    onClick={() => {
                      if (confirm("Are you sure? This will refund all participants.")) {
                        cancelGridMutation.mutate();
                      }
                    }}
                    disabled={cancelGridMutation.isPending}
                    data-testid="button-cancel-grid"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel & Refund
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={purchaseDialogOpen} onOpenChange={setPurchaseDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Purchase Squares</DialogTitle>
            <DialogDescription>
              You are about to purchase {grid.assignmentType === "player_pick" ? selectedSquares.length : randomCount} square(s)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex justify-between text-lg">
              <span>Total Cost:</span>
              <span className="font-bold">
                {formatMoney((grid.assignmentType === "player_pick" ? selectedSquares.length : randomCount) * grid.pricePerSquare)}
              </span>
            </div>
            
            <div className="space-y-3">
              <Label>Payment Method</Label>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant={paymentMethod === "wallet" ? "default" : "outline"}
                  className="h-auto py-3 flex flex-col gap-1"
                  onClick={() => setPaymentMethod("wallet")}
                  disabled={walletBalance < ((grid.assignmentType === "player_pick" ? selectedSquares.length : randomCount) * grid.pricePerSquare)}
                  data-testid="button-pay-wallet"
                >
                  <Wallet className="w-5 h-5" />
                  <span className="text-xs">Wallet</span>
                  <span className="text-xs text-muted-foreground">
                    Balance: {formatMoney(walletBalance)}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant={paymentMethod === "card" ? "default" : "outline"}
                  className="h-auto py-3 flex flex-col gap-1"
                  onClick={() => setPaymentMethod("card")}
                  data-testid="button-pay-card"
                >
                  <CreditCard className="w-5 h-5" />
                  <span className="text-xs">Card</span>
                  <span className="text-xs text-muted-foreground">
                    Secure checkout
                  </span>
                </Button>
              </div>
              {walletBalance < ((grid.assignmentType === "player_pick" ? selectedSquares.length : randomCount) * grid.pricePerSquare) && paymentMethod === "wallet" && (
                <p className="text-sm text-destructive">
                  Insufficient wallet balance. Please use card payment.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPurchaseDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handlePurchase}
              disabled={purchaseMutation.isPending || checkoutMutation.isPending || 
                (paymentMethod === "wallet" && walletBalance < ((grid.assignmentType === "player_pick" ? selectedSquares.length : randomCount) * grid.pricePerSquare))}
              data-testid="button-confirm-purchase"
            >
              {(purchaseMutation.isPending || checkoutMutation.isPending) ? "Processing..." : 
                paymentMethod === "card" ? "Pay with Card" : "Pay with Wallet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={scoreDialogOpen} onOpenChange={setScoreDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Score</DialogTitle>
            <DialogDescription>
              Enter the score at the end of the quarter
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Quarter</Label>
              <div className="grid grid-cols-4 gap-2 mt-2">
                {(["q1", "q2", "q3", "final"] as const).map((q) => (
                  <Button
                    key={q}
                    variant={scoreQuarter === q ? "default" : "outline"}
                    onClick={() => setScoreQuarter(q)}
                    data-testid={`button-quarter-${q}`}
                  >
                    {q === "final" ? "Final" : q.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{grid.homeTeam}</Label>
                <Input
                  type="number"
                  min={0}
                  value={homeScore}
                  onChange={(e) => setHomeScore(parseInt(e.target.value) || 0)}
                  data-testid="input-home-score"
                />
              </div>
              <div>
                <Label>{grid.awayTeam}</Label>
                <Input
                  type="number"
                  min={0}
                  value={awayScore}
                  onChange={(e) => setAwayScore(parseInt(e.target.value) || 0)}
                  data-testid="input-away-score"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScoreDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={() => updateScoreMutation.mutate({ quarter: scoreQuarter, homeScore, awayScore })}
              disabled={updateScoreMutation.isPending}
              data-testid="button-confirm-score"
            >
              {updateScoreMutation.isPending ? "Updating..." : "Update Score"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={batchAssignDialogOpen} onOpenChange={setBatchAssignDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Batch Assign Squares</DialogTitle>
            <DialogDescription>
              Assign multiple empty squares to a participant
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Select Participant</Label>
              <Select value={batchAssignUserId} onValueChange={setBatchAssignUserId}>
                <SelectTrigger data-testid="select-batch-assign-user">
                  <SelectValue placeholder="Choose a participant" />
                </SelectTrigger>
                <SelectContent>
                  {(participants || []).map((p) => (
                    <SelectItem key={p.userId} value={p.userId} data-testid={`select-item-participant-${p.userId}`}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>How many squares?</Label>
              <Input
                type="number"
                min={1}
                max={Math.min(10, stats.available)}
                value={batchAssignCount}
                onChange={(e) => setBatchAssignCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
                data-testid="input-batch-assign-count"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {stats.available} empty square(s) available
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-random"
                checked={batchAssignRandom}
                onCheckedChange={(checked) => setBatchAssignRandom(checked === true)}
                data-testid="checkbox-batch-assign-random"
              />
              <Label htmlFor="batch-random" className="cursor-pointer">Random assignment</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchAssignDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => batchAssignMutation.mutate({ targetUserId: batchAssignUserId, count: batchAssignCount })}
              disabled={batchAssignMutation.isPending || !batchAssignUserId || batchAssignCount < 1}
              data-testid="button-confirm-batch-assign"
            >
              {batchAssignMutation.isPending ? "Assigning..." : `Assign ${batchAssignCount} Square(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
