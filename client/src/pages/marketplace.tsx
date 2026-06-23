import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Filter, Trophy, Users, Calendar, DollarSign, Star, ArrowRight, Sparkles, Clock, Bookmark, Flame, AlertTriangle, PlusCircle, ChevronDown, Save, X as XIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { League } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { PublicHeader } from "@/components/public-header";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import type { MarketplaceListing, ListingType, Sport, Format, PPRType, Platform } from "@shared/schema";

function parseFiltersFromURL(): {
  tab: string;
  search: string;
  filters: {
    sport: string;
    format: string;
    buyInMin: string;
    buyInMax: string;
    isSuperflex: string;
    isTEP: string;
    pprType: string;
    platform: string;
    sort: string;
  };
} {
  const params = new URLSearchParams(window.location.search);
  return {
    tab: params.get("tab") || "all",
    search: params.get("search") || "",
    filters: {
      sport: params.get("sport") || "",
      format: params.get("format") || "",
      buyInMin: params.get("buyInMin") || "",
      buyInMax: params.get("buyInMax") || "",
      isSuperflex: params.get("isSuperflex") || "",
      isTEP: params.get("isTEP") || "",
      pprType: params.get("pprType") || "",
      platform: params.get("platform") || "",
      sort: params.get("sort") || "newest",
    },
  };
}

function buildURLParams(tab: string, search: string, filters: Record<string, string>): string {
  const params = new URLSearchParams();
  if (tab && tab !== "all") params.set("tab", tab);
  if (search) params.set("search", search);
  if (filters.sport) params.set("sport", filters.sport);
  if (filters.format) params.set("format", filters.format);
  if (filters.buyInMin) params.set("buyInMin", filters.buyInMin);
  if (filters.buyInMax) params.set("buyInMax", filters.buyInMax);
  if (filters.isSuperflex) params.set("isSuperflex", filters.isSuperflex);
  if (filters.isTEP) params.set("isTEP", filters.isTEP);
  if (filters.pprType) params.set("pprType", filters.pprType);
  if (filters.platform) params.set("platform", filters.platform);
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

interface MarketplaceListingWithLeague extends MarketplaceListing {
  league: {
    id: string;
    name: string;
    payoutStructure: { place: number; percentage?: number; amount?: number }[];
  } | null;
}

interface MarketplaceResponse {
  listings: MarketplaceListingWithLeague[];
  total: number;
}

const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  new_league: "New League",
  open_spots: "Open Spots",
  orphan: "Orphan Team",
  team_sale: "Team Sale",
};

const LISTING_TYPE_COLORS: Record<ListingType, string> = {
  new_league: "bg-green-500/10 text-green-600 dark:text-green-400",
  open_spots: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  orphan: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  team_sale: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
};

