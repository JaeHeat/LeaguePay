import { motion } from "framer-motion";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Trophy, Plus, Users, DollarSign, ArrowRight,
  Sparkles, Target, Rocket
} from "lucide-react";

interface EmptyStateProps {
  onImport?: () => void;
}

export function EmptyLeaguesState({ onImport }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      data-testid="empty-state-leagues"
    >
      <Card className="border-dashed">
        <CardContent className="pt-12 pb-12 text-center">
          <motion.div 
            className="mx-auto w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-6"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
          >
            <Trophy className="w-10 h-10 text-primary" />
          </motion.div>
          
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="space-y-3 max-w-md mx-auto"
          >
            <h3 className="text-xl font-semibold">No Leagues Yet</h3>
            <p className="text-muted-foreground">
              Import your first fantasy league from Sleeper to start collecting dues and managing payouts.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-6 space-y-3"
          >
            <Link href="/create-league">
              <Button size="lg" className="gap-2" data-testid="button-import-first-league">
                <Plus className="w-5 h-5" />
                Import from Sleeper
              </Button>
            </Link>
            
            <div className="flex items-center justify-center gap-6 mt-6 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Auto-import rosters</span>
              </div>
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                <span>Easy payment links</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="mt-8 grid grid-cols-3 gap-4 max-w-sm mx-auto"
          >
            {[
              { icon: Target, label: "Set Buy-In", step: "1" },
              { icon: Users, label: "Share Link", step: "2" },
              { icon: Sparkles, label: "Auto Payouts", step: "3" },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + idx * 0.1 }}
                className="text-center"
              >
                <div className="relative mx-auto w-12 h-12 rounded-lg bg-muted flex items-center justify-center mb-2">
                  <item.icon className="w-5 h-5 text-muted-foreground" />
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                    {item.step}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{item.label}</p>
              </motion.div>
            ))}
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export function EmptyWalletState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      data-testid="empty-state-wallet"
    >
      <Card className="border-dashed">
        <CardContent className="pt-8 pb-8 text-center">
          <motion.div 
            className="mx-auto w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-4"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
          >
            <DollarSign className="w-8 h-8 text-green-500" />
          </motion.div>
          
          <h3 className="text-lg font-semibold mb-2">Your Wallet is Empty</h3>
          <p className="text-muted-foreground text-sm mb-4">
            Win a league to earn payouts, or deposit funds for future buy-ins.
          </p>
          
          <Link href="/dashboard">
            <Button variant="outline" className="gap-2" data-testid="button-view-leagues">
              <Trophy className="w-4 h-4" />
              View Your Leagues
            </Button>
          </Link>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export function EmptyActivityState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="py-8 text-center"
      data-testid="empty-state-activity"
    >
      <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
        <Rocket className="w-6 h-6 text-muted-foreground" />
      </div>
      <p className="text-sm text-muted-foreground">
        No activity yet. Import a league to get started!
      </p>
    </motion.div>
  );
}
