import { HelpCircle, Info, Lightbulb } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

interface FeatureTooltipProps {
  title?: string;
  description: string;
  learnMoreUrl?: string;
  variant?: "icon" | "inline" | "popover";
  iconSize?: "sm" | "md";
  className?: string;
}

export function FeatureTooltip({
  title,
  description,
  learnMoreUrl,
  variant = "icon",
  iconSize = "sm",
  className = ""
}: FeatureTooltipProps) {
  const iconClassName = iconSize === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";

  if (variant === "popover") {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button 
            variant="ghost" 
            size="icon" 
            className={`h-6 w-6 ${className}`}
            data-testid="button-feature-help"
          >
            <HelpCircle className={iconClassName} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72" align="start">
          {title && (
            <h4 className="font-medium text-sm mb-1">{title}</h4>
          )}
          <p className="text-sm text-muted-foreground">{description}</p>
          {learnMoreUrl && (
            <a 
              href={learnMoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-primary hover:underline mt-2 inline-block"
            >
              Learn more →
            </a>
          )}
        </PopoverContent>
      </Popover>
    );
  }

  if (variant === "inline") {
    return (
      <span className={`inline-flex items-center gap-1 text-muted-foreground ${className}`}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Info className={`${iconClassName} cursor-help`} />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {title && <p className="font-medium mb-1">{title}</p>}
            <p className="text-sm">{description}</p>
          </TooltipContent>
        </Tooltip>
      </span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button 
          className={`inline-flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors ${className}`}
          data-testid="button-feature-tooltip"
        >
          <HelpCircle className={iconClassName} />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {title && <p className="font-medium mb-1">{title}</p>}
        <p className="text-sm">{description}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export const FEATURE_TOOLTIPS = {
  empireLeague: {
    title: "Empire League",
    description: "A dynasty league format where a portion of each year's pot contributes to a growing 'Empire Pot'. The first team to win back-to-back championships claims the entire Empire Pot!",
  },
  dynastyLeague: {
    title: "Dynasty League",
    description: "A long-term fantasy format where you keep your entire roster year-over-year, including rookies you draft. Build a team for the future!",
  },
  redraftLeague: {
    title: "Redraft League",
    description: "The classic fantasy format where all players return to the pool each year and you draft a fresh team.",
  },
  multiYearBuyIn: {
    title: "Multi-Year Buy-In",
    description: "Require members to pay multiple years upfront. Great for dynasty leagues to ensure long-term commitment and protect against orphan teams.",
  },
  orphanTeam: {
    title: "Orphan Team",
    description: "A team whose original owner has left the league. These need new owners to take over and continue managing the roster.",
  },
  escrow: {
    title: "Escrow Protection",
    description: "Funds held securely until specific conditions are met. Protects both buyers and sellers in team sales or league transactions.",
  },
  platformFee: {
    title: "Platform Fee",
    description: "A 3.99% fee on payments that covers secure payment processing, automated payouts, and platform maintenance.",
  },
  instantPayout: {
    title: "Instant Payout",
    description: "Get your winnings immediately (within minutes) for a 2.5% fee instead of waiting 1–3 business days with standard payout (1% fee).",
  },
  weeklyHighScorer: {
    title: "Weekly High Scorer",
    description: "A bonus prize awarded each week to the team with the highest point total, regardless of whether they won their matchup.",
  },
  toiletBowl: {
    title: "Toilet Bowl",
    description: "A consolation bracket for non-playoff teams. Winner gets a small prize and bragging rights!",
  },
  draftLottery: {
    title: "Draft Lottery",
    description: "A randomized system to determine draft order, often weighted so worse teams have better odds at top picks.",
  },
  superflex: {
    title: "Superflex",
    description: "A roster slot that can be filled by any position, including QB. Makes quarterbacks much more valuable since you can start 2.",
  },
  tep: {
    title: "TEP (Tight End Premium)",
    description: "Tight ends receive bonus points per reception (usually +0.5 to +1 PPR), making elite TEs more valuable.",
  },
  ppr: {
    title: "PPR (Points Per Reception)",
    description: "Players earn bonus points for each catch. Full PPR = 1 point, Half PPR = 0.5 points per reception.",
  },
};

export function EmpireLeagueTooltip({ className = "" }: { className?: string }) {
  return (
    <FeatureTooltip 
      {...FEATURE_TOOLTIPS.empireLeague} 
      className={className}
    />
  );
}

export function MultiYearBuyInTooltip({ className = "" }: { className?: string }) {
  return (
    <FeatureTooltip 
      {...FEATURE_TOOLTIPS.multiYearBuyIn} 
      className={className}
    />
  );
}

export function PlatformFeeTooltip({ className = "" }: { className?: string }) {
  return (
    <FeatureTooltip 
      {...FEATURE_TOOLTIPS.platformFee} 
      variant="inline"
      className={className}
    />
  );
}

export function InstantPayoutTooltip({ className = "" }: { className?: string }) {
  return (
    <FeatureTooltip 
      {...FEATURE_TOOLTIPS.instantPayout} 
      className={className}
    />
  );
}
