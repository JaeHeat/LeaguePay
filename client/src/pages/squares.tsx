import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Plus, Grid3X3, Calendar, DollarSign, Users, Trophy, Clock, ChevronRight } from "lucide-react";
import type { SquaresGrid } from "@shared/schema";
import { usePageMeta } from "@/hooks/use-page-meta";

const PAYOUT_PRESETS = {
  standard: { q1: 20, q2: 20, q3: 20, final: 40, label: "20/20/20/40" },
  equal: { q1: 25, q2: 25, q3: 25, final: 25, label: "25/25/25/25" },
  crescendo: { q1: 10, q2: 20, q3: 30, final: 40, label: "10/20/30/40" },
};

type PayoutPreset = keyof typeof PAYOUT_PRESETS;

export default function SquaresPage() {
  usePageMeta({ title: "Super Bowl Squares | LeaguePay", description: "Run Super Bowl squares for your league — collect payments, assign squares, and pay out winners each quarter." });
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  
  const [formData, setFormData] = useState({
    name: "",
    homeTeam: "Chiefs",
    awayTeam: "Eagles",
    gameDate: "2026-02-09T18:30",
    gridSize: "10x10" as "5x5" | "5x10" | "10x10",
    pricePerSquare: 10,
    maxPerPerson: 10,
    unlimitedPerPerson: false,
    assignmentType: "player_pick" as "player_pick" | "random",
    entryDeadlineType: "kickoff" as "full" | "kickoff" | "custom",
    customDeadline: "",
    q1Payout: 20,
    q2Payout: 20,
    q3Payout: 20,
    finalPayout: 40,
    reverseEnabled: false,
    reversePercent: 25,
    selectedPreset: "standard" as PayoutPreset | null,
  });
  
  const GRID_SIZE_OPTIONS = {
    "5x5": { rows: 5, cols: 5, total: 25, label: "5×5 (25 squares)" },
    "5x10": { rows: 5, cols: 10, total: 50, label: "5×10 (50 squares)" },
    "10x10": { rows: 10, cols: 10, total: 100, label: "10×10 (100 squares)" },
  };
  
  const currentGridSize = GRID_SIZE_OPTIONS[formData.gridSize];

  useEffect(() => {
    if (!user) {
      navigate("/auth?returnUrl=/squares");
    }
  }, [user, navigate]);

  const { data: gridsData, isLoading } = useQuery<{
    created: SquaresGrid[];
    participating: SquaresGrid[];
  }>({
    queryKey: ["/api/squares/grids"],
    enabled: !!user,
  });

  const createGridMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/squares/grids", data);
      return res.json();
    },
    onSuccess: (grid) => {
      toast({ title: "Grid Created", description: "Your Super Bowl Squares grid is ready!" });
      queryClient.invalidateQueries({ queryKey: ["/api/squares/grids"] });
      setCreateDialogOpen(false);
      resetForm();
      navigate(`/squares/${grid.id}`);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const resetForm = () => {
    setStep(1);
    setFormData({
      name: "",
      homeTeam: "Chiefs",
      awayTeam: "Eagles",
      gameDate: "2026-02-09T18:30",
      gridSize: "10x10",
      pricePerSquare: 10,
      maxPerPerson: 10,
      unlimitedPerPerson: false,
      assignmentType: "player_pick",
      entryDeadlineType: "kickoff",
      customDeadline: "",
      q1Payout: 20,
      q2Payout: 20,
      q3Payout: 20,
      finalPayout: 40,
      reverseEnabled: false,
      reversePercent: 25,
      selectedPreset: "standard",
    });
  };

  const handlePresetSelect = (preset: PayoutPreset) => {
    const p = PAYOUT_PRESETS[preset];
    setFormData({
      ...formData,
      selectedPreset: preset,
      q1Payout: p.q1,
      q2Payout: p.q2,
      q3Payout: p.q3,
      finalPayout: p.final,
    });
  };

  const handlePayoutChange = (quarter: "q1Payout" | "q2Payout" | "q3Payout" | "finalPayout", value: number) => {
    setFormData({
      ...formData,
      [quarter]: value,
      selectedPreset: null,
    });
  };

  const payoutSum = formData.q1Payout + formData.q2Payout + formData.q3Payout + formData.finalPayout;
  const totalPot = currentGridSize.total * formData.pricePerSquare;
  const platformFee = totalPot * 0.05;
  const prizePool = totalPot - platformFee;

  const handleCreate = () => {
    if (payoutSum !== 100) {
      toast({ title: "Invalid Payouts", description: "Payout percentages must sum to 100%", variant: "destructive" });
      return;
    }

    let entryDeadline: string | null = null;
    if (formData.entryDeadlineType === "kickoff") {
      entryDeadline = formData.gameDate;
    } else if (formData.entryDeadlineType === "custom" && formData.customDeadline) {
      entryDeadline = formData.customDeadline;
    }

    createGridMutation.mutate({
      name: formData.name,
      homeTeam: formData.homeTeam,
      awayTeam: formData.awayTeam,
      gameDate: formData.gameDate,
      gridRows: currentGridSize.rows,
      gridCols: currentGridSize.cols,
      pricePerSquare: Math.round(formData.pricePerSquare * 100),
      maxPerPerson: formData.unlimitedPerPerson ? null : formData.maxPerPerson,
      assignmentType: formData.assignmentType,
      entryDeadline,
      q1Payout: formData.q1Payout,
      q2Payout: formData.q2Payout,
      q3Payout: formData.q3Payout,
      finalPayout: formData.finalPayout,
      reverseEnabled: formData.reverseEnabled,
      reversePercent: formData.reverseEnabled ? formData.reversePercent : null,
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "draft": return <Badge variant="secondary">Draft</Badge>;
      case "open": return <Badge className="bg-green-500/20 text-green-600 border-green-500/30">Open</Badge>;
      case "locked": return <Badge className="bg-yellow-500/20 text-yellow-600 border-yellow-500/30">Locked</Badge>;
      case "live": return <Badge className="bg-red-500/20 text-red-600 border-red-500/30">Live</Badge>;
      case "completed": return <Badge className="bg-blue-500/20 text-blue-600 border-blue-500/30">Completed</Badge>;
      case "cancelled": return <Badge variant="destructive">Cancelled</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  const formatPrice = (cents: number) => {
    return `$${(cents / 100).toFixed(0)}`;
  };

  const allGrids = [...(gridsData?.created || []), ...(gridsData?.participating || [])];

  return (
    <div className="container mx-auto p-6 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Super Bowl Squares</h1>
          <p className="text-muted-foreground mt-1">Create and join grid pools for the big game</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)} data-testid="button-create-grid">
          <Plus className="w-4 h-4 mr-2" />
          Create Grid
        </Button>
      </div>

      <Tabs defaultValue="all" className="w-full">
        <TabsList>
          <TabsTrigger value="all" data-testid="tab-all-grids">All Grids</TabsTrigger>
          <TabsTrigger value="created" data-testid="tab-my-grids">My Grids</TabsTrigger>
          <TabsTrigger value="participating" data-testid="tab-participating">Participating</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-4">
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : allGrids.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Grid3X3 className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No Squares Grids Yet</h3>
                <p className="text-muted-foreground mb-4">Create your first Super Bowl Squares grid to get started!</p>
                <Button onClick={() => setCreateDialogOpen(true)} data-testid="button-create-first-grid">
                  <Plus className="w-4 h-4 mr-2" />
                  Create Grid
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {allGrids.map((grid) => (
                <Card 
                  key={grid.id} 
                  className="cursor-pointer hover-elevate"
                  onClick={() => navigate(`/squares/${grid.id}`)}
                  data-testid={`card-grid-${grid.id}`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-lg truncate">{grid.name}</CardTitle>
                      {getStatusBadge(grid.status)}
                    </div>
                    <CardDescription>
                      {grid.homeTeam} vs {grid.awayTeam}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1">
                        <Grid3X3 className="w-4 h-4" />
                        {grid.gridRows || 10}×{grid.gridCols || 10}
                      </div>
                      <div className="flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        {formatPrice(grid.pricePerSquare)}/sq
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(grid.gameDate).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-4">
                      <span className="text-sm font-medium">View Grid</span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="created" className="mt-4">
          {(gridsData?.created || []).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">You haven't created any grids yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(gridsData?.created || []).map((grid) => (
                <Card 
                  key={grid.id} 
                  className="cursor-pointer hover-elevate"
                  onClick={() => navigate(`/squares/${grid.id}`)}
                  data-testid={`card-my-grid-${grid.id}`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-lg truncate">{grid.name}</CardTitle>
                      {getStatusBadge(grid.status)}
                    </div>
                    <CardDescription>
                      {grid.homeTeam} vs {grid.awayTeam}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1">
                        <Grid3X3 className="w-4 h-4" />
                        {grid.gridRows || 10}×{grid.gridCols || 10}
                      </div>
                      <div className="flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        {formatPrice(grid.pricePerSquare)}/sq
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(grid.gameDate).toLocaleDateString()}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="participating" className="mt-4">
          {(gridsData?.participating || []).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">You haven't joined any grids yet</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(gridsData?.participating || []).map((grid) => (
                <Card 
                  key={grid.id} 
                  className="cursor-pointer hover-elevate"
                  onClick={() => navigate(`/squares/${grid.id}`)}
                  data-testid={`card-joined-grid-${grid.id}`}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-lg truncate">{grid.name}</CardTitle>
                      {getStatusBadge(grid.status)}
                    </div>
                    <CardDescription>
                      {grid.homeTeam} vs {grid.awayTeam}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <div className="flex items-center gap-1">
                        <Grid3X3 className="w-4 h-4" />
                        {grid.gridRows || 10}×{grid.gridCols || 10}
                      </div>
                      <div className="flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        {formatPrice(grid.pricePerSquare)}/sq
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(grid.gameDate).toLocaleDateString()}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={(open) => { setCreateDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{step === 1 ? "Create Super Bowl Squares" : "Payout Structure"}</DialogTitle>
            <DialogDescription>
              {step === 1 ? "Set up your grid details" : "Configure how prizes are distributed"}
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Grid Name</Label>
                <Input
                  id="name"
                  placeholder="Office Super Bowl 2026"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  data-testid="input-grid-name"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="homeTeam">Home Team (Rows)</Label>
                  <Input
                    id="homeTeam"
                    value={formData.homeTeam}
                    onChange={(e) => setFormData({ ...formData, homeTeam: e.target.value })}
                    data-testid="input-home-team"
                  />
                </div>
                <div>
                  <Label htmlFor="awayTeam">Away Team (Columns)</Label>
                  <Input
                    id="awayTeam"
                    value={formData.awayTeam}
                    onChange={(e) => setFormData({ ...formData, awayTeam: e.target.value })}
                    data-testid="input-away-team"
                  />
                </div>
              </div>

              <div>
                <Label>Grid Size</Label>
                <RadioGroup
                  value={formData.gridSize}
                  onValueChange={(value: "5x5" | "5x10" | "10x10") => setFormData({ ...formData, gridSize: value })}
                  className="flex gap-4 mt-2"
                  data-testid="radio-grid-size"
                >
                  {Object.entries(GRID_SIZE_OPTIONS).map(([key, option]) => (
                    <div key={key} className="flex items-center gap-2">
                      <RadioGroupItem value={key} id={`size-${key}`} data-testid={`radio-size-${key}`} />
                      <Label htmlFor={`size-${key}`} className="font-normal cursor-pointer">
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              <div>
                <Label htmlFor="price">Price per Square</Label>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">$</span>
                  <Input
                    id="price"
                    type="number"
                    min={1}
                    value={formData.pricePerSquare}
                    onChange={(e) => setFormData({ ...formData, pricePerSquare: parseInt(e.target.value) || 0 })}
                    className="w-24"
                    data-testid="input-price"
                  />
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  Total pot: ${totalPot.toLocaleString()} | Fee (5%): ${platformFee.toLocaleString()} | Prize pool: ${prizePool.toLocaleString()}
                </div>
              </div>

              <div>
                <Label>Squares per Person</Label>
                <div className="flex items-center gap-4 mt-2">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={formData.unlimitedPerPerson}
                      onCheckedChange={(checked) => setFormData({ ...formData, unlimitedPerPerson: checked })}
                      data-testid="switch-unlimited"
                    />
                    <span className="text-sm">Unlimited</span>
                  </div>
                  {!formData.unlimitedPerPerson && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Max:</span>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={formData.maxPerPerson}
                        onChange={(e) => setFormData({ ...formData, maxPerPerson: parseInt(e.target.value) || 1 })}
                        className="w-20"
                        data-testid="input-max-per-person"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <Label>How are squares assigned?</Label>
                <RadioGroup
                  value={formData.assignmentType}
                  onValueChange={(v) => setFormData({ ...formData, assignmentType: v as "player_pick" | "random" })}
                  className="mt-2"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="player_pick" id="player_pick" data-testid="radio-player-pick" />
                    <Label htmlFor="player_pick" className="font-normal">Players pick their squares</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="random" id="random" data-testid="radio-random" />
                    <Label htmlFor="random" className="font-normal">Random assignment when purchased</Label>
                  </div>
                </RadioGroup>
              </div>

              <div>
                <Label>Entry Deadline</Label>
                <RadioGroup
                  value={formData.entryDeadlineType}
                  onValueChange={(v) => setFormData({ ...formData, entryDeadlineType: v as "full" | "kickoff" | "custom" })}
                  className="mt-2"
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="full" id="deadline-full" />
                    <Label htmlFor="deadline-full" className="font-normal">When grid is full</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="kickoff" id="deadline-kickoff" />
                    <Label htmlFor="deadline-kickoff" className="font-normal">At kickoff</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="custom" id="deadline-custom" />
                    <Label htmlFor="deadline-custom" className="font-normal">Custom</Label>
                  </div>
                </RadioGroup>
                {formData.entryDeadlineType === "custom" && (
                  <Input
                    type="datetime-local"
                    value={formData.customDeadline}
                    onChange={(e) => setFormData({ ...formData, customDeadline: e.target.value })}
                    className="mt-2"
                    data-testid="input-custom-deadline"
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-sm text-muted-foreground">
                Prize pool: ${prizePool.toLocaleString()}
              </div>

              <div>
                <Label>Presets</Label>
                <div className="flex gap-2 mt-2">
                  {(Object.keys(PAYOUT_PRESETS) as PayoutPreset[]).map((preset) => (
                    <Button
                      key={preset}
                      variant={formData.selectedPreset === preset ? "default" : "outline"}
                      size="sm"
                      onClick={() => handlePresetSelect(preset)}
                      data-testid={`button-preset-${preset}`}
                    >
                      {PAYOUT_PRESETS[preset].label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border rounded-lg p-4">
                {(["q1", "q2", "q3", "final"] as const).map((q) => {
                  const key = `${q}Payout` as keyof typeof formData;
                  const label = q === "final" ? "Final" : q.toUpperCase();
                  const value = formData[key] as number;
                  const amount = Math.round(prizePool * (value / 100));
                  return (
                    <div key={q} className="flex items-center justify-between gap-4">
                      <Label className="w-16">{label}:</Label>
                      <div className="flex items-center gap-2 flex-1">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={value}
                          onChange={(e) => handlePayoutChange(key as any, parseInt(e.target.value) || 0)}
                          className="w-20"
                          data-testid={`input-payout-${q}`}
                        />
                        <span className="text-sm text-muted-foreground">%</span>
                        <span className="text-sm font-medium ml-auto">${amount.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="border-t pt-2 flex items-center justify-between">
                  <span className="font-medium">Total:</span>
                  <span className={`font-medium ${payoutSum !== 100 ? "text-destructive" : ""}`}>
                    {payoutSum}% {payoutSum !== 100 && `(must be 100%)`}
                  </span>
                </div>
              </div>

              <div className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label>Reverse Payouts</Label>
                    <p className="text-xs text-muted-foreground">
                      Also pay the losing team's last digit
                    </p>
                  </div>
                  <Switch
                    checked={formData.reverseEnabled}
                    onCheckedChange={(checked) => setFormData({ ...formData, reverseEnabled: checked })}
                    data-testid="switch-reverse"
                  />
                </div>
                {formData.reverseEnabled && (
                  <div className="flex items-center gap-4 pt-2">
                    <Label className="text-sm">Normal:</Label>
                    <span className="text-sm">{100 - formData.reversePercent}%</span>
                    <Label className="text-sm ml-4">Reverse:</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={formData.reversePercent}
                      onChange={(e) => setFormData({ ...formData, reversePercent: parseInt(e.target.value) || 25 })}
                      className="w-16"
                      data-testid="input-reverse-percent"
                    />
                    <span className="text-sm">%</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="flex gap-2">
            {step === 2 && (
              <Button variant="outline" onClick={() => setStep(1)} data-testid="button-back">
                Back
              </Button>
            )}
            {step === 1 ? (
              <Button 
                onClick={() => setStep(2)} 
                disabled={!formData.name}
                data-testid="button-continue"
              >
                Continue
              </Button>
            ) : (
              <Button 
                onClick={handleCreate} 
                disabled={createGridMutation.isPending || payoutSum !== 100}
                data-testid="button-create-grid-submit"
              >
                {createGridMutation.isPending ? "Creating..." : "Create Grid"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
