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
      
      if (webhookSecret) {
        event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
      } else {
        console.log('No webhook secret available, skipping signature verification');
        return;
      }
    } catch (err: any) {
      console.error('Webhook signature verification failed:', err.message);
      throw err;
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      
      // Handle squares purchase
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

    const currentBalance = await storage.getWalletBalance(userId);
    const newBalance = currentBalance + amountCents;

    await storage.updateWalletBalance(userId, newBalance);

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

      if (listing.type === 'team_sale' && listing.sellerId) {
        const sellerAmount = listing.price;
        await storage.updateWalletBalance(listing.sellerId, sellerAmount);
        await storage.createWalletTransaction({
          userId: listing.sellerId,
          type: 'team_sale_credit',
          amount: sellerAmount,
          description: `Team sale from ${listing.title}`,
          referenceId: claim.id,
          referenceType: 'listing_claim',
        });
        await storage.updateListingClaim(claim.id, { sellerPaidAt: new Date() });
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
