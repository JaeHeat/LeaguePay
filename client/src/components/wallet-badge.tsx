import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";

export function WalletBadge() {
  const { user } = useAuth();

  const { data } = useQuery<{ balance: number }>({
    queryKey: ["/api/wallet"],
    enabled: !!user,
    refetchInterval: 60000,
  });

  if (!user) return null;

  const balanceDollars = ((data?.balance ?? 0) / 100).toFixed(2);

  return (
    <Link href="/wallet">
      <Badge
        variant="outline"
        className="cursor-pointer gap-1 px-2 py-0.5 font-medium"
        data-testid="badge-wallet-balance"
      >
        <Wallet className="w-3 h-3" />
        <span data-testid="text-wallet-balance">${balanceDollars}</span>
      </Badge>
    </Link>
  );
}
