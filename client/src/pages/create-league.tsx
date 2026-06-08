import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Trophy, ArrowLeft, Loader2, Check, Users, Calendar, Search, Crown, RefreshCw, Star, Award, Medal, Target, ChevronDown, ChevronUp, DollarSign, ArrowRight, Shield, Eye, Info, Copy, ExternalLink, MessageSquare, Share2, Save, FolderOpen, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SiDiscord } from "react-icons/si";
import logoIcon from "@/assets/images/logo-icon.png";
import { Switch } from "@/components/ui/switch";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "wouter";
import { CurrencySelector } from "@/components/currency-selector";
import { StepProgress } from "@/components/step-progress";


const importSchema = z.object({
  sleeperId: z.string().min(1, "League ID is required"),
});

const createSchema = z.object({
  buyIn: z.number().min(1, "Buy-in must be at least $1"),
  payoutMode: z.enum(["percentage", "amount"]),
  payoutFirst: z.number().min(0),
  payoutSecond: z.number().min(0),
  payoutThird: z.number().min(0),
  draftDate: z.string().optional(),
  leagueType: z.enum(["redraft", "dynasty"]),
  currency: z.string().default("USD"),
  description: z.string().optional(),
  foundedYear: z.number().min(1990).max(new Date().getFullYear()).optional(),
  requiredYearsUpfront: z.number().min(1).max(10).optional(),
  rules: z.string().optional(),
  weeklyHighScorerEnabled: z.boolean().optional(),
  weeklyHighScorerAmount: z.number().min(0).optional(),
  mostPointsScoredEnabled: z.boolean().optional(),
  mostPointsScoredAmount: z.number().min(0).optional(),
  bestRecordEnabled: z.boolean().optional(),
  bestRecordAmount: z.number().min(0).optional(),
  toiletBowlWinnerEnabled: z.boolean().optional(),
  toiletBowlWinnerAmount: z.number().min(0).optional(),
  playoffAppearanceEnabled: z.boolean().optional(),
  playoffAppearanceAmount: z.number().min(0).optional(),
  playoffWinEnabled: z.boolean().optional(),
  playoffWinAmount: z.number().min(0).optional(),
  championshipRunnerUpEnabled: z.boolean().optional(),
  championshipRunnerUpAmount: z.number().min(0).optional(),
  isEmpireLeague: z.boolean().optional(),
  empireContributionPercent: z.number().min(10).max(90).optional(),
  empireSunsetYears: z.number().min(5).max(20).optional(),
});

interface SleeperLeague {
  league_id: string;
  name: string;
  avatar: string | null;
  season: string;
  total_rosters: number;
  sport: string;
}

interface SleeperRoster {
  roster_id: number;
  owner_id: string;
}

interface SleeperUser {
  user_id: string;
  display_name: string;
  avatar: string | null;
}

interface PayoutTemplate {
  name: string;
  payoutMode: "percentage" | "amount";
  payoutFirst: number;
  payoutSecond: number;
  payoutThird: number;
  buyIn: number;
}

