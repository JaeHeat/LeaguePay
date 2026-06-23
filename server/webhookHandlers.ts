import { getStripeSync, getUncachableStripeClient, getStripeSecretKey } from './stripeClient';
import { storage } from './storage';
import { db } from './db';
import { squares } from '@shared/schema';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';

export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. '
      );
    }

    const sync = await getStripeSync();
    await sync.processWebhook(payload, signature);
  }

  static async handleCheckoutSessionFromWebhook(payload: Buffer, signature: string): Promise<void> {
    const stripe = await getUncachableStripeClient();
    
    let event: Stripe.Event;
    try {
      const sync = await getStripeSync();
      const webhookSecret = sync.webhookSecret;

      // Fail closed: never process an unverified payload. Without a configured webhook secret we
      // cannot prove the request came from Stripe, so a forged POST could mint wallet balance.
      if (!webhookSecret) {
        throw new Error(
          'Stripe webhook secret is not configured — refusing to process unverified webhook.'
        );
      }
      event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
    } catch (err: any) {
      console.error('Webhook signature verification failed:', err.message);
      throw err;
    }

    // Idempotency: atomically claim this event id. If it was already handled (Stripe retries /
    // duplicate delivery), no-op so side effects (credits, member-paid flips) never run twice.
    const isNew = await storage.markWebhookEventProcessed(event.id, event.type);
    if (!isNew) {
      console.log('Duplicate Stripe event ignored:', event.id);
      return;
    }

    try {
      // For card payments `checkout.session.completed` arrives already paid. For ACH/e-check
      // (us_bank_account) the debit settles asynchronously: `completed` arrives with
      // payment_status "unpaid"/"processing", then `async_payment_succeeded` (paid) or
      // `async_payment_failed` lands days later. Only run the money-moving side effects once the
      // session is actually paid, so a member isn't marked paid before the ACH debit clears.
      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.payment_status === 'paid') {
          await this.dispatchPaidSession(session);
        } else {
          console.log(`Checkout ${session.id} completed but not yet paid (${session.payment_status}) — awaiting async settlement`);
        }
      } else if (event.type === 'checkout.session.async_payment_failed') {
        const session = event.data.object as Stripe.Checkout.Session;
        console.log(`Async payment failed for checkout ${session.id} (type=${session.metadata?.type})`);
        // Card flows never reach here; ACH failures leave the payment in its pending state so the
        // member simply remains unpaid and can retry. (No balance was credited.)
      } else if (event.type === 'charge.dispute.created') {
        await this.handleDisputeCreated(event.data.object as Stripe.Dispute);
      } else if (event.type === 'charge.dispute.closed' || event.type === 'charge.dispute.updated') {
        await this.handleDisputeUpdated(event.data.object as Stripe.Dispute);
      } else if (event.type === 'charge.refunded') {
        await this.handleChargeRefunded(event.data.object as Stripe.Charge);
      } else if (event.type === 'payout.paid' || event.type === 'payout.failed') {
        await this.handlePayoutStatus(event.data.object as Stripe.Payout, event.type);
      }
    } catch (err) {
      // Release the idempotency claim so Stripe's automatic retry can re-process this event;
      // otherwise a transient failure would permanently block the side effects.
      await storage.unmarkWebhookEventProcessed(event.id).catch(() => {});
      throw err;
    }
  }

  // Route a confirmed-paid checkout session to the right side-effect handler.
  static async dispatchPaidSession(session: Stripe.Checkout.Session): Promise<void> {
    if (session.metadata?.type === 'squares_purchase') {
      await this.handleSquaresPurchaseCompleted(session);
    } else if (session.metadata?.type === 'wallet_deposit') {
      await this.handleWalletDepositCompleted(session);
    } else if (session.metadata?.type === 'marketplace_claim') {
      await this.handleMarketplaceClaimCompleted(session);
    } else {
      await this.handleCheckoutCompleted(session.id);
    }
  }

  // Fan a notification out to every admin (used for chargebacks and other money-risk events).
  static async notifyAdmins(title: string, message: string, actionUrl?: string): Promise<void> {
    try {
      const admins = await storage.getAdminUsers();
      for (const admin of admins) {
        await storage.createNotification({
          userId: admin.id,
          type: 'admin_alert',
          title,
          message,
          category: 'payments',
          ...(actionUrl ? { actionUrl } : {}),
        });
      }
    } catch (err) {
      console.error('Failed to notify admins:', err);
    }
  }

  // A member filed a chargeback. Record it, alert admins, and (via the open-dispute count) freeze
  // that user's withdrawals so they can't pull contested funds while the dispute is live.
  static async handleDisputeCreated(dispute: Stripe.Dispute): Promise<void> {
    const existing = await storage.getDisputeByStripeId(dispute.id);
    if (existing) return; // idempotent at the row level too

    const paymentIntentId = typeof dispute.payment_intent === 'string'
      ? dispute.payment_intent
      : dispute.payment_intent?.id;
    const payment = paymentIntentId ? await storage.getPaymentByIntent(paymentIntentId) : undefined;
    const member = payment ? await storage.getMember(payment.memberId) : undefined;

    await storage.createDispute({
      stripeDisputeId: dispute.id,
      stripeChargeId: typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id,
      paymentIntentId: paymentIntentId || null,
      userId: member?.userId || null,
      leagueId: payment?.leagueId || null,
      paymentId: payment?.id || null,
      amount: dispute.amount,
      currency: dispute.currency,
      reason: dispute.reason,
      status: dispute.status as any,
      evidenceDueBy: dispute.evidence_details?.due_by ? new Date(dispute.evidence_details.due_by * 1000) : null,
    });

    if (payment) {
      await storage.updatePayment(payment.id, { status: 'disputed' });
    }

    await this.notifyAdmins(
      'Chargeback filed',
      `A $${(dispute.amount / 100).toFixed(2)} dispute (${dispute.reason}) was opened${member?.displayName ? ` on ${member.displayName}'s payment` : ''}. Respond before the evidence deadline.`,
      '/admin?tab=disputes',
    );
    console.log(`[Dispute] created ${dispute.id} reason=${dispute.reason} amount=${dispute.amount}`);
  }

  static async handleDisputeUpdated(dispute: Stripe.Dispute): Promise<void> {
    const isClosed = dispute.status === 'won' || dispute.status === 'lost' || dispute.status === 'warning_closed';
    await storage.updateDisputeByStripeId(dispute.id, {
      status: dispute.status as any,
      ...(isClosed ? { resolvedAt: new Date() } : {}),
    });
    if (isClosed) {
      await this.notifyAdmins('Dispute resolved', `Dispute ${dispute.id} closed as "${dispute.status}".`, '/admin?tab=disputes');
    }
    console.log(`[Dispute] updated ${dispute.id} status=${dispute.status}`);
  }

  static async handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
    const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
    const payment = paymentIntentId ? await storage.getPaymentByIntent(paymentIntentId) : undefined;
    if (payment) {
      await storage.updatePayment(payment.id, { status: 'refunded' });
      console.log(`[Refund] payment ${payment.id} marked refunded via Stripe`);
    }
  }

  static async handlePayoutStatus(payout: Stripe.Payout, eventType: string): Promise<void> {
    // Reconciliation hook for real Connect payouts: a Stripe payout settled or bounced. We log it
    // here; once ENABLE_REAL_PAYOUTS is live this is where a withdrawal row would be reconciled.
    console.log(`[Payout] ${eventType} id=${payout.id} amount=${payout.amount} status=${payout.status}`);
  }

  static async handleCheckoutCompleted(sessionId: string): Promise<void> {
    const payment = await storage.getPaymentByStripeSession(sessionId);
    if (!payment) {
      console.log('Payment not found for session:', sessionId);
      return;
    }

    if (payment.status === 'completed') {
      console.log('Payment already completed:', payment.id);
      return;
    }

    await storage.updatePayment(payment.id, {
      status: 'completed',
      completedAt: new Date(),
    });

    const league = await storage.getLeague(payment.leagueId);
    const yearsRequired = league?.requiredYearsUpfront || 1;

    await storage.updateMember(payment.memberId, {
      paymentStatus: 'paid',
      paidAt: new Date(),
      paidYearsRemaining: yearsRequired,
      escrowAmount: (league?.buyIn || 0) * yearsRequired * 100,
    });

    if (league) {
      const members = await storage.getMembersByLeague(league.id);
      const paidCount = members.filter(m => m.paymentStatus === 'paid').length;
      const totalPot = paidCount * league.buyIn * yearsRequired;
      await storage.updateLeague(league.id, { totalPot });
    }

    const member = await storage.getMember(payment.memberId);
    const amountDisplay = `$${(payment.amount / 100).toFixed(2)}`;

    if (member?.userId) {
      await storage.createNotification({
        userId: member.userId,
        type: 'payment_confirmed',
        title: 'Payment Confirmed',
        message: `Your payment of ${amountDisplay} for ${league?.name || 'your league'} has been confirmed.`,
        leagueId: league?.id,
        leagueName: league?.name,
        amount: payment.amount,
        actionUrl: league ? `/leagues/${league.id}` : undefined,
        category: 'payments',
      });
    }

    if (league?.commissionerId && member?.userId !== league.commissionerId) {
      await storage.createNotification({
        userId: league.commissionerId,
        type: 'member_paid',
        title: 'Member Payment Received',
        message: `${member?.displayName || 'A member'} just paid for ${league.name}.`,
        leagueId: league.id,
        leagueName: league.name,
        amount: payment.amount,
        actionUrl: `/leagues/${league.id}`,
        category: 'payments',
      });
    }

    console.log('Payment completed for member:', payment.memberId);
  }

  static async handleWalletDepositCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const userId = session.metadata?.userId;
    const amountCents = parseInt(session.metadata?.amountCents || '0', 10);

    if (!userId || !amountCents) {
      console.log('Missing wallet deposit metadata:', session.id);
      return;
    }

    const newBalance = (await storage.adjustWalletBalance(userId, amountCents, { allowNegative: true })) ?? 0;

    await storage.createWalletTransaction({
      userId,
      type: 'deposit',
      amount: amountCents,
      balanceAfter: newBalance,
      description: `Wallet deposit of $${(amountCents / 100).toFixed(2)}`,
    });

    await storage.createNotification({
      userId,
      type: 'deposit_confirmed',
      title: 'Deposit Confirmed',
      message: `$${(amountCents / 100).toFixed(2)} has been added to your wallet.`,
      amount: amountCents,
      actionUrl: '/wallet',
      actionText: 'View Wallet',
      category: 'payments',
    });

    console.log('Wallet deposit completed for user:', userId, 'amount:', amountCents);
  }

  static async handleTradePaymentCompleted(tradeId: string, memberId: string): Promise<void> {
    const trade = await storage.getDraftPickTrade(tradeId);
    if (!trade) {
      console.log('Trade not found:', tradeId);
      return;
    }

    if (trade.status !== 'pending_payment') {
      console.log('Trade is not pending payment:', trade.id);
      return;
    }

    await storage.updateDraftPickTrade(trade.id, {
      status: 'approved',
      resolvedAt: new Date(),
    });

    const league = await storage.getLeague(trade.leagueId);
    if (league) {
      // Create notification that trade was approved
      await storage.createTradeNotification({
        tradeId: trade.id,
        leagueId: league.id,
        recipientEmail: null,
        recipientMemberId: trade.fromMemberId,
        notificationType: 'trade_approved',
        subject: `Draft Pick Trade Approved - ${league.name}`,
        body: `The trade involving a ${trade.seasonYear} Round ${(trade.pickDetails as any).round} pick has been approved after payment.`,
        status: 'pending',
        sentAt: null,
        errorMessage: null,
      });

      // Also notify the other party
      await storage.createTradeNotification({
        tradeId: trade.id,
        leagueId: league.id,
        recipientEmail: null,
        recipientMemberId: trade.toMemberId,
        notificationType: 'trade_approved',
        subject: `Draft Pick Trade Approved - ${league.name}`,
        body: `The trade involving a ${trade.seasonYear} Round ${(trade.pickDetails as any).round} pick has been approved after payment.`,
        status: 'pending',
        sentAt: null,
        errorMessage: null,
      });
    }

    console.log('Trade payment completed and trade approved:', trade.id);
  }

  static async handleSquaresPurchaseCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const metadata = session.metadata;
    if (!metadata || metadata.type !== 'squares_purchase') {
      return;
    }

    const { gridId, userId, squares: squaresJson } = metadata;
    if (!gridId || !userId || !squaresJson) {
      console.log('Missing squares purchase metadata');
      return;
    }

    const squaresToPurchase = JSON.parse(squaresJson) as { row: number; col: number }[];
    
    const grid = await storage.getSquaresGrid(gridId);
    if (!grid || grid.status !== 'open') {
      console.log('Grid not found or not open:', gridId);
      return;
    }

    // Mark squares as purchased
    const allSquares = await storage.getSquaresByGrid(gridId);
    for (const pos of squaresToPurchase) {
      const sq = allSquares.find(s => s.row === pos.row && s.col === pos.col);
      if (sq && !sq.userId) {
        await storage.updateSquare(sq.id, {
          userId: userId,
          purchasedAt: new Date(),
        });
      }
    }

    // Create wallet transaction for tracking (money goes to platform, not wallet)
    const totalCost = squaresToPurchase.length * grid.pricePerSquare;
    
    // Get current wallet balance for transaction record
    const user = await storage.getUser(userId);
    const currentBalance = user?.walletBalance || 0;
    
    await storage.createWalletTransaction({
      userId,
      type: "squares_purchase",
      amount: -totalCost,
      balanceAfter: currentBalance, // Balance unchanged since paid by card
      description: `Purchased ${squaresToPurchase.length} square(s) in "${grid.name}" (paid by card)`,
    });

    // Create notification
    await storage.createNotification({
      userId,
      type: "squares_purchase",
      title: "Squares Purchased",
      message: `You purchased ${squaresToPurchase.length} square(s) in "${grid.name}"`,
    });

    console.log('Squares purchase completed:', gridId, squaresToPurchase.length, 'squares');
  }

  static async handleMarketplaceClaimCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const claimId = session.metadata?.claimId;
    if (!claimId) {
      console.log('Missing claim ID in marketplace_claim webhook session:', session.id);
      return;
    }

    const claim = await storage.getListingClaim(claimId);
    if (!claim) {
      console.log('Claim not found in webhook:', claimId);
      return;
    }

    if (claim.status === 'completed') {
      console.log('Marketplace claim already completed:', claimId);
      return;
    }

    await storage.updateListingClaim(claim.id, {
      status: 'completed',
      paidAt: new Date(),
    });

    const listing = await storage.getMarketplaceListing(claim.listingId);
    if (listing) {
      const newSpotsAvailable = listing.spotsAvailable - 1;
      if (newSpotsAvailable <= 0) {
        await storage.updateMarketplaceListing(listing.id, {
          spotsAvailable: 0,
          status: 'filled',
          filledAt: new Date(),
        });
      } else {
        await storage.updateMarketplaceListing(listing.id, { spotsAvailable: newSpotsAvailable });
      }

      if (listing.type === 'team_sale' && listing.sellerId && !claim.sellerPaidAt) {
        const sellerAmount = listing.price;
        // Mark paid first (idempotency guard) so a webhook replay can't double-credit the seller.
        await storage.updateListingClaim(claim.id, { sellerPaidAt: new Date() });
        const sellerBalance = await storage.adjustWalletBalance(listing.sellerId, sellerAmount, { allowNegative: true });
        await storage.createWalletTransaction({
          userId: listing.sellerId,
          type: 'team_sale_credit',
          amount: sellerAmount,
          balanceAfter: sellerBalance ?? 0,
          description: `Team sale from ${listing.title} (claim ${claim.id})`,
        });
      }

      const league = await storage.getLeague(listing.leagueId);
      if (league) {
        const buyerUser = await storage.getUser(claim.userId);
        const existingMembers = await storage.getMembersByLeague(league.id);
        const alreadyMember = existingMembers.some(m => m.userId === claim.userId);
        if (!alreadyMember && buyerUser) {
          await storage.createMember({
            leagueId: league.id,
            userId: claim.userId,
            displayName: `${buyerUser.firstName || ''} ${buyerUser.lastName || ''}`.trim() || buyerUser.email || 'New Member',
            paymentStatus: 'paid',
            paidAt: new Date(),
            escrowAmount: listing.price,
          });
        }

        if (league.commissionerId) {
          await storage.createNotification({
            userId: league.commissionerId,
            type: 'marketplace_payment_received',
            title: 'Payment Received',
            message: `Payment received for "${listing.title}". The spot is now filled.`,
            leagueId: league.id,
            leagueName: league.name,
          });
        }
      }
    }

    await storage.createNotification({
      userId: claim.userId,
      type: 'marketplace_claim_completed',
      title: 'Claim Completed',
      message: `Your payment for "${listing?.title || 'the listing'}" has been confirmed!`,
      category: 'marketplace',
    });

    console.log('Marketplace claim completed via webhook:', claimId);
  }
}
