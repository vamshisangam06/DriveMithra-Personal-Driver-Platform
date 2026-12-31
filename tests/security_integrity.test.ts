import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearServerOtpRegistryForTests,
  generateTripOtpChallenge,
  MAX_PICKUP_OTP_ATTEMPTS,
  registerServerOtpChallenge,
  verifyTripOtpChallengeWithRegistry,
} from '../server/services/tripSafetyService';
import {
  clearWebhookDedupeCacheForTests,
  getWebhookTelemetrySummary,
  recordWebhookTelemetry,
  registerWebhookEventIfNew,
} from '../server/services/paymentService';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Trip OTP Registry & Replay Protection', () => {
  beforeEach(() => {
    clearServerOtpRegistryForTests();
  });

  it('blocks OTP replay after successful verification even if client sends otpVerified: false', () => {
    const bookingId = 'bkg_replay_test_1';
    const challenge = generateTripOtpChallenge(bookingId, 'test-otp-secret');
    registerServerOtpChallenge(bookingId, 'cust_1', challenge);

    const first = verifyTripOtpChallengeWithRegistry(
      {
        bookingId,
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      'test-otp-secret',
    );
    expect(first.verified).toBe(true);

    const replay = verifyTripOtpChallengeWithRegistry(
      {
        bookingId,
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      'test-otp-secret',
    );
    expect(replay.verified).toBe(false);
    expect(replay.reason).toMatch(/already been used/i);
  });

  it('blocks superseded OTP challenges once regenerated', () => {
    const bookingId = 'bkg_superseded_test';
    const older = generateTripOtpChallenge(bookingId, 'test-otp-secret');
    const newer = generateTripOtpChallenge(bookingId, 'test-otp-secret');

    registerServerOtpChallenge(bookingId, 'cust_1', older);
    registerServerOtpChallenge(bookingId, 'cust_1', newer);

    const staleAttempt = verifyTripOtpChallengeWithRegistry(
      {
        bookingId,
        enteredOtp: older.otp,
        pickupOtpHash: older.pickupOtpHash,
        otpSalt: older.otpSalt,
        otpExpiresAtMs: older.otpExpiresAtMs,
        otpChallengeSignature: older.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      'test-otp-secret',
    );
    expect(staleAttempt.verified).toBe(false);
    expect(staleAttempt.reason).toMatch(/superseded/i);
  });

  it('enforces lockout even when client spoofs otpAttempts: 0', () => {
    const bookingId = 'bkg_lockout_test';
    const challenge = generateTripOtpChallenge(bookingId, 'test-otp-secret');
    const wrongOtp = challenge.otp === '0000' ? '9999' : '0000';
    registerServerOtpChallenge(bookingId, 'cust_1', challenge);

    for (let i = 0; i < MAX_PICKUP_OTP_ATTEMPTS; i += 1) {
      const attempt = verifyTripOtpChallengeWithRegistry(
        {
          bookingId,
          enteredOtp: wrongOtp,
          pickupOtpHash: challenge.pickupOtpHash,
          otpSalt: challenge.otpSalt,
          otpExpiresAtMs: challenge.otpExpiresAtMs,
          otpChallengeSignature: challenge.otpChallengeSignature,
          otpAttempts: 0,
          otpVerified: false,
        },
        'test-otp-secret',
      );
      expect(attempt.verified).toBe(false);
    }

    const locked = verifyTripOtpChallengeWithRegistry(
      {
        bookingId,
        enteredOtp: challenge.otp,
        pickupOtpHash: challenge.pickupOtpHash,
        otpSalt: challenge.otpSalt,
        otpExpiresAtMs: challenge.otpExpiresAtMs,
        otpChallengeSignature: challenge.otpChallengeSignature,
        otpAttempts: 0,
        otpVerified: false,
      },
      'test-otp-secret',
    );
    expect(locked.verified).toBe(false);
    expect(locked.reason).toMatch(/maximum otp attempts/i);
  });
});

describe('Webhook Telemetry & Deduplication', () => {
  beforeEach(() => {
    clearWebhookDedupeCacheForTests();
  });

  it('tracks sanitized delivery counts, duplicate blocks, and resets cleanly', () => {
    expect(registerWebhookEventIfNew('evt_pay_1')).toBe(true);
    recordWebhookTelemetry({
      event: 'payment.captured',
      status: 'paid',
      duplicate: false,
      receivedAt: '2026-12-29T03:00:00.000Z',
    });

    expect(registerWebhookEventIfNew('evt_pay_1')).toBe(false);
    recordWebhookTelemetry({
      event: 'payment.captured',
      status: 'paid',
      duplicate: true,
      receivedAt: '2026-12-29T03:00:05.000Z',
    });

    const summary = getWebhookTelemetrySummary();
    expect(summary.totalReceived).toBe(2);
    expect(summary.duplicateCount).toBe(1);
    expect(summary.dedupeCacheSize).toBe(1);
    expect(summary.lastEventAt).toBe('2026-12-29T03:00:05.000Z');
    expect(summary.recentEvents).toHaveLength(2);
    expect(Object.keys(summary.recentEvents[0])).toEqual([
      'event',
      'status',
      'duplicate',
      'receivedAt',
    ]);

    clearWebhookDedupeCacheForTests();
    expect(getWebhookTelemetrySummary().totalReceived).toBe(0);
    expect(getWebhookTelemetrySummary().dedupeCacheSize).toBe(0);
  });
});

describe('API, Rules & Contact Persistence Guards', () => {
  it('enforces server-authoritative pricing, share restrictions, and public contact validation in API', () => {
    const api = read('server/routes/api.ts');
    expect(api).toContain("apiRouter.post('/support/contact'");
    expect(api).toContain('const canOverridePricing =');
    expect(api).toContain('ruleOverride: canOverridePricing ? data.ruleOverride : undefined');
    expect(api).toContain('ruleOverride: canOverridePricing ? parsed.data.ruleOverride : undefined');
    expect(api).toContain('TERMINAL_UNSHAREABLE_STATUSES');
    expect(api).toContain('webhooks: getWebhookTelemetrySummary()');
    expect(api).toContain("pricingAuthority: 'server_authoritative'");
    expect(api).toContain("otpReplayProtection: 'registry_backed'");
  });

  it('keeps contact_inquiries write-only for public and read/update restricted to ops_support or Super Admin', () => {
    const rules = read('firestore.rules');
    expect(rules).toContain('function isValidContactInquiry(data)');
    expect(rules).toContain('match /contact_inquiries/{inquiryId}');
    expect(rules).toContain(
      "allow get, list: if isSuperAdmin() || (isAdmin() && hasPermission('ops_support'));",
    );
    expect(rules).toContain("incoming().status == 'open'");
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain("!('adminNotes' in incoming())");
  });

  it('persists contact form via backend + Firestore before confirming receipt', () => {
    const contactPage = read('src/pages/LegalAndContactPages.tsx');
    expect(contactPage).toContain('await submitPublicContactInquiry(');
    expect(contactPage).toContain('setTicketRef(result.ticketRef)');
    expect(contactPage).not.toContain('validated locally');

    const fsService = read('src/services/firestore.ts');
    expect(fsService).toContain("fetch('/api/support/contact'");
    expect(fsService).toContain("doc(db, 'contact_inquiries', body.inquiryId)");
  });

  it('guards contact enquiry listing in OperationsPortal behind ops_support permission', () => {
    const ops = read('src/pages/OperationsPortal.tsx');
    expect(ops).toContain('canSupport ? adminListContactInquiries()');
    expect(ops).toContain('Public Website Enquiries');
  });

  it('guards contact enquiry listing in AdminDashboard behind ops_support permission', () => {
    const admin = read('src/pages/AdminDashboard.tsx');
    expect(admin).toContain("hasPermission('ops_support')");
    expect(admin).toContain("hasPermission('ops_safety')");
    expect(admin).toContain('canSupport ? adminListContactInquiries()');
    expect(admin).toContain('activeIncident.driverId && canVerifyDrivers');
    expect(admin).toContain('Public Website Enquiries');
  });
});
