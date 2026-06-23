// ⚠️ TEMPLATE — This is plain-English boilerplate, NOT legal advice. Have qualified
// counsel review and adapt this before launch (state gaming/fantasy-contest laws,
// money-transmission analysis, arbitration enforceability, and tax disclosures all
// require professional review). Do not ship as-is.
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
            <p className="text-muted-foreground">By accessing or using LeaguePay ("the Service," "we," "us"), you agree to be bound by these Terms of Service. If you do not agree, do not use the Service. These terms apply to everyone who uses LeaguePay, including league commissioners, league members, and visitors using the free tools.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. Description of the Service</h2>
            <p className="text-muted-foreground">LeaguePay is software that helps fantasy-sports league commissioners collect real-money league dues and pay out winners. The Service includes:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li><strong className="text-foreground">Dues collection &amp; payouts</strong> for leagues you run, including leagues linked from Sleeper as well as manually managed (non-Sleeper) leagues.</li>
              <li><strong className="text-foreground">Super Bowl Squares</strong> contests with paid entry and prize distribution.</li>
              <li><strong className="text-foreground">A marketplace</strong> for listing and finding leagues and open (orphan) teams.</li>
              <li><strong className="text-foreground">A free public profit tracker</strong> for recording your fantasy results.</li>
            </ul>
            <p className="text-muted-foreground">LeaguePay is a software and technology platform only. It is not a bank, money transmitter, escrow agent, sportsbook, or gambling operator. All money movement is handled by our payment processor, Stripe, as described in Section 5.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. Eligibility</h2>
            <p className="text-muted-foreground">You must be at least 18 years old and a resident of the United States to use LeaguePay. By using the Service you represent that you meet these requirements and that the information you provide is accurate.</p>
            <p className="text-muted-foreground"><strong className="text-foreground">Availability varies by state.</strong> Paid features (paid dues, paid Super Bowl Squares, and paid payouts) are not available to residents of certain U.S. states where paid fantasy contests are restricted or prohibited. You must provide your state of residence, and we verify eligibility before allowing access to paid features. If you live in a restricted state, you may not use the paid features, and you may not misrepresent your location or use any tool to circumvent these restrictions. Free tools such as the profit tracker may still be available.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. Accounts and Security</h2>
            <p className="text-muted-foreground">You are responsible for the security of your account and for all activity that occurs under it. You must provide accurate registration information and keep it current. We support email verification and two-factor authentication (2FA), and we strongly encourage you to enable 2FA. Notify us promptly of any unauthorized access. We may suspend or terminate accounts that violate these terms or that we reasonably believe are being used fraudulently.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Payments, Fees &amp; Custody of Funds</h2>
            <p className="text-muted-foreground"><strong className="text-foreground">LeaguePay does not hold your money.</strong> All payments, balances, and payouts are processed and held by Stripe, our third-party payment processor, through Stripe Connect. When dues are collected, the funds settle directly into the commissioner's connected Stripe account (a destination charge) — they do not pass through or sit with LeaguePay. Any "wallet" balance shown in the Service reflects your Stripe Connect balance, not funds held by LeaguePay.</p>
            <p className="text-muted-foreground">Your use of payments is also governed by the <a href="https://stripe.com/legal/connect-account" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Stripe Connected Account Agreement</a> and Stripe's terms. You must complete Stripe's onboarding and identity verification to send or receive money. Payout timing is determined by Stripe and your bank; we do not control or guarantee processing times.</p>
            <p className="text-muted-foreground"><strong className="text-foreground">Fees.</strong> LeaguePay charges a service fee of <strong className="text-foreground">3.99% on dues</strong> collected through the Service. A separate fee applies to paid Super Bowl Squares entries. Stripe's own processing fees may also apply. All applicable fees are shown before you complete a payment. Service fees are non-refundable except where required by law.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Commissioner Responsibilities</h2>
            <p className="text-muted-foreground">If you operate a league or contest, you are solely responsible for setting it up correctly, communicating its rules, and distributing payouts to the correct winners in the correct amounts. LeaguePay provides tools to facilitate this but is not a party to your league and does not adjudicate league rules, scoring, eligibility of your members, or payout disputes among participants. You are responsible for ensuring your league complies with the laws that apply to you and your members.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Refunds, Disputes &amp; Chargebacks</h2>
            <p className="text-muted-foreground">Because funds are handled by Stripe and settle to commissioner accounts, refunds are processed through Stripe and are generally at the discretion of the commissioner who received the payment, subject to applicable law. If you initiate a chargeback or payment dispute with your card issuer or bank, it will be handled under Stripe's and the card networks' dispute processes; the disputed amount and any associated fees may be deducted from the relevant Stripe account. We may suspend accounts associated with excessive chargebacks, fraud, or abuse. Disputes about league outcomes or rules should be raised with your commissioner.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Taxes</h2>
            <p className="text-muted-foreground">You are responsible for any taxes owed on amounts you receive. Payouts may be subject to IRS reporting (for example, Form 1099-K) issued through Stripe based on your transaction volume. To receive payouts, you must provide accurate tax information (such as a W-9 / taxpayer identification number) through Stripe. If you do not provide required tax information, backup withholding may apply and payouts may be delayed or blocked. LeaguePay does not provide tax advice; consult your own advisor.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Prohibited Uses</h2>
            <p className="text-muted-foreground">You may not use LeaguePay to:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li>Operate or participate in any illegal gambling, sports wagering, or unlawful contest.</li>
              <li>Use paid features from a restricted state, or misrepresent your location or identity to bypass eligibility checks.</li>
              <li>Defraud other users, launder money, evade fees, or facilitate any financial crime.</li>
              <li>Violate any applicable law, the rights of others, or Stripe's or Sleeper's terms.</li>
            </ul>
            <p className="text-muted-foreground">Violations may result in immediate suspension or termination and reporting to relevant authorities.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">10. Intellectual Property</h2>
            <p className="text-muted-foreground">The LeaguePay platform, including its content, branding, and technology, is owned by LeaguePay and protected by applicable intellectual property laws. You may not reproduce, distribute, or create derivative works without our express written permission. Team names, league data, and other content you submit remain yours; you grant us a limited license to use it to operate the Service.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">11. Disclaimers &amp; Limitation of Liability</h2>
            <p className="text-muted-foreground">The Service is provided "as is" and "as available," without warranties of any kind. We do not warrant that the Service will be uninterrupted, error-free, or secure, and we are not responsible for the acts or omissions of third parties, including Stripe, Sleeper, banks, or commissioners.</p>
            <p className="text-muted-foreground">To the maximum extent permitted by law, LeaguePay will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost funds resulting from commissioner conduct, payment-processor actions or errors, unauthorized account access, or your failure to provide required information. Our total liability for any claim relating to the Service is limited to the service fees you paid to LeaguePay in the three months before the claim.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">12. Not Legal or Financial Advice</h2>
            <p className="text-muted-foreground">Nothing in the Service or these terms is legal, tax, or financial advice. Laws governing paid fantasy contests vary by state and change over time. You are responsible for determining whether your use of LeaguePay is lawful where you live and for consulting your own professional advisors.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">13. Termination</h2>
            <p className="text-muted-foreground">You may stop using the Service and close your account at any time. We may suspend or terminate your access if you violate these terms, if required by law, or to protect the Service or other users. Provisions that by their nature should survive termination (including fees owed, taxes, disclaimers, and limitations of liability) will survive.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">14. Dispute Resolution</h2>
            <p className="text-muted-foreground">Except where prohibited by law, disputes arising from these terms will be resolved through binding individual arbitration under the rules of the American Arbitration Association, and you waive any right to participate in a class action. You may have the right to opt out of arbitration as provided by applicable law.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">15. Changes to These Terms</h2>
            <p className="text-muted-foreground">We may update these terms from time to time. If we make material changes, we will notify you by email or in-app notice. Continued use of the Service after changes take effect means you accept the updated terms.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">16. Contact</h2>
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
