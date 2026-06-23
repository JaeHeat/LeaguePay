import { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Trophy, TrendingUp, TrendingDown, Plus, Download, Share2, Trash2,
  Pencil, DollarSign, Stars, Users, ChevronRight, ExternalLink, Copy,
  BarChart3, Star, Crown, Flame, AlertCircle, Check, Home,
  Building2, Wallet, ArrowUpRight, ArrowDownRight, Banknote, ShieldCheck,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "wouter";

type Entry = {
  id: string;
  profileId: string;
  year: number;
  leagueName: string;
  platform: string;
  duesPaid: number;
  winnings: number;
  notes: string | null;
  source?: "manual" | "leaguepay";
};

type Profile = {
  id: string;
  displayName: string;
  shareToken: string;
};

type DynastyInvestment = {
  id: string;
  profileId: string;
  leagueName: string;
  platform: string;
  yearJoined: number;
  entryFeeCents: number;
  annualDuesCents: number;
  yearsHeld: number;
  salePriceCents: number | null;
  estCurrentValueCents: number | null;
  status: string;
  notes: string | null;
};

const PLATFORMS = ["Sleeper", "ESPN", "Yahoo", "NFL.com", "CBS Sports", "Fleaflicker", "MyFantasyLeague", "DraftKings", "Underdog", "Other"];
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 10 }, (_, i) => CURRENT_YEAR - i);

