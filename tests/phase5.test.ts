import { describe, expect, it } from 'vitest';
import {
  calculateTripCompletionFare,
  createTripShareToken,
  generateTripOtpChallenge,
  MAX_PICKUP_OTP_ATTEMPTS,
  PICKUP_OTP_TTL_MS,
  TRIP_SHARE_TTL_MS,
  verifyTripOtpChallenge,
  verifyTripShareToken,
} from '../server/services/tripSafetyService';
import { validateBookingTransition } from '../server/services/stateMachine';

const TEST_SECRET = 'phase5-unit-test-hmac-secret-hyderabad';

describe('Phase 5 — Pickup OTP Security & Verification', () => {
  it('generates a 4-digit OTP challenge and verifies valid OTP without plaintext hash leakage', () => {
    const now = 1_750_000_000_000;
    const challenge = generateTripOtpChallenge('bkg_101', TEST_SECRET, now);

    expect(challenge.otp).toMatch(/^\d{4}$/);
    expect(challenge.pickupOtpHash).not.toContain(challenge.otp);
    expect(challenge.otpExpiresAtMs).toBe(now + PICKUP_OTP_TTL_MS);

    const verified = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_101',
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      TEST_SECRET,
      now + 60_000,
    );

    expect(verified.verified).toBe(true);
    expect(verified.lockIncrement).toBe(false);
  });

  it('increments attempt counter on wrong OTP and locks after 5 failed attempts', () => {
    const now = 1_750_000_000_000;
    const challenge = generateTripOtpChallenge('bkg_102', TEST_SECRET, now);
    const wrongOtp = challenge.otp === '0000' ? '9999' : '0000';

    const wrongAttempt = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_102',
        enteredOtp: wrongOtp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 1,
        otpVerified: false,
      },
      TEST_SECRET,
      now + 10_000,
    );

    expect(wrongAttempt.verified).toBe(false);
    expect(wrongAttempt.lockIncrement).toBe(true);
    expect(wrongAttempt.nextAttempts).toBe(2);
    expect(wrongAttempt.remainingAttempts).toBe(MAX_PICKUP_OTP_ATTEMPTS - 2);

    const lockedAttempt = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_102',
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: MAX_PICKUP_OTP_ATTEMPTS,
        otpVerified: false,
      },
      TEST_SECRET,
      now + 10_000,
    );

    expect(lockedAttempt.verified).toBe(false);
    expect(lockedAttempt.lockIncrement).toBe(false);
    expect(lockedAttempt.remainingAttempts).toBe(0);
  });

  it('rejects expired OTP, replay attempts, and tampered challenge signatures', () => {
    const now = 1_750_000_000_000;
    const challenge = generateTripOtpChallenge('bkg_103', TEST_SECRET, now);

    const expired = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_103',
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      TEST_SECRET,
      now + PICKUP_OTP_TTL_MS + 1000,
    );
    expect(expired.verified).toBe(false);

    const replay = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_103',
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: true,
      },
      TEST_SECRET,
      now + 5_000,
    );
    expect(replay.verified).toBe(false);

    const tampered = verifyTripOtpChallenge(
      {
        bookingId: 'bkg_103',
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs + 60_000,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      TEST_SECRET,
      now + 5_000,
    );
    expect(tampered.verified).toBe(false);
    expect(tampered.reason).toContain('integrity');
  });
});

describe('Phase 5 — Trip Completion Fare & State Transitions', () => {
  it('enforces minimum booked hours and bills extra hours accurately on overtime', () => {
    const start = 1_750_000_000_000;

    // 45 minutes into a 3-hour hourly booking bills for the booked 3 hours minimum
    const shortTrip = calculateTripCompletionFare({
      bookingType: 'hourly',
      estimatedDurationHours: 3,
      startedAtMs: start,
      completedAtMs: start + 45 * 60_000,
      pickupHour24: 11,
    });
    expect(shortTrip.actualDurationMinutes).toBe(45);
    expect(shortTrip.billableHours).toBe(3);

    // 4h 20m into a 3-hour booking bills for 5 hours
    const overtimeTrip = calculateTripCompletionFare({
      bookingType: 'hourly',
      estimatedDurationHours: 3,
      startedAtMs: start,
      completedAtMs: start + 260 * 60_000,
      pickupHour24: 11,
    });
    expect(overtimeTrip.actualDurationMinutes).toBe(260);
    expect(overtimeTrip.billableHours).toBe(5);
    expect(overtimeTrip.finalFareInr).toBeGreaterThan(shortTrip.finalFareInr);
    expect(overtimeTrip.driverNetEarningsInr).toBeGreaterThan(0);
    expect(overtimeTrip.platformCommissionInr).toBeGreaterThan(0);
  });

  it('requires otpVerified == true to transition from arrived to in_progress', () => {
    const blocked = validateBookingTransition({
      from: 'arrived',
      to: 'in_progress',
      actorRole: 'driver',
      otpVerified: false,
      driverAssigned: true,
      driverVerified: true,
    });
    expect(blocked.allowed).toBe(false);

    const allowed = validateBookingTransition({
      from: 'arrived',
      to: 'in_progress',
      actorRole: 'driver',
      otpVerified: true,
      driverAssigned: true,
      driverVerified: true,
    });
    expect(allowed.allowed).toBe(true);

    const completeAllowed = validateBookingTransition({
      from: 'in_progress',
      to: 'completed',
      actorRole: 'driver',
      driverAssigned: true,
      driverVerified: true,
    });
    expect(completeAllowed.allowed).toBe(true);
  });
});

describe('Phase 5 — Privacy-Safe Family Trip Share Tokens', () => {
  it('signs non-PII trip snapshot and rejects tampered or expired tokens', () => {
    const now = 1_750_000_000_000;
    const { token } = createTripShareToken(
      {
        bookingId: 'bkg_share_1',
        bookingReference: 'SRT-445566',
        city: 'Hyderabad',
        vehicleSummary: 'Hyundai Creta (TS09EA1234)',
        driverName: 'Ramesh Rao',
        pickupAddress: 'Banjara Hills Road No 12',
        destinationAddress: 'HITEC City Mindspace',
        bookingStatus: 'in_progress',
        etaMinutes: 12,
      },
      TEST_SECRET,
      now,
    );

    const ok = verifyTripShareToken(token, TEST_SECRET, now + 30_000);
    expect(ok.valid).toBe(true);
    expect(ok.payload?.bookingReference).toBe('SRT-445566');
    expect(ok.payload?.driverFirstName).toBe('Ramesh');
    expect(JSON.stringify(ok.payload)).not.toContain('Road No 12');
    expect(JSON.stringify(ok.payload)).not.toContain('Ramesh Rao');
    expect(ok.payload?.pickupArea).toBeDefined();

    const tampered = verifyTripShareToken(`${token.slice(0, -2)}zz`, TEST_SECRET, now + 30_000);
    expect(tampered.valid).toBe(false);

    const expired = verifyTripShareToken(token, TEST_SECRET, now + TRIP_SHARE_TTL_MS + 1000);
    expect(expired.valid).toBe(false);
  });
});
