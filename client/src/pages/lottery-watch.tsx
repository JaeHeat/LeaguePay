import { useState, useEffect, useRef } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Loader2, Users, Play, Clock, Crown, Trophy, Medal, Award, User, Copy, Download, Calendar, Share2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PublicHeader } from "@/components/public-header";

type LotteryEvent = {
  id: string;
  shareCode: string;
  name: string;
  mode: string;
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  results: {
    order: { teamId: string; teamName: string; pick: number }[];
    seed: string;
  } | null;
  revealState: {
    phase: "waiting" | "intro" | "revealing" | "complete";
    currentRevealIndex: number;
    revealedPicks: number[];
  } | null;
  createdByUserId: string | null;
  createdByName: string | null;
};

type LotteryEventTeam = {
  id: string;
  teamName: string;
  sleeperDisplayName: string | null;
  sleeperAvatarUrl: string | null;
};

type Viewer = {
  id: string;
  displayName: string;
  isCommissioner: boolean;
  lastSeenAt: string;
};

export default function LotteryWatch() {
  usePageMeta({ title: "Live Lottery | LeaguePay", description: "Watch your fantasy draft lottery live in real time." });
  const params = useParams<{ shareCode: string }>();
  const { toast } = useToast();
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [countdown, setCountdown] = useState<string | null>(null);
  const [currentRevealIndex, setCurrentRevealIndex] = useState(-1);
  const [revealedPicks, setRevealedPicks] = useState<number[]>([]);
  const [isFlipping, setIsFlipping] = useState(false);
  const heartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const { data: eventData, isLoading: eventLoading, isError: eventError } = useQuery<{
    event: LotteryEvent;
    teams: LotteryEventTeam[];
    viewers: Viewer[];
  }>({
    queryKey: ["/api/lottery-events/code", params.shareCode],
    queryFn: async () => {
      const res = await fetch(`/api/lottery-events/code/${params.shareCode}`);
      if (!res.ok) throw new Error("Failed to load event");
      return res.json();
    },
    enabled: !!params.shareCode,
    refetchInterval: 5000,
    retry: false,
  });

  const { data: pollData } = useQuery<{
    status: string;
    revealState: LotteryEvent["revealState"];
    results: LotteryEvent["results"];
    viewers: Viewer[];
    viewerCount: number;
    scheduledAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
  }>({
    queryKey: ["/api/lottery-events", eventData?.event?.id, "poll"],
    queryFn: async () => {
      if (!eventData?.event?.id) throw new Error("No event");
      const res = await fetch(`/api/lottery-events/${eventData.event.id}/poll`);
      if (!res.ok) throw new Error("Failed to poll");
      return res.json();
    },
    enabled: !!eventData?.event?.id && !!viewerId,
    refetchInterval: 1000,
  });

  const joinMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", `/api/lottery-events/${eventData?.event?.id}/join`, {
        displayName: name,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setViewerId(data.viewer.id);
      setShowJoinDialog(false);
      toast({ title: "Joined!", description: "You've joined the watch party" });
    },
  });

  const startMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/lottery-events/${eventData?.event?.id}/start`, {});
      await apiRequest("PUT", `/api/lottery-events/${eventData?.event?.id}/reveal-state`, {
        phase: "intro",
        currentRevealIndex: -1,
        revealedPicks: [],
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lottery-events"] });
    },
  });

  const updateRevealStateMutation = useMutation({
    mutationFn: async (state: { phase: string; currentRevealIndex: number; revealedPicks: number[] }) => {
      await apiRequest("PUT", `/api/lottery-events/${eventData?.event?.id}/reveal-state`, state);
    },
  });

  useEffect(() => {
    if (eventData?.event && !viewerId) {
      setShowJoinDialog(true);
    }
  }, [eventData, viewerId]);

  useEffect(() => {
    if (viewerId && eventData?.event?.id) {
      heartbeatRef.current = setInterval(async () => {
        try {
          await apiRequest("POST", `/api/lottery-events/${eventData.event.id}/heartbeat`, {
            viewerId,
          });
        } catch (e) {
          console.error("Heartbeat failed:", e);
        }
      }, 5000);

      return () => {
        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      };
    }
  }, [viewerId, eventData?.event?.id]);

  useEffect(() => {
    if (pollData?.revealState && !isCommissioner) {
      const { phase, currentRevealIndex: idx, revealedPicks: picks } = pollData.revealState;
      if (phase === "revealing" && idx !== currentRevealIndex) {
        setCurrentRevealIndex(idx);
        setRevealedPicks(picks);
        setIsFlipping(true);
        setTimeout(() => setIsFlipping(false), 800);
      } else if (phase === "complete") {
        setRevealedPicks(picks);
        setCurrentRevealIndex(totalPicks - 1);
      } else if (phase === "intro") {
        setCurrentRevealIndex(-1);
        setRevealedPicks([]);
      }
    }
  }, [pollData?.revealState]);

  useEffect(() => {
    if (!eventData?.event?.scheduledAt) return;
    
    const updateCountdown = () => {
      const scheduled = new Date(eventData.event.scheduledAt!);
      const now = new Date();
      const diff = scheduled.getTime() - now.getTime();
      
      if (diff <= 0) {
        setCountdown(null);
        return;
      }
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      
      if (hours > 0) {
        setCountdown(`${hours}h ${minutes}m ${seconds}s`);
      } else if (minutes > 0) {
        setCountdown(`${minutes}m ${seconds}s`);
      } else {
        setCountdown(`${seconds}s`);
      }
    };
    
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [eventData?.event?.scheduledAt]);

  const event = eventData?.event;
  const teams = eventData?.teams || [];
  const viewers = pollData?.viewers || eventData?.viewers || [];
  const totalPicks = teams.length;
  const isCommissioner = event?.createdByUserId && viewerId && viewers.find(v => v.id === viewerId)?.isCommissioner;
  const revealState = pollData?.revealState || event?.revealState;
  const results = pollData?.results || event?.results;

  const revealOrder = results?.order
    ? [...results.order].sort((a, b) => b.pick - a.pick)
    : [];

  const handleRevealNext = () => {
    if (!isCommissioner || !revealOrder.length) return;
    
    const nextIndex = currentRevealIndex + 1;
    if (nextIndex >= totalPicks) {
      updateRevealStateMutation.mutate({
        phase: "complete",
        currentRevealIndex: totalPicks - 1,
        revealedPicks: revealOrder.map((_, i) => i),
      });
      setCurrentRevealIndex(totalPicks - 1);
      setRevealedPicks(revealOrder.map((_, i) => i));
    } else {
      const newRevealed = [...revealedPicks, nextIndex];
      setIsFlipping(true);
      setTimeout(() => {
        setCurrentRevealIndex(nextIndex);
        setRevealedPicks(newRevealed);
        setIsFlipping(false);
        updateRevealStateMutation.mutate({
          phase: "revealing",
          currentRevealIndex: nextIndex,
          revealedPicks: newRevealed,
        });
      }, 800);
    }
  };

  const startIntro = () => {
    updateRevealStateMutation.mutate({
      phase: "intro",
      currentRevealIndex: -1,
      revealedPicks: [],
    });
  };

  const startRevealing = () => {
    updateRevealStateMutation.mutate({
      phase: "revealing",
      currentRevealIndex: -1,
      revealedPicks: [],
    });
    setCurrentRevealIndex(-1);
    setRevealedPicks([]);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({ title: "Copied!", description: "Share link copied to clipboard" });
  };

  if (eventLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <PublicHeader />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (eventError || !event) {
    return (
      <div className="min-h-screen flex flex-col">
        <PublicHeader />
        <div className="flex-1 flex items-center justify-center">
          <Card className="max-w-md">
            <CardContent className="py-8 text-center">
              <h2 className="text-xl font-semibold mb-2">Event Not Found</h2>
              <p className="text-muted-foreground">
                This lottery event doesn't exist or the link is invalid.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicHeader />
      
      <main className="flex-1 container max-w-4xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">{event.name}</h1>
            <p className="text-muted-foreground text-sm">
              {event.mode === "reveal" && "NBA-Style Reveal"} Watch Party
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              {viewers.length} watching
            </Badge>
            <Button size="sm" variant="outline" onClick={copyShareLink} data-testid="button-copy-share-link">
              <Share2 className="w-4 h-4 mr-1" />
              Share
            </Button>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2">
            {(event.status === "draft" || event.status === "scheduled") && (
              <Card>
                <CardContent className="py-12 text-center">
                  <Clock className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" />
                  <h3 className="text-lg font-medium mb-2">Waiting for Event to Start</h3>
                  
                  {countdown && (
                    <div className="mb-4">
                      <p className="text-sm text-muted-foreground mb-2">Starting in</p>
                      <p className="text-3xl font-bold text-primary">{countdown}</p>
                    </div>
                  )}
                  
                  {isCommissioner && (
                    <Button 
                      onClick={() => startMutation.mutate()} 
                      disabled={startMutation.isPending}
                      className="mt-4"
                      data-testid="button-start-event"
                    >
                      {startMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 mr-2" />
                      )}
                      Start Lottery Now
                    </Button>
                  )}
                  
                  {!isCommissioner && (
                    <p className="text-sm text-muted-foreground">
                      The commissioner will start the lottery soon...
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {event.status === "live" && revealState?.phase === "intro" && (
              <Card className="overflow-hidden">
                <div className="bg-gradient-to-br from-purple-900 via-blue-900 to-black p-8 text-center text-white min-h-[400px] flex flex-col items-center justify-center">
                  <Trophy className="w-20 h-20 mb-6 text-yellow-400 animate-bounce" />
                  <h2 className="text-3xl font-bold mb-4">{event.name}</h2>
                  <p className="text-xl text-blue-200 mb-8">Draft Lottery Reveal</p>
                  <div className="flex items-center justify-center gap-2 text-white/60 mb-8">
                    <Users className="w-4 h-4" />
                    <span>{viewers.length} watching live</span>
                  </div>
                  {isCommissioner && (
                    <Button 
                      size="lg" 
                      variant="secondary"
                      onClick={startRevealing}
                      data-testid="button-begin-reveal"
                    >
                      Begin Reveal
                    </Button>
                  )}
                </div>
              </Card>
            )}

            {event.status === "live" && revealState?.phase === "revealing" && (
              <Card className="overflow-hidden">
                <div className="bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-8 text-white min-h-[400px]">
                  <div className="text-center mb-8">
                    <p className="text-sm text-purple-300 mb-1">
                      Pick #{totalPicks - currentRevealIndex} of {totalPicks}
                    </p>
                    <h2 className="text-2xl font-bold">
                      {currentRevealIndex < 0 ? "Ready to Reveal..." : 
                       `Revealing Pick #${totalPicks - currentRevealIndex}`}
                    </h2>
                  </div>

                  <div className="flex justify-center items-center min-h-[200px]">
                    {currentRevealIndex >= 0 && revealOrder[currentRevealIndex] && (
                      <div
                        className={`perspective-1000 ${isFlipping ? "animate-flip-card" : ""}`}
                        style={{
                          perspective: "1000px",
                          transformStyle: "preserve-3d",
                        }}
                      >
                        <div
                          className={`relative w-48 h-64 transition-transform duration-800 transform-style-3d ${
                            isFlipping ? "rotate-y-180" : ""
                          }`}
                          style={{
                            transformStyle: "preserve-3d",
                            transform: isFlipping ? "rotateY(180deg)" : "rotateY(0deg)",
                            transition: "transform 0.8s",
                          }}
                        >
                          <div
                            className="absolute inset-0 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex flex-col items-center justify-center shadow-2xl"
                            style={{
                              backfaceVisibility: "hidden",
                              transform: "rotateY(180deg)",
                            }}
                          >
                            <div className="text-center px-4">
                              {(totalPicks - currentRevealIndex) === 1 ? (
                                <Trophy className="w-12 h-12 text-amber-900 mb-2 mx-auto" />
                              ) : (totalPicks - currentRevealIndex) === 2 ? (
                                <Medal className="w-12 h-12 text-amber-900 mb-2 mx-auto" />
                              ) : (totalPicks - currentRevealIndex) === 3 ? (
                                <Award className="w-12 h-12 text-amber-900 mb-2 mx-auto" />
                              ) : null}
                              <p className="text-amber-900 text-4xl font-bold mb-1">
                                #{totalPicks - currentRevealIndex}
                              </p>
                              <p className="text-amber-900/80 text-lg font-semibold break-words">
                                {revealOrder[currentRevealIndex]?.teamName}
                              </p>
                            </div>
                          </div>
                          <div
                            className="absolute inset-0 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center shadow-2xl border border-slate-600"
                            style={{
                              backfaceVisibility: "hidden",
                            }}
                          >
                            <div className="text-center">
                              <div className="w-12 h-12 rounded-full bg-slate-600 flex items-center justify-center mx-auto mb-2">
                                <span className="text-xl">?</span>
                              </div>
                              <p className="text-slate-400 text-sm">Pick #{totalPicks - currentRevealIndex - 1}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {isCommissioner && currentRevealIndex < totalPicks - 1 && (
                    <div className="text-center mt-8">
                      <Button
                        size="lg"
                        onClick={handleRevealNext}
                        disabled={isFlipping}
                        data-testid="button-reveal-next"
                      >
                        {currentRevealIndex < 0 ? "Reveal First Pick" : "Reveal Next Pick"}
                      </Button>
                    </div>
                  )}

                  <div className="mt-8 grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {revealOrder.map((pick, idx) => (
                      <div
                        key={pick.teamId}
                        className={`p-2 rounded text-center text-xs ${
                          revealedPicks.includes(idx)
                            ? "bg-purple-600/40 text-white"
                            : "bg-slate-700/50 text-slate-400"
                        }`}
                      >
                        #{totalPicks - idx}
                        {revealedPicks.includes(idx) && (
                          <div className="truncate mt-1 font-medium">{pick.teamName}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {(event.status === "completed" || revealState?.phase === "complete") && results && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-yellow-500" />
                    Draft Order Results
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {results.order.map((pick, idx) => (
                      <div
                        key={pick.teamId}
                        className={`flex items-center gap-3 p-3 rounded-lg ${
                          idx === 0 ? "bg-yellow-500/10 border border-yellow-500/30" :
                          idx === 1 ? "bg-gray-500/10 border border-gray-500/30" :
                          idx === 2 ? "bg-amber-700/10 border border-amber-700/30" :
                          "bg-muted/30"
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold ${
                          idx === 0 ? "bg-yellow-500 text-yellow-900" :
                          idx === 1 ? "bg-gray-400 text-gray-900" :
                          idx === 2 ? "bg-amber-700 text-amber-100" :
                          "bg-muted text-muted-foreground"
                        }`}>
                          {idx + 1}
                        </div>
                        <span className="font-medium">{pick.teamName}</span>
                        {idx === 0 && <Trophy className="w-4 h-4 text-yellow-500 ml-auto" />}
                        {idx === 1 && <Medal className="w-4 h-4 text-gray-400 ml-auto" />}
                        {idx === 2 && <Award className="w-4 h-4 text-amber-700 ml-auto" />}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <div>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  Viewers ({viewers.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                  {viewers.map((viewer) => (
                    <div
                      key={viewer.id}
                      className="flex items-center gap-2 p-2 rounded bg-muted/30"
                    >
                      <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
                        {viewer.isCommissioner ? (
                          <Crown className="w-3 h-3 text-yellow-500" />
                        ) : (
                          <User className="w-3 h-3 text-muted-foreground" />
                        )}
                      </div>
                      <span className="text-sm flex-1 truncate">{viewer.displayName}</span>
                      {viewer.isCommissioner && (
                        <Badge variant="outline" className="text-xs">Host</Badge>
                      )}
                    </div>
                  ))}
                  {viewers.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No viewers yet
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Teams</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 max-h-[200px] overflow-y-auto">
                  {teams.map((team) => (
                    <div
                      key={team.id}
                      className="flex items-center gap-2 p-1.5 text-sm"
                    >
                      {team.sleeperAvatarUrl ? (
                        <img
                          src={team.sleeperAvatarUrl}
                          alt=""
                          className="w-5 h-5 rounded-full"
                        />
                      ) : (
                        <div className="w-5 h-5 rounded-full bg-muted" />
                      )}
                      <span className="truncate">{team.teamName}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Dialog open={showJoinDialog} onOpenChange={setShowJoinDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join Watch Party</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium">Your Name</label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter your name"
                data-testid="input-display-name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => joinMutation.mutate(displayName || "Guest")}
              disabled={joinMutation.isPending}
              data-testid="button-join-party"
            >
              {joinMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              Join Party
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