function fmt(cents: number) {
  return (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtShort(cents: number) {
  const d = cents / 100;
  if (Math.abs(d) >= 1000) return `${d >= 0 ? "" : "-"}$${(Math.abs(d) / 1000).toFixed(1)}k`;
  return `${d >= 0 ? "" : "-"}$${Math.abs(d).toFixed(0)}`;
}

function yearSummary(entries: Entry[], year: number) {
  const ys = entries.filter((e) => e.year === year);
  const totalDues = ys.reduce((s, e) => s + e.duesPaid, 0);
  const totalWins = ys.reduce((s, e) => s + e.winnings, 0);
  const net = totalWins - totalDues;
  return { ys, totalDues, totalWins, net, leagues: ys.length };
}

// Draw the share card on a canvas and return a data URL
function generateCardDataUrl(
  displayName: string,
  year: number,
  leagues: number,
  totalDues: number,
  totalWins: number,
  net: number
): string {
  const W = 1200, H = 630;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0d1117");
  bg.addColorStop(1, "#0f1f14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid pattern
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Green glow top-left
  const glow = ctx.createRadialGradient(100, 100, 0, 100, 100, 400);
  glow.addColorStop(0, "rgba(34,197,94,0.12)");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Border
  ctx.strokeStyle = "rgba(34,197,94,0.3)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);

  // Header pill — "2025 FANTASY SEASON RECAP"
  const pillLabel = `${year} FANTASY SEASON RECAP`;
  ctx.font = "bold 18px Inter, system-ui, sans-serif";
  const pillW = ctx.measureText(pillLabel).width + 40;
  const pillX = 60, pillY = 50;
  ctx.fillStyle = "rgba(34,197,94,0.15)";
  roundRect(ctx, pillX, pillY - 20, pillW, 34, 17);
  ctx.fillStyle = "#22c55e";
  ctx.font = "bold 14px Inter, system-ui, sans-serif";
  ctx.fillText(pillLabel, pillX + 20, pillY);

  // Name
  ctx.font = "bold 72px Inter, system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(displayName, 60, 160);

  // Leagues sub-label
  ctx.font = "24px Inter, system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillText(`${leagues} league${leagues !== 1 ? "s" : ""} tracked`, 60, 205);

  // Divider
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(60, 230, W - 120, 1);

  // Stats row
  const stats = [
    { label: "TOTAL DUES PAID", value: `$${fmt(totalDues)}`, color: "#f87171" },
    { label: "TOTAL WINNINGS", value: `$${fmt(totalWins)}`, color: "#4ade80" },
    {
      label: "NET PROFIT / LOSS",
      value: `${net >= 0 ? "+" : ""}$${fmt(net)}`,
      color: net >= 0 ? "#4ade80" : "#f87171",
    },
  ];

  const colW = (W - 120) / 3;
  stats.forEach((s, i) => {
    const x = 60 + i * colW;
    ctx.font = "bold 13px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillText(s.label, x, 290);
    ctx.font = `bold 44px Inter, system-ui, sans-serif`;
    ctx.fillStyle = s.color;
    ctx.fillText(s.value, x, 350);
  });

  // Big badge
  const badgeText = net >= 0 ? `UP ${fmtShort(net)} THIS SEASON` : `DOWN ${fmtShort(Math.abs(net))} THIS SEASON`;
  const isProfit = net >= 0;
  ctx.font = "bold 22px Inter, system-ui, sans-serif";
  const bW = ctx.measureText(badgeText).width + 60;
  const bX = 60, bY = 400;
  ctx.fillStyle = isProfit ? "rgba(34,197,94,0.2)" : "rgba(248,113,113,0.2)";
  roundRect(ctx, bX, bY, bW, 50, 25);
  ctx.fillStyle = isProfit ? "#22c55e" : "#f87171";
  ctx.font = "bold 20px Inter, system-ui, sans-serif";
  ctx.fillText(badgeText, bX + 30, bY + 32);

  // Trophy icon simulation (text)
  ctx.font = "32px serif";
  ctx.fillText(isProfit ? "🏆" : "📊", bX + bW + 20, bY + 34);

  // Footer
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fillRect(60, H - 90, W - 120, 1);
  ctx.font = "bold 18px Inter, system-ui, sans-serif";
  ctx.fillStyle = "#22c55e";
  ctx.fillText("LeaguePay", 60, H - 50);
  ctx.font = "16px Inter, system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillText("leaguepay.replit.app/year-in-review  •  Track & share your fantasy finances", 200, H - 50);

  return canvas.toDataURL("image/png");
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
}

// ── Entry Form ─────────────────────────────────────────────────────────────
function EntryForm({
  profileId,
  initial,
  onSave,
  onCancel,
}: {
  profileId: string;
  initial?: Partial<Entry>;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    leagueName: initial?.leagueName ?? "",
    year: String(initial?.year ?? CURRENT_YEAR),
    platform: initial?.platform ?? "Sleeper",
    duesPaid: initial ? String((initial.duesPaid ?? 0) / 100) : "",
    winnings: initial ? String((initial.winnings ?? 0) / 100) : "",
    notes: initial?.notes ?? "",
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (initial?.id) {
        await apiRequest("PATCH", `/api/fantasy-stats/entries/${initial.id}`, {
          ...form,
          year: Number(form.year),
          duesPaid: parseFloat(form.duesPaid) || 0,
          winnings: parseFloat(form.winnings) || 0,
        });
      } else {
        await apiRequest("POST", "/api/fantasy-stats/entries", {
          profileId,
          ...form,
          year: Number(form.year),
          duesPaid: parseFloat(form.duesPaid) || 0,
          winnings: parseFloat(form.winnings) || 0,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/entries"] });
      toast({ title: initial?.id ? "Entry updated" : "League added!" });
      onSave();
    },
    onError: () => toast({ title: "Error", description: "Could not save entry", variant: "destructive" }),
  });

  const set = (k: keyof typeof form) => (v: string) => setForm((p) => ({ ...p, [k]: v }));

  const net = (parseFloat(form.winnings) || 0) - (parseFloat(form.duesPaid) || 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 space-y-1">
          <Label>League Name</Label>
          <Input value={form.leagueName} onChange={(e) => set("leagueName")(e.target.value)} placeholder="e.g. Dynasty Kings" data-testid="input-league-name" />
        </div>
        <div className="space-y-1">
          <Label>Year</Label>
          <Select value={form.year} onValueChange={set("year")}>
            <SelectTrigger data-testid="select-year"><SelectValue /></SelectTrigger>
            <SelectContent>
              {YEARS.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Platform</Label>
          <Select value={form.platform} onValueChange={set("platform")}>
            <SelectTrigger data-testid="select-platform"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Dues Paid ($)</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
            <Input className="pl-7" type="number" min={0} step={0.01} value={form.duesPaid} onChange={(e) => set("duesPaid")(e.target.value)} placeholder="100.00" data-testid="input-dues-paid" />
          </div>
        </div>
        <div className="space-y-1">
          <Label>Winnings ($)</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
            <Input className="pl-7" type="number" min={0} step={0.01} value={form.winnings} onChange={(e) => set("winnings")(e.target.value)} placeholder="0.00" data-testid="input-winnings" />
          </div>
        </div>
      </div>

      {(parseFloat(form.duesPaid) > 0 || parseFloat(form.winnings) > 0) && (
        <div className={`flex items-center gap-2 p-2.5 rounded-lg text-sm font-medium ${net >= 0 ? "bg-green-500/10 text-green-600 dark:text-green-400" : "bg-red-500/10 text-red-600 dark:text-red-400"}`}>
          {net >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          Net: {net >= 0 ? "+" : ""}${net.toFixed(2)} for this league
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <Button variant="outline" className="flex-1" onClick={onCancel} data-testid="button-cancel-entry">Cancel</Button>
        <Button className="flex-1" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !form.leagueName} data-testid="button-save-entry">
          {saveMutation.isPending ? "Saving…" : initial?.id ? "Update" : "Add League"}
        </Button>
      </div>
    </div>
  );
}

// ── Share Card Preview ──────────────────────────────────────────────────────
function ShareCardModal({
  open,
  onClose,
  displayName,
  year,
  entries,
  shareToken,
}: {
  open: boolean;
  onClose: () => void;
  displayName: string;
  year: number;
  entries: Entry[];
  shareToken?: string;
}) {
  const { toast } = useToast();
  const { net, totalDues, totalWins, leagues } = yearSummary(entries, year);
  const isProfit = net >= 0;

  const download = useCallback(() => {
    try {
      const url = generateCardDataUrl(displayName, year, leagues, totalDues, totalWins, net);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leaguepay-${year}-recap.png`;
      a.click();
      toast({ title: "Card downloaded!", description: "Ready to share on socials." });
    } catch {
      toast({ title: "Error", description: "Could not generate card", variant: "destructive" });
    }
  }, [displayName, year, leagues, totalDues, totalWins, net, toast]);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl" data-testid="dialog-share-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Stars className="w-5 h-5 text-primary" />
            {year} Season Recap Card
          </DialogTitle>
        </DialogHeader>

        {/* Card Preview */}
        <div className="rounded-xl overflow-hidden border border-border shadow-lg" data-testid="share-card-preview">
          <div
            className="relative p-8 text-white"
            style={{ background: "linear-gradient(135deg, #0d1117 0%, #0f1f14 100%)", minHeight: 300 }}
          >
            {/* Grid overlay */}
            <div className="absolute inset-0 opacity-5" style={{ backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 39px,rgba(255,255,255,.5) 40px),repeating-linear-gradient(90deg,transparent,transparent 39px,rgba(255,255,255,.5) 40px)" }} />
            <div className="relative z-10 space-y-5">
              {/* Pill */}
              <div className="inline-flex items-center gap-1.5 bg-green-500/15 border border-green-500/30 text-green-400 text-xs font-bold tracking-widest px-3 py-1 rounded-full">
                <Flame className="w-3 h-3" />
                {year} FANTASY SEASON RECAP
              </div>
              {/* Name */}
              <div>
                <h2 className="text-4xl font-bold">{displayName}</h2>
                <p className="text-white/50 mt-1">{leagues} league{leagues !== 1 ? "s" : ""} tracked</p>
              </div>
              {/* Divider */}
              <div className="h-px bg-white/10" />
              {/* Stats */}
              <div className="grid grid-cols-3 gap-6">
                {[
                  { label: "DUES PAID", val: `$${fmt(totalDues)}`, color: "text-red-400" },
                  { label: "WINNINGS", val: `$${fmt(totalWins)}`, color: "text-green-400" },
                  { label: "NET P&L", val: `${net >= 0 ? "+" : ""}$${fmt(net)}`, color: isProfit ? "text-green-400" : "text-red-400" },
                ].map((s) => (
                  <div key={s.label}>
                    <p className="text-white/40 text-[10px] font-bold tracking-widest">{s.label}</p>
                    <p className={`text-2xl font-bold mt-1 ${s.color}`}>{s.val}</p>
                  </div>
                ))}
              </div>
              {/* Badge */}
              <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold ${isProfit ? "bg-green-500/20 text-green-400 border border-green-500/30" : "bg-red-500/20 text-red-400 border border-red-500/30"}`}>
                {isProfit ? <Trophy className="w-4 h-4" /> : <BarChart3 className="w-4 h-4" />}
                {isProfit ? `Up ${fmtShort(net)} this season` : `Down ${fmtShort(Math.abs(net))} this season`}
              </div>
              {/* Footer */}
              <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                <span className="text-green-400 font-bold text-sm">LeaguePay</span>
                <span className="text-white/30 text-xs">• leaguepay.replit.app/year-in-review</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Button className="flex-1 gap-2" onClick={download} data-testid="button-download-card">
            <Download className="w-4 h-4" />
            Download PNG
          </Button>
          {shareToken && (() => {
            const profileUrl = `${window.location.origin}/year-in-review/share/${shareToken}`;
            const tweetText = net >= 0
              ? `I finished ${year} fantasy season up $${fmt(net)} across ${leagues} league${leagues !== 1 ? "s" : ""}! 🏆 Track your fantasy P&L with @LeaguePay:`
              : `I survived ${year} fantasy season — only down $${fmt(Math.abs(net))} across ${leagues} league${leagues !== 1 ? "s" : ""}. There's always next year 😅 Track yours:`;
            const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(profileUrl)}`;
            return (
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => window.open(tweetUrl, "_blank", "noopener,noreferrer")}
                data-testid="button-share-twitter"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.259 5.631 5.905-5.631Zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                Share on X
              </Button>
            );
          })()}
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Year Summary Card ───────────────────────────────────────────────────────
function YearCard({
  year,
  entries,
  profileId,
  displayName,
  onShare,
}: {
  year: number;
  entries: Entry[];
  profileId: string;
  displayName: string;
  onShare: (year: number) => void;
}) {
  const { toast } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { ys, totalDues, totalWins, net, leagues } = yearSummary(entries, year);
  const isProfit = net >= 0;

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await apiRequest("DELETE", `/api/fantasy-stats/entries/${id}`); },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/entries"] }); toast({ title: "Entry removed" }); },
  });

  const roi = totalDues > 0 ? ((totalWins - totalDues) / totalDues) * 100 : null;

  return (
    <Card className="overflow-hidden" data-testid={`card-year-${year}`}>
      <div className={`h-1 w-full ${isProfit ? "bg-gradient-to-r from-green-500 to-emerald-400" : "bg-gradient-to-r from-red-500 to-rose-400"}`} />
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isProfit ? "bg-green-500/10" : "bg-red-500/10"}`}>
              {isProfit ? <TrendingUp className="w-5 h-5 text-green-500" /> : <TrendingDown className="w-5 h-5 text-red-500" />}
            </div>
            <div>
              <CardTitle className="text-xl">{year} Season</CardTitle>
              <p className="text-xs text-muted-foreground">{leagues} league{leagues !== 1 ? "s" : ""}</p>
            </div>
          </div>
          <div className="text-right">
            <p className={`text-2xl font-bold ${isProfit ? "text-green-500" : "text-red-500"}`}>
              {net >= 0 ? "+" : ""}${fmt(net)}
            </p>
            <p className="text-xs text-muted-foreground">Net P&L</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stats bar */}
        <div className="grid grid-cols-3 gap-3 p-3 bg-muted/40 rounded-lg">
          <div className="text-center">
            <p className="text-xs text-muted-foreground">Dues Paid</p>
            <p className="font-semibold text-red-500">${fmt(totalDues)}</p>
          </div>
          <div className="text-center border-x border-border">
            <p className="text-xs text-muted-foreground">Winnings</p>
            <p className="font-semibold text-green-500">${fmt(totalWins)}</p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground">ROI</p>
            <p className={`font-semibold ${roi !== null && roi >= 0 ? "text-green-500" : "text-red-500"}`}>
              {roi !== null ? `${roi >= 0 ? "+" : ""}${roi.toFixed(0)}%` : "—"}
            </p>
          </div>
        </div>

        {/* League rows */}
        <div className="space-y-2">
          {ys.map((e) => (
            editingId === e.id ? (
              <div key={e.id} className="border border-border rounded-lg p-4">
                <EntryForm
                  profileId={profileId}
                  initial={e}
                  onSave={() => setEditingId(null)}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            ) : (
              <div key={e.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors group" data-testid={`entry-row-${e.id}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Trophy className="w-4 h-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{e.leagueName}</p>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs text-muted-foreground">{e.platform}</p>
                      {e.source === "leaguepay" && (
                        <span className="text-[10px] font-medium text-primary border border-primary/30 bg-primary/5 rounded-full px-1.5 py-0.5 leading-none inline-flex items-center gap-0.5" data-testid={`badge-synced-${e.id}`} title="Backed by real LeaguePay payment records">
                          <ShieldCheck className="w-2.5 h-2.5" /> Verified
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs text-muted-foreground">Dues / Won</p>
                    <p className="text-sm"><span className="text-red-500">${fmt(e.duesPaid)}</span> / <span className="text-green-500">${fmt(e.winnings)}</span></p>
                  </div>
                  <div className={`text-right min-w-[70px]`}>
                    <p className={`font-semibold text-sm ${e.winnings - e.duesPaid >= 0 ? "text-green-500" : "text-red-500"}`}>
                      {e.winnings - e.duesPaid >= 0 ? "+" : ""}${fmt(e.winnings - e.duesPaid)}
                    </p>
                  </div>
                  {e.source !== "leaguepay" && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(e.id)} data-testid={`button-edit-entry-${e.id}`}><Pencil className="w-3 h-3" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteMutation.mutate(e.id)} data-testid={`button-delete-entry-${e.id}`}><Trash2 className="w-3 h-3" /></Button>
                    </div>
                  )}
                </div>
              </div>
            )
          ))}
        </div>

        {adding ? (
          <div className="border border-border rounded-lg p-4">
            <EntryForm profileId={profileId} onSave={() => setAdding(false)} onCancel={() => setAdding(false)} />
          </div>
        ) : (
          <Button variant="outline" size="sm" className="w-full gap-2" onClick={() => setAdding(true)} data-testid={`button-add-league-${year}`}>
            <Plus className="w-4 h-4" />
            Add League to {year}
          </Button>
        )}

        <Button className="w-full gap-2" variant="outline" onClick={() => onShare(year)} data-testid={`button-share-year-${year}`}>
          <Share2 className="w-4 h-4" />
          Generate {year} Share Card
        </Button>
      </CardContent>
    </Card>
  );
}

// ── Guest Setup ─────────────────────────────────────────────────────────────
function GuestSetup({ onCreate }: { onCreate: (profile: Profile) => void }) {
  const [name, setName] = useState("");
  const { toast } = useToast();
  const create = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/fantasy-stats/profile/guest", { displayName: name.trim() });
      return res.json();
    },
    onSuccess: (data: Profile) => {
      localStorage.setItem("fantasy_profile_token", data.shareToken);
      localStorage.setItem("fantasy_profile_id", data.id);
      onCreate(data);
    },
    onError: () => toast({ title: "Error", description: "Could not create profile", variant: "destructive" }),
  });

  return (
    <Card className="max-w-md mx-auto" data-testid="card-guest-setup">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Star className="w-5 h-5 text-primary" />
          Get Started — It's Free
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Enter your name or a display handle. No account required.</p>
        <div className="space-y-1">
          <Label>Your Name / Handle</Label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. CommishDave or @fantasyking"
            onKeyDown={(e) => e.key === "Enter" && name.trim() && create.mutate()}
            data-testid="input-guest-name"
          />
        </div>
        <Button className="w-full" onClick={() => create.mutate()} disabled={!name.trim() || create.isPending} data-testid="button-start-tracking">
          {create.isPending ? "Creating…" : "Start Tracking"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link href="/auth" className="text-primary underline-offset-4 hover:underline">Sign in</Link>
          {" "}to sync with your LeaguePay data.
        </p>
      </CardContent>
    </Card>
  );
}

// ── Public Shared View ──────────────────────────────────────────────────────
function SharedView({ token }: { token: string }) {
  const { toast } = useToast();
  const [shareYear, setShareYear] = useState<number | null>(null);
  const { data, isLoading, isError } = useQuery<{ profile: Profile; entries: Entry[] }>({
    queryKey: ["/api/fantasy-stats/share", token],
    queryFn: async () => {
      const res = await fetch(`/api/fantasy-stats/share/${token}`);
      if (!res.ok) throw new Error("Not found");
      return res.json();
    },
  });

  if (isLoading) return <div className="flex items-center justify-center min-h-screen"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  if (isError || !data) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-3 text-center px-4">
      <AlertCircle className="w-12 h-12 text-muted-foreground" />
      <h2 className="text-xl font-semibold">Profile not found</h2>
      <p className="text-muted-foreground text-sm">This share link may be invalid or expired.</p>
      <Button asChild><Link href="/year-in-review">Create yours</Link></Button>
    </div>
  );

  const { profile, entries } = data;
  const years = Array.from(new Set(entries.map((e) => e.year))).sort((a, b) => b - a);
  const totalDuesAll = entries.reduce((s, e) => s + e.duesPaid, 0);
  const totalWinsAll = entries.reduce((s, e) => s + e.winnings, 0);
  const netAll = totalWinsAll - totalDuesAll;

  return (
    <div className="min-h-screen bg-background">
      {/* Share View Banner */}
      <div className="bg-primary/10 border-b border-primary/20 text-primary text-sm py-2.5 px-4" data-testid="banner-share-view">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <span className="font-medium">You're viewing <span className="font-bold">{profile.displayName}</span>'s fantasy recap</span>
          <Button size="sm" variant="outline" className="border-primary/40 text-primary hover:bg-primary/10 h-7 px-3 text-xs gap-1.5" data-testid="button-track-your-own" asChild><Link href="/year-in-review">
              <TrendingUp className="w-3 h-3" />
              Track your own
          </Link></Button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="border-b border-border/60 bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="breadcrumb-shared-view">
          <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors" data-testid="breadcrumb-home-shared">
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link href="/year-in-review" className="hover:text-foreground transition-colors" data-testid="breadcrumb-profit-tracker-shared">Profit Tracker</Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-foreground font-medium" data-testid="breadcrumb-shared-profile">Shared Profile</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary text-xs font-medium px-3 py-1 rounded-full border border-primary/20">
            <Share2 className="w-3 h-3" /> Shared Fantasy Profit Profile
          </div>
          <h1 className="text-3xl font-bold">{profile.displayName}</h1>
          <p className="text-muted-foreground">{entries.length} leagues tracked across {years.length} season{years.length !== 1 ? "s" : ""}</p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Total Dues", val: `$${fmt(totalDuesAll)}`, color: "text-red-500" },
            { label: "Total Won", val: `$${fmt(totalWinsAll)}`, color: "text-green-500" },
            { label: "All-Time P&L", val: `${netAll >= 0 ? "+" : ""}$${fmt(netAll)}`, color: netAll >= 0 ? "text-green-500" : "text-red-500" },
          ].map((s) => (
            <Card key={s.label} className="text-center">
              <CardContent className="pt-4 pb-3">
                <p className={`text-xl font-bold ${s.color}`}>{s.val}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {(() => {
          // Verified Ledger — totals backed by real LeaguePay payment records (source "leaguepay"),
          // not self-reported. This is the trust signal that makes the profit tracker a credible
          // financial record rather than a brag sheet.
          const verified = entries.filter((e) => e.source === "leaguepay");
          if (verified.length === 0) return null;
          const vWon = verified.reduce((s, e) => s + e.winnings, 0);
          const vDues = verified.reduce((s, e) => s + e.duesPaid, 0);
          return (
            <Card className="border-primary/30 bg-primary/5" data-testid="card-verified-ledger">
              <CardContent className="py-4">
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  <span className="font-semibold text-sm">Verified Ledger</span>
                  <span className="text-xs text-muted-foreground">· {verified.length} league{verified.length !== 1 ? "s" : ""} settled on LeaguePay</span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div><p className="text-lg font-bold text-green-500">${fmt(vWon)}</p><p className="text-xs text-muted-foreground">Verified winnings</p></div>
                  <div className="border-x border-border"><p className="text-lg font-bold text-red-500">${fmt(vDues)}</p><p className="text-xs text-muted-foreground">Verified dues</p></div>
                  <div><p className={`text-lg font-bold ${vWon - vDues >= 0 ? "text-green-500" : "text-red-500"}`}>{vWon - vDues >= 0 ? "+" : ""}${fmt(vWon - vDues)}</p><p className="text-xs text-muted-foreground">Verified net</p></div>
                </div>
              </CardContent>
            </Card>
          );
        })()}

        {years.map((y) => {
          const { ys, totalDues, totalWins, net, leagues } = yearSummary(entries, y);
          const isProfit = net >= 0;
          return (
            <Card key={y} data-testid={`shared-year-${y}`}>
              <div className={`h-1 ${isProfit ? "bg-green-500" : "bg-red-500"}`} />
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg">{y} Season</CardTitle>
                    <p className="text-xs text-muted-foreground">{leagues} league{leagues !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-bold ${isProfit ? "text-green-500" : "text-red-500"}`}>{net >= 0 ? "+" : ""}${fmt(net)}</p>
                    <Button size="sm" variant="outline" className="mt-1 gap-1 text-xs h-7" onClick={() => setShareYear(y)}><Share2 className="w-3 h-3" />Card</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {ys.map((e) => (
                    <div key={e.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/30">
                      <div>
                        <p className="font-medium text-sm">{e.leagueName}</p>
                        <p className="text-xs text-muted-foreground">{e.platform}</p>
                      </div>
                      <p className={`font-semibold text-sm ${e.winnings - e.duesPaid >= 0 ? "text-green-500" : "text-red-500"}`}>
                        {e.winnings - e.duesPaid >= 0 ? "+" : ""}${fmt(e.winnings - e.duesPaid)}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}

        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-6 text-center space-y-3">
            <p className="text-lg font-bold">Is your league up or down?</p>
            <p className="text-sm text-muted-foreground">
              Track your own fantasy P&amp;L free — no account needed. Run dues + payouts through LeaguePay and your ledger becomes <span className="text-primary font-medium">verified</span> automatically.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <Button className="gap-2" asChild><Link href="/year-in-review">Track My Finances Free <ChevronRight className="w-4 h-4" /></Link></Button>
              <Button variant="outline" className="gap-2" asChild><Link href="/auth?mode=register">Collect League Dues <ArrowUpRight className="w-4 h-4" /></Link></Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {shareYear !== null && (
        <ShareCardModal open={true} onClose={() => setShareYear(null)} displayName={profile.displayName} year={shareYear} entries={entries} shareToken={profile.shareToken} />
      )}
    </div>
  );
}

// ── Dynasty Investment Form ──────────────────────────────────────────────────
function DynastyInvestmentForm({
  profileId,
  initial,
  onSave,
  onCancel,
}: {
  profileId: string;
  initial?: DynastyInvestment;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const isEdit = !!initial;

  const [form, setForm] = useState({
    leagueName: initial?.leagueName ?? "",
    platform: initial?.platform ?? "Sleeper",
    yearJoined: String(initial?.yearJoined ?? CURRENT_YEAR),
    entryFee: initial ? String(initial.entryFeeCents / 100) : "",
    annualDues: initial ? String(initial.annualDuesCents / 100) : "",
    yearsHeld: String(initial?.yearsHeld ?? 1),
    salePrice: initial?.salePriceCents ? String(initial.salePriceCents / 100) : "",
    estCurrentValue: initial?.estCurrentValueCents ? String(initial.estCurrentValueCents / 100) : "",
    status: initial?.status ?? "active",
    notes: initial?.notes ?? "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        profileId,
        leagueName: form.leagueName.trim(),
        platform: form.platform,
        yearJoined: Number(form.yearJoined),
        entryFee: parseFloat(form.entryFee) || 0,
        annualDues: parseFloat(form.annualDues) || 0,
        yearsHeld: Number(form.yearsHeld) || 1,
        salePrice: form.salePrice !== "" ? parseFloat(form.salePrice) : null,
        estCurrentValue: form.estCurrentValue !== "" ? parseFloat(form.estCurrentValue) : null,
        status: form.status,
        notes: form.notes.trim() || null,
      };
      if (isEdit) {
        await apiRequest("PATCH", `/api/fantasy-stats/dynasty/${initial!.id}`, payload);
      } else {
        await apiRequest("POST", "/api/fantasy-stats/dynasty", payload);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/dynasty"] });
      toast({ title: isEdit ? "Investment updated" : "Investment added" });
      onSave();
    },
    onError: () => toast({ title: "Error", description: "Could not save investment", variant: "destructive" }),
  });

  const canSubmit = form.leagueName.trim() && form.yearJoined;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 space-y-1">
          <Label>League / Team Name</Label>
          <Input value={form.leagueName} onChange={set("leagueName")} placeholder="e.g. Dynasty Kings (Team Name)" data-testid="input-dynasty-league-name" />
        </div>
        <div className="space-y-1">
          <Label>Platform</Label>
          <Select value={form.platform} onValueChange={(v) => setForm((f) => ({ ...f, platform: v }))}>
            <SelectTrigger data-testid="select-dynasty-platform"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Year Joined</Label>
          <Select value={form.yearJoined} onValueChange={(v) => setForm((f) => ({ ...f, yearJoined: v }))}>
            <SelectTrigger data-testid="select-dynasty-year"><SelectValue /></SelectTrigger>
            <SelectContent>
              {YEARS.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Entry / Purchase Cost ($)</Label>
          <Input type="number" min="0" step="0.01" value={form.entryFee} onChange={set("entryFee")} placeholder="0.00" data-testid="input-dynasty-entry-fee" />
          <p className="text-xs text-muted-foreground">What you paid to acquire this team</p>
        </div>
        <div className="space-y-1">
          <Label>Annual Dues ($/yr)</Label>
          <Input type="number" min="0" step="0.01" value={form.annualDues} onChange={set("annualDues")} placeholder="0.00" data-testid="input-dynasty-annual-dues" />
        </div>
        <div className="space-y-1">
          <Label>Years Held</Label>
          <Input type="number" min="1" step="1" value={form.yearsHeld} onChange={set("yearsHeld")} placeholder="1" data-testid="input-dynasty-years-held" />
          <p className="text-xs text-muted-foreground">Total seasons you've paid dues</p>
        </div>
        <div className="space-y-1">
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
            <SelectTrigger data-testid="select-dynasty-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active (still holding)</SelectItem>
              <SelectItem value="sold">Sold</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {form.status === "sold" ? (
          <div className="space-y-1">
            <Label>Sale Price ($)</Label>
            <Input type="number" min="0" step="0.01" value={form.salePrice} onChange={set("salePrice")} placeholder="0.00" data-testid="input-dynasty-sale-price" />
          </div>
        ) : (
          <div className="space-y-1">
            <Label>Est. Current Value ($) <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input type="number" min="0" step="0.01" value={form.estCurrentValue} onChange={set("estCurrentValue")} placeholder="0.00" data-testid="input-dynasty-est-value" />
          </div>
        )}
        <div className="sm:col-span-2 space-y-1">
          <Label>Notes <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <Textarea value={form.notes} onChange={set("notes")} placeholder="e.g. Bought from founding owner, strong young core..." rows={2} data-testid="input-dynasty-notes" />
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => mutation.mutate()} disabled={!canSubmit || mutation.isPending} className="flex-1" data-testid="button-save-dynasty-investment">
          {mutation.isPending ? "Saving…" : isEdit ? "Update Investment" : "Add Investment"}
        </Button>
        <Button variant="outline" onClick={onCancel} data-testid="button-cancel-dynasty-investment">Cancel</Button>
      </div>
    </div>
  );
}

// ── Dynasty P&L Tab ──────────────────────────────────────────────────────────
function DynastyTab({ profileId }: { profileId: string }) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: investments = [], isLoading } = useQuery<DynastyInvestment[]>({
    queryKey: ["/api/fantasy-stats/dynasty", profileId],
    queryFn: async () => {
      const res = await fetch(`/api/fantasy-stats/dynasty?profileId=${encodeURIComponent(profileId)}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!profileId,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await apiRequest("DELETE", `/api/fantasy-stats/dynasty/${id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/dynasty"] });
      toast({ title: "Investment removed" });
    },
  });

  const markStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await apiRequest("PATCH", `/api/fantasy-stats/dynasty/${id}`, { status });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/dynasty"] }),
  });

  // Calculate summary stats
  const totalInvestedCents = investments.reduce((s, inv) => {
    return s + inv.entryFeeCents + (inv.annualDuesCents * inv.yearsHeld);
  }, 0);

  const sold = investments.filter((inv) => inv.status === "sold");
  const active = investments.filter((inv) => inv.status === "active");

  const realizedPnl = sold.reduce((s, inv) => {
    const cost = inv.entryFeeCents + inv.annualDuesCents * inv.yearsHeld;
    const revenue = inv.salePriceCents ?? 0;
    return s + (revenue - cost);
  }, 0);

  const paperGains = active
    .filter((inv) => inv.estCurrentValueCents != null)
    .reduce((s, inv) => {
      const cost = inv.entryFeeCents + inv.annualDuesCents * inv.yearsHeld;
      return s + ((inv.estCurrentValueCents ?? 0) - cost);
    }, 0);

  const overallRoi = totalInvestedCents > 0
    ? ((realizedPnl + paperGains) / totalInvestedCents) * 100
    : null;

  return (
    <div className="space-y-6">
      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          {
            label: "Total Invested",
            val: `$${fmt(totalInvestedCents)}`,
            icon: <Wallet className="w-5 h-5" />,
            color: "text-primary",
          },
          {
            label: "Realized P&L",
            val: `${realizedPnl >= 0 ? "+" : ""}$${fmt(realizedPnl)}`,
            icon: realizedPnl >= 0 ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />,
            color: realizedPnl >= 0 ? "text-green-500" : "text-red-500",
          },
          {
            label: "Paper Gains",
            val: active.filter(i => i.estCurrentValueCents != null).length > 0
              ? `${paperGains >= 0 ? "+" : ""}$${fmt(paperGains)}`
              : "—",
            icon: <TrendingUp className="w-5 h-5" />,
            color: paperGains >= 0 ? "text-emerald-500" : "text-orange-500",
          },
          {
            label: "Overall ROI",
            val: overallRoi !== null ? `${overallRoi >= 0 ? "+" : ""}${overallRoi.toFixed(0)}%` : "—",
            icon: <BarChart3 className="w-5 h-5" />,
            color: overallRoi !== null && overallRoi >= 0 ? "text-green-500" : "text-red-500",
          },
        ].map((s) => (
          <Card key={s.label} className="text-center" data-testid={`dynasty-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
            <CardContent className="pt-5 pb-4 space-y-1">
              <div className={`mx-auto w-10 h-10 rounded-full bg-muted flex items-center justify-center ${s.color}`}>{s.icon}</div>
              <p className={`text-xl font-bold ${s.color}`}>{s.val}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Investment cards */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <div key={i} className="h-36 rounded-xl bg-muted animate-pulse" />)}
        </div>
      ) : investments.length === 0 && !adding ? (
        <Card className="border-dashed" data-testid="dynasty-empty-state">
          <CardContent className="py-14 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <Building2 className="w-8 h-8 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-lg">Track your dynasty investments</p>
              <p className="text-muted-foreground text-sm mt-1">Log every team you've bought, held, and sold — see your true dynasty P&L.</p>
            </div>
            <Button className="gap-2" onClick={() => setAdding(true)} data-testid="button-add-first-dynasty">
              <Plus className="w-4 h-4" />
              Add First Investment
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {investments.map((inv) => {
            const totalCost = inv.entryFeeCents + inv.annualDuesCents * inv.yearsHeld;
            const revenue = inv.status === "sold" ? (inv.salePriceCents ?? 0) : (inv.estCurrentValueCents ?? null);
            const netPnl = revenue !== null ? revenue - totalCost : null;
            const roi = netPnl !== null && totalCost > 0 ? (netPnl / totalCost) * 100 : null;
            const isProfit = netPnl !== null && netPnl >= 0;

            if (editingId === inv.id) {
              return (
                <Card key={inv.id}>
                  <CardHeader><CardTitle className="text-base">Edit Investment</CardTitle></CardHeader>
                  <CardContent>
                    <DynastyInvestmentForm
                      profileId={profileId}
                      initial={inv}
                      onSave={() => setEditingId(null)}
                      onCancel={() => setEditingId(null)}
                    />
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card key={inv.id} className="overflow-hidden" data-testid={`dynasty-card-${inv.id}`}>
                <div className={`h-1 w-full ${inv.status === "sold" ? (isProfit ? "bg-gradient-to-r from-green-500 to-emerald-400" : "bg-gradient-to-r from-red-500 to-rose-400") : "bg-gradient-to-r from-primary to-emerald-500"}`} />
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    {/* Left: identity */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${inv.status === "sold" ? "bg-muted" : "bg-primary/10"}`}>
                        <Building2 className={`w-5 h-5 ${inv.status === "sold" ? "text-muted-foreground" : "text-primary"}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold truncate">{inv.leagueName}</p>
                          <Badge variant={inv.status === "sold" ? "secondary" : "default"} className="text-[10px] px-1.5 py-0 h-5" data-testid={`badge-dynasty-status-${inv.id}`}>
                            {inv.status === "sold" ? "Sold" : "Active"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{inv.platform} · Joined {inv.yearJoined} · {inv.yearsHeld} yr{inv.yearsHeld !== 1 ? "s" : ""} held</p>
                      </div>
                    </div>

                    {/* Right: net P&L */}
                    <div className="text-right flex-shrink-0">
                      {netPnl !== null ? (
                        <>
                          <p className={`text-xl font-bold ${isProfit ? "text-green-500" : "text-red-500"}`} data-testid={`dynasty-pnl-${inv.id}`}>
                            {netPnl >= 0 ? "+" : ""}${fmt(netPnl)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {inv.status === "sold" ? "Realized P&L" : "Paper Gain/Loss"}
                            {roi !== null && ` · ${roi >= 0 ? "+" : ""}${roi.toFixed(0)}% ROI`}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground italic">No value set</p>
                      )}
                    </div>
                  </div>

                  {/* Cost breakdown */}
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-muted/40 rounded-lg text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Entry Cost</p>
                      <p className="font-medium text-red-500">${fmt(inv.entryFeeCents)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Annual Dues</p>
                      <p className="font-medium text-red-500">${fmt(inv.annualDuesCents)}/yr × {inv.yearsHeld}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total Invested</p>
                      <p className="font-semibold">${fmt(totalCost)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{inv.status === "sold" ? "Sale Price" : "Est. Value"}</p>
                      <p className="font-semibold text-green-500">
                        {revenue !== null ? `$${fmt(revenue)}` : <span className="text-muted-foreground italic text-xs">Not set</span>}
                      </p>
                    </div>
                  </div>

                  {inv.notes && (
                    <p className="mt-3 text-xs text-muted-foreground italic border-l-2 border-border pl-2">{inv.notes}</p>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex items-center gap-2 flex-wrap">
                    <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={() => setEditingId(inv.id)} data-testid={`button-edit-dynasty-${inv.id}`}>
                      <Pencil className="w-3 h-3" /> Edit
                    </Button>
                    {inv.status === "active" ? (
                      <Button
                        size="sm" variant="outline"
                        className="gap-1.5 h-7 text-xs text-green-600 border-green-600/30 hover:bg-green-50 dark:hover:bg-green-950"
                        onClick={() => markStatusMutation.mutate({ id: inv.id, status: "sold" })}
                        data-testid={`button-mark-sold-${inv.id}`}
                      >
                        <Banknote className="w-3 h-3" /> Mark as Sold
                      </Button>
                    ) : (
                      <Button
                        size="sm" variant="outline"
                        className="gap-1.5 h-7 text-xs"
                        onClick={() => markStatusMutation.mutate({ id: inv.id, status: "active" })}
                        data-testid={`button-mark-active-${inv.id}`}
                      >
                        <Building2 className="w-3 h-3" /> Mark Active
                      </Button>
                    )}
                    <Button
                      size="sm" variant="ghost"
                      className="gap-1.5 h-7 text-xs text-destructive hover:text-destructive ml-auto"
                      onClick={() => deleteMutation.mutate(inv.id)}
                      disabled={deleteMutation.isPending}
                      data-testid={`button-delete-dynasty-${inv.id}`}
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add form */}
      {adding ? (
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Building2 className="w-4 h-4 text-primary" />Add Dynasty Investment</CardTitle></CardHeader>
          <CardContent>
            <DynastyInvestmentForm profileId={profileId} onSave={() => setAdding(false)} onCancel={() => setAdding(false)} />
          </CardContent>
        </Card>
      ) : investments.length > 0 && (
        <Button variant="outline" className="w-full gap-2 border-dashed" onClick={() => setAdding(true)} data-testid="button-add-dynasty-investment">
          <Plus className="w-4 h-4" />
          Add Dynasty Investment
        </Button>
      )}

      {/* Explainer for guests */}
      <Card className="border-primary/10 bg-muted/30">
        <CardContent className="py-4 flex gap-3 items-start">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            <Banknote className="w-4 h-4 text-primary" />
          </div>
          <div className="text-sm space-y-0.5">
            <p className="font-medium">How dynasty P&L works</p>
            <p className="text-muted-foreground text-xs">
              <strong>Total Invested</strong> = Entry/purchase cost + (Annual dues × Years held). <strong>Realized P&L</strong> applies to sold teams only. <strong>Paper Gains</strong> use your estimated current value for teams you still own.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────
export default function YearInReview() {
  const [isShareRoute, shareParams] = useRoute("/year-in-review/share/:token");

  usePageMeta({
    title: "Fantasy Profit Tracker | LeaguePay",
    description: "Track all your fantasy sports dues and winnings across every league and year. Generate a shareable season recap card.",
  });

  if (isShareRoute && shareParams?.token) {
    return <SharedView token={shareParams.token} />;
  }

  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [shareYear, setShareYear] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState(String(CURRENT_YEAR));
  const [guestProfile, setGuestProfile] = useState<Profile | null>(() => {
    const token = localStorage.getItem("fantasy_profile_token");
    const id = localStorage.getItem("fantasy_profile_id");
    if (token && id) return { id, shareToken: token, displayName: "" };
    return null;
  });
  const [copied, setCopied] = useState(false);
  const [addingYear, setAddingYear] = useState(false);
  const [trackerTab, setTrackerTab] = useState<"season" | "dynasty">("season");

  // For logged-in users: get/create profile via POST
  const profileMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/fantasy-stats/profile", {});
      return res.json();
    },
  });

  const { data: authProfile } = useQuery<Profile>({
    queryKey: ["/api/fantasy-stats/profile", user?.id],
    queryFn: async () => {
      const res = await profileMutation.mutateAsync();
      return res;
    },
    enabled: !!user,
    staleTime: Infinity,
  });

  const { data: entries = [], isLoading: entriesLoading } = useQuery<Entry[]>({
    queryKey: ["/api/fantasy-stats/entries"],
    enabled: !!user,
  });

  // Guest entries: stored per profileId
  const guestProfileId = guestProfile?.id;
  const { data: guestEntries = [], isLoading: guestEntriesLoading } = useQuery<Entry[]>({
    queryKey: ["/api/fantasy-stats/entries", guestProfileId],
    queryFn: async () => {
      if (!guestProfileId) return [];
      const res = await fetch(`/api/fantasy-stats/share/${guestProfile!.shareToken}`);
      const data = await res.json();
      return data.entries ?? [];
    },
    enabled: !user && !!guestProfileId,
  });

  const profile = user ? authProfile : guestProfile;
  const allEntries = user ? entries : guestEntries;
  const isLoading = user ? entriesLoading : guestEntriesLoading;
  const profileId = profile?.id ?? "";
  const displayName = profile?.displayName ?? "";

  const years = Array.from(new Set(allEntries.map((e) => e.year))).sort((a, b) => b - a);
  const availableYears = YEARS.filter((y) => !years.includes(y));

  const totalDuesAll = allEntries.reduce((s, e) => s + e.duesPaid, 0);
  const totalWinsAll = allEntries.reduce((s, e) => s + e.winnings, 0);
  const netAll = totalWinsAll - totalDuesAll;

  const shareUrl = profile ? `${window.location.origin}/year-in-review/share/${profile.shareToken}` : "";

  const copyShareUrl = () => {
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Link copied!", description: "Share this link for anyone to view your stats." });
    });
  };

  const addEntryForYear = useMutation({
    mutationFn: async (data: { leagueName: string; year: number; platform: string; duesPaid: number; winnings: number }) => {
      await apiRequest("POST", "/api/fantasy-stats/entries", { profileId, ...data });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fantasy-stats/entries"] });
    },
  });

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background">
      {/* Breadcrumbs */}
      <div className="border-b border-border/60 bg-muted/30">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="breadcrumb-profit-tracker">
          <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors" data-testid="breadcrumb-home">
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-foreground font-medium" data-testid="breadcrumb-current">Profit Tracker</span>
        </div>
      </div>

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-background via-primary/5 to-background border-b border-border">
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 39px,currentColor 40px),repeating-linear-gradient(90deg,transparent,transparent 39px,currentColor 40px)" }} />
        <div className="relative max-w-5xl mx-auto px-4 py-16 text-center space-y-5">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary text-sm font-medium px-4 py-1.5 rounded-full" data-testid="badge-free-tool">
            <Stars className="w-4 h-4" />
            Free Tool — No Account Required
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight" data-testid="heading-hero">
            Fantasy Profit Tracker
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Track every dollar you've paid in dues and won across all your fantasy leagues — then download a shareable season recap card to flex on your friends.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-sm text-muted-foreground">
            {[
              { icon: <BarChart3 className="w-4 h-4" />, text: "All platforms" },
              { icon: <TrendingUp className="w-4 h-4" />, text: "Multi-year tracking" },
              { icon: <Share2 className="w-4 h-4" />, text: "Shareable cards" },
              { icon: <Crown className="w-4 h-4" />, text: "ROI calculator" },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-1.5 text-muted-foreground">
                {f.icon} {f.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        {/* No profile yet — guest setup */}
        {!user && !guestProfile && (
          <>
            <GuestSetup onCreate={setGuestProfile} />
            {/* Social proof examples */}
            <div className="grid sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
              {[
                { name: "CommishKing", year: 2024, net: 34500, leagues: 3 },
                { name: "@fantasydave", year: 2024, net: -7500, leagues: 2 },
                { name: "DynastyQueen", year: 2024, net: 120000, leagues: 5 },
              ].map((ex) => (
                <div key={ex.name} className="border border-border rounded-xl p-4 bg-muted/30 text-center space-y-1">
                  <p className="font-semibold text-sm">{ex.name}</p>
                  <p className="text-xs text-muted-foreground">{ex.leagues} leagues • {ex.year}</p>
                  <p className={`font-bold text-lg ${ex.net >= 0 ? "text-green-500" : "text-red-500"}`}>
                    {ex.net >= 0 ? "+" : ""}${fmt(ex.net)}
                  </p>
                </div>
              ))}
              <div className="sm:col-span-3 text-center text-xs text-muted-foreground">Example profiles</div>
            </div>
          </>
        )}

        {/* Profile exists — main dashboard */}
        {(user || guestProfile) && profileId && (
          <>
            {/* All-time summary */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-2xl font-bold" data-testid="text-profile-name">{displayName || "Your Stats"}</h2>
                  <p className="text-muted-foreground text-sm">{allEntries.length} total entries across {years.length} season{years.length !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {user && (
                    <span className="flex items-center gap-1.5 text-xs text-primary border border-primary/30 bg-primary/5 rounded-full px-2.5 py-1" data-testid="badge-leaguepay-sync">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
                      </span>
                      Synced from LeaguePay
                    </span>
                  )}
                  {shareUrl && (
                    <>
                      <button
                        className="flex items-center gap-2 text-sm border border-border rounded-lg px-3 py-1.5 hover:bg-muted transition-colors"
                        onClick={copyShareUrl}
                        data-testid="button-copy-share-link"
                      >
                        {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                        {copied ? "Copied!" : "Copy share link"}
                      </button>
                      <a
                        href={(() => {
                          const allTime = allEntries.reduce(
                            (acc, e) => ({ dues: acc.dues + e.duesPaid, wins: acc.wins + e.winnings }),
                            { dues: 0, wins: 0 }
                          );
                          const net = allTime.wins - allTime.dues;
                          const netStr = net >= 0 ? `+$${net.toFixed(0)}` : `-$${Math.abs(net).toFixed(0)}`;
                          const text = `My fantasy sports P&L: ${netStr} net across ${allEntries.length} league${allEntries.length !== 1 ? "s" : ""}. Check out my year-in-review 👇`;
                          return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
                        })()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-sm border border-border rounded-lg px-3 py-1.5 hover:bg-muted transition-colors"
                        data-testid="button-share-twitter"
                      >
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.261 5.636 5.903-5.636Zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                        Share on X
                      </a>
                    </>
                  )}
                </div>
              </div>

              {/* All-time stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Seasons", val: years.length, icon: <Star className="w-5 h-5" />, color: "text-primary" },
                  { label: "Total Dues", val: `$${fmt(totalDuesAll)}`, icon: <DollarSign className="w-5 h-5" />, color: "text-red-500" },
                  { label: "Total Won", val: `$${fmt(totalWinsAll)}`, icon: <Trophy className="w-5 h-5" />, color: "text-green-500" },
                  {
                    label: "All-Time P&L",
                    val: `${netAll >= 0 ? "+" : ""}$${fmt(netAll)}`,
                    icon: netAll >= 0 ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />,
                    color: netAll >= 0 ? "text-green-500" : "text-red-500",
                  },
                ].map((s) => (
                  <Card key={s.label} className="text-center" data-testid={`stat-${s.label.toLowerCase().replace(/\s+/g,"-")}`}>
                    <CardContent className="pt-5 pb-4 space-y-1">
                      <div className={`mx-auto w-10 h-10 rounded-full bg-muted flex items-center justify-center ${s.color}`}>{s.icon}</div>
                      <p className={`text-xl font-bold ${s.color}`}>{s.val}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* Tab switcher: Season P&L vs Dynasty P&L */}
            <div className="border-b border-border -mx-0">
              <div className="flex gap-1">
                <button
                  className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${trackerTab === "season" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                  onClick={() => setTrackerTab("season")}
                  data-testid="tab-season-pnl"
                >
                  <Trophy className="w-4 h-4" />
                  Season P&L
                </button>
                <button
                  className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${trackerTab === "dynasty" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                  onClick={() => setTrackerTab("dynasty")}
                  data-testid="tab-dynasty-pnl"
                >
                  <Building2 className="w-4 h-4" />
                  Dynasty P&L
                </button>
              </div>
            </div>

            {/* Season P&L tab */}
            {trackerTab === "season" && (
              <>
                {isLoading ? (
                  <div className="space-y-4">
                    {[1, 2].map((i) => <div key={i} className="h-48 rounded-xl bg-muted animate-pulse" />)}
                  </div>
                ) : years.length === 0 ? (
                  <Card className="border-dashed" data-testid="empty-state-entries">
                    <CardContent className="py-14 text-center space-y-4">
                      <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                        <BarChart3 className="w-8 h-8 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold text-lg">Add your first league</p>
                        <p className="text-muted-foreground text-sm mt-1">Track what you paid and what you won to see your true fantasy ROI.</p>
                      </div>
                      <Button className="gap-2" onClick={() => setAddingYear(true)} data-testid="button-add-first-league">
                        <Plus className="w-4 h-4" />
                        Add League
                      </Button>
                      {addingYear && (
                        <div className="border border-border rounded-lg p-4 text-left mt-4 max-w-md mx-auto">
                          <EntryForm profileId={profileId} onSave={() => setAddingYear(false)} onCancel={() => setAddingYear(false)} />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-6">
                    {years.map((y) => (
                      <YearCard
                        key={y}
                        year={y}
                        entries={allEntries}
                        profileId={profileId}
                        displayName={displayName}
                        onShare={(yr) => setShareYear(yr)}
                      />
                    ))}

                    {availableYears.length > 0 && (
                      <div>
                        {!addingYear ? (
                          <Button variant="outline" className="w-full gap-2 border-dashed" onClick={() => setAddingYear(true)} data-testid="button-add-past-year">
                            <Plus className="w-4 h-4" />
                            Add a league from another year
                          </Button>
                        ) : (
                          <Card>
                            <CardHeader><CardTitle className="text-base">Add League Entry</CardTitle></CardHeader>
                            <CardContent>
                              <EntryForm profileId={profileId} onSave={() => setAddingYear(false)} onCancel={() => setAddingYear(false)} />
                            </CardContent>
                          </Card>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Dynasty P&L tab */}
            {trackerTab === "dynasty" && profileId && (
              <DynastyTab profileId={profileId} />
            )}

            {/* LeaguePay upsell for guests */}
            {!user && (
              <Card className="border-primary/20 bg-primary/5" data-testid="card-upsell">
                <CardContent className="py-6 flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Crown className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex-1 text-center sm:text-left">
                    <p className="font-semibold">Want automatic tracking?</p>
                    <p className="text-sm text-muted-foreground mt-0.5">Create a free LeaguePay account to sync your Sleeper leagues, collect dues, and auto-track winnings — no manual entry needed.</p>
                  </div>
                  <Button className="gap-2 flex-shrink-0" data-testid="button-create-account" asChild><Link href="/auth">
                      Get Started Free
                      <ChevronRight className="w-4 h-4" />
                  </Link></Button>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Share card modal */}
      {shareYear !== null && profile && (
        <ShareCardModal
          open={shareYear !== null}
          onClose={() => setShareYear(null)}
          displayName={displayName}
          year={shareYear}
          entries={allEntries}
          shareToken={profile.shareToken}
        />
      )}
    </div>
  );
}
