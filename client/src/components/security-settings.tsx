import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShieldCheck, ShieldAlert, MailCheck, MailWarning, KeyRound, Copy, Loader2 } from "lucide-react";

// Account-security panel: email verification + two-factor authentication. These gate withdrawals,
// so this is where a user clears those gates.
export function SecuritySettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableCode, setDisableCode] = useState("");

  const emailVerified = (user as any)?.emailVerified;
  const totpEnabled = (user as any)?.totpEnabled;

  const resend = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/auth/resend-verification")).json(),
    onSuccess: (d: any) => toast({ title: "Email sent", description: d.message }),
    onError: (e: Error) => toast({ title: "Couldn't send", description: e.message, variant: "destructive" }),
  });

  const startSetup = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/auth/2fa/setup")).json(),
    onSuccess: (d: any) => setSetup({ secret: d.secret, otpauthUrl: d.otpauthUrl }),
    onError: (e: Error) => toast({ title: "Couldn't start setup", description: e.message, variant: "destructive" }),
  });

  const enable = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/auth/2fa/enable", { code })).json(),
    onSuccess: (d: any) => {
      setRecoveryCodes(d.recoveryCodes);
      setSetup(null);
      setCode("");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "2FA enabled", description: "Save your recovery codes somewhere safe." });
    },
    onError: (e: Error) => toast({ title: "Couldn't enable 2FA", description: e.message, variant: "destructive" }),
  });

  const disable = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/auth/2fa/disable", { code: disableCode })).json(),
    onSuccess: () => {
      setDisableCode("");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "2FA disabled" });
    },
    onError: (e: Error) => toast({ title: "Couldn't disable 2FA", description: e.message, variant: "destructive" }),
  });

  const copy = (text: string) => { navigator.clipboard.writeText(text); toast({ title: "Copied" }); };

  return (
    <Card data-testid="card-security">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" /> Security
        </CardTitle>
        <CardDescription>Protect your wallet. Both are required to withdraw funds.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Email verification */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            {emailVerified
              ? <MailCheck className="w-4 h-4 text-green-500 mt-0.5" />
              : <MailWarning className="w-4 h-4 text-amber-500 mt-0.5" />}
            <div>
              <p className="text-sm font-medium">Email {emailVerified ? "verified" : "not verified"}</p>
              <p className="text-xs text-muted-foreground">
                {emailVerified ? user?.email : "Verify your email to enable withdrawals."}
              </p>
            </div>
          </div>
          {!emailVerified && (
            <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate()} data-testid="button-resend-verify">
              {resend.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Resend"}
            </Button>
          )}
        </div>

        <div className="border-t" />

        {/* Two-factor */}
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              {totpEnabled
                ? <ShieldCheck className="w-4 h-4 text-green-500 mt-0.5" />
                : <ShieldAlert className="w-4 h-4 text-amber-500 mt-0.5" />}
              <div>
                <p className="text-sm font-medium">Two-factor authentication {totpEnabled ? "on" : "off"}</p>
                <p className="text-xs text-muted-foreground">
                  {totpEnabled ? "A code from your authenticator is required for each withdrawal." : "Add an authenticator app for an extra layer on withdrawals."}
                </p>
              </div>
            </div>
            {!totpEnabled && !setup && (
              <Button size="sm" disabled={startSetup.isPending} onClick={() => startSetup.mutate()} data-testid="button-2fa-setup">
                {startSetup.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Enable 2FA"}
              </Button>
            )}
          </div>

          {/* Setup flow */}
          {setup && (
            <div className="mt-3 p-3 rounded-lg border bg-muted/30 space-y-2" data-testid="block-2fa-setup">
              <p className="text-xs text-muted-foreground">1. Add this secret to your authenticator app (Google Authenticator, Authy, 1Password):</p>
              <div className="flex items-center gap-2">
                <code className="text-xs font-mono bg-background border rounded px-2 py-1 flex-1 break-all">{setup.secret}</code>
                <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => copy(setup.secret)}><Copy className="w-3.5 h-3.5" /></Button>
              </div>
              <p className="text-xs text-muted-foreground">2. Enter the 6-digit code it shows:</p>
              <div className="flex items-center gap-2">
                <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="123456" inputMode="numeric" className="w-32" data-testid="input-2fa-code" />
                <Button size="sm" disabled={code.length !== 6 || enable.isPending} onClick={() => enable.mutate()} data-testid="button-2fa-enable">
                  {enable.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Confirm"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setSetup(null); setCode(""); }}>Cancel</Button>
              </div>
            </div>
          )}

          {/* Recovery codes (shown once) */}
          {recoveryCodes && (
            <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-2" data-testid="block-recovery-codes">
              <p className="text-xs font-medium flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" /> Recovery codes — save these now (shown once)</p>
              <div className="grid grid-cols-2 gap-1">
                {recoveryCodes.map((c) => <code key={c} className="text-xs font-mono">{c}</code>)}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(recoveryCodes.join("\n"))}><Copy className="w-3.5 h-3.5 mr-1" /> Copy all</Button>
                <Button size="sm" variant="ghost" onClick={() => setRecoveryCodes(null)}>I've saved them</Button>
              </div>
            </div>
          )}

          {/* Disable */}
          {totpEnabled && (
            <div className="mt-3 flex items-center gap-2">
              <Input value={disableCode} onChange={(e) => setDisableCode(e.target.value)} placeholder="Code to disable" className="w-44" data-testid="input-2fa-disable" />
              <Button size="sm" variant="outline" disabled={!disableCode || disable.isPending} onClick={() => disable.mutate()} data-testid="button-2fa-disable">
                {disable.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Disable 2FA"}
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
