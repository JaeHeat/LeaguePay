import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { MailWarning, Loader2 } from "lucide-react";

// Persistent prompt shown to logged-in users who haven't verified their email. Verification gates
// withdrawals, so this is the nudge to complete onboarding. Render once near the top of the app.
export function EmailVerificationBanner() {
  const { user } = useAuth();
  const { toast } = useToast();

  const resend = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/auth/resend-verification")).json(),
    onSuccess: (d: any) => toast({ title: "Verification email sent", description: d?.message || "Check your inbox." }),
    onError: (e: Error) => toast({ title: "Couldn't send", description: e.message, variant: "destructive" }),
  });

  // Only show for authenticated, unverified users.
  if (!user || (user as any).emailVerified !== false) return null;

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/30" data-testid="banner-email-verify">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm">
          <MailWarning className="w-4 h-4 text-amber-500 shrink-0" />
          <span><span className="font-medium">Verify your email</span> to enable withdrawals and secure your account.</span>
        </div>
        <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate()} data-testid="button-banner-resend-verify">
          {resend.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Resend email"}
        </Button>
      </div>
    </div>
  );
}
