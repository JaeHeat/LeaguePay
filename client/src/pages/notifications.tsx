import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Bell,
  CheckCheck,
  ArrowLeft,
  DollarSign,
  ShoppingBag,
  ArrowRightLeft,
  Trophy,
  Inbox,
  Trash2,
  Settings,
  Gamepad2,
  Users,
  ChevronDown,
  BellOff,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow, isToday, isYesterday, differenceInDays } from "date-fns";

interface NotificationPreferences {
  payments: boolean;
  bets: boolean;
  league: boolean;
  marketplace: boolean;
}

const STORAGE_KEY = "notification_preferences";

const DEFAULT_PREFERENCES: NotificationPreferences = {
  payments: true,
  bets: true,
  league: true,
  marketplace: true,
};

function loadPreferences(): NotificationPreferences {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_PREFERENCES, ...parsed };
    }
  } catch {}
  return { ...DEFAULT_PREFERENCES };
}

function savePreferencesLocal(prefs: NotificationPreferences) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

function getCategoryPreferenceKey(category: string): keyof NotificationPreferences | null {
  switch (category) {
    case "payments":
    case "payouts":
      return "payments";
    case "bets":
    case "challenges":
      return "bets";
    case "league":
    case "trades":
    case "winnings":
    case "draft":
      return "league";
    case "marketplace":
      return "marketplace";
    default:
      return null;
  }
}

interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  leagueId: string | null;
  leagueName: string | null;
  amount: number | null;
  isRead: boolean;
  actionUrl: string | null;
  actionText: string | null;
  category: string;
  createdAt: string;
}

const CATEGORY_TABS = [
  { value: "all", label: "All", icon: Bell },
  { value: "payments", label: "Payments", icon: DollarSign },
  { value: "marketplace", label: "Marketplace", icon: ShoppingBag },
  { value: "trades", label: "Trades", icon: ArrowRightLeft },
  { value: "winnings", label: "Winnings", icon: Trophy },
] as const;

function getCategoryIcon(category: string) {
  switch (category) {
    case "payments":
    case "payouts":
      return <DollarSign className="w-4 h-4" />;
    case "marketplace":
      return <ShoppingBag className="w-4 h-4" />;
    case "trades":
      return <ArrowRightLeft className="w-4 h-4" />;
    case "winnings":
      return <Trophy className="w-4 h-4" />;
    default:
      return <Bell className="w-4 h-4" />;
  }
}

function getCategoryBadgeVariant(category: string) {
  switch (category) {
    case "payments":
    case "payouts":
      return "bg-blue-500/10 text-blue-500 border-blue-500/30";
    case "marketplace":
      return "bg-purple-500/10 text-purple-500 border-purple-500/30";
    case "trades":
      return "bg-orange-500/10 text-orange-500 border-orange-500/30";
    case "winnings":
      return "bg-green-500/10 text-green-500 border-green-500/30";
    default:
      return "";
  }
}

function getTimePeriod(dateStr: string): string {
  const date = new Date(dateStr);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (differenceInDays(new Date(), date) <= 7) return "This Week";
  return "Earlier";
}

function groupByTimePeriod(items: Notification[]): { period: string; notifications: Notification[] }[] {
  const order = ["Today", "Yesterday", "This Week", "Earlier"];
  const groups: Record<string, Notification[]> = {};

  for (const item of items) {
    const period = getTimePeriod(item.createdAt);
    if (!groups[period]) groups[period] = [];
    groups[period].push(item);
  }

  return order
    .filter((period) => groups[period]?.length > 0)
    .map((period) => ({ period, notifications: groups[period] }));
}

const PREFERENCE_CATEGORIES = [
  { key: "payments" as const, label: "Payments", description: "Payment confirmations, reminders, and payout updates", icon: DollarSign },
  { key: "bets" as const, label: "Bets & Games", description: "Side bet challenges, results, and weekly challenges", icon: Gamepad2 },
  { key: "league" as const, label: "League Updates", description: "League activity, draft updates, and commissioner actions", icon: Users },
  { key: "marketplace" as const, label: "Marketplace", description: "Listing activity, claims, and marketplace alerts", icon: ShoppingBag },
];

