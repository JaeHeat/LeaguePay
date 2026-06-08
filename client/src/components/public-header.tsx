import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { WalletBadge } from "@/components/wallet-badge";
import { GlobalSearch, useGlobalSearchShortcut } from "@/components/global-search";
import { useAuth } from "@/hooks/use-auth";
import { User, LogOut, Search, Menu, X, LayoutDashboard, Bell, Wallet } from "lucide-react";
import logoIcon from "@/assets/images/logo-icon.png";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface PublicHeaderProps {
  title?: string;
  backLink?: string;
  backLabel?: string;
}

export function PublicHeader({ title, backLink, backLabel }: PublicHeaderProps) {
  const { user, logout } = useAuth();
  const { open: searchOpen, setOpen: setSearchOpen } = useGlobalSearchShortcut();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 glass border-b">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link href="/">
              <div className="flex items-center gap-2 cursor-pointer shrink-0" data-testid="link-home">
                <img src={logoIcon} alt="LeaguePay" className="w-8 h-8 rounded-md" />
                <span className="font-semibold text-lg"><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
              </div>
            </Link>
            {title && (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <span className="text-muted-foreground">/</span>
                <span className="font-medium truncate">{title}</span>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSearchOpen(true)}
              data-testid="button-global-search"
            >
              <Search className="w-4 h-4" />
            </Button>
            <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
            <ThemeToggle />
            {user ? (
              <div className="flex items-center gap-2">
                <Link href="/dashboard">
                  <Button variant="ghost" size="sm" data-testid="button-dashboard">
                    <User className="w-4 h-4 mr-2" />
                    Dashboard
                  </Button>
                </Link>
                <NotificationBell />
                <WalletBadge />
                <Button variant="ghost" size="icon" onClick={() => logout()} data-testid="button-logout">
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <a href={`/auth?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
                <Button data-testid="button-sign-in">
                  Sign In
                </Button>
              </a>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSearchOpen(true)}
              data-testid="button-global-search-mobile"
            >
              <Search className="w-4 h-4" />
            </Button>
            <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
            {user && <NotificationBell />}
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" data-testid="button-mobile-menu">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <img src={logoIcon} alt="LeaguePay" className="w-6 h-6 rounded-md" />
                    <span><span className="text-foreground">League</span><span className="text-primary">Pay</span></span>
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col gap-2 mt-6">
                  {user ? (
                    <>
                      <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                        <Button variant="ghost" className="w-full justify-start gap-3" data-testid="button-dashboard-mobile">
                          <LayoutDashboard className="w-4 h-4" />
                          Dashboard
                        </Button>
                      </Link>
                      <Link href="/wallet" onClick={() => setMobileMenuOpen(false)}>
                        <Button variant="ghost" className="w-full justify-start gap-3" data-testid="button-wallet-mobile">
                          <Wallet className="w-4 h-4" />
                          Wallet
                        </Button>
                      </Link>
                      <div className="border-t my-2" />
                      <div className="flex items-center justify-between px-4 py-2">
                        <span className="text-sm text-muted-foreground">Theme</span>
                        <ThemeToggle />
                      </div>
                      <div className="border-t my-2" />
                      <Button
                        variant="ghost"
                        className="w-full justify-start gap-3 text-destructive"
                        onClick={() => {
                          logout();
                          setMobileMenuOpen(false);
                        }}
                        data-testid="button-logout-mobile"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-4 py-2">
                        <span className="text-sm text-muted-foreground">Theme</span>
                        <ThemeToggle />
                      </div>
                      <div className="border-t my-2" />
                      <a
                        href={`/auth?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`}
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <Button className="w-full" data-testid="button-sign-in-mobile">
                          Sign In
                        </Button>
                      </a>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
