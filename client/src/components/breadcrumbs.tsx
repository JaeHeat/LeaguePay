import { Link, useRoute } from "wouter";
import { ChevronRight, Home } from "lucide-react";
import { motion } from "framer-motion";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumbs({ items, className = "" }: BreadcrumbsProps) {
  return (
    <nav 
      className={`flex items-center gap-1 text-sm text-muted-foreground ${className}`}
      aria-label="Breadcrumb"
      data-testid="nav-breadcrumbs"
    >
      <Link href="/dashboard">
        <motion.div
          className="flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          data-testid="link-breadcrumb-home"
        >
          <Home className="w-4 h-4" />
        </motion.div>
      </Link>
      
      {items.map((item, index) => (
        <motion.div
          key={index}
          className="flex items-center gap-1"
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.1 }}
        >
          <ChevronRight className="w-4 h-4" />
          {item.href ? (
            <Link href={item.href}>
              <span 
                className="hover:text-foreground transition-colors cursor-pointer"
                data-testid={`link-breadcrumb-${index}`}
              >
                {item.label}
              </span>
            </Link>
          ) : (
            <span 
              className="text-foreground font-medium"
              data-testid={`text-breadcrumb-${index}`}
            >
              {item.label}
            </span>
          )}
        </motion.div>
      ))}
    </nav>
  );
}

export function useBreadcrumbs() {
  const [isLeagueDetail, leagueParams] = useRoute("/leagues/:id");
  const [isPayment, paymentParams] = useRoute("/pay/:leagueId");
  const [isWallet] = useRoute("/wallet");
  const [isCareer] = useRoute("/career");
  const [isLeaderboard] = useRoute("/leaderboard");
  const [isSquares] = useRoute("/squares");
  const [isSquaresGrid, squaresParams] = useRoute("/squares/:id");
  const [isMarketplace] = useRoute("/marketplace");
  const [isCreateLeague] = useRoute("/create-league");
  const [isDraftLottery] = useRoute("/draft-lottery");
  const [isDynastyValuation] = useRoute("/dynasty-valuation");
  const [isDynastyPortfolio] = useRoute("/dynasty-portfolio");
  const [isPowerRankings] = useRoute("/power-rankings");
  const [isTradeCalculator] = useRoute("/trade-calculator");
  const [isPlayoffProbabilities] = useRoute("/playoff-probabilities");
  const [isAdmin] = useRoute("/admin");

  const getBreadcrumbs = (leagueName?: string, squaresName?: string): BreadcrumbItem[] => {
    if (isLeagueDetail) {
      return [{ label: leagueName || "League Details" }];
    }
    if (isPayment) {
      return [{ label: "Payment" }];
    }
    if (isWallet) {
      return [{ label: "Wallet" }];
    }
    if (isCareer) {
      return [{ label: "Career Stats" }];
    }
    if (isLeaderboard) {
      return [{ label: "Leaderboard" }];
    }
    if (isSquaresGrid) {
      return [
        { label: "Super Bowl Squares", href: "/squares" },
        { label: squaresName || "Grid" }
      ];
    }
    if (isSquares) {
      return [{ label: "Super Bowl Squares" }];
    }
    if (isMarketplace) {
      return [{ label: "Marketplace" }];
    }
    if (isCreateLeague) {
      return [{ label: "Create League" }];
    }
    if (isDraftLottery) {
      return [{ label: "Draft Lottery" }];
    }
    if (isDynastyValuation) {
      return [{ label: "Dynasty Valuation" }];
    }
    if (isDynastyPortfolio) {
      return [{ label: "Dynasty Portfolio" }];
    }
    if (isPowerRankings) {
      return [{ label: "Power Rankings" }];
    }
    if (isTradeCalculator) {
      return [{ label: "Trade Calculator" }];
    }
    if (isPlayoffProbabilities) {
      return [{ label: "Playoff Probabilities" }];
    }
    if (isAdmin) {
      return [{ label: "Admin" }];
    }
    return [];
  };

  return { getBreadcrumbs, isLeagueDetail, leagueParams, isSquaresGrid, squaresParams };
}
