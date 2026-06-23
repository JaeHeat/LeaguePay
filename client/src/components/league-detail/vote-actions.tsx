import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Check, X } from "lucide-react";

export function VoteActions({ proposalId, voteMutation }: { proposalId: string; voteMutation: any }) {
  const [showDenyForm, setShowDenyForm] = useState(false);
  const [counterProposal, setCounterProposal] = useState("");

  if (showDenyForm) {
    return (
      <div className="space-y-2" data-testid={`deny-form-${proposalId}`}>
        <Textarea
          placeholder="Suggest alternative payout split (optional)"
          value={counterProposal}
          onChange={(e) => setCounterProposal(e.target.value)}
          className="text-sm"
          rows={3}
          data-testid={`textarea-counter-proposal-${proposalId}`}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => {
              setShowDenyForm(false);
              setCounterProposal("");
            }}
            data-testid={`button-cancel-deny-${proposalId}`}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1 text-destructive hover:text-destructive"
            disabled={voteMutation.isPending}
            onClick={() => voteMutation.mutate({ proposalId, vote: "deny", reason: counterProposal || undefined })}
            data-testid={`button-confirm-deny-${proposalId}`}
          >
            <X className="w-3 h-3" />
            Submit Deny
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant="outline"
        className="flex-1 gap-1"
        disabled={voteMutation.isPending}
        onClick={() => voteMutation.mutate({ proposalId, vote: "approve" })}
        data-testid={`button-vote-approve-${proposalId}`}
      >
        <Check className="w-3 h-3" />
        Approve
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="flex-1 gap-1 text-destructive hover:text-destructive"
        disabled={voteMutation.isPending}
        onClick={() => setShowDenyForm(true)}
        data-testid={`button-vote-deny-${proposalId}`}
      >
        <X className="w-3 h-3" />
        Deny
      </Button>
    </div>
  );
}