export default function MarketplacePage() {
  usePageMeta({ title: "Marketplace | LeaguePay", description: "Find open league spots, orphan teams, and new leagues to join.", ogType: "website" });
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const initialState = useRef(parseFiltersFromURL());
  const [activeTab, setActiveTab] = useState<string>(initialState.current.tab);
  const [searchQuery, setSearchQuery] = useState(initialState.current.search);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [displayLimit, setDisplayLimit] = useState(20);
  const [filters, setFilters] = useState(initialState.current.filters);
  const isInitialMount = useRef(true);

  const SAVED_SEARCHES_KEY = "lp_saved_searches";
  const [savedSearches, setSavedSearches] = useState<Array<{ name: string; tab: string; search: string; filters: Record<string, string> }>>(() => {
    try {
      const raw = localStorage.getItem(SAVED_SEARCHES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const persistSavedSearches = (next: typeof savedSearches) => {
    setSavedSearches(next);
    try { localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next)); } catch {}
  };

  const hasActiveFilters = !!(searchQuery || Object.values(filters).some(v => v && v !== "newest" && v !== "all" && v !== "any"));

  const saveCurrentSearch = () => {
    const defaultName = searchQuery || Object.entries(filters).filter(([k, v]) => v && v !== "newest" && v !== "all" && v !== "any").map(([, v]) => v).slice(0, 2).join(" · ") || "My search";
    const name = window.prompt("Name this search:", defaultName);
    if (!name) return;
    const next = [{ name: name.slice(0, 40), tab: activeTab, search: searchQuery, filters: { ...filters } }, ...savedSearches.filter(s => s.name !== name)].slice(0, 10);
    persistSavedSearches(next);
    toast({ title: "Search saved", description: `"${name}" is now in your saved searches.` });
  };

  const applySavedSearch = (s: typeof savedSearches[number]) => {
    setActiveTab(s.tab);
    setSearchQuery(s.search);
    setFilters(s.filters);
    setDisplayLimit(20);
  };

  const removeSavedSearch = (name: string) => {
    persistSavedSearches(savedSearches.filter(s => s.name !== name));
  };

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    const newUrl = window.location.pathname + buildURLParams(activeTab, searchQuery, filters);
    window.history.pushState(null, "", newUrl);
  }, [activeTab, searchQuery, filters]);

  useEffect(() => {
    const handlePopState = () => {
      const restored = parseFiltersFromURL();
      setActiveTab(restored.tab);
      setSearchQuery(restored.search);
      setFilters(restored.filters);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const { data: savedData } = useQuery<MarketplaceResponse>({
    queryKey: ["/api/marketplace/saved"],
    enabled: !!user,
  });

  const { data: myLeagues } = useQuery<League[]>({
    queryKey: ["/api/leagues"],
    enabled: !!user,
  });

  const commissionerLeagues = (myLeagues || []).filter((l: any) => l.isCommissioner);

  const savedListingIds = new Set(savedData?.listings?.map(l => l.id) || []);

  const [optimisticSaves, setOptimisticSaves] = useState<Record<string, boolean>>({});

  const saveMutation = useMutation({
    mutationFn: async (listingId: string) => {
      const res = await apiRequest("POST", `/api/marketplace/listings/${listingId}/save`);
      return res.json();
    },
    onMutate: (listingId: string) => {
      const currentlySaved = savedListingIds.has(listingId) || optimisticSaves[listingId];
      setOptimisticSaves(prev => ({ ...prev, [listingId]: !currentlySaved }));
    },
    onSuccess: (data, listingId) => {
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace/saved"] });
      setOptimisticSaves(prev => {
        const next = { ...prev };
        delete next[listingId];
        return next;
      });
    },
    onError: (_error, listingId) => {
      setOptimisticSaves(prev => {
        const next = { ...prev };
        delete next[listingId];
        return next;
      });
      toast({
        title: "Error",
        description: "Failed to save listing. Please try again.",
        variant: "destructive",
      });
    },
  });

  const isListingSaved = (id: string) => {
    if (id in optimisticSaves) return optimisticSaves[id];
    return savedListingIds.has(id);
  };

  const buildQueryString = () => {
    const params = new URLSearchParams();
    if (activeTab !== "all") params.set("type", activeTab);
    if (filters.sport) params.set("sport", filters.sport);
    if (filters.format) params.set("format", filters.format);
    if (filters.buyInMin) params.set("buyInMin", (parseInt(filters.buyInMin) * 100).toString());
    if (filters.buyInMax) params.set("buyInMax", (parseInt(filters.buyInMax) * 100).toString());
    if (filters.isSuperflex) params.set("isSuperflex", filters.isSuperflex);
    if (filters.isTEP) params.set("isTEP", filters.isTEP);
    if (filters.pprType) params.set("pprType", filters.pprType);
    if (filters.platform) params.set("platform", filters.platform);
    if (filters.sort) params.set("sort", filters.sort);
    if (debouncedSearch) params.set("search", debouncedSearch);
    params.set("limit", displayLimit.toString());
    return params.toString();
  };

  const { data, isLoading, isError, refetch } = useQuery<MarketplaceResponse>({
    queryKey: ["/api/marketplace", activeTab, filters, debouncedSearch, displayLimit],
    queryFn: async () => {
      const res = await fetch(`/api/marketplace?${buildQueryString()}`);
      if (!res.ok) throw new Error("Failed to fetch listings");
      return res.json();
    },
  });

  const formatPrice = (cents: number) => {
    return `$${(cents / 100).toFixed(0)}`;
  };

  const formatDate = (date: string | null) => {
    if (!date) return null;
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader title="Marketplace" />
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold mb-2" data-testid="text-marketplace-title">Find a League</h1>
            <p className="text-muted-foreground">
              Discover fantasy leagues, claim orphan teams, or find your next dynasty home.
            </p>
          </div>
          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2 flex-shrink-0" data-testid="button-sell-spot">
                  <PlusCircle className="w-4 h-4" />
                  List a Spot
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                {commissionerLeagues.length > 0 ? (
                  <>
                    <DropdownMenuLabel>Your Leagues</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {commissionerLeagues.map((league: any) => (
                      <DropdownMenuItem key={league.id} asChild>
                        <Link href={`/leagues/${league.id}/sell-spot`} className="cursor-pointer">
                          <Trophy className="w-4 h-4 mr-2 text-muted-foreground" />
                          {league.name}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : (
                  <>
                    <DropdownMenuLabel>Sell a Spot</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <div className="px-2 py-3 text-sm text-muted-foreground">
                      You need to be a commissioner to list a spot. Create a league first.
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/create-league" className="cursor-pointer">
                        <PlusCircle className="w-4 h-4 mr-2" />
                        Create a League
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setDisplayLimit(20); }} className="mb-6">
        <TabsList className="flex w-full overflow-x-auto gap-1 h-auto flex-wrap sm:flex-nowrap">
          <TabsTrigger value="all" className="flex-shrink-0" data-testid="tab-all">All</TabsTrigger>
          <TabsTrigger value="new_league" className="flex-shrink-0" data-testid="tab-new-league">New Leagues</TabsTrigger>
          <TabsTrigger value="open_spots" className="flex-shrink-0" data-testid="tab-open-spots">Open Spots</TabsTrigger>
          <TabsTrigger value="orphan" className="flex-shrink-0" data-testid="tab-orphan">Orphans</TabsTrigger>
          <TabsTrigger value="team_sale" className="flex-shrink-0" data-testid="tab-team-sale">Team Sales</TabsTrigger>
          {user && (
            <TabsTrigger value="saved" className="flex-shrink-0" data-testid="tab-saved">
              <Bookmark className="w-3.5 h-3.5 mr-1" />
              Saved{savedData?.total ? ` (${savedData.total})` : ""}
            </TabsTrigger>
          )}
        </TabsList>
      </Tabs>

      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search leagues, teams, descriptions..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDisplayLimit(20);
              }}
              className="pl-9"
              data-testid="input-search"
            />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
            <Select value={filters.sport} onValueChange={(v) => setFilters({ ...filters, sport: v })}>
              <SelectTrigger data-testid="select-sport">
                <SelectValue placeholder="Sport" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sports</SelectItem>
                <SelectItem value="nfl">NFL</SelectItem>
                <SelectItem value="nba">NBA</SelectItem>
                <SelectItem value="mlb">MLB</SelectItem>
                <SelectItem value="nhl">NHL</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filters.format} onValueChange={(v) => setFilters({ ...filters, format: v })}>
              <SelectTrigger data-testid="select-format">
                <SelectValue placeholder="Format" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Formats</SelectItem>
                <SelectItem value="dynasty">Dynasty</SelectItem>
                <SelectItem value="redraft">Redraft</SelectItem>
                <SelectItem value="keeper">Keeper</SelectItem>
                <SelectItem value="bestball">Best Ball</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filters.isSuperflex} onValueChange={(v) => setFilters({ ...filters, isSuperflex: v })}>
              <SelectTrigger data-testid="select-superflex">
                <SelectValue placeholder="Superflex" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any</SelectItem>
                <SelectItem value="true">Superflex</SelectItem>
                <SelectItem value="false">1QB</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filters.pprType} onValueChange={(v) => setFilters({ ...filters, pprType: v })}>
              <SelectTrigger data-testid="select-ppr">
                <SelectValue placeholder="PPR" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any PPR</SelectItem>
                <SelectItem value="full">Full PPR</SelectItem>
                <SelectItem value="half">Half PPR</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filters.platform} onValueChange={(v) => setFilters({ ...filters, platform: v })}>
              <SelectTrigger data-testid="select-platform">
                <SelectValue placeholder="Platform" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any Platform</SelectItem>
                <SelectItem value="sleeper">Sleeper</SelectItem>
                <SelectItem value="espn">ESPN</SelectItem>
                <SelectItem value="yahoo">Yahoo</SelectItem>
                <SelectItem value="fantrax">Fantrax</SelectItem>
              </SelectContent>
            </Select>

            <Input
              type="number"
              placeholder="Min $"
              value={filters.buyInMin}
              onChange={(e) => setFilters({ ...filters, buyInMin: e.target.value })}
              data-testid="input-buy-in-min"
            />

            <Input
              type="number"
              placeholder="Max $"
              value={filters.buyInMax}
              onChange={(e) => setFilters({ ...filters, buyInMax: e.target.value })}
              data-testid="input-buy-in-max"
            />

            <Select value={filters.sort} onValueChange={(v) => setFilters({ ...filters, sort: v })}>
              <SelectTrigger data-testid="select-sort">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest</SelectItem>
                <SelectItem value="mostViewed">Most Viewed</SelectItem>
                <SelectItem value="draftDate">Draft Date</SelectItem>
                <SelectItem value="buyInAsc">Price: Low to High</SelectItem>
                <SelectItem value="buyInDesc">Price: High to Low</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(hasActiveFilters || savedSearches.length > 0) && (
            <div className="flex items-center gap-2 flex-wrap mt-4 pt-4 border-t" data-testid="saved-searches-bar">
              {hasActiveFilters && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 h-7 text-xs"
                  onClick={saveCurrentSearch}
                  data-testid="button-save-search"
                >
                  <Save className="w-3 h-3" />
                  Save this search
                </Button>
              )}
              {savedSearches.length > 0 && (
                <>
                  <span className="text-xs text-muted-foreground">Saved:</span>
                  {savedSearches.map((s) => (
                    <div key={s.name} className="inline-flex items-center rounded-md border bg-secondary/50 overflow-hidden" data-testid={`group-saved-search-${s.name.replace(/\s+/g, "-").toLowerCase()}`}>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2.5 text-xs rounded-none hover:bg-secondary"
                        onClick={() => applySavedSearch(s)}
                        aria-label={`Apply saved search ${s.name}`}
                        data-testid={`button-apply-saved-search-${s.name.replace(/\s+/g, "-").toLowerCase()}`}
                      >
                        {s.name}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 rounded-none hover:bg-destructive/10 hover:text-destructive border-l"
                        onClick={() => removeSavedSearch(s.name)}
                        aria-label={`Remove saved search ${s.name}`}
                        data-testid={`button-remove-saved-search-${s.name.replace(/\s+/g, "-").toLowerCase()}`}
                      >
                        <XIcon className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {activeTab === "saved" ? (
        savedData && savedData.listings.length > 0 ? (
          <>
            <p className="text-sm text-muted-foreground mb-4" data-testid="text-saved-count">
              {savedData.total} saved listing{savedData.total !== 1 ? "s" : ""}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedData.listings.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  isSaved={true}
                  user={user}
                  onSave={(id) => saveMutation.mutate(id)}
                  onNavigate={(id) => navigate(`/marketplace/${id}`)}
                  formatPrice={formatPrice}
                  formatDate={formatDate}
                />
              ))}
            </div>
          </>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Bookmark className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No saved listings</h3>
              <p className="text-muted-foreground mb-4">
                Save listings you're interested in to come back to them later.
              </p>
              <Button variant="outline" onClick={() => setActiveTab("all")} data-testid="button-browse-all">
                Browse All Listings
              </Button>
            </CardContent>
          </Card>
        )
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card className="border-destructive/30" data-testid="error-marketplace">
          <CardContent className="flex flex-col items-center justify-center text-center py-16 gap-3">
            <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-destructive" />
            </div>
            <div>
              <h3 className="font-semibold">Couldn't load listings</h3>
              <p className="text-sm text-muted-foreground mt-1">Something went wrong while loading the marketplace. Please try again.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} data-testid="button-retry-marketplace">
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : data?.listings.length === 0 ? (
        (() => {
          const isPlaceholder = (v: string) => !v || v === "all" || v === "any";
          const hasActiveFilters = !!(
            debouncedSearch ||
            !isPlaceholder(filters.sport) ||
            !isPlaceholder(filters.format) ||
            !isPlaceholder(filters.isSuperflex) ||
            !isPlaceholder(filters.isTEP) ||
            !isPlaceholder(filters.pprType) ||
            !isPlaceholder(filters.platform) ||
            filters.buyInMin ||
            filters.buyInMax ||
            activeTab !== "all"
          );
          const clearAll = () => {
            setSearchQuery("");
            setActiveTab("all");
            setFilters({ sport: "", format: "", buyInMin: "", buyInMax: "", isSuperflex: "", isTEP: "", pprType: "", platform: "", sort: "newest" });
          };
          return (
            <Card data-testid={hasActiveFilters ? "card-no-results" : "card-empty-marketplace"}>
              <CardContent className="py-12 text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
                  {hasActiveFilters ? <Filter className="h-7 w-7 text-muted-foreground" /> : <Search className="h-7 w-7 text-muted-foreground" />}
                </div>
                <div>
                  <h3 className="text-lg font-semibold mb-1">
                    {hasActiveFilters ? "No matches for your filters" : "No listings yet"}
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-xs mx-auto">
                    {hasActiveFilters
                      ? "Try clearing some filters or broadening your search to see more leagues."
                      : "The marketplace is brand new — be the first to list your league or open spot."}
                  </p>
                </div>
                {hasActiveFilters ? (
                  <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
                    <Button onClick={clearAll} data-testid="button-clear-all-filters">
                      Clear All Filters
                    </Button>
                    {user && (
                      <Button variant="outline" className="gap-2" data-testid="button-list-league-no-results" asChild><Link href="/dashboard">
                          <PlusCircle className="w-4 h-4" />
                          List Your League
                      </Link></Button>
                    )}
                  </div>
                ) : user ? (
                  <Button className="gap-2" data-testid="button-list-league-empty" asChild><Link href="/dashboard">
                      <PlusCircle className="w-4 h-4" />
                      List Your League
                  </Link></Button>
                ) : (
                  <Button className="gap-2" data-testid="button-signin-to-list" asChild><Link href="/auth">
                      <PlusCircle className="w-4 h-4" />
                      Sign In to List a League
                  </Link></Button>
                )}
              </CardContent>
            </Card>
          );
        })()
      ) : (
        <>
          <p className="text-sm text-muted-foreground mb-4" data-testid="text-results-count">
            Showing {data?.listings.length} of {data?.total} listings
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data?.listings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isSaved={isListingSaved(listing.id)}
                user={user}
                onSave={(id) => saveMutation.mutate(id)}
                onNavigate={(id) => navigate(`/marketplace/${id}`)}
                formatPrice={formatPrice}
                formatDate={formatDate}
              />
            ))}
          </div>
          {data && data.listings.length < data.total && (
            <div className="flex flex-col items-center gap-2 mt-8">
              <p className="text-sm text-muted-foreground" data-testid="text-load-more-count">
                Showing {data.listings.length} of {data.total} listings
              </p>
              <Button
                variant="outline"
                onClick={() => setDisplayLimit((prev) => prev + 20)}
                data-testid="button-load-more"
              >
                Load More
              </Button>
            </div>
          )}
        </>
      )}
      </div>
    </div>
  );
}

