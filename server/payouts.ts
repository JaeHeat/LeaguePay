import { getUncachableStripeClient } from "./stripeClient";

/**
 * Real Stripe Connect payout integration.
 *
 * ⚠️  SCAFFOLD — NOT PRODUCTION-VERIFIED. This path is gated behind ENABLE_REAL_PAYOUTS=true
 *     and is OFF by default, so existing behavior is unchanged until you opt in. Before enabling
 *     in production you MUST (see IMPROVEMENTS.md "Money loop"):
 *       1. Provision Stripe keys + Connect (Express) onboarding for every payee.
 *       2. Resolve money-transmitter / custody licensing. Strongly prefer DESTINATION CHARGES so
 *          dues never pool in the platform balance (this module covers the payOUT half only).
 *       3. Validate end-to-end in Stripe TEST mode before going live.
 *       4. Add webhook handling for transfer/payout failure + reconciliation.
 *
 * Until ENABLE_REAL_PAYOUTS is set, callers receive { status: "simulated" } and should keep
 * their previous "mark processing" behavior.
 */

export const REAL_PAYOUTS_ENABLED = process.env.ENABLE_REAL_PAYOUTS === "true";

export interface ConnectBalance {
  availableCents: number;
  pendingCents: number;
}

/**
 * Read a user's REAL balance held by Stripe in their connected account. This is the source of truth
 * for the wallet under the "Stripe holds all funds" model — LeaguePay does not custody money, it
 * reflects what Stripe is holding. Returns null when real money is off or the account isn't connected
 * (callers fall back to the local mirror for dev/legacy).
 */
export async function getConnectBalance(connectAccountId: string | null): Promise<ConnectBalance | null> {
  if (!REAL_PAYOUTS_ENABLED || !connectAccountId) return null;
  try {
    const stripe = await getUncachableStripeClient();
    const bal = await stripe.balance.retrieve({ stripeAccount: connectAccountId });
    const sumUsd = (arr: { amount: number; currency: string }[] | undefined) =>
      (arr || []).filter((b) => b.currency === "usd").reduce((s, b) => s + b.amount, 0);
    return { availableCents: sumUsd(bal.available), pendingCents: sumUsd(bal.pending) };
  } catch (err: any) {
    console.error("[Wallet] Failed to read Stripe Connect balance:", err?.message);
    return null;
  }
}

export interface PayoutResult {
  status: "paid" | "processing" | "failed" | "simulated";
  transferId?: string;
  payoutId?: string;
  failureReason?: string;
}

/**
 * Move `netAmountCents` from the platform balance to a user's connected account, and for instant
 * payouts push it out to their external debit card. Never throws for the expected failure modes —
 * returns a structured result so the caller can refund the wallet and surface a message.
 */
export async function sendStripePayout(opts: {
  userId: string;
  connectAccountId: string | null;
  netAmountCents: number;
  instant: boolean;
  description: string;
}): Promise<PayoutResult> {
  if (!REAL_PAYOUTS_ENABLED) {
    return { status: "simulated" };
  }
  if (!opts.connectAccountId) {
    return { status: "failed", failureReason: "No connected Stripe account — complete payout setup first." };
  }

  try {
    const stripe = await getUncachableStripeClient();

    // KYC / capability gate: only pay accounts Stripe has actually enabled for payouts.
    const account = await stripe.accounts.retrieve(opts.connectAccountId);
    if (!account.payouts_enabled) {
      return { status: "failed", failureReason: "Your payout account isn't verified yet. Finish Stripe verification and try again." };
    }

    // 1) Transfer funds from the platform balance to the connected account.
    const transfer = await stripe.transfers.create({
      amount: opts.netAmountCents,
      currency: "usd",
      destination: opts.connectAccountId,
      description: opts.description,
      metadata: { userId: opts.userId },
    });

    // 2) Instant payouts: push funds out to the connected account's external debit card.
    let payoutId: string | undefined;
    if (opts.instant) {
      const payout = await stripe.payouts.create(
        { amount: opts.netAmountCents, currency: "usd", method: "instant", metadata: { userId: opts.userId } },
        { stripeAccount: opts.connectAccountId },
      );
      payoutId = payout.id;
    }

    return { status: opts.instant ? "paid" : "processing", transferId: transfer.id, payoutId };
  } catch (err: any) {
    console.error("[Payouts] Stripe payout failed:", err?.message);
    return { status: "failed", failureReason: "Payout could not be processed. No funds were sent; your balance is unchanged." };
  }
}