export default function NotificationsPage() {
  usePageMeta({ title: "Notifications | LeaguePay", description: "View and manage your league notifications and alerts." });
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("all");

  const [preferences, setPreferences] = useState<NotificationPreferences>(loadPreferences);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(() => localStorage.getItem("push_enabled") === "true");

  const { data: serverPrefs } = useQuery<NotificationPreferences>({
    queryKey: ["/api/notification-preferences"],
    enabled: !!user,
  });

  useEffect(() => {
    if (serverPrefs) {
      setPreferences(serverPrefs);
      savePreferencesLocal(serverPrefs);
    }
  }, [serverPrefs]);

  useEffect(() => {
    if (!user) {
      setLocation("/auth?returnUrl=/notifications");
    }
  }, [user, setLocation]);

  const updatePrefsMutation = useMutation({
    mutationFn: async (update: Partial<NotificationPreferences>) => {
      await apiRequest("PATCH", "/api/notification-preferences", update);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notification-preferences"] });
    },
  });

  const handlePushToggle = async (checked: boolean) => {
    if (checked) {
      if (!("Notification" in window)) {
        toast({ title: "Not supported", description: "Your browser does not support notifications.", variant: "destructive" });
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        localStorage.setItem("push_enabled", "true");
        localStorage.removeItem("push_dismissed");
        setPushEnabled(true);
        toast({ title: "Browser notifications enabled", description: "You'll receive alerts when this tab is in the background." });
      } else {
        toast({ title: "Permission denied", description: "Enable notifications in your browser settings first.", variant: "destructive" });
      }
    } else {
      localStorage.removeItem("push_enabled");
      setPushEnabled(false);
      toast({ title: "Browser notifications disabled" });
    }
  };

  const handlePreferenceToggle = useCallback((key: keyof NotificationPreferences, checked: boolean) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: checked };
      savePreferencesLocal(next);
      return next;
    });
    if (user) {
      updatePrefsMutation.mutate({ [key]: checked });
    }
  }, [user, updatePrefsMutation]);

  const { data: notifications = [], isLoading } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    enabled: !!user,
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/notifications/read-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["/api/notifications/unread-count"],
      });
    },
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["/api/notifications/unread-count"],
      });
    },
  });

  const clearAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/notifications/read");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["/api/notifications/unread-count"],
      });
      toast({
        title: "Cleared",
        description: "All read notifications have been removed.",
      });
    },
  });

  const markAsUnreadMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/notifications/${id}/unread`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const snoozeMutation = useMutation({
    mutationFn: async ({ id, days }: { id: string; days: number }) => {
      await apiRequest("POST", `/api/notifications/${id}/snooze`, { days });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
      toast({ title: "Notification snoozed", description: "We'll remind you again in 3 days." });
    },
    onError: () => toast({ title: "Error", description: "Could not snooze notification", variant: "destructive" }),
  });

  const preferenceFiltered = notifications.filter((n) => {
    const prefKey = getCategoryPreferenceKey(n.category);
    if (prefKey && !preferences[prefKey]) return false;
    return true;
  });

  const filtered =
    activeTab === "all"
      ? preferenceFiltered
      : preferenceFiltered.filter((n) => {
          if (activeTab === "payments")
            return n.category === "payments" || n.category === "payouts";
          return n.category === activeTab;
        });

  const unreadCount = preferenceFiltered.filter((n) => !n.isRead).length;
  const readCount = preferenceFiltered.filter((n) => n.isRead).length;
  const grouped = groupByTimePeriod(filtered);
  const disabledCount = Object.values(preferences).filter((v) => !v).length;

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
    if (notification.actionUrl) {
      setLocation(notification.actionUrl);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <Breadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Notifications" },
          ]}
        />

        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setLocation("/dashboard")}
            data-testid="button-back"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold" data-testid="text-page-title">
              Notifications
            </h1>
            <p className="text-muted-foreground text-sm">
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`
                : "You're all caught up"}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {readCount > 0 && (
              <Button
                variant="outline"
                onClick={() => clearAllReadMutation.mutate()}
                disabled={clearAllReadMutation.isPending}
                data-testid="button-clear-all-read"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear All Read
              </Button>
            )}
            {unreadCount > 0 && (
              <Button
                variant="outline"
                onClick={() => markAllReadMutation.mutate()}
                disabled={markAllReadMutation.isPending}
                data-testid="button-mark-all-read"
              >
                <CheckCheck className="w-4 h-4 mr-2" />
                Mark all read
              </Button>
            )}
          </div>
        </div>

        <Collapsible open={prefsOpen} onOpenChange={setPrefsOpen}>
          <Card data-testid="card-notification-preferences">
            <CollapsibleTrigger asChild>
              <button className="w-full text-left" data-testid="button-toggle-preferences">
                <CardHeader className="flex flex-row items-center justify-between gap-2 p-4">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-muted-foreground" />
                    <CardTitle className="text-sm font-medium">Preferences</CardTitle>
                    {disabledCount > 0 && (
                      <Badge variant="secondary" data-testid="badge-disabled-count">
                        {disabledCount} hidden
                      </Badge>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-muted-foreground transition-transform ${prefsOpen ? "rotate-180" : ""}`}
                  />
                </CardHeader>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="pt-0 pb-4 px-4 space-y-3" data-testid="content-notification-preferences">
                <div className="flex items-center justify-between gap-4" data-testid="pref-row-browser-push">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                      <Bell className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <Label htmlFor="pref-browser-push" className="text-sm font-medium cursor-pointer">
                        Browser Notifications
                      </Label>
                      <p className="text-xs text-muted-foreground">Receive browser alerts when this tab is in the background</p>
                    </div>
                  </div>
                  <Switch
                    id="pref-browser-push"
                    checked={pushEnabled}
                    onCheckedChange={handlePushToggle}
                    data-testid="switch-pref-browser-push"
                  />
                </div>
                <div className="border-t pt-3 mt-1" />
                {PREFERENCE_CATEGORIES.map((cat) => (
                  <div key={cat.key} className="flex items-center justify-between gap-4" data-testid={`pref-row-${cat.key}`}>
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                        <cat.icon className="w-4 h-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <Label htmlFor={`pref-${cat.key}`} className="text-sm font-medium cursor-pointer">
                          {cat.label}
                        </Label>
                        <p className="text-xs text-muted-foreground">{cat.description}</p>
                      </div>
                    </div>
                    <Switch
                      id={`pref-${cat.key}`}
                      checked={preferences[cat.key]}
                      onCheckedChange={(checked) => handlePreferenceToggle(cat.key, checked)}
                      data-testid={`switch-pref-${cat.key}`}
                    />
                  </div>
                ))}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList
            className="w-full flex flex-wrap gap-1"
            data-testid="tabs-category-filter"
          >
            {CATEGORY_TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex items-center gap-1.5"
                data-testid={`tab-${tab.value}`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {isLoading ? (
          <div className="space-y-3" data-testid="loading-notifications">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <Skeleton className="w-9 h-9 rounded-full flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-2/3" />
                      <Skeleton className="h-3 w-1/4" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-12 flex flex-col items-center gap-3">
              <Inbox className="w-12 h-12 text-muted-foreground" />
              <p
                className="text-muted-foreground font-medium"
                data-testid="text-empty-notifications"
              >
                {activeTab === "all"
                  ? "No notifications yet"
                  : `No ${activeTab} notifications`}
              </p>
              <p className="text-sm text-muted-foreground/70">
                We'll notify you when something happens
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4" data-testid="list-notifications">
            {grouped.map((group) => (
              <div key={group.period}>
                <div className="flex items-center gap-3 mb-2" data-testid={`section-header-${group.period.toLowerCase().replace(/\s+/g, "-")}`}>
                  <span className="text-sm font-semibold">{group.period}</span>
                  <div className="flex-1 h-px bg-border" />
                </div>
                <div className="space-y-2">
                  {group.notifications.map((notification) => (
                    <Card
                      key={notification.id}
                      className={`${notification.actionUrl ? "cursor-pointer hover-elevate" : ""} ${
                        !notification.isRead ? "border-primary/20" : ""
                      }`}
                      data-testid={`notification-item-${notification.id}`}
                    >
                      <button
                        className="w-full text-left"
                        onClick={() => handleNotificationClick(notification)}
                        data-testid={`button-notification-${notification.id}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                                !notification.isRead
                                  ? "bg-primary/10 text-primary"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {getCategoryIcon(notification.category)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`font-medium text-sm ${!notification.isRead ? "" : "text-muted-foreground"}`}
                                  data-testid={`text-notification-title-${notification.id}`}
                                >
                                  {notification.title}
                                </span>
                                {!notification.isRead && (
                                  <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                )}
                                <Badge
                                  variant="outline"
                                  className={`text-xs ${getCategoryBadgeVariant(notification.category)}`}
                                  data-testid={`badge-category-${notification.id}`}
                                >
                                  {notification.category}
                                </Badge>
                              </div>
                              <p
                                className="text-sm text-muted-foreground mt-1"
                                data-testid={`text-notification-message-${notification.id}`}
                              >
                                {notification.message}
                              </p>
                              <div className="flex items-center gap-3 mt-2 flex-wrap">
                                <span className="text-xs text-muted-foreground/70">
                                  {notification.createdAt &&
                                    formatDistanceToNow(
                                      new Date(notification.createdAt),
                                      { addSuffix: true },
                                    )}
                                </span>
                                {notification.leagueName && (
                                  <span className="text-xs text-muted-foreground/70">
                                    {notification.leagueName}
                                  </span>
                                )}
                                {notification.amount != null && (
                                  <span className="text-xs font-medium text-green-500">
                                    ${(notification.amount / 100).toFixed(2)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </button>
                      <div className="px-4 pb-2 flex items-center justify-between gap-2">
                        <button
                          className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                          onClick={(e) => { e.stopPropagation(); snoozeMutation.mutate({ id: notification.id, days: 3 }); }}
                          disabled={snoozeMutation.isPending}
                          data-testid={`button-snooze-${notification.id}`}
                        >
                          <BellOff className="w-3 h-3" />
                          Snooze 3 days
                        </button>
                        {notification.isRead && (
                          <button
                            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                            onClick={(e) => { e.stopPropagation(); markAsUnreadMutation.mutate(notification.id); }}
                            data-testid={`button-mark-unread-${notification.id}`}
                          >
                            Mark as unread
                          </button>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