function ListingCard({ listing, isSaved, user, onSave, onNavigate, formatPrice, formatDate }: {
  listing: MarketplaceListingWithLeague;
  isSaved: boolean;
  user: any;
  onSave: (id: string) => void;
  onNavigate: (id: string) => void;
  formatPrice: (cents: number) => string;
  formatDate: (date: string | null) => string | null;
}) {
  return (
    <Card
      className="hover-elevate cursor-pointer transition-all"
      onClick={() => onNavigate(listing.id)}
      data-testid={`card-listing-${listing.id}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg truncate">{listing.title}</CardTitle>
            <CardDescription className="truncate">
              {listing.league?.name || "League"}
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            {user && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                  onSave(listing.id);
                }}
                data-testid={`button-save-${listing.id}`}
              >
                <Bookmark
                  className={`h-4 w-4 ${isSaved ? "fill-primary text-primary" : "text-muted-foreground"}`}
                />
              </Button>
            )}
            <Badge className={LISTING_TYPE_COLORS[listing.type]}>
              {LISTING_TYPE_LABELS[listing.type]}
            </Badge>
          </div>
        </div>
        {listing.spotsAvailable <= 2 && listing.spotsAvailable > 0 && (
          <Badge
            variant="outline"
            className="bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"
            data-testid={`badge-urgency-${listing.id}`}
          >
            <AlertTriangle className="h-3 w-3 mr-1" />
            {listing.spotsAvailable === 1 ? "Last spot" : `${listing.spotsAvailable} spots left`}
          </Badge>
        )}
        {listing.spotsAvailable > 2 && listing.spotsAvailable <= Math.ceil(listing.teamCount * 0.25) && (
          <Badge
            variant="outline"
            className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
            data-testid={`badge-filling-fast-${listing.id}`}
          >
            <Flame className="h-3 w-3 mr-1" />
            Filling Fast
          </Badge>
        )}
      </CardHeader>
      <CardContent className="pb-3">
        <div className="flex flex-wrap gap-1.5 mb-3">
          <Badge variant="outline" className="text-xs">
            {listing.sport.toUpperCase()}
          </Badge>
          <Badge variant="outline" className="text-xs">
            {listing.format}
          </Badge>
          {listing.isSuperflex && (
            <Badge variant="outline" className="text-xs">SF</Badge>
          )}
          {listing.pprType && (
            <Badge variant="outline" className="text-xs">
              {listing.pprType === "full" ? "PPR" : listing.pprType === "half" ? "Half" : "Std"}
            </Badge>
          )}
          {listing.isTEP && (
            <Badge variant="outline" className="text-xs">TEP</Badge>
          )}
        </div>
        {listing.sellerMessage && listing.sellerMessage.trim() !== "" && (
          <p
            className="text-sm italic text-muted-foreground mb-3 truncate"
            data-testid={`text-seller-preview-${listing.id}`}
          >
            {listing.sellerMessage.length > 80
              ? listing.sellerMessage.slice(0, 80) + "..."
              : listing.sellerMessage}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <DollarSign className="h-3.5 w-3.5" />
            <span data-testid={`text-annual-dues-${listing.id}`}>Annual Dues: {formatPrice(listing.buyIn)}/yr</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            <span>{listing.teamCount} teams</span>
          </div>
          {(listing.type === "team_sale" || listing.type === "orphan") && listing.price !== listing.buyIn && (
            <div className="flex items-center gap-1.5 col-span-2">
              <DollarSign className="h-3.5 w-3.5" />
              <span data-testid={`text-transfer-fee-${listing.id}`}>Transfer Fee: {formatPrice(listing.price)}</span>
            </div>
          )}
          {listing.draftDate && (
            <div className="flex items-center gap-1.5 col-span-2">
              <Calendar className="h-3.5 w-3.5" />
              <span>Draft: {formatDate(listing.draftDate as any)}</span>
            </div>
          )}
          {listing.expiresAt && (() => {
            const daysLeft = Math.ceil((new Date(listing.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
            if (daysLeft <= 0) return null;
            return (
              <div className={`flex items-center gap-1.5 col-span-2 ${daysLeft <= 3 ? "text-destructive" : "text-amber-600 dark:text-amber-400"}`} data-testid={`text-expires-${listing.id}`}>
                <Clock className="h-3.5 w-3.5" />
                <span className="text-xs font-medium">Expires in {daysLeft} day{daysLeft !== 1 ? "s" : ""}</span>
              </div>
            );
          })()}
        </div>
        {listing.isFeatured && (
          <div className="flex items-center gap-1.5 mt-3 text-amber-600 dark:text-amber-400">
            <Sparkles className="h-4 w-4" />
            <span className="text-sm font-medium">Featured</span>
          </div>
        )}
      </CardContent>
      <CardFooter className="pt-0 flex-col items-stretch gap-2">
        <div className="flex items-center justify-between w-full">
          <span className="text-sm text-muted-foreground">
            {listing.spotsAvailable} spot{listing.spotsAvailable !== 1 ? "s" : ""} left
          </span>
          <Button size="sm" data-testid={`button-view-${listing.id}`}>
            {listing.type === "team_sale" || listing.type === "orphan"
              ? `Buy - ${formatPrice(listing.price)}`
              : `Join - ${formatPrice(listing.price)}/yr`}
            <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
        {listing.createdAt && (
          <div
            className="flex items-center gap-1 text-xs text-muted-foreground"
            data-testid={`text-listing-age-${listing.id}`}
          >
            <Clock className="h-3 w-3" />
            <span>
              {(() => {
                const created = new Date(listing.createdAt);
                const now = new Date();
                const diffMs = now.getTime() - created.getTime();
                const diffDays = diffMs / (1000 * 60 * 60 * 24);
                if (diffDays < 1) return "Listed today";
                if (diffDays < 7) return `Listed ${Math.floor(diffDays)} day${Math.floor(diffDays) !== 1 ? "s" : ""} ago`;
                return `Listed on ${created.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
              })()}
            </span>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
