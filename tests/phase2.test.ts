import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  evaluateDriverBookingEligibility,
  validateBookingTransition,
} from '../server/services/stateMachine';
import {
  MAX_KYC_FILE_BYTES,
  customerProfileUpdateSchema,
  driverDocumentMetadataSchema,
  validateKycFile,
} from '../src/utils/validation';

describe('Phase 2 — Unverified Driver Blocking & Eligibility', () => {
  it.each(['pending', 'under_review', 'rejected', 'suspended'])(
    'blocks %s driver from going online or accepting bookings',
    (status) => {
      const eligibility = evaluateDriverBookingEligibility(status, 'online');
      expect(eligibility.canGoOnline).toBe(false);
      expect(eligibility.canAcceptBookings).toBe(false);
      expect(eligibility.reason).toBeTruthy();
    },
  );

  it('allows verified offline driver to go online but not accept bookings yet', () => {
    const eligibility = evaluateDriverBookingEligibility('verified', 'offline');
    expect(eligibility.canGoOnline).toBe(true);
    expect(eligibility.canAcceptBookings).toBe(false);
  });

  it('blocks verified driver whose availability is suspended', () => {
    const eligibility = evaluateDriverBookingEligibility('verified', 'suspended');
    expect(eligibility.canGoOnline).toBe(false);
    expect(eligibility.canAcceptBookings).toBe(false);
  });

  it('allows verified online driver to accept bookings', () => {
    const eligibility = evaluateDriverBookingEligibility('verified', 'online');
    expect(eligibility.canGoOnline).toBe(true);
    expect(eligibility.canAcceptBookings).toBe(true);
  });

  it('blocks unverified driver from accepting or executing bookings in state machine', () => {
    const acceptCheck = validateBookingTransition({
      from: 'matching',
      to: 'accepted',
      actorRole: 'driver',
      driverVerified: false,
    });
    expect(acceptCheck.allowed).toBe(false);
    expect(acceptCheck.reason).toContain('Unverified drivers');

    const startCheck = validateBookingTransition({
      from: 'arrived',
      to: 'in_progress',
      actorRole: 'driver',
      driverAssigned: true,
      otpVerified: true,
      driverVerified: false,
    });
    expect(startCheck.allowed).toBe(false);
    expect(startCheck.reason).toContain('Unverified drivers');
  });

  it('allows verified driver to accept a matching booking', () => {
    const acceptCheck = validateBookingTransition({
      from: 'matching',
      to: 'accepted',
      actorRole: 'driver',
      driverVerified: true,
    });
    expect(acceptCheck.allowed).toBe(true);
  });
});

describe('Phase 2 — KYC File & Profile Validation', () => {
  it('accepts valid image and PDF files under 5 MB', () => {
    expect(
      validateKycFile({ name: 'dl.pdf', type: 'application/pdf', size: 1024 * 500 }, 'driving_licence')
        .valid,
    ).toBe(true);
    expect(
      validateKycFile({ name: 'selfie.webp', type: 'image/webp', size: 250_000 }, 'profile_photo')
        .valid,
    ).toBe(true);
  });

  it('rejects oversized, empty, or unsupported KYC files', () => {
    expect(
      validateKycFile(
        { name: 'huge.jpg', type: 'image/jpeg', size: MAX_KYC_FILE_BYTES + 1 },
        'driving_licence',
      ).valid,
    ).toBe(false);
    expect(
      validateKycFile({ name: 'empty.png', type: 'image/png', size: 0 }, 'aadhaar').valid,
    ).toBe(false);
    expect(
      validateKycFile({ name: 'archive.zip', type: 'application/zip', size: 1024 }, 'pan').valid,
    ).toBe(false);
  });

  it('rejects PDF uploads for driver profile_photo', () => {
    const res = validateKycFile(
      { name: 'photo.pdf', type: 'application/pdf', size: 20_000 },
      'profile_photo',
    );
    expect(res.valid).toBe(false);
    expect(res.error).toContain('image');
  });

  it('validates driver document metadata types', () => {
    expect(
      driverDocumentMetadataSchema.safeParse({
        documentType: 'police_clearance',
        documentNumber: 'TS-PCC-2026-0091',
        expiryDate: '2028-01-01',
      }).success,
    ).toBe(true);

    expect(
      driverDocumentMetadataSchema.safeParse({
        documentType: 'passport',
      }).success,
    ).toBe(false);
  });

  it('enforces savedAddresses cap of 10 in customer profile updates', () => {
    const valid = customerProfileUpdateSchema.safeParse({
      fullName: 'Ananya Sharma',
      phoneNumber: '+91 98490 99887',
      city: 'Hyderabad',
      defaultAddress: 'Jubilee Hills Road No 36, Hyderabad',
      savedAddresses: ['Jubilee Hills Road No 36, Hyderabad', 'HITEC City Mindspace'],
    });
    expect(valid.success).toBe(true);

    const tooMany = customerProfileUpdateSchema.safeParse({
      fullName: 'Ananya Sharma',
      phoneNumber: '+91 98490 99887',
      city: 'Hyderabad',
      defaultAddress: 'Jubilee Hills Road No 36, Hyderabad',
      savedAddresses: Array.from({ length: 11 }, (_, i) => `Address ${i + 1}`),
    });
    expect(tooMany.success).toBe(false);
  });
});

describe('Phase 2 — Firestore & Storage Rules Guarantees', () => {
  const firestoreRules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const storageRules = readFileSync(resolve(process.cwd(), 'storage.rules'), 'utf8');

  it('allows driver submission from pending/rejected to under_review while offline', () => {
    expect(firestoreRules).toContain("existing().verificationStatus in ['pending', 'rejected']");
    expect(firestoreRules).toContain("incoming().verificationStatus == 'under_review'");
    expect(firestoreRules).toContain("incoming().availabilityStatus == 'offline'");
  });

  it('allows drivers to delete only their own pending or rejected driver_documents', () => {
    expect(firestoreRules).toContain(
      "isOwner(existing().driverId) && existing().verificationStatus in ['pending', 'rejected']",
    );
  });

  it('isolates Storage driver_documents to owner/admin and enforces 5 MB + MIME allowlist', () => {
    expect(storageRules).toContain('match /driver_documents/{driverId}/{fileName}');
    expect(storageRules).toContain('request.auth.uid == driverId || isAdmin()');
    expect(storageRules).toContain('request.resource.size <= 5 * 1024 * 1024');
    expect(storageRules).toContain(
      "request.resource.contentType.matches('^(image/(jpeg|png|webp)|application/pdf)$')",
    );
  });
});
