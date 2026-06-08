import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  LayoutDashboard,
  Wallet,
  Store,
  BarChart3,
  Trophy,
  Bell,
  Calculator,
  TrendingUp,
  Briefcase,
  Crown,
  Grid3X3,
  Dice5,
  PlusCircle,
  Tag,
  Search,
  Command,
  Percent,
  User,
  HelpCircle,
  Shuffle,
} from "lucide-react";

interface CommandItem {
  name: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  category: "Navigation" | "Tools" | "Actions";
}

const commands: CommandItem[] = [
  { name: "Dashboard", url: "/dashboard", icon: LayoutDashboard, category: "Navigation" },
  { name: "Wallet", url: "/wallet", icon: Wallet, category: "Navigation" },
  { name: "Marketplace", url: "/marketplace", icon: Store, category: "Navigation" },
  { name: "Career Stats", url: "/career", icon: BarChart3, category: "Navigation" },
  { name: "Leaderboard", url: "/leaderboard", icon: Trophy, category: "Navigation" },
  { name: "Notifications", url: "/notifications", icon: Bell, category: "Navigation" },
  { name: "Trade Calculator", url: "/trade-calculator", icon: Calculator, category: "Tools" },
  { name: "Dynasty Valuation", url: "/valuation", icon: TrendingUp, category: "Tools" },
  { name: "Dynasty Portfolio", url: "/dynasty-portfolio", icon: Briefcase, category: "Tools" },
  { name: "Power Rankings", url: "/power-rankings", icon: Crown, category: "Tools" },
  { name: "Super Bowl Squares", url: "/squares", icon: Grid3X3, category: "Tools" },
  { name: "Draft Lottery", url: "/draft-lottery", icon: Dice5, category: "Tools" },
  { name: "Playoff Probabilities", url: "/playoff-odds", icon: Percent, category: "Tools" },
  { name: "Draft Randomizer", url: "/randomizer", icon: Shuffle, category: "Tools" },
  { name: "Create League", url: "/create-league", icon: PlusCircle, category: "Actions" },
  { name: "List on Marketplace", url: "/marketplace", icon: Tag, category: "Actions" },
  { name: "Profile", url: "/profile", icon: User, category: "Navigation" },
  { name: "Support", url: "/support", icon: HelpCircle, category: "Navigation" },
];

const categories = ["Navigation", "Tools", "Actions"] as const;

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [, setLocation] = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = commands.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelect = useCallback(
    (item: CommandItem) => {
      setLocation(item.url);
      setOpen(false);
      setSearch("");
      setSelectedIndex(0);
    },
    [setLocation]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const handleOpen = () => setOpen(true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("leaguepay:open-command-palette", handleOpen);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("leaguepay:open-command-palette", handleOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setSearch("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered.length > 0) {
      e.preventDefault();
      handleSelect(filtered[selectedIndex]);
    }
  };

  const groupedFiltered = categories
    .map((cat) => ({
      category: cat,
      items: filtered.filter((item) => item.category === cat),
    }))
    .filter((group) => group.items.length > 0);

  let flatIndex = 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-testid="command-palette"
        className="p-0 gap-0 max-w-lg [&>button]:hidden"
      >
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            data-testid="command-palette-input"
            placeholder="Type a command or search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleInputKeyDown}
            className="border-0 focus-visible:ring-0 shadow-none"
          />
          <kbd
            data-testid="command-palette-shortcut"
            className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground"
          >
            <Command className="h-3 w-3" />K
          </kbd>
        </div>

        <div className="max-h-[300px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p
              data-testid="command-palette-empty"
              className="py-6 text-center text-sm text-muted-foreground"
            >
              No results found.
            </p>
          ) : (
            groupedFiltered.map((group) => (
              <div key={group.category} className="mb-1">
                <p
                  data-testid={`command-group-${group.category.toLowerCase()}`}
                  className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
                >
                  {group.category}
                </p>
                {group.items.map((item) => {
                  const currentIndex = flatIndex++;
                  const isSelected = currentIndex === selectedIndex;
                  return (
                    <button
                      key={item.name}
                      data-testid={`command-item-${item.name.toLowerCase().replace(/\s+/g, "-")}`}
                      className={`flex w-full items-center gap-3 rounded-md px-2 py-2 text-sm cursor-pointer ${
                        isSelected
                          ? "bg-accent text-accent-foreground"
                          : "text-foreground"
                      } hover-elevate`}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setSelectedIndex(currentIndex)}
                    >
                      <item.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
