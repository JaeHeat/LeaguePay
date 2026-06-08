import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { PublicHeader } from "@/components/public-header";
import { DynastyToolsNav } from "@/components/dynasty-tools-nav";
import { Separator } from "@/components/ui/separator";
import { 
  ArrowLeftRight, Plus, X, Search, Loader2, Copy, Share2, 
  Check, TrendingUp, TrendingDown, Scale, Trophy, AlertTriangle,
  ChevronRight, ChevronDown, Trash2, ExternalLink, Settings, Users,
  User, Import, ArrowUp, ArrowDown, Minus, Target
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { apiRequest } from "@/lib/queryClient";
import { useRoute, Link, useSearch } from "wouter";
import { useDebounce } from "@/hooks/use-debounce";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useRecentUsernames } from "@/hooks/use-recent-usernames";

interface PlayerValue {
  sleeperId: string;
  name: string;
  position: string;
  team: string;
  value: number;
  age: number | null;
  tier: string;
}

interface PickValue {
  id: string;
  round: number;
  year: number;
  value: number;
  tier: string;
  pick?: number;
  originalOwner?: string;
}

interface RecentTrade {
  id: string;
  timestamp: number;
  sideA: { players: PlayerValue[]; picks: PickValue[] };
  sideB: { players: PlayerValue[]; picks: PickValue[] };
  netValue: number;
  superflex: boolean;
}

interface LeagueSettings {
  format: "dynasty" | "redraft";
  superflex: boolean;
  ppr: number;
  tep: number;
}

interface SleeperTeam {
  rosterId: number;
  ownerName: string;
  ownerId: string;
  avatar: string;
  record: string;
  players: PlayerValue[];
  picks: any[];
  rosterValue: number;
  pickValue: number;
  totalValue: number;
  rank: number;
}

interface SleeperLeague {
  leagueId: string;
  name: string;
  type?: string;
  isSuperFlex?: boolean;
  settings?: {
    pprType: "standard" | "half" | "full";
    tep: boolean;
    tepBonus: number;
  };
}

interface TradeImpact {
  teamName: string;
  before: {
    totalValue: number;
    rosterValue: number;
    pickValue: number;
    rank: number;
  };
  after: {
    totalValue: number;
    rosterValue: number;
    pickValue: number;
    rank: number;
  };
  changes: {
    value: number;
    valuePercent: number;
    rank: number;
  };
  positionChanges: Record<string, { before: number; after: number; change: number }>;
  trade: {
    givingValue: number;
    receivingValue: number;
    netValue: number;
  };
}

type TradeAsset = PlayerValue | PickValue;

interface TradeAnalysis {
  sideA: {
    players: PlayerValue[];
    picks: PickValue[];
    totalValue: number;
  };
  sideB: {
    players: PlayerValue[];
    picks: PickValue[];
    totalValue: number;
  };
  difference: number;
  percentDifference: number;
  winner: "A" | "B" | "even";
  verdict: string;
  superflex: boolean;
  shareCode?: string;
}

const POSITION_COLORS: Record<string, string> = {
  QB: "bg-red-500",
  RB: "bg-green-500",
  WR: "bg-blue-500",
  TE: "bg-purple-500",
  K: "bg-gray-500",
  DEF: "bg-yellow-600",
};

const currentYear = new Date().getFullYear();
const PICK_YEARS = [currentYear, currentYear + 1, currentYear + 2, currentYear + 3];
const PICK_ROUNDS = [1, 2, 3, 4, 5];

function formatValue(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return value.toString();
}

function getValueTierColor(tier: string): string {
  switch (tier) {
    case "Elite": return "bg-yellow-500 text-yellow-950";
    case "Star": return "bg-purple-500 text-white";
    case "Starter": return "bg-blue-500 text-white";
    case "Depth": return "bg-gray-500 text-white";
    case "Rookie": return "bg-green-500 text-white";
    default: return "bg-muted text-muted-foreground";
  }
}

function isPickAsset(asset: TradeAsset): asset is PickValue {
  return "round" in asset && "year" in asset;
}

