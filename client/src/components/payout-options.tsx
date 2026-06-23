import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Zap, Building2, Clock, Check, AlertCircle, Loader2, ShieldCheck, MailWarning } from "lucide-react";
import { formatCurrency } from "@shared/currencies";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { PAYOUT_FEES } from "@shared/schema";

interface PayoutOptionsProps {
  amount: number;
  onSuccess?: () => void;
  onCancel?: () => void;
  payoutReason?: "season_winner" | "weekly_prize" | "side_bet" | "refund" | "other" | "wallet_withdrawal";
  leagueId?: string;
  leagueName?: string;
  isChampionship?: boolean;
  preSelectedType?: "standard" | "instant";
}

interface EligibilityResponse {
  instantEligible: boolean;
  reason?: string;
  linkedCards: { last4: string; brand: string; instantEligible: boolean }[];
  linkedBanks: { last4: string; bankName: string }[];
}

interface PayoutResponse {
  success: boolean;
  payout: {
    id: string;
    grossAmount: number;
    totalFee: number;
    netAmount: number;
    payoutType: string;
    status: string;
    estimatedArrival: string;
    destination: {
      type: string;
      last4: string;
      brand?: string;
      bankName?: string;
    };
  };
  newBalance: number;
  message: string;
}

export function PayoutOptions({
  amount,
  onSuccess,
  onCancel,
  payoutReason = "wallet_withdrawal",
  leagueId,
  leagueName,
  isChampionship = false,
  preSelectedType,
}: PayoutOptionsProps) {
  const [selectedType, setSelectedType] = useState<"standard" | "instant" | null>(preSelectedType ?? null);
  const [processingState, setProcessingState] = useState<"idle" | "processing" | "success">("idle");
  const [payoutResult, setPayoutResult] = useState<PayoutResponse | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const { toast } = useToast();
  const { user } = useAuth();
  const emailVerified = (user as any)?.emailVerified;
  const totpEnabled = (user as any)?.totpEnabled;

  const amountCents = Math.round(amount * 100);
  
  const standardFee = Math.round(amountCents * (PAYOUT_FEES.standardWithdrawalPercent / 100));
  const instantFee = Math.round(amountCents * (PAYOUT_FEES.instantFeePercent / 100));
  const totalInstantFee = standardFee + instantFee;
  
  const standardNet = amountCents - standardFee;
  const instantNet = amountCents - totalInstantFee;

  const { data: eligibility, isLoading: checkingEligibility } = useQuery<EligibilityResponse>({
    queryKey: ["/api/wallet/payout-eligibility"],
  });

  const withdrawMutation = useMutation({
    mutationFn: async (payoutType: "standard" | "instant") => {
      const response = await apiRequest("POST", "/api/wallet/withdraw", {
        amount,
        payoutType,
        payoutReason,
        leagueId,
        ...(totpEnabled ? { totpCode } : {}),
      });
      return response.json() as Promise<PayoutResponse>;
    },
    onSuccess: (data) => {
      setPayoutResult(data);
      setProcessingState("success");
      queryClient.invalidateQueries({ queryKey: ["/api/wallet"] });
      queryClient.invalidateQueries({ queryKey: ["/api/wallet/withdrawals"] });
      toast({
        title: "Payout initiated!",
        description: data.message,
      });
    },
    onError: (error: any) => {
      setProcessingState("idle");
      toast({
        title: "Payout failed",
        description: error.message || "Could not process payout",
        variant: "destructive",
      });
    },
  });

  const handlePayout = (type: "standard" | "instant") => {
    if (emailVerified === false) {
      toast({ title: "Verify your email first", description: "Confirm your email (Profile → Security) before withdrawing.", variant: "destructive" });
      return;
    }
    if (totpEnabled && !totpCode.trim()) {
      toast({ title: "2FA code required", description: "Enter the code from your authenticator app to confirm this withdrawal.", variant: "destructive" });
      return;
    }
    setSelectedType(type);
    setProcessingState("processing");
    withdrawMutation.mutate(type);
  };

  // A small gate block shown above the payout options when email/2FA requirements aren't met.
  const gateBlock = (
    <>
      {emailVerified === false && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-sm mb-3" data-testid="gate-email-unverified">
          <MailWarning className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
          <span>Verify your email before withdrawing — open <span className="font-medium">Profile → Security</span> to resend the link.</span>
        </div>
      )}
      {totpEnabled && (
        <div className="p-3 rounded-lg border bg-muted/30 mb-3" data-testid="gate-totp">
          <label className="text-xs font-medium flex items-center gap-1 mb-1.5"><ShieldCheck className="w-3.5 h-3.5 text-primary" /> Authenticator code</label>
          <Input
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="6-digit code (or recovery code)"
            inputMode="numeric"
            className="w-56"
            data-testid="input-withdraw-totp"
          />
        </div>
      )}
    </>
  );

  if (checkingEligibility) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (processingState === "success" && payoutResult) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center">
              <Check className="h-8 w-8 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <h3 className="text-xl font-semibold" data-testid="text-payout-success-title">Money Sent!</h3>
              <p className="text-muted-foreground mt-1" data-testid="text-payout-amount">
                {formatCurrency(payoutResult.payout.netAmount, "USD")} is on its way
              </p>
            </div>
            <div className="bg-muted/50 rounded-lg p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Destination</span>
                <span data-testid="text-destination">
                  {payoutResult.payout.destination.bankName || payoutResult.payout.destination.brand} ****{payoutResult.payout.destination.last4}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Estimated arrival</span>
                <span data-testid="text-arrival">
                  {payoutResult.payout.payoutType === "instant" ? "~30 minutes" : "1–3 business days"}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {payoutResult.payout.payoutType === "instant"
                ? "Funds typically appear within 30 minutes, but may take up to 2 hours depending on your bank."
                : "Standard transfers take 1–3 business days to arrive."}
            </p>
            {onSuccess && (
              <Button onClick={onSuccess} className="mt-4" data-testid="button-payout-done">
                Done
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (processingState === "processing") {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              {selectedType === "instant" ? (
                <Zap className="h-8 w-8 text-primary animate-pulse" />
              ) : (
                <Building2 className="h-8 w-8 text-primary animate-pulse" />
              )}
            </div>
            <div>
              <h3 className="text-xl font-semibold">
                {selectedType === "instant" ? "Instant Payout Processing" : "Processing Withdrawal"}
              </h3>
              <p className="text-muted-foreground mt-1">
                Amount: {formatCurrency(selectedType === "instant" ? instantNet : standardNet, "USD")}
              </p>
            </div>
            <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
              <div className="bg-primary h-full animate-progress-indeterminate" />
            </div>
            <p className="text-sm text-muted-foreground">
              We'll notify you when the funds hit your account.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {gateBlock}
      {isChampionship && (
        <div className="text-center space-y-2 pb-4">
          <h2 className="text-2xl font-bold">Congratulations!</h2>
          {leagueName && (
            <p className="text-muted-foreground">
              You won the {leagueName} Championship!
            </p>
          )}
          <p className="text-lg font-semibold" data-testid="text-winnings-amount">
            Your winnings: {formatCurrency(amountCents, "USD")}
          </p>
        </div>
      )}

      <p className="text-center text-muted-foreground font-medium">
        How do you want to get paid?
      </p>

      <div className="grid gap-4">
        <Card 
          className={`cursor-pointer transition-all hover-elevate ${
            eligibility?.instantEligible ? "" : "opacity-60"
          }`}
          onClick={() => eligibility?.instantEligible && handlePayout("instant")}
          data-testid="card-instant-payout"
        >
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-yellow-500" />
                <CardTitle className="text-lg">Instant Payout</CardTitle>
              </div>
              <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                Fast
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>Get your money in ~30 minutes</span>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Fee (2.5%)</span>
                <span data-testid="text-instant-fee">{formatCurrency(totalInstantFee, "USD")}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>You receive</span>
                <span className="text-green-600 dark:text-green-400" data-testid="text-instant-net">
                  {formatCurrency(instantNet, "USD")}
                </span>
              </div>
            </div>
            {!eligibility?.instantEligible && (
              <div className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-400">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <span>{eligibility?.reason || "Add a debit card to enable instant payouts"}</span>
              </div>
            )}
            <Button 
              className="w-full" 
              disabled={!eligibility?.instantEligible || withdrawMutation.isPending}
              data-testid="button-instant-payout"
            >
              Get It Now
            </Button>
          </CardContent>
        </Card>

        <Card 
          className="cursor-pointer hover-elevate"
          onClick={() => handlePayout("standard")}
          data-testid="card-standard-payout"
        >
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-blue-500" />
              <CardTitle className="text-lg">Standard Payout</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>Arrives in 1–3 business days</span>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Fee (1%)</span>
                <span data-testid="text-standard-fee">{formatCurrency(standardFee, "USD")}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>You receive</span>
                <span className="text-green-600 dark:text-green-400" data-testid="text-standard-net">
                  {formatCurrency(standardNet, "USD")}
                </span>
              </div>
            </div>
            <Button 
              variant="outline" 
              className="w-full"
              disabled={withdrawMutation.isPending}
              data-testid="button-standard-payout"
            >
              I Can Wait
            </Button>
          </CardContent>
        </Card>
      </div>

      {onCancel && (
        <div className="text-center">
          <Button variant="ghost" onClick={onCancel} data-testid="button-cancel-payout">
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
