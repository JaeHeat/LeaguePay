import { useState, useEffect, useRef } from "react";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogDescription } from "@/components/ui/dialog";
import { PublicHeader } from "@/components/public-header";
import { Shuffle, Trophy, Users, Play, RotateCcw, Copy, Dice1, Flag, Timer, Medal, Award, Zap, AlertTriangle, Goal, CircleDot, Disc, Target, PersonStanding, X, Maximize2, Download, Loader2, ExternalLink, Sparkles, Eye, ChevronRight, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface Team {
  id: string;
  name: string;
  weight?: number;
  color: string;
  pixelColorIndex: number;
  sleeperAvatarUrl?: string | null;
  sleeperDisplayName?: string | null;
}

interface SleeperTeam {
  teamName: string;
  sleeperRosterId?: string;
  sleeperOwnerId?: string;
  sleeperDisplayName?: string;
  sleeperAvatarUrl?: string | null;
  weight: number;
  displayOrder: number;
}

interface LotteryResult {
  team: Team;
  position: number;
  balls?: number;
}

interface RaceState {
  positions: {
    team: Team;
    progress: number;
    lane: number;
    stumbling: boolean;
    boosting: boolean;
    finished: boolean;
    finishPosition?: number;
  }[];
  commentary: string;
  phase: "countdown" | "racing" | "photo_finish" | "finished";
  countdownValue?: number;
}

type RandomizerMethod = "pure_random" | "weighted_lottery" | "animated_race" | "nba_reveal";
type Sport = "nfl" | "nba" | "mlb" | "nhl";

const TEAM_COLORS = [
  "bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500",
  "bg-purple-500", "bg-pink-500", "bg-orange-500", "bg-cyan-500",
  "bg-indigo-500", "bg-teal-500", "bg-rose-500", "bg-emerald-500",
  "bg-violet-500", "bg-amber-500"
];

// Pixel art style player colors for retro look
const PIXEL_COLORS = [
  { jersey: "#DC2626", pants: "#1E40AF", helmet: "#DC2626" }, // Red/Blue
  { jersey: "#2563EB", pants: "#F59E0B", helmet: "#2563EB" }, // Blue/Gold
  { jersey: "#16A34A", pants: "#FFFFFF", helmet: "#16A34A" }, // Green/White
  { jersey: "#7C3AED", pants: "#FCD34D", helmet: "#7C3AED" }, // Purple/Yellow
  { jersey: "#EA580C", pants: "#1E3A8A", helmet: "#EA580C" }, // Orange/Navy
  { jersey: "#0891B2", pants: "#F97316", helmet: "#0891B2" }, // Cyan/Orange
  { jersey: "#BE185D", pants: "#ECFDF5", helmet: "#BE185D" }, // Pink/White
  { jersey: "#1F2937", pants: "#F59E0B", helmet: "#1F2937" }, // Black/Gold
  { jersey: "#059669", pants: "#F59E0B", helmet: "#059669" }, // Emerald/Gold
  { jersey: "#7C2D12", pants: "#FEF3C7", helmet: "#7C2D12" }, // Brown/Cream
  { jersey: "#4338CA", pants: "#EF4444", helmet: "#4338CA" }, // Indigo/Red
  { jersey: "#0D9488", pants: "#312E81", helmet: "#0D9488" }, // Teal/Purple
  { jersey: "#DB2777", pants: "#1E3A8A", helmet: "#DB2777" }, // Magenta/Navy
  { jersey: "#CA8A04", pants: "#14532D", helmet: "#CA8A04" }, // Yellow/Green
];

const SPORT_CONFIG = {
  nfl: {
    name: "Football",
    fieldColor: "bg-green-600",
    lineColor: "border-white",
    endZoneColor: "bg-red-600",
    endZoneColor2: "bg-blue-600",
    lines: 10,
    unit: "yard",
    commentary: {
      start: ["Kickoff!", "And they're off!", "The 100-yard dash begins!", "Here we go!"],
      lead: ["{team} breaks away!", "{team} has the lead!", "{team} sprinting ahead!", "Look at {team} go!"],
      stumble: ["{team} gets tackled!", "{team} trips!", "{team} loses their footing!", "Flag on the play for {team}!"],
      boost: ["{team} finds a hole!", "{team} jukes the defender!", "{team} breaks a tackle!", "Turbo boost for {team}!"],
      photoFinish: ["It's going to be close at the goal line!", "Photo finish incoming!", "Down to the wire!", "Neck and neck!"],
      finish: ["{team} scores!", "Touchdown {team}!", "{team} crosses the goal line!", "{team} wins the race!"],
    },
  },
  nba: {
    name: "Basketball",
    fieldColor: "bg-amber-700",
    lineColor: "border-white",
    endZoneColor: "bg-amber-800",
    lines: 5,
    unit: "ft",
    commentary: {
      start: ["Tip-off!", "The race is on!", "Down the court they go!", "Fast break!"],
      lead: ["{team} coast to coast!", "{team} in transition!", "{team} leading the break!", "{team} pushing the pace!"],
      stumble: ["{team} gets blocked!", "{team} turns it over!", "{team} loses the handle!", "Steal on {team}!"],
      boost: ["{team} on the fast break!", "{team} with the crossover!", "{team} drives to the rim!", "{team} with the spin move!"],
      photoFinish: ["Who will score first?!", "This is tight!", "Racing to the basket!", "Photo finish at the rim!"],
      finish: ["{team} scores!", "And-one for {team}!", "{team} finishes!", "{team} with the layup!"],
    },
  },
  mlb: {
    name: "Baseball",
    fieldColor: "bg-green-600",
    lineColor: "border-amber-200",
    endZoneColor: "bg-amber-600",
    lines: 4,
    unit: "base",
    commentary: {
      start: ["Play ball!", "And the race begins!", "Rounding the bases!", "Here we go!"],
      lead: ["{team} rounding third!", "{team} heading home!", "{team} stretching for extra bases!", "{team} in the lead!"],
      stumble: ["{team} gets caught in a rundown!", "{team} overruns the base!", "{team} slides too late!", "{team} hesitates!"],
      boost: ["{team} steals a base!", "{team} takes off!", "{team} with incredible speed!", "Wave them home, {team}!"],
      photoFinish: ["It's going to be close at home!", "Here comes the throw!", "Slide or no slide?!", "Bang-bang play!"],
      finish: ["{team} scores!", "Safe at home for {team}!", "{team} crosses the plate!", "{team} comes around to score!"],
    },
  },
  nhl: {
    name: "Hockey",
    fieldColor: "bg-blue-100 dark:bg-blue-900",
    lineColor: "border-red-500",
    endZoneColor: "bg-blue-200 dark:bg-blue-800",
    lines: 5,
    unit: "zone",
    commentary: {
      start: ["Face-off!", "Puck drop!", "The race is on!", "Here we go!"],
      lead: ["{team} breaking away!", "{team} on a breakaway!", "{team} skating hard!", "{team} with the puck!"],
      stumble: ["{team} gets checked!", "{team} loses the puck!", "Hit on {team}!", "{team} blocked!"],
      boost: ["{team} dekes around!", "{team} with speed!", "{team} toe-drags past!", "Slap shot from {team}!"],
      photoFinish: ["Breakaway battle!", "Who scores first?!", "One-on-one at the net!", "This is intense!"],
      finish: ["{team} scores!", "Goal for {team}!", "{team} buries it!", "He shoots, he scores! {team}!"],
    },
  },
};

export default function DraftRandomizerPage() {
  usePageMeta({ title: "Draft Randomizer | LeaguePay", description: "Randomize your fantasy draft order fairly with multiple randomization methods." });
  const { toast } = useToast();
  const [teams, setTeams] = useState<Team[]>([]);
  const [newTeamName, setNewTeamName] = useState("");
  const [method, setMethod] = useState<RandomizerMethod>("pure_random");
  const [sport, setSport] = useState<Sport>("nfl");
  const [results, setResults] = useState<LotteryResult[] | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [raceState, setRaceState] = useState<RaceState | null>(null);
  const [raceModalOpen, setRaceModalOpen] = useState(false);
  const animationRef = useRef<number | null>(null);
  const lastUpdateRef = useRef<number>(0);

  // Sleeper import state
  const [sleeperDialogOpen, setSleeperDialogOpen] = useState(false);
  const [sleeperLeagueId, setSleeperLeagueId] = useState("");
  const [sleeperLoading, setSleeperLoading] = useState(false);
  const [sleeperLeagueName, setSleeperLeagueName] = useState<string | null>(null);

  // NBA Reveal mode state
  const [revealModalOpen, setRevealModalOpen] = useState(false);
  const [revealedCards, setRevealedCards] = useState<number[]>([]);
  const [currentRevealIndex, setCurrentRevealIndex] = useState(-1);
  const [revealOrder, setRevealOrder] = useState<LotteryResult[]>([]);
  const [revealPhase, setRevealPhase] = useState<"intro" | "buildup" | "revealing" | "complete">("intro");
  const [revealCommentary, setRevealCommentary] = useState("");

  // Watch Party state
  const [creatingWatchParty, setCreatingWatchParty] = useState(false);
  const [watchPartyShareCode, setWatchPartyShareCode] = useState<string | null>(null);
  const [showWatchPartyDialog, setShowWatchPartyDialog] = useState(false);
  const [watchPartyName, setWatchPartyName] = useState("");
  const [watchPartyScheduledAt, setWatchPartyScheduledAt] = useState<string>("");

  const WEIGHT_DISTRIBUTION = [250, 199, 156, 119, 88, 63, 43, 28, 17, 11, 8, 7, 6, 5];
  const config = SPORT_CONFIG[sport];

  const getRandomComment = (type: keyof typeof config.commentary, teamName?: string) => {
    const comments = config.commentary[type];
    const comment = comments[Math.floor(Math.random() * comments.length)];
    return teamName ? comment.replace("{team}", teamName) : comment;
  };

  const addTeam = () => {
    if (!newTeamName.trim()) return;
    const newTeam: Team = {
      id: `team-${Date.now()}`,
      name: newTeamName.trim(),
      weight: WEIGHT_DISTRIBUTION[teams.length] || 5,
      color: TEAM_COLORS[teams.length % TEAM_COLORS.length],
      pixelColorIndex: teams.length % PIXEL_COLORS.length,
    };
    setTeams([...teams, newTeam]);
    setNewTeamName("");
  };

  const removeTeam = (id: string) => {
    setTeams(teams.filter(t => t.id !== id));
    setResults(null);
  };

  const clearAll = () => {
    setTeams([]);
    setResults(null);
    setRaceState(null);
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
  };

  const runPureRandom = () => {
    const shuffled = [...teams].sort(() => Math.random() - 0.5);
    return shuffled.map((team, index) => ({
      team,
      position: index + 1,
    }));
  };

  const runWeightedLottery = () => {
    const remaining = [...teams];
    const results: LotteryResult[] = [];
    
    for (let pick = 1; pick <= teams.length; pick++) {
      const totalBalls = remaining.reduce((sum, t) => sum + (t.weight || 1), 0);
      let random = Math.random() * totalBalls;
      
      for (let i = 0; i < remaining.length; i++) {
        random -= remaining[i].weight || 1;
        if (random <= 0) {
          results.push({
            team: remaining[i],
            position: pick,
            balls: remaining[i].weight,
          });
          remaining.splice(i, 1);
          break;
        }
      }
    }
    
    return results;
  };

  const startHorseRace = () => {
    setIsRunning(true);
    setResults(null);
    setRaceModalOpen(true);
    
    const initialState: RaceState = {
      positions: teams.map((team, index) => ({
        team,
        progress: 0,
        lane: index,
        stumbling: false,
        boosting: false,
        finished: false,
      })),
      commentary: "Get ready...",
      phase: "countdown",
      countdownValue: 3,
    };
    
    setRaceState(initialState);
    
    let countdown = 3;
    const countdownInterval = setInterval(() => {
      countdown--;
      if (countdown > 0) {
        setRaceState(prev => prev ? { ...prev, countdownValue: countdown, commentary: `${countdown}...` } : null);
      } else {
        clearInterval(countdownInterval);
        setRaceState(prev => prev ? { 
          ...prev, 
          phase: "racing", 
          countdownValue: undefined,
          commentary: getRandomComment("start")
        } : null);
        startRaceAnimation();
      }
    }, 800);
  };

  const startRaceAnimation = () => {
    const speeds = teams.map(() => 0.3 + Math.random() * 0.4);
    const finishOrder: Team[] = [];
    let lastCommentary = Date.now();
    let photoFinishTriggered = false;
    
    const animate = (timestamp: number) => {
      if (timestamp - lastUpdateRef.current < 50) {
        animationRef.current = requestAnimationFrame(animate);
        return;
      }
      lastUpdateRef.current = timestamp;
      
      setRaceState(prev => {
        if (!prev || prev.phase === "finished") return prev;
        
        const newPositions = prev.positions.map((pos, idx) => {
          if (pos.finished) return pos;
          
          let speed = speeds[idx];
          let stumbling = false;
          let boosting = false;
          
          const stumbleChance = pos.progress > 30 && pos.progress < 85 ? 0.03 : 0.01;
          const boostChance = 0.04;
          
          if (Math.random() < stumbleChance) {
            speed *= 0.2;
            stumbling = true;
          } else if (Math.random() < boostChance) {
            speed *= 2.5;
            boosting = true;
          }
          
          if (prev.phase === "photo_finish") {
            speed *= 0.6;
          }
          
          const newProgress = Math.min(pos.progress + speed, 100);
          
          if (newProgress >= 100 && !pos.finished) {
            finishOrder.push(pos.team);
            return {
              ...pos,
              progress: 100,
              finished: true,
              finishPosition: finishOrder.length,
              stumbling: false,
              boosting: false,
            };
          }
          
          return {
            ...pos,
            progress: newProgress,
            stumbling,
            boosting,
          };
        });
        
        const sortedByProgress = [...newPositions].sort((a, b) => b.progress - a.progress);
        const leader = sortedByProgress[0];
        const second = sortedByProgress[1];
        
        let newCommentary = prev.commentary;
        let newPhase: RaceState["phase"] = prev.phase;
        
        if (!photoFinishTriggered && leader.progress > 85 && second && leader.progress - second.progress < 5) {
          photoFinishTriggered = true;
          newPhase = "photo_finish";
          newCommentary = getRandomComment("photoFinish");
        } else if (Date.now() - lastCommentary > 2000) {
          const stumblingTeam = newPositions.find(p => p.stumbling);
          const boostingTeam = newPositions.find(p => p.boosting);
          
          if (stumblingTeam) {
            newCommentary = getRandomComment("stumble", stumblingTeam.team.name);
            lastCommentary = Date.now();
          } else if (boostingTeam) {
            newCommentary = getRandomComment("boost", boostingTeam.team.name);
            lastCommentary = Date.now();
          } else if (Math.random() < 0.1) {
            newCommentary = getRandomComment("lead", leader.team.name);
            lastCommentary = Date.now();
          }
        }
        
        const allFinished = newPositions.every(p => p.finished);
        if (allFinished) {
          newPhase = "finished";
          const winner = newPositions.find(p => p.finishPosition === 1);
          if (winner) {
            newCommentary = getRandomComment("finish", winner.team.name);
          }
        }
        
        return {
          ...prev,
          positions: newPositions,
          commentary: newCommentary,
          phase: newPhase,
        };
      });
      
      setRaceState(current => {
        if (current?.phase === "finished") {
          setIsRunning(false);
          const sortedResults = [...current.positions]
            .sort((a, b) => (a.finishPosition || 99) - (b.finishPosition || 99))
            .map((pos, idx) => ({
              team: pos.team,
              position: idx + 1,
            }));
          setResults(sortedResults);
          setTimeout(() => setRaceModalOpen(false), 2000);
          return current;
        }
        animationRef.current = requestAnimationFrame(animate);
        return current;
      });
    };
    
    animationRef.current = requestAnimationFrame(animate);
  };

  // Import teams from Sleeper
  const importFromSleeper = async () => {
    if (!sleeperLeagueId.trim()) {
      toast({
        title: "League ID Required",
        description: "Please enter a Sleeper league ID",
        variant: "destructive",
      });
      return;
    }

    setSleeperLoading(true);
    try {
      const response = await apiRequest("POST", "/api/lottery-events/import-sleeper", {
        sleeperLeagueId: sleeperLeagueId.trim(),
      });
      const data = await response.json();

      if (data.teams && data.teams.length > 0) {
        const importedTeams: Team[] = data.teams.map((t: SleeperTeam, index: number) => ({
          id: `sleeper-${t.sleeperRosterId || index}`,
          name: t.teamName,
          weight: WEIGHT_DISTRIBUTION[index] || 5,
          color: TEAM_COLORS[index % TEAM_COLORS.length],
          pixelColorIndex: index % PIXEL_COLORS.length,
          sleeperAvatarUrl: t.sleeperAvatarUrl,
          sleeperDisplayName: t.sleeperDisplayName,
        }));

        setTeams(importedTeams);
        setSleeperLeagueName(data.leagueName);
        setSleeperDialogOpen(false);
        setResults(null);

        toast({
          title: "Teams Imported",
          description: `Imported ${importedTeams.length} teams from "${data.leagueName}"`,
        });
      }
    } catch (error: any) {
      toast({
        title: "Import Failed",
        description: error.message || "Could not import teams from Sleeper",
        variant: "destructive",
      });
    } finally {
      setSleeperLoading(false);
    }
  };

  // Start NBA Reveal mode
  const startNBAReveal = () => {
    setIsRunning(true);
    setResults(null);
    
    // Generate the order using pure random (no weights)
    const order = runPureRandom();
    // Reverse so we reveal from last pick to first pick
    const reversedOrder = [...order].reverse();
    setRevealOrder(reversedOrder);
    setRevealedCards([]);
    setCurrentRevealIndex(-1);
    setRevealPhase("intro");
    setRevealModalOpen(true);
  };

  // Dramatic commentary lines for different pick positions
  const getRevealCommentary = (pickNumber: number, totalPicks: number) => {
    if (pickNumber === 1) {
      return [
        "And now... the moment you've all been waiting for...",
        "With the FIRST overall pick...",
      ];
    } else if (pickNumber === 2) {
      return [
        "Moving on to the second selection...",
        "With the SECOND pick in the draft...",
      ];
    } else if (pickNumber === 3) {
      return [
        "Now the third pick...",
        "With the THIRD pick...",
      ];
    } else if (pickNumber === totalPicks) {
      return [
        "We begin with the final pick of the lottery...",
        `With the ${pickNumber}${getOrdinalSuffix(pickNumber)} pick...`,
      ];
    } else {
      return [
        `With the ${pickNumber}${getOrdinalSuffix(pickNumber)} pick in the draft...`,
      ];
    }
  };

  const getOrdinalSuffix = (n: number) => {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  };

  // Reveal next card in NBA reveal - now with dramatic buildup
  const revealNextCard = () => {
    // If we're in buildup phase, flip the card
    if (revealPhase === "buildup") {
      setRevealPhase("revealing");
      setRevealedCards(prev => [...prev, currentRevealIndex]);
      return;
    }

    // Check if lottery is complete
    if (currentRevealIndex >= revealOrder.length - 1 && revealedCards.includes(currentRevealIndex)) {
      setRevealPhase("complete");
      setIsRunning(false);
      setResults([...revealOrder].reverse());
      return;
    }

    // Start buildup for next pick
    const nextIndex = currentRevealIndex + 1;
    setCurrentRevealIndex(nextIndex);
    
    const pickNumber = teams.length - nextIndex;
    const commentaryLines = getRevealCommentary(pickNumber, teams.length);
    
    // Show buildup phase with commentary
    setRevealPhase("buildup");
    setRevealCommentary(commentaryLines[0]);
    
    // If there are multiple commentary lines, cycle through them
    if (commentaryLines.length > 1) {
      setTimeout(() => {
        setRevealCommentary(commentaryLines[1]);
      }, 1500);
    }
  };

  // Skip all remaining reveals
  const revealAll = () => {
    const allIndices = Array.from({ length: revealOrder.length }, (_, i) => i);
    setRevealedCards(allIndices);
    setCurrentRevealIndex(revealOrder.length - 1);
    setRevealPhase("complete");
    setIsRunning(false);
    setResults([...revealOrder].reverse());
  };

  const runRandomizer = () => {
    if (method === "animated_race") {
      startHorseRace();
    } else if (method === "nba_reveal") {
      startNBAReveal();
    } else {
      setIsRunning(true);
      setRaceState(null);
      setResults(null);
      
      setTimeout(() => {
        const result = method === "weighted_lottery" ? runWeightedLottery() : runPureRandom();
        setResults(result);
        setIsRunning(false);
      }, 1500);
    }
  };

  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  const copyResults = () => {
    if (!results) return;
    const text = results.map(r => `${r.position}. ${r.team.name}`).join("\n");
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied!",
      description: "Draft order copied to clipboard",
    });
  };

  // Generate shareable results image
  const downloadResultsImage = async () => {
    if (!results) return;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = 800;
    const headerHeight = 120;
    const rowHeight = 50;
    const padding = 40;
    const height = headerHeight + (results.length * rowHeight) + padding * 2;

    canvas.width = width;
    canvas.height = height;

    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#1a1a2e");
    gradient.addColorStop(1, "#16213e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Header
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Draft Order Results", width / 2, 60);

    // Subtitle
    ctx.fillStyle = "#888888";
    ctx.font = "16px system-ui, -apple-system, sans-serif";
    const methodLabel = method === "nba_reveal" ? "NBA Reveal" : 
                        method === "weighted_lottery" ? "Weighted Lottery" :
                        method === "animated_race" ? "Sports Race" : "Pure Random";
    ctx.fillText(`Generated by LeaguePay - ${methodLabel}`, width / 2, 90);

    // Results
    results.forEach((result, index) => {
      const y = headerHeight + padding + (index * rowHeight);
      
      // Row background
      if (index < 3) {
        ctx.fillStyle = index === 0 ? "rgba(234, 179, 8, 0.2)" : 
                        index === 1 ? "rgba(156, 163, 175, 0.2)" : 
                        "rgba(180, 83, 9, 0.2)";
        ctx.fillRect(padding, y - 10, width - padding * 2, rowHeight - 5);
      }

      // Position badge
      const badgeX = padding + 30;
      ctx.fillStyle = index === 0 ? "#eab308" : index === 1 ? "#9ca3af" : index === 2 ? "#b45309" : "#4b5563";
      ctx.beginPath();
      ctx.arc(badgeX, y + 15, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = index < 3 ? "#000000" : "#ffffff";
      ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(index + 1), badgeX, y + 20);

      // Team name
      ctx.fillStyle = "#ffffff";
      ctx.font = "18px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(result.team.name, badgeX + 50, y + 20);

      // Badge indicator for top 3
      if (index < 3) {
        const iconLabel = index === 0 ? "1st Pick" : index === 1 ? "2nd Pick" : "3rd Pick";
        ctx.fillStyle = "#888888";
        ctx.font = "12px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(iconLabel, width - padding - 20, y + 20);
      }
    });

    // Footer
    ctx.fillStyle = "#666666";
    ctx.font = "12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    const date = new Date().toLocaleDateString("en-US", { 
      year: "numeric", month: "short", day: "numeric" 
    });
    ctx.fillText(`LeaguePay.com - ${date}`, width / 2, height - 15);

    // Download
    const link = document.createElement("a");
    link.download = `draft-order-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

    toast({
      title: "Downloaded!",
      description: "Draft order image saved to your device",
    });
  };

  const createWatchParty = async () => {
    if (teams.length < 2) {
      toast({
        title: "Not enough teams",
        description: "Add at least 2 teams to create a watch party",
        variant: "destructive",
      });
      return;
    }

    setCreatingWatchParty(true);
    try {
      const eventRes = await apiRequest("POST", "/api/lottery-events", {
        name: watchPartyName || "Draft Lottery",
        mode: method === "nba_reveal" ? "reveal" : method === "weighted_lottery" ? "weighted" : "random",
        scheduledAt: watchPartyScheduledAt ? new Date(watchPartyScheduledAt).toISOString() : null,
        autoStart: false,
      });
      const event = await eventRes.json();

      const teamsData = teams.map((t, index) => ({
        teamName: t.name,
        sleeperDisplayName: t.sleeperDisplayName || null,
        sleeperAvatarUrl: t.sleeperAvatarUrl || null,
        weight: t.weight || WEIGHT_DISTRIBUTION[index] || 5,
        displayOrder: index,
      }));

      await apiRequest("PUT", `/api/lottery-events/${event.id}/teams`, { teams: teamsData });

      setWatchPartyShareCode(event.shareCode);
      setShowWatchPartyDialog(false);
      toast({
        title: "Watch Party Created!",
        description: "Share the link with your league to watch together",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create watch party",
        variant: "destructive",
      });
    } finally {
      setCreatingWatchParty(false);
    }
  };

  const copyWatchPartyLink = () => {
    if (!watchPartyShareCode) return;
    const url = `${window.location.origin}/lottery/${watchPartyShareCode}`;
    navigator.clipboard.writeText(url);
    toast({
      title: "Copied!",
      description: "Watch party link copied to clipboard",
    });
  };

  const getPlaceIcon = (position: number) => {
    switch (position) {
      case 1: return <Trophy className="w-5 h-5 text-yellow-500" />;
      case 2: return <Medal className="w-5 h-5 text-gray-400" />;
      case 3: return <Award className="w-5 h-5 text-amber-600" />;
      default: return <span className="font-bold text-muted-foreground">{position}</span>;
    }
  };

  const getMethodDescription = (m: RandomizerMethod) => {
    switch (m) {
      case "pure_random": return "Every team has an equal chance";
      case "weighted_lottery": return "Teams with more lottery balls have better odds";
      case "animated_race": return `Watch the exciting ${config.name.toLowerCase()} race!`;
      case "nba_reveal": return "Pure random with dramatic envelope reveals!";
    }
  };

  // Animation frame counter for leg animation
  const [animFrame, setAnimFrame] = useState(0);
  
  useEffect(() => {
    if (raceState?.phase === "racing" || raceState?.phase === "photo_finish") {
      const interval = setInterval(() => {
        setAnimFrame(f => (f + 1) % 4);
      }, 100);
      return () => clearInterval(interval);
    }
  }, [raceState?.phase]);

  // Enhanced pixel art football player with running animation
  const PixelPlayer = ({ colorIndex, running, stumbling, boosting, frame }: { 
    colorIndex: number; 
    running: boolean; 
    stumbling: boolean; 
    boosting: boolean;
    frame: number;
  }) => {
    const colors = PIXEL_COLORS[colorIndex % PIXEL_COLORS.length];
    
    // Leg positions for running animation (4 frames) - EXAGGERATED for visible movement
    const legFrames = [
      { leftY: 28, leftH: 4, rightY: 20, rightH: 12, leftFootY: 32, rightFootY: 32, leftKnee: 0, rightKnee: -20 },
      { leftY: 24, leftH: 8, rightY: 24, rightH: 8, leftFootY: 32, rightFootY: 32, leftKnee: 0, rightKnee: 0 },
      { leftY: 20, leftH: 12, rightY: 28, rightH: 4, leftFootY: 32, rightFootY: 32, leftKnee: -20, rightKnee: 0 },
      { leftY: 24, leftH: 8, rightY: 24, rightH: 8, leftFootY: 32, rightFootY: 32, leftKnee: 0, rightKnee: 0 },
    ];
    const legs = running ? legFrames[frame] : { leftY: 24, leftH: 8, rightY: 24, rightH: 8, leftFootY: 32, rightFootY: 32, leftKnee: 0, rightKnee: 0 };
    
    // Arm swing animation - BIG swings for visible pumping motion
    const armFrames = [
      { leftY: 4, rightY: 12, leftRot: -30, rightRot: 30 },
      { leftY: 8, rightY: 8, leftRot: 0, rightRot: 0 },
      { leftY: 12, rightY: 4, leftRot: 30, rightRot: -30 },
      { leftY: 8, rightY: 8, leftRot: 0, rightRot: 0 },
    ];
    const arms = running ? armFrames[frame] : { leftY: 8, rightY: 8, leftRot: 0, rightRot: 0 };
    
    return (
      <div className={`relative ${stumbling ? "animate-pulse" : ""}`}>
        {/* Speed lines behind player */}
        {running && boosting && (
          <div className="absolute -left-6 top-1/2 -translate-y-1/2 flex flex-col gap-1">
            <div className="w-4 h-0.5 bg-yellow-400/80 rounded-full" />
            <div className="w-6 h-0.5 bg-yellow-300/60 rounded-full" />
            <div className="w-3 h-0.5 bg-yellow-400/80 rounded-full" />
          </div>
        )}
        
        {/* Dust cloud when running */}
        {running && !stumbling && (
          <div className="absolute -left-3 bottom-0 opacity-40">
            <div className={`w-2 h-2 bg-amber-200 rounded-full ${frame % 2 === 0 ? 'scale-100' : 'scale-75'}`} />
          </div>
        )}
        
        {/* Player shadow */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-6 h-1 bg-black/30 rounded-full blur-sm" />
        
        <svg width="32" height="40" viewBox="0 0 32 40" className="drop-shadow-lg" style={{ transform: stumbling ? 'rotate(-15deg)' : 'none' }}>
          {/* Helmet - larger and more detailed */}
          <ellipse cx="16" cy="6" rx="8" ry="6" fill={colors.helmet} />
          <rect x="6" y="4" width="4" height="6" fill={colors.helmet} rx="2" />
          <rect x="22" y="4" width="4" height="6" fill={colors.helmet} rx="2" />
          {/* Helmet stripe */}
          <rect x="14" y="0" width="4" height="10" fill="#FFFFFF" opacity="0.3" />
          {/* Face mask */}
          <rect x="22" y="5" width="6" height="4" fill="#4B5563" rx="1" />
          <rect x="24" y="6" width="4" height="2" fill="#1F2937" />
          
          {/* Neck */}
          <rect x="12" y="10" width="8" height="3" fill="#D4A574" />
          
          {/* Shoulder pads */}
          <rect x="2" y="12" width="28" height="4" fill="#E5E7EB" rx="2" />
          
          {/* Body/Jersey */}
          <rect x="8" y="14" width="16" height="12" fill={colors.jersey} rx="2" />
          {/* Jersey number */}
          <text x="16" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="bold" opacity="0.8">
            {(colorIndex % 9) + 1}{(colorIndex % 9) + 1}
          </text>
          
          {/* Arms with pumping animation */}
          <g transform={`rotate(${arms.leftRot} 5 ${arms.leftY + 4})`}>
            <rect x="0" y={arms.leftY} width="7" height="10" fill={colors.jersey} rx="2" />
            <rect x="0" y={arms.leftY + 9} width="6" height="4" fill="#D4A574" rx="1" />
          </g>
          <g transform={`rotate(${arms.rightRot} 27 ${arms.rightY + 4})`}>
            <rect x="25" y={arms.rightY} width="7" height="10" fill={colors.jersey} rx="2" />
            <rect x="26" y={arms.rightY + 9} width="6" height="4" fill="#D4A574" rx="1" />
          </g>
          
          {/* Football */}
          {running && (
            <ellipse cx="28" cy={arms.rightY + 6} rx="4" ry="2.5" fill="#8B4513" />
          )}
          
          {/* Pants */}
          <rect x="8" y="26" width="7" height="6" fill={colors.pants} rx="1" />
          <rect x="17" y="26" width="7" height="6" fill={colors.pants} rx="1" />
          
          {/* Legs with running animation */}
          <rect x="9" y={legs.leftY} width="5" height={legs.leftH} fill={colors.pants} rx="1" />
          <rect x="18" y={legs.rightY} width="5" height={legs.rightH} fill={colors.pants} rx="1" />
          
          {/* Cleats */}
          <rect x="8" y={legs.leftFootY} width="6" height="3" fill="#1F2937" rx="1" />
          <rect x="18" y={legs.rightFootY} width="6" height="3" fill="#1F2937" rx="1" />
          {/* Cleat spikes */}
          <rect x="9" y={legs.leftFootY + 2} width="1" height="2" fill="#9CA3AF" />
          <rect x="12" y={legs.leftFootY + 2} width="1" height="2" fill="#9CA3AF" />
          <rect x="19" y={legs.rightFootY + 2} width="1" height="2" fill="#9CA3AF" />
          <rect x="22" y={legs.rightFootY + 2} width="1" height="2" fill="#9CA3AF" />
        </svg>
        
        {/* Boost effect - lightning bolts */}
        {boosting && (
          <>
            <div className="absolute -top-2 -right-1">
              <Zap className="w-4 h-4 text-yellow-400 animate-pulse drop-shadow-lg" />
            </div>
            <div className="absolute top-1/2 -left-2">
              <Zap className="w-3 h-3 text-yellow-300 animate-pulse drop-shadow-lg" style={{ animationDelay: '0.1s' }} />
            </div>
          </>
        )}
        
        {/* Stumble effect - stars and impact */}
        {stumbling && (
          <>
            <div className="absolute -top-3 left-0 text-yellow-400 text-xs font-bold animate-bounce">
              POW!
            </div>
            <div className="absolute -top-1 -right-1 text-red-500 animate-spin" style={{ animationDuration: '0.5s' }}>
              <svg width="12" height="12" viewBox="0 0 12 12">
                <polygon points="6,0 7.5,4.5 12,4.5 8.5,7.5 10,12 6,9 2,12 3.5,7.5 0,4.5 4.5,4.5" fill="currentColor" />
              </svg>
            </div>
          </>
        )}
      </div>
    );
  };

  const getSportIcon = (s: Sport) => {
    switch (s) {
      case "nfl": return <CircleDot className="w-4 h-4" />;
      case "nba": return <Disc className="w-4 h-4" />;
      case "mlb": return <Target className="w-4 h-4" />;
      case "nhl": return <Disc className="w-4 h-4" />;
    }
  };

  // Get current race standings for leaderboard
  const getCurrentStandings = () => {
    if (!raceState) return [];
    return [...raceState.positions]
      .sort((a, b) => {
        if (a.finished && b.finished) return (a.finishPosition || 0) - (b.finishPosition || 0);
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
      })
      .map((racer, idx) => ({ ...racer, currentPosition: idx + 1 }));
  };

  // Full football field component - arcade game style
  const FootballField = () => {
    if (!raceState || raceState.phase === "countdown") return null;
    
    const sortedRacers = [...raceState.positions].sort((a, b) => a.lane - b.lane);
    const standings = getCurrentStandings();
    
    return (
      <div className="h-full flex flex-col gap-2">
        {/* Live Leaderboard - compact */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0">
          {standings.slice(0, 5).map((racer, idx) => (
            <div 
              key={racer.team.id}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                idx === 0 ? 'bg-yellow-500 text-black' : 
                idx === 1 ? 'bg-gray-300 text-black' : 
                idx === 2 ? 'bg-amber-600 text-white' : 
                'bg-muted text-muted-foreground'
              }`}
            >
              <span className="font-mono">#{idx + 1}</span>
              <span className="truncate max-w-16 sm:max-w-20">{racer.team.name}</span>
              {racer.finished && <Trophy className="w-3 h-3" />}
            </div>
          ))}
        </div>

        {/* Stadium wrapper - fills remaining space */}
        <div className="relative rounded-lg overflow-hidden shadow-2xl border-2 border-gray-800 flex-1 min-h-0">
          {/* Top crowd/stands */}
          <div className="absolute top-0 left-0 right-0 h-6 sm:h-8 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-700 flex items-end justify-center gap-0.5 px-1 overflow-hidden z-10">
            {[...Array(80)].map((_, i) => (
              <div 
                key={i} 
                className={`w-1 rounded-t transition-all duration-150 ${
                  ['bg-red-500', 'bg-blue-500', 'bg-yellow-400', 'bg-green-500', 'bg-purple-500', 'bg-pink-500', 'bg-orange-500', 'bg-cyan-500'][i % 8]
                }`}
                style={{ 
                  height: `${6 + Math.sin(i * 0.3 + animFrame * 0.8) * 4 + Math.random() * 2}px`,
                }}
              />
            ))}
          </div>
          
          {/* Main field - fills remaining height */}
          <div className="absolute inset-0 top-6 sm:top-8 bottom-6 sm:bottom-8">
            <div className="absolute inset-0 flex">
              {/* Left End Zone - Red */}
              <div className="h-full w-[10%] relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-r from-red-800 via-red-600 to-red-500" />
                <div className="absolute inset-0 opacity-30">
                  {[...Array(10)].map((_, i) => (
                    <div key={i} className="h-[10%] border-b border-white/20" />
                  ))}
                </div>
                {/* Goal post */}
                <svg className="absolute left-2 top-1/2 -translate-y-1/2" width="20" height="50" viewBox="0 0 20 50">
                  <rect x="8" y="20" width="4" height="30" fill="#FCD34D" />
                  <rect x="0" y="15" width="20" height="5" fill="#FCD34D" rx="2" />
                  <rect x="0" y="0" width="4" height="20" fill="#FCD34D" />
                  <rect x="16" y="0" width="4" height="20" fill="#FCD34D" />
                </svg>
              </div>
              
              {/* Playing Field */}
              <div className="h-full w-[80%] relative">
                {/* Grass texture with mowing pattern */}
                <div className="absolute inset-0 bg-green-600" />
                {[...Array(20)].map((_, i) => (
                  <div 
                    key={i}
                    className="absolute inset-y-0"
                    style={{ 
                      left: `${i * 5}%`, 
                      width: '5%',
                      background: i % 2 === 0 ? 'rgba(0,100,0,0.15)' : 'transparent'
                    }}
                  />
                ))}
                
                {/* Yard lines */}
                {[...Array(11)].map((_, i) => {
                  const yardNumber = i <= 5 ? i * 10 : (10 - i) * 10;
                  return (
                    <div key={i} className="absolute top-0 bottom-0" style={{ left: `${i * 10}%` }}>
                      <div className="absolute inset-y-0 w-1 bg-white" style={{ marginLeft: '-2px' }} />
                      {yardNumber > 0 && (
                        <>
                          <div className="absolute top-2 -translate-x-1/2 text-white font-bold text-sm drop-shadow-lg" style={{ left: '50%' }}>
                            {yardNumber}
                          </div>
                          <div className="absolute bottom-2 -translate-x-1/2 text-white font-bold text-sm drop-shadow-lg rotate-180" style={{ left: '50%' }}>
                            {yardNumber}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
                
                {/* Hash marks */}
                {[...Array(50)].map((_, i) => (
                  <div 
                    key={i}
                    className="absolute w-full h-px bg-white/30"
                    style={{ top: `${(i / 49) * 100}%` }}
                  />
                ))}
                
                {/* Racing lanes with players */}
                <div className="absolute inset-0 flex flex-col justify-evenly py-2">
                  {sortedRacers.map((racer) => (
                    <div key={racer.team.id} className="relative h-10 flex items-center">
                      {/* Team label */}
                      <div className="absolute left-1 bg-black/80 px-2 py-0.5 rounded text-[10px] font-bold text-white z-20 truncate max-w-16">
                        {racer.team.name}
                      </div>
                      
                      {/* Lane line */}
                      <div className="absolute inset-x-0 h-px bg-white/10" />
                      
                      {/* Player */}
                      <div 
                        className="absolute transition-all duration-100 z-10"
                        style={{ left: `calc(${racer.progress}% - 16px)` }}
                      >
                        <PixelPlayer 
                          colorIndex={racer.team.pixelColorIndex}
                          running={raceState.phase === "racing" || raceState.phase === "photo_finish"}
                          stumbling={racer.stumbling}
                          boosting={racer.boosting}
                          frame={animFrame}
                        />
                      </div>
                      
                      {/* Finish badge */}
                      {racer.finished && (
                        <div 
                          className="absolute z-30 bg-gradient-to-r from-yellow-400 to-yellow-500 text-black text-xs font-black px-2 py-0.5 rounded-full shadow-lg animate-bounce"
                          style={{ left: `calc(${racer.progress}% + 24px)` }}
                        >
                          #{racer.finishPosition}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Right End Zone - Blue */}
              <div className="h-full w-[10%] relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-l from-blue-800 via-blue-600 to-blue-500" />
                <div className="absolute inset-0 opacity-30">
                  {[...Array(10)].map((_, i) => (
                    <div key={i} className="h-[10%] border-b border-white/20" />
                  ))}
                </div>
                {/* Finish line indicator */}
                <div className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-white to-transparent" />
                <Goal className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 text-white/90" />
              </div>
            </div>
            
            {/* Sidelines */}
            <div className="absolute top-0 inset-x-0 h-1.5 bg-white" />
            <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white" />
          </div>
          
          {/* Bottom crowd/stands */}
          <div className="absolute bottom-0 left-0 right-0 h-6 sm:h-8 bg-gradient-to-t from-gray-900 via-gray-800 to-gray-700 flex items-start justify-center gap-0.5 px-1 overflow-hidden">
            {[...Array(80)].map((_, i) => (
              <div 
                key={i} 
                className={`w-1 rounded-b ${
                  ['bg-red-500', 'bg-blue-500', 'bg-yellow-400', 'bg-green-500', 'bg-purple-500', 'bg-pink-500', 'bg-orange-500', 'bg-cyan-500'][i % 8]
                }`}
                style={{ 
                  height: `${5 + Math.sin(i * 0.4 + animFrame * 0.6) * 3}px`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Draft Order Randomizer" />
      
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold mb-2 flex items-center justify-center gap-2" data-testid="text-randomizer-title">
            <Shuffle className="w-8 h-8 text-primary" />
            Draft Order Randomizer
          </h1>
          <p className="text-muted-foreground">
            Fairly determine your fantasy league's draft order with multiple randomization methods
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Add Teams
                </CardTitle>
                <CardDescription>
                  Enter the team names or manager names for your league
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Sleeper Import Button */}
                <Button 
                  variant="outline" 
                  className="w-full" 
                  onClick={() => setSleeperDialogOpen(true)}
                  data-testid="button-import-sleeper"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Import from Sleeper
                </Button>

                {sleeperLeagueName && (
                  <div className="text-sm text-center text-muted-foreground bg-muted/50 py-2 px-3 rounded-md">
                    Imported from: <span className="font-medium">{sleeperLeagueName}</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <Input
                    placeholder="Or enter team name manually..."
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addTeam()}
                    data-testid="input-team-name"
                  />
                  <Button onClick={addTeam} data-testid="button-add-team">
                    Add
                  </Button>
                </div>

                {teams.length > 0 && (
                  <div className="space-y-2">
                    {teams.map((team, index) => (
                      <div
                        key={team.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                        data-testid={`team-row-${index}`}
                      >
                        <div className="flex items-center gap-3">
                          {team.sleeperAvatarUrl ? (
                            <img 
                              src={team.sleeperAvatarUrl} 
                              alt={team.name}
                              className="w-6 h-6 rounded-full object-cover"
                            />
                          ) : (
                            <div className={`w-6 h-6 rounded-full ${team.color}`} />
                          )}
                          <Badge variant="outline" className="w-8 h-8 flex items-center justify-center shrink-0">
                            {index + 1}
                          </Badge>
                          <span className="font-medium truncate">{team.name}</span>
                          {method === "weighted_lottery" && (
                            <span className="text-xs text-muted-foreground shrink-0">
                              ({team.weight} balls)
                            </span>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeTeam(team.id)}
                          data-testid={`button-remove-${index}`}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {teams.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p>Add teams to get started</p>
                  </div>
                )}

                {teams.length > 0 && (
                  <Button variant="outline" onClick={clearAll} className="w-full" data-testid="button-clear-all">
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Clear All
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Dice1 className="w-5 h-5" />
                  Randomization Method
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Tabs value={method} onValueChange={(v) => setMethod(v as RandomizerMethod)}>
                  <TabsList className="grid w-full grid-cols-4">
                    <TabsTrigger value="pure_random" data-testid="tab-pure-random" className="text-xs sm:text-sm px-1 sm:px-2">
                      <Shuffle className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1" />
                      <span className="hidden sm:inline">Random</span>
                    </TabsTrigger>
                    <TabsTrigger value="weighted_lottery" data-testid="tab-weighted" className="text-xs sm:text-sm px-1 sm:px-2">
                      <Trophy className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1" />
                      <span className="hidden sm:inline">Lottery</span>
                    </TabsTrigger>
                    <TabsTrigger value="nba_reveal" data-testid="tab-reveal" className="text-xs sm:text-sm px-1 sm:px-2">
                      <Sparkles className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1" />
                      <span className="hidden sm:inline">Reveal</span>
                    </TabsTrigger>
                    <TabsTrigger value="animated_race" data-testid="tab-race" className="text-xs sm:text-sm px-1 sm:px-2">
                      <Flag className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1" />
                      <span className="hidden sm:inline">Race</span>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>

                <p className="text-sm text-muted-foreground text-center">
                  {getMethodDescription(method)}
                </p>

                {method === "weighted_lottery" && teams.length > 0 && (
                  <div className="text-xs text-muted-foreground p-3 bg-muted/50 rounded-lg">
                    <p className="font-medium mb-1">NBA-Style Lottery Distribution:</p>
                    <p>Teams listed first have the worst record and get more lottery balls (higher chance of top pick).</p>
                  </div>
                )}

                {method === "nba_reveal" && (
                  <div className="text-xs text-muted-foreground p-3 bg-muted/50 rounded-lg space-y-2">
                    <p className="font-medium mb-1">NBA Draft Lottery Reveal:</p>
                    <p>Experience the drama! Picks are revealed one at a time with 3D card flips, from last pick to first pick.</p>
                    <p className="text-xs opacity-75">Uses weighted lottery odds for fair distribution.</p>
                  </div>
                )}

                {method === "animated_race" && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-sm font-medium mb-2 block">Select Sport Theme</label>
                      <Select value={sport} onValueChange={(v) => setSport(v as Sport)}>
                        <SelectTrigger data-testid="select-sport">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="nfl">
                            <span className="flex items-center gap-2">
                              <CircleDot className="w-4 h-4" /> NFL Football (100-Yard Dash)
                            </span>
                          </SelectItem>
                          <SelectItem value="nba">
                            <span className="flex items-center gap-2">
                              <Disc className="w-4 h-4" /> NBA Basketball (Fast Break)
                            </span>
                          </SelectItem>
                          <SelectItem value="mlb">
                            <span className="flex items-center gap-2">
                              <Target className="w-4 h-4" /> MLB Baseball (Home Run)
                            </span>
                          </SelectItem>
                          <SelectItem value="nhl">
                            <span className="flex items-center gap-2">
                              <Disc className="w-4 h-4" /> NHL Hockey (Breakaway)
                            </span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="text-xs text-muted-foreground p-3 bg-muted/50 rounded-lg">
                      <p className="font-medium mb-1">{config.name} Race Mode:</p>
                      <p>Watch your teams race on a {config.name.toLowerCase()} field! Random tackles, steals, and speed boosts make every race exciting.</p>
                    </div>
                  </div>
                )}

                <Button
                  className="w-full"
                  size="lg"
                  onClick={runRandomizer}
                  disabled={teams.length < 2 || isRunning}
                  data-testid="button-run-randomizer"
                >
                  {isRunning ? (
                    <>
                      <Timer className="w-4 h-4 mr-2 animate-spin" />
                      {method === "animated_race" ? "Racing..." : "Running..."}
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" />
                      {method === "animated_race" ? `Start ${config.name} Race!` : "Run Randomizer"}
                    </>
                  )}
                </Button>

                {(method === "nba_reveal" || method === "weighted_lottery") && (
                  <div className="mt-4 pt-4 border-t">
                    {watchPartyShareCode ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Users className="w-4 h-4" />
                          <span>Watch Party Created!</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input 
                            readOnly 
                            value={`${window.location.origin}/lottery/${watchPartyShareCode}`}
                            className="text-sm"
                            data-testid="input-watch-party-link"
                          />
                          <Button size="icon" variant="outline" onClick={copyWatchPartyLink} data-testid="button-copy-watch-party-link">
                            <Copy className="w-4 h-4" />
                          </Button>
                        </div>
                        <Button 
                          className="w-full" 
                          variant="outline"
                          onClick={() => window.open(`/lottery/${watchPartyShareCode}`, "_blank")}
                          data-testid="button-open-watch-party"
                        >
                          <ExternalLink className="w-4 h-4 mr-2" />
                          Open Watch Party
                        </Button>
                      </div>
                    ) : (
                      <Button
                        className="w-full"
                        variant="outline"
                        onClick={() => setShowWatchPartyDialog(true)}
                        disabled={teams.length < 2}
                        data-testid="button-create-watch-party"
                      >
                        <Users className="w-4 h-4 mr-2" />
                        Create Watch Party
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Fullscreen Race Modal */}
          <Dialog open={raceModalOpen} onOpenChange={setRaceModalOpen}>
            <DialogContent className="w-[95vw] max-w-[95vw] h-[90vh] max-h-[90vh] p-0 gap-0 border-0 bg-gradient-to-b from-gray-900 to-gray-800 overflow-hidden flex flex-col">
              <DialogTitle className="sr-only">Draft Order Race</DialogTitle>
              {/* Header - compact */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {getSportIcon(sport)}
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    {raceState?.phase === "countdown" ? "Get Ready!" : 
                     raceState?.phase === "finished" ? "Race Complete!" : 
                     "Race in Progress!"}
                  </h2>
                  {raceState?.phase === "photo_finish" && (
                    <Badge variant="destructive" className="animate-pulse text-xs">
                      PHOTO FINISH!
                    </Badge>
                  )}
                </div>
                <Button 
                  size="icon" 
                  variant="ghost" 
                  onClick={() => setRaceModalOpen(false)}
                  className="text-white hover:bg-white/10 shrink-0"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              
              {/* Race content - takes remaining space */}
              <div className="flex-1 overflow-hidden flex flex-col min-h-0">
                {raceState?.phase === "countdown" && (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-[80px] sm:text-[120px] font-black text-white animate-pulse drop-shadow-2xl">
                        {raceState.countdownValue}
                      </div>
                      <p className="text-white/80 mt-2 text-lg sm:text-2xl font-bold uppercase tracking-widest">
                        {config.commentary.start[0]}
                      </p>
                    </div>
                  </div>
                )}
                
                {raceState && raceState.phase !== "countdown" && (
                  <div className="flex-1 flex flex-col min-h-0 p-2 sm:p-3 gap-2">
                    {/* Live Commentary Banner - compact */}
                    <div className="bg-gradient-to-r from-red-600 via-purple-600 to-blue-600 rounded-lg px-3 py-2 text-center shrink-0">
                      <p className="font-bold text-white text-sm sm:text-base italic drop-shadow-lg line-clamp-2">{raceState.commentary}</p>
                    </div>
                    
                    {/* Football Field - fills remaining space */}
                    <div className="flex-1 min-h-0 overflow-hidden">
                      <FootballField />
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <div className="space-y-6">
            {results && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-yellow-500" />
                    Draft Order Results
                  </CardTitle>
                  <CardDescription>
                    {method === "animated_race" ? `The ${config.name.toLowerCase()} race is complete!` : "Here's your randomized draft order"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    {results.map((result) => (
                      <div
                        key={result.team.id}
                        className={`flex items-center justify-between p-3 rounded-lg ${
                          result.position <= 3
                            ? "bg-primary/5 border border-primary/20 dark:bg-primary/10 dark:border-primary/30"
                            : "bg-muted/50"
                        }`}
                        data-testid={`result-row-${result.position}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full ${result.team.color}`} />
                          <div className="w-8 h-8 flex items-center justify-center">
                            {getPlaceIcon(result.position)}
                          </div>
                          <span className="font-medium">{result.team.name}</span>
                        </div>
                        {result.balls && (
                          <span className="text-xs text-muted-foreground">
                            {result.balls} balls
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="flex-1 min-w-[120px]" onClick={copyResults} data-testid="button-copy-results">
                      <Copy className="w-4 h-4 mr-2" />
                      Copy
                    </Button>
                    <Button variant="outline" className="flex-1 min-w-[120px]" onClick={downloadResultsImage} data-testid="button-download-results">
                      <Download className="w-4 h-4 mr-2" />
                      Download
                    </Button>
                    <Button variant="outline" className="flex-1 min-w-[120px]" onClick={() => { setResults(null); setRaceState(null); }} data-testid="button-reset">
                      <RotateCcw className="w-4 h-4 mr-2" />
                      Reset
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {!results && !raceState && (
              <Card>
                <CardContent className="py-12 text-center">
                  <Shuffle className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" />
                  <h3 className="text-lg font-medium mb-2">Ready to Randomize</h3>
                  <p className="text-muted-foreground text-sm">
                    Add at least 2 teams and click "Run Randomizer" to determine your draft order
                  </p>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">How It Works</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <div className="flex gap-3">
                  <Shuffle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-foreground">Pure Random</p>
                    <p>Every team has an equal chance of getting any position.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Trophy className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-foreground">Weighted Lottery</p>
                    <p>NBA-style lottery where teams at the top of the list have more lottery balls.</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-foreground">NBA Reveal</p>
                    <p>Pure random with dramatic envelope reveals, commentary, and 3D card flip animations!</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Flag className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-foreground">Sports Race</p>
                    <p>Choose your sport and watch an exciting race with tackles, steals, and speed boosts!</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Sleeper Import Dialog */}
      <Dialog open={sleeperDialogOpen} onOpenChange={setSleeperDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="w-5 h-5" />
              Import from Sleeper
            </DialogTitle>
            <DialogDescription>
              Enter your Sleeper league ID to automatically import all teams.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Sleeper League ID</label>
              <Input
                placeholder="e.g., 784689035823390720"
                value={sleeperLeagueId}
                onChange={(e) => setSleeperLeagueId(e.target.value)}
                data-testid="input-sleeper-league-id"
              />
              <p className="text-xs text-muted-foreground">
                Find this in your Sleeper app under League Settings or in the URL of your league.
              </p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => setSleeperDialogOpen(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button 
                onClick={importFromSleeper} 
                disabled={sleeperLoading || !sleeperLeagueId.trim()}
                className="flex-1"
                data-testid="button-confirm-import"
              >
                {sleeperLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-2" />
                    Import Teams
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Watch Party Creation Dialog */}
      <Dialog open={showWatchPartyDialog} onOpenChange={setShowWatchPartyDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Create Watch Party
            </DialogTitle>
            <DialogDescription>
              Create a shareable link so your league can watch the lottery reveal together in real-time.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Event Name</label>
              <Input
                placeholder="e.g., 2026 Dynasty Draft Lottery"
                value={watchPartyName}
                onChange={(e) => setWatchPartyName(e.target.value)}
                data-testid="input-watch-party-name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Schedule (Optional)</label>
              <Input
                type="datetime-local"
                value={watchPartyScheduledAt}
                onChange={(e) => setWatchPartyScheduledAt(e.target.value)}
                data-testid="input-watch-party-schedule"
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to start manually. Set a time to show a countdown to viewers.
              </p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => setShowWatchPartyDialog(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button 
                onClick={createWatchParty} 
                disabled={creatingWatchParty}
                className="flex-1"
                data-testid="button-confirm-create-watch-party"
              >
                {creatingWatchParty ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Users className="w-4 h-4 mr-2" />
                    Create Party
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* NBA Reveal Modal - Full Screen Dramatic Reveal */}
      <Dialog open={revealModalOpen} onOpenChange={(open) => {
        if (!open && revealPhase !== "complete") {
          return;
        }
        setRevealModalOpen(open);
        if (!open) {
          setIsRunning(false);
        }
      }}>
        <DialogContent className="w-screen h-screen max-w-none max-h-none m-0 p-0 gap-0 border-0 rounded-none bg-black overflow-hidden">
          <DialogTitle className="sr-only">NBA Draft Lottery Reveal</DialogTitle>
          
          {/* Animated Background */}
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900">
            <div className="absolute inset-0 opacity-30">
              {[...Array(20)].map((_, i) => (
                <div
                  key={i}
                  className="absolute rounded-full bg-purple-500/20 animate-pulse"
                  style={{
                    width: `${Math.random() * 300 + 100}px`,
                    height: `${Math.random() * 300 + 100}px`,
                    left: `${Math.random() * 100}%`,
                    top: `${Math.random() * 100}%`,
                    animationDelay: `${Math.random() * 3}s`,
                    animationDuration: `${Math.random() * 3 + 2}s`,
                  }}
                />
              ))}
            </div>
          </div>
          
          {/* Header Bar */}
          <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-6 py-4 z-20 bg-gradient-to-b from-black/80 to-transparent">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-r from-yellow-400 to-orange-500 flex items-center justify-center">
                <Trophy className="w-5 h-5 text-black" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Draft Lottery</h2>
                <p className="text-xs text-white/60">
                  {revealPhase === "intro" ? "Ready to begin" :
                   revealPhase === "complete" ? "All picks revealed" :
                   `Revealing Pick ${teams.length - currentRevealIndex}`}
                </p>
              </div>
            </div>
            {revealPhase === "complete" && (
              <Button 
                size="sm" 
                variant="ghost" 
                onClick={() => setRevealModalOpen(false)}
                className="text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </Button>
            )}
          </div>

          {/* Main Content */}
          <div className="relative z-10 h-full flex flex-col items-center justify-center px-4">
            
            {/* INTRO PHASE */}
            {revealPhase === "intro" && (
              <div className="text-center space-y-8 animate-fade-in">
                <div className="relative">
                  <div className="text-7xl sm:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-yellow-400 to-orange-500 drop-shadow-2xl">
                    DRAFT
                  </div>
                  <div className="text-5xl sm:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-red-500 to-purple-600 -mt-2">
                    LOTTERY
                  </div>
                  <div className="absolute -inset-4 bg-gradient-to-r from-yellow-400/20 via-orange-500/20 to-purple-600/20 blur-3xl -z-10" />
                </div>
                
                <p className="text-white/70 text-xl max-w-lg mx-auto leading-relaxed">
                  {teams.length} teams await their fate. From last pick to first, one by one.
                </p>
                
                <div className="flex items-center justify-center gap-2 text-white/50">
                  {[...Array(teams.length)].map((_, i) => (
                    <div key={i} className="w-3 h-3 rounded-full bg-white/20" />
                  ))}
                </div>
                
                <Button 
                  size="lg" 
                  onClick={revealNextCard}
                  className="bg-gradient-to-r from-yellow-500 via-orange-500 to-red-500 hover:from-yellow-400 hover:via-orange-400 hover:to-red-400 text-black font-bold px-12 py-6 text-xl shadow-2xl shadow-orange-500/30 transition-all hover:scale-105"
                  data-testid="button-start-reveal"
                >
                  <Sparkles className="w-6 h-6 mr-3" />
                  Begin the Reveal
                </Button>
              </div>
            )}

            {/* BUILDUP PHASE - Dramatic Commentary */}
            {revealPhase === "buildup" && currentRevealIndex >= 0 && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-8 px-4">
                {/* Dramatic Spotlight Effect */}
                <div className="absolute inset-0 bg-gradient-radial from-purple-500/20 via-transparent to-transparent pointer-events-none" />
                
                {/* Commentary Text */}
                <div className="text-center max-w-2xl z-10">
                  <div className="text-3xl sm:text-5xl md:text-6xl font-bold text-white leading-tight tracking-wide animate-fade-in" 
                       style={{ textShadow: '0 0 40px rgba(168, 85, 247, 0.5)' }}>
                    {revealCommentary}
                  </div>
                </div>

                {/* The Envelope Card - Pulsing */}
                <div 
                  className="relative w-48 sm:w-64 aspect-[3/4] animate-pulse"
                  style={{ perspective: '2000px' }}
                >
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 flex flex-col items-center justify-center border-4 border-white/30 shadow-2xl shadow-purple-500/50">
                    <div className="absolute inset-4 border-2 border-white/20 rounded-xl" />
                    <div className="text-7xl font-black text-white/30">?</div>
                    <div className="absolute bottom-6 text-white/60 font-bold text-lg">
                      Pick {teams.length - currentRevealIndex}
                    </div>
                  </div>
                </div>

                {/* Reveal Button */}
                <Button
                  onClick={revealNextCard}
                  size="lg"
                  className="bg-gradient-to-r from-yellow-500 via-orange-500 to-red-500 hover:from-yellow-400 hover:via-orange-400 hover:to-red-400 text-black font-bold px-12 py-6 text-xl shadow-2xl shadow-orange-500/30 transition-all hover:scale-105 z-10"
                  data-testid="button-reveal-envelope"
                >
                  <Sparkles className="w-6 h-6 mr-3" />
                  Open Envelope
                </Button>
              </div>
            )}

            {/* REVEALING PHASE - Card Flipped, Show Result */}
            {revealPhase === "revealing" && currentRevealIndex >= 0 && currentRevealIndex < revealOrder.length && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-8">
                {/* Pick Number Announcement */}
                <div className="text-center">
                  <div className="text-white/60 text-lg uppercase tracking-widest mb-2">
                    {teams.length - currentRevealIndex === 1 ? "THE #1 OVERALL PICK" : 
                     teams.length - currentRevealIndex <= 3 ? "TOP 3 SELECTION" : 
                     "REVEALED"}
                  </div>
                  <div className={`text-6xl sm:text-8xl font-black ${
                    teams.length - currentRevealIndex === 1 ? 'text-yellow-400 animate-pulse' :
                    teams.length - currentRevealIndex === 2 ? 'text-gray-300' :
                    teams.length - currentRevealIndex === 3 ? 'text-amber-500' :
                    'text-white/80'
                  }`}>
                    PICK #{teams.length - currentRevealIndex}
                  </div>
                </div>

                {/* Large Centered Card */}
                <div 
                  className="relative w-64 sm:w-80 aspect-[3/4]"
                  style={{ perspective: '2000px' }}
                >
                  <div
                    className="w-full h-full transition-transform duration-1000 ease-out"
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: revealedCards.includes(currentRevealIndex) ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                  >
                    {/* Card Back - Envelope */}
                    <div
                      className="absolute inset-0 rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 flex flex-col items-center justify-center border-4 border-white/30 shadow-2xl shadow-purple-500/50"
                      style={{ backfaceVisibility: 'hidden' }}
                    >
                      <div className="absolute inset-4 border-2 border-white/20 rounded-xl" />
                      <div className="text-8xl font-black text-white/20">?</div>
                      <div className="absolute bottom-8 text-white/50 font-bold text-xl">
                        Pick {teams.length - currentRevealIndex}
                      </div>
                      <div className="absolute top-4 left-4 w-12 h-12 rounded-full bg-gradient-to-r from-yellow-400 to-orange-500 flex items-center justify-center shadow-lg">
                        <Trophy className="w-6 h-6 text-black" />
                      </div>
                    </div>
                    
                    {/* Card Front - Team Reveal */}
                    <div
                      className={`absolute inset-0 rounded-2xl flex flex-col items-center justify-center p-6 border-4 shadow-2xl ${
                        teams.length - currentRevealIndex === 1 
                          ? 'bg-gradient-to-br from-yellow-500 via-yellow-400 to-orange-400 border-yellow-300 shadow-yellow-500/50' 
                          : teams.length - currentRevealIndex === 2
                          ? 'bg-gradient-to-br from-gray-300 via-gray-200 to-gray-400 border-gray-200 shadow-gray-400/50'
                          : teams.length - currentRevealIndex === 3
                          ? 'bg-gradient-to-br from-amber-600 via-amber-500 to-orange-600 border-amber-400 shadow-amber-500/50'
                          : 'bg-gradient-to-br from-slate-700 via-slate-600 to-slate-800 border-slate-500 shadow-slate-600/50'
                      }`}
                      style={{ 
                        backfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                      }}
                    >
                      <div className={`text-5xl font-black mb-4 ${
                        teams.length - currentRevealIndex <= 3 ? 'text-black/80' : 'text-white'
                      }`}>
                        #{teams.length - currentRevealIndex}
                      </div>
                      
                      {revealOrder[currentRevealIndex]?.team.sleeperAvatarUrl ? (
                        <img 
                          src={revealOrder[currentRevealIndex].team.sleeperAvatarUrl}
                          alt={revealOrder[currentRevealIndex].team.name}
                          className="w-24 h-24 rounded-full object-cover border-4 border-white/50 shadow-xl mb-4"
                        />
                      ) : (
                        <div className={`w-24 h-24 rounded-full ${revealOrder[currentRevealIndex]?.team.color} mb-4 flex items-center justify-center text-white font-bold text-4xl border-4 border-white/50 shadow-xl`}>
                          {revealOrder[currentRevealIndex]?.team.name.charAt(0)}
                        </div>
                      )}
                      
                      <div className={`text-2xl font-bold text-center ${
                        teams.length - currentRevealIndex <= 3 ? 'text-black/90' : 'text-white'
                      }`}>
                        {revealOrder[currentRevealIndex]?.team.name}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Already Revealed Pills */}
                {revealedCards.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
                    {[...revealedCards].reverse().map(idx => {
                      const pickNum = teams.length - idx;
                      const team = revealOrder[idx];
                      return (
                        <div 
                          key={idx}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-white/80 text-sm"
                        >
                          <span className="font-bold">#{pickNum}</span>
                          <span className="text-white/60">{team?.team.name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Next Pick Button */}
                <Button
                  onClick={revealNextCard}
                  size="lg"
                  className="px-10 py-6 text-lg font-bold transition-all hover:scale-105 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-black shadow-2xl shadow-orange-500/30"
                  data-testid="button-reveal-next"
                >
                  {currentRevealIndex >= revealOrder.length - 1 ? (
                    <>
                      <Trophy className="w-5 h-5 mr-2" />
                      See Final Results
                    </>
                  ) : (
                    <>
                      <ChevronRight className="w-5 h-5 mr-2" />
                      Next Pick
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* COMPLETE PHASE - Winner Celebration */}
            {revealPhase === "complete" && revealOrder.length > 0 && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-6 px-4 py-8 overflow-y-auto">
                {/* Winner Celebration */}
                <div className="text-center mb-4">
                  <div className="text-white/60 text-lg uppercase tracking-widest mb-2">
                    #1 Overall Pick
                  </div>
                  <div className="text-5xl sm:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-yellow-400 to-orange-500">
                    {revealOrder[revealOrder.length - 1]?.team.name}
                  </div>
                  <div className="flex justify-center mt-4">
                    {revealOrder[revealOrder.length - 1]?.team.sleeperAvatarUrl ? (
                      <img 
                        src={revealOrder[revealOrder.length - 1].team.sleeperAvatarUrl || ''}
                        alt=""
                        className="w-20 h-20 rounded-full object-cover border-4 border-yellow-400 shadow-xl shadow-yellow-500/50"
                      />
                    ) : (
                      <div className={`w-20 h-20 rounded-full ${revealOrder[revealOrder.length - 1]?.team.color} flex items-center justify-center text-white font-bold text-3xl border-4 border-yellow-400 shadow-xl`}>
                        {revealOrder[revealOrder.length - 1]?.team.name.charAt(0)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Full Results List */}
                <div className="w-full max-w-md space-y-2">
                  {[...revealOrder].reverse().map((result, idx) => {
                    const pickNum = idx + 1;
                    return (
                      <div 
                        key={result.team.id}
                        className={`flex items-center gap-3 p-3 rounded-xl ${
                          pickNum === 1 ? 'bg-gradient-to-r from-yellow-500/20 to-orange-500/20 border border-yellow-500/30' :
                          pickNum === 2 ? 'bg-gradient-to-r from-gray-400/20 to-gray-300/20 border border-gray-400/30' :
                          pickNum === 3 ? 'bg-gradient-to-r from-amber-600/20 to-orange-600/20 border border-amber-500/30' :
                          'bg-white/5'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                          pickNum === 1 ? 'bg-yellow-500 text-black' :
                          pickNum === 2 ? 'bg-gray-300 text-black' :
                          pickNum === 3 ? 'bg-amber-600 text-white' :
                          'bg-white/20 text-white'
                        }`}>
                          {pickNum}
                        </div>
                        {result.team.sleeperAvatarUrl ? (
                          <img src={result.team.sleeperAvatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                        ) : (
                          <div className={`w-8 h-8 rounded-full ${result.team.color} flex items-center justify-center text-white text-sm font-bold`}>
                            {result.team.name.charAt(0)}
                          </div>
                        )}
                        <span className="text-white font-medium flex-1">{result.team.name}</span>
                      </div>
                    );
                  })}
                </div>

                <Button
                  onClick={() => setRevealModalOpen(false)}
                  size="lg"
                  className="mt-4 bg-white/10 text-white hover:bg-white/20"
                >
                  <Check className="w-5 h-5 mr-2" />
                  Done
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
