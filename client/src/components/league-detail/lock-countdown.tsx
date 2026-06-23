import { useState, useEffect } from "react";
import { Lock } from "lucide-react";

export function LockCountdown({ seasonEndDate }: { seasonEndDate: Date }) {
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number } | null>(null);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date();
      const diff = seasonEndDate.getTime() - now.getTime();

      if (diff <= 0) {
        setTimeLeft(null);
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

      setTimeLeft({ days, hours, minutes });
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 60000);
    return () => clearInterval(interval);
  }, [seasonEndDate]);

  return (
    <div className="mx-6 mb-4 p-4 rounded-md bg-destructive/10 border border-destructive/20" data-testid="alert-funds-locked">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-destructive">
          <Lock className="w-4 h-4" />
          <span className="font-medium">Funds Locked</span>
        </div>
        {timeLeft && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Unlocks in:</span>
            <div className="flex gap-1">
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.days}d
              </div>
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.hours}h
              </div>
              <div className="bg-destructive/20 px-2 py-1 rounded text-destructive font-mono">
                {timeLeft.minutes}m
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground mt-2">
        Payouts cannot be created or approved until the season ends on {seasonEndDate.toLocaleDateString()}.
      </p>
    </div>
  );
}
