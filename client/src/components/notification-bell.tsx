import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Bell, Check, CheckCheck, ExternalLink, Moon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow } from "date-fns";
import { Link } from "wouter";
import { useBrowserNotifications } from "@/components/push-notification-banner";

interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  actionUrl?: string;
  actionText?: string;
  category?: string;
}

export function NotificationBell() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();

  useBrowserNotifications();

  const { data: unreadData } = useQuery<{ unreadCount: number }>({
    queryKey: ["/api/notifications/unread-count"],
    enabled: !!user,
    refetchInterval: 30000,
  });
  const unreadCount = unreadData?.unreadCount ?? 0;

  const { data: notifications = [], isLoading: isLoadingNotifications } = useQuery<Notification[]>({
    queryKey: ["/api/notifications"],
    enabled: !!user && open,
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/notifications/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/notifications/read-all");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
    },
  });

  const snoozeMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/notifications/${id}/snooze`, { days: 3 });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications/unread-count"] });
      toast({ title: "Snoozed", description: "Notification snoozed for 3 days" });
    },
  });

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
    if (notification.actionUrl) {
      setOpen(false);
      setLocation(notification.actionUrl);
    }
  };

  const handleActionClick = (e: React.MouseEvent, notification: Notification) => {
    e.stopPropagation();
    if (!notification.isRead) {
      markAsReadMutation.mutate(notification.id);
    }
    if (notification.actionUrl) {
      setOpen(false);
      setLocation(notification.actionUrl);
    }
  };

  if (!user) return null;

  const displayedNotifications = notifications.slice(0, 10);
  const badgeText = unreadCount >= 10 ? "9+" : String(unreadCount);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          data-testid="button-notification-bell"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <>
              <span
                className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1 z-10"
                data-testid="badge-notification-count"
              >
                {badgeText}
              </span>
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-destructive animate-ping opacity-60" />
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0" data-testid="popover-notifications">
        <div className="flex items-center justify-between gap-2 p-3 border-b">
          <h4 className="font-semibold text-sm">Notifications</h4>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markAllReadMutation.mutate()}
              disabled={markAllReadMutation.isPending}
              data-testid="button-mark-all-read"
            >
              <CheckCheck className="w-3 h-3 mr-1" />
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {isLoadingNotifications ? (
            <div className="p-3 space-y-3" data-testid="skeleton-notifications">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-2 w-2 rounded-full" />
                      <Skeleton className="h-3.5 w-32" />
                    </div>
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 gap-3" data-testid="text-no-notifications">
              <Bell className="w-10 h-10 text-muted-foreground/50" />
              <p className="text-sm font-medium text-muted-foreground">No notifications yet</p>
              <p className="text-xs text-muted-foreground/70 text-center">You will see payment updates, bet results, and league activity here</p>
            </div>
          ) : (
            displayedNotifications.map((notification) => (
              <button
                key={notification.id}
                className={`group w-full text-left p-3 border-b last:border-b-0 hover-elevate transition-colors ${
                  !notification.isRead ? "bg-muted/50" : ""
                } ${notification.actionUrl ? "cursor-pointer" : ""}`}
                onClick={() => handleNotificationClick(notification)}
                data-testid={`notification-item-${notification.id}`}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {!notification.isRead && (
                        <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                      )}
                      <span className="font-medium text-sm truncate" data-testid={`text-notification-title-${notification.id}`}>
                        {notification.title}
                      </span>
                      {notification.category && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 no-default-active-elevate" data-testid={`badge-notification-category-${notification.id}`}>
                          {notification.category}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2" data-testid={`text-notification-message-${notification.id}`}>
                      {notification.message}
                    </p>
                    {notification.actionText && notification.actionUrl && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary mt-1.5 hover:underline"
                        onClick={(e) => handleActionClick(e, notification)}
                        data-testid={`link-notification-action-${notification.id}`}
                      >
                        {notification.actionText}
                        <ExternalLink className="w-3 h-3" />
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground/70 mt-1 block">
                      {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  <button
                    className="ml-1 p-1 rounded hover:bg-muted transition-colors flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100"
                    title="Snooze 3 days"
                    onClick={(e) => { e.stopPropagation(); snoozeMutation.mutate(notification.id); }}
                    data-testid={`button-snooze-notification-${notification.id}`}
                  >
                    <Moon className="w-3 h-3 text-muted-foreground" />
                  </button>
                </div>
              </button>
            ))
          )}
        </div>
        <div className="p-2 border-t">
          <Link href="/notifications" onClick={() => setOpen(false)}>
            <Button variant="ghost" size="sm" className="w-full" data-testid="link-view-all-notifications">
              View All Notifications
            </Button>
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
