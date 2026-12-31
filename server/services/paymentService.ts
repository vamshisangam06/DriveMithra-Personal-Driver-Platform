import crypto from 'crypto';
import type {
  BookingCategory,
  DriverEarningRecord,
  PaymentMethodType,
  PayoutRecord,
  PricingRule,
} from '../../src/types/domain.ts';
import { calculateFareEstimate } from './pricingEngine.ts';

const FALLBACK_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');
const ORDER_ATTESTATION_TTL_MS = 60 * 60_000;
const processedWebhookKeys = new Map<string, number>();

function getPaymentSigningSecret(overrideSecret?: string): string {
  return (
    overrideSecret ||
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.SESSION_SECRET ||
    FALLBACK_PAYMENT_SECRET
  );
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface RazorpayConfigStatus {
  configured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  webhookConfigured: boolean;
  keyIdPreview?: string;
}

export function getRazorpayConfigStatus(
  overrideKeyId?: string,
  overrideKeySecret?: string,
  overrideWebhookSecret?: string,
): RazorpayConfigStatus {
  const keyId = (overrideKeyId ?? process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (overrideKeySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  const webhookSecret = (overrideWebhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();

  if (!keyId || !keySecret) {
    return {
      configured: false,
      mode: 'unconfigured',
      webhookConfigured: Boolean(webhookSecret),
    };
  }

  return {
    configured: true,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
    webhookConfigured: Boolean(webhookSecret),
    keyIdPreview: `${keyId.slice(0, 12)}...`,
  };
}

export interface OrderAttestationPayload {
  bookingId: string;
  bookingReference: string;
  customerId: string;
  driverId: string;
  orderId: string;
  amountInr: number;
  amountPaise: number;
  rideSubtotalInr: number;
  platformFeeInr: number;
  gstInr: number;
  platformCommissionInr: number;
  driverNetEarningsInr: number;
  issuedAtMs: number;
  expMs: number;
}

export function createOrderAttestation(
  payload: Omit<OrderAttestationPayload, 'issuedAtMs' | 'expMs'>,
  overrideSecret?: string,
  nowMs = Date.now(),
): string {
  const secret = getPaymentSigningSecret(overrideSecret);
  const full: OrderAttestationPayload = {
    ...payload,
    issuedAtMs: nowMs,
    expMs: nowMs + ORDER_ATTESTATION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`rzp_order_att:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOrderAttestation(
  token: string,
  overrideSecret?: string,
  nowMs = Date.now(),
): { valid: boolean; payload?: OrderAttestationPayload; reason?: string } {
  const secret = getPaymentSigningSecret(overrideSecret);
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'Malformed order attestation token.' };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`rzp_order_att:${encoded}`)
    .digest('base64url');

  if (!timingSafeEqualStr(sig, expectedSig)) {
    return { valid: false, reason: 'Order attestation signature mismatch.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as OrderAttestationPayload;
    if (!parsed.bookingId || !parsed.orderId || !parsed.expMs) {
      return { valid: false, reason: 'Incomplete order attestation.' };
    }
    if (nowMs > parsed.expMs) {
      return { valid: false, reason: 'Payment order session expired. Please initiate checkout again.' };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'Invalid order attestation payload.' };
  }
}

export function computeServerTripAccounting(input: {
  bookingType: BookingCategory;
  billableHours: number;
  pickupHour24?: number;
  ruleOverride?: Partial<PricingRule>;
}) {
  const breakdown = calculateFareEstimate({
    bookingType: input.bookingType,
    durationHours: input.billableHours,
    pickupHour24: input.pickupHour24,
    ruleOverride: input.ruleOverride,
  });

  const rideSubtotalInr =
    breakdown.baseFareInr +
    breakdown.extraHoursChargeInr +
    breakdown.nightSurchargeInr +
    (breakdown.surgeSurchargeInr ?? 0);

  return {
    rideSubtotalInr,
    platformFeeInr: breakdown.platformFeeInr,
    gstInr: breakdown.gstInr,
    grossFareInr: breakdown.totalEstimatedFareInr,
    platformCommissionInr: breakdown.platformCommissionInr,
    driverNetEarningsInr: breakdown.driverEstimatedEarningsInr,
    platformTotalRevenueInr: breakdown.platformFeeInr + breakdown.platformCommissionInr,
    breakdown,
  };
}

export async function createRazorpayOrderOnGateway(input: {
  bookingId: string;
  bookingReference: string;
  customerId: string;
  driverId: string;
  bookingType: BookingCategory;
  billableHours: number;
  pickupHour24?: number;
  overrideTotalInr?: number;
  ruleOverride?: Partial<PricingRule>;
  credentials?: { keyId?: string; keySecret?: string };
  fetchFn?: typeof fetch;
}): Promise<
  | {
      configured: true;
      mode: 'test' | 'live';
      keyId: string;
      orderId: string;
      amountInr: number;
      amountPaise: number;
      currency: 'INR';
      receipt: string;
      accounting: ReturnType<typeof computeServerTripAccounting>;
      orderAttestation: string;
    }
  | {
      configured: false;
      code: 'RAZORPAY_NOT_CONFIGURED';
      message: string;
      accounting: ReturnType<typeof computeServerTripAccounting>;
    }
> {
  const accounting = computeServerTripAccounting({
    bookingType: input.bookingType,
    billableHours: input.billableHours,
    pickupHour24: input.pickupHour24,
    ruleOverride: input.ruleOverride,
  });

  const amountInr =
    typeof input.overrideTotalInr === 'number' && input.overrideTotalInr > 0
      ? Math.round(input.overrideTotalInr)
      : accounting.grossFareInr;
  const amountPaise = Math.max(100, Math.round(amountInr * 100));

  const keyId = (input.credentials?.keyId ?? process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (input.credentials?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '').trim();

  if (!keyId || !keySecret) {
    return {
      configured: false,
      code: 'RAZORPAY_NOT_CONFIGURED',
      message:
        'Razorpay Test API credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server. Add them to Secrets to enable UPI, Card, and Netbanking checkout.',
      accounting,
    };
  }

  const doFetch = input.fetchFn ?? fetch;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const receipt = `${input.bookingReference}_${Date.now()}`.slice(0, 40);

  const response = await doFetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        bookingId: input.bookingId,
        bookingReference: input.bookingReference,
        customerId: input.customerId,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(
      `Razorpay order creation failed (${response.status}): ${errBody.slice(0, 200) || 'Gateway error'}`,
    );
  }

  const orderJson = (await response.json()) as { id?: string; amount?: number; currency?: string };
  if (!orderJson.id) {
    throw new Error('Razorpay API did not return an order ID.');
  }

  const orderAttestation = createOrderAttestation(
    {
      bookingId: input.bookingId,
      bookingReference: input.bookingReference,
      customerId: input.customerId,
      driverId: input.driverId,
      orderId: orderJson.id,
      amountInr,
      amountPaise,
      rideSubtotalInr: accounting.rideSubtotalInr,
      platformFeeInr: accounting.platformFeeInr,
      gstInr: accounting.gstInr,
      platformCommissionInr: accounting.platformCommissionInr,
      driverNetEarningsInr: accounting.driverNetEarningsInr,
    },
    keySecret,
  );

  return {
    configured: true,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
    keyId,
    orderId: orderJson.id,
    amountInr,
    amountPaise,
    currency: 'INR',
    receipt,
    accounting,
    orderAttestation,
  };
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  overrideKeySecret?: string,
): boolean {
  const keySecret = (overrideKeySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  if (!keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeEqualStr(expected, signature.trim());
}

export function createServerPaymentProof(
  input: {
    bookingId: string;
    customerId: string;
    gatewayOrderId: string;
    gatewayPaymentId: string;
    amountInr: number;
  },
  overrideSecret?: string,
): string {
  const secret = getPaymentSigningSecret(overrideSecret);
  return crypto
    .createHmac('sha256', secret)
    .update(
      `paid:${input.bookingId}:${input.customerId}:${input.gatewayOrderId}:${input.gatewayPaymentId}:${input.amountInr}`,
    )
    .digest('hex');
}

export async function verifyAndConfirmRazorpayPayment(input: {
  bookingId: string;
  customerId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  orderAttestation: string;
  credentials?: { keyId?: string; keySecret?: string };
  fetchFn?: typeof fetch;
  nowMs?: number;
}): Promise<{
  verified: boolean;
  reason?: string;
  receiptNumber?: string;
  paymentMethod?: PaymentMethodType;
  gatewayStatus?: 'captured' | 'authorized';
  serverProof?: string;
  attestation?: OrderAttestationPayload;
}> {
  const keyId = (input.credentials?.keyId ?? process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (input.credentials?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '').trim();

  if (!keyId || !keySecret) {
    return {
      verified: false,
      reason: 'Razorpay credentials are not configured on the server.',
    };
  }

  const attCheck = verifyOrderAttestation(input.orderAttestation, keySecret, input.nowMs);
  if (!attCheck.valid || !attCheck.payload) {
    return { verified: false, reason: attCheck.reason || 'Invalid order attestation.' };
  }
  const att = attCheck.payload;

  if (att.bookingId !== input.bookingId || att.customerId !== input.customerId) {
    return { verified: false, reason: 'Payment order does not belong to this booking or customer.' };
  }
  if (att.orderId !== input.razorpayOrderId) {
    return { verified: false, reason: 'Razorpay order ID does not match the signed booking order.' };
  }

  const sigValid = verifyRazorpayPaymentSignature(
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature,
    keySecret,
  );
  if (!sigValid) {
    return { verified: false, reason: 'Razorpay payment signature verification failed.' };
  }

  const doFetch = input.fetchFn ?? fetch;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const paymentRes = await doFetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.razorpayPaymentId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
    },
  );

  if (!paymentRes.ok) {
    return {
      verified: false,
      reason: `Unable to verify payment status with Razorpay (${paymentRes.status}).`,
    };
  }

  const gwPayment = (await paymentRes.json()) as {
    id?: string;
    order_id?: string;
    status?: string;
    amount?: number;
    currency?: string;
    method?: string;
  };

  if (gwPayment.order_id && gwPayment.order_id !== input.razorpayOrderId) {
    return { verified: false, reason: 'Gateway payment order mismatch.' };
  }
  if (gwPayment.currency && gwPayment.currency !== 'INR') {
    return { verified: false, reason: 'Unexpected payment currency.' };
  }
  if (typeof gwPayment.amount === 'number' && gwPayment.amount < att.amountPaise) {
    return { verified: false, reason: 'Gateway captured amount is less than trip fare.' };
  }
  if (gwPayment.status !== 'captured' && gwPayment.status !== 'authorized') {
    return {
      verified: false,
      reason: `Payment is in "${gwPayment.status || 'unknown'}" state and cannot be marked paid.`,
    };
  }

  const methodMap: Record<string, PaymentMethodType> = {
    upi: 'upi',
    card: 'card',
    netbanking: 'netbanking',
    wallet: 'wallet',
  };
  const paymentMethod: PaymentMethodType =
    (gwPayment.method && methodMap[gwPayment.method.toLowerCase()]) || 'other';

  const receiptNumber = `SRT-RCPT-${att.bookingReference.replace(/[^A-Z0-9]/gi, '')}-${input.razorpayPaymentId.slice(-6).toUpperCase()}`;
  const serverProof = createServerPaymentProof(
    {
      bookingId: input.bookingId,
      customerId: input.customerId,
      gatewayOrderId: input.razorpayOrderId,
      gatewayPaymentId: input.razorpayPaymentId,
      amountInr: att.amountInr,
    },
    keySecret,
  );

  return {
    verified: true,
    receiptNumber,
    paymentMethod,
    gatewayStatus: gwPayment.status,
    serverProof,
    attestation: att,
  };
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string,
  overrideWebhookSecret?: string,
): boolean {
  const secret = (overrideWebhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqualStr(expected, signatureHeader.trim());
}

export interface WebhookTelemetryEntry {
  event: string;
  status: string;
  duplicate: boolean;
  receivedAt: string;
}

const recentWebhookEvents: WebhookTelemetryEntry[] = [];
let totalWebhooksReceived = 0;
let totalWebhookDuplicates = 0;

export function recordWebhookTelemetry(entry: WebhookTelemetryEntry): void {
  totalWebhooksReceived += 1;
  if (entry.duplicate) totalWebhookDuplicates += 1;
  recentWebhookEvents.unshift(entry);
  if (recentWebhookEvents.length > 25) {
    recentWebhookEvents.pop();
  }
}

export function getWebhookTelemetrySummary() {
  return {
    totalReceived: totalWebhooksReceived,
    duplicateCount: totalWebhookDuplicates,
    dedupeCacheSize: processedWebhookKeys.size,
    lastEventAt: recentWebhookEvents[0]?.receivedAt ?? null,
    recentEvents: [...recentWebhookEvents],
  };
}

export function registerWebhookEventIfNew(eventKey: string, nowMs = Date.now()): boolean {
  if (!eventKey) return false;
  if (processedWebhookKeys.has(eventKey)) {
    return false;
  }
  processedWebhookKeys.set(eventKey, nowMs);
  if (processedWebhookKeys.size > 5000) {
    const oldestKey = processedWebhookKeys.keys().next().value;
    if (oldestKey) processedWebhookKeys.delete(oldestKey);
  }
  return true;
}

export function clearWebhookDedupeCacheForTests(): void {
  processedWebhookKeys.clear();
  recentWebhookEvents.length = 0;
  totalWebhooksReceived = 0;
  totalWebhookDuplicates = 0;
}

export async function createRazorpayRefundOnGateway(input: {
  gatewayPaymentId: string;
  amountInr: number;
  reason: string;
  credentials?: { keyId?: string; keySecret?: string };
  fetchFn?: typeof fetch;
}): Promise<
  | { configured: true; gatewayRefundId: string; status: string; amountInr: number }
  | { configured: false; code: 'RAZORPAY_NOT_CONFIGURED'; message: string }
> {
  const keyId = (input.credentials?.keyId ?? process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (input.credentials?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '').trim();

  if (!keyId || !keySecret) {
    return {
      configured: false,
      code: 'RAZORPAY_NOT_CONFIGURED',
      message:
        'Razorpay Test API credentials are not configured on the server. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to Secrets to issue gateway refunds.',
    };
  }

  const doFetch = input.fetchFn ?? fetch;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const amountPaise = Math.max(100, Math.round(input.amountInr * 100));

  const res = await doFetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.gatewayPaymentId)}/refund`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        notes: {
          reason: input.reason.slice(0, 200),
        },
      }),
    },
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Razorpay refund failed (${res.status}): ${txt.slice(0, 200) || 'Gateway error'}`);
  }

  const json = (await res.json()) as { id?: string; status?: string };
  if (!json.id) {
    throw new Error('Razorpay refund API did not return a refund ID.');
  }

  return {
    configured: true,
    gatewayRefundId: json.id,
    status: json.status || 'processed',
    amountInr: input.amountInr,
  };
}

export interface DriverEarningsAggregate {
  todayNetInr: number;
  weeklyNetInr: number;
  monthlyNetInr: number;
  grossTotalInr: number;
  commissionTotalInr: number;
  deductionsTotalInr: number;
  netTotalInr: number;
  availableForPayoutInr: number;
  pendingPayoutInr: number;
  settledPayoutInr: number;
}

export function computeDriverEarningsAggregate(
  earnings: DriverEarningRecord[],
  payouts: PayoutRecord[],
  nowMs = Date.now(),
): DriverEarningsAggregate {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(nowMs + istOffsetMs);
  const startOfIstTodayMs =
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) - istOffsetMs;
  const startOfWeekMs = startOfIstTodayMs - 6 * 24 * 60 * 60 * 1000;
  const startOfMonthMs =
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), 1) - istOffsetMs;

  let todayNetInr = 0;
  let weeklyNetInr = 0;
  let monthlyNetInr = 0;
  let grossTotalInr = 0;
  let commissionTotalInr = 0;
  let deductionsTotalInr = 0;
  let netTotalInr = 0;
  let availableEarningsInr = 0;

  for (const e of earnings) {
    grossTotalInr += e.grossFare || 0;
    commissionTotalInr += e.platformCommission || 0;
    deductionsTotalInr += e.deductions || 0;
    netTotalInr += e.netEarnings || 0;

    if (e.earningStatus === 'available') {
      availableEarningsInr += e.netEarnings || 0;
    }

    const earnedMs =
      typeof e.earnedAtMs === 'number'
        ? e.earnedAtMs
        : typeof e.createdAt === 'string'
          ? Date.parse(e.createdAt)
          : 0;

    if (earnedMs >= startOfIstTodayMs) todayNetInr += e.netEarnings || 0;
    if (earnedMs >= startOfWeekMs) weeklyNetInr += e.netEarnings || 0;
    if (earnedMs >= startOfMonthMs) monthlyNetInr += e.netEarnings || 0;
  }

  let pendingPayoutInr = 0;
  let settledPayoutInr = 0;
  for (const p of payouts) {
    if (p.payoutStatus === 'requested' || p.payoutStatus === 'approved') {
      pendingPayoutInr += p.amount || 0;
    } else if (p.payoutStatus === 'processed') {
      settledPayoutInr += p.amount || 0;
    }
  }

  const availableForPayoutInr = Math.max(0, availableEarningsInr - pendingPayoutInr);

  return {
    todayNetInr,
    weeklyNetInr,
    monthlyNetInr,
    grossTotalInr,
    commissionTotalInr,
    deductionsTotalInr,
    netTotalInr,
    availableForPayoutInr,
    pendingPayoutInr,
    settledPayoutInr,
  };
}
