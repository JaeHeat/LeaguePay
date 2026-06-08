import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useAuth } from "@/hooks/use-auth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, DollarSign, Users, Calendar, CheckCircle, Shield, Crown, Plus, Loader2, MapPin, Lightbulb } from "lucide-react";
import type { League, Member } from "@shared/schema";

interface LeagueWithMembers extends League {
  members: Member[];
  isSuperflex?: boolean;
  isTEP?: boolean;
}

type ListingType = "new_league" | "open_spots" | "orphan";

const listingTypeInfo: Record<ListingType, { label: string; description: string; icon: typeof Crown }> = {
  new_league: {
    label: "New League",
    description: "Starting a fresh league and need to fill all spots. Perfect for commissioners building a brand new league from scratch.",
    icon: Plus,
  },
  open_spots: {
    label: "Open Spots",
    description: "Your existing league has open vacancies that need to be filled. Great for replacing managers who left.",
    icon: Users,
  },
  orphan: {
    label: "Orphan Team",
    description: "An abandoned team needs a new owner to take over the roster. Ideal for dynasty leagues with inactive managers.",
    icon: Shield,
  },
};

const detailsSchema = z.object({
  title: z.string().min(1, "Title is required").max(100, "Title too long"),
  price: z.number().min(1, "Price must be at least $1").max(10000, "Price cannot exceed $10,000"),
  spotsAvailable: z.number().min(1, "At least 1 spot required").max(32, "Too many spots"),
  description: z.string().max(1000, "Description too long").optional(),
  rosterId: z.string().optional(),
});

const settingsSchema = z.object({
  expirationDate: z.string().optional(),
  isSuperflex: z.boolean(),
  isTEP: z.boolean(),
});

type DetailsFormData = z.infer<typeof detailsSchema>;
type SettingsFormData = z.infer<typeof settingsSchema>;

const stepVariants = {
  enter: { opacity: 0, x: 30 },
  center: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -30 },
};

