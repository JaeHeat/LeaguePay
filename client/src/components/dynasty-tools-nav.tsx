import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { 
  Calculator, Wallet, BarChart3, TrendingUp, 
  ChevronRight
} from "lucide-react";

interface DynastyToolsNavProps {
  currentTool: "trade-calculator" | "portfolio" | "power-rankings" | "valuation";
  sleeperUsername?: string;
  leagueId?: string;
}

const tools = [
  { id: "trade-calculator", label: "Trade Calculator", icon: Calculator, path: "/trade-calculator" },
  { id: "portfolio", label: "Portfolio", icon: Wallet, path: "/dynasty-portfolio" },
  { id: "power-rankings", label: "Power Rankings", icon: BarChart3, path: "/power-rankings" },
  { id: "valuation", label: "Valuation", icon: TrendingUp, path: "/valuation" },
];

export function DynastyToolsNav({ currentTool, sleeperUsername, leagueId }: DynastyToolsNavProps) {
  const [location] = useLocation();
  
  const getPath = (tool: typeof tools[0]) => {
    const params = new URLSearchParams();
    if (sleeperUsername) {
      params.set("user", sleeperUsername);
    }
    if (leagueId && tool.id !== "power-rankings") {
      params.set("league", leagueId);
    }

    if (tool.id === "power-rankings" && leagueId) {
      const qs = params.toString();
      return `/power-rankings/${leagueId}${qs ? `?${qs}` : ""}`;
    }

    const qs = params.toString();
    return `${tool.path}${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-wrap items-center gap-1 p-1 bg-muted/50 rounded-lg mb-6">
      {tools.map((tool) => {
        const Icon = tool.icon;
        const isActive = tool.id === currentTool;
        
        return (
          <Link key={tool.id} href={getPath(tool)}>
            <Button
              variant={isActive ? "secondary" : "ghost"}
              size="sm"
              className={`gap-2 ${isActive ? "bg-background shadow-sm" : ""}`}
              data-testid={`nav-${tool.id}`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tool.label}</span>
            </Button>
          </Link>
        );
      })}
    </div>
  );
}

export function DynastyToolsBreadcrumb({ 
  items 
}: { 
  items: Array<{ label: string; href?: string }> 
}) {
  return (
    <nav className="flex items-center gap-1 text-sm text-muted-foreground mb-4">
      {items.map((item, idx) => (
        <span key={idx} className="flex items-center gap-1">
          {idx > 0 && <ChevronRight className="w-3 h-3" />}
          {item.href ? (
            <Link href={item.href} className="hover:text-foreground transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className="text-foreground">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
