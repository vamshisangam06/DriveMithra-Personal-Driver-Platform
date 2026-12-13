import crypto from 'crypto';
import type { BookingCategory, FareEstimateBreakdown, PricingRule } from '../../src/types/domain.ts';
import { calculateFareEstimate } from './pricingEngine.ts';

const FALLBACK_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
export const MAX_PICKUP_OTP_ATTEMPTS = 5;
export const PICKUP_OTP_TTL_MS = 30 * 60_000;
export const TRIP_SHARE_TTL_MS = 24 * 60 * 60_000;

function getSigningSecret(overrideSecret?: string): string {
  return (
    overrideSecret ||
    process.env.TRIP_OTP_SECRET ||
    process.env.SESSION_SECRET ||
    FALLBACK_SIGNING_SECRET
  );
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export interface GeneratedOtpChallenge {
  otp: string;
  pickupOtpHash: string;
  otpSalt: string;
  otpExpiresAtMs: number;
  otpChallengeSignature: string;
}

export function generateTripOtpChallenge(
  bookingId: string,
  overrideSecret?: string,
  nowMs = Date.now(),
): GeneratedOtpChallenge {
  const secret = getSigningSecret(overrideSecret);
  const otp = String(crypto.randomInt(1000, 10000));
  const otpSalt = crypto.randomBytes(16).toString('hex');
  const otpExpiresAtMs = nowMs + PICKUP_OTP_TTL_MS;

  const pickupOtpHash = crypto
    .createHmac('sha256', secret)
    .update(`${bookingId}:${otpSalt}:${otp}`)
    .digest('hex');

  const otpChallengeSignature = crypto
    .createHmac('sha256', secret)
    .update(`challenge:${bookingId}:${pickupOtpHash}:${otpSalt}:${otpExpiresAtMs}`)
    .digest('hex');

  return {
    otp,
    pickupOtpHash,
    otpSalt,
    otpExpiresAtMs,
    otpChallengeSignature,
  };
}

export interface VerifyOtpInput {
  bookingId: string;
  enteredOtp: string;
  pickupOtpHash: string;
  otpSalt: string;
  otpExpiresAtMs: number;
  otpChallengeSignature: string;
  otpAttempts: number;
  otpVerified: boolean;
}

export interface VerifyOtpResult {
  verified: boolean;
  reason?: string;
  lockIncrement: boolean;
  nextAttempts?: number;
  remainingAttempts?: number;
}

export function verifyTripOtpChallenge(
  input: VerifyOtpInput,
  overrideSecret?: string,
  nowMs = Date.now(),
): VerifyOtpResult {
  const secret = getSigningSecret(overrideSecret);

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(
      `challenge:${input.bookingId}:${input.pickupOtpHash}:${input.otpSalt}:${input.otpExpiresAtMs}`,
    )
    .digest('hex');

  if (!timingSafeEqualHex(input.otpChallengeSignature, expectedSignature)) {
    return {
      verified: false,
      reason: 'OTP challenge integrity check failed. Ask customer to generate a fresh Pickup OTP.',
      lockIncrement: false,
    };
  }

  if (input.otpVerified) {
    return {
      verified: false,
      reason: 'This Pickup OTP has already been used to start the trip.',
      lockIncrement: false,
    };
  }

  if (input.otpAttempts >= MAX_PICKUP_OTP_ATTEMPTS) {
    return {
      verified: false,
      reason: 'Maximum OTP attempts reached. Customer must regenerate a new Pickup OTP.',
      lockIncrement: false,
      remainingAttempts: 0,
    };
  }

  if (nowMs > input.otpExpiresAtMs) {
    return {
      verified: false,
      reason: 'Pickup OTP expired. Ask the customer to tap Regenerate OTP.',
      lockIncrement: false,
    };
  }

  const cleanedOtp = input.enteredOtp.trim();
  if (!/^\d{4,6}$/.test(cleanedOtp)) {
    return {
      verified: false,
      reason: 'Enter the 4-digit Pickup OTP shown on the customer screen.',
      lockIncrement: false,
    };
  }

  const candidateHash = crypto
    .createHmac('sha256', secret)
    .update(`${input.bookingId}:${input.otpSalt}:${cleanedOtp}`)
    .digest('hex');

  if (!timingSafeEqualHex(candidateHash, input.pickupOtpHash)) {
    const nextAttempts = input.otpAttempts + 1;
    const remainingAttempts = Math.max(0, MAX_PICKUP_OTP_ATTEMPTS - nextAttempts);
    return {
      verified: false,
      reason:
        remainingAttempts > 0
          ? `Incorrect Pickup OTP. ${remainingAttempts} attempt(s) remaining.`
          : 'Incorrect Pickup OTP. Maximum attempts reached — customer must regenerate OTP.',
      lockIncrement: true,
      nextAttempts,
      remainingAttempts,
    };
  }

  return {
    verified: true,
    lockIncrement: false,
    remainingAttempts: MAX_PICKUP_OTP_ATTEMPTS - input.otpAttempts,
  };
}

export interface TripCompletionInput {
  bookingType: BookingCategory;
  estimatedDurationHours: number;
  startedAtMs: number;
  completedAtMs: number;
  pickupHour24?: number;
  ruleOverride?: Partial<PricingRule>;
}

export interface TripCompletionSummary {
  actualDurationMinutes: number;
  billableHours: number;
  rideSubtotalInr: number;
  platformFeeInr: number;
  gstInr: number;
  finalFareInr: number;
  driverNetEarningsInr: number;
  platformCommissionInr: number;
  breakdown: FareEstimateBreakdown;
}

export function calculateTripCompletionFare(input: TripCompletionInput): TripCompletionSummary {
  const safeCompletedMs = Math.max(input.startedAtMs + 60_000, input.completedAtMs);
  const actualDurationMinutes = Math.max(
    1,
    Math.round((safeCompletedMs - input.startedAtMs) / 60_000),
  );
  const actualHoursCeil = Math.max(1, Math.ceil(actualDurationMinutes / 60));
  const billableHours = Math.max(
    1,
    Math.min(24, Math.max(Math.round(input.estimatedDurationHours), actualHoursCeil)),
  );

  const breakdown = calculateFareEstimate({
    bookingType: input.bookingType,
    durationHours: billableHours,
    pickupHour24: input.pickupHour24,
    ruleOverride: input.ruleOverride,
  });

  const rideSubtotalInr =
    breakdown.baseFareInr + breakdown.extraHoursChargeInr + breakdown.nightSurchargeInr;

  return {
    actualDurationMinutes,
    billableHours,
    rideSubtotalInr,
    platformFeeInr: breakdown.platformFeeInr,
    gstInr: breakdown.gstInr,
    finalFareInr: breakdown.totalEstimatedFareInr,
    driverNetEarningsInr: breakdown.driverEstimatedEarningsInr,
    platformCommissionInr: breakdown.platformCommissionInr,
    breakdown,
  };
}

export interface SafeTripSharePayload {
  bookingId: string;
  bookingReference: string;
  city: string;
  vehicleSummary: string;
  driverName: string;
  pickupAddress: string;
  destinationAddress?: string;
  bookingStatus: string;
  etaMinutes?: number;
  sharedByName?: string;
  issuedAtMs: number;
  expMs: number;
}

export function createTripShareToken(
  payload: Omit<SafeTripSharePayload, 'issuedAtMs' | 'expMs'>,
  overrideSecret?: string,
  nowMs = Date.now(),
): { token: string; payload: SafeTripSharePayload } {
  const secret = getSigningSecret(overrideSecret);
  const fullPayload: SafeTripSharePayload = {
    bookingId: payload.bookingId,
    bookingReference: payload.bookingReference,
    city: payload.city,
    vehicleSummary: payload.vehicleSummary,
    driverName: payload.driverName,
    pickupAddress: payload.pickupAddress,
    ...(payload.destinationAddress ? { destinationAddress: payload.destinationAddress } : {}),
    bookingStatus: payload.bookingStatus,
    ...(payload.etaMinutes !== undefined ? { etaMinutes: payload.etaMinutes } : {}),
    ...(payload.sharedByName ? { sharedByName: payload.sharedByName } : {}),
    issuedAtMs: nowMs,
    expMs: nowMs + TRIP_SHARE_TTL_MS,
  };

  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`share:${encoded}`).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    payload: fullPayload,
  };
}

export function verifyTripShareToken(
  token: string,
  overrideSecret?: string,
  nowMs = Date.now(),
): { valid: boolean; payload?: SafeTripSharePayload; reason?: string } {
  const secret = getSigningSecret(overrideSecret);
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'Malformed trip share link.' };
  }

  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`share:${encoded}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid or tampered trip share link.' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SafeTripSharePayload;
    if (!parsed.bookingId || !parsed.bookingReference || !parsed.expMs) {
      return { valid: false, reason: 'Incomplete trip share payload.' };
    }
    if (nowMs > parsed.expMs) {
      return { valid: false, reason: 'This trip share link has expired (valid for 24 hours).' };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'Unable to decode trip share payload.' };
  }
}
