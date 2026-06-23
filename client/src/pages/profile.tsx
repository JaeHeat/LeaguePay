import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SecuritySettings } from "@/components/security-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const US_STATES = [
  { code: "AL", name: "Alabama" }, { code: "AK", name: "Alaska" }, { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" }, { code: "CA", name: "California" }, { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" }, { code: "DE", name: "Delaware" }, { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" }, { code: "GA", name: "Georgia" }, { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" }, { code: "IL", name: "Illinois" }, { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" }, { code: "KS", name: "Kansas" }, { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" }, { code: "ME", name: "Maine" }, { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" }, { code: "MI", name: "Michigan" }, { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" }, { code: "MO", name: "Missouri" }, { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" }, { code: "NV", name: "Nevada" }, { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" }, { code: "NM", name: "New Mexico" }, { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" }, { code: "ND", name: "North Dakota" }, { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" }, { code: "OR", name: "Oregon" }, { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" }, { code: "SC", name: "South Carolina" }, { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" }, { code: "TX", name: "Texas" }, { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" }, { code: "VA", name: "Virginia" }, { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" }, { code: "WI", name: "Wisconsin" }, { code: "WY", name: "Wyoming" },
];
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { User, Link2, Unlink, Download, Trash2, Save, CheckCircle, Clock, XCircle, ExternalLink, CalendarDays, Shield, Camera, MessageSquare, Mail, ChevronDown, ChevronUp } from "lucide-react";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function ProfilePage() {
  usePageMeta({ title: "Account Settings | LeaguePay", description: "Manage your LeaguePay profile, linked accounts, and account preferences." });
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const uploadAvatarMutation = useMutation({
    mutationFn: async (dataUrl: string) => {
      const res = await apiRequest("PATCH", "/api/user/profile", { profileImageUrl: dataUrl });
      if (!res.ok) throw new Error("Upload failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Photo Updated", description: "Your profile photo has been updated." });
    },
    onError: () => {
      toast({ title: "Upload Failed", description: "Could not update profile photo.", variant: "destructive" });
    },
  });

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: "File too large", description: "Please choose an image under 2MB.", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) uploadAvatarMutation.mutate(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [state, setState] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showEmailChange, setShowEmailChange] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setState((user as any).state || "");
    }
  }, [user]);

  const { data: stripeStatus } = useQuery<{ status: string; details_submitted?: boolean; charges_enabled?: boolean }>({
    queryKey: ["/api/stripe-connect/status"],
    enabled: !!user,
  });

  const { data: sleeperLink } = useQuery<{ sleeperUsername: string | null; sleeperUserId: string | null; linked: boolean }>({
    queryKey: ["/api/user/sleeper-link"],
    enabled: !!user,
  });

  const profileMutation = useMutation({
    mutationFn: async (data: { firstName: string; lastName: string; state?: string }) => {
      await apiRequest("PATCH", "/api/user/profile", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Profile Updated", description: "Your profile has been saved." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const unlinkSleeperMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/user/sleeper-link");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/sleeper-link"] });
      toast({ title: "Sleeper Unlinked", description: "Your Sleeper account has been unlinked." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("GET", "/api/account/export");
      return res.json();
    },
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "leaguepay-data-export.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Export Complete", description: "Your data has been downloaded." });
    },
    onError: (error: Error) => {
      toast({ title: "Export Failed", description: error.message, variant: "destructive" });
    },
  });

  const changeEmailMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", "/api/user/change-email", { newEmail, currentPassword: emailCurrentPassword });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to change email");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Email Updated", description: "Your email address has been changed." });
      setShowEmailChange(false);
      setNewEmail("");
      setEmailCurrentPassword("");
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", "/api/user/change-password", { currentPassword, newPassword });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to change password");
      }
    },
    onSuccess: () => {
      toast({ title: "Password Changed", description: "Your password has been updated." });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/account");
    },
    onSuccess: () => {
      toast({ title: "Account Deleted", description: "Your account has been deleted." });
      window.location.href = "/";
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const getStripeStatusDisplay = () => {
    if (!stripeStatus) return { label: "Not connected", variant: "secondary" as const, icon: XCircle };
    if (stripeStatus.charges_enabled) return { label: "Connected", variant: "default" as const, icon: CheckCircle };
    if (stripeStatus.details_submitted) return { label: "Verifying", variant: "outline" as const, icon: Clock };
    return { label: "Not connected", variant: "secondary" as const, icon: XCircle };
  };

  const stripeDisplay = getStripeStatusDisplay();

  const getDisplayName = () => {
    if (firstName && lastName) return `${firstName} ${lastName}`;
    if (firstName) return firstName;
    if (lastName) return lastName;
    return user?.email?.split("@")[0] || "User";
  };

  const getInitials = () => {
    const f = firstName?.[0] || user?.email?.[0] || "U";
    const l = lastName?.[0] || "";
    return (f + l).toUpperCase();
  };

  const getMemberSince = () => {
    if (!user?.createdAt) return null;
    const date = new Date(user.createdAt);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  useEffect(() => {
    if (!user) {
      setLocation("/auth?returnUrl=/profile");
    }
  }, [user, setLocation]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background" data-testid="page-profile">
      <div className="max-w-3xl mx-auto p-4 space-y-6">
        <Breadcrumbs items={[{ label: "Profile & Settings" }]} />

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="relative group cursor-pointer" onClick={() => avatarFileInputRef.current?.click()} data-testid="button-upload-avatar">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={user.profileImageUrl || undefined} alt={getDisplayName()} />
                  <AvatarFallback className="text-lg" data-testid="text-avatar-fallback">{getInitials()}</AvatarFallback>
                </Avatar>
                <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  {uploadAvatarMutation.isPending
                    ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    : <Camera className="w-5 h-5 text-white" />
                  }
                </div>
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarFileChange}
                  data-testid="input-avatar-file"
                />
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-bold truncate" data-testid="text-display-name">{getDisplayName()}</h1>
                <p className="text-sm text-muted-foreground truncate" data-testid="text-user-email">{user.email}</p>
                <div className="flex items-center gap-3 mt-1 flex-wrap">
                  {getMemberSince() && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground" data-testid="text-member-since">
                      <CalendarDays className="w-3 h-3" />
                      Member since {getMemberSince()}
                    </span>
                  )}
                  {sleeperLink?.sleeperUsername && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground" data-testid="text-sleeper-username-header">
                      <Link2 className="w-3 h-3" />
                      Sleeper: {sleeperLink.sleeperUsername}
                    </span>
                  )}
                  {user.isAdmin && (
                    <Badge variant="secondary" className="text-xs" data-testid="badge-admin">
                      <Shield className="w-3 h-3 mr-1" />
                      Admin
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {(() => {
          const checks = [
            { label: "Profile photo", done: !!user.profileImageUrl },
            { label: "Full name", done: !!(firstName && lastName) },
            { label: "Sleeper account linked", done: !!sleeperLink?.linked },
            { label: "Stripe payouts enabled", done: stripeStatus?.charges_enabled === true },
          ];
          const completed = checks.filter(c => c.done).length;
          const pct = Math.round((completed / checks.length) * 100);
          if (pct === 100) return null;
          return (
            <Card data-testid="card-profile-completion">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-primary" />
                    Profile Completion
                  </CardTitle>
                  <span className="text-sm font-semibold text-primary" data-testid="text-completion-percent">{pct}%</span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden mb-3">
                  <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                </div>
                <ul className="space-y-1.5">
                  {checks.map((c) => (
                    <li key={c.label} className="flex items-center gap-2 text-sm" data-testid={`profile-check-${c.label.replace(/\s+/g, "-").toLowerCase()}`}>
                      <CheckCircle className={`w-4 h-4 ${c.done ? "text-green-500" : "text-muted-foreground/30"}`} />
                      <span className={c.done ? "text-muted-foreground line-through" : "text-foreground"}>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })()}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="w-5 h-5" />
              Personal Info
            </CardTitle>
            <CardDescription>Update your display name and personal details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  data-testid="input-first-name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  data-testid="input-last-name"
                />
              </div>
            </div>

            {(firstName || lastName) && (
              <div className="text-sm text-muted-foreground" data-testid="text-display-name-preview">
                Display name: <span className="font-medium text-foreground">{firstName}{firstName && lastName ? " " : ""}{lastName}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="state">State</Label>
              <Select value={state || undefined} onValueChange={setState}>
                <SelectTrigger id="state" className="w-full sm:w-56" data-testid="select-state">
                  <SelectValue placeholder="Select your state" />
                </SelectTrigger>
                <SelectContent>
                  {US_STATES.map((s) => (
                    <SelectItem key={s.code} value={s.code}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Required for paid leagues — some states restrict cash fantasy. We use this for eligibility only.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Email</Label>
                <button
                  type="button"
                  onClick={() => setShowEmailChange(v => !v)}
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                  data-testid="button-toggle-email-change"
                >
                  <Mail className="w-3 h-3" />
                  Change email
                  {showEmailChange ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>
              <Input value={user.email || ""} disabled data-testid="input-email" />
              {showEmailChange && (
                <div className="mt-3 space-y-3 p-3 rounded-lg bg-muted/40 border">
                  <p className="text-xs text-muted-foreground">Enter your new email address and current password to confirm the change.</p>
                  <div className="space-y-1">
                    <Label htmlFor="new-email" className="text-xs">New Email Address</Label>
                    <Input
                      id="new-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="new@example.com"
                      data-testid="input-new-email"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="email-current-password" className="text-xs">Current Password</Label>
                    <Input
                      id="email-current-password"
                      type="password"
                      value={emailCurrentPassword}
                      onChange={(e) => setEmailCurrentPassword(e.target.value)}
                      placeholder="Confirm your identity"
                      data-testid="input-email-current-password"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => changeEmailMutation.mutate()}
                      disabled={!newEmail || !emailCurrentPassword || changeEmailMutation.isPending}
                      data-testid="button-save-email"
                    >
                      {changeEmailMutation.isPending ? "Saving..." : "Save New Email"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setShowEmailChange(false); setNewEmail(""); setEmailCurrentPassword(""); }}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {sleeperLink?.sleeperUsername && (
              <div className="space-y-2">
                <Label>Linked Sleeper Username</Label>
                <Input value={sleeperLink.sleeperUsername} disabled data-testid="input-sleeper-username" />
              </div>
            )}

            <Button
              onClick={() => profileMutation.mutate({ firstName, lastName, state })}
              disabled={profileMutation.isPending}
              data-testid="button-save-profile"
            >
              <Save className="w-4 h-4 mr-2" />
              {profileMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="w-5 h-5" />
              Connected Accounts
            </CardTitle>
            <CardDescription>Link external services to your LeaguePay account.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">Sleeper</span>
                  {sleeperLink?.sleeperUsername ? (
                    <Badge variant="default" data-testid="badge-sleeper-linked">Linked</Badge>
                  ) : (
                    <Badge variant="secondary" data-testid="badge-sleeper-unlinked">Unlinked</Badge>
                  )}
                </div>
                <div className="text-sm text-muted-foreground" data-testid="text-sleeper-status">
                  {sleeperLink?.sleeperUsername
                    ? `Connected as ${sleeperLink.sleeperUsername}`
                    : "No Sleeper account connected"}
                </div>
              </div>
              {sleeperLink?.sleeperUsername ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => unlinkSleeperMutation.mutate()}
                  disabled={unlinkSleeperMutation.isPending}
                  data-testid="button-unlink-sleeper"
                >
                  <Unlink className="w-4 h-4 mr-2" />
                  Unlink
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.href = "/valuation"}
                  data-testid="button-link-sleeper"
                >
                  <Link2 className="w-4 h-4 mr-2" />
                  Link
                </Button>
              )}
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">Stripe Connect</span>
                  {stripeStatus?.charges_enabled ? (
                    <Badge variant="default" data-testid="badge-stripe-connected">Connected</Badge>
                  ) : stripeStatus?.details_submitted ? (
                    <Badge variant="outline" data-testid="badge-stripe-verifying">Verifying</Badge>
                  ) : (
                    <Badge variant="secondary" data-testid="badge-stripe-not-connected">Not Connected</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2" data-testid="text-stripe-status">
                  <stripeDisplay.icon className="w-4 h-4" />
                  <span className="text-sm text-muted-foreground">{stripeDisplay.label}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {stripeStatus?.charges_enabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.location.href = "/wallet"}
                    data-testid="button-manage-stripe"
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Manage
                  </Button>
                )}
                {!stripeStatus?.charges_enabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.location.href = "/wallet"}
                    data-testid="button-setup-stripe"
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Set Up
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <SecuritySettings />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Change Password
            </CardTitle>
            <CardDescription>Update your account password. You'll need your current password to confirm.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current Password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                data-testid="input-current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                data-testid="input-new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm New Password</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                data-testid="input-confirm-password"
              />
            </div>
            <Button
              onClick={() => changePasswordMutation.mutate()}
              disabled={
                changePasswordMutation.isPending ||
                !currentPassword ||
                newPassword.length < 8 ||
                newPassword !== confirmPassword
              }
              data-testid="button-change-password"
            >
              {changePasswordMutation.isPending ? "Saving..." : "Update Password"}
            </Button>
            {newPassword && confirmPassword && newPassword !== confirmPassword && (
              <p className="text-sm text-destructive">Passwords do not match.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="w-5 h-5" />
              Data & Privacy
            </CardTitle>
            <CardDescription>Export or delete your account data.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="font-medium text-sm">Export My Data</div>
                <div className="text-sm text-muted-foreground">
                  Download all your account data as a JSON file.
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => exportMutation.mutate()}
                disabled={exportMutation.isPending}
                data-testid="button-export-data"
              >
                <Download className="w-4 h-4 mr-2" />
                {exportMutation.isPending ? "Exporting..." : "Export"}
              </Button>
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="font-medium text-sm text-destructive">Delete Account</div>
                <div className="text-sm text-muted-foreground">
                  Permanently delete your account and all associated data.
                </div>
              </div>
              <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" data-testid="button-delete-account">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Account
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle data-testid="text-delete-dialog-title">Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action cannot be undone. This will permanently delete your account, remove your data from our servers, and unlink all connected services.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="space-y-2 py-2">
                    <Label htmlFor="deleteConfirm">Type <strong>DELETE</strong> to confirm</Label>
                    <Input
                      id="deleteConfirm"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      data-testid="input-delete-confirm"
                    />
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel
                      onClick={() => setDeleteConfirmText("")}
                      data-testid="button-cancel-delete"
                    >
                      Cancel
                    </AlertDialogCancel>
                    <Button
                      variant="destructive"
                      disabled={deleteConfirmText !== "DELETE" || deleteAccountMutation.isPending}
                      onClick={() => {
                        deleteAccountMutation.mutate();
                        setDeleteDialogOpen(false);
                        setDeleteConfirmText("");
                      }}
                      data-testid="button-confirm-delete"
                    >
                      {deleteAccountMutation.isPending ? "Deleting..." : "Delete My Account"}
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
