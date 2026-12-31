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

interface ServerOtpState {
  ownerUid: string;
  challengeSignature: string;
  expiresAtMs: number;
  attempts: number;
  used: boolean;
}

const serverOtpRegistry = new Map<string, ServerOtpState>();
const MAX_OTP_REGISTRY_ENTRIES = 5000;

function pruneServerOtpRegistry(nowMs = Date.now()): void {
  for (const [key, state] of serverOtpRegistry.entries()) {
    if (nowMs > state.expiresAtMs + 60_000) {
      serverOtpRegistry.delete(key);
    }
  }
  if (serverOtpRegistry.size > MAX_OTP_REGISTRY_ENTRIES) {
    const overflow = serverOtpRegistry.size - MAX_OTP_REGISTRY_ENTRIES;
    let removed = 0;
    for (const key of serverOtpRegistry.keys()) {
      serverOtpRegistry.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

export function registerServerOtpChallenge(
  bookingId: string,
  ownerUid: string,
  challenge: GeneratedOtpChallenge,
  nowMs = Date.now(),
): void {
  pruneServerOtpRegistry(nowMs);
  serverOtpRegistry.set(bookingId, {
    ownerUid,
    challengeSignature: challenge.otpChallengeSignature,
    expiresAtMs: challenge.otpExpiresAtMs,
    attempts: 0,
    used: false,
  });
}

export function clearServerOtpRegistryForTests(): void {
  serverOtpRegistry.clear();
}

export function verifyTripOtpChallengeWithRegistry(
  input: VerifyOtpInput,
  overrideSecret?: string,
  nowMs = Date.now(),
): VerifyOtpResult {
  const tracked = serverOtpRegistry.get(input.bookingId);
  if (tracked) {
    if (tracked.used) {
      return {
        verified: false,
        reason: 'This Pickup OTP has already been used to start the trip.',
        lockIncrement: false,
      };
    }
    if (tracked.attempts >= MAX_PICKUP_OTP_ATTEMPTS) {
      return {
        verified: false,
        reason: 'Maximum OTP attempts reached. Customer must regenerate a new Pickup OTP.',
        lockIncrement: false,
        remainingAttempts: 0,
      };
    }
    if (tracked.challengeSignature !== input.otpChallengeSignature) {
      return {
        verified: false,
        reason: 'This OTP challenge has been superseded by a newer OTP.',
        lockIncrement: false,
      };
    }
  }

  const effectiveAttempts = tracked ? Math.max(input.otpAttempts, tracked.attempts) : input.otpAttempts;
  const result = verifyTripOtpChallenge(
    {
      ...input,
      otpAttempts: effectiveAttempts,
      otpVerified: Boolean(input.otpVerified || tracked?.used),
    },
    overrideSecret,
    nowMs,
  );

  if (tracked) {
    if (result.verified) {
      tracked.used = true;
    } else if (result.lockIncrement) {
      tracked.attempts = effectiveAttempts + 1;
    }
  }
  return result;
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
    breakdown.baseFareInr +
    breakdown.extraHoursChargeInr +
    breakdown.nightSurchargeInr +
    (breakdown.surgeSurchargeInr ?? 0);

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
  driverFirstName: string;
  pickupArea: string;
  destinationArea?: string;
  bookingStatus: string;
  etaMinutes?: number;
  issuedAtMs: number;
  expMs: number;
}

export interface CreateTripShareInput {
  bookingId: string;
  bookingReference: string;
  city: string;
  vehicleSummary: string;
  driverName?: string;
  driverFirstName?: string;
  pickupArea?: string;
  pickupAddress?: string;
  destinationArea?: string;
  destinationAddress?: string;
  bookingStatus: string;
  etaMinutes?: number;
}

function toFirstName(raw?: string): string {
  const first = (raw || '').trim().split(/\s+/)[0] || '';
  return first.slice(0, 40) || 'Chauffeur';
}

function toSafeZone(explicitArea?: string, rawAddress?: string, fallback = 'Hyderabad'): string {
  const cleanArea = (explicitArea || '').trim();
  if (cleanArea) return cleanArea.slice(0, 64);
  const cleaned = (rawAddress || '').trim();
  if (!cleaned) return fallback;
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^\d{6}$/.test(p));
  if (parts.length >= 2) {
    return parts[parts.length - 1]!.slice(0, 64);
  }
  const stripped = cleaned
    .replace(/\b(plot|flat|house|road|rd|no|tower|block|floor)\b\.?\s*[a-z0-9/-]*/gi, '')
    .replace(/\d+/g, '')
    .trim();
  return stripped.length >= 3 ? stripped.slice(0, 48) : fallback;
}

export function createTripShareToken(
  payload: CreateTripShareInput,
  overrideSecret?: string,
  nowMs = Date.now(),
): { token: string; payload: SafeTripSharePayload } {
  const secret = getSigningSecret(overrideSecret);
  const city = payload.city || 'Hyderabad';
  const fullPayload: SafeTripSharePayload = {
    bookingId: payload.bookingId,
    bookingReference: payload.bookingReference,
    city,
    vehicleSummary: payload.vehicleSummary,
    driverFirstName: toFirstName(payload.driverFirstName || payload.driverName),
    pickupArea: toSafeZone(payload.pickupArea, payload.pickupAddress, city),
    ...(payload.destinationArea || payload.destinationAddress
      ? { destinationArea: toSafeZone(payload.destinationArea, payload.destinationAddress, city) }
      : {}),
    bookingStatus: payload.bookingStatus,
    ...(payload.etaMinutes !== undefined ? { etaMinutes: payload.etaMinutes } : {}),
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
    const raw = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof raw.bookingId !== 'string' || typeof raw.bookingReference !== 'string' || typeof raw.expMs !== 'number') {
      return { valid: false, reason: 'Incomplete trip share payload.' };
    }
    if (nowMs > raw.expMs) {
      return { valid: false, reason: 'This trip share link has expired (valid for 24 hours).' };
    }
    const city = typeof raw.city === 'string' && raw.city.trim() ? raw.city.trim() : 'Hyderabad';
    const sanitized: SafeTripSharePayload = {
      bookingId: raw.bookingId,
      bookingReference: raw.bookingReference,
      city,
      vehicleSummary: typeof raw.vehicleSummary === 'string' ? raw.vehicleSummary : 'Personal Vehicle',
      driverFirstName: toFirstName(
        typeof raw.driverFirstName === 'string'
          ? raw.driverFirstName
          : typeof raw.driverName === 'string'
            ? raw.driverName
            : undefined,
      ),
      pickupArea: toSafeZone(
        typeof raw.pickupArea === 'string' ? raw.pickupArea : undefined,
        typeof raw.pickupAddress === 'string' ? raw.pickupAddress : undefined,
        city,
      ),
      ...(typeof raw.destinationArea === 'string' || typeof raw.destinationAddress === 'string'
        ? {
            destinationArea: toSafeZone(
              typeof raw.destinationArea === 'string' ? raw.destinationArea : undefined,
              typeof raw.destinationAddress === 'string' ? raw.destinationAddress : undefined,
              city,
            ),
          }
        : {}),
      bookingStatus: typeof raw.bookingStatus === 'string' ? raw.bookingStatus : 'active',
      ...(typeof raw.etaMinutes === 'number' ? { etaMinutes: raw.etaMinutes } : {}),
      issuedAtMs: typeof raw.issuedAtMs === 'number' ? raw.issuedAtMs : raw.expMs - TRIP_SHARE_TTL_MS,
      expMs: raw.expMs,
    };
    return { valid: true, payload: sanitized };
  } catch {
    return { valid: false, reason: 'Unable to decode trip share payload.' };
  }
}
