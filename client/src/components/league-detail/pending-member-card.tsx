import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Check, Loader2, RefreshCw } from "lucide-react";

interface PendingMember {
  id: string;
  leagueId: string;
  sleeperUsername: string;
  email: string;
  displayName: string;
  status: string;
  amountPaidCents: number;
  yearsPaid: number;
  createdAt: string;
}

interface PendingMemberCardProps {
  pending: PendingMember;
  leagueId: string;
  onRefund: (pendingId: string, reason: string) => void;
  isRefunding: boolean;
}

export function PendingMemberCard({ pending, leagueId, onRefund, isRefunding }: PendingMemberCardProps) {
  const [sleeperStatus, setSleeperStatus] = useState<{ hasJoined: boolean; checking: boolean }>({ hasJoined: false, checking: false });
  const { toast } = useToast();

  const checkSleeperStatus = async () => {
    setSleeperStatus({ ...sleeperStatus, checking: true });
    try {
      const res = await fetch(`/api/leagues/${leagueId}/pending-members/${pending.id}/sleeper-status`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setSleeperStatus({ hasJoined: data.hasJoined, checking: false });
        if (data.hasJoined) {
          toast({
            title: "Member Found!",
            description: `${pending.sleeperUsername} has joined the Sleeper league.`,
          });
        } else {
          toast({
            title: "Not Found",
            description: `${pending.sleeperUsername} hasn't joined the Sleeper league yet.`,
            variant: "destructive",
          });
        }
      }
    } catch (e) {
      setSleeperStatus({ hasJoined: false, checking: false });
    }
  };

  return (
    <div
      className="flex items-center justify-between p-3 border rounded-lg"
      data-testid={`pending-member-${pending.id}`}
    >
      <div className="flex items-center gap-3">
        <Avatar className="h-9 w-9">
          <AvatarFallback className={sleeperStatus.hasJoined ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300" : "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300"}>
            {(pending.sleeperUsername || "?")[0].toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-medium">{pending.sleeperUsername}</p>
          <p className="text-xs text-muted-foreground">{pending.email}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          {sleeperStatus.hasJoined ? (
            <Badge className="bg-green-500/20 text-green-600 border-green-300">
              <Check className="w-3 h-3 mr-1" />
              Joined Sleeper
            </Badge>
          ) : (
            <Badge variant="outline" className="text-amber-600 border-amber-300">
              Awaiting Sleeper Join
            </Badge>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Paid ${(pending.amountPaidCents / 100).toFixed(2)} ({pending.yearsPaid}yr)
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={checkSleeperStatus}
          disabled={sleeperStatus.checking}
          data-testid={`button-check-status-${pending.id}`}
        >
          {sleeperStatus.checking ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button
              size="sm"
              variant="destructive"
              data-testid={`button-refund-${pending.id}`}
            >
              Refund
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Refund Pending Member</DialogTitle>
              <DialogDescription>
                This will refund the payment to {pending.sleeperUsername} and remove their reservation.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-3 bg-destructive/10 rounded-lg">
                <p className="text-sm font-medium">Amount to refund</p>
                <p className="text-2xl font-bold">${(pending.amountPaidCents / 100).toFixed(2)}</p>
              </div>
              <Button
                onClick={() => onRefund(pending.id, "Member did not join on Sleeper")}
                disabled={isRefunding}
                variant="destructive"
                className="w-full"
                data-testid={`button-confirm-refund-${pending.id}`}
              >
                {isRefunding ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  "Process Refund"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
