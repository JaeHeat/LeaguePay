// ⚠️ TEMPLATE — This is plain-English boilerplate, NOT legal advice. Have qualified
// counsel review and adapt this before launch (state privacy laws such as CCPA/CPRA,
// data-processing agreements with Stripe/Sleeper/email provider, retention periods,
// and consumer-rights mechanics all require professional review). Do not ship as-is.
import { usePageMeta } from "@/hooks/use-page-meta";
import { Link } from "wouter";
import { ChevronRight, Home, Lock } from "lucide-react";

export default function PrivacyPolicy() {
  usePageMeta({ title: "Privacy Policy | LeaguePay", description: "LeaguePay Privacy Policy — how we collect, use, and protect your personal information." });

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/" className="flex items-center gap-1 hover:text-foreground transition-colors">
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-foreground font-medium">Privacy Policy</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-12 space-y-10">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary text-xs font-bold tracking-widest px-3 py-1.5 rounded-full">
            <Lock className="w-3.5 h-3.5" />
            LEGAL
          </div>
          <h1 className="text-3xl font-bold">Privacy Policy</h1>
          <p className="text-muted-foreground">Last updated: May 1, 2026</p>
        </div>

        <div className="space-y-8 text-sm leading-relaxed">

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">1. Information We Collect</h2>
            <p className="text-muted-foreground">We collect information you give us and information needed to run the Service:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li><strong className="text-foreground">Account information:</strong> Your name, email address, and password when you register.</li>
              <li><strong className="text-foreground">State of residence:</strong> Used to verify eligibility for paid features, which vary by state.</li>
              <li><strong className="text-foreground">Sleeper handle &amp; league data:</strong> Your Sleeper username, league IDs, team names, and roster data fetched from the Sleeper API when you link a league.</li>
              <li><strong className="text-foreground">Payment information:</strong> Collected and processed by Stripe. <strong className="text-foreground">LeaguePay does not store your card or bank account numbers</strong> — Stripe does. We receive limited, non-sensitive details (such as payment status and the last four digits) needed to operate the Service.</li>
              <li><strong className="text-foreground">Identity &amp; tax information:</strong> To send or receive money, Stripe may collect government ID, banking details, and tax information (such as a W-9 / TIN), subject to Stripe's privacy policy.</li>
              <li><strong className="text-foreground">Usage data:</strong> Pages visited, features used, and session metadata, used to operate and improve the Service.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. How We Use Your Information</h2>
            <p className="text-muted-foreground">We use the information we collect to:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li>Operate and improve LeaguePay, including dues collection, payouts, Super Bowl Squares, the marketplace, and the profit tracker</li>
              <li>Verify eligibility and enforce geographic (state) restrictions on paid features</li>
              <li>Facilitate payments and payouts through Stripe</li>
              <li>Send transactional emails (receipts, dues reminders, payout notifications, security alerts)</li>
              <li>Detect, investigate, and prevent fraud, disputes, and unauthorized activity</li>
              <li>Support tax reporting (for example, enabling 1099-K reporting through Stripe)</li>
              <li>Respond to support requests and comply with legal obligations</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. How We Share Information</h2>
            <p className="text-muted-foreground">We do not sell your personal information. We share it only as needed to run the Service:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li><strong className="text-foreground">Stripe:</strong> Payment processing, custody of funds, identity verification, and tax reporting. Subject to <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Stripe's Privacy Policy</a>.</li>
              <li><strong className="text-foreground">Sleeper:</strong> Public API calls to fetch the league and roster data you choose to link.</li>
              <li><strong className="text-foreground">Email provider:</strong> A transactional email service that delivers receipts, reminders, and notifications on our behalf.</li>
              <li><strong className="text-foreground">League commissioners:</strong> Your payment status within a league is visible to that league's commissioner.</li>
              <li><strong className="text-foreground">Legal &amp; safety:</strong> When required by law, to enforce our terms, or to protect the rights and safety of our users and the public.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. Cookies &amp; Sessions</h2>
            <p className="text-muted-foreground">We use session cookies to keep you signed in and to secure your account. We use local storage for preferences such as theme and for guest profile tokens used by the free profit tracker. We do not use third-party advertising cookies or tracking pixels.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Data Retention</h2>
            <p className="text-muted-foreground">We keep your account data while your account is active. If you delete your account, we remove or anonymize your personal data, except where we must retain certain records — for example, payment and tax records held by us or Stripe may be retained for legal and tax-compliance purposes (commonly up to seven years).</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Your Rights &amp; Choices</h2>
            <p className="text-muted-foreground">You can access and update your information in your profile, export your account data, and delete your account using the in-app account export and deletion features. Depending on where you live, you may also have rights to access, correct, delete, or port your personal data, and to object to or restrict certain processing. To make a request or ask a question, use the <Link href="/support" className="text-primary hover:underline">Support page</Link>. We will not discriminate against you for exercising these rights.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Data Security</h2>
            <p className="text-muted-foreground">We use industry-standard safeguards, including encrypted HTTPS connections, httpOnly session cookies, hashed passwords, optional two-factor authentication, email verification, and HTTP security headers. Sensitive payment and banking data is handled exclusively by Stripe and is never stored on our servers. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Children's Privacy</h2>
            <p className="text-muted-foreground">LeaguePay is intended only for users 18 and older. We do not knowingly collect personal information from anyone under 18. If you believe a minor has provided us information, contact us and we will delete it.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Changes to This Policy</h2>
            <p className="text-muted-foreground">We may update this Privacy Policy from time to time. If we make material changes, we will notify you by email or a prominent in-app notice. Continued use of the Service after changes take effect means you accept the updated policy.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">10. Contact Us</h2>
            <p className="text-muted-foreground">For questions, concerns, or data requests related to this Privacy Policy, contact us through the <Link href="/support" className="text-primary hover:underline">Support page</Link>.</p>
          </section>
        </div>

        <div className="pt-4 border-t border-border flex gap-4 text-sm">
          <Link href="/terms" className="text-primary hover:underline">Terms of Service</Link>
          <Link href="/support" className="text-muted-foreground hover:text-foreground transition-colors">Contact Support</Link>
        </div>
      </div>
    </div>
  );
}
