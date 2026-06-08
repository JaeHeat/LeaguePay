import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { usePageMeta } from "@/hooks/use-page-meta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useLocation } from "wouter";
import {
  LifeBuoy, Plus, MessageSquare, Clock, CheckCircle, AlertCircle, ChevronRight, Send, Mail, HelpCircle, CreditCard, DollarSign, Shield, RefreshCw,
} from "lucide-react";

const PUBLIC_FAQS = [
  {
    id: "how-to-pay",
    icon: CreditCard,
    question: "How do I pay my league dues?",
    answer: "Your commissioner will send you a payment link (e.g. leaguepay.com/pay/your-league). Open it, select your name from the roster, then pay with any major credit or debit card. You don't need an account — you can pay as a guest.",
  },
  {
    id: "what-are-fees",
    icon: DollarSign,
    question: "What are the fees?",
    answer: "LeaguePay charges a 3.99% platform fee on dues collected — this covers payment processing and platform costs. There is no monthly subscription. Withdrawals cost 1% (standard, 1–3 business days) or 2.5% total (instant, ~30 minutes). Side bets and marketplace listings are 5%.",
  },
  {
    id: "payment-safe",
    icon: Shield,
    question: "Is my payment secure?",
    answer: "Yes. All payments are processed by Stripe, a PCI-compliant payment provider used by millions of businesses worldwide. Your card details are never stored on LeaguePay's servers. Funds are held in escrow until the commissioner distributes payouts.",
  },
  {
    id: "no-name-on-roster",
    icon: HelpCircle,
    question: "My name isn't on the roster — what do I do?",
    answer: "Click \"I'm new to this league\" on the payment page to reserve a spot. You can enter your Sleeper username to link your account. If you believe you should already be on the roster, contact your commissioner — they may need to sync the roster from Sleeper.",
  },
  {
    id: "refund-policy",
    icon: RefreshCw,
    question: "Can I get a refund?",
    answer: "Refund policies are set by your commissioner and their league bylaws. Generally, refunds are available if the season hasn't started. Once approved by the commissioner, refunds take 5–10 business days to appear on your card statement. Contact your commissioner first; if you have a dispute, create a support ticket.",
  },
  {
    id: "already-paid",
    icon: CheckCircle,
    question: "I already paid but it's not showing up — what do I do?",
    answer: "First, check your email for a payment confirmation receipt. If you paid as a guest, use the \"Payment Status Lookup\" at the bottom of the payment page and enter your email. If you paid via Stripe, the status updates within a few minutes. If you're still seeing 'unpaid', create a support ticket with your transaction ID.",
  },
  {
    id: "wallet-payout",
    icon: DollarSign,
    question: "How do I receive my winnings?",
    answer: "When your commissioner pays out, funds land in your LeaguePay wallet instantly. From there, you can transfer them to your bank account (standard: 1%, 3–5 days; instant: 1.5%, ~30 min). You'll need to set up Stripe Connect in your wallet settings to enable bank transfers.",
  },
  {
    id: "sleeper-sync",
    icon: RefreshCw,
    question: "Why isn't my Sleeper league showing up?",
    answer: "Make sure your Sleeper username is linked in your profile settings. Your commissioner also needs to import the league from Sleeper when setting it up. If the league is there but missing members, the commissioner can sync rosters from the League Detail → Settings tab.",
  },
  {
    id: "contact",
    icon: Mail,
    question: "How do I contact support directly?",
    answer: "Sign in to submit a support ticket and get a response from our team, usually within 24 hours. You can also email us at support@leaguepay.com for urgent payment issues.",
  },
];

interface Ticket {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  leagueId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  message: string;
  isAdminReply: boolean;
  createdAt: string;
  senderEmail: string;
  senderFirstName: string | null;
  senderLastName: string | null;
}

interface TicketDetail extends Ticket {
  messages: TicketMessage[];
  user: { email: string; firstName: string | null; lastName: string | null };
}

const categoryLabels: Record<string, string> = {
  payment: "Payment Issue",
  league: "League Problem",
  payout: "Payout Issue",
  account: "Account Help",
  marketplace: "Marketplace",
  bug: "Bug Report",
  feature_request: "Feature Request",
  other: "Other",
};

