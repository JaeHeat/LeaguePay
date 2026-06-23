import { useState, useMemo, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { US_STATES } from "@/lib/us-states";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Loader2, Mail, Lock, User, Eye, EyeOff, Check, Shield, CreditCard, AlertTriangle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { motion, AnimatePresence } from "framer-motion";
import logoIcon from "@/assets/images/logo-icon.png";

function useCapsLock() {
  const [capsLockOn, setCapsLockOn] = useState(false);
  const handler = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState && e.getModifierState("CapsLock"));
  };
  return { capsLockOn, handler };
}

type AuthMode = "login" | "register";

const authSchema = z.object({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  state: z.string().optional(),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  confirmPassword: z.string().optional(),
});

const loginSchema = authSchema.extend({
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  state: z.string().min(2, "Please select your state"),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string().min(1, "Please confirm your password"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type AuthValues = z.infer<typeof authSchema>;

function getPasswordStrength(password: string) {
  const checks = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  let level: "Weak" | "Fair" | "Strong";
  let color: string;
  if (score <= 1) { level = "Weak"; color = "bg-red-500"; }
  else if (score <= 2) { level = "Fair"; color = "bg-yellow-500"; }
  else { level = "Strong"; color = "bg-green-500"; }
  return { checks, score, level, color };
}

function PasswordStrengthIndicator({ password }: { password: string }) {
  const { checks, score, level, color } = useMemo(() => getPasswordStrength(password), [password]);
  if (!password) return null;

  const textColor = level === "Weak" ? "text-red-500" : level === "Fair" ? "text-yellow-500" : "text-green-500";

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="space-y-2"
      data-testid="password-strength-indicator"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 flex-1">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${i <= score ? color : "bg-muted"}`}
            />
          ))}
        </div>
        <span className={`text-xs font-medium ${textColor}`} data-testid="text-password-strength">{level}</span>
      </div>
      <ul className="space-y-1">
        {[
          { key: "length", label: "At least 8 characters", met: checks.length },
          { key: "uppercase", label: "One uppercase letter", met: checks.uppercase },
          { key: "number", label: "One number", met: checks.number },
          { key: "special", label: "One special character", met: checks.special },
        ].map((req) => (
          <li key={req.key} className="flex items-center gap-2 text-xs" data-testid={`check-${req.key}`}>
            <Check className={`w-3 h-3 flex-shrink-0 ${req.met ? "text-green-500" : "text-muted-foreground/40"}`} />
            <span className={req.met ? "text-muted-foreground" : "text-muted-foreground/60"}>{req.label}</span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

function TrustBanner() {
  const { data: stats } = useQuery<{ leaguesManaged: number; totalCollected: number; happyMembers: number }>({
    queryKey: ["/api/stats/public"],
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="flex flex-wrap items-center justify-center gap-4 mt-4"
      data-testid="trust-banner"
    >
      {stats && stats.leaguesManaged > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="text-trusted-commissioners">
          <Shield className="w-3.5 h-3.5 text-primary" />
          <span>Trusted by {stats.leaguesManaged.toLocaleString()}+ commissioners</span>
        </div>
      )}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="badge-stripe-secured">
        <Lock className="w-3.5 h-3.5 text-green-500" />
        <span>Secured by Stripe</span>
      </div>
    </motion.div>
  );
}

export default function AuthPage() {
  usePageMeta({ title: "Sign In | LeaguePay", description: "Sign in to your LeaguePay account to manage league dues, track payments, and collect winnings." });
  const initialMode = (new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login") as AuthMode;
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const { capsLockOn, handler: capsLockHandler } = useCapsLock();
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const searchParams = new URLSearchParams(window.location.search);
  const rawReturnUrl = searchParams.get("returnUrl") || "/";
  const returnUrl = rawReturnUrl.startsWith("/") && !rawReturnUrl.startsWith("//") ? rawReturnUrl : "/";
  const sessionExpired = searchParams.get("session") === "expired";

  useEffect(() => {
    if (sessionExpired) {
      toast({
        title: "Session expired",
        description: "Please sign in again to continue.",
        variant: "destructive",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authLoading && user && !sessionExpired) {
      setLocation(returnUrl);
    }
  }, [user, authLoading, sessionExpired, returnUrl, setLocation]);

  const form = useForm<AuthValues>({
    resolver: zodResolver(mode === "login" ? loginSchema : registerSchema),
    defaultValues: { firstName: "", lastName: "", state: "", email: "", password: "", confirmPassword: "" },
  });

  const watchedPassword = form.watch("password");

  const loginMutation = useMutation({
    mutationFn: async (data: { email: string; password: string }) => {
      const res = await apiRequest("POST", "/api/auth/login", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setLocation(returnUrl);
    },
    onError: (error: Error) => {
      const msg = error.message.includes("401")
        ? "Invalid email or password"
        : error.message.includes("400")
        ? "Please enter both email and password"
        : "Something went wrong. Please try again.";
      toast({ title: "Login Failed", description: msg, variant: "destructive" });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (data: { email: string; password: string; firstName: string; lastName: string; state: string }) => {
      const res = await apiRequest("POST", "/api/auth/register", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setLocation(returnUrl);
    },
    onError: (error: Error) => {
      const msg = error.message.includes("409")
        ? "An account with this email already exists"
        : error.message.includes("400")
        ? "Please fill in all required fields. Password must be at least 8 characters."
        : "Something went wrong. Please try again.";
      toast({ title: "Registration Failed", description: msg, variant: "destructive" });
    },
  });

  const forgotMutation = useMutation({
    mutationFn: async (data: { email: string }) => {
      const res = await apiRequest("POST", "/api/auth/forgot-password", data);
      return res.json();
    },
    onSuccess: () => {
      setForgotSent(true);
    },
    onError: () => {
      toast({ title: "Error", description: "Something went wrong. Please try again.", variant: "destructive" });
    },
  });

  const handleSubmit = (values: AuthValues) => {
    if (mode === "login") {
      loginMutation.mutate({ email: values.email, password: values.password });
    } else {
      if (!agreedToTerms) {
        toast({
          title: "Please agree to the terms",
          description: "You must accept the Terms of Service and Privacy Policy to create an account.",
          variant: "destructive",
        });
        return;
      }
      registerMutation.mutate({
        email: values.email,
        password: values.password,
        firstName: values.firstName || "",
        lastName: values.lastName || "",
        state: values.state || "",
      });
    }
  };

  const isPending = loginMutation.isPending || registerMutation.isPending;

  const switchMode = (newMode: AuthMode) => {
    setMode(newMode);
    form.reset({ firstName: "", lastName: "", email: "", password: "", confirmPassword: "" });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="sticky top-0 z-50 glass border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <Link href="/" className="flex items-center gap-2" data-testid="link-home">
              <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
              <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="text-center mb-8">
            <img src={logoIcon} alt="LeaguePay" className="w-16 h-16 rounded-xl mx-auto mb-4" />
            <h1 className="text-2xl font-bold">
              <span className="text-foreground">League</span><span className="text-primary">Pay</span>
            </h1>
            <p className="text-muted-foreground mt-2">
              {mode === "login"
                ? "Welcome back! Sign in to manage your leagues."
                : "Create your account to get started."}
            </p>
          </div>

          {returnUrl.startsWith("/pay/") && (
            <div className="mb-4 flex items-center gap-3 p-3 bg-primary/5 border border-primary/20 rounded-lg" data-testid="banner-payment-context">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground">
                You'll be returned to your payment after signing in.
              </p>
            </div>
          )}

          <Card className="p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <AnimatePresence mode="wait">
                  {mode === "register" && (
                    <motion.div
                      key="name-fields"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-4 overflow-hidden"
                    >
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          control={form.control}
                          name="firstName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>First Name</FormLabel>
                              <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                <FormControl>
                                  <Input
                                    {...field}
                                    data-testid="input-first-name"
                                    placeholder="First"
                                    className="pl-10"
                                    disabled={isPending}
                                    autoFocus={mode === "register"}
                                  />
                                </FormControl>
                              </div>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="lastName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Last Name</FormLabel>
                              <FormControl>
                                <Input
                                  {...field}
                                  data-testid="input-last-name"
                                  placeholder="Last"
                                  disabled={isPending}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                      <FormField
                        control={form.control}
                        name="state"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>State</FormLabel>
                            <FormControl>
                              <select
                                {...field}
                                data-testid="select-register-state"
                                disabled={isPending}
                                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                              >
                                <option value="">Select your state…</option>
                                {US_STATES.map((s) => (
                                  <option key={s.code} value={s.code}>{s.name}</option>
                                ))}
                              </select>
                            </FormControl>
                            <p className="text-xs text-muted-foreground">Required — paid leagues aren't available in some states.</p>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input
                            {...field}
                            data-testid="input-email"
                            type="email"
                            placeholder="you@example.com"
                            className="pl-10"
                            disabled={isPending}
                            autoComplete="email"
                            autoFocus={mode === "login"}
                          />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <FormControl>
                          <Input
                            {...field}
                            data-testid="input-password"
                            type={showPassword ? "text" : "password"}
                            placeholder={mode === "register" ? "Min 8 characters" : "Enter your password"}
                            className="pl-10 pr-10"
                            disabled={isPending}
                            autoComplete={mode === "login" ? "current-password" : "new-password"}
                            onKeyDown={capsLockHandler}
                            onKeyUp={capsLockHandler}
                          />
                        </FormControl>
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                          data-testid="button-toggle-password"
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {capsLockOn && (
                        <p className="text-xs text-amber-600 dark:text-amber-500 flex items-center gap-1.5 mt-1" data-testid="text-caps-lock-warning">
                          <AlertTriangle className="w-3 h-3" />
                          Caps Lock is on
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <AnimatePresence>
                  {mode === "register" && (
                    <PasswordStrengthIndicator password={watchedPassword} />
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {mode === "register" && (
                    <motion.div
                      key="confirm-password"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <FormField
                        control={form.control}
                        name="confirmPassword"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Confirm Password</FormLabel>
                            <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                              <FormControl>
                                <Input
                                  {...field}
                                  data-testid="input-confirm-password"
                                  type="password"
                                  placeholder="Re-enter your password"
                                  className="pl-10"
                                  disabled={isPending}
                                  autoComplete="new-password"
                                />
                              </FormControl>
                            </div>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {mode === "login" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => { setForgotEmail(form.getValues("email")); setForgotSent(false); setForgotOpen(true); }}
                      className="text-sm text-primary hover:underline"
                      data-testid="button-forgot-password"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {mode === "register" && (
                  <div className="flex items-start gap-2 pt-1" data-testid="terms-agreement">
                    <Checkbox
                      id="agree-terms"
                      checked={agreedToTerms}
                      onCheckedChange={(v) => setAgreedToTerms(!!v)}
                      className="mt-0.5"
                      data-testid="checkbox-agree-terms"
                    />
                    <Label htmlFor="agree-terms" className="text-xs text-muted-foreground font-normal leading-relaxed cursor-pointer">
                      I agree to the{" "}
                      <a href="/terms" target="_blank" className="text-primary hover:underline">Terms of Service</a>{" "}
                      and{" "}
                      <a href="/privacy" target="_blank" className="text-primary hover:underline">Privacy Policy</a>.
                    </Label>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={isPending || (mode === "register" && !agreedToTerms)}
                  data-testid="button-auth-submit"
                >
                  {isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : mode === "login" ? (
                    "Sign In"
                  ) : (
                    "Create Account"
                  )}
                </Button>
              </form>
            </Form>

            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground">
                {mode === "login" ? (
                  <>
                    Don't have an account?{" "}
                    <button
                      onClick={() => switchMode("register")}
                      className="text-primary font-medium hover:underline"
                      data-testid="button-switch-register"
                    >
                      Create one
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      onClick={() => switchMode("login")}
                      className="text-primary font-medium hover:underline"
                      data-testid="button-switch-login"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </div>
          </Card>

          <TrustBanner />
        </motion.div>
      </main>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent data-testid="dialog-forgot-password">
          <DialogHeader>
            <DialogTitle>Reset Your Password</DialogTitle>
            <DialogDescription>
              {forgotSent
                ? "Check your email for reset instructions."
                : "Enter your email address and we'll send you a link to reset your password."}
            </DialogDescription>
          </DialogHeader>
          {forgotSent ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
                <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                  <Check className="w-4 h-4 text-green-500" />
                </div>
                <p className="text-sm">
                  If an account with that email exists, you'll receive password reset instructions shortly.
                </p>
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setForgotOpen(false)}
                data-testid="button-close-forgot"
              >
                Back to Sign In
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (forgotEmail) forgotMutation.mutate({ email: forgotEmail });
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="pl-10"
                    required
                    disabled={forgotMutation.isPending}
                    data-testid="input-forgot-email"
                  />
                </div>
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={!forgotEmail || forgotMutation.isPending}
                data-testid="button-send-reset"
              >
                {forgotMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  "Send Reset Link"
                )}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
