import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Bell, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

function isCategoryEnabled(category?: string): boolean {
  if (!category) return true;
  try {
    const stored = localStorage.getItem("notification_preferences");
    if (!stored) return true;
    const prefs = JSON.parse(stored);
    const keyMap: Record<string, string> = {
      payments: "payments", payouts: "payments",
      bets: "bets", challenges: "bets",
      league: "league", trades: "league", winnings: "league", draft: "league",
      marketplace: "marketplace", claims: "marketplace",
    };
    const prefKey = keyMap[category];
    if (prefKey && prefs[prefKey] === false) return false;
  } catch {}
  return true;
}

export function sendBrowserNotification(title: string, options?: NotificationOptions & { category?: string }) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  if (!localStorage.getItem("push_enabled")) return;
  if (document.visibilityState === "visible") return;
  if (options?.category && !isCategoryEnabled(options.category)) return;

  try {
    const { category: _category, ...notifOptions } = options || {};
    const notification = new Notification(title, {
      icon: "/favicon.png",
      badge: "/favicon.png",
      ...notifOptions,
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
    };

    setTimeout(() => notification.close(), 8000);
  } catch {
  }
}

export function useBrowserNotifications() {
  const { user } = useAuth();
  const lastCountRef = useRef<number | null>(null);

  const { data: unreadData } = useQuery<{ unreadCount: number }>({
    queryKey: ["/api/notifications/unread-count"],
    enabled: !!user && localStorage.getItem("push_enabled") === "true",
    refetchInterval: 30000,
  });

  const { data: latestNotifications } = useQuery<Array<{ id: string; title: string; message: string; isRead: boolean; createdAt: string; category?: string }>>({
    queryKey: ["/api/notifications"],
    enabled: !!user && localStorage.getItem("push_enabled") === "true",
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!unreadData || !latestNotifications) return;
    const currentCount = unreadData.unreadCount;

    if (lastCountRef.current !== null && currentCount > lastCountRef.current) {
      const newCount = currentCount - lastCountRef.current;
      const newest = latestNotifications.find((n) => !n.isRead);
      if (newest) {
        sendBrowserNotification(newest.title, {
          body: newest.message,
          tag: `leaguepay-${newest.id}`,
          category: newest.category,
        });
      } else if (newCount > 0) {
        sendBrowserNotification("LeaguePay", {
          body: `You have ${newCount} new notification${newCount > 1 ? "s" : ""}`,
          tag: "leaguepay-batch",
        });
      }
    }

    lastCountRef.current = currentCount;
  }, [unreadData, latestNotifications]);
}

export function PushNotificationBanner() {
  const [visible, setVisible] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "default") return;
    if (localStorage.getItem("push_enabled")) return;
    if (localStorage.getItem("push_dismissed")) return;
    setVisible(true);
  }, []);

  if (!visible) return null;

  const handleEnable = async () => {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      localStorage.setItem("push_enabled", "true");
      toast({ title: "Notifications enabled!", description: "You'll receive browser alerts for payments, game results, and league updates when this tab is in the background." });
    } else {
      toast({ title: "Notifications blocked", description: "You can enable them later in your browser settings.", variant: "destructive" });
    }
    setVisible(false);
  };

  const handleDismiss = () => {
    localStorage.setItem("push_dismissed", "true");
    setVisible(false);
  };

  return (
    <div
      data-testid="banner-push-notification"
      className="flex items-center justify-between gap-3 rounded-md border bg-card px-4 py-3 mb-6"
    >
      <div className="flex items-center gap-3 min-w-0">
        <Bell className="w-4 h-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-medium" data-testid="text-push-banner-title">
            Enable browser notifications
          </p>
          <p className="text-xs text-muted-foreground" data-testid="text-push-banner-description">
            Get alerts for payment updates, game results, and league activity even when this tab is in the background.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button size="sm" onClick={handleEnable} data-testid="button-enable-notifications">
          Enable
        </Button>
        <Button size="icon" variant="ghost" onClick={handleDismiss} data-testid="button-dismiss-notifications">
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
