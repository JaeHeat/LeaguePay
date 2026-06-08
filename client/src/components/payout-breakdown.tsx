import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, ArrowRight, Globe } from "lucide-react";
import { calculatePayoutBreakdown, formatCurrency, convertAmount, getCountryCurrency } from "@shared/currencies";

interface PayoutBreakdownProps {
  grossAmountCents: number;
  leagueCurrency: string;
  recipientCurrency?: string;
  stripeAccountCountry?: string;
  showCard?: boolean;
}

export function PayoutBreakdownDisplay({
  grossAmountCents,
  leagueCurrency,
  recipientCurrency,
  stripeAccountCountry = "US",
  showCard = true,
}: PayoutBreakdownProps) {
  const destCurrency = recipientCurrency || getCountryCurrency(stripeAccountCountry);
  const breakdown = calculatePayoutBreakdown(
    grossAmountCents,
    leagueCurrency,
    destCurrency,
    stripeAccountCountry
  );

  const convertedNet = breakdown.requiresFxConversion
    ? convertAmount(breakdown.netAmountCents, leagueCurrency, destCurrency)
    : breakdown.netAmountCents;

  const content = (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <span className="text-muted-foreground">Prize Amount</span>
        <span className="font-medium">{formatCurrency(breakdown.grossAmountCents, leagueCurrency)}</span>
      </div>
      
      <Separator />
      
      <div className="flex justify-between items-center text-sm">
        <span className="text-muted-foreground">Stripe payout fee (est.)</span>
        <span className="text-muted-foreground">~{formatCurrency(breakdown.stripeFeeEstimateCents, leagueCurrency)}</span>
      </div>
      
      {breakdown.requiresFxConversion && breakdown.fxFeeCents > 0 && (
        <div className="flex justify-between items-center text-sm">
          <span className="text-muted-foreground flex items-center gap-1">
            <Globe className="w-3 h-3" />
            FX conversion ({breakdown.fxFeePercent}%)
          </span>
          <span className="text-muted-foreground">-{formatCurrency(breakdown.fxFeeCents, leagueCurrency)}</span>
        </div>
      )}
      
      <Separator />
      
      <div className="flex justify-between items-center">
        <span className="font-medium">You receive</span>
        <div className="text-right">
          <span className="font-bold text-green-500">{formatCurrency(convertedNet, destCurrency)}</span>
          {breakdown.requiresFxConversion && (
            <div className="text-xs text-muted-foreground flex items-center gap-1 justify-end mt-1">
              <Badge variant="outline" className="text-xs py-0">
                {leagueCurrency} <ArrowRight className="w-3 h-3 mx-1" /> {destCurrency}
              </Badge>
            </div>
          )}
        </div>
      </div>
      
      <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 p-2 rounded-md mt-2">
        <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" />
        <span>
          These are estimates. Actual fees will be determined by Stripe at time of payout.
          {breakdown.requiresFxConversion && " FX rates are approximate."}
          {breakdown.requiresFxConversion && stripeAccountCountry !== "US" && " Non-US Stripe accounts pay 2% FX fee (vs 1% for US accounts)."}
        </span>
      </div>
    </div>
  );

  if (!showCard) {
    return content;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          Payout Breakdown
          {breakdown.requiresFxConversion && (
            <Badge variant="secondary" className="text-xs">
              <Globe className="w-3 h-3 mr-1" />
              Currency Conversion
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {content}
      </CardContent>
    </Card>
  );
}

export function PayoutBreakdownInline({
  grossAmountCents,
  leagueCurrency,
  recipientCurrency,
  stripeAccountCountry = "US",
}: PayoutBreakdownProps) {
  const destCurrency = recipientCurrency || getCountryCurrency(stripeAccountCountry);
  const breakdown = calculatePayoutBreakdown(
    grossAmountCents,
    leagueCurrency,
    destCurrency,
    stripeAccountCountry
  );

  const convertedNet = breakdown.requiresFxConversion
    ? convertAmount(breakdown.netAmountCents, leagueCurrency, destCurrency)
    : breakdown.netAmountCents;

  return (
    <div className="text-sm space-y-1">
      <div className="flex justify-between">
        <span>Prize:</span>
        <span>{formatCurrency(breakdown.grossAmountCents, leagueCurrency)}</span>
      </div>
      <div className="flex justify-between text-muted-foreground">
        <span>Stripe fee:</span>
        <span>-{formatCurrency(breakdown.stripeFeeEstimateCents, leagueCurrency)}</span>
      </div>
      {breakdown.requiresFxConversion && (
        <div className="flex justify-between text-muted-foreground">
          <span>FX ({breakdown.fxFeePercent}%):</span>
          <span>-{formatCurrency(breakdown.fxFeeCents, leagueCurrency)}</span>
        </div>
      )}
      <Separator className="my-1" />
      <div className="flex justify-between font-medium text-green-500">
        <span>Net:</span>
        <span>{formatCurrency(convertedNet, destCurrency)}</span>
      </div>
    </div>
  );
}
