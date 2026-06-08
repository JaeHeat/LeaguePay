import { usePageMeta } from "@/hooks/use-page-meta";
import { Link } from "wouter";
import { ChevronRight, Home, Shield } from "lucide-react";

export default function TermsOfService() {
  usePageMeta({ title: "Terms of Service | LeaguePay", description: "LeaguePay Terms of Service — read about our platform rules, payment policies, and user responsibilities." });

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors">
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-foreground font-medium">Terms of Service</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-12 space-y-10">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary text-xs font-bold tracking-widest px-3 py-1.5 rounded-full">
            <Shield className="w-3.5 h-3.5" />
            LEGAL
          </div>
          <h1 className="text-3xl font-bold">Terms of Service</h1>
          <p className="text-muted-foreground">Last updated: May 1, 2026</p>
        </div>

        <div className="prose prose-neutral dark:prose-invert max-w-none space-y-8 text-sm leading-relaxed">

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">1. Acceptance of Terms</h2>
            <p className="text-muted-foreground">By accessing or using LeaguePay ("the Service"), you agree to be bound by these Terms of Service. If you do not agree to these terms, do not use the Service. These terms apply to all users, including commissioners, league members, and guests.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. Description of Service</h2>
            <p className="text-muted-foreground">LeaguePay is a fantasy sports financial platform that enables commissioners to collect league dues, manage payouts, and facilitate marketplace transactions for dynasty teams. The Service integrates with third-party platforms including Sleeper and Stripe.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. Eligibility</h2>
            <p className="text-muted-foreground">You must be at least 18 years old to use LeaguePay. By using the Service, you represent that you meet this requirement. The Service is intended for users in jurisdictions where fantasy sports contests are permitted by law.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. Accounts and Registration</h2>
            <p className="text-muted-foreground">You are responsible for maintaining the security of your account and all activity that occurs under it. You must provide accurate, current, and complete information during registration. LeaguePay reserves the right to suspend or terminate accounts that violate these terms.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Payments and Fees</h2>
            <p className="text-muted-foreground">LeaguePay charges a platform fee of 3.99% on payments processed through the Service. This fee is non-refundable. Payments are processed through Stripe and are subject to Stripe's own terms and fees. Wallet-to-wallet transactions between LeaguePay users are fee-free.</p>
            <p className="text-muted-foreground">Marketplace transactions carry a 5% marketplace fee charged to the buyer at the time of purchase. All fees are disclosed before payment is completed.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Payouts and Withdrawals</h2>
            <p className="text-muted-foreground">Payouts are initiated by league commissioners and processed through Stripe Connect. Withdrawal processing times may vary; LeaguePay targets 30-minute delivery for standard withdrawals but does not guarantee specific processing times. Users must complete Stripe identity verification to receive withdrawals.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Commissioner Responsibilities</h2>
            <p className="text-muted-foreground">Commissioners are responsible for accurately configuring their leagues, managing payout distributions fairly, and ensuring member funds are handled appropriately. LeaguePay is not a party to disputes between commissioners and league members regarding payouts or league rules.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Prohibited Uses</h2>
            <p className="text-muted-foreground">You may not use LeaguePay for any unlawful purpose, to defraud other users, to circumvent platform fees, or to engage in money laundering or other financial crimes. Misuse of the platform may result in immediate account termination and reporting to relevant authorities.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Intellectual Property</h2>
            <p className="text-muted-foreground">All content, branding, and technology comprising LeaguePay is owned by LeaguePay and protected by applicable intellectual property laws. You may not reproduce, distribute, or create derivative works without express written permission.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">10. Limitation of Liability</h2>
            <p className="text-muted-foreground">LeaguePay is provided "as is" without warranties of any kind. To the maximum extent permitted by law, LeaguePay shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the Service, including lost funds due to commissioner mismanagement, third-party payment processor errors, or unauthorized account access.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">11. Dispute Resolution</h2>
            <p className="text-muted-foreground">Any disputes arising from these terms shall be resolved through binding arbitration in accordance with the American Arbitration Association's rules. You waive any right to participate in a class action lawsuit against LeaguePay.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">12. Changes to Terms</h2>
            <p className="text-muted-foreground">LeaguePay may update these terms at any time. Continued use of the Service after changes constitutes acceptance of the updated terms. We will notify users of material changes via email or in-app notification.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">13. Contact</h2>
            <p className="text-muted-foreground">For questions about these Terms, contact us through the <Link href="/support" className="text-primary hover:underline">Support page</Link>.</p>
          </section>
        </div>

        <div className="pt-4 border-t border-border flex gap-4 text-sm">
          <Link href="/privacy" className="text-primary hover:underline">Privacy Policy</Link>
          <Link href="/support" className="text-muted-foreground hover:text-foreground transition-colors">Contact Support</Link>
        </div>
      </div>
    </div>
  );
}
