import { useState, useEffect, useRef } from "react";
import { RefreshCw, Wifi, WifiOff, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { motion, AnimatePresence } from "framer-motion";
import { formatLastUpdated } from "@/hooks/use-auto-refresh";

interface LiveIndicatorProps {
  isLive?: boolean;
  isRefreshing?: boolean;
  lastUpdated?: Date;
  interval?: number;
  onManualRefresh?: () => void;
  showManualRefresh?: boolean;
  className?: string;
}

export function LiveIndicator({
  isLive = true,
  isRefreshing = false,
  lastUpdated,
  interval,
  onManualRefresh,
  showManualRefresh = true,
  className = ""
}: LiveIndicatorProps) {
  const [displayTime, setDisplayTime] = useState<string>("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [staleness, setStaleness] = useState<"fresh" | "warn" | "stale">("fresh");
  const prevRefreshing = useRef(isRefreshing);

  useEffect(() => {
    if (prevRefreshing.current && !isRefreshing) {
      setShowSuccess(true);
      const timeout = setTimeout(() => setShowSuccess(false), 1500);
      return () => clearTimeout(timeout);
    }
    prevRefreshing.current = isRefreshing;
  }, [isRefreshing]);

  useEffect(() => {
    if (!lastUpdated) return;
    
    const updateTime = () => {
      setDisplayTime(formatLastUpdated(lastUpdated));
      const ageMs = Date.now() - lastUpdated.getTime();
      const fiveMin = 5 * 60 * 1000;
      const thirtyMin = 30 * 60 * 1000;
      if (ageMs > thirtyMin) {
        setStaleness("stale");
      } else if (ageMs > fiveMin) {
        setStaleness("warn");
      } else {
        setStaleness("fresh");
      }
    };
    
    updateTime();
    const timer = setInterval(updateTime, 10000);
    
    return () => clearInterval(timer);
  }, [lastUpdated]);

  return (
    <div className={`flex items-center gap-2 ${className}`} data-testid="live-indicator">
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge 
            variant={isLive ? "default" : "outline"}
            className={`gap-1.5 ${isLive ? 'bg-green-500/10 text-green-600 border-green-500/30' : ''}`}
          >
            <motion.div
              animate={isLive ? { scale: [1, 1.2, 1] } : {}}
              transition={{ repeat: Infinity, duration: 2 }}
            >
              {isLive ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
            </motion.div>
            <span className="text-xs">
              {isLive ? "LIVE" : "Offline"}
            </span>
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          {isLive 
            ? interval 
              ? `Auto-refreshing every ${interval / 1000}s`
              : "Live updates enabled"
            : "Updates paused"
          }
        </TooltipContent>
      </Tooltip>
      
      {lastUpdated && (
        <span 
          className={`text-xs transition-colors duration-300 ${
            showSuccess
              ? 'text-green-500'
              : staleness === "stale"
                ? 'text-red-500'
                : staleness === "warn"
                  ? 'text-amber-500'
                  : 'text-muted-foreground'
          }`}
          data-testid="text-last-updated"
        >
          Updated {displayTime}
          {staleness === "stale" && " - Data may be outdated"}
        </span>
      )}
      
      {showManualRefresh && onManualRefresh && (
        <Button
          size="sm"
          variant="ghost"
          onClick={onManualRefresh}
          disabled={isRefreshing}
          className="h-7 w-7 p-0"
          data-testid="button-manual-refresh"
        >
          <AnimatePresence mode="wait">
            {showSuccess ? (
              <motion.div
                key="success"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
              >
                <Check className="w-4 h-4 text-green-500" />
              </motion.div>
            ) : (
              <motion.div
                key={isRefreshing ? "refreshing" : "idle"}
                animate={isRefreshing ? { rotate: 360 } : {}}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'text-primary' : ''}`} />
              </motion.div>
            )}
          </AnimatePresence>
        </Button>
      )}
    </div>
  );
}

export function AutoRefreshBadge({
  isActive = true,
  intervalSeconds = 30,
  className = ""
}: {
  isActive?: boolean;
  intervalSeconds?: number;
  className?: string;
}) {
  return (
    <Badge 
      variant="outline" 
      className={`gap-1 text-xs ${className}`}
      data-testid="badge-auto-refresh"
    >
      <motion.div
        className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : 'bg-muted-foreground'}`}
        animate={isActive ? { scale: [1, 1.3, 1], opacity: [1, 0.7, 1] } : {}}
        transition={{ repeat: Infinity, duration: 2 }}
      />
      {isActive ? `Auto-refresh ${intervalSeconds}s` : "Paused"}
    </Badge>
  );
}
