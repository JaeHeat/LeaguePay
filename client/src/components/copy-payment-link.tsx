import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Copy, Check, Share2, Link as LinkIcon, Mail, MessageSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface CopyPaymentLinkProps {
  leagueId: string;
  memberId?: string;
  leagueName: string;
  buyIn: number;
  variant?: "button" | "icon" | "dropdown";
  className?: string;
}

export function CopyPaymentLink({ 
  leagueId, 
  memberId, 
  leagueName,
  buyIn,
  variant = "button",
  className = ""
}: CopyPaymentLinkProps) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const getPaymentLink = () => {
    const baseUrl = window.location.origin;
    let url = `${baseUrl}/pay/${leagueId}`;
    if (memberId) {
      url += `?member=${memberId}`;
    }
    return url;
  };

  const copyToClipboard = async () => {
    const link = getPaymentLink();
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast({
        title: "Link copied!",
        description: "Payment link has been copied to your clipboard",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Please copy the link manually",
        variant: "destructive",
      });
    }
  };

  const shareViaEmail = () => {
    const link = getPaymentLink();
    const subject = encodeURIComponent(`Pay your ${leagueName} dues`);
    const body = encodeURIComponent(
      `Hey! Time to pay your league dues for ${leagueName}.\n\n` +
      `Buy-in: $${buyIn}\n\n` +
      `Click here to pay: ${link}\n\n` +
      `Thanks!`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  };

  const shareViaSMS = () => {
    const link = getPaymentLink();
    const message = encodeURIComponent(
      `Time to pay your ${leagueName} dues ($${buyIn})! ${link}`
    );
    window.open(`sms:?body=${message}`);
  };

  if (variant === "icon") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={copyToClipboard}
            className={className}
            data-testid="button-copy-payment-link"
          >
            <AnimatePresence mode="wait">
              {copied ? (
                <motion.div
                  key="check"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                >
                  <Check className="w-4 h-4 text-green-500" />
                </motion.div>
              ) : (
                <motion.div
                  key="copy"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                >
                  <Copy className="w-4 h-4" />
                </motion.div>
              )}
            </AnimatePresence>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {copied ? "Copied!" : "Copy payment link"}
        </TooltipContent>
      </Tooltip>
    );
  }

  if (variant === "dropdown") {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className={className} data-testid="button-share-payment">
            <Share2 className="w-4 h-4 mr-2" />
            Share
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={copyToClipboard} data-testid="menu-item-copy-link">
            <LinkIcon className="w-4 h-4 mr-2" />
            Copy link
          </DropdownMenuItem>
          <DropdownMenuItem onClick={shareViaEmail} data-testid="menu-item-share-email">
            <Mail className="w-4 h-4 mr-2" />
            Share via email
          </DropdownMenuItem>
          <DropdownMenuItem onClick={shareViaSMS} data-testid="menu-item-share-sms">
            <MessageSquare className="w-4 h-4 mr-2" />
            Share via SMS
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <Button
      variant="outline"
      onClick={copyToClipboard}
      className={className}
      data-testid="button-copy-payment-link"
    >
      <AnimatePresence mode="wait">
        {copied ? (
          <motion.div
            key="check"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="flex items-center gap-2"
          >
            <Check className="w-4 h-4 text-green-500" />
            Copied!
          </motion.div>
        ) : (
          <motion.div
            key="copy"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="flex items-center gap-2"
          >
            <Copy className="w-4 h-4" />
            Copy Payment Link
          </motion.div>
        )}
      </AnimatePresence>
    </Button>
  );
}
