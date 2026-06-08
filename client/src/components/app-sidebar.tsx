import { Home, Trophy, Globe, Grid3X3, Search, BarChart3, Wallet, Dices, TrendingUp, Calculator, Crown, HelpCircle, Shuffle, User, LifeBuoy, Shield } from "lucide-react";
import { Link, useLocation } from "wouter";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Dashboard", url: "/", icon: Home },
  { title: "Wallet", url: "/wallet", icon: Wallet },
  { title: "Career Stats", url: "/career", icon: Trophy },
  { title: "Leaderboard", url: "/leaderboard", icon: Globe },
  { title: "Profile", url: "/profile", icon: User },
  { title: "Support", url: "/support", icon: LifeBuoy },
];

const featuresItems = [
  { title: "Marketplace", url: "/marketplace", icon: Search },
  { title: "Super Bowl Squares", url: "/squares", icon: Grid3X3 },
  { title: "Draft Randomizer", url: "/randomizer", icon: Shuffle },
  { title: "Dynasty Valuation", url: "/valuation", icon: TrendingUp },
  { title: "Trade Calculator", url: "/trade-calculator", icon: Calculator },
  { title: "Power Rankings", url: "/power-rankings", icon: Crown },
  { title: "Playoff Odds", url: "/playoff-odds", icon: BarChart3 },
  { title: "Draft Lottery", url: "/draft-lottery", icon: Dices },
];

const adminItems = [
  { title: "Admin", url: "/admin", icon: Shield },
];

export function AppSidebar() {
  const [location] = useLocation();

  return (
    <Sidebar>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild data-active={location === item.url} data-testid={`sidebar-link-${item.title.toLowerCase().replace(/\s+/g, "-")}`}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Features</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {featuresItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild data-active={location === item.url} data-testid={`sidebar-link-${item.title.toLowerCase().replace(/\s+/g, "-")}`}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Management</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild data-active={location === item.url} data-testid={`sidebar-link-${item.title.toLowerCase().replace(/\s+/g, "-")}`}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => window.dispatchEvent(new CustomEvent("leaguepay:open-welcome"))}
              data-testid="sidebar-link-getting-started"
            >
              <HelpCircle />
              <span>Getting Started</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center justify-between gap-2 px-2">
          <span className="text-xs text-muted-foreground">Theme</span>
          <ThemeToggle />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
