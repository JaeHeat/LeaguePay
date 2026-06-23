import { motion } from "framer-motion";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Plus, Wallet } from "lucide-react";

interface QuickAction {
  label: string;
  description: string;
  icon: typeof Plus;
  href: string;
  color: string;
  testId: string;
}

const actions: QuickAction[] = [
  {
    label: "Import League",
    description: "From Sleeper",
    icon: Plus,
    href: "/import",
    color: "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20",
    testId: "button-quick-import",
  },
  {
    label: "View Wallet",
    description: "Balance & History",
    icon: Wallet,
    href: "/wallet",
    color: "bg-green-500/10 text-green-500 hover:bg-green-500/20",
    testId: "button-quick-wallet",
  },
];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0 },
};

export function QuickActionsBar() {
  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 sm:grid-cols-4 gap-3"
    >
      {actions.map((action) => (
        <motion.div key={action.label} variants={item}>
          <Button
              variant="outline"
              className={`w-full h-auto py-4 flex-col gap-1 ${action.color} border-transparent`}
              data-testid={action.testId}
             asChild><Link href={action.href}>
              <action.icon className="w-5 h-5" />
              <span className="font-medium text-sm">{action.label}</span>
              <span className="text-xs opacity-70">{action.description}</span>
          </Link></Button>
        </motion.div>
      ))}
    </motion.div>
  );
}

interface QuickActionCompactProps {
  showImport?: boolean;
}

export function QuickActionsCompact({ showImport = true }: QuickActionCompactProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-2 overflow-x-auto pb-2"
    >
      {showImport && (
        <Button size="sm" className="gap-2 whitespace-nowrap" data-testid="button-quick-import-compact" asChild><Link href="/create-league">
            <Plus className="w-4 h-4" />
            Import League
        </Link></Button>
      )}
      <Button size="sm" variant="outline" className="gap-2 whitespace-nowrap" data-testid="button-quick-wallet-compact" asChild><Link href="/wallet">
          <Wallet className="w-4 h-4" />
          Wallet
      </Link></Button>
    </motion.div>
  );
}
