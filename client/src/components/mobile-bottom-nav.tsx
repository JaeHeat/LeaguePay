import { useLocation, Link } from "wouter";
import { Home, Trophy, Wallet, Store, Bell, MoreHorizontal, Calculator, Crown, Briefcase, BarChart3, Grid3X3, Dice5, TrendingUp, Award, Medal, User, HelpCircle, ListPlus, Shuffle, BellRing } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const mainTabs = [
  { label: "Home", icon: Home, path: "/" },
  { label: "Leagues", icon: Trophy, path: "/dashboard" },
  { label: "Alerts", icon: Bell, path: "/notifications", badge: true },
  { label: "Wallet", icon: Wallet, path: "/wallet" },
];

const moreDynastyItems = [
  { label: "Trade Calculator", path: "/trade-calculator", icon: Calculator },
  { label: "Dynasty Valuation", path: "/valuation", icon: Crown },
  { label: "Dynasty Portfolio", path: "/dynasty-portfolio", icon: Briefcase },
  { label: "Power Rankings", path: "/power-rankings", icon: BarChart3 },
];

const moreGamesItems = [
  { label: "Super Bowl Squares", path: "/squares", icon: Grid3X3 },
  { label: "Draft Lottery", path: "/draft-lottery", icon: Dice5 },
  { label: "Draft Randomizer", path: "/randomizer", icon: Shuffle },
  { label: "Playoff Odds", path: "/playoff-odds", icon: TrendingUp },
];

const moreStatsItems = [
  { label: "Career Stats", path: "/career", icon: Award },
  { label: "Leaderboard", path: "/leaderboard", icon: Medal },
];

const moreMarketItems = [
  { label: "Marketplace", path: "/marketplace", icon: Store },
];

const moreAccountItems = [
  { label: "Profile", path: "/profile", icon: User },
  { label: "Notifications", path: "/notifications", icon: BellRing },
  { label: "Support", path: "/support", icon: HelpCircle },
];

const allMoreItems = [...moreDynastyItems, ...moreGamesItems, ...moreStatsItems, ...moreMarketItems, ...moreAccountItems];

export function MobileBottomNav() {
  const isMobile = useIsMobile();
  const { user } = useAuth();
  const [location] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const { data: unreadData } = useQuery<{ unreadCount: number }>({
    queryKey: ["/api/notifications/unread-count"],
    enabled: !!user,
    refetchInterval: 30000,
  });
  const unreadCount = unreadData?.unreadCount ?? 0;

  if (!isMobile || !user) return null;

  const isActive = (path: string) => {
    if (path === "/" && location === "/") return true;
    if (path === "/dashboard" && (location === "/dashboard" || location.startsWith("/leagues"))) return true;
    if (path !== "/" && path !== "/dashboard" && location.startsWith(path)) return true;
    return false;
  };

  const isMoreActive = allMoreItems.some((item) => location.startsWith(item.path));
  const badgeText = unreadCount >= 10 ? "9+" : String(unreadCount);

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background"
      data-testid="mobile-bottom-nav"
    >
      <div className="flex items-center justify-around">
        {mainTabs.map((tab) => {
          const active = isActive(tab.path);
          const showBadge = (tab as any).badge && unreadCount > 0;
          return (
            <Link
              key={tab.path}
              href={tab.path}
              data-testid={`nav-tab-${tab.label.toLowerCase()}`}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition-colors relative ${
                active
                  ? "text-primary"
                  : "text-muted-foreground"
              }`}
            >
              {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-primary" />}
              <div className="relative">
                <tab.icon className={`h-5 w-5 ${active ? "scale-110" : ""} transition-transform`} />
                {showBadge && (
                  <span
                    className="absolute -top-1.5 -right-2 flex items-center justify-center min-w-[16px] h-[16px] rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold px-0.5"
                    data-testid="badge-mobile-notification-count"
                  >
                    {badgeText}
                  </span>
                )}
              </div>
              <span>{tab.label}</span>
            </Link>
          );
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              data-testid="nav-tab-more"
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition-colors ${
                isMoreActive
                  ? "text-primary"
                  : "text-muted-foreground"
              }`}
            >
              <MoreHorizontal className="h-5 w-5" />
              <span>More</span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-xl">
            <SheetHeader>
              <SheetTitle>More</SheetTitle>
            </SheetHeader>
            <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
              <MoreSection
                title="Dynasty & Tools"
                items={moreDynastyItems}
                location={location}
                onClose={() => setMoreOpen(false)}
                sectionIcon={Crown}
              />
              <MoreSection
                title="Games & Contests"
                items={moreGamesItems}
                location={location}
                onClose={() => setMoreOpen(false)}
                sectionIcon={Dice5}
              />
              <MoreSection
                title="Stats & Rankings"
                items={moreStatsItems}
                location={location}
                onClose={() => setMoreOpen(false)}
                sectionIcon={Award}
              />
              <MoreSection
                title="Marketplace"
                items={moreMarketItems}
                location={location}
                onClose={() => setMoreOpen(false)}
                sectionIcon={Store}
              />
              <MoreSection
                title="Account & Settings"
                items={moreAccountItems}
                location={location}
                onClose={() => setMoreOpen(false)}
                sectionIcon={User}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}

function MoreSection({
  title,
  items,
  location,
  onClose,
  sectionIcon: SectionIcon,
}: {
  title: string;
  items: { label: string; path: string; icon: React.ComponentType<{ className?: string }> }[];
  location: string;
  onClose: () => void;
  sectionIcon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div data-testid={`nav-more-section-${title.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-center gap-1.5 px-1 mb-2">
        {SectionIcon && <SectionIcon className="h-3.5 w-3.5 text-muted-foreground" />}
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider" data-testid={`text-section-header-${title.toLowerCase().replace(/\s+/g, "-")}`}>
          {title}
        </h3>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {items.map((item) => (
          <Link
            key={item.path}
            href={item.path}
            data-testid={`nav-more-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
            onClick={onClose}
            className={`flex items-center gap-2 rounded-md p-3 text-sm hover-elevate ${
              location.startsWith(item.path)
                ? "bg-primary/10 text-primary"
                : "text-foreground"
            }`}
          >
            <item.icon className="h-4 w-4 flex-shrink-0" />
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
      <div className="border-b mt-3" />
    </div>
  );
}
