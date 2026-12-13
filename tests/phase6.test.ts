import crypto from 'crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearWebhookDedupeCacheForTests,
  computeDriverEarningsAggregate,
  computeServerTripAccounting,
  createOrderAttestation,
  createRazorpayOrderOnGateway,
  createRazorpayRefundOnGateway,
  getRazorpayConfigStatus,
  registerWebhookEventIfNew,
  verifyAndConfirmRazorpayPayment,
  verifyOrderAttestation,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../server/services/paymentService';
import { validateBookingTransition } from '../server/services/stateMachine';
import type { DriverEarningRecord, PayoutRecord } from '../src/types/domain';

describe('Phase 6 — Payments, Razorpay Verification, Webhooks & Driver Payouts', () => {
  const testKeyId = 'rzp_test_1234567890';
  const testKeySecret = 'razorpay_test_secret_abc123456789';
  const testWebhookSecret = 'whsec_test_sarathi_987654';

  beforeEach(() => {
    clearWebhookDedupeCacheForTests();
  });

  it('reports Razorpay gateway configuration status cleanly without faking credentials', () => {
    expect(getRazorpayConfigStatus('', '', '')).toEqual({
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: false,
    });

    expect(getRazorpayConfigStatus(testKeyId, testKeySecret, testWebhookSecret)).toEqual({
      configured: true,
      mode: 'test',
      webhookConfigured: true,
      keyIdPreview: 'rzp_test_123...',
    });

    expect(getRazorpayConfigStatus('rzp_live_9876543210', testKeySecret, '')).toEqual({
      configured: true,
      mode: 'live',
      webhookConfigured: false,
      keyIdPreview: 'rzp_live_987...',
    });
  });

  it('computes itemized INR fare accounting, platform commission, and driver net payout', () => {
    const acc = computeServerTripAccounting({
      bookingType: 'hourly',
      billableHours: 4,
      pickupHour24: 11,
    });

    expect(acc.rideSubtotalInr).toBeGreaterThan(0);
    expect(acc.platformFeeInr).toBeGreaterThan(0);
    expect(acc.gstInr).toBeGreaterThan(0);
    expect(acc.grossFareInr).toBe(acc.rideSubtotalInr + acc.platformFeeInr + acc.gstInr);
    expect(acc.driverNetEarningsInr).toBe(acc.rideSubtotalInr - acc.platformCommissionInr);
    expect(acc.platformTotalRevenueInr).toBe(acc.platformFeeInr + acc.platformCommissionInr);
  });

  it('signs and verifies order attestations and rejects tampering or expiry', () => {
    const now = 1_760_000_000_000;
    const token = createOrderAttestation(
      {
        bookingId: 'bkg_101',
        bookingReference: 'SRT-2026-101',
        customerId: 'cust_1',
        driverId: 'drv_1',
        orderId: 'order_abc123',
        amountInr: 899,
        amountPaise: 89900,
        rideSubtotalInr: 790,
        platformFeeInr: 63,
        gstInr: 46,
        platformCommissionInr: 142,
        driverNetEarningsInr: 648,
      },
      testKeySecret,
      now,
    );

    const valid = verifyOrderAttestation(token, testKeySecret, now + 10_000);
    expect(valid.valid).toBe(true);
    expect(valid.payload?.orderId).toBe('order_abc123');

    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifyOrderAttestation(tampered, testKeySecret, now + 10_000).valid).toBe(false);

    const expired = verifyOrderAttestation(token, testKeySecret, now + 61 * 60_000);
    expect(expired.valid).toBe(false);
    expect(expired.reason).toContain('expired');
  });

  it('returns RAZORPAY_NOT_CONFIGURED cleanly instead of faking payment success when keys are missing', async () => {
    const prevId = process.env.RAZORPAY_KEY_ID;
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    try {
      const res = await createRazorpayOrderOnGateway({
        bookingId: 'bkg_missing',
        bookingReference: 'SRT-2026-999',
        customerId: 'cust_1',
        driverId: 'drv_1',
        bookingType: 'hourly',
        billableHours: 3,
      });

      expect(res.configured).toBe(false);
      if (!res.configured) {
        expect(res.code).toBe('RAZORPAY_NOT_CONFIGURED');
        expect(res.accounting.grossFareInr).toBeGreaterThan(0);
      }
    } finally {
      if (prevId !== undefined) process.env.RAZORPAY_KEY_ID = prevId;
      if (prevSecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevSecret;
    }
  });

  it('creates Razorpay order via gateway API and verifies signature + captured status', async () => {
    const orderFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ id: 'order_rzp_001', amount: 112000, currency: 'INR' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const created = await createRazorpayOrderOnGateway({
      bookingId: 'bkg_paid_1',
      bookingReference: 'SRT-2026-501',
      customerId: 'cust_1',
      driverId: 'drv_1',
      bookingType: 'half_day',
      billableHours: 4,
      overrideTotalInr: 1120,
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: orderFetch,
    });

    expect(created.configured).toBe(true);
    if (!created.configured) return;
    expect(created.orderId).toBe('order_rzp_001');
    expect(created.amountPaise).toBe(112000);

    const paymentId = 'pay_rzp_778899';
    const validSig = crypto
      .createHmac('sha256', testKeySecret)
      .update(`${created.orderId}|${paymentId}`)
      .digest('hex');

    expect(verifyRazorpayPaymentSignature(created.orderId, paymentId, validSig, testKeySecret)).toBe(
      true,
    );
    expect(
      verifyRazorpayPaymentSignature(created.orderId, paymentId, 'tampered_sig', testKeySecret),
    ).toBe(false);

    // Reject tampered signature
    const rejectedSig = await verifyAndConfirmRazorpayPayment({
      bookingId: 'bkg_paid_1',
      customerId: 'cust_1',
      razorpayOrderId: created.orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: 'bad_sig',
      orderAttestation: created.orderAttestation,
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: orderFetch,
    });
    expect(rejectedSig.verified).toBe(false);

    // Reject wrong customer
    const rejectedCustomer = await verifyAndConfirmRazorpayPayment({
      bookingId: 'bkg_paid_1',
      customerId: 'cust_attacker',
      razorpayOrderId: created.orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      orderAttestation: created.orderAttestation,
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: orderFetch,
    });
    expect(rejectedCustomer.verified).toBe(false);

    // Reject underpaid amount on gateway
    const underpaidFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          id: paymentId,
          order_id: created.orderId,
          status: 'captured',
          amount: 50000,
          currency: 'INR',
          method: 'upi',
        }),
        { status: 200 },
      );
    const rejectedUnderpaid = await verifyAndConfirmRazorpayPayment({
      bookingId: 'bkg_paid_1',
      customerId: 'cust_1',
      razorpayOrderId: created.orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      orderAttestation: created.orderAttestation,
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: underpaidFetch,
    });
    expect(rejectedUnderpaid.verified).toBe(false);

    // Approve captured payment matching full amount
    const capturedFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          id: paymentId,
          order_id: created.orderId,
          status: 'captured',
          amount: 112000,
          currency: 'INR',
          method: 'upi',
        }),
        { status: 200 },
      );
    const confirmed = await verifyAndConfirmRazorpayPayment({
      bookingId: 'bkg_paid_1',
      customerId: 'cust_1',
      razorpayOrderId: created.orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      orderAttestation: created.orderAttestation,
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: capturedFetch,
    });

    expect(confirmed.verified).toBe(true);
    expect(confirmed.paymentMethod).toBe('upi');
    expect(confirmed.receiptNumber).toContain('SRT-RCPT-');
    expect(confirmed.serverProof).toHaveLength(64);
  });

  it('validates Razorpay webhook HMAC signatures and deduplicates replay events', () => {
    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_wh_1', order_id: 'order_wh_1' } } },
      }),
      'utf8',
    );
    const validWebhookSig = crypto
      .createHmac('sha256', testWebhookSecret)
      .update(rawBody)
      .digest('hex');

    expect(verifyRazorpayWebhookSignature(rawBody, validWebhookSig, testWebhookSecret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(rawBody, 'invalid_hmac', testWebhookSecret)).toBe(false);

    expect(registerWebhookEventIfNew('evt_payment_captured_1')).toBe(true);
    expect(registerWebhookEventIfNew('evt_payment_captured_1')).toBe(false);
  });

  it('handles Razorpay refund API cleanly for both unconfigured and configured credentials', async () => {
    const prevId = process.env.RAZORPAY_KEY_ID;
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    try {
      const unconf = await createRazorpayRefundOnGateway({
        gatewayPaymentId: 'pay_123',
        amountInr: 899,
        reason: 'Duplicate payment',
      });
      expect(unconf.configured).toBe(false);
    } finally {
      if (prevId !== undefined) process.env.RAZORPAY_KEY_ID = prevId;
      if (prevSecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevSecret;
    }

    const mockRefundFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ id: 'rfnd_rzp_001', status: 'processed' }), { status: 200 });

    const ok = await createRazorpayRefundOnGateway({
      gatewayPaymentId: 'pay_123',
      amountInr: 899,
      reason: 'Customer requested cancellation refund',
      credentials: { keyId: testKeyId, keySecret: testKeySecret },
      fetchFn: mockRefundFetch,
    });
    expect(ok.configured).toBe(true);
    if (ok.configured) {
      expect(ok.gatewayRefundId).toBe('rfnd_rzp_001');
    }
  });

  it('aggregates IST daily, weekly, monthly, available, pending, and settled driver earnings', () => {
    const nowMs = Date.UTC(2026, 11, 11, 8, 0, 0); // 13:30 IST on Dec 11, 2026
    const twoDaysAgoMs = nowMs - 2 * 24 * 60 * 60 * 1000;
    const twentyDaysAgoMs = nowMs - 20 * 24 * 60 * 60 * 1000;

    const earnings: DriverEarningRecord[] = [
      {
        earningId: 'earn_1',
        driverId: 'drv_1',
        bookingId: 'bkg_1',
        bookingReference: 'SRT-1',
        grossFare: 1000,
        rideSubtotalInr: 880,
        platformCommission: 160,
        deductions: 0,
        netEarnings: 720,
        earningStatus: 'available',
        earnedAtMs: nowMs - 30 * 60_000,
        createdAt: '',
        updatedAt: '',
      },
      {
        earningId: 'earn_2',
        driverId: 'drv_1',
        bookingId: 'bkg_2',
        bookingReference: 'SRT-2',
        grossFare: 1200,
        rideSubtotalInr: 1050,
        platformCommission: 190,
        deductions: 0,
        netEarnings: 860,
        earningStatus: 'available',
        earnedAtMs: twoDaysAgoMs,
        createdAt: '',
        updatedAt: '',
      },
      {
        earningId: 'earn_3',
        driverId: 'drv_1',
        bookingId: 'bkg_3',
        bookingReference: 'SRT-3',
        grossFare: 2000,
        rideSubtotalInr: 1750,
        platformCommission: 315,
        deductions: 0,
        netEarnings: 1435,
        earningStatus: 'paid_out',
        payoutId: 'payo_done',
        earnedAtMs: twentyDaysAgoMs,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const payouts: PayoutRecord[] = [
      {
        payoutId: 'payo_pending',
        driverId: 'drv_1',
        driverName: 'Ramesh',
        amount: 720,
        payoutMethod: 'upi',
        accountHint: 'ramesh@okicici',
        payoutStatus: 'requested',
        earningIds: ['earn_1'],
        createdAt: '',
        updatedAt: '',
      },
      {
        payoutId: 'payo_done',
        driverId: 'drv_1',
        driverName: 'Ramesh',
        amount: 1435,
        payoutMethod: 'bank_transfer',
        accountHint: 'HDFC 4821',
        payoutStatus: 'processed',
        transactionReference: 'UTR123456',
        earningIds: ['earn_3'],
        createdAt: '',
        updatedAt: '',
      },
    ];

    const agg = computeDriverEarningsAggregate(earnings, payouts, nowMs);
    expect(agg.todayNetInr).toBe(720);
    expect(agg.weeklyNetInr).toBe(720 + 860);
    expect(agg.monthlyNetInr).toBe(720 + 860);
    expect(agg.grossTotalInr).toBe(4200);
    expect(agg.netTotalInr).toBe(3015);
    expect(agg.pendingPayoutInr).toBe(720);
    expect(agg.settledPayoutInr).toBe(1435);
    expect(agg.availableForPayoutInr).toBe(860);
  });

  it('enforces Phase 6 payment and refund booking state machine transitions', () => {
    expect(
      validateBookingTransition({
        from: 'completed',
        to: 'payment_pending',
        actorRole: 'customer',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'payment_pending',
        to: 'payment_completed',
        actorRole: 'customer',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'payment_completed',
        to: 'refund_pending',
        actorRole: 'customer',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'refund_pending',
        to: 'refunded',
        actorRole: 'admin',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'completed',
        to: 'cancelled',
        actorRole: 'customer',
      }).allowed,
    ).toBe(false);

    expect(
      validateBookingTransition({
        from: 'refunded',
        to: 'payment_completed',
        actorRole: 'admin',
      }).allowed,
    ).toBe(false);
  });
});
