import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { 
  DollarSign, Copy, Check, X, Clock, Send, ExternalLink, 
  Users, AlertTriangle, ChevronRight, Loader2, Mail,
  MessageSquare, Share2, QrCode, Link as LinkIcon
} from "lucide-react";
import type { Member, League } from "@shared/schema";

interface PaymentCollectionHubProps {
  league: League & { 
    members: Member[]; 
    paidCount: number; 
    totalMembers: number;
    isCommissioner: boolean;
  };
  formatWithConversion: (amount: number, currency: string) => string;
}

export function PaymentCollectionHub({ league, formatWithConversion }: PaymentCollectionHubProps) {
  const { toast } = useToast();
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);

  const paidMembers = league.members.filter(m => m.paymentStatus === "paid");
  const unpaidMembers = league.members.filter(m => m.paymentStatus !== "paid");
  const paymentProgress = league.totalMembers > 0 
    ? (league.paidCount / league.totalMembers) * 100 
    : 0;

  const totalDue = unpaidMembers.length * league.buyIn;
  const totalCollected = paidMembers.length * league.buyIn;
  const currency = league.currency || "USD";

  const copyPaymentLink = (memberId?: string) => {
    let link = `${window.location.origin}/pay/${league.id}`;
    if (memberId) {
      link += `?member=${memberId}`;
    }
    navigator.clipboard.writeText(link);
    
    if (memberId) {
      setCopiedMemberId(memberId);
      setTimeout(() => setCopiedMemberId(null), 2000);
    }
    
    toast({
      title: "Link Copied!",
      description: memberId ? "Individual payment link copied" : "Payment link copied to clipboard",
    });
  };

  const sendReminderMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const res = await apiRequest("POST", `/api/leagues/${league.id}/remind`, { memberId });
      return res.json();
    },
    onSuccess: () => {
      toast({
        title: "Reminder Sent",
        description: "Payment reminder has been sent.",
      });
      setReminderDialogOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Reminder Failed",
        description: error.message || "Could not send reminder",
        variant: "destructive",
      });
    },
  });

  const shareViaMethod = (method: "sms" | "email" | "whatsapp") => {
    const link = `${window.location.origin}/pay/${league.id}`;
    const message = `Pay your ${formatWithConversion(league.buyIn * 100, currency)} buy-in for ${league.name}: ${link}`;
    
    switch (method) {
      case "sms":
        window.open(`sms:?body=${encodeURIComponent(message)}`);
        break;
      case "email":
        window.open(`mailto:?subject=${encodeURIComponent(`Pay for ${league.name}`)}&body=${encodeURIComponent(message)}`);
        break;
      case "whatsapp":
        window.open(`https://wa.me/?text=${encodeURIComponent(message)}`);
        break;
    }
  };

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-primary" />
              Collect Payments
            </CardTitle>
            <CardDescription className="mt-1">
              Track and collect buy-ins from your league members
            </CardDescription>
          </div>
          {unpaidMembers.length > 0 && (
            <Badge variant="outline" className="border-warning text-warning gap-1">
              <AlertTriangle className="w-3 h-3" />
              {unpaidMembers.length} unpaid
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <div className="text-center p-3 bg-green-500/10 rounded-lg">
            <p className="text-2xl font-bold text-green-500">{formatWithConversion(totalCollected * 100, currency)}</p>
            <p className="text-xs text-muted-foreground">Collected</p>
          </div>
          <div className="text-center p-3 bg-yellow-500/10 rounded-lg">
            <p className="text-2xl font-bold text-yellow-500">{formatWithConversion(totalDue * 100, currency)}</p>
            <p className="text-xs text-muted-foreground">Outstanding</p>
          </div>
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <p className="text-2xl font-bold">{league.paidCount}/{league.totalMembers}</p>
            <p className="text-xs text-muted-foreground">Paid</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Collection Progress</span>
            <span className="font-medium">{paymentProgress.toFixed(0)}%</span>
          </div>
          <Progress 
            value={paymentProgress} 
            className={`h-3 ${
              paymentProgress === 100 
                ? "[&>div]:bg-green-500" 
                : paymentProgress >= 50 
                ? "[&>div]:bg-yellow-500" 
                : "[&>div]:bg-red-500"
            }`}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            className="gap-2"
            onClick={() => copyPaymentLink()}
            data-testid="button-copy-payment-link"
          >
            <Copy className="w-4 h-4" />
            Copy Link
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            className="gap-2"
            onClick={() => shareViaMethod("email")}
            data-testid="button-share-email"
          >
            <Mail className="w-4 h-4" />
            Email
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            className="gap-2"
            onClick={() => shareViaMethod("sms")}
            data-testid="button-share-sms"
          >
            <MessageSquare className="w-4 h-4" />
            SMS
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            className="gap-2"
            onClick={() => {
              if (navigator.share) {
                navigator.share({
                  title: `Pay for ${league.name}`,
                  text: `Pay your ${formatWithConversion(league.buyIn * 100, currency)} buy-in`,
                  url: `${window.location.origin}/pay/${league.id}`,
                });
              } else {
                copyPaymentLink();
              }
            }}
            data-testid="button-share-native"
          >
            <Share2 className="w-4 h-4" />
            Share
          </Button>
        </div>

        <Tabs defaultValue="unpaid" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="unpaid" className="gap-2" data-testid="tab-unpaid">
              <Clock className="w-4 h-4" />
              Unpaid ({unpaidMembers.length})
            </TabsTrigger>
            <TabsTrigger value="paid" className="gap-2" data-testid="tab-paid">
              <Check className="w-4 h-4" />
              Paid ({paidMembers.length})
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="unpaid" className="mt-4">
            {unpaidMembers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Check className="w-12 h-12 mx-auto mb-3 text-green-500" />
                <p className="font-medium text-foreground">All paid up!</p>
                <p className="text-sm">Everyone has paid their buy-in.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {unpaidMembers.map((member) => (
                  <div 
                    key={member.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-card"
                    data-testid={`row-unpaid-member-${member.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={member.avatarUrl || undefined} />
                        <AvatarFallback>{member.displayName[0]?.toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{member.displayName}</p>
                        <p className="text-sm text-muted-foreground">
                          Owes {formatWithConversion(league.buyIn * (league.requiredYearsUpfront || 1) * 100, currency)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => copyPaymentLink(member.id)}
                        data-testid={`button-copy-link-${member.id}`}
                      >
                        {copiedMemberId === member.id ? (
                          <Check className="w-4 h-4 text-green-500" />
                        ) : (
                          <LinkIcon className="w-4 h-4" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedMember(member);
                          setReminderDialogOpen(true);
                        }}
                        data-testid={`button-remind-${member.id}`}
                      >
                        <Send className="w-4 h-4 mr-1" />
                        Remind
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="paid" className="mt-4">
            {paidMembers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="w-12 h-12 mx-auto mb-3" />
                <p className="font-medium text-foreground">No payments yet</p>
                <p className="text-sm">Share the payment link to collect buy-ins.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {paidMembers.map((member) => (
                  <div 
                    key={member.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-green-500/5 border-green-500/20"
                    data-testid={`row-paid-member-${member.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={member.avatarUrl || undefined} />
                        <AvatarFallback>{member.displayName[0]?.toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium flex items-center gap-2">
                          {member.displayName}
                          <Check className="w-4 h-4 text-green-500" />
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Paid {formatWithConversion(league.buyIn * 100, currency)}
                        </p>
                      </div>
                    </div>
                    <Badge className="bg-green-500/20 text-green-600 border-green-500/30">
                      Paid
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={reminderDialogOpen} onOpenChange={setReminderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Payment Reminder</DialogTitle>
            <DialogDescription>
              Send a reminder to {selectedMember?.displayName} to pay their buy-in.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-4 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-3 mb-3">
                <Avatar>
                  <AvatarImage src={selectedMember?.avatarUrl || undefined} />
                  <AvatarFallback>{selectedMember?.displayName[0]?.toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{selectedMember?.displayName}</p>
                  <p className="text-sm text-muted-foreground">
                    Owes {formatWithConversion(league.buyIn * (league.requiredYearsUpfront || 1) * 100, currency)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Share Payment Link</p>
              <div className="flex gap-2">
                <Input 
                  value={`${window.location.origin}/pay/${league.id}?member=${selectedMember?.id}`}
                  readOnly
                  className="text-sm"
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    if (selectedMember) copyPaymentLink(selectedMember.id);
                  }}
                  data-testid="button-copy-reminder-link"
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                className="w-full gap-2"
                onClick={() => {
                  const link = `${window.location.origin}/pay/${league.id}?member=${selectedMember?.id}`;
                  const message = `Hi ${selectedMember?.displayName}! Please pay your ${formatWithConversion(league.buyIn * 100, currency)} buy-in for ${league.name}: ${link}`;
                  window.open(`sms:?body=${encodeURIComponent(message)}`);
                }}
                data-testid="button-send-sms-reminder"
              >
                <MessageSquare className="w-4 h-4" />
                Send via Text Message
              </Button>
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={() => {
                  const link = `${window.location.origin}/pay/${league.id}?member=${selectedMember?.id}`;
                  const message = `Hi ${selectedMember?.displayName}!\n\nThis is a reminder to pay your buy-in for ${league.name}.\n\nAmount: ${formatWithConversion(league.buyIn * 100, currency)}\nPay here: ${link}`;
                  window.open(`mailto:?subject=${encodeURIComponent(`Payment Reminder: ${league.name}`)}&body=${encodeURIComponent(message)}`);
                }}
                data-testid="button-send-email-reminder"
              >
                <Mail className="w-4 h-4" />
                Send via Email
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