export default function TradeCalculator() {
  const [match, params] = useRoute("/trade-calculator/:shareCode");
  const searchParams = useSearch();
  const urlUser = new URLSearchParams(searchParams).get("user");
  const urlLeague = new URLSearchParams(searchParams).get("league");
  const urlPlayer = new URLSearchParams(searchParams).get("player");
  const { toast } = useToast();
  
  // League Settings
  const [settings, setSettings] = useState<LeagueSettings>({
    format: "dynasty",
    superflex: true,
    ppr: 1,
    tep: 0,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  
  // Sleeper Import State
  const [importMode, setImportMode] = useState<"manual" | "sleeper">("manual");
  const [sleeperUsername, setSleeperUsername] = useState("");
  const [sleeperLeagues, setSleeperLeagues] = useState<SleeperLeague[]>([]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>("");
  const [leagueTeams, setLeagueTeams] = useState<SleeperTeam[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<SleeperTeam | null>(null);
  const [tradePartner, setTradePartner] = useState<SleeperTeam | null>(null);
  const [isLoadingLeagues, setIsLoadingLeagues] = useState(false);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  
  // Trade Assets
  const [sideAPlayers, setSideAPlayers] = useState<PlayerValue[]>([]);
  const [sideAPicks, setSideAPicks] = useState<PickValue[]>([]);
  const [sideBPlayers, setSideBPlayers] = useState<PlayerValue[]>([]);
  const [sideBPicks, setSideBPicks] = useState<PickValue[]>([]);
  
  // Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlayerValue[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchSide, setSearchSide] = useState<"A" | "B" | null>(null);
  const [showPickDialog, setShowPickDialog] = useState(false);
  const [pickDialogSide, setPickDialogSide] = useState<"A" | "B">("A");
  
  // Analysis State
  const [analysis, setAnalysis] = useState<TradeAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  
  // Trade Impact State
  const [tradeImpact, setTradeImpact] = useState<TradeImpact | null>(null);
  const [isCalculatingImpact, setIsCalculatingImpact] = useState(false);
  
  // Sleeper Account Link State
  const [sleeperLinked, setSleeperLinked] = useState(false);
  const [isLinkingAccount, setIsLinkingAccount] = useState(false);
  
  // Recent Trades History
  const [recentTrades, setRecentTrades] = useState<RecentTrade[]>([]);
  const [showRecentTrades, setShowRecentTrades] = useState(false);
  
  const { recentUsernames, saveUsername, removeUsername } = useRecentUsernames();
  
  const [showQuickAddA, setShowQuickAddA] = useState(false);
  const [showQuickAddB, setShowQuickAddB] = useState(false);
  const [quickAddFilter, setQuickAddFilter] = useState("");
  const [pickProjection, setPickProjection] = useState<"early" | "mid" | "late">("mid");

  const lastRemovedRef = useRef<{
    type: "player" | "pick";
    side: "A" | "B";
    player?: PlayerValue;
    pick?: PickValue;
    timer?: ReturnType<typeof setTimeout>;
  } | null>(null);

  const debouncedSearch = useDebounce(searchQuery, 300);
  
  // Load recent trades from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("recentTrades");
      if (stored) {
        setRecentTrades(JSON.parse(stored));
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (match && params?.shareCode) {
      loadSharedResult(params.shareCode);
    }
  }, [match, params?.shareCode]);

  useEffect(() => {
    if (debouncedSearch.length >= 2) {
      searchPlayers(debouncedSearch);
    } else {
      setSearchResults([]);
    }
  }, [debouncedSearch, settings.superflex]);

  // Calculate trade impact when trade changes and team is selected
  useEffect(() => {
    if (selectedTeam && selectedLeagueId && (sideAPlayers.length > 0 || sideAPicks.length > 0 || sideBPlayers.length > 0 || sideBPicks.length > 0)) {
      calculateTradeImpact();
    } else {
      setTradeImpact(null);
    }
  }, [sideAPlayers, sideAPicks, sideBPlayers, sideBPicks, selectedTeam]);

  // Auto-load linked Sleeper account on mount
  useEffect(() => {
    async function checkLinkedSleeper() {
      try {
        const response = await fetch("/api/user/sleeper-link");
        if (response.ok) {
          const data = await response.json();
          if (data.linked && data.sleeperUsername) {
            setSleeperUsername(data.sleeperUsername);
            setSleeperLinked(true);
            // Auto-load leagues when we have a linked account
            const leaguesResponse = await fetch(`/api/sleeper/user/${data.sleeperUsername}/leagues?dynasty=true`);
            if (leaguesResponse.ok) {
              const leaguesData = await leaguesResponse.json();
              setSleeperLeagues(leaguesData.leagues || []);
              if (leaguesData.leagues?.length > 0) {
                setImportMode("sleeper");
              }
            }
          }
        }
      } catch (error) {
        // Not logged in or error - no action needed
      }
    }
    checkLinkedSleeper();
  }, []);

  useEffect(() => {
    if (urlUser && !sleeperUsername) {
      setSleeperUsername(urlUser);
      setImportMode("sleeper");
      fetch(`/api/sleeper/user/${urlUser}/leagues?dynasty=true`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data?.leagues) {
            setSleeperLeagues(data.leagues);
            if (urlLeague) {
              loadLeagueTeams(urlLeague);
            }
          }
        })
        .catch(() => {});
    }
  }, [urlUser, urlLeague]);

  useEffect(() => {
    if (urlPlayer && sideAPlayers.length === 0) {
      fetch(`/api/trade/players?search=${encodeURIComponent(urlPlayer)}&sf=${settings.superflex}`)
        .then(res => res.ok ? res.json() : [])
        .then((players: PlayerValue[]) => {
          if (players.length > 0) {
            const exactMatch = players.find(
              p => p.name.toLowerCase() === urlPlayer.toLowerCase()
            ) || players[0];
            setSideAPlayers([exactMatch]);
            toast({
              title: "Player Added",
              description: `${exactMatch.name} has been added to the Give side.`,
            });
          }
        })
        .catch(() => {});
    }
  }, [urlPlayer]);

  async function linkSleeperAccount() {
    if (!sleeperUsername.trim()) return;
    setIsLinkingAccount(true);
    try {
      const response = await apiRequest("POST", "/api/user/sleeper-link", { sleeperUsername: sleeperUsername.trim() });
      if (!response.ok) throw new Error("Failed to link account");
      setSleeperLinked(true);
      toast({
        title: "Sleeper Linked",
        description: "Your Sleeper account is now linked. We'll remember it for next time.",
      });
    } catch (error) {
      toast({
        title: "Link Failed",
        description: "Could not link your Sleeper account. Are you logged in?",
        variant: "destructive",
      });
    } finally {
      setIsLinkingAccount(false);
    }
  }

  async function unlinkSleeperAccount() {
    try {
      await apiRequest("DELETE", "/api/user/sleeper-link");
      setSleeperLinked(false);
      setSleeperUsername("");
      setSleeperLeagues([]);
      setLeagueTeams([]);
      setSelectedTeam(null);
      toast({
        title: "Account Unlinked",
        description: "Your Sleeper account has been unlinked.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not unlink account.",
        variant: "destructive",
      });
    }
  }

  async function loadSharedResult(shareCode: string) {
    try {
      const response = await fetch(`/api/trade/share/${shareCode}`);
      if (!response.ok) throw new Error("Trade not found");
      const data = await response.json();
      setSettings({ ...settings, superflex: data.superflex });
      setSideAPlayers(data.sideA.players);
      setSideAPicks(data.sideA.picks.map((p: any, i: number) => ({ ...p, id: `a-pick-${i}` })));
      setSideBPlayers(data.sideB.players);
      setSideBPicks(data.sideB.picks.map((p: any, i: number) => ({ ...p, id: `b-pick-${i}` })));
      setAnalysis(data);
    } catch (error) {
      toast({
        title: "Not Found",
        description: "This trade could not be found or has expired.",
        variant: "destructive",
      });
    }
  }

  async function searchPlayers(query: string) {
    setIsSearching(true);
    try {
      const response = await fetch(`/api/trade/players?search=${encodeURIComponent(query)}&sf=${settings.superflex}`);
      const data = await response.json();
      setSearchResults(data);
    } catch (error) {
      console.error("Search failed:", error);
    } finally {
      setIsSearching(false);
    }
  }

  async function lookupSleeperUser(usernameOverride?: string) {
    const username = usernameOverride || sleeperUsername;
    if (!username.trim()) return;
    if (usernameOverride) {
      setSleeperUsername(usernameOverride);
    }
    setIsLoadingLeagues(true);
    try {
      const response = await fetch(`/api/sleeper/user/${username}/leagues?dynasty=true`);
      if (!response.ok) throw new Error("User not found");
      const data = await response.json();
      setSleeperLeagues(data.leagues || []);
      if ((data.leagues || []).length > 0) {
        saveUsername(username);
      } else {
        toast({
          title: "No Leagues Found",
          description: "This user has no dynasty leagues on Sleeper.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "User Not Found",
        description: "Could not find this Sleeper username.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingLeagues(false);
    }
  }

  async function loadLeagueTeams(leagueId: string) {
    setIsLoadingTeams(true);
    setSelectedLeagueId(leagueId);
    try {
      const response = await fetch(`/api/trade/league/${leagueId}/teams`);
      if (!response.ok) throw new Error("Failed to load league");
      const data = await response.json();
      setLeagueTeams(data.teams);
      setSettings({
        ...settings,
        superflex: data.superflex,
        ppr: data.ppr || 1,
        tep: data.tep || 0,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not load league teams.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingTeams(false);
    }
  }

  function selectTeam(team: SleeperTeam) {
    setSelectedTeam(team);
    setTradePartner(null);
    // Clear trade when selecting a new team
    setSideAPlayers([]);
    setSideAPicks([]);
    setSideBPlayers([]);
    setSideBPicks([]);
    setAnalysis(null);
    setTradeImpact(null);
  }
  
  function selectTradePartner(team: SleeperTeam | null) {
    if (team && tradePartner?.rosterId !== team.rosterId && (sideBPlayers.length > 0 || sideBPicks.length > 0)) {
      const confirmed = window.confirm("Switching partners will clear the receive side of your trade. Continue?");
      if (!confirmed) return;
    }
    setTradePartner(team);
    setSideBPlayers([]);
    setSideBPicks([]);
    setAnalysis(null);
    setTradeImpact(null);
  }
  
  function getPositionalNeedInfo(): { weakestPosition: string; fillsNeed: boolean; filledPositions: string[] } | null {
    if (!selectedTeam) return null;
    const positions = ["QB", "RB", "WR", "TE"];
    const positionTotals: Record<string, number> = {};
    for (const pos of positions) {
      positionTotals[pos] = selectedTeam.players
        .filter(p => p.position === pos)
        .reduce((sum, p) => sum + p.value, 0);
    }
    let weakestPosition = positions[0];
    let minValue = positionTotals[positions[0]];
    for (const pos of positions) {
      if (positionTotals[pos] < minValue) {
        minValue = positionTotals[pos];
        weakestPosition = pos;
      }
    }
    const getPlayers = sideBPlayers;
    const filledPositions = getPlayers
      .filter(p => p.position === weakestPosition)
      .map(p => p.position);
    const fillsNeed = filledPositions.length > 0;
    return { weakestPosition, fillsNeed, filledPositions };
  }

  function getBalanceSuggestions(): { from: "A" | "B"; players: PlayerValue[] } | null {
    const sideATotal = sideAPlayers.reduce((sum, p) => sum + p.value, 0) + sideAPicks.reduce((sum, p) => sum + p.value, 0);
    const sideBTotal = sideBPlayers.reduce((sum, p) => sum + p.value, 0) + sideBPicks.reduce((sum, p) => sum + p.value, 0);
    const diff = Math.abs(sideATotal - sideBTotal);
    
    // Only suggest if trade is lopsided (>15% difference from the higher side)
    const higherSide = Math.max(sideATotal, sideBTotal);
    if (higherSide === 0 || diff < higherSide * 0.15) return null;
    
    // Determine which side needs more
    if (sideATotal > sideBTotal) {
      // Side A is giving more, suggest adds to Side B
      if (!tradePartner) return null;
      const availablePlayers = tradePartner.players
        .filter(p => !sideBPlayers.find(sp => sp.sleeperId === p.sleeperId))
        .filter(p => p.value > 0 && p.value <= diff * 1.3)
        .sort((a, b) => Math.abs(diff - a.value) - Math.abs(diff - b.value))
        .slice(0, 5);
      return availablePlayers.length > 0 ? { from: "B", players: availablePlayers } : null;
    } else {
      // Side B is giving more, suggest adds to Side A
      if (!selectedTeam) return null;
      const availablePlayers = selectedTeam.players
        .filter(p => !sideAPlayers.find(sp => sp.sleeperId === p.sleeperId))
        .filter(p => p.value > 0 && p.value <= diff * 1.3)
        .sort((a, b) => Math.abs(diff - a.value) - Math.abs(diff - b.value))
        .slice(0, 5);
      return availablePlayers.length > 0 ? { from: "A", players: availablePlayers } : null;
    }
  }

  async function calculateTradeImpact() {
    if (!selectedTeam || !selectedLeagueId) return;
    
    setIsCalculatingImpact(true);
    try {
      const response = await apiRequest("POST", "/api/trade/impact", {
        leagueId: selectedLeagueId,
        rosterId: selectedTeam.rosterId,
        givingPlayers: sideAPlayers,
        givingPicks: sideAPicks,
        receivingPlayers: sideBPlayers,
        receivingPicks: sideBPicks,
        settings: {
          superflex: settings.superflex,
          ppr: settings.ppr,
          tep: settings.tep,
        },
      });
      const data = await response.json();
      setTradeImpact(data);
    } catch (error) {
      console.error("Impact calculation failed:", error);
    } finally {
      setIsCalculatingImpact(false);
    }
  }

  function addPlayer(player: PlayerValue) {
    if (searchSide === "A") {
      if (!sideAPlayers.find(p => p.sleeperId === player.sleeperId)) {
        setSideAPlayers([...sideAPlayers, player]);
      }
    } else if (searchSide === "B") {
      if (!sideBPlayers.find(p => p.sleeperId === player.sleeperId)) {
        setSideBPlayers([...sideBPlayers, player]);
      }
    }
    setSearchQuery("");
    setSearchResults([]);
    setSearchSide(null);
  }

  function addPlayerFromTeam(player: PlayerValue, side: "A" | "B") {
    if (side === "A") {
      if (!sideAPlayers.find(p => p.sleeperId === player.sleeperId)) {
        setSideAPlayers([...sideAPlayers, player]);
      }
    } else {
      if (!sideBPlayers.find(p => p.sleeperId === player.sleeperId)) {
        setSideBPlayers([...sideBPlayers, player]);
      }
    }
    setAnalysis(null);
  }

  function removePlayerA(sleeperId: string) {
    const player = sideAPlayers.find(p => p.sleeperId === sleeperId);
    setSideAPlayers(sideAPlayers.filter(p => p.sleeperId !== sleeperId));
    setAnalysis(null);
    if (player) {
      if (lastRemovedRef.current?.timer) clearTimeout(lastRemovedRef.current.timer);
      lastRemovedRef.current = { type: "player", side: "A", player };
      const timer = setTimeout(() => { lastRemovedRef.current = null; }, 5000);
      lastRemovedRef.current.timer = timer;
      toast({
        title: "Player removed",
        description: `${player.name} removed from Give side`,
        action: <ToastAction altText="Undo" data-testid="button-undo-remove" onClick={() => {
          if (lastRemovedRef.current?.type === "player" && lastRemovedRef.current.player) {
            setSideAPlayers(prev => [...prev, lastRemovedRef.current!.player!]);
            clearTimeout(lastRemovedRef.current.timer);
            lastRemovedRef.current = null;
          }
        }}>Undo</ToastAction>,
      });
    }
  }

  function removePlayerB(sleeperId: string) {
    const player = sideBPlayers.find(p => p.sleeperId === sleeperId);
    setSideBPlayers(sideBPlayers.filter(p => p.sleeperId !== sleeperId));
    setAnalysis(null);
    if (player) {
      if (lastRemovedRef.current?.timer) clearTimeout(lastRemovedRef.current.timer);
      lastRemovedRef.current = { type: "player", side: "B", player };
      const timer = setTimeout(() => { lastRemovedRef.current = null; }, 5000);
      lastRemovedRef.current.timer = timer;
      toast({
        title: "Player removed",
        description: `${player.name} removed from Get side`,
        action: <ToastAction altText="Undo" data-testid="button-undo-remove" onClick={() => {
          if (lastRemovedRef.current?.type === "player" && lastRemovedRef.current.player) {
            setSideBPlayers(prev => [...prev, lastRemovedRef.current!.player!]);
            clearTimeout(lastRemovedRef.current.timer);
            lastRemovedRef.current = null;
          }
        }}>Undo</ToastAction>,
      });
    }
  }

  function openPickDialog(side: "A" | "B") {
    setPickDialogSide(side);
    setShowPickDialog(true);
  }

  function getProjectionMultiplier(projection: "early" | "mid" | "late"): number {
    switch (projection) {
      case "early": return 1.3;
      case "late": return 0.7;
      default: return 1.0;
    }
  }

  function addPick(year: number, round: number, baseValue: number, tier: string) {
    const pickId = `${Date.now()}-${Math.random()}`;
    const multiplier = getProjectionMultiplier(pickProjection);
    const value = Math.round(baseValue * multiplier);
    const newPick: PickValue = { id: pickId, year, round, value, tier };
    
    if (pickDialogSide === "A") {
      setSideAPicks([...sideAPicks, newPick]);
    } else {
      setSideBPicks([...sideBPicks, newPick]);
    }
    setShowPickDialog(false);
    setPickProjection("mid");
    setAnalysis(null);
  }

  function removePickA(pickId: string) {
    const pick = sideAPicks.find(p => p.id === pickId);
    setSideAPicks(sideAPicks.filter(p => p.id !== pickId));
    setAnalysis(null);
    if (pick) {
      if (lastRemovedRef.current?.timer) clearTimeout(lastRemovedRef.current.timer);
      lastRemovedRef.current = { type: "pick", side: "A", pick };
      const timer = setTimeout(() => { lastRemovedRef.current = null; }, 5000);
      lastRemovedRef.current.timer = timer;
      toast({
        title: "Player removed",
        description: `${pick.year} Round ${pick.round} pick removed from Give side`,
        action: <ToastAction altText="Undo" data-testid="button-undo-remove" onClick={() => {
          if (lastRemovedRef.current?.type === "pick" && lastRemovedRef.current.pick) {
            setSideAPicks(prev => [...prev, lastRemovedRef.current!.pick!]);
            clearTimeout(lastRemovedRef.current.timer);
            lastRemovedRef.current = null;
          }
        }}>Undo</ToastAction>,
      });
    }
  }

  function removePickB(pickId: string) {
    const pick = sideBPicks.find(p => p.id === pickId);
    setSideBPicks(sideBPicks.filter(p => p.id !== pickId));
    setAnalysis(null);
    if (pick) {
      if (lastRemovedRef.current?.timer) clearTimeout(lastRemovedRef.current.timer);
      lastRemovedRef.current = { type: "pick", side: "B", pick };
      const timer = setTimeout(() => { lastRemovedRef.current = null; }, 5000);
      lastRemovedRef.current.timer = timer;
      toast({
        title: "Player removed",
        description: `${pick.year} Round ${pick.round} pick removed from Get side`,
        action: <ToastAction altText="Undo" data-testid="button-undo-remove" onClick={() => {
          if (lastRemovedRef.current?.type === "pick" && lastRemovedRef.current.pick) {
            setSideBPicks(prev => [...prev, lastRemovedRef.current!.pick!]);
            clearTimeout(lastRemovedRef.current.timer);
            lastRemovedRef.current = null;
          }
        }}>Undo</ToastAction>,
      });
    }
  }

  async function analyzeTrade() {
    if (sideAPlayers.length + sideAPicks.length === 0 && sideBPlayers.length + sideBPicks.length === 0) {
      toast({
        title: "Add Assets",
        description: "Add players or picks to both sides to analyze the trade.",
        variant: "destructive",
      });
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await apiRequest("POST", "/api/trade/analyze", {
        sideA: {
          players: sideAPlayers.map(p => p.sleeperId),
          picks: sideAPicks.map(p => ({ year: p.year, round: p.round })),
        },
        sideB: {
          players: sideBPlayers.map(p => p.sleeperId),
          picks: sideBPicks.map(p => ({ year: p.year, round: p.round })),
        },
        superflex: settings.superflex,
      });
      const data = await response.json();
      setAnalysis(data);
      saveToRecentTrades();
    } catch (error: any) {
      toast({
        title: "Analysis Failed",
        description: error.message || "Could not analyze the trade.",
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function saveAndShare() {
    if (!analysis) return;
    try {
      const response = await apiRequest("POST", "/api/trade/share", {
        ...analysis,
        sideA: {
          players: sideAPlayers,
          picks: sideAPicks,
          totalValue: analysis.sideA.totalValue,
        },
        sideB: {
          players: sideBPlayers,
          picks: sideBPicks,
          totalValue: analysis.sideB.totalValue,
        },
      });
      const data = await response.json();
      setAnalysis({ ...analysis, shareCode: data.shareCode });
      setShareDialogOpen(true);
    } catch (error) {
      toast({
        title: "Save Failed",
        description: "Could not save the trade.",
        variant: "destructive",
      });
    }
  }

  function copyShareLink() {
    if (!analysis?.shareCode) return;
    const url = `${window.location.origin}/trade-calculator/${analysis.shareCode}`;
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
    toast({
      title: "Link Copied",
      description: "Share link copied to clipboard!",
    });
  }

  function saveToRecentTrades() {
    if (sideAPlayers.length === 0 && sideAPicks.length === 0 && sideBPlayers.length === 0 && sideBPicks.length === 0) return;
    
    const sideATotal = sideAPlayers.reduce((sum, p) => sum + p.value, 0) + sideAPicks.reduce((sum, p) => sum + p.value, 0);
    const sideBTotal = sideBPlayers.reduce((sum, p) => sum + p.value, 0) + sideBPicks.reduce((sum, p) => sum + p.value, 0);
    
    const trade: RecentTrade = {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: Date.now(),
      sideA: { players: [...sideAPlayers], picks: [...sideAPicks] },
      sideB: { players: [...sideBPlayers], picks: [...sideBPicks] },
      netValue: sideBTotal - sideATotal,
      superflex: settings.superflex,
    };
    
    const updated = [trade, ...recentTrades].slice(0, 10);
    setRecentTrades(updated);
    try {
      localStorage.setItem("recentTrades", JSON.stringify(updated));
    } catch (e) {}
  }
  
  function loadRecentTrade(trade: RecentTrade) {
    setSideAPlayers(trade.sideA.players);
    setSideAPicks(trade.sideA.picks);
    setSideBPlayers(trade.sideB.players);
    setSideBPicks(trade.sideB.picks);
    setSettings(s => ({ ...s, superflex: trade.superflex }));
    setAnalysis(null);
    setTradeImpact(null);
    setShowRecentTrades(false);
  }
  
  function clearRecentTrades() {
    setRecentTrades([]);
    try {
      localStorage.removeItem("recentTrades");
    } catch (e) {}
  }
  
  function resetCalculator() {
    setSideAPlayers([]);
    setSideAPicks([]);
    setSideBPlayers([]);
    setSideBPicks([]);
    setAnalysis(null);
    setSearchQuery("");
    setSearchResults([]);
    setTradeImpact(null);
  }

  const sideAValue = sideAPlayers.reduce((sum, p) => sum + p.value, 0) + sideAPicks.reduce((sum, p) => sum + p.value, 0);
  const sideBValue = sideBPlayers.reduce((sum, p) => sum + p.value, 0) + sideBPicks.reduce((sum, p) => sum + p.value, 0);

  const ogTitle = analysis
    ? `Trade Analysis: ${sideAPlayers.map(p => p.name).slice(0, 2).join(", ") || "Team A"} vs ${sideBPlayers.map(p => p.name).slice(0, 2).join(", ") || "Team B"}`
    : "Dynasty Trade Calculator | LeaguePay";
  const ogDescription = analysis?.verdict || "Analyze dynasty trades with customizable league settings. Import your Sleeper team to see how trades impact your ranking.";

  usePageMeta({
    title: ogTitle,
    description: ogDescription,
    ogTitle,
    ogDescription,
    ogType: "website",
    ogUrl: analysis?.shareCode ? `${window.location.origin}/trade-calculator/${analysis.shareCode}` : undefined,
  });

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />
      
      <main className="container mx-auto px-4 py-8 max-w-7xl">
        <DynastyToolsNav 
          currentTool="trade-calculator" 
          sleeperUsername={sleeperUsername}
          leagueId={selectedLeagueId}
        />
        
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Dynasty Trade Calculator</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Analyze dynasty trades with customizable league settings. Import your Sleeper team to see how trades impact your ranking.
          </p>
        </div>

        {/* Settings Bar */}
        <Card className="mb-6">
          <CardContent className="pt-4 pb-4">
            <div className="flex flex-wrap items-center gap-4 justify-between">
              <div className="flex flex-wrap items-center gap-4">
                {/* Format Toggle */}
                <div className="flex items-center gap-2">
                  <Label className="text-sm">Format:</Label>
                  <Select
                    value={settings.format}
                    onValueChange={(v) => setSettings({ ...settings, format: v as "dynasty" | "redraft" })}
                  >
                    <SelectTrigger className="w-[120px]" data-testid="select-format">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dynasty">Dynasty</SelectItem>
                      <SelectItem value="redraft">Redraft</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Superflex Toggle */}
                <div className="flex items-center gap-2">
                  <Switch
                    id="superflex"
                    checked={settings.superflex}
                    onCheckedChange={(v) => setSettings({ ...settings, superflex: v })}
                    data-testid="switch-superflex"
                  />
                  <Label htmlFor="superflex" className="text-sm">Superflex</Label>
                </div>

                {/* PPR Select */}
                <div className="flex items-center gap-2">
                  <Label className="text-sm">PPR:</Label>
                  <Select
                    value={settings.ppr.toString()}
                    onValueChange={(v) => setSettings({ ...settings, ppr: parseFloat(v) })}
                  >
                    <SelectTrigger className="w-[100px]" data-testid="select-ppr">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Standard</SelectItem>
                      <SelectItem value="0.5">Half PPR</SelectItem>
                      <SelectItem value="1">Full PPR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* TEP Toggle */}
                <div className="flex items-center gap-2">
                  <Switch
                    id="tep"
                    checked={settings.tep > 0}
                    onCheckedChange={(v) => setSettings({ ...settings, tep: v ? 0.5 : 0 })}
                    data-testid="switch-tep"
                  />
                  <Label htmlFor="tep" className="text-sm">TEP</Label>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {recentTrades.length > 0 && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setShowRecentTrades(!showRecentTrades)}
                    data-testid="button-recent-trades"
                  >
                    History ({recentTrades.length})
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={resetCalculator} data-testid="button-reset">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Reset
                </Button>
              </div>
            </div>
            
            {showRecentTrades && recentTrades.length > 0 && (
              <div className="mt-4 border-t pt-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium text-sm">Recent Trades</h4>
                  <Button variant="ghost" size="sm" onClick={clearRecentTrades}>
                    <Trash2 className="w-3 h-3 mr-1" />
                    Clear
                  </Button>
                </div>
                <div className="space-y-2 max-h-[200px] overflow-y-auto">
                  {recentTrades.map((trade) => (
                    <button
                      key={trade.id}
                      onClick={() => loadRecentTrade(trade)}
                      className="w-full p-2 rounded bg-muted hover-elevate text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm flex-wrap">
                          <span className="text-muted-foreground">Give:</span>
                          {trade.sideA.players.slice(0, 2).map(p => (
                            <Badge key={p.sleeperId} variant="outline" className="text-xs">{p.name}</Badge>
                          ))}
                          {trade.sideA.picks.length > 0 && (
                            <Badge variant="outline" className="text-xs">+{trade.sideA.picks.length} picks</Badge>
                          )}
                          {trade.sideA.players.length > 2 && (
                            <span className="text-xs text-muted-foreground">+{trade.sideA.players.length - 2}</span>
                          )}
                        </div>
                        <Badge variant={trade.netValue > 0 ? "default" : "secondary"} className="shrink-0">
                          {trade.netValue > 0 ? "+" : ""}{formatValue(trade.netValue)}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm mt-1 flex-wrap">
                        <span className="text-muted-foreground">Get:</span>
                        {trade.sideB.players.slice(0, 2).map(p => (
                          <Badge key={p.sleeperId} variant="outline" className="text-xs">{p.name}</Badge>
                        ))}
                        {trade.sideB.picks.length > 0 && (
                          <Badge variant="outline" className="text-xs">+{trade.sideB.picks.length} picks</Badge>
                        )}
                        {trade.sideB.players.length > 2 && (
                          <span className="text-xs text-muted-foreground">+{trade.sideB.players.length - 2}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Import Mode Tabs */}
        <Tabs value={importMode} onValueChange={(v) => setImportMode(v as "manual" | "sleeper")} className="mb-6">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-2">
            <TabsTrigger value="manual" data-testid="tab-manual">
              <Scale className="w-4 h-4 mr-2" />
              Manual Entry
            </TabsTrigger>
            <TabsTrigger value="sleeper" data-testid="tab-sleeper">
              <Import className="w-4 h-4 mr-2" />
              Import from Sleeper
            </TabsTrigger>
          </TabsList>

          {/* Sleeper Import Panel */}
          <TabsContent value="sleeper" className="mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Import Your Sleeper Team
                </CardTitle>
                <CardDescription>
                  See how trades impact your team's ranking and value
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Username lookup */}
                <div className="flex gap-2">
                  <Input
                    placeholder="Enter Sleeper username..."
                    value={sleeperUsername}
                    onChange={(e) => setSleeperUsername(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && lookupSleeperUser()}
                    data-testid="input-sleeper-username"
                    disabled={sleeperLinked}
                  />
                  <Button onClick={() => lookupSleeperUser()} disabled={isLoadingLeagues || sleeperLinked} data-testid="button-lookup-user">
                    {isLoadingLeagues ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  </Button>
                </div>
                
                {recentUsernames.length > 0 && !sleeperLinked && sleeperLeagues.length === 0 && (
                  <div data-testid="recent-usernames-panel">
                    <p className="text-xs text-muted-foreground mb-2">Recent</p>
                    <div className="flex flex-wrap gap-1.5">
                      {recentUsernames.map((username) => (
                        <div key={username} className="flex items-center gap-0.5" data-testid={`recent-username-${username}`}>
                          <Badge
                            variant="secondary"
                            className="cursor-pointer"
                            onClick={() => lookupSleeperUser(username)}
                            data-testid={`button-recent-username-${username}`}
                          >
                            {username}
                          </Badge>
                          <button
                            onClick={() => removeUsername(username)}
                            className="text-muted-foreground hover:text-foreground p-0.5"
                            data-testid={`button-remove-recent-${username}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {sleeperLeagues.length > 0 && !sleeperLinked && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={linkSleeperAccount}
                    disabled={isLinkingAccount}
                    className="w-full"
                    data-testid="button-link-sleeper"
                  >
                    {isLinkingAccount ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 mr-2" />
                    )}
                    Remember My Sleeper Account
                  </Button>
                )}
                
                {sleeperLinked && (
                  <div className="flex items-center justify-between text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                    <span className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-green-500" />
                      Linked to {sleeperUsername}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={unlinkSleeperAccount}
                      className="h-auto py-1 px-2"
                      data-testid="button-unlink-sleeper"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Unlink
                    </Button>
                  </div>
                )}

                {/* League selection */}
                {sleeperLeagues.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm">Select a Dynasty League:</Label>
                    <div className="grid gap-2 max-h-[200px] overflow-y-auto">
                      {sleeperLeagues.map((league) => (
                        <Button
                          key={league.leagueId}
                          variant={selectedLeagueId === league.leagueId ? "default" : "outline"}
                          className="justify-start"
                          onClick={() => loadLeagueTeams(league.leagueId)}
                          disabled={isLoadingTeams}
                          data-testid={`button-league-${league.leagueId}`}
                        >
                          {league.name}
                          {selectedLeagueId === league.leagueId && isLoadingTeams && (
                            <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                          )}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Team selection */}
                {leagueTeams.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm">Select Your Team:</Label>
                    <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3 max-h-[300px] overflow-y-auto">
                      {leagueTeams.map((team) => (
                        <Button
                          key={team.rosterId}
                          variant={selectedTeam?.rosterId === team.rosterId ? "default" : "outline"}
                          className="justify-between h-auto py-2"
                          onClick={() => selectTeam(team)}
                          data-testid={`button-team-${team.rosterId}`}
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center overflow-hidden">
                              {team.avatar ? (
                                <img src={`https://sleepercdn.com/avatars/thumbs/${team.avatar}`} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <User className="w-4 h-4" />
                              )}
                            </div>
                            <span className="text-sm truncate max-w-[100px]">{team.ownerName}</span>
                          </div>
                          <div className="text-right text-xs">
                            <div className="font-bold">#{team.rank}</div>
                            <div className="text-muted-foreground">{formatValue(team.totalValue)}</div>
                          </div>
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Selected team roster */}
                {selectedTeam && (
                  <div className="pt-4 border-t">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">{selectedTeam.ownerName}'s Roster</h3>
                        <p className="text-sm text-muted-foreground">
                          Rank #{selectedTeam.rank} | Value: {formatValue(selectedTeam.totalValue)}
                        </p>
                      </div>
                      <Badge variant="outline">{selectedTeam.record}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      Click players to add them to "You Give" side
                    </p>
                    <div className="flex flex-wrap gap-1 max-h-[150px] overflow-y-auto">
                      {selectedTeam.players.filter(p => p.value > 0).slice(0, 20).map((player) => (
                        <Button
                          key={player.sleeperId}
                          variant="outline"
                          size="sm"
                          className="text-xs h-7"
                          onClick={() => addPlayerFromTeam(player, "A")}
                          disabled={sideAPlayers.some(p => p.sleeperId === player.sleeperId)}
                          data-testid={`button-roster-player-${player.sleeperId}`}
                        >
                          <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white text-xs mr-1 px-1`}>
                            {player.position}
                          </Badge>
                          {player.name.split(' ').pop()}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Trade Partner Selection */}
                {selectedTeam && (
                  <div className="pt-4 border-t">
                    <h3 className="font-semibold mb-2 flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4" />
                      Select Trade Partner
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[200px] overflow-y-auto">
                      {leagueTeams
                        .filter(t => t.rosterId !== selectedTeam.rosterId)
                        .map((team) => (
                          <Button
                            key={team.rosterId}
                            variant={tradePartner?.rosterId === team.rosterId ? "default" : "outline"}
                            size="sm"
                            className="flex flex-col items-start h-auto p-2 text-left"
                            onClick={() => selectTradePartner(tradePartner?.rosterId === team.rosterId ? null : team)}
                            data-testid={`button-partner-${team.rosterId}`}
                          >
                            <div className="flex items-center gap-2 w-full">
                              <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center overflow-hidden shrink-0">
                                {team.avatar ? (
                                  <img src={`https://sleepercdn.com/avatars/thumbs/${team.avatar}`} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <User className="w-3 h-3" />
                                )}
                              </div>
                              <span className="text-xs truncate">{team.ownerName}</span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-1">
                              #{team.rank} • {formatValue(team.totalValue)}
                            </div>
                          </Button>
                        ))}
                    </div>
                  </div>
                )}
                
                {/* Trade Partner Roster */}
                {tradePartner && (
                  <div className="pt-4 border-t bg-muted/30 -mx-6 px-6 pb-4 -mb-6 rounded-b-lg">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold text-primary">{tradePartner.ownerName}'s Roster</h3>
                        <p className="text-sm text-muted-foreground">
                          Rank #{tradePartner.rank} | Value: {formatValue(tradePartner.totalValue)}
                        </p>
                      </div>
                      <Badge variant="outline">{tradePartner.record}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      Click players to add them to "You Get" side
                    </p>
                    <div className="flex flex-wrap gap-1 max-h-[150px] overflow-y-auto">
                      {tradePartner.players.filter(p => p.value > 0).slice(0, 25).map((player) => (
                        <Button
                          key={player.sleeperId}
                          variant="outline"
                          size="sm"
                          className="text-xs h-7"
                          onClick={() => addPlayerFromTeam(player, "B")}
                          disabled={sideBPlayers.some(p => p.sleeperId === player.sleeperId)}
                          data-testid={`button-partner-player-${player.sleeperId}`}
                        >
                          <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white text-xs mr-1 px-1`}>
                            {player.position}
                          </Badge>
                          {player.name.split(' ').pop()}
                        </Button>
                      ))}
                    </div>
                    
                    {/* Trade partner picks */}
                    {tradePartner.picks.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs text-muted-foreground mb-2">Draft Picks:</p>
                        <div className="flex flex-wrap gap-1">
                          {tradePartner.picks.slice(0, 12).map((pick, idx) => (
                            <Button
                              key={idx}
                              variant="outline"
                              size="sm"
                              className="text-xs h-6"
                              onClick={() => {
                                const pickId = `${Date.now()}-${Math.random()}`;
                                const tier = pick.round <= 2 ? "early" : "mid";
                                const value = pick.round === 1 ? 2000 : pick.round === 2 ? 1200 : pick.round === 3 ? 600 : 300;
                                setSideBPicks(prev => [...prev, { 
                                  id: pickId, 
                                  year: parseInt(pick.year) || 2025, 
                                  round: pick.round, 
                                  value, 
                                  tier,
                                  originalOwner: tradePartner.ownerName
                                }]);
                              }}
                              disabled={sideBPicks.some(p => 
                                p.year === (parseInt(pick.year) || 2025) && 
                                p.round === pick.round && 
                                p.originalOwner === tradePartner.ownerName
                              )}
                              data-testid={`button-partner-pick-${pick.year}-${pick.round}`}
                            >
                              '{String(pick.year).slice(-2)} R{pick.round}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        
        {/* Trade Balance Suggestions */}
        {(() => {
          const suggestions = getBalanceSuggestions();
          if (!suggestions) return null;
          const sideName = suggestions.from === "A" ? "You Give" : "You Get";
          return (
            <Card className="mb-6 border-yellow-500/50 bg-yellow-50/10">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-start gap-3">
                  <Scale className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium text-sm mb-2">
                      Trade looks lopsided! Consider adding to "{sideName}" side:
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {suggestions.players.map((player) => (
                        <Button
                          key={player.sleeperId}
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 border-yellow-500/50"
                          onClick={() => addPlayerFromTeam(player, suggestions.from)}
                          data-testid={`button-suggest-${player.sleeperId}`}
                        >
                          <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white text-xs mr-1 px-1`}>
                            {player.position}
                          </Badge>
                          {player.name.split(' ').pop()}
                          <span className="ml-1 text-muted-foreground">({formatValue(player.value)})</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })()}

        {/* Trade Panels */}
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          {/* Side A - You Give */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  {selectedTeam ? "You Give" : "Team A Gets"}
                </CardTitle>
                <Badge variant="outline" className="text-lg font-bold">
                  {formatValue(sideAValue)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {sideAPlayers.map((player) => (
                <div 
                  key={player.sleeperId}
                  className="flex items-center justify-between p-2 rounded bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                      {player.position}
                    </Badge>
                    <div>
                      <p className="font-medium">{player.name}</p>
                      <p className="text-xs text-muted-foreground">{player.team}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{formatValue(player.value)}</span>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6"
                      onClick={() => removePlayerA(player.sleeperId)}
                      data-testid={`button-remove-a-${player.sleeperId}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}

              {sideAPicks.map((pick) => (
                <div 
                  key={pick.id}
                  className="flex items-center justify-between p-2 rounded bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="w-10 justify-center">
                      Pick
                    </Badge>
                    <div>
                      <p className="font-medium">{pick.year} Round {pick.round}</p>
                      {pick.originalOwner && (
                        <p className="text-xs text-muted-foreground">via {pick.originalOwner}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{formatValue(pick.value)}</span>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6"
                      onClick={() => removePickA(pick.id)}
                      data-testid={`button-remove-a-pick-${pick.id}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}

              <div className="flex gap-2 flex-wrap">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="flex-1 min-w-[100px]"
                  onClick={() => setSearchSide(searchSide === "A" ? null : "A")}
                  data-testid="button-add-player-a"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Player
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="flex-1 min-w-[100px]"
                  onClick={() => openPickDialog("A")}
                  data-testid="button-add-pick-a"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Pick
                </Button>
                {selectedTeam && (
                  <Button 
                    variant="secondary" 
                    size="sm" 
                    className="flex-1 min-w-[100px]"
                    onClick={() => {
                      setShowQuickAddA(!showQuickAddA);
                      setShowQuickAddB(false);
                      setQuickAddFilter("");
                    }}
                    data-testid="button-quick-add-a"
                  >
                    <User className="w-4 h-4 mr-2" />
                    From Roster
                  </Button>
                )}
              </div>

              {showQuickAddA && selectedTeam && (
                <div className="space-y-2 border rounded-lg p-3 bg-muted/50">
                  <Input
                    placeholder="Filter roster..."
                    value={quickAddFilter}
                    onChange={(e) => setQuickAddFilter(e.target.value)}
                    className="mb-2"
                    data-testid="input-quick-filter-a"
                  />
                  <div className="max-h-[200px] overflow-y-auto space-y-1">
                    {selectedTeam.players
                      .filter(p => !sideAPlayers.find(sp => sp.sleeperId === p.sleeperId))
                      .filter(p => 
                        !quickAddFilter || 
                        p.name.toLowerCase().includes(quickAddFilter.toLowerCase()) ||
                        p.position.toLowerCase().includes(quickAddFilter.toLowerCase())
                      )
                      .sort((a, b) => b.value - a.value)
                      .map((player) => (
                        <button
                          key={player.sleeperId}
                          onClick={() => addPlayerFromTeam(player, "A")}
                          className="w-full flex items-center justify-between p-2 rounded hover-elevate text-left"
                        >
                          <div className="flex items-center gap-2">
                            <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white text-xs`}>
                              {player.position}
                            </Badge>
                            <span className="text-sm">{player.name}</span>
                          </div>
                          <span className="font-mono text-xs">{formatValue(player.value)}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {searchSide === "A" && (
                <div className="space-y-2">
                  <Input
                    placeholder="Search players..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                    data-testid="input-search-a"
                  />
                  {isSearching && (
                    <div className="flex justify-center py-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                  )}
                  {searchResults.length > 0 && (
                    <div className="max-h-[200px] overflow-y-auto space-y-1">
                      {searchResults.map((player) => (
                        <button
                          key={player.sleeperId}
                          onClick={() => addPlayer(player)}
                          className="w-full flex items-center justify-between p-2 rounded hover-elevate text-left"
                          data-testid={`button-result-${player.sleeperId}`}
                        >
                          <div className="flex items-center gap-2">
                            <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white`}>
                              {player.position}
                            </Badge>
                            <span>{player.name}</span>
                          </div>
                          <span className="font-mono text-sm">{formatValue(player.value)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Side B - You Get */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  {selectedTeam ? "You Get" : "Team B Gets"}
                </CardTitle>
                <Badge variant="outline" className="text-lg font-bold">
                  {formatValue(sideBValue)}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {sideBPlayers.map((player) => (
                <div 
                  key={player.sleeperId}
                  className="flex items-center justify-between p-2 rounded bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white w-10 justify-center`}>
                      {player.position}
                    </Badge>
                    <div>
                      <p className="font-medium">{player.name}</p>
                      <p className="text-xs text-muted-foreground">{player.team}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{formatValue(player.value)}</span>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6"
                      onClick={() => removePlayerB(player.sleeperId)}
                      data-testid={`button-remove-b-${player.sleeperId}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}

              {sideBPicks.map((pick) => (
                <div 
                  key={pick.id}
                  className="flex items-center justify-between p-2 rounded bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="w-10 justify-center">
                      Pick
                    </Badge>
                    <div>
                      <p className="font-medium">{pick.year} Round {pick.round}</p>
                      {pick.originalOwner && (
                        <p className="text-xs text-muted-foreground">via {pick.originalOwner}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{formatValue(pick.value)}</span>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6"
                      onClick={() => removePickB(pick.id)}
                      data-testid={`button-remove-b-pick-${pick.id}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}

              <div className="flex gap-2 flex-wrap">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="flex-1 min-w-[100px]"
                  onClick={() => setSearchSide(searchSide === "B" ? null : "B")}
                  data-testid="button-add-player-b"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Player
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="flex-1 min-w-[100px]"
                  onClick={() => openPickDialog("B")}
                  data-testid="button-add-pick-b"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Pick
                </Button>
                {leagueTeams.length > 0 && (
                  <Button 
                    variant="secondary" 
                    size="sm" 
                    className="flex-1 min-w-[100px]"
                    onClick={() => {
                      setShowQuickAddB(!showQuickAddB);
                      setShowQuickAddA(false);
                      setQuickAddFilter("");
                    }}
                    data-testid="button-quick-add-b"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    From League
                  </Button>
                )}
              </div>

              {showQuickAddB && leagueTeams.length > 0 && (
                <div className="space-y-2 border rounded-lg p-3 bg-muted/50">
                  <Input
                    placeholder="Search all league players..."
                    value={quickAddFilter}
                    onChange={(e) => setQuickAddFilter(e.target.value)}
                    className="mb-2"
                    data-testid="input-quick-filter-b"
                  />
                  <div className="max-h-[200px] overflow-y-auto space-y-1">
                    {leagueTeams
                      .flatMap(team => team.players.map(p => ({ ...p, ownerName: team.ownerName })))
                      .filter(p => !sideBPlayers.find(sp => sp.sleeperId === p.sleeperId))
                      .filter(p => 
                        !quickAddFilter || 
                        p.name.toLowerCase().includes(quickAddFilter.toLowerCase()) ||
                        p.position.toLowerCase().includes(quickAddFilter.toLowerCase()) ||
                        p.ownerName?.toLowerCase().includes(quickAddFilter.toLowerCase())
                      )
                      .sort((a, b) => b.value - a.value)
                      .slice(0, 50)
                      .map((player) => (
                        <button
                          key={player.sleeperId}
                          onClick={() => addPlayerFromTeam(player, "B")}
                          className="w-full flex items-center justify-between p-2 rounded hover-elevate text-left"
                        >
                          <div className="flex items-center gap-2">
                            <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white text-xs`}>
                              {player.position}
                            </Badge>
                            <div>
                              <span className="text-sm">{player.name}</span>
                              <p className="text-xs text-muted-foreground">{player.ownerName}</p>
                            </div>
                          </div>
                          <span className="font-mono text-xs">{formatValue(player.value)}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {searchSide === "B" && (
                <div className="space-y-2">
                  <Input
                    placeholder="Search players..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                    data-testid="input-search-b"
                  />
                  {isSearching && (
                    <div className="flex justify-center py-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                  )}
                  {searchResults.length > 0 && (
                    <div className="max-h-[200px] overflow-y-auto space-y-1">
                      {searchResults.map((player) => (
                        <button
                          key={player.sleeperId}
                          onClick={() => addPlayer(player)}
                          className="w-full flex items-center justify-between p-2 rounded hover-elevate text-left"
                          data-testid={`button-result-b-${player.sleeperId}`}
                        >
                          <div className="flex items-center gap-2">
                            <Badge className={`${POSITION_COLORS[player.position] || "bg-gray-500"} text-white`}>
                              {player.position}
                            </Badge>
                            <span>{player.name}</span>
                          </div>
                          <span className="font-mono text-sm">{formatValue(player.value)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Trade Impact Panel (when team is selected) */}
        {selectedTeam && tradeImpact && (
          <Card className="mb-6 border-primary/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                Trade Impact on Your Team
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-6">
                {/* Value Change */}
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-1">Value Change</p>
                  <div className={`text-2xl font-bold flex items-center justify-center gap-1 ${
                    tradeImpact.changes.value > 0 ? "text-green-500" : 
                    tradeImpact.changes.value < 0 ? "text-red-500" : ""
                  }`}>
                    {tradeImpact.changes.value > 0 ? (
                      <ArrowUp className="w-5 h-5" />
                    ) : tradeImpact.changes.value < 0 ? (
                      <ArrowDown className="w-5 h-5" />
                    ) : (
                      <Minus className="w-5 h-5" />
                    )}
                    {tradeImpact.changes.value > 0 ? "+" : ""}{formatValue(tradeImpact.changes.value)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    ({tradeImpact.changes.valuePercent > 0 ? "+" : ""}{tradeImpact.changes.valuePercent}%)
                  </p>
                </div>

                {/* Rank Change */}
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-1">Rank Change</p>
                  <div className={`text-2xl font-bold flex items-center justify-center gap-1 ${
                    tradeImpact.changes.rank > 0 ? "text-green-500" : 
                    tradeImpact.changes.rank < 0 ? "text-red-500" : ""
                  }`}>
                    {tradeImpact.changes.rank > 0 ? (
                      <ArrowUp className="w-5 h-5" />
                    ) : tradeImpact.changes.rank < 0 ? (
                      <ArrowDown className="w-5 h-5" />
                    ) : (
                      <Minus className="w-5 h-5" />
                    )}
                    #{tradeImpact.before.rank} → #{tradeImpact.after.rank}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {tradeImpact.changes.rank > 0 ? `Up ${tradeImpact.changes.rank} spot${tradeImpact.changes.rank > 1 ? "s" : ""}` :
                     tradeImpact.changes.rank < 0 ? `Down ${Math.abs(tradeImpact.changes.rank)} spot${Math.abs(tradeImpact.changes.rank) > 1 ? "s" : ""}` :
                     "No change"}
                  </p>
                </div>

                {/* Net Value */}
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-1">Trade Net Value</p>
                  <div className={`text-2xl font-bold ${
                    tradeImpact.trade.netValue > 0 ? "text-green-500" : 
                    tradeImpact.trade.netValue < 0 ? "text-red-500" : ""
                  }`}>
                    {tradeImpact.trade.netValue > 0 ? "+" : ""}{formatValue(tradeImpact.trade.netValue)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Give: {formatValue(tradeImpact.trade.givingValue)} | Get: {formatValue(tradeImpact.trade.receivingValue)}
                  </p>
                </div>
              </div>

              {/* Position Breakdown */}
              <Separator className="my-4" />
              <div className="grid grid-cols-4 gap-4">
                {Object.entries(tradeImpact.positionChanges).map(([pos, data]) => (
                  <div key={pos} className="text-center">
                    <Badge className={`${POSITION_COLORS[pos] || "bg-gray-500"} text-white mb-1`}>
                      {pos}
                    </Badge>
                    <div className={`text-sm font-semibold ${
                      data.change > 0 ? "text-green-500" : 
                      data.change < 0 ? "text-red-500" : ""
                    }`}>
                      {data.change > 0 ? "+" : ""}{formatValue(data.change)}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Analyze Button */}
        <div className="flex justify-center mb-6">
          <Button 
            size="lg" 
            onClick={analyzeTrade}
            disabled={isAnalyzing || (sideAPlayers.length + sideAPicks.length === 0 && sideBPlayers.length + sideBPicks.length === 0)}
            data-testid="button-analyze"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Scale className="w-4 h-4 mr-2" />
                Analyze Trade
              </>
            )}
          </Button>
        </div>

        {/* Analysis Results */}
        {analysis && (
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center text-center">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${
                  analysis.winner === "even" ? "bg-yellow-500/20" :
                  analysis.winner === "A" ? "bg-green-500/20" : "bg-blue-500/20"
                }`}>
                  {analysis.winner === "even" ? (
                    <Scale className="w-8 h-8 text-yellow-500" />
                  ) : (
                    <Trophy className={`w-8 h-8 ${analysis.winner === "A" ? "text-green-500" : "text-blue-500"}`} />
                  )}
                </div>

                <h2 className="text-2xl font-bold mb-2" data-testid="text-trade-verdict">
                  {analysis.winner === "even" ? (
                    "Fair Trade"
                  ) : selectedTeam ? (
                    analysis.winner === "A" ? "You Lose Value" : "You Win Value"
                  ) : (
                    <>Team {analysis.winner} Wins</>
                  )}
                </h2>

                <p className="text-muted-foreground mb-4">{analysis.verdict}</p>

                {(() => {
                  const needInfo = getPositionalNeedInfo();
                  if (!needInfo || !selectedTeam) return null;
                  return (
                    <>
                      {needInfo.fillsNeed && (
                        <div className="flex items-center gap-2 mb-3" data-testid="text-fills-need">
                          <Target className="w-5 h-5 text-green-500" />
                          <span className="text-sm font-medium text-green-600 dark:text-green-400">
                            Fills a need at {needInfo.weakestPosition}
                          </span>
                        </div>
                      )}
                      {needInfo.fillsNeed && analysis.winner === "A" && selectedTeam && (
                        <p className="text-sm text-muted-foreground mb-3" data-testid="text-positional-weakness-note">
                          (but addresses a positional weakness)
                        </p>
                      )}
                    </>
                  );
                })()}

                <div className="flex items-center gap-4 mb-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">
                      {selectedTeam ? "You Give" : "Team A Value"}
                    </p>
                    <p className="text-xl font-bold">{formatValue(analysis.sideA.totalValue)}</p>
                  </div>
                  
                  <ArrowLeftRight className="w-6 h-6 text-muted-foreground" />
                  
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">
                      {selectedTeam ? "You Get" : "Team B Value"}
                    </p>
                    <p className="text-xl font-bold">{formatValue(analysis.sideB.totalValue)}</p>
                  </div>
                </div>

                {analysis.difference > 0 && (
                  <Badge variant="outline" className="text-lg">
                    Difference: {formatValue(analysis.difference)} ({analysis.percentDifference.toFixed(1)}%)
                  </Badge>
                )}

                <div className="mt-4">
                  <Button variant="outline" onClick={saveAndShare} data-testid="button-share-trade">
                    <Share2 className="w-4 h-4 mr-2" />
                    Share Trade
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <Card className="bg-muted/50">
          <CardContent className="p-4 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <AlertTriangle className="w-4 h-4" />
              Values are estimates based on dynasty market data and may vary by league
            </div>
            <Link href="/valuation">
              <Button variant="ghost" className="text-primary" data-testid="link-valuation">
                Try Team Valuation
                <ExternalLink className="w-4 h-4 ml-1" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </main>

      {/* Pick Dialog */}
      <Dialog open={showPickDialog} onOpenChange={(open) => { setShowPickDialog(open); if (!open) setPickProjection("mid"); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Draft Pick</DialogTitle>
            <DialogDescription>
              Select a year, round, and projection
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="flex items-center gap-2">
              <Label className="text-sm">Projection:</Label>
              <Select
                value={pickProjection}
                onValueChange={(v) => setPickProjection(v as "early" | "mid" | "late")}
              >
                <SelectTrigger className="w-[160px]" data-testid="select-pick-projection">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="early">Early (1.3x)</SelectItem>
                  <SelectItem value="mid">Mid (1.0x)</SelectItem>
                  <SelectItem value="late">Late (0.7x)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {PICK_YEARS.map((year) => (
              <div key={year}>
                <p className="text-sm font-medium mb-2">{year}</p>
                <div className="flex gap-2 flex-wrap">
                  {PICK_ROUNDS.map((round) => {
                    const baseValue = settings.superflex
                      ? Math.round(8000 * Math.pow(0.55, round - 1) * (1 - (year - currentYear) * 0.15))
                      : Math.round(7000 * Math.pow(0.5, round - 1) * (1 - (year - currentYear) * 0.15));
                    const displayValue = Math.round(baseValue * getProjectionMultiplier(pickProjection));
                    const tier = round === 1 ? "Elite" : round === 2 ? "Star" : round === 3 ? "Starter" : "Depth";
                    
                    return (
                      <Button
                        key={`${year}-${round}`}
                        variant="outline"
                        size="sm"
                        onClick={() => addPick(year, round, baseValue, tier)}
                        data-testid={`button-pick-${year}-${round}`}
                      >
                        Rd {round} ({formatValue(displayValue)})
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Share Dialog */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Trade Analysis</DialogTitle>
            <DialogDescription>
              Share this link to show your trade
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input 
              readOnly 
              value={analysis?.shareCode ? `${window.location.origin}/trade-calculator/${analysis.shareCode}` : ""}
              data-testid="input-share-trade-link"
            />
            <Button onClick={copyShareLink} data-testid="button-copy-trade-link">
              {copiedShare ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShareDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
