import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  DollarSign, Trophy, Users, Clock, Check, 
  ArrowRight, ArrowDown, ArrowUp, Sparkles
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { EmptyActivityState } from "./empty-states";

interface Activity {
  id: string;
  type: "payment" | "payout" | "league_created" | "member_joined" | "payout_approved";
  title: string;
  description: string;
  timestamp: Date;
  amount?: number;
  currency?: string;
  leagueName?: string;
  memberName?: string;
  avatarUrl?: string;
}

interface ActivityFeedProps {
  activities?: Activity[];
  isLoading?: boolean;
  formatWithConversion?: (amount: number, currency: string) => string;
}

const activityConfig = {
  payment: {
    icon: ArrowDown,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
  payout: {
    icon: ArrowUp,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  league_created: {
    icon: Trophy,
    color: "text-primary",
    bgColor: "bg-primary/10",
  },
  member_joined: {
    icon: Users,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
  },
  payout_approved: {
    icon: Check,
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
};

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const item = {
  hidden: { opacity: 0, x: -10 },
  show: { opacity: 1, x: 0 },
};

export function ActivityFeed({ activities, isLoading, formatWithConversion }: ActivityFeedProps) {
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-activity-feed">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Recent Activity
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {!activities || activities.length === 0 ? (
          <EmptyActivityState />
        ) : (
          <motion.div
            variants={container}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {activities.map((activity) => {
              const config = activityConfig[activity.type];
              const Icon = config.icon;

              return (
                <motion.div
                  key={activity.id}
                  variants={item}
                  className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 hover-elevate"
                  data-testid={`row-activity-${activity.id}`}
                >
                  <div className={`w-10 h-10 rounded-full ${config.bgColor} flex items-center justify-center flex-shrink-0`}>
                    <Icon className={`w-5 h-5 ${config.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{activity.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{activity.description}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(activity.timestamp), { addSuffix: true })}
                      </span>
                      {activity.amount && formatWithConversion && (
                        <Badge variant="outline" className="text-xs">
                          {formatWithConversion(activity.amount, activity.currency || "USD")}
                        </Badge>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

export function ActivityFeedCompact({ activities, formatWithConversion }: ActivityFeedProps) {
  if (!activities || activities.length === 0) {
    return null;
  }

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-2"
    >
      {activities.slice(0, 3).map((activity) => {
        const config = activityConfig[activity.type];
        const Icon = config.icon;

        return (
          <motion.div
            key={activity.id}
            variants={item}
            className="flex items-center gap-2 text-sm"
          >
            <Icon className={`w-4 h-4 ${config.color}`} />
            <span className="truncate flex-1">{activity.title}</span>
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {formatDistanceToNow(new Date(activity.timestamp), { addSuffix: true })}
            </span>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
