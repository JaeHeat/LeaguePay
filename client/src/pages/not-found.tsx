import { Button } from "@/components/ui/button";
import { Home, Search, HelpCircle, Trophy } from "lucide-react";
import { Link } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";

export default function NotFound() {
  usePageMeta({ title: "Page Not Found | LeaguePay" });

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background px-4">
      {/* Logo */}
      <Link href="/" className="mb-10">
        <span className="font-bold text-xl">
          <span className="text-foreground">League</span>
          <span className="text-primary">Pay</span>
        </span>
      </Link>

      <div className="w-full max-w-md text-center space-y-6">
        {/* Big 404 */}
        <div className="relative">
          <p className="text-[120px] font-black leading-none text-muted/30 select-none" aria-hidden="true">404</p>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="p-4 rounded-full bg-primary/10 border border-primary/20">
              <Trophy className="w-10 h-10 text-primary" />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-not-found-title">
            This page got cut from the roster
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed" data-testid="text-not-found-description">
            The page you're looking for doesn't exist or has been moved. Let's get you back in the game.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <Link href="/dashboard">
            <Button className="w-full gap-2" data-testid="link-go-home">
              <Home className="w-4 h-4" />
              Back to Dashboard
            </Button>
          </Link>
          <Link href="/marketplace">
            <Button variant="outline" className="w-full gap-2" data-testid="link-marketplace">
              <Search className="w-4 h-4" />
              Browse Marketplace
            </Button>
          </Link>
          <Link href="/support">
            <Button variant="ghost" className="w-full gap-2 text-muted-foreground" data-testid="link-get-help">
              <HelpCircle className="w-4 h-4" />
              Contact Support
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