function loadTemplates(): PayoutTemplate[] {
  try {
    const raw = localStorage.getItem("leaguePayoutTemplates");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveTemplates(templates: PayoutTemplate[]) {
  localStorage.setItem("leaguePayoutTemplates", JSON.stringify(templates));
}

export default function CreateLeague() {
  usePageMeta({ title: "Create League | LeaguePay", description: "Set up your fantasy league on LeaguePay and start collecting dues in minutes." });
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!user) {
      navigate("/auth?returnUrl=/create-league");
    }
  }, [user, navigate]);

  const [step, setStep] = useState<"import" | "configure" | "review">("import");
  const [sleeperData, setSleeperData] = useState<{
    league: SleeperLeague;
    members: Array<{ sleeperId: string; displayName: string; avatarUrl: string | null }>;
  } | null>(null);
  const [advancedPayoutOpen, setAdvancedPayoutOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [createdLeagueId, setCreatedLeagueId] = useState<number | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [saveTemplateDialogOpen, setSaveTemplateDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templates, setTemplates] = useState<PayoutTemplate[]>(loadTemplates);
  const [sleeperIdStatus, setSleeperIdStatus] = useState<"idle" | "checking" | "valid" | "invalid">("idle");

  const importForm = useForm<z.infer<typeof importSchema>>({
    resolver: zodResolver(importSchema),
    defaultValues: { sleeperId: "" },
  });

  const configForm = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      buyIn: 100,
      payoutMode: "percentage",
      payoutFirst: 70,
      payoutSecond: 20,
      payoutThird: 10,
      draftDate: "",
      leagueType: "redraft",
      currency: "USD",
      description: "",
      foundedYear: new Date().getFullYear(),
      requiredYearsUpfront: 1,
      rules: "",
      weeklyHighScorerEnabled: false,
      weeklyHighScorerAmount: 0,
      mostPointsScoredEnabled: false,
      mostPointsScoredAmount: 0,
      bestRecordEnabled: false,
      bestRecordAmount: 0,
      toiletBowlWinnerEnabled: false,
      toiletBowlWinnerAmount: 0,
      playoffAppearanceEnabled: false,
      playoffAppearanceAmount: 0,
      playoffWinEnabled: false,
      playoffWinAmount: 0,
      championshipRunnerUpEnabled: false,
      championshipRunnerUpAmount: 0,
      isEmpireLeague: false,
      empireContributionPercent: 50,
      empireSunsetYears: 10,
    },
  });

  const importFormErrors = importForm.formState.errors;
  const configFormErrors = configForm.formState.errors;

  const focusFirstError = () => {
    requestAnimationFrame(() => {
      const errorEl = document.querySelector('[data-slot="form-message-error"]') || document.querySelector('.text-destructive');
      if (!errorEl) return;
      errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const wrapper = errorEl.closest('[data-slot="form-item"]') || errorEl.parentElement;
      const focusable = wrapper?.querySelector<HTMLElement>('input, textarea, select, [role="combobox"], button[role="combobox"]');
      focusable?.focus({ preventScroll: true });
    });
  };

  useEffect(() => {
    if (Object.keys(importFormErrors).length > 0) focusFirstError();
  }, [importFormErrors]);

  useEffect(() => {
    if (Object.keys(configFormErrors).length > 0) focusFirstError();
  }, [configFormErrors]);

  const watchedSleeperId = importForm.watch("sleeperId");
  useEffect(() => {
    const trimmed = watchedSleeperId?.trim();
    if (!trimmed || trimmed.length < 10) {
      setSleeperIdStatus("idle");
      return;
    }
    setSleeperIdStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/league/${trimmed}`);
        if (res.ok) {
          const data = await res.json();
          setSleeperIdStatus(data && data.league_id ? "valid" : "invalid");
        } else {
          setSleeperIdStatus("invalid");
        }
      } catch {
        setSleeperIdStatus("invalid");
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [watchedSleeperId]);

  const importMutation = useMutation({
    mutationFn: async (data: z.infer<typeof importSchema>) => {
      const res = await apiRequest("POST", "/api/sleeper/import", data);
      return res.json();
    },
    onSuccess: (data) => {
      setSleeperData(data);
      setStep("configure");
    },
    onError: (error: Error) => {
      toast({
        title: "Import Failed",
        description: error.message || "Could not find that league on Sleeper",
        variant: "destructive",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof createSchema>) => {
      if (!sleeperData) throw new Error("No league data");
      
      const payoutStructure = data.payoutMode === "percentage" 
        ? [
            { place: 1, percentage: data.payoutFirst },
            { place: 2, percentage: data.payoutSecond },
            { place: 3, percentage: data.payoutThird },
          ].filter(p => p.percentage && p.percentage > 0)
        : [
            { place: 1, amount: data.payoutFirst },
            { place: 2, amount: data.payoutSecond },
            { place: 3, amount: data.payoutThird },
          ].filter(p => p.amount && p.amount > 0);

      const hasAnyPrize = data.weeklyHighScorerEnabled || data.mostPointsScoredEnabled || 
        data.bestRecordEnabled || data.toiletBowlWinnerEnabled ||
        data.playoffAppearanceEnabled || data.playoffWinEnabled || data.championshipRunnerUpEnabled;
      
      const dynastyPrizes = hasAnyPrize ? {
        weeklyHighScorer: { enabled: data.weeklyHighScorerEnabled || false, amount: data.weeklyHighScorerAmount || 0 },
        mostPointsScored: { enabled: data.mostPointsScoredEnabled || false, amount: data.mostPointsScoredAmount || 0 },
        bestRecord: { enabled: data.bestRecordEnabled || false, amount: data.bestRecordAmount || 0 },
        toiletBowlWinner: { enabled: data.toiletBowlWinnerEnabled || false, amount: data.toiletBowlWinnerAmount || 0 },
        playoffAppearance: { enabled: data.playoffAppearanceEnabled || false, amount: data.playoffAppearanceAmount || 0 },
        playoffWin: { enabled: data.playoffWinEnabled || false, amount: data.playoffWinAmount || 0 },
        championshipRunnerUp: { enabled: data.championshipRunnerUpEnabled || false, amount: data.championshipRunnerUpAmount || 0 },
      } : null;

      const res = await apiRequest("POST", "/api/leagues", {
        sleeperId: sleeperData.league.league_id,
        name: sleeperData.league.name,
        sport: sleeperData.league.sport,
        season: sleeperData.league.season,
        buyIn: data.buyIn,
        payoutMode: data.payoutMode,
        payoutStructure,
        draftDate: data.draftDate || null,
        avatarUrl: sleeperData.league.avatar 
          ? `https://sleepercdn.com/avatars/${sleeperData.league.avatar}`
          : null,
        members: sleeperData.members,
        leagueType: data.leagueType,
        currency: data.currency || "USD",
        foundedYear: data.leagueType === "dynasty" ? (data.foundedYear || new Date().getFullYear()) : null,
        requiredYearsUpfront: data.leagueType === "dynasty" ? (data.requiredYearsUpfront || 1) : 1,
        description: data.leagueType === "dynasty" ? (data.description || null) : null,
        rules: data.rules || null,
        dynastyPrizes,
        isEmpireLeague: data.leagueType === "dynasty" && data.isEmpireLeague,
        empireContributionPercent: data.isEmpireLeague ? (data.empireContributionPercent || 50) : 50,
        empireSunsetYears: data.isEmpireLeague ? (data.empireSunsetYears || 10) : 10,
        empireStartYear: data.isEmpireLeague ? new Date().getFullYear() : null,
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leagues"] });
      setCreatedLeagueId(data.id);
      setShareDialogOpen(true);
    },
    onError: (error: Error) => {
      toast({
        title: "Creation Failed",
        description: error.message || "Could not create the league",
        variant: "destructive",
      });
    },
  });

  const payoutTotal = 
    (configForm.watch("payoutFirst") || 0) + 
    (configForm.watch("payoutSecond") || 0) + 
    (configForm.watch("payoutThird") || 0);
  
  const extraPrizesTotal = 
    (configForm.watch("weeklyHighScorerEnabled") ? (configForm.watch("weeklyHighScorerAmount") || 0) : 0) +
    (configForm.watch("mostPointsScoredEnabled") ? (configForm.watch("mostPointsScoredAmount") || 0) : 0) +
    (configForm.watch("bestRecordEnabled") ? (configForm.watch("bestRecordAmount") || 0) : 0) +
    (configForm.watch("toiletBowlWinnerEnabled") ? (configForm.watch("toiletBowlWinnerAmount") || 0) : 0);

  const getPaymentLink = () => {
    if (!createdLeagueId) return "";
    return `${window.location.origin}/pay/${createdLeagueId}`;
  };

  const getProgressLink = () => {
    if (!createdLeagueId) return "";
    return `${window.location.origin}/leagues/${createdLeagueId}/progress`;
  };

  const getSleeperMessage = () => {
    return `Hey league! Pay your dues here: ${getPaymentLink()}`;
  };

  const getDiscordMessage = () => {
    return `Time to pay up! League dues are live. Pay here: ${getPaymentLink()}`;
  };

  const getGeneralMessage = () => {
    return `League dues are open! Pay securely here: ${getPaymentLink()}`;
  };

  const handleNativeShare = async () => {
    const link = getPaymentLink();
    if (!link) return;
    if (typeof navigator !== "undefined" && (navigator as any).share) {
      try {
        await (navigator as any).share({
          title: "League dues — pay here",
          text: getGeneralMessage(),
          url: link,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall back to copy
      }
    }
    handleCopy(link, "payment-link");
  };

  const getDiscordShareUrl = () => {
    const text = encodeURIComponent(getDiscordMessage());
    return `https://discord.com/channels/@me?content=${text}`;
  };

  const getSmsShareUrl = () => {
    const body = encodeURIComponent(getGeneralMessage());
    return `sms:?&body=${body}`;
  };

  const getEmailShareUrl = () => {
    const subject = encodeURIComponent("League dues — pay here");
    const body = encodeURIComponent(getGeneralMessage());
    return `mailto:?subject=${subject}&body=${body}`;
  };

  const handleCopy = async (text: string, fieldId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldId);
      toast({ title: "Copied!", description: "Text copied to clipboard" });
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast({ title: "Copy failed", description: "Could not copy to clipboard", variant: "destructive" });
    }
  };

  const handleSaveTemplate = () => {
    if (!templateName.trim()) return;
    const newTemplate: PayoutTemplate = {
      name: templateName.trim(),
      payoutMode: configForm.getValues("payoutMode"),
      payoutFirst: configForm.getValues("payoutFirst"),
      payoutSecond: configForm.getValues("payoutSecond"),
      payoutThird: configForm.getValues("payoutThird"),
      buyIn: configForm.getValues("buyIn"),
    };
    const updated = [...templates, newTemplate];
    setTemplates(updated);
    saveTemplates(updated);
    setTemplateName("");
    setSaveTemplateDialogOpen(false);
    toast({ title: "Template Saved", description: `"${newTemplate.name}" has been saved` });
  };

  const handleLoadTemplate = (index: number) => {
    const t = templates[index];
    if (!t) return;
    configForm.setValue("payoutMode", t.payoutMode);
    configForm.setValue("payoutFirst", t.payoutFirst);
    configForm.setValue("payoutSecond", t.payoutSecond);
    configForm.setValue("payoutThird", t.payoutThird);
    configForm.setValue("buyIn", t.buyIn);
    toast({ title: "Template Loaded", description: `"${t.name}" has been applied` });
  };

  const handleDeleteTemplate = (index: number) => {
    const updated = templates.filter((_, i) => i !== index);
    setTemplates(updated);
    saveTemplates(updated);
    toast({ title: "Template Deleted", description: "Template has been removed" });
  };

  const advancedPayoutFields = [
    "weeklyHighScorerEnabled", "weeklyHighScorerAmount",
    "mostPointsScoredEnabled", "mostPointsScoredAmount",
    "bestRecordEnabled", "bestRecordAmount",
    "toiletBowlWinnerEnabled", "toiletBowlWinnerAmount",
    "playoffAppearanceEnabled", "playoffAppearanceAmount",
    "playoffWinEnabled", "playoffWinAmount",
    "championshipRunnerUpEnabled", "championshipRunnerUpAmount",
    "isEmpireLeague", "empireContributionPercent", "empireSunsetYears",
  ] as const;

  const handleConfigFormInvalid = (errors: Record<string, unknown>) => {
    const hasAdvancedError = advancedPayoutFields.some((field) => field in errors);
    if (hasAdvancedError && !advancedPayoutOpen) {
      setAdvancedPayoutOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Dialog open={saveTemplateDialogOpen} onOpenChange={setSaveTemplateDialogOpen}>
        <DialogContent className="sm:max-w-sm" data-testid="dialog-save-template">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Save className="w-5 h-5 text-primary" />
              Save Payout Template
            </DialogTitle>
            <DialogDescription>
              Name this payout configuration to reuse it later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <Input
              placeholder="e.g., Standard 12-Team"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSaveTemplate(); }}
              data-testid="input-template-name"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setSaveTemplateDialogOpen(false); setTemplateName(""); }}
                data-testid="button-cancel-save-template"
              >
                Cancel
              </Button>
              <Button
                className="flex-1 gap-2"
                onClick={handleSaveTemplate}
                disabled={!templateName.trim()}
                data-testid="button-confirm-save-template"
              >
                <Save className="w-4 h-4" />
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={shareDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setShareDialogOpen(false);
        }
      }}>
        <DialogContent className="sm:max-w-lg" data-testid="dialog-share-collect">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="w-5 h-5 text-primary" />
              Share & Collect
            </DialogTitle>
            <DialogDescription>
              Your league has been created! Share the payment link with your members to start collecting dues.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Payment Link</label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={getPaymentLink()}
                  className="flex-1 text-sm"
                  data-testid="input-payment-link"
                />
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => handleCopy(getPaymentLink(), "payment-link")}
                  data-testid="button-copy-payment-link"
                >
                  {copiedField === "payment-link" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium">Pre-Written Messages</label>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MessageSquare className="w-4 h-4" />
                    <span>Sleeper</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy(getSleeperMessage(), "sleeper-message")}
                    className="gap-1.5"
                    data-testid="button-copy-sleeper-message"
                  >
                    {copiedField === "sleeper-message" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </Button>
                </div>
                <p className="text-sm bg-muted rounded-md p-3" data-testid="text-sleeper-message">
                  {getSleeperMessage()}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <SiDiscord className="w-4 h-4" />
                    <span>Discord</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy(getDiscordMessage(), "discord-message")}
                    className="gap-1.5"
                    data-testid="button-copy-discord-message"
                  >
                    {copiedField === "discord-message" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </Button>
                </div>
                <p className="text-sm bg-muted rounded-md p-3" data-testid="text-discord-message">
                  {getDiscordMessage()}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Share2 className="w-4 h-4" />
                    <span>General</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy(getGeneralMessage(), "general-message")}
                    className="gap-1.5"
                    data-testid="button-copy-general-message"
                  >
                    {copiedField === "general-message" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </Button>
                </div>
                <p className="text-sm bg-muted rounded-md p-3" data-testid="text-general-message">
                  {getGeneralMessage()}
                </p>
              </div>
            </div>

            <div className="pt-2 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={handleNativeShare}
                  data-testid="button-native-share"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </Button>
                <a href={getDiscordShareUrl()} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="gap-1.5 w-full" data-testid="button-share-discord">
                    <SiDiscord className="w-3.5 h-3.5" />
                    Discord
                  </Button>
                </a>
                <a href={getSmsShareUrl()}>
                  <Button variant="outline" size="sm" className="gap-1.5 w-full" data-testid="button-share-sms">
                    <MessageSquare className="w-3.5 h-3.5" />
                    SMS
                  </Button>
                </a>
                <a href={getEmailShareUrl()}>
                  <Button variant="outline" size="sm" className="gap-1.5 w-full" data-testid="button-share-email">
                    <ExternalLink className="w-3.5 h-3.5" />
                    Email
                  </Button>
                </a>
              </div>
              <Link href={createdLeagueId ? `/leagues/${createdLeagueId}/progress` : "#"}>
                <Button variant="outline" className="w-full gap-2" data-testid="link-share-progress">
                  <ExternalLink className="w-4 h-4" />
                  View Share Progress Board
                </Button>
              </Link>
              <Button
                className="w-full gap-2"
                onClick={() => {
                  setShareDialogOpen(false);
                  if (createdLeagueId) navigate(`/leagues/${createdLeagueId}?created=true`);
                }}
                data-testid="button-go-to-league"
              >
                <ArrowRight className="w-4 h-4" />
                Go to League Dashboard
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/">
              <div className="flex items-center gap-2 cursor-pointer">
                <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8">
        <Link href="/">
          <Button variant="ghost" className="gap-2 mb-6" data-testid="button-back">
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Button>
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold">Create a League</h1>
          <p className="text-muted-foreground mt-1">
            Import your Sleeper league and start collecting payments
          </p>
        </div>

        <StepProgress
          steps={[
            { id: "import", label: "Step 1 of 3: Import", description: "Connect to Sleeper" },
            { id: "configure", label: "Step 2 of 3: Configure", description: "Set buy-in & payouts" },
            { id: "review", label: "Step 3 of 3: Review", description: "Confirm details" },
          ]}
          currentStep={step === "import" ? 0 : step === "configure" ? 1 : 2}
          className="mb-8"
        />

        {step === "import" ? (
          <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Import from Sleeper</CardTitle>
              <CardDescription>
                Enter your Sleeper league ID to import your league details and members.
                You can find this in your Sleeper app under League Settings.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...importForm}>
                <form onSubmit={importForm.handleSubmit((d) => importMutation.mutate(d))} className="space-y-6">
                  <FormField
                    control={importForm.control}
                    name="sleeperId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sleeper League ID</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input 
                              {...field} 
                              placeholder="e.g., 784462477174874112"
                              className={`pl-10 pr-9 ${sleeperIdStatus === "valid" ? "border-green-500 focus-visible:ring-green-500/30" : sleeperIdStatus === "invalid" ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                              data-testid="input-sleeper-id"
                            />
                            {sleeperIdStatus === "checking" && (
                              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" data-testid="icon-sleeper-id-checking" />
                            )}
                            {sleeperIdStatus === "valid" && (
                              <Check className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" data-testid="icon-sleeper-id-valid" />
                            )}
                            {sleeperIdStatus === "invalid" && (
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-destructive font-bold text-sm leading-none" data-testid="icon-sleeper-id-invalid">✕</span>
                            )}
                          </div>
                        </FormControl>
                        {sleeperIdStatus === "valid" && (
                          <p className="text-xs text-green-600 dark:text-green-400 mt-1" data-testid="text-sleeper-id-valid">League found on Sleeper ✓</p>
                        )}
                        {sleeperIdStatus === "invalid" && (
                          <p className="text-xs text-destructive mt-1" data-testid="text-sleeper-id-invalid">No league found with this ID — double-check and try again.</p>
                        )}
                        <FormDescription>
                          The 18-digit ID found in your Sleeper league URL or settings
                        </FormDescription>
                        <Collapsible data-testid="sleeper-id-help-panel">
                          <CollapsibleTrigger asChild>
                            <button
                              type="button"
                              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
                              data-testid="link-sleeper-id-help"
                            >
                              <Info className="w-3.5 h-3.5" />
                              Where do I find my League ID?
                            </button>
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <div className="mt-2 rounded-md border bg-muted/50 p-3 space-y-2">
                              <ol
                                className="ml-5 space-y-1 text-xs text-muted-foreground list-decimal"
                                data-testid="list-sleeper-id-steps"
                              >
                                <li>Open the <span className="font-medium text-foreground">Sleeper app</span></li>
                                <li>Go to your league</li>
                                <li>Tap the <span className="font-medium text-foreground">league name</span> at the top</li>
                                <li>Tap <span className="font-medium text-foreground">"League Settings"</span></li>
                                <li>Scroll down — your <span className="font-medium text-foreground">League ID</span> is at the bottom</li>
                              </ol>
                              <p className="text-xs text-muted-foreground">
                                It looks like a long number, e.g. <span className="font-mono text-foreground">784462477174874112</span>
                              </p>
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <Button 
                    type="submit" 
                    className="w-full gap-2"
                    disabled={importMutation.isPending || sleeperIdStatus !== "valid"}
                    data-testid="button-import-league"
                  >
                    {importMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        Import League
                      </>
                    )}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          <div className="relative">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <Card className="border-dashed" data-testid="card-manual-league">
            <CardContent className="pt-5 pb-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5">
                <MessageSquare className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Not on Sleeper?</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  ESPN, Yahoo, NFL.com and other platforms aren't auto-synced yet, but you can still collect dues. Contact support and we'll manually set up your league.
                </p>
                <a href="/support" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium" data-testid="link-manual-league-support">
                  <ExternalLink className="w-3 h-3" />
                  Request manual league setup
                </a>
              </div>
            </CardContent>
          </Card>
          </div>
        ) : sleeperData ? (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                    {sleeperData.league.avatar ? (
                      <img 
                        src={`https://sleepercdn.com/avatars/${sleeperData.league.avatar}`}
                        alt={sleeperData.league.name}
                        className="w-12 h-12 rounded-lg object-cover"
                      />
                    ) : (
                      <Trophy className="w-6 h-6 text-primary" />
                    )}
                  </div>
                  <div>
                    <span data-testid="text-imported-league-name">{sleeperData.league.name}</span>
                    <p className="text-sm font-normal text-muted-foreground mt-1">
                      {sleeperData.league.season} Season • {sleeperData.members.length} members
                    </p>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {sleeperData.members.slice(0, 6).map((member) => (
                    <div 
                      key={member.sleeperId}
                      className="flex items-center gap-2 px-3 py-1.5 bg-muted rounded-full text-sm"
                    >
                      <Avatar className="w-5 h-5">
                        <AvatarImage src={member.avatarUrl || undefined} />
                        <AvatarFallback className="text-xs">
                          {member.displayName[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span>{member.displayName}</span>
                    </div>
                  ))}
                  {sleeperData.members.length > 6 && (
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-muted rounded-full text-sm text-muted-foreground">
                      +{sleeperData.members.length - 6} more
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment Settings</CardTitle>
                <CardDescription>
                  Set the buy-in amount and how winnings will be distributed
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...configForm}>
                  <form onSubmit={configForm.handleSubmit((d) => createMutation.mutate(d), handleConfigFormInvalid)} className="space-y-6">
                    <FormField
                      control={configForm.control}
                      name="leagueType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>League Type</FormLabel>
                          <Select 
                            onValueChange={field.onChange} 
                            defaultValue={field.value}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-league-type">
                                <SelectValue placeholder="Select league type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="redraft">
                                <div className="flex items-center gap-2">
                                  <RefreshCw className="w-4 h-4" />
                                  <div>
                                    <span className="font-medium">Redraft</span>
                                    <span className="text-muted-foreground ml-2">Single season league</span>
                                  </div>
                                </div>
                              </SelectItem>
                              <SelectItem value="dynasty">
                                <div className="flex items-center gap-2">
                                  <Crown className="w-4 h-4" />
                                  <div>
                                    <span className="font-medium">Dynasty</span>
                                    <span className="text-muted-foreground ml-2">Multi-year league</span>
                                  </div>
                                </div>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            {field.value === "dynasty" 
                              ? "Dynasty leagues track multiple seasons with prepayment options"
                              : "Redraft leagues reset each season"
                            }
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {configForm.watch("leagueType") === "dynasty" && (
                      <>
                        <FormField
                          control={configForm.control}
                          name="foundedYear"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Founded Year</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number"
                                  min={1990}
                                  max={new Date().getFullYear()}
                                  value={field.value || new Date().getFullYear()}
                                  onChange={(e) => field.onChange(parseInt(e.target.value) || new Date().getFullYear())}
                                  data-testid="input-founded-year"
                                />
                              </FormControl>
                              <FormDescription>
                                When was this dynasty league established?
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={configForm.control}
                          name="description"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>League Description (Optional)</FormLabel>
                              <FormControl>
                                <Textarea 
                                  {...field}
                                  placeholder="Share your league's history, rules, or traditions..."
                                  className="resize-none"
                                  rows={3}
                                  data-testid="input-description"
                                />
                              </FormControl>
                              <FormDescription>
                                Tell the story of your dynasty league
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={configForm.control}
                          name="requiredYearsUpfront"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Years of Dues Required Upfront</FormLabel>
                              <FormControl>
                                <Select 
                                  onValueChange={(value) => field.onChange(parseInt(value))} 
                                  value={field.value?.toString() || "1"}
                                >
                                  <SelectTrigger data-testid="select-years-upfront">
                                    <SelectValue placeholder="Select years" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {[1, 2, 3, 4, 5].map((year) => (
                                      <SelectItem key={year} value={year.toString()}>
                                        {year} year{year > 1 ? "s" : ""} (${(configForm.watch("buyIn") || 100) * year})
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </FormControl>
                              <FormDescription>
                                Most dynasty leagues require 2 years upfront to prevent owners from abandoning their team mid-season.
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {(() => {
                          const buyIn = configForm.watch("buyIn") || 0;
                          const years = configForm.watch("requiredYearsUpfront") || 1;
                          if (years <= 1) return null;
                          const total = buyIn * years;
                          return (
                            <div
                              className="bg-muted/50 rounded-lg p-4 space-y-1"
                              data-testid="cost-preview-box"
                            >
                              <p className="text-sm font-medium" data-testid="text-cost-preview-heading">
                                What your members will pay
                              </p>
                              <p className="text-sm text-muted-foreground" data-testid="text-cost-preview-calculation">
                                ${buyIn}/year &times; {years} years = <span className="font-semibold text-foreground">${total}</span> per member
                              </p>
                            </div>
                          );
                        })()}
                      </>
                    )}

                    <Collapsible open={advancedPayoutOpen} onOpenChange={setAdvancedPayoutOpen}>
                      <CollapsibleTrigger asChild>
                        <Button 
                          type="button" 
                          variant="ghost" 
                          className="w-full justify-between p-3 h-auto"
                          data-testid="button-advanced-payout-settings"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <Star className="w-4 h-4 text-yellow-500" />
                            Advanced Payout Settings
                          </span>
                          {advancedPayoutOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="space-y-3 pt-2">
                        <p className="text-sm text-muted-foreground px-1">
                          Configure additional prizes beyond standard payouts. These amounts will be added to the total pot.
                        </p>
                        
                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Trophy className="w-4 h-4 text-yellow-500" />
                            <div>
                              <p className="font-medium text-sm">Weekly High Scorer</p>
                              <p className="text-xs text-muted-foreground">Highest scoring team each week</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <FormField
                              control={configForm.control}
                              name="weeklyHighScorerAmount"
                              render={({ field }) => (
                                <div className="relative w-20">
                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    className="pl-5 h-8 text-sm"
                                    value={field.value || 0}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    disabled={!configForm.watch("weeklyHighScorerEnabled")}
                                    data-testid="input-weekly-high-scorer-amount"
                                  />
                                </div>
                              )}
                            />
                            <FormField
                              control={configForm.control}
                              name="weeklyHighScorerEnabled"
                              render={({ field }) => (
                                <Switch
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="switch-weekly-high-scorer"
                                />
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Target className="w-4 h-4 text-blue-500" />
                            <div>
                              <p className="font-medium text-sm">Most Points Scored</p>
                              <p className="text-xs text-muted-foreground">Season-end highest total points</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <FormField
                              control={configForm.control}
                              name="mostPointsScoredAmount"
                              render={({ field }) => (
                                <div className="relative w-20">
                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    className="pl-5 h-8 text-sm"
                                    value={field.value || 0}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    disabled={!configForm.watch("mostPointsScoredEnabled")}
                                    data-testid="input-most-points-scored-amount"
                                  />
                                </div>
                              )}
                            />
                            <FormField
                              control={configForm.control}
                              name="mostPointsScoredEnabled"
                              render={({ field }) => (
                                <Switch
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="switch-most-points-scored"
                                />
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Medal className="w-4 h-4 text-green-500" />
                            <div>
                              <p className="font-medium text-sm">Best Record</p>
                              <p className="text-xs text-muted-foreground">Best regular season record</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <FormField
                              control={configForm.control}
                              name="bestRecordAmount"
                              render={({ field }) => (
                                <div className="relative w-20">
                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    className="pl-5 h-8 text-sm"
                                    value={field.value || 0}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    disabled={!configForm.watch("bestRecordEnabled")}
                                    data-testid="input-best-record-amount"
                                  />
                                </div>
                              )}
                            />
                            <FormField
                              control={configForm.control}
                              name="bestRecordEnabled"
                              render={({ field }) => (
                                <Switch
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="switch-best-record"
                                />
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Award className="w-4 h-4 text-amber-600" />
                            <div>
                              <p className="font-medium text-sm">Toilet Bowl Winner</p>
                              <p className="text-xs text-muted-foreground">Consolation prize for last place</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <FormField
                              control={configForm.control}
                              name="toiletBowlWinnerAmount"
                              render={({ field }) => (
                                <div className="relative w-20">
                                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                  <Input
                                    type="number"
                                    min={0}
                                    className="pl-5 h-8 text-sm"
                                    value={field.value || 0}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    disabled={!configForm.watch("toiletBowlWinnerEnabled")}
                                    data-testid="input-toilet-bowl-winner-amount"
                                  />
                                </div>
                              )}
                            />
                            <FormField
                              control={configForm.control}
                              name="toiletBowlWinnerEnabled"
                              render={({ field }) => (
                                <Switch
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="switch-toilet-bowl-winner"
                                />
                              )}
                            />
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t">
                          <p className="text-sm font-medium mb-3 flex items-center gap-2">
                            <Trophy className="w-4 h-4 text-primary" />
                            Playoff Bonus Pool
                          </p>
                          
                          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 mb-2">
                            <div className="flex items-center gap-3">
                              <Target className="w-4 h-4 text-green-600" />
                              <div>
                                <p className="font-medium text-sm">Playoff Appearance</p>
                                <p className="text-xs text-muted-foreground">Bonus for making playoffs</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <FormField
                                control={configForm.control}
                                name="playoffAppearanceAmount"
                                render={({ field }) => (
                                  <div className="relative w-20">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                    <Input
                                      type="number"
                                      min={0}
                                      className="pl-5 h-8 text-sm"
                                      value={field.value || 0}
                                      onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                      disabled={!configForm.watch("playoffAppearanceEnabled")}
                                      data-testid="input-playoff-appearance-amount"
                                    />
                                  </div>
                                )}
                              />
                              <FormField
                                control={configForm.control}
                                name="playoffAppearanceEnabled"
                                render={({ field }) => (
                                  <Switch
                                    checked={field.value || false}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-playoff-appearance"
                                  />
                                )}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 mb-2">
                            <div className="flex items-center gap-3">
                              <Trophy className="w-4 h-4 text-amber-600" />
                              <div>
                                <p className="font-medium text-sm">Per Playoff Win</p>
                                <p className="text-xs text-muted-foreground">Bonus for each playoff victory</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <FormField
                                control={configForm.control}
                                name="playoffWinAmount"
                                render={({ field }) => (
                                  <div className="relative w-20">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                    <Input
                                      type="number"
                                      min={0}
                                      className="pl-5 h-8 text-sm"
                                      value={field.value || 0}
                                      onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                      disabled={!configForm.watch("playoffWinEnabled")}
                                      data-testid="input-playoff-win-amount"
                                    />
                                  </div>
                                )}
                              />
                              <FormField
                                control={configForm.control}
                                name="playoffWinEnabled"
                                render={({ field }) => (
                                  <Switch
                                    checked={field.value || false}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-playoff-win"
                                  />
                                )}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                            <div className="flex items-center gap-3">
                              <Medal className="w-4 h-4 text-gray-500" />
                              <div>
                                <p className="font-medium text-sm">Championship Runner-Up</p>
                                <p className="text-xs text-muted-foreground">Prize for 2nd in championship</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <FormField
                                control={configForm.control}
                                name="championshipRunnerUpAmount"
                                render={({ field }) => (
                                  <div className="relative w-20">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                                    <Input
                                      type="number"
                                      min={0}
                                      className="pl-5 h-8 text-sm"
                                      value={field.value || 0}
                                      onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                      disabled={!configForm.watch("championshipRunnerUpEnabled")}
                                      data-testid="input-championship-runner-up-amount"
                                    />
                                  </div>
                                )}
                              />
                              <FormField
                                control={configForm.control}
                                name="championshipRunnerUpEnabled"
                                render={({ field }) => (
                                  <Switch
                                    checked={field.value || false}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-championship-runner-up"
                                  />
                                )}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t">
                          <div className="flex items-center justify-between p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                            <div className="flex items-center gap-3">
                              <Crown className="w-5 h-5 text-amber-500" />
                              <div>
                                <p className="font-medium text-sm">Empire League</p>
                                <p className="text-xs text-muted-foreground">Multi-year jackpot for back-to-back champs</p>
                              </div>
                            </div>
                            <FormField
                              control={configForm.control}
                              name="isEmpireLeague"
                              render={({ field }) => (
                                <Switch
                                  checked={field.value || false}
                                  onCheckedChange={field.onChange}
                                  data-testid="switch-empire-league"
                                />
                              )}
                            />
                          </div>
                          
                          {configForm.watch("isEmpireLeague") && (
                            <div className="mt-3 p-3 rounded-lg bg-muted/50 space-y-3">
                              <FormField
                                control={configForm.control}
                                name="empireContributionPercent"
                                render={({ field }) => (
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <p className="text-sm font-medium">Pot Contribution</p>
                                      <p className="text-xs text-muted-foreground">% of buy-in going to Empire Pot</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Input
                                        type="number"
                                        min={10}
                                        max={90}
                                        className="w-16 h-8 text-sm text-center"
                                        value={field.value || 50}
                                        onChange={(e) => field.onChange(parseInt(e.target.value) || 50)}
                                        data-testid="input-empire-contribution"
                                      />
                                      <span className="text-sm text-muted-foreground">%</span>
                                    </div>
                                  </div>
                                )}
                              />
                              <FormField
                                control={configForm.control}
                                name="empireSunsetYears"
                                render={({ field }) => (
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <p className="text-sm font-medium">Sunset Period</p>
                                      <p className="text-xs text-muted-foreground">Years until pot auto-splits</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Input
                                        type="number"
                                        min={5}
                                        max={20}
                                        className="w-16 h-8 text-sm text-center"
                                        value={field.value || 10}
                                        onChange={(e) => field.onChange(parseInt(e.target.value) || 10)}
                                        data-testid="input-empire-sunset"
                                      />
                                      <span className="text-sm text-muted-foreground">yrs</span>
                                    </div>
                                  </div>
                                )}
                              />
                              <p className="text-xs text-muted-foreground">
                                Win back-to-back championships to claim the entire Empire Pot!
                              </p>
                            </div>
                          )}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>

                    <FormField
                      control={configForm.control}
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
                                data-testid="input-buy-in"
                              />
                            </div>
                          </FormControl>
                          <FormDescription>
                            Total pot: ${(configForm.watch("buyIn") || 0) * sleeperData.members.length + extraPrizesTotal}
                            {extraPrizesTotal > 0 && (
                              <span className="text-primary"> (includes ${extraPrizesTotal} in extra prizes)</span>
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={configForm.control}
                      name="currency"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>League Currency</FormLabel>
                          <FormControl>
                            <CurrencySelector
                              value={field.value}
                              onChange={field.onChange}
                            />
                          </FormControl>
                          <FormDescription>
                            Choose the currency for this league. All payments and payouts will be processed in this currency.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-4">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <Label>Payout Structure</Label>
                        <FormField
                          control={configForm.control}
                          name="payoutMode"
                          render={({ field }) => (
                            <div className="flex items-center gap-2 bg-muted rounded-lg p-1">
                              <Button
                                type="button"
                                size="sm"
                                variant={field.value === "percentage" ? "default" : "ghost"}
                                onClick={() => {
                                  if (field.value === "percentage") return;
                                  const buyIn = configForm.getValues("buyIn") || 0;
                                  const memberCount = sleeperData?.members.length || 1;
                                  const totalPot = buyIn * memberCount;
                                  if (totalPot > 0) {
                                    const first = configForm.getValues("payoutFirst") || 0;
                                    const second = configForm.getValues("payoutSecond") || 0;
                                    const third = configForm.getValues("payoutThird") || 0;
                                    configForm.setValue("payoutFirst", Math.round((first / totalPot) * 100 * 100) / 100);
                                    configForm.setValue("payoutSecond", Math.round((second / totalPot) * 100 * 100) / 100);
                                    configForm.setValue("payoutThird", Math.round((third / totalPot) * 100 * 100) / 100);
                                  }
                                  field.onChange("percentage");
                                }}
                                data-testid="button-payout-percentage"
                              >
                                %
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant={field.value === "amount" ? "default" : "ghost"}
                                onClick={() => {
                                  if (field.value === "amount") return;
                                  const buyIn = configForm.getValues("buyIn") || 0;
                                  const memberCount = sleeperData?.members.length || 1;
                                  const totalPot = buyIn * memberCount;
                                  const first = configForm.getValues("payoutFirst") || 0;
                                  const second = configForm.getValues("payoutSecond") || 0;
                                  const third = configForm.getValues("payoutThird") || 0;
                                  configForm.setValue("payoutFirst", Math.round(totalPot * first / 100 * 100) / 100);
                                  configForm.setValue("payoutSecond", Math.round(totalPot * second / 100 * 100) / 100);
                                  configForm.setValue("payoutThird", Math.round(totalPot * third / 100 * 100) / 100);
                                  field.onChange("amount");
                                }}
                                data-testid="button-payout-amount"
                              >
                                $
                              </Button>
                            </div>
                          )}
                        />
                      </div>

                      <div className="flex items-center gap-2 flex-wrap" data-testid="template-actions">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => setSaveTemplateDialogOpen(true)}
                          data-testid="button-save-template"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save as Template
                        </Button>
                        {templates.length > 0 && (
                          <Select
                            onValueChange={(val) => handleLoadTemplate(parseInt(val))}
                          >
                            <SelectTrigger className="w-auto gap-1.5" data-testid="select-load-template">
                              <FolderOpen className="w-3.5 h-3.5" />
                              <SelectValue placeholder="Load from Template" />
                            </SelectTrigger>
                            <SelectContent data-testid="select-load-template-content">
                              {templates.map((t, i) => (
                                <SelectItem key={i} value={i.toString()} data-testid={`select-template-item-${i}`}>
                                  <div className="flex items-center justify-between gap-3 w-full">
                                    <span>{t.name}</span>
                                    <span className="text-xs text-muted-foreground">
                                      ${t.buyIn} &middot; {t.payoutMode === "percentage" ? `${t.payoutFirst}/${t.payoutSecond}/${t.payoutThird}%` : `$${t.payoutFirst}/$${t.payoutSecond}/$${t.payoutThird}`}
                                    </span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        {templates.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              const updated: PayoutTemplate[] = [];
                              setTemplates(updated);
                              saveTemplates(updated);
                              toast({ title: "All Templates Cleared", description: "All saved templates have been removed" });
                            }}
                            data-testid="button-clear-all-templates"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-4">
                        <FormField
                          control={configForm.control}
                          name="payoutFirst"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs text-muted-foreground">1st Place</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  {configForm.watch("payoutMode") === "amount" && (
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                                  )}
                                  <Input 
                                    {...field}
                                    type="number"
                                    min={0}
                                    max={configForm.watch("payoutMode") === "percentage" ? 100 : undefined}
                                    className={configForm.watch("payoutMode") === "percentage" ? "pr-8" : "pl-8"}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    data-testid="input-payout-first"
                                  />
                                  {configForm.watch("payoutMode") === "percentage" && (
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                                  )}
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={configForm.control}
                          name="payoutSecond"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs text-muted-foreground">2nd Place</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  {configForm.watch("payoutMode") === "amount" && (
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                                  )}
                                  <Input 
                                    {...field}
                                    type="number"
                                    min={0}
                                    max={configForm.watch("payoutMode") === "percentage" ? 100 : undefined}
                                    className={configForm.watch("payoutMode") === "percentage" ? "pr-8" : "pl-8"}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    data-testid="input-payout-second"
                                  />
                                  {configForm.watch("payoutMode") === "percentage" && (
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                                  )}
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={configForm.control}
                          name="payoutThird"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs text-muted-foreground">3rd Place</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  {configForm.watch("payoutMode") === "amount" && (
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                                  )}
                                  <Input 
                                    {...field}
                                    type="number"
                                    min={0}
                                    max={configForm.watch("payoutMode") === "percentage" ? 100 : undefined}
                                    className={configForm.watch("payoutMode") === "percentage" ? "pr-8" : "pl-8"}
                                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                                    data-testid="input-payout-third"
                                  />
                                  {configForm.watch("payoutMode") === "percentage" && (
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                                  )}
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                      {configForm.watch("payoutMode") === "percentage" && payoutTotal !== 100 && (
                        <p className="text-sm text-destructive">
                          Payouts must total 100% (currently {payoutTotal}%)
                        </p>
                      )}
                      {configForm.watch("payoutMode") === "amount" && (() => {
                        const potSize = sleeperData && configForm.watch("buyIn") > 0 ? configForm.watch("buyIn") * sleeperData.members.length : 0;
                        const isOver = potSize > 0 && payoutTotal > potSize;
                        return (
                          <p className={`text-sm ${isOver ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                            Total payouts: ${payoutTotal}{potSize > 0 ? ` (pot size: $${potSize.toLocaleString()})` : ""}
                            {isOver && " — exceeds total pot!"}
                          </p>
                        );
                      })()}

                      {sleeperData && configForm.watch("buyIn") > 0 && (
                        <Card data-testid="payout-calculator-preview">
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm flex items-center gap-2">
                              <DollarSign className="w-4 h-4 text-primary" />
                              Payout Calculator Preview
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {(() => {
                              const buyIn = configForm.watch("buyIn") || 0;
                              const memberCount = sleeperData.members.length;
                              const totalPot = buyIn * memberCount;
                              const isEmpire = configForm.watch("isEmpireLeague") && configForm.watch("leagueType") === "dynasty";
                              const empirePercent = configForm.watch("empireContributionPercent") || 50;
                              const empirePotDeduction = isEmpire ? Math.round(totalPot * empirePercent / 100) : 0;
                              const poolAfterEmpire = totalPot - empirePotDeduction;
                              const mode = configForm.watch("payoutMode");
                              const first = configForm.watch("payoutFirst") || 0;
                              const second = configForm.watch("payoutSecond") || 0;
                              const third = configForm.watch("payoutThird") || 0;

                              const places = [
                                { place: 1, label: "1st Place", icon: <Trophy className="w-4 h-4 text-yellow-500" />, value: first },
                                { place: 2, label: "2nd Place", icon: <Medal className="w-4 h-4 text-gray-400" />, value: second },
                                { place: 3, label: "3rd Place", icon: <Award className="w-4 h-4 text-amber-600" />, value: third },
                              ]
                                .map((p) => ({
                                  ...p,
                                  dollars: mode === "percentage" ? Math.round(poolAfterEmpire * p.value / 100) : p.value,
                                }))
                                .filter((p) => p.dollars > 0);

                              const payoutSummary = places
                                .map((p) => `${p.label} gets $${p.dollars.toLocaleString()}`)
                                .join(", ");

                              return (
                                <>
                                  <p className="text-sm text-muted-foreground" data-testid="text-payout-summary">
                                    With {memberCount} members at ${buyIn} buy-in{payoutSummary ? `, ${payoutSummary}` : ""}
                                  </p>

                                  <Table data-testid="table-payout-breakdown">
                                    <TableHeader>
                                      <TableRow>
                                        <TableHead>Position</TableHead>
                                        <TableHead className="text-right">
                                          {mode === "percentage" ? "Share" : "Amount"}
                                        </TableHead>
                                        <TableHead className="text-right">Payout</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {places.map((p) => (
                                        <TableRow key={p.place} data-testid={`row-payout-place-${p.place}`}>
                                          <TableCell className="flex items-center gap-2 font-medium">
                                            {p.icon}
                                            {p.label}
                                          </TableCell>
                                          <TableCell className="text-right text-muted-foreground">
                                            {mode === "percentage" ? `${p.value}%` : `$${p.value.toLocaleString()}`}
                                          </TableCell>
                                          <TableCell className="text-right font-bold" data-testid={`text-payout-amount-${p.place}`}>
                                            ${p.dollars.toLocaleString()}
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>

                                  <div className="space-y-2 pt-2 border-t">
                                    <div className="flex items-center justify-between text-sm">
                                      <span className="text-muted-foreground">Total Prize Pool</span>
                                      <span className="font-semibold" data-testid="text-total-prize-pool">
                                        ${totalPot.toLocaleString()}
                                      </span>
                                    </div>
                                    {isEmpire && (
                                      <div className="flex items-center justify-between text-sm" data-testid="row-empire-deduction">
                                        <span className="text-muted-foreground flex items-center gap-1.5">
                                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                                          Empire Pot ({empirePercent}%)
                                        </span>
                                        <span className="text-amber-500 font-medium" data-testid="text-empire-deduction">
                                          -${empirePotDeduction.toLocaleString()}
                                        </span>
                                      </div>
                                    )}
                                    {isEmpire && (
                                      <div className="flex items-center justify-between text-sm">
                                        <span className="text-muted-foreground">Season Prize Pool</span>
                                        <span className="font-semibold" data-testid="text-season-prize-pool">
                                          ${poolAfterEmpire.toLocaleString()}
                                        </span>
                                      </div>
                                    )}
                                    <div className="flex items-center justify-between text-sm">
                                      <span className="text-muted-foreground">Each member pays</span>
                                      <span className="text-muted-foreground" data-testid="text-member-total">
                                        ${buyIn} + ${(Math.round(buyIn * 0.0399 * 100) / 100).toFixed(2)} fee = ${(Math.round((buyIn + buyIn * 0.0399) * 100) / 100).toFixed(2)}
                                      </span>
                                    </div>
                                  </div>

                                  {isEmpire && (
                                    <div className="flex items-center gap-2 p-2.5 rounded-md bg-amber-500/10 border border-amber-500/20" data-testid="empire-pot-note">
                                      <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                                      <p className="text-xs text-muted-foreground">
                                        ${empirePotDeduction.toLocaleString()} per season goes to the Empire Pot. Win back-to-back championships to claim it!
                                      </p>
                                    </div>
                                  )}

                                  <div className="flex items-start gap-2 rounded-md bg-muted p-3 mt-2" data-testid="text-fee-clarification">
                                    <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                                    <p className="text-xs text-muted-foreground">
                                      The 3.99% platform fee is added to each member's payment, not deducted from your prize pool. Your full ${totalPot.toLocaleString()} pot stays intact.
                                    </p>
                                  </div>

                                  <p className="text-xs text-muted-foreground text-center" data-testid="text-pool-calculation">
                                    {memberCount} members x ${buyIn} = ${totalPot.toLocaleString()} total
                                    {isEmpire && ` (${empirePercent}% to Empire Pot)`}
                                  </p>
                                </>
                              );
                            })()}
                          </CardContent>
                        </Card>
                      )}
                    </div>

                    <FormField
                      control={configForm.control}
                      name="rules"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>League Rules & Bylaws (Optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              placeholder="Add your league rules, bylaws, trade deadlines, scoring adjustments, etc..."
                              className="resize-none min-h-[120px]"
                              rows={5}
                              data-testid="input-rules"
                            />
                          </FormControl>
                          <FormDescription>
                            Set expectations for trades, waivers, disputes, and conduct
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={configForm.control}
                      name="draftDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Draft Date (Optional)</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                              <Input 
                                {...field}
                                type="datetime-local"
                                className="pl-10"
                                data-testid="input-draft-date"
                              />
                            </div>
                          </FormControl>
                          <FormDescription>
                            A countdown will be shown to members until this date
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex gap-3">
                      <Button 
                        type="button" 
                        variant="outline"
                        onClick={() => setStep("import")}
                        className="flex-1"
                      >
                        Back
                      </Button>
                      <Button 
                        type="button" 
                        className="flex-1 gap-2"
                        disabled={
                          (configForm.watch("payoutMode") === "percentage" && payoutTotal !== 100) ||
                          (configForm.watch("payoutMode") === "amount" && sleeperData && configForm.watch("buyIn") > 0 && payoutTotal > configForm.watch("buyIn") * sleeperData.members.length)
                        }
                        onClick={() => setStep("review")}
                        data-testid="button-review-league"
                      >
                        <Eye className="w-4 h-4" />
                        Review League
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {step === "review" && sleeperData && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  Review Your League
                </CardTitle>
                <CardDescription>
                  Double-check everything before creating your league
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-lg">
                  <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    {sleeperData.league.avatar ? (
                      <img 
                        src={`https://sleepercdn.com/avatars/${sleeperData.league.avatar}`}
                        alt={sleeperData.league.name}
                        className="w-14 h-14 rounded-xl object-cover"
                      />
                    ) : (
                      <Trophy className="w-7 h-7 text-primary" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg" data-testid="text-review-league-name">{sleeperData.league.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {sleeperData.league.season} Season
                      <span className="mx-1">-</span>
                      {sleeperData.members.length} members
                      <span className="mx-1">-</span>
                      {configForm.watch("leagueType") === "dynasty" ? "Dynasty" : "Redraft"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Buy-In</p>
                    <p className="text-2xl font-bold" data-testid="text-review-buyin">${configForm.watch("buyIn")}</p>
                    <p className="text-xs text-muted-foreground">per member{configForm.watch("leagueType") === "dynasty" && configForm.watch("requiredYearsUpfront") && configForm.watch("requiredYearsUpfront")! > 1 ? ` / year` : ""}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Pot</p>
                    <p className="text-2xl font-bold text-primary" data-testid="text-review-pot">
                      ${((configForm.watch("buyIn") || 0) * sleeperData.members.length).toLocaleString()}
                    </p>
                    <p className="text-xs text-muted-foreground">{sleeperData.members.length} members x ${configForm.watch("buyIn")}</p>
                  </div>
                </div>

                {configForm.watch("leagueType") === "dynasty" && configForm.watch("requiredYearsUpfront") && configForm.watch("requiredYearsUpfront")! > 1 && (
                  <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-primary flex-shrink-0" />
                    <div>
                      <p className="font-medium text-sm">Multi-Year Collection</p>
                      <p className="text-xs text-muted-foreground">
                        Members pay {configForm.watch("requiredYearsUpfront")} years upfront (${(configForm.watch("buyIn") || 0) * (configForm.watch("requiredYearsUpfront") || 1)} total per member)
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-1">
                    <Trophy className="w-3 h-3" />
                    Payout Structure
                  </p>
                  {(() => {
                    const buyIn = configForm.watch("buyIn") || 0;
                    const totalPot = buyIn * sleeperData.members.length;
                    const mode = configForm.watch("payoutMode");
                    const first = configForm.watch("payoutFirst") || 0;
                    const second = configForm.watch("payoutSecond") || 0;
                    const third = configForm.watch("payoutThird") || 0;
                    const places = [
                      { place: "1st", pct: first, dollars: mode === "percentage" ? Math.round(totalPot * first / 100) : first },
                      { place: "2nd", pct: second, dollars: mode === "percentage" ? Math.round(totalPot * second / 100) : second },
                      { place: "3rd", pct: third, dollars: mode === "percentage" ? Math.round(totalPot * third / 100) : third },
                    ].filter(p => p.dollars > 0);
                    
                    return (
                      <div className="space-y-2">
                        {places.map((p) => (
                          <div key={p.place} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                            <span className="font-medium">{p.place} Place</span>
                            <div className="text-right">
                              <span className="font-bold text-lg">${p.dollars.toLocaleString()}</span>
                              {mode === "percentage" && (
                                <span className="text-sm text-muted-foreground ml-2">({p.pct}%)</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {configForm.watch("draftDate") && (
                  <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                    <Calendar className="w-5 h-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium text-sm">Draft Date</p>
                      <p className="text-sm text-muted-foreground">{new Date(configForm.watch("draftDate")!).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
                    </div>
                  </div>
                )}

                {configForm.watch("rules") && (
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">League Rules</p>
                    <p className="text-sm whitespace-pre-wrap">{configForm.watch("rules")}</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {sleeperData.members.map((member) => (
                    <div 
                      key={member.sleeperId}
                      className="flex items-center gap-2 px-3 py-1.5 bg-muted rounded-full text-sm"
                    >
                      <Avatar className="w-5 h-5">
                        <AvatarImage src={member.avatarUrl || undefined} />
                        <AvatarFallback className="text-xs">
                          {member.displayName[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span>{member.displayName}</span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-3 pt-2">
                  <Button 
                    type="button" 
                    variant="outline"
                    onClick={() => setStep("configure")}
                    className="flex-1 gap-2"
                    data-testid="button-back-to-configure"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Edit Settings
                  </Button>
                  <Button 
                    className="flex-1 gap-2"
                    disabled={createMutation.isPending}
                    onClick={() => configForm.handleSubmit((d) => createMutation.mutate(d))()}
                    data-testid="button-create-league"
                  >
                    {createMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        Create League
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
