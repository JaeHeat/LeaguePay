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
            <p className="text-muted-foreground">We collect information you provide directly to us, including:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li><strong className="text-foreground">Account information:</strong> Name, email address, and password when you register.</li>
              <li><strong className="text-foreground">Payment information:</strong> Processed securely through Stripe — LeaguePay never stores full card numbers.</li>
              <li><strong className="text-foreground">Identity verification:</strong> For withdrawals, Stripe may collect government ID and banking information subject to their privacy policy.</li>
              <li><strong className="text-foreground">Fantasy league data:</strong> Sleeper league IDs, team names, and roster data fetched via the Sleeper API when you link a league.</li>
              <li><strong className="text-foreground">Usage data:</strong> Pages visited, features used, and session metadata to improve the Service.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. How We Use Your Information</h2>
            <p className="text-muted-foreground">We use the information we collect to:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li>Operate and improve the LeaguePay platform</li>
              <li>Process payments and distribute payouts</li>
              <li>Send transactional emails (receipts, payment reminders, payout notifications)</li>
              <li>Detect and prevent fraud and unauthorized activity</li>
              <li>Respond to support requests</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. Information Sharing</h2>
            <p className="text-muted-foreground">We do not sell your personal information. We share data only in limited circumstances:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-2">
              <li><strong className="text-foreground">Stripe:</strong> Payment processing and identity verification. Subject to <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Stripe's Privacy Policy</a>.</li>
              <li><strong className="text-foreground">Resend:</strong> Transactional email delivery.</li>
              <li><strong className="text-foreground">Sleeper:</strong> Public API calls to fetch league data you've explicitly linked.</li>
              <li><strong className="text-foreground">League commissioners:</strong> Your payment status within a league is visible to the commissioner of that league.</li>
              <li><strong className="text-foreground">Legal requirements:</strong> When required by law or to protect the rights and safety of our users.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. Data Security</h2>
            <p className="text-muted-foreground">We implement industry-standard security measures including encrypted HTTPS connections, httpOnly cookies, bcrypt password hashing, and HTTP security headers. Sensitive payment data is handled exclusively by Stripe and never stored on our servers.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Cookies and Tracking</h2>
            <p className="text-muted-foreground">We use session cookies for authentication and local storage for theme preferences and guest profile tokens (for the Profit Tracker). We do not use third-party advertising cookies or tracking pixels.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Data Retention</h2>
            <p className="text-muted-foreground">We retain your account data as long as your account is active. You may request deletion of your account and associated data through the Profile settings page or by contacting support. Payment records may be retained for legal and tax compliance purposes for up to 7 years.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Your Rights</h2>
            <p className="text-muted-foreground">Depending on your jurisdiction, you may have the right to access, correct, or delete your personal data; object to or restrict processing; and data portability. To exercise these rights, contact us through the <Link href="/support" className="text-primary hover:underline">Support page</Link>.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Children's Privacy</h2>
            <p className="text-muted-foreground">LeaguePay is not intended for users under 18 years of age. We do not knowingly collect personal information from children. If you believe a child has provided us with personal information, please contact us immediately.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Changes to This Policy</h2>
            <p className="text-muted-foreground">We may update this Privacy Policy periodically. We will notify you of significant changes via email or prominent in-app notice. Continued use of the Service after changes constitutes acceptance of the updated policy.</p>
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
