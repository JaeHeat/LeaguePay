import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Clock, AlertTriangle, X, DollarSign, Loader2 } from "lucide-react";

type PaymentStatus = "paid" | "pending" | "overdue" | "processing" | "failed";

interface StatusBadgeProps {
  status: PaymentStatus;
  size?: "sm" | "default";
  showIcon?: boolean;
  animate?: boolean;
}

const statusConfig: Record<PaymentStatus, {
  label: string;
  variant: "default" | "secondary" | "outline" | "destructive";
  icon: typeof Check;
  className: string;
}> = {
  paid: {
    label: "Paid",
    variant: "default",
    icon: Check,
    className: "bg-green-500/10 text-green-600 hover:bg-green-500/20 border-green-500/30",
  },
  pending: {
    label: "Pending",
    variant: "outline",
    icon: Clock,
    className: "bg-yellow-500/10 text-yellow-600 hover:bg-yellow-500/20 border-yellow-500/30",
  },
  overdue: {
    label: "Overdue",
    variant: "destructive",
    icon: AlertTriangle,
    className: "bg-red-500/10 text-red-600 hover:bg-red-500/20 border-red-500/30",
  },
  processing: {
    label: "Processing",
    variant: "secondary",
    icon: Loader2,
    className: "bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 border-blue-500/30",
  },
  failed: {
    label: "Failed",
    variant: "destructive",
    icon: X,
    className: "bg-red-500/10 text-red-600 hover:bg-red-500/20 border-red-500/30",
  },
};

const pulseTransition = {
  initial: { opacity: 0, scale: 0.8 },
  animate: { 
    opacity: 1, 
    scale: 1,
    boxShadow: [
      "0 0 0 0 rgba(var(--pulse-color, 150, 150, 150), 0.4)",
      "0 0 0 6px rgba(var(--pulse-color, 150, 150, 150), 0)",
      "0 0 0 0 rgba(var(--pulse-color, 150, 150, 150), 0)",
    ],
  },
  exit: { opacity: 0, scale: 0.8 },
  transition: { 
    type: "spring" as const, 
    stiffness: 200, 
    damping: 15,
    boxShadow: { duration: 0.6, times: [0, 0.5, 1] },
  },
};

export function PaymentStatusBadge({ 
  status, 
  size = "default", 
  showIcon = true,
  animate = false 
}: StatusBadgeProps) {
  const config = statusConfig[status];
  const Icon = config.icon;
  const isProcessing = status === "processing";

  const badge = (
    <Badge 
      variant="outline"
      className={`gap-1 ${config.className} ${size === "sm" ? "text-xs px-2 py-0.5" : ""}`}
      data-testid={`badge-status-${status}`}
    >
      {showIcon && (
        <Icon className={`w-3 h-3 ${isProcessing ? "animate-spin" : ""}`} />
      )}
      {config.label}
    </Badge>
  );

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={status}
        initial={pulseTransition.initial}
        animate={pulseTransition.animate}
        exit={pulseTransition.exit}
        transition={pulseTransition.transition}
        className="inline-flex"
      >
        {badge}
      </motion.div>
    </AnimatePresence>
  );
}

interface CollectionProgressBadgeProps {
  paid: number;
  total: number;
  animate?: boolean;
}

export function CollectionProgressBadge({ paid, total, animate = false }: CollectionProgressBadgeProps) {
  const percentage = total > 0 ? Math.round((paid / total) * 100) : 0;
  const isComplete = percentage === 100;
  
  const badge = (
    <Badge 
      variant="outline"
      className={`gap-1.5 ${
        isComplete 
          ? "bg-green-500/10 text-green-600 border-green-500/30" 
          : "bg-primary/10 text-primary border-primary/30"
      }`}
      data-testid="badge-collection-progress"
    >
      {isComplete ? <Check className="w-3 h-3" /> : <DollarSign className="w-3 h-3" />}
      {paid}/{total} ({percentage}%)
    </Badge>
  );

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${paid}-${total}`}
        initial={pulseTransition.initial}
        animate={pulseTransition.animate}
        exit={pulseTransition.exit}
        transition={pulseTransition.transition}
        className="inline-flex"
      >
        {badge}
      </motion.div>
    </AnimatePresence>
  );
}

interface UrgencyBadgeProps {
  daysUntilDue: number;
  animate?: boolean;
}

export function UrgencyBadge({ daysUntilDue, animate = false }: UrgencyBadgeProps) {
  let config: { label: string; className: string; icon: typeof Clock };
  
  if (daysUntilDue <= 0) {
    config = {
      label: "Overdue",
      className: "bg-red-500/10 text-red-600 border-red-500/30",
      icon: AlertTriangle,
    };
  } else if (daysUntilDue <= 3) {
    config = {
      label: `${daysUntilDue}d left`,
      className: "bg-red-500/10 text-red-600 border-red-500/30",
      icon: Clock,
    };
  } else if (daysUntilDue <= 7) {
    config = {
      label: `${daysUntilDue}d left`,
      className: "bg-yellow-500/10 text-yellow-600 border-yellow-500/30",
      icon: Clock,
    };
  } else {
    config = {
      label: `${daysUntilDue}d left`,
      className: "bg-muted text-muted-foreground",
      icon: Clock,
    };
  }

  const Icon = config.icon;
  
  const badge = (
    <Badge 
      variant="outline" 
      className={`gap-1 ${config.className}`}
      data-testid="badge-urgency"
    >
      <Icon className="w-3 h-3" />
      {config.label}
    </Badge>
  );

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={config.label}
        initial={pulseTransition.initial}
        animate={pulseTransition.animate}
        exit={pulseTransition.exit}
        transition={pulseTransition.transition}
        className="inline-flex"
      >
        {badge}
      </motion.div>
    </AnimatePresence>
  );
}
