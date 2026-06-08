import { Lock, ShieldCheck } from "lucide-react";

interface StripeBadgeProps {
  variant?: "compact" | "full" | "footer";
  className?: string;
}

export function StripeBadge({ variant = "compact", className = "" }: StripeBadgeProps) {
  if (variant === "footer") {
    return (
      <div
        className={`flex items-center gap-1.5 text-xs text-muted-foreground ${className}`}
        data-testid="badge-stripe-footer"
      >
        <Lock className="w-3 h-3 text-green-500" />
        <span>Payments secured by</span>
        <span className="font-semibold text-foreground">Stripe</span>
      </div>
    );
  }

  if (variant === "full") {
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border bg-muted/30 ${className}`}
        data-testid="badge-stripe-full"
      >
        <ShieldCheck className="w-4 h-4 text-green-500 shrink-0" />
        <span className="text-xs text-muted-foreground">
          Payments processed securely by{" "}
          <span className="font-semibold text-foreground">Stripe</span>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 text-xs text-muted-foreground ${className}`}
      data-testid="badge-stripe-compact"
    >
      <Lock className="w-3.5 h-3.5 text-green-500" />
      <span>
        Secured by <span className="font-semibold text-foreground">Stripe</span>
      </span>
    </div>
  );
}
