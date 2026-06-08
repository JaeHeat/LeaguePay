import { useState, useEffect, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";

interface SleeperLeague {
  leagueId: string;
  name: string;
  season: string;
  size?: number;
  totalRosters?: number;
  type?: string;
  isSuperFlex?: boolean;
  avatarUrl?: string | null;
  rosterPositions?: string[];
  scoringSettings?: Record<string, number>;
  sport?: string;
}

interface SleeperUser {
  user: {
    user_id: string;
    username: string;
    display_name: string;
    avatar: string | null;
  };
  leagues: SleeperLeague[];
}

interface UseSleeperLinkOptions {
  autoLoad?: boolean;
  dynastyOnly?: boolean;
}

export function useSleeperLink(options: UseSleeperLinkOptions = {}) {
  const { autoLoad = true, dynastyOnly = true } = options;
  const { toast } = useToast();

  const [sleeperUsername, setSleeperUsername] = useState("");
  const [sleeperUser, setSleeperUser] = useState<SleeperUser | null>(null);
  const [sleeperLinked, setSleeperLinked] = useState(false);
  const [isLoadingUser, setIsLoadingUser] = useState(false);
  const [isLinkingAccount, setIsLinkingAccount] = useState(false);
  const [hasCheckedLink, setHasCheckedLink] = useState(false);

  const checkLinkedAccount = useCallback(async () => {
    try {
      const response = await fetch("/api/user/sleeper-link");
      if (response.ok) {
        const data = await response.json();
        if (data.sleeperUsername) {
          setSleeperUsername(data.sleeperUsername);
          setSleeperLinked(true);
          return data.sleeperUsername;
        }
      }
    } catch (error) {
      // Silently fail - user may not be logged in
    }
    setHasCheckedLink(true);
    return null;
  }, []);

  const lookupUser = useCallback(async (username?: string) => {
    const usernameToLookup = username || sleeperUsername;
    if (!usernameToLookup.trim()) return null;
    
    setIsLoadingUser(true);
    try {
      const dynastyParam = dynastyOnly ? "?dynasty=true" : "";
      const response = await fetch(`/api/valuation/user/${encodeURIComponent(usernameToLookup.trim())}${dynastyParam}`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "User not found");
      }
      const data = await response.json();
      setSleeperUser(data);
      return data;
    } catch (error: any) {
      toast({
        title: "User Not Found",
        description: error.message || "Could not find that Sleeper username.",
        variant: "destructive",
      });
      return null;
    } finally {
      setIsLoadingUser(false);
    }
  }, [sleeperUsername, dynastyOnly, toast]);

  const linkAccount = useCallback(async () => {
    if (!sleeperUsername.trim() || !sleeperUser) return false;
    
    setIsLinkingAccount(true);
    try {
      const response = await fetch("/api/user/sleeper-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sleeperUsername: sleeperUsername.trim() }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to link account");
      }
      
      setSleeperLinked(true);
      toast({
        title: "Account Linked",
        description: "Your Sleeper account will be remembered for next time.",
      });
      return true;
    } catch (error: any) {
      toast({
        title: "Link Failed",
        description: error.message || "Could not link your Sleeper account.",
        variant: "destructive",
      });
      return false;
    } finally {
      setIsLinkingAccount(false);
    }
  }, [sleeperUsername, sleeperUser, toast]);

  const unlinkAccount = useCallback(async () => {
    try {
      const response = await fetch("/api/user/sleeper-link", {
        method: "DELETE",
      });
      
      if (!response.ok) {
        throw new Error("Failed to unlink account");
      }
      
      setSleeperLinked(false);
      setSleeperUsername("");
      setSleeperUser(null);
      toast({
        title: "Account Unlinked",
        description: "Your Sleeper account has been unlinked.",
      });
      return true;
    } catch (error) {
      toast({
        title: "Unlink Failed",
        description: "Could not unlink your Sleeper account.",
        variant: "destructive",
      });
      return false;
    }
  }, [toast]);

  const reset = useCallback(() => {
    if (!sleeperLinked) {
      setSleeperUsername("");
    }
    setSleeperUser(null);
  }, [sleeperLinked]);

  useEffect(() => {
    if (autoLoad && !hasCheckedLink) {
      checkLinkedAccount().then(async (linkedUsername) => {
        if (linkedUsername) {
          await lookupUser(linkedUsername);
        }
        setHasCheckedLink(true);
      });
    }
  }, [autoLoad, hasCheckedLink, checkLinkedAccount, lookupUser]);

  return {
    sleeperUsername,
    setSleeperUsername,
    sleeperUser,
    sleeperLinked,
    isLoadingUser,
    isLinkingAccount,
    hasCheckedLink,
    lookupUser,
    linkAccount,
    unlinkAccount,
    reset,
    checkLinkedAccount,
  };
}
