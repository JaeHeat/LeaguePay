import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, ArrowRight, Check, X, Search, Link as LinkIcon } from "lucide-react";

interface SleeperUsernameInputProps {
  username: string;
  onUsernameChange: (username: string) => void;
  onLookup: () => void;
  isLoading: boolean;
  isLinked: boolean;
  onLink?: () => void;
  onUnlink?: () => void;
  isLinking?: boolean;
  showLinkOption?: boolean;
  title?: string;
  description?: string;
  icon?: typeof Search;
  placeholder?: string;
}

export function SleeperUsernameInput({
  username,
  onUsernameChange,
  onLookup,
  isLoading,
  isLinked,
  onLink,
  onUnlink,
  isLinking = false,
  showLinkOption = true,
  title = "Enter Sleeper Username",
  description = "We'll find your dynasty leagues",
  icon: Icon = Search,
  placeholder = "Your Sleeper username",
}: SleeperUsernameInputProps) {
  return (
    <Card className="max-w-md mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="w-5 h-5" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder={placeholder}
            value={username}
            onChange={(e) => onUsernameChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onLookup()}
            disabled={isLinked}
            data-testid="input-sleeper-username"
          />
          <Button
            onClick={onLookup}
            disabled={isLoading || isLinked || !username.trim()}
            data-testid="button-lookup-user"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </Button>
        </div>

        {isLinked && onUnlink && (
          <div className="flex items-center justify-between text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
            <span className="flex items-center gap-2">
              <Check className="w-4 h-4 text-green-500" />
              Linked to {username}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={onUnlink}
              className="h-auto py-1 px-2"
              data-testid="button-unlink-sleeper"
            >
              <X className="w-4 h-4 mr-1" />
              Unlink
            </Button>
          </div>
        )}

        {!isLinked && showLinkOption && onLink && username.trim() && (
          <Button
            variant="outline"
            size="sm"
            onClick={onLink}
            disabled={isLinking}
            className="w-full"
            data-testid="button-link-sleeper"
          >
            {isLinking ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <LinkIcon className="w-4 h-4 mr-2" />
            )}
            Remember My Sleeper Account
          </Button>
        )}

        <p className="text-xs text-muted-foreground">
          Your Sleeper username is case-sensitive
        </p>
      </CardContent>
    </Card>
  );
}

interface SleeperUserHeaderProps {
  user: {
    avatar?: string | null;
    display_name?: string;
    displayName?: string;
    username: string;
  };
  isLinked?: boolean;
  onLink?: () => void;
  onUnlink?: () => void;
  isLinking?: boolean;
  onReset: () => void;
  showLinkOption?: boolean;
}

export function SleeperUserHeader({
  user,
  isLinked = false,
  onLink,
  onUnlink,
  isLinking = false,
  onReset,
  showLinkOption = true,
}: SleeperUserHeaderProps) {
  const displayName = user.display_name || user.displayName || user.username;
  
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        {user.avatar && (
          <img
            src={`https://sleepercdn.com/avatars/thumbs/${user.avatar}`}
            alt={displayName}
            className="w-10 h-10 rounded-full"
          />
        )}
        <div>
          <p className="font-semibold">{displayName}</p>
          <p className="text-sm text-muted-foreground">@{user.username}</p>
        </div>
      </div>
      
      <div className="flex items-center gap-2">
        {showLinkOption && !isLinked && onLink && (
          <Button
            variant="outline"
            size="sm"
            onClick={onLink}
            disabled={isLinking}
            data-testid="button-link-sleeper"
          >
            {isLinking ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <LinkIcon className="w-4 h-4 mr-2" />
            )}
            Remember
          </Button>
        )}
        
        {isLinked && onUnlink && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onUnlink}
            data-testid="button-unlink-sleeper"
          >
            <X className="w-4 h-4 mr-1" />
            Unlink
          </Button>
        )}
        
        <Button variant="ghost" size="sm" onClick={onReset}>
          Change User
        </Button>
      </div>
    </div>
  );
}
