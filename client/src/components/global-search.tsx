import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import {
  Search,
  Trophy,
  ShoppingBag,
  TrendingUp,
  ArrowRightLeft,
  BarChart3,
  Calculator,
  Briefcase,
} from "lucide-react";

const TOOLS = [
  { title: "Dynasty Valuation", href: "/dynasty-valuation", icon: TrendingUp },
  { title: "Trade Calculator", href: "/trade-calculator", icon: ArrowRightLeft },
  { title: "Power Rankings", href: "/power-rankings", icon: BarChart3 },
  { title: "Playoff Probabilities", href: "/playoff-probabilities", icon: Calculator },
  { title: "Dynasty Portfolio", href: "/dynasty-portfolio", icon: Briefcase },
];

interface GlobalSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GlobalSearch({ open, onOpenChange }: GlobalSearchProps) {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 250);
  const [, navigate] = useLocation();

  const { data: leagues } = useQuery<any[]>({
    queryKey: ["/api/leagues"],
    enabled: open,
  });

  const { data: marketplaceData } = useQuery<any>({
    queryKey: [`/api/marketplace/listings?search=${debouncedQuery}`],
    enabled: open && debouncedQuery.length >= 2,
  });

  const filteredLeagues = debouncedQuery.length >= 1
    ? (leagues || []).filter((l: any) =>
        l.name?.toLowerCase().includes(debouncedQuery.toLowerCase())
      ).slice(0, 5)
    : [];

  const marketplaceListings = Array.isArray(marketplaceData)
    ? marketplaceData.slice(0, 5)
    : [];

  const filteredTools = debouncedQuery.length >= 1
    ? TOOLS.filter((t) =>
        t.title.toLowerCase().includes(debouncedQuery.toLowerCase())
      )
    : TOOLS;

  const handleSelect = useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery("");
      navigate(href);
    },
    [onOpenChange, navigate]
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  const hasResults =
    filteredLeagues.length > 0 ||
    marketplaceListings.length > 0 ||
    filteredTools.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg p-0 gap-0"
        data-testid="dialog-global-search"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <div className="flex items-center border-b px-3">
          <Search className="w-4 h-4 shrink-0 text-muted-foreground" />
          <Input
            placeholder="Search leagues, marketplace, tools..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="border-0 focus-visible:ring-0 shadow-none"
            data-testid="input-global-search"
            autoFocus
          />
          <kbd
            className="hidden sm:inline-flex items-center gap-1 rounded border px-1.5 text-xs text-muted-foreground"
            data-testid="text-search-shortcut"
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2" data-testid="container-search-results">
          {!hasResults && debouncedQuery.length >= 1 && (
            <p
              className="text-sm text-muted-foreground text-center py-6"
              data-testid="text-no-results"
            >
              No results found.
            </p>
          )}

          {filteredLeagues.length > 0 && (
            <div className="mb-2">
              <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">
                Leagues
              </p>
              {filteredLeagues.map((league: any) => (
                <button
                  key={league.id}
                  onClick={() => handleSelect(`/leagues/${league.id}`)}
                  className="flex items-center gap-3 w-full rounded-md px-2 py-2 text-sm hover-elevate cursor-pointer"
                  data-testid={`search-result-league-${league.id}`}
                >
                  <Trophy className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="truncate">{league.name}</span>
                </button>
              ))}
            </div>
          )}

          {marketplaceListings.length > 0 && (
            <div className="mb-2">
              <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">
                Marketplace
              </p>
              {marketplaceListings.map((listing: any) => (
                <button
                  key={listing.id}
                  onClick={() => handleSelect(`/marketplace/${listing.id}`)}
                  className="flex items-center gap-3 w-full rounded-md px-2 py-2 text-sm hover-elevate cursor-pointer"
                  data-testid={`search-result-marketplace-${listing.id}`}
                >
                  <ShoppingBag className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="truncate">{listing.title}</span>
                </button>
              ))}
            </div>
          )}

          {filteredTools.length > 0 && (
            <div className="mb-2">
              <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">
                Tools
              </p>
              {filteredTools.map((tool) => (
                <button
                  key={tool.href}
                  onClick={() => handleSelect(tool.href)}
                  className="flex items-center gap-3 w-full rounded-md px-2 py-2 text-sm hover-elevate cursor-pointer"
                  data-testid={`search-result-tool-${tool.href.replace("/", "")}`}
                >
                  <tool.icon className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="truncate">{tool.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function useGlobalSearchShortcut() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return { open, setOpen };
}
