import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  firestore: Record<string, unknown>;
};

describe('Phase 1 — Firestore Security Rules & Blueprint Integrity', () => {
  it('declares default-deny global safety net at the top', () => {
    expect(rulesContent).toContain('match /{document=**}');
    expect(rulesContent).toContain('allow read, write: if false;');
  });

  it('prevents self-promotion to admin on user registration and update', () => {
    expect(rulesContent).toContain("incoming().role in ['customer', 'driver']");
    expect(rulesContent).toContain('incoming().role == existing().role');
  });

  it('verifies email_verified == true for bootstrapped admin email', () => {
    expect(rulesContent).toContain('request.auth.token.email_verified == true');
  });

  it('isolates PII and pickup OTP in private subcollections for users, drivers, and bookings', () => {
    expect(rulesContent).toContain('match /private/{contactId}');
    expect(rulesContent).toContain('match /private/{infoId}');
    expect(rulesContent).toContain('match /private/{privateId}');
  });

  it('enforces path ID hardening, size checks, and server timestamps', () => {
    expect(rulesContent).toContain('function isValidId(id)');
    expect(rulesContent).toContain('request.time');
  });

  it('covers every Firestore collection declared in firebase-blueprint.json', () => {
    const expectedCollections = [
      'users',
      'admins',
      'customers',
      'customer_vehicles',
      'drivers',
      'driver_documents',
      'bookings',
      'booking_requests',
      'driver_locations',
      'pricing_rules',
      'service_areas',
      'payments',
      'driver_earnings',
      'payouts',
      'refunds',
      'notifications',
      'admin_audit_logs',
      'emergency_incidents',
      'support_tickets',
      'favorite_drivers',
      'driver_circles',
      'reviews',
      'promotional_campaigns',
      'system_settings',
    ];
    for (const col of expectedCollections) {
      expect(rulesContent).toContain(`match /${col}/`);
    }
    expect(Object.keys(blueprint.firestore).length).toBeGreaterThanOrEqual(expectedCollections.length);
  });

  it('locks financial collections, requires server payment proofs, and prevents client tampering', () => {
    expect(rulesContent).toContain('isTerminalBookingStatus');
    expect(rulesContent).toMatch(/match \/payments\/\{paymentId\}[\s\S]*'serverProof' in incoming\(\)[\s\S]*allow delete: if isAdmin\(\)/);
    expect(rulesContent).toMatch(/match \/driver_earnings\/\{earningId\}[\s\S]*getAfter\([\s\S]*\.paymentStatus == 'captured'[\s\S]*allow update: if isAdmin\(\) && hasPermission\('manage_finance'\);[\s\S]*allow delete: if isSuperAdmin\(\);/);
    expect(rulesContent).toMatch(/match \/payouts\/\{payoutId\}[\s\S]*incoming\(\)\.payoutStatus == 'requested'[\s\S]*incoming\(\)\.amount >= 100[\s\S]*allow update: if isAdmin\(\) && hasPermission\('manage_finance'\);[\s\S]*allow delete: if isSuperAdmin\(\);/);
    expect(rulesContent).toMatch(/match \/refunds\/\{refundId\}[\s\S]*incoming\(\)\.status == 'requested'[\s\S]*allow update: if isAdmin\(\) && hasPermission\('manage_finance'\);[\s\S]*allow delete: if isSuperAdmin\(\);/);
    expect(rulesContent).toContain("incoming().bookingStatus == 'payment_completed'");
  });

  it('requires otpVerified and driver handover confirmation to start a trip', () => {
    expect(rulesContent).toContain("incoming().bookingStatus == 'in_progress'");
    expect(rulesContent).toContain('incoming().otpVerified == true');
    expect(rulesContent).toContain('incoming().handoverConfirmedByDriver == true');
  });

  it('enforces Phase 7 customer retention, one-review-per-booking, reporting, and admin config guards', () => {
    expect(rulesContent).toMatch(
      /match \/favorite_drivers\/\{favoriteId\}[\s\S]*verificationStatus == 'verified'/,
    );
    expect(rulesContent).toMatch(
      /match \/driver_circles\/\{memberId\}[\s\S]*verificationStatus == 'verified'/,
    );
    expect(rulesContent).toMatch(
      /match \/reviews\/\{reviewId\}[\s\S]*reviewId == \('rev_' \+ incoming\(\)\.bookingId\)[\s\S]*hasOnly\(\['reported', 'reportReason', 'reportedBy', 'updatedAt'\]\)/,
    );
    expect(rulesContent).toMatch(
      /match \/promotional_campaigns\/\{campaignId\}[\s\S]*allow create, update: if isAdmin\(\)/,
    );
    expect(rulesContent).toMatch(
      /match \/system_settings\/\{settingId\}[\s\S]*allow create, update: if isAdmin\(\)[\s\S]*settingId == 'platform'/,
    );
  });

  it('enforces single Super Admin control over staff allowlist and prevents staff escalation', () => {
    expect(rulesContent).toContain('function isSuperAdmin()');
    expect(rulesContent).toContain('function hasActiveStaffRecord()');
    expect(rulesContent).toContain('function hasPermission(perm)');
    expect(rulesContent).toContain('function isValidAdminAllowlist(data)');
    expect(rulesContent).toMatch(
      /match \/admins\/\{uid\}[\s\S]*allow list: if isSuperAdmin\(\);[\s\S]*incoming\(\)\.role == 'staff'/,
    );
    expect(rulesContent).toContain("hasPermission('manage_pricing')");
    expect(rulesContent).toContain("hasPermission('manage_campaigns')");
    expect(rulesContent).toContain("hasPermission('manage_settings')");
    expect(rulesContent).toContain("hasPermission('view_diagnostics')");
    expect(rulesContent).toContain("hasPermission('verify_drivers')");
    expect(rulesContent).toContain("hasPermission('ops_dispatch')");
    expect(rulesContent).toContain("hasPermission('ops_safety')");
    expect(rulesContent).toContain("hasPermission('ops_support')");
    expect(rulesContent).toContain("hasPermission('manage_finance')");
    expect(rulesContent).toMatch(/match \/drivers\/\{driverId\}[\s\S]*allow delete: if isSuperAdmin\(\) && isValidId\(driverId\);/);
    expect(rulesContent).toMatch(/match \/bookings\/\{bookingId\}[\s\S]*allow delete: if isSuperAdmin\(\) && isValidId\(bookingId\);/);
    expect(rulesContent).toMatch(/match \/emergency_incidents\/\{incidentId\}[\s\S]*allow delete: if isSuperAdmin\(\) && isValidId\(incidentId\);/);
    expect(rulesContent).toMatch(/match \/support_tickets\/\{ticketId\}[\s\S]*allow delete: if isSuperAdmin\(\) && isValidId\(ticketId\);/);
  });
});
