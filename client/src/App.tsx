import { lazy, Suspense, useEffect } from "react";
import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { EmailVerificationBanner } from "@/components/email-verification-banner";
import { ErrorBoundary } from "@/components/error-boundary";
import { useAuth } from "@/hooks/use-auth";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/landing";
import Dashboard from "@/pages/dashboard";
import AuthPage from "@/pages/auth";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { CommandPalette } from "@/components/command-palette";
import { initAnalytics, trackPageView } from "@/lib/analytics";

const CreateLeague = lazy(() => import("@/pages/create-league"));
const LeagueDetail = lazy(() => import("@/pages/league-detail"));
const Payment = lazy(() => import("@/pages/payment"));
const PaymentSuccess = lazy(() => import("@/pages/payment-success"));
const PendingSuccess = lazy(() => import("@/pages/pending-success"));
const Wallet = lazy(() => import("@/pages/wallet"));
const Admin = lazy(() => import("@/pages/admin"));
const CareerStats = lazy(() => import("@/pages/career-stats"));
const Leaderboard = lazy(() => import("@/pages/leaderboard"));
const SquaresPage = lazy(() => import("@/pages/squares"));
const SquaresGridPage = lazy(() => import("@/pages/squares-grid"));
const Marketplace = lazy(() => import("@/pages/marketplace"));
const MarketplaceListing = lazy(() => import("@/pages/marketplace-listing"));
const SellSpot = lazy(() => import("@/pages/sell-spot"));
const ListLeague = lazy(() => import("@/pages/list-league"));
const ResetPassword = lazy(() => import("@/pages/reset-password"));
const ClaimSuccess = lazy(() => import("@/pages/claim-success"));
const PaymentProgress = lazy(() => import("@/pages/payment-progress"));
const Notifications = lazy(() => import("@/pages/notifications"));
const Profile = lazy(() => import("@/pages/profile"));
const Support = lazy(() => import("@/pages/support"));
const YearInReview = lazy(() => import("@/pages/year-in-review"));
const Terms = lazy(() => import("@/pages/terms"));
const Privacy = lazy(() => import("@/pages/privacy"));

function Router() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const fallback = (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <Suspense fallback={fallback}>
      <EmailVerificationBanner />
      <Switch>
        <Route path="/" component={user ? Dashboard : Landing} />
        <Route path="/dashboard">{user ? <Dashboard /> : <Redirect to="/auth?returnUrl=/dashboard" />}</Route>
        <Route path="/auth" component={AuthPage} />
        <Route path="/auth/reset-password" component={ResetPassword} />
        <Route path="/create-league" component={CreateLeague} />
        <Route path="/leagues/new" component={CreateLeague} />
        <Route path="/leagues/:id" component={LeagueDetail} />
        <Route path="/pay/:leagueId" component={Payment} />
        <Route path="/pay/:leagueId/pending-success" component={PendingSuccess} />
        <Route path="/payment/success" component={PaymentSuccess} />
        <Route path="/wallet" component={Wallet} />
        <Route path="/admin" component={Admin} />
        <Route path="/career" component={CareerStats} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/squares" component={SquaresPage} />
        <Route path="/squares/:id" component={SquaresGridPage} />
        {/* Commodity tools (playoff odds, draft lottery/randomizer, dynasty valuation/portfolio,
            trade calculator, power rankings) were de-routed to focus the product on the dues→payout
            core + marketplace. The pages remain in the codebase but are no longer reachable. */}
        <Route path="/marketplace" component={Marketplace} />
        <Route path="/marketplace/claim-success" component={ClaimSuccess} />
        <Route path="/marketplace/:id" component={MarketplaceListing} />
        <Route path="/leagues/:leagueId/sell-spot" component={SellSpot} />
        <Route path="/leagues/:leagueId/list-league" component={ListLeague} />
        <Route path="/notifications" component={Notifications} />
        <Route path="/profile" component={Profile} />
        <Route path="/leagues/:id/progress" component={PaymentProgress} />
        <Route path="/support" component={Support} />
        <Route path="/terms" component={Terms} />
        <Route path="/privacy" component={Privacy} />
        <Route path="/year-in-review" component={YearInReview} />
        <Route path="/year-in-review/share/:token" component={YearInReview} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function AnalyticsTracker() {
  const [location] = useLocation();
  useEffect(() => {
    trackPageView(location);
  }, [location]);
  return null;
}

function App() {
  useEffect(() => {
    initAnalytics();
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="dark">
          <TooltipProvider>
            <Toaster />
            <AnalyticsTracker />
            <Router />
            <MobileBottomNav />
            <CommandPalette />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
