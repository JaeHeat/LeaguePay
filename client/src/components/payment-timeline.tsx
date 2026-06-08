import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Check, Clock, DollarSign, ArrowDown, ArrowUp, 
  Trophy, Calendar, Sparkles
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";

interface TimelineEvent {
  id: string;
  type: "payment_received" | "payout_sent" | "league_created" | "dues_reminder" | "season_ended";
  title: string;
  description?: string;
  timestamp: Date;
  amount?: number;
  currency?: string;
  status?: "completed" | "pending";
}

interface PaymentTimelineProps {
  events: TimelineEvent[];
  formatWithConversion?: (amount: number, currency: string) => string;
}

const eventConfig: Record<TimelineEvent["type"], {
  icon: typeof Check;
  color: string;
  bgColor: string;
  borderColor: string;
}> = {
  payment_received: {
    icon: ArrowDown,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
    borderColor: "border-green-500",
  },
  payout_sent: {
    icon: ArrowUp,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    borderColor: "border-blue-500",
  },
  league_created: {
    icon: Trophy,
    color: "text-primary",
    bgColor: "bg-primary/10",
    borderColor: "border-primary",
  },
  dues_reminder: {
    icon: Clock,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500/10",
    borderColor: "border-yellow-500",
  },
  season_ended: {
    icon: Sparkles,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
    borderColor: "border-purple-500",
  },
};

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const item = {
  hidden: { opacity: 0, x: -20 },
  show: { opacity: 1, x: 0 },
};

export function PaymentTimeline({ events, formatWithConversion }: PaymentTimelineProps) {
  if (!events || events.length === 0) {
    return (
      <Card data-testid="card-payment-timeline">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" />
            Payment Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="py-8 text-center text-muted-foreground">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No payment history yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-payment-timeline">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" />
          Payment Timeline
        </CardTitle>
      </CardHeader>
      <CardContent>
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="relative"
        >
          <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
          
          {events.map((event, idx) => {
            const config = eventConfig[event.type];
            const Icon = config.icon;
            const isLast = idx === events.length - 1;

            return (
              <motion.div
                key={event.id}
                variants={item}
                className={`relative pl-10 ${isLast ? "" : "pb-6"}`}
                data-testid={`row-timeline-${event.id}`}
              >
                <div className={`absolute left-0 top-0 w-8 h-8 rounded-full ${config.bgColor} flex items-center justify-center border-2 ${config.borderColor} bg-background`}>
                  <Icon className={`w-4 h-4 ${config.color}`} />
                </div>

                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">{event.title}</p>
                    {event.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {event.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {format(new Date(event.timestamp), "MMM d, yyyy 'at' h:mm a")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {event.amount && formatWithConversion && (
                      <Badge 
                        variant="outline" 
                        className={`${
                          event.type === "payment_received" 
                            ? "bg-green-500/10 text-green-600 border-green-500/30" 
                            : event.type === "payout_sent"
                            ? "bg-blue-500/10 text-blue-600 border-blue-500/30"
                            : ""
                        }`}
                      >
                        {event.type === "payout_sent" ? "-" : "+"}
                        {formatWithConversion(event.amount, event.currency || "USD")}
                      </Badge>
                    )}
                    {event.status === "pending" && (
                      <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/30">
                        <Clock className="w-3 h-3 mr-1" />
                        Pending
                      </Badge>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </CardContent>
    </Card>
  );
}

export function PaymentTimelineCompact({ events, formatWithConversion }: PaymentTimelineProps) {
  if (!events || events.length === 0) {
    return null;
  }

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-3"
    >
      {events.slice(0, 5).map((event) => {
        const config = eventConfig[event.type];
        const Icon = config.icon;

        return (
          <motion.div
            key={event.id}
            variants={item}
            className="flex items-center gap-3"
          >
            <div className={`w-8 h-8 rounded-full ${config.bgColor} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-4 h-4 ${config.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{event.title}</p>
              <p className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
              </p>
            </div>
            {event.amount && formatWithConversion && (
              <span className={`text-sm font-medium ${
                event.type === "payment_received" ? "text-green-500" : "text-blue-500"
              }`}>
                {event.type === "payout_sent" ? "-" : "+"}
                {formatWithConversion(event.amount, event.currency || "USD")}
              </span>
            )}
          </motion.div>
        );
      })}
    </motion.div>
  );
}