const priorityColors: Record<string, string> = {
  low: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  medium: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  high: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  urgent: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

const statusConfig: Record<string, { label: string; icon: any; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  open: { label: "Open", icon: AlertCircle, variant: "default" },
  in_progress: { label: "In Progress", icon: Clock, variant: "secondary" },
  waiting_on_user: { label: "Waiting on You", icon: MessageSquare, variant: "outline" },
  resolved: { label: "Resolved", icon: CheckCircle, variant: "secondary" },
  closed: { label: "Closed", icon: CheckCircle, variant: "outline" },
};

function CreateTicketDialog({ onCreated }: { onCreated: () => void }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("other");
  const [priority, setPriority] = useState("medium");
  const [message, setMessage] = useState("");

  const createMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/tickets", { subject, category, priority, message });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      toast({ title: "Ticket created", description: "We'll get back to you as soon as possible." });
      setOpen(false);
      setSubject("");
      setCategory("other");
      setPriority("medium");
      setMessage("");
      onCreated();
    },
    onError: () => {
      toast({ title: "Error", description: "Could not create ticket", variant: "destructive" });
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="button-create-ticket">
          <Plus className="w-4 h-4 mr-2" /> New Ticket
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Submit a Support Ticket</DialogTitle>
          <DialogDescription>Describe your issue and we'll help you out.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Subject</Label>
            <Input placeholder="Brief description of your issue" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} data-testid="input-ticket-subject" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger data-testid="select-ticket-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(categoryLabels).map(([val, label]) => (
                    <SelectItem key={val} value={val}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger data-testid="select-ticket-priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Message</Label>
            <Textarea placeholder="Describe your issue in detail..." value={message} onChange={(e) => setMessage(e.target.value)} rows={5} data-testid="input-ticket-message" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => createMutation.mutate()} disabled={!subject.trim() || !message.trim() || createMutation.isPending} data-testid="button-submit-ticket">
            {createMutation.isPending ? "Submitting..." : "Submit Ticket"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TicketDetailView({ ticketId, onBack }: { ticketId: string; onBack: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [reply, setReply] = useState("");

  const { data: ticket, isLoading } = useQuery<TicketDetail>({
    queryKey: ["/api/tickets", ticketId],
    queryFn: async () => {
      const res = await fetch(`/api/tickets/${ticketId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", `/api/tickets/${ticketId}/reply`, { message: reply });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", ticketId] });
      setReply("");
    },
    onError: () => {
      toast({ title: "Error", description: "Could not send reply", variant: "destructive" });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("PATCH", `/api/tickets/${ticketId}/resolve`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", ticketId] });
      queryClient.invalidateQueries({ queryKey: ["/api/tickets"] });
      toast({ title: "Ticket Resolved", description: "Your ticket has been marked as resolved." });
    },
    onError: () => {
      toast({ title: "Error", description: "Could not resolve ticket", variant: "destructive" });
    },
  });

  if (isLoading) {
    return <div className="space-y-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>;
  }

  if (!ticket) return null;

  const sc = statusConfig[ticket.status] || statusConfig.open;

  return (
    <div className="space-y-4">
      <Button variant="ghost" onClick={onBack} className="gap-2 -ml-2" data-testid="button-back-to-tickets">
        ← Back to Tickets
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-lg">{ticket.subject}</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2 mt-1">
                <Badge variant={sc.variant}>{sc.label}</Badge>
                <Badge className={priorityColors[ticket.priority]}>{ticket.priority}</Badge>
                <Badge variant="outline">{categoryLabels[ticket.category] || ticket.category}</Badge>
                <span className="text-xs">Opened {new Date(ticket.createdAt).toLocaleDateString()}</span>
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="space-y-3">
        {ticket.messages.map((msg) => (
          <div
            key={msg.id}
            className={`p-4 rounded-lg border ${msg.isAdminReply ? "bg-primary/5 border-primary/20 ml-4" : "bg-muted/50 mr-4"}`}
            data-testid={`message-${msg.id}`}
          >
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-medium">
                {msg.isAdminReply ? "Support Team" : `${msg.senderFirstName || ""} ${msg.senderLastName || ""}`.trim() || msg.senderEmail}
              </span>
              {msg.isAdminReply && <Badge variant="default" className="text-xs">Staff</Badge>}
              <span className="text-xs text-muted-foreground ml-auto">
                {new Date(msg.createdAt).toLocaleString()}
              </span>
            </div>
            <p className="text-sm whitespace-pre-wrap">{msg.message}</p>
          </div>
        ))}
      </div>

      {ticket.status !== "closed" && ticket.status !== "resolved" && (
        <Card>
          <CardContent className="pt-4">
            <div className="flex gap-2">
              <Textarea
                placeholder="Type your reply..."
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={3}
                className="flex-1"
                data-testid="input-ticket-reply"
              />
            </div>
            <div className="flex items-center justify-between mt-3 gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => resolveMutation.mutate()}
                disabled={resolveMutation.isPending}
                data-testid="button-mark-resolved"
              >
                <CheckCircle className="w-4 h-4 mr-2 text-green-600" />
                {resolveMutation.isPending ? "Resolving..." : "Mark Resolved"}
              </Button>
              <Button onClick={() => replyMutation.mutate()} disabled={!reply.trim() || replyMutation.isPending} data-testid="button-send-reply">
                <Send className="w-4 h-4 mr-2" />
                {replyMutation.isPending ? "Sending..." : "Send Reply"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {(ticket.status === "resolved" || ticket.status === "closed") && (
        <Card className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
          <CardContent className="pt-4 text-center">
            <CheckCircle className="w-8 h-8 text-green-600 mx-auto mb-2" />
            <p className="text-sm text-green-700 dark:text-green-400">
              This ticket has been {ticket.status}. Need more help? Create a new ticket.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function SupportPage() {
  usePageMeta({ title: "Help Center | LeaguePay", description: "Get help with payments, leagues, and your LeaguePay account. Submit a support ticket or browse common questions." });
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);

  const { data: tickets, isLoading } = useQuery<Ticket[]>({
    queryKey: ["/api/tickets"],
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        <Breadcrumbs items={[{ label: "Support" }]} />

        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-support-title">
            <LifeBuoy className="w-6 h-6 text-primary" />
            Help Center
          </h1>
          <p className="text-muted-foreground">Find answers to the most common questions below</p>
        </div>

        <Accordion type="single" collapsible className="space-y-2" data-testid="accordion-faq">
          {PUBLIC_FAQS.map((faq) => {
            const Icon = faq.icon;
            return (
              <AccordionItem
                key={faq.id}
                value={faq.id}
                className="border rounded-lg px-4"
                data-testid={`faq-item-${faq.id}`}
              >
                <AccordionTrigger className="hover:no-underline py-4 text-left">
                  <span className="flex items-center gap-3 font-medium text-sm">
                    <Icon className="w-4 h-4 text-primary shrink-0" />
                    {faq.question}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-sm text-muted-foreground leading-relaxed pl-7">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>

        <Card className="border-primary/20 bg-primary/5" data-testid="card-contact-support">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold mb-1">Still need help?</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Sign in to submit a support ticket and get a response from our team, usually within 24 hours. Or email us directly.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setLocation("/auth?returnUrl=/support")} data-testid="button-signin-support">
                    Sign In to Submit a Ticket
                  </Button>
                  <Button variant="outline" asChild data-testid="link-email-support">
                    <a href="mailto:support@leaguepay.com">
                      <Mail className="w-4 h-4 mr-2" />
                      Email Us
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (selectedTicket) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <Breadcrumbs items={[{ label: "Support", href: "/support" }, { label: "Ticket" }]} />
        <TicketDetailView ticketId={selectedTicket} onBack={() => setSelectedTicket(null)} />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <Breadcrumbs items={[{ label: "Support" }]} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" data-testid="text-support-title">
            <LifeBuoy className="w-6 h-6 text-primary" />
            Support
          </h1>
          <p className="text-muted-foreground">Get help with payments, leagues, or anything else</p>
        </div>
        <CreateTicketDialog onCreated={() => {}} />
      </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : !tickets || tickets.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center py-12">
            <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No tickets yet</h3>
            <p className="text-muted-foreground mb-4">Have an issue? Create a support ticket and we'll help you out.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {tickets.map((ticket) => {
            const sc = statusConfig[ticket.status] || statusConfig.open;
            const StatusIcon = sc.icon;
            return (
              <Card
                key={ticket.id}
                className="cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => setSelectedTicket(ticket.id)}
                data-testid={`ticket-${ticket.id}`}
              >
                <CardContent className="p-4 flex items-center gap-4">
                  <StatusIcon className="w-5 h-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{ticket.subject}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <Badge variant={sc.variant} className="text-xs">{sc.label}</Badge>
                      <Badge className={`text-xs ${priorityColors[ticket.priority]}`}>{ticket.priority}</Badge>
                      <Badge variant="outline" className="text-xs">{categoryLabels[ticket.category] || ticket.category}</Badge>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-muted-foreground">{new Date(ticket.updatedAt).toLocaleDateString()}</p>
                    <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto mt-1" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
