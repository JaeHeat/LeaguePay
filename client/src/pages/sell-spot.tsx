import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAuth } from "@/hooks/use-auth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowLeft, DollarSign, AlertCircle, CheckCircle, Info, Clock } from "lucide-react";
import type { League, Member } from "@shared/schema";

const sellSpotSchema = z.object({
  price: z.number().min(1, "Price must be at least $1").max(10000, "Price cannot exceed $10,000"),
  teamStatus: z.enum(["rebuilding", "competitive", "contender"]).optional(),
  sellerMessage: z.string().max(500, "Message too long").optional(),
  expiresAt: z.string().optional(),
  confirmPublic: z.boolean().refine(v => v === true, "You must confirm the listing is public"),
  confirmLeave: z.boolean().refine(v => v === true, "You must confirm you want to leave"),
});

type SellSpotFormData = z.infer<typeof sellSpotSchema>;

interface LeagueWithMembers extends League {
  members: Member[];
}

export default function SellSpotPage() {
  usePageMeta({ title: "Sell Your Spot | LeaguePay", description: "List your fantasy league spot for sale on the LeaguePay marketplace." });
  const { leagueId } = useParams<{ leagueId: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    if (!user) {
      navigate(`/auth?returnUrl=/leagues/${leagueId}/sell-spot`);
    }
  }, [user, navigate, leagueId]);

  const { data: league, isLoading } = useQuery<LeagueWithMembers>({
    queryKey: ["/api/leagues", leagueId],
    enabled: !!leagueId && !!user,
  });

  const form = useForm<SellSpotFormData>({
    resolver: zodResolver(sellSpotSchema),
    defaultValues: {
      price: league?.buyIn ? league.buyIn / 100 : 75,
      teamStatus: undefined,
      sellerMessage: "",
      expiresAt: "",
      confirmPublic: false,
      confirmLeave: false,
    },
  });

  const createListingMutation = useMutation({
    mutationFn: async (data: SellSpotFormData) => {
      const statusLabel = data.teamStatus
        ? data.teamStatus.charAt(0).toUpperCase() + data.teamStatus.slice(1)
        : null;
      const descriptionParts = [
        statusLabel ? `[Team Status: ${statusLabel}]` : "",
        data.sellerMessage || "",
      ].filter(Boolean).join(" ");
      const res = await apiRequest("POST", "/api/marketplace/listings", {
        leagueId,
        type: "team_sale",
        title: `Team for Sale - ${league?.name}`,
        price: data.price * 100,
        sellerMessage: data.sellerMessage,
        description: descriptionParts || data.sellerMessage,
        spotsAvailable: 1,
        isSuperflex: (league as any)?.isSuperflex ?? false,
        isTEP: (league as any)?.isTEP ?? false,
        ...(data.expiresAt ? { expiresAt: new Date(data.expiresAt).toISOString() } : {}),
      });
      return res.json();
    },
    onSuccess: (listing) => {
      toast({
        title: "Team listed for sale!",
        description: "Your listing is now live on the marketplace.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/marketplace"] });
      navigate(`/marketplace/${listing.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create listing",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: SellSpotFormData) => {
    createListingMutation.mutate(data);
  };

  const suggestedPricing = {
    minimum: league?.buyIn ? league.buyIn / 100 : 75,
    rebuilding: { min: league?.buyIn ? league.buyIn / 100 : 75, max: league?.buyIn ? (league.buyIn / 100) * 2 : 150 },
    competitive: { min: league?.buyIn ? (league.buyIn / 100) * 2 : 150, max: league?.buyIn ? (league.buyIn / 100) * 4 : 300 },
    contender: { min: league?.buyIn ? (league.buyIn / 100) * 4 : 300, max: league?.buyIn ? (league.buyIn / 100) * 6 : 500 },
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="h-8 w-48 bg-muted rounded animate-pulse mb-6" />
        <Card>
          <CardContent className="py-8">
            <div className="h-40 bg-muted rounded animate-pulse" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!league) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <Button variant="ghost" onClick={() => navigate("/marketplace")} className="mb-6">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        <Card>
          <CardContent className="py-12 text-center">
            <h3 className="text-lg font-semibold mb-2">League not found</h3>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <Button 
        variant="ghost" 
        onClick={() => navigate(`/leagues/${leagueId}`)} 
        className="mb-6"
        data-testid="button-back"
      >
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to League
      </Button>

      <Card>
        <CardHeader>
          <CardTitle data-testid="text-title">Sell Your Spot</CardTitle>
          <CardDescription>
            You're listing your team in "{league.name}" for transfer to a new owner.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Asking Price ($)</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          type="number"
                          className="pl-9"
                          placeholder="Enter price"
                          {...field}
                          onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                          data-testid="input-price"
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="teamStatus"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Team Status</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        field.onChange(value);
                        const pricing = {
                          rebuilding: suggestedPricing.rebuilding.min,
                          competitive: suggestedPricing.competitive.min,
                          contender: suggestedPricing.contender.min,
                        };
                        const suggested = pricing[value as keyof typeof pricing];
                        if (suggested) {
                          form.setValue("price", suggested);
                        }
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-team-status">
                          <SelectValue placeholder="Select team status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="rebuilding" data-testid="select-item-rebuilding">Rebuilding</SelectItem>
                        <SelectItem value="competitive" data-testid="select-item-competitive">Competitive</SelectItem>
                        <SelectItem value="contender" data-testid="select-item-contender">Contender</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Selecting a status will auto-fill the suggested price for that tier.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="p-4 rounded-lg bg-muted/50 space-y-2 text-sm">
                <div className="font-medium mb-2">Suggested Pricing</div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Minimum (1 year dues)</span>
                  <span>${suggestedPricing.minimum}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Rebuilding team</span>
                  <span>${suggestedPricing.rebuilding.min} - ${suggestedPricing.rebuilding.max}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Competitive team</span>
                  <span>${suggestedPricing.competitive.min} - ${suggestedPricing.competitive.max}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Contender/stacked</span>
                  <span>${suggestedPricing.contender.min}+</span>
                </div>
              </div>

              <Separator />

              <div className="p-4 rounded-lg border space-y-3">
                <div className="flex items-start gap-3">
                  <Info className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                  <div>
                    <div className="font-medium mb-2">What happens when you sell</div>
                    <ol className="text-sm text-muted-foreground space-y-1.5 list-decimal list-inside">
                      <li>Your team gets listed on the LeaguePay marketplace</li>
                      <li>Interested buyer pays the asking price + 5% fee</li>
                      <li>Commissioner approves the transfer</li>
                      <li>You receive full payment in your LeaguePay wallet</li>
                      <li>Buyer gets Sleeper invite link</li>
                      <li>Roster ownership transfers</li>
                      <li>Withdraw anytime (1% standard, 2.5% instant)</li>
                    </ol>
                  </div>
                </div>
              </div>

              <FormField
                control={form.control}
                name="sellerMessage"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Message to potential buyers (optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Taking a break from fantasy due to work. Team is competitive and I'd love to see it go to an active owner who will compete."
                        className="resize-none"
                        rows={4}
                        {...field}
                        data-testid="textarea-message"
                      />
                    </FormControl>
                    <FormDescription>
                      Tell potential buyers about your team or why you're leaving.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expiresAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Listing Expiry (optional)
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        min={new Date(Date.now() + 86400000).toISOString().split("T")[0]}
                        {...field}
                        data-testid="input-expires-at"
                      />
                    </FormControl>
                    <FormDescription>
                      Listing auto-removes after this date. Leave blank to keep it live until manually closed.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Separator />

              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="confirmPublic"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="checkbox-public"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>I understand this listing is public</FormLabel>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="confirmLeave"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="checkbox-leave"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>I confirm I want to leave this league</FormLabel>
                      </div>
                    </FormItem>
                  )}
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={createListingMutation.isPending}
                data-testid="button-submit"
              >
                {createListingMutation.isPending ? "Creating Listing..." : "List My Team For Sale"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
