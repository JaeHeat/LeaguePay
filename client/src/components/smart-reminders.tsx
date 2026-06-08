import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bell, Clock, AlertTriangle, Calendar, Zap, Users } from "lucide-react";
import { formatDistanceToNow, differenceInDays, isPast } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import type { Member } from "@shared/schema";

interface SmartRemindersProps {
  members: Member[];
  draftDate?: string | null;
  leagueName: string;
  onSendReminder: (memberIds: string[]) => void;
  isLoading?: boolean;
}

interface ReminderSuggestion {
  member: Member;
  urgency: "critical" | "high" | "medium" | "low";
  reason: string;
  daysUntilDeadline?: number;
}

export function SmartReminders({ 
  members, 
  draftDate, 
  leagueName,
  onSendReminder,
  isLoading = false
}: SmartRemindersProps) {
  const suggestions = useMemo(() => {
    const unpaidMembers = members.filter(m => m.paymentStatus !== "paid");
    if (unpaidMembers.length === 0) return [];

    const draftDateObj = draftDate ? new Date(draftDate) : null;
    const daysUntilDraft = draftDateObj ? differenceInDays(draftDateObj, new Date()) : null;
    const isDraftPast = draftDateObj ? isPast(draftDateObj) : false;

    return unpaidMembers.map((member): ReminderSuggestion => {
      let urgency: ReminderSuggestion["urgency"] = "low";
      let reason = "Payment pending";

      if (isDraftPast) {
        urgency = "critical";
        reason = "Draft has passed - immediate action needed";
      } else if (daysUntilDraft !== null) {
        if (daysUntilDraft <= 1) {
          urgency = "critical";
          reason = "Draft is tomorrow or today!";
        } else if (daysUntilDraft <= 3) {
          urgency = "high";
          reason = `Draft in ${daysUntilDraft} days`;
        } else if (daysUntilDraft <= 7) {
          urgency = "medium";
          reason = `Draft in ${daysUntilDraft} days`;
        } else {
          urgency = "low";
          reason = `Draft in ${daysUntilDraft} days`;
        }
      }

      return {
        member,
        urgency,
        reason,
        daysUntilDeadline: daysUntilDraft ?? undefined
      };
    }).sort((a, b) => {
      const urgencyOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    });
  }, [members, draftDate]);

  const criticalCount = suggestions.filter(s => s.urgency === "critical").length;
  const highCount = suggestions.filter(s => s.urgency === "high").length;

  const getUrgencyColor = (urgency: ReminderSuggestion["urgency"]) => {
    switch (urgency) {
      case "critical": return "bg-red-500/10 text-red-600 border-red-500/30";
      case "high": return "bg-orange-500/10 text-orange-600 border-orange-500/30";
      case "medium": return "bg-yellow-500/10 text-yellow-600 border-yellow-500/30";
      case "low": return "bg-blue-500/10 text-blue-600 border-blue-500/30";
    }
  };

  const getUrgencyIcon = (urgency: ReminderSuggestion["urgency"]) => {
    switch (urgency) {
      case "critical": return <AlertTriangle className="w-4 h-4" />;
      case "high": return <Zap className="w-4 h-4" />;
      case "medium": return <Clock className="w-4 h-4" />;
      case "low": return <Calendar className="w-4 h-4" />;
    }
  };

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <Card data-testid="card-smart-reminders">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Bell className="w-5 h-5" />
              Smart Reminders
            </CardTitle>
            <CardDescription>
              {criticalCount > 0 && (
                <span className="text-red-500 font-medium">{criticalCount} critical</span>
              )}
              {criticalCount > 0 && highCount > 0 && " · "}
              {highCount > 0 && (
                <span className="text-orange-500 font-medium">{highCount} high priority</span>
              )}
              {(criticalCount === 0 && highCount === 0) && (
                <span>{suggestions.length} members need reminders</span>
              )}
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() => onSendReminder(suggestions.map(s => s.member.id))}
            disabled={isLoading}
            data-testid="button-remind-all"
          >
            <Users className="w-4 h-4 mr-2" />
            Remind All ({suggestions.length})
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          <AnimatePresence>
            {suggestions.slice(0, 5).map((suggestion, index) => (
              <motion.div
                key={suggestion.member.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ delay: index * 0.05 }}
                className={`flex items-center justify-between p-3 rounded-md border ${getUrgencyColor(suggestion.urgency)}`}
                data-testid={`reminder-${suggestion.member.id}`}
              >
                <div className="flex items-center gap-3">
                  <Avatar className="w-8 h-8">
                    <AvatarImage src={suggestion.member.avatarUrl || undefined} />
                    <AvatarFallback className="text-xs">
                      {suggestion.member.displayName.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium text-sm">{suggestion.member.displayName}</p>
                    <div className="flex items-center gap-1 text-xs">
                      {getUrgencyIcon(suggestion.urgency)}
                      <span>{suggestion.reason}</span>
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onSendReminder([suggestion.member.id])}
                  disabled={isLoading}
                  data-testid={`button-remind-${suggestion.member.id}`}
                >
                  <Bell className="w-4 h-4" />
                </Button>
              </motion.div>
            ))}
          </AnimatePresence>
          {suggestions.length > 5 && (
            <p className="text-xs text-muted-foreground text-center pt-2">
              +{suggestions.length - 5} more members
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
