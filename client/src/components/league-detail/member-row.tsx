import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReputationBadge } from "@/components/reputation-score";
import { format } from "date-fns";
import { Check, X, Copy, DollarSign, Loader2, Mail, RotateCcw } from "lucide-react";
import type { Member } from "@shared/schema";

interface MemberWithSeasonPayments extends Member {
  paidThroughYear?: number | null;
  paidYears?: string[];
  unpaidYears?: string[];
}

export function MemberRow({ member, isDynasty, isCommissioner, leagueId }: { member: MemberWithSeasonPayments; isDynasty?: boolean; isCommissioner?: boolean; leagueId?: string }) {
  const isPaid = member.paymentStatus === "paid";
  const { toast } = useToast();
  const [showConfirm, setShowConfirm] = useState(false);
  const [markPaidNote, setMarkPaidNote] = useState("");
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [invoiceEmail, setInvoiceEmail] = useState(member.email || "");

  const sendInvoiceMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/send-invoice`, {
        email: invoiceEmail.trim() || undefined,
      });
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: data.success ? "Invoice Sent!" : "Could Not Send", description: data.message });
      if (data.success) setShowInvoiceDialog(false);
    },
    onError: () => {
      toast({ title: "Error", description: "Could not send invoice", variant: "destructive" });
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: async () => {
      const note = markPaidNote.trim() || "Marked as paid by commissioner (offline/cash payment)";
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/mark-paid`, {
        note,
      });
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Member marked as paid", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
      setShowConfirm(false);
      setMarkPaidNote("");
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const revertPaidMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/leagues/${leagueId}/members/${member.id}/revert-paid`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Payment reverted", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", leagueId] });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div className={`flex flex-col gap-2 p-3 rounded-lg bg-muted/30 ${showConfirm ? "" : ""}`}>
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10">
          <AvatarImage src={member.avatarUrl || undefined} />
          <AvatarFallback className={isPaid ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}>
            {member.displayName[0]?.toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium truncate" data-testid={`text-member-name-${member.id}`}>
              {member.displayName}
            </p>
            {member.userId && (
              <ReputationBadge userId={member.userId} />
            )}
          </div>
          {member.paidAt ? (
            <p className="text-xs text-muted-foreground">
              Paid {format(new Date(member.paidAt), "MMM d")}
            </p>
          ) : !isPaid ? (
            <p className="text-xs text-destructive">Payment due</p>
          ) : null}
        </div>
        {isPaid && isCommissioner && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground hover:text-destructive shrink-0"
            onClick={() => revertPaidMutation.mutate()}
            disabled={revertPaidMutation.isPending}
            title="Revert to unpaid"
            data-testid={`button-revert-paid-${member.id}`}
          >
            {revertPaidMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
          </Button>
        )}

        {!isPaid && isCommissioner && !showConfirm && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setShowConfirm(true)}
              data-testid={`button-mark-paid-${member.id}`}
            >
              <DollarSign className="w-3 h-3 mr-1" />
              Mark Paid
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => setShowInvoiceDialog(true)}
              data-testid={`button-send-invoice-${member.id}`}
              title="Send payment invoice by email"
            >
              <Mail className="w-3 h-3 mr-1" />
              Invoice
            </Button>
            {leagueId && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                title="Copy payment link"
                data-testid={`button-copy-payment-link-${member.id}`}
                onClick={() => {
                  const link = `${window.location.origin}/pay/${leagueId}?member=${member.id}`;
                  navigator.clipboard.writeText(link).then(() => {
                    toast({ title: "Link copied!", description: `Payment link for ${member.displayName} copied to clipboard.` });
                  });
                }}
              >
                <Copy className="w-3 h-3" />
              </Button>
            )}
          </div>
        )}

        <Dialog open={showInvoiceDialog} onOpenChange={setShowInvoiceDialog}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Send Payment Invoice</DialogTitle>
              <DialogDescription>
                Send a payment link to {member.displayName} by email.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <div>
                <label className="text-sm font-medium">Email Address</label>
                <Input
                  type="email"
                  placeholder="member@example.com"
                  value={invoiceEmail}
                  onChange={(e) => setInvoiceEmail(e.target.value)}
                  className="mt-1"
                  data-testid={`input-invoice-email-${member.id}`}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {member.email ? `Pre-filled from member record` : "Enter the member's email address"}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  onClick={() => sendInvoiceMutation.mutate()}
                  disabled={sendInvoiceMutation.isPending || !invoiceEmail}
                  data-testid={`button-confirm-invoice-${member.id}`}
                >
                  {sendInvoiceMutation.isPending ? "Sending..." : "Send Invoice"}
                </Button>
                <Button variant="outline" onClick={() => setShowInvoiceDialog(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
          isPaid
            ? "bg-primary/20 text-primary"
            : "bg-destructive/20 text-destructive"
        }`}>
          {isPaid ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
        </div>
      </div>
      {!isPaid && isCommissioner && showConfirm && (
        <div className="flex flex-col gap-2 pl-13">
          <Input
            placeholder='Optional note, e.g. "Paid via Venmo 2/15"'
            value={markPaidNote}
            onChange={(e) => setMarkPaidNote(e.target.value)}
            className="text-sm"
            data-testid={`input-mark-paid-note-${member.id}`}
          />
          <div className="flex items-center gap-1.5">
            <Button
              variant="default"
              size="sm"
              className="text-xs"
              onClick={() => markPaidMutation.mutate()}
              disabled={markPaidMutation.isPending}
              data-testid={`button-confirm-mark-paid-${member.id}`}
            >
              {markPaidMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Confirm"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => { setShowConfirm(false); setMarkPaidNote(""); }}
              data-testid={`button-cancel-mark-paid-${member.id}`}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