export default function ListLeaguePage() {
  usePageMeta({ title: "List Your League | LeaguePay", description: "Post your open league spot or orphan team on the LeaguePay marketplace." });
  const { leagueId } = useParams<{ leagueId: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [selectedType, setSelectedType] = useState<ListingType | null>(null);

  useEffect(() => {
    if (!user) {
      navigate(`/auth?returnUrl=/leagues/${leagueId}/list-league`);
    }
  }, [user, navigate, leagueId]);

  const { data: league, isLoading } = useQuery<LeagueWithMembers>({
    queryKey: ["/api/leagues", leagueId],
    enabled: !!leagueId && !!user,
  });

  const detailsForm = useForm<DetailsFormData>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      title: "",
      price: league?.buyIn ? league.buyIn / 100 : 0,
      spotsAvailable: 1,
      description: "",
      rosterId: "",
    },
  });

  const settingsForm = useForm<SettingsFormData>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      expirationDate: "",
      isSuperflex: league?.isSuperflex ?? false,
      isTEP: league?.isTEP ?? false,
    },
  });

  useEffect(() => {
    if (league) {
      settingsForm.setValue("isSuperflex", league.isSuperflex ?? false);
      settingsForm.setValue("isTEP", league.isTEP ?? false);
    }
  }, [league, settingsForm]);

  const detailsFormErrors = detailsForm.formState.errors;
  const settingsFormErrors = settingsForm.formState.errors;

  useEffect(() => {
    if (Object.keys(detailsFormErrors).length > 0) {
      setTimeout(() => {
        const firstError = document.querySelector('[data-slot="form-message-error"]') || document.querySelector('.text-destructive');
        if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [detailsFormErrors]);

  useEffect(() => {
    if (Object.keys(settingsFormErrors).length > 0) {
      setTimeout(() => {
        const firstError = document.querySelector('[data-slot="form-message-error"]') || document.querySelector('.text-destructive');
        if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [settingsFormErrors]);

  const createListingMutation = useMutation({
    mutationFn: async () => {
      const details = detailsForm.getValues();
      const settings = settingsForm.getValues();
      const body: Record<string, unknown> = {
        leagueId,
        type: selectedType,
        title: details.title,
        price: details.price * 100,
        description: details.description,
        spotsAvailable: details.spotsAvailable,
        sellerMessage: details.description,
        isSuperflex: settings.isSuperflex,
        isTEP: settings.isTEP,
        expiresAt: settings.expirationDate || undefined,
      };
      if (selectedType === "orphan" && details.rosterId) {
        body.rosterId = details.rosterId;
      }
      const res = await apiRequest("POST", "/api/marketplace/listings", body);
      return res.json();
    },
    onSuccess: (listing) => {
      toast({
        title: "Listing created!",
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

  const handleSelectType = (type: ListingType) => {
    setSelectedType(type);
    const defaultTitle = `${listingTypeInfo[type].label} - ${league?.name || "League"}`;
    detailsForm.setValue("title", defaultTitle);
    if (league?.buyIn) {
      detailsForm.setValue("price", league.buyIn / 100);
    }
  };

  const handleNextFromType = () => {
    if (!selectedType) return;
    setStep(1);
  };

  const handleNextFromDetails = async () => {
    const valid = await detailsForm.trigger();
    if (valid) setStep(2);
  };

  const handleNextFromSettings = async () => {
    const valid = await settingsForm.trigger();
    if (valid) setStep(3);
  };

  const handleSubmit = () => {
    createListingMutation.mutate();
  };

  const stepLabels = ["Type", "Details", "Settings", "Confirm"];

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

  const detailsValues = detailsForm.getValues();
  const settingsValues = settingsForm.getValues();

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

      <div className="mb-6">
        <h1 className="text-2xl font-bold">Create Marketplace Listing</h1>
        <p className="text-muted-foreground mt-1">
          List your league on the marketplace for {league.name}
        </p>
      </div>

      <div className="flex items-center gap-2 mb-8" data-testid="step-indicator">
        {stepLabels.map((label, i) => (
          <div key={label} className="flex items-center gap-2 flex-1">
            <div className="flex flex-col items-center flex-1">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                  i < step
                    ? "bg-primary text-primary-foreground"
                    : i === step
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {i < step ? <CheckCircle className="w-4 h-4" /> : i + 1}
              </div>
              <span className={`text-xs mt-1 ${i <= step ? "text-foreground" : "text-muted-foreground"}`}>
                {label}
              </span>
            </div>
            {i < stepLabels.length - 1 && (
              <div className={`h-0.5 flex-1 mb-5 ${i < step ? "bg-primary" : "bg-muted"}`} />
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="step-type"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2 }}
          >
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-primary" />
                  Choose Listing Type
                </CardTitle>
                <CardDescription>
                  What type of listing are you creating for {league.name}?
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(Object.keys(listingTypeInfo) as ListingType[]).map((type) => {
                  const info = listingTypeInfo[type];
                  const Icon = info.icon;
                  const isSelected = selectedType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleSelectType(type)}
                      className={`w-full text-left p-4 rounded-md border-2 transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-border"
                      } hover-elevate`}
                      data-testid={`button-type-${type}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 ${
                          isSelected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                        }`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium">{info.label}</span>
                            {isSelected && <CheckCircle className="w-4 h-4 text-primary" />}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{info.description}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}

                <div className="pt-4">
                  <Button
                    className="w-full gap-2"
                    disabled={!selectedType}
                    onClick={handleNextFromType}
                    data-testid="button-next"
                  >
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="step-details"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2 }}
          >
            <Card>
              <CardHeader>
                <CardTitle>Listing Details</CardTitle>
                <CardDescription>
                  Provide the details for your {selectedType && listingTypeInfo[selectedType].label} listing
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...detailsForm}>
                  <div className="space-y-6">
                    <FormField
                      control={detailsForm.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Listing Title</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="e.g., Open Spots - My League"
                              data-testid="input-title"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={detailsForm.control}
                      name="price"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Price ($)</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                type="number"
                                className="pl-9"
                                placeholder="Enter price"
                                {...field}
                                onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                                data-testid="input-price"
                              />
                            </div>
                          </FormControl>
                          <FormDescription>
                            Price per spot in dollars
                          </FormDescription>
                          <FormMessage />
                          {selectedType === "orphan" && league?.buyIn && (
                            <div className="flex items-start gap-3 p-3 rounded-md bg-muted/50 mt-2" data-testid="orphan-pricing-tip">
                              <Lightbulb className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                              <p className="text-sm text-muted-foreground">
                                Orphan teams are often listed at a discount to attract new managers. Based on your ${league.buyIn / 100} buy-in, suggested range: ${Math.round(league.buyIn / 100 * 0.5)} - ${Math.round(league.buyIn / 100 * 0.75)}
                              </p>
                            </div>
                          )}
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={detailsForm.control}
                      name="spotsAvailable"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Spots Available</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                type="number"
                                className="pl-9"
                                min={1}
                                max={32}
                                {...field}
                                onChange={(e) => field.onChange(parseInt(e.target.value) || 1)}
                                data-testid="input-spots"
                              />
                            </div>
                          </FormControl>
                          <FormDescription>
                            Number of spots you need to fill
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={detailsForm.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Description / Message to Buyers</FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              placeholder="Tell potential buyers about your league, rules, buy-in structure, and what makes it great..."
                              className="resize-none"
                              rows={4}
                              data-testid="textarea-description"
                            />
                          </FormControl>
                          <FormDescription>
                            Help buyers understand what they're joining
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {selectedType === "orphan" && (
                      <>
                        <FormField
                          control={detailsForm.control}
                          name="rosterId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Roster ID (Optional)</FormLabel>
                              <FormControl>
                                <Input
                                  {...field}
                                  placeholder="e.g., roster_123"
                                  data-testid="input-roster-id"
                                />
                              </FormControl>
                              <FormDescription>
                                The ID of the orphaned roster, if known
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {league?.members && league.members.length > 0 && (
                          <div className="space-y-2">
                            <FormLabel>Auto-fill from League Roster</FormLabel>
                            <div className="flex flex-wrap gap-2">
                              {league.members
                                .filter(m => m.isOrphan)
                                .map(m => (
                                  <Button
                                    key={m.id}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="text-xs gap-1"
                                    onClick={() => {
                                      const currentDesc = detailsForm.getValues("description") || "";
                                      const rosterLine = `\n\nOrphan Team (${m.displayName}'s former roster) — check Sleeper for full player list.`;
                                      detailsForm.setValue("description", currentDesc.trim() + rosterLine);
                                      if (m.sleeperId) {
                                        detailsForm.setValue("rosterId", m.sleeperId);
                                      }
                                      toast({ title: "Roster info added", description: `Added ${m.displayName}'s team info to the description` });
                                    }}
                                    data-testid={`button-autofill-orphan-${m.id}`}
                                  >
                                    <Users className="w-3 h-3" />
                                    {m.displayName}'s Team
                                  </Button>
                                ))}
                              {league.members.filter(m => m.isOrphan).length === 0 && (
                                <p className="text-xs text-muted-foreground">No orphan teams found. Mark a team as orphan first in league settings.</p>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    <div className="flex gap-3 pt-2">
                      <Button
                        variant="outline"
                        onClick={() => setStep(0)}
                        className="gap-2"
                        data-testid="button-back-step"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <Button
                        className="flex-1 gap-2"
                        onClick={handleNextFromDetails}
                        data-testid="button-next"
                      >
                        Continue
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </Form>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step-settings"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2 }}
          >
            <Card>
              <CardHeader>
                <CardTitle>Listing Settings</CardTitle>
                <CardDescription>
                  Configure additional settings for your listing
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...settingsForm}>
                  <div className="space-y-6">
                    <div className="p-4 rounded-md bg-muted/50 space-y-2">
                      <div className="text-sm font-medium mb-2">League Format Info</div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">League</span>
                        <span>{league.name}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Format</span>
                        <Badge variant="secondary">{league.leagueType || "Redraft"}</Badge>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Buy-in</span>
                        <span>${league.buyIn ? league.buyIn / 100 : 0}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Season</span>
                        <span>{league.season || "N/A"}</span>
                      </div>
                    </div>

                    <Separator />

                    <FormField
                      control={settingsForm.control}
                      name="expirationDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-2">
                            <Calendar className="w-4 h-4" />
                            Expiration Date (Optional)
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="date"
                              {...field}
                              data-testid="input-expiration"
                            />
                          </FormControl>
                          <FormDescription>
                            Listing will automatically expire on this date
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <Separator />

                    <FormField
                      control={settingsForm.control}
                      name="isSuperflex"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              data-testid="checkbox-superflex"
                            />
                          </FormControl>
                          <div className="space-y-1 leading-none">
                            <FormLabel>Superflex League</FormLabel>
                            <FormDescription>
                              This league uses a superflex format (QB eligible in flex spots)
                            </FormDescription>
                          </div>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={settingsForm.control}
                      name="isTEP"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              data-testid="checkbox-tep"
                            />
                          </FormControl>
                          <div className="space-y-1 leading-none">
                            <FormLabel>TEP (Tight End Premium)</FormLabel>
                            <FormDescription>
                              This league awards bonus points for tight end receptions
                            </FormDescription>
                          </div>
                        </FormItem>
                      )}
                    />

                    <div className="flex gap-3 pt-2">
                      <Button
                        variant="outline"
                        onClick={() => setStep(1)}
                        className="gap-2"
                        data-testid="button-back-step"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <Button
                        className="flex-1 gap-2"
                        onClick={handleNextFromSettings}
                        data-testid="button-next"
                      >
                        Review Listing
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </Form>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step-confirm"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2 }}
          >
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-primary" />
                  Review Your Listing
                </CardTitle>
                <CardDescription>
                  Confirm the details before publishing to the marketplace
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <span className="text-sm text-muted-foreground">Listing Type</span>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary">
                        {selectedType && listingTypeInfo[selectedType].label}
                      </Badge>
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <div>
                      <span className="text-sm text-muted-foreground">Title</span>
                      <p className="font-medium" data-testid="text-review-title">{detailsValues.title}</p>
                    </div>
                    <div className="flex gap-6 flex-wrap">
                      <div>
                        <span className="text-sm text-muted-foreground">Price</span>
                        <p className="font-medium" data-testid="text-review-price">${detailsValues.price}</p>
                      </div>
                      <div>
                        <span className="text-sm text-muted-foreground">Spots</span>
                        <p className="font-medium" data-testid="text-review-spots">{detailsValues.spotsAvailable}</p>
                      </div>
                    </div>
                    {detailsValues.description && (
                      <div>
                        <span className="text-sm text-muted-foreground">Description</span>
                        <p className="text-sm mt-1">{detailsValues.description}</p>
                      </div>
                    )}
                    {selectedType === "orphan" && detailsValues.rosterId && (
                      <div>
                        <span className="text-sm text-muted-foreground">Roster ID</span>
                        <p className="text-sm mt-1">{detailsValues.rosterId}</p>
                      </div>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <div>
                      <span className="text-sm text-muted-foreground">League</span>
                      <p className="font-medium">{league.name}</p>
                    </div>
                    <div className="flex gap-4 flex-wrap">
                      {settingsValues.isSuperflex && (
                        <Badge variant="secondary">Superflex</Badge>
                      )}
                      {settingsValues.isTEP && (
                        <Badge variant="secondary">TEP</Badge>
                      )}
                      {!settingsValues.isSuperflex && !settingsValues.isTEP && (
                        <span className="text-sm text-muted-foreground">Standard scoring</span>
                      )}
                    </div>
                    {settingsValues.expirationDate && (
                      <div>
                        <span className="text-sm text-muted-foreground">Expires</span>
                        <p className="text-sm mt-1">{settingsValues.expirationDate}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setStep(2)}
                    className="gap-2"
                    data-testid="button-back-step"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                  <Button
                    className="flex-1 gap-2"
                    onClick={handleSubmit}
                    disabled={createListingMutation.isPending}
                    data-testid="button-submit"
                  >
                    {createListingMutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        Publish Listing
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
