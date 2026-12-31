import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  computeNextOccurrenceDate,
  formatRecurrenceLabel,
  getDefaultDaysForFrequency,
  validateRecurringSchedule,
} from '../src/utils/recurringBookings';
import {
  computeDriverComplianceReport,
  computeDriverScorecard,
  evaluateDocumentExpiry,
} from '../src/utils/driverCompliance';
import {
  CUSTOMER_QUICK_MESSAGES,
  DRIVER_QUICK_MESSAGES,
  classifyNotification,
  deduplicateNotifications,
} from '../src/utils/notifications';
import {
  MAX_SURGE_MULTIPLIER,
  calculateFareEstimate,
  evaluateHyderabadSurge,
} from '../server/services/pricingEngine';
import { FAQ_ITEMS } from '../src/components/portal/FaqAccordion';
import { computeFinanceReconciliation } from '../src/utils/financeReconciliation';
import {
  evaluateRescheduleEligibility,
  redactAddressToZone,
  validateRescheduleSlot,
} from '../src/utils/bookingPolicy';
import type {
  BookingRecord,
  BookingRequestRecord,
  DriverDocumentRecord,
  DriverEarningRecord,
  DriverTipRecord,
  NotificationRecord,
  PaymentRecord,
  PayoutRecord,
} from '../src/types/domain';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Operations Automation — Recurring Bookings', () => {
  it('computes next occurrence dates inclusively and strictly after a booked date', () => {
    // 2026-12-28 is a Monday
    expect(computeNextOccurrenceDate([1, 3, 5], '2026-12-28', true)).toBe('2026-12-28');
    expect(computeNextOccurrenceDate([1, 3, 5], '2026-12-28', false)).toBe('2026-12-30');
    // Wrap into next week
    expect(computeNextOccurrenceDate([1], '2026-12-28', false)).toBe('2027-01-04');
  });

  it('formats recurrence labels and default days clearly', () => {
    expect(getDefaultDaysForFrequency('weekdays')).toEqual([1, 2, 3, 4, 5]);
    expect(formatRecurrenceLabel('weekdays', [1, 2, 3, 4, 5])).toBe('Weekdays (Mon–Fri)');
    expect(formatRecurrenceLabel('daily', [0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(formatRecurrenceLabel('weekly', [1])).toBe('Every Mon');
    expect(formatRecurrenceLabel('custom', [2, 4])).toBe('Tue, Thu');
  });

  it('validates schedule inputs safely', () => {
    expect(
      validateRecurringSchedule({
        label: 'Office Run',
        pickupAddress: 'Road No 12, Banjara Hills',
        pickupArea: 'Banjara Hills',
        pickupTime: '08:30',
        estimatedDurationHours: 4,
        daysOfWeek: [1, 2, 3, 4, 5],
        vehicleId: 'veh_1',
      }),
    ).toBeNull();

    expect(
      validateRecurringSchedule({
        label: '',
        pickupAddress: 'Road No 12',
        pickupArea: 'Banjara Hills',
        pickupTime: '08:30',
        estimatedDurationHours: 4,
        daysOfWeek: [1],
        vehicleId: 'veh_1',
      }),
    ).toMatch(/name/i);

    expect(
      validateRecurringSchedule({
        label: 'Bad Time',
        pickupAddress: 'Road No 12, Banjara Hills',
        pickupArea: 'Banjara Hills',
        pickupTime: '25:99',
        estimatedDurationHours: 4,
        daysOfWeek: [1],
        vehicleId: 'veh_1',
      }),
    ).toMatch(/time/i);
  });
});

describe('Operations Automation — Driver Compliance & Scorecard', () => {
  const now = new Date('2026-12-30T12:00:00Z').getTime();

  it('flags expired, expiring soon (<=30 days), valid, and missing expiry dates', () => {
    expect(evaluateDocumentExpiry(undefined, now).status).toBe('missing');
    expect(evaluateDocumentExpiry('2026-12-20', now).status).toBe('expired');
    expect(evaluateDocumentExpiry('2027-01-15', now).status).toBe('expiring_soon');
    expect(evaluateDocumentExpiry('2028-06-30', now).status).toBe('valid');
  });

  it('computes compliance report with missing docs and expiry penalties', () => {
    const docs: DriverDocumentRecord[] = [
      {
        documentId: 'doc_dl',
        driverId: 'drv_1',
        documentType: 'driving_licence',
        storagePath: 'drivers/drv_1/dl.jpg',
        expiryDate: '2027-01-10',
        verificationStatus: 'verified',
      },
      {
        documentId: 'doc_aadhaar',
        driverId: 'drv_1',
        documentType: 'aadhaar',
        storagePath: 'drivers/drv_1/aadhaar.jpg',
        verificationStatus: 'verified',
      },
    ];
    const report = computeDriverComplianceReport(
      docs,
      { verificationStatus: 'verified' },
      { licenceExpiry: '2027-01-10' },
      now,
    );
    expect(report.expiringDocs.length).toBe(1);
    expect(report.missingRequired).toEqual(['pan', 'police_clearance', 'profile_photo']);
    expect(report.readyForDispatch).toBe(false);
    expect(report.score).toBeLessThan(100);
  });

  it('computes transparent scorecard metrics and reliability tiers', () => {
    const requests = [
      { requestStatus: 'accepted' },
      { requestStatus: 'accepted' },
      { requestStatus: 'accepted' },
      { requestStatus: 'rejected' },
    ] as BookingRequestRecord[];
    const bookings = [
      { bookingStatus: 'completed' },
      { bookingStatus: 'completed' },
      { bookingStatus: 'completed' },
    ] as BookingRecord[];

    const elite = computeDriverScorecard(
      { averageRating: 4.9, totalTrips: 12 },
      [{ requestStatus: 'accepted' }] as BookingRequestRecord[],
      bookings,
    );
    expect(elite.reliabilityTier).toBe('Elite');

    const standard = computeDriverScorecard(
      { averageRating: 4.5, totalTrips: 3 },
      requests,
      bookings,
    );
    expect(standard.acceptanceRate).toBe(75);
    expect(standard.completionRate).toBe(100);
    expect(standard.reliabilityTier).toBe('Standard');
  });
});

describe('Operations Automation — Notifications & Privacy-Safe Quick Messages', () => {
  it('classifies notifications into canonical categories', () => {
    expect(classifyNotification({ title: 'Payment Successful', body: 'Receipt ready' })).toBe('payment');
    expect(classifyNotification({ title: 'SOS Triggered', body: 'Emergency team notified' })).toBe('safety');
    expect(classifyNotification({ title: 'KYC Document Approved', body: 'Licence verified' })).toBe('account');
    expect(classifyNotification({ title: 'Driver Assigned', body: 'Arriving soon' })).toBe('trip');
    expect(
      classifyNotification({ title: 'General', body: 'Hello', category: 'safety' }),
    ).toBe('safety');
  });

  it('deduplicates notifications by dedupeKey and 10-minute title window', () => {
    const base: NotificationRecord[] = [
      {
        notificationId: 'n1',
        userId: 'u1',
        bookingId: 'b1',
        title: 'Driver Assigned',
        body: 'Old copy',
        read: false,
        dedupeKey: 'assign_b1',
        createdAt: 1000,
      },
      {
        notificationId: 'n2',
        userId: 'u1',
        bookingId: 'b1',
        title: 'Driver Assigned',
        body: 'Newest copy',
        read: false,
        dedupeKey: 'assign_b1',
        createdAt: 2000,
      },
      {
        notificationId: 'n3',
        userId: 'u1',
        bookingId: 'b2',
        title: 'Trip Started',
        body: 'Started',
        read: false,
        createdAt: 5000,
      },
      {
        notificationId: 'n4',
        userId: 'u1',
        bookingId: 'b2',
        title: 'Trip Started',
        body: 'Duplicate within window',
        read: false,
        createdAt: 6000,
      },
    ];
    const deduped = deduplicateNotifications(base);
    expect(deduped.map((d) => d.notificationId)).toEqual(['n4', 'n2']);
  });

  it('ensures quick message templates stay under 160 chars and leak no phone numbers or emails', () => {
    const allTemplates = [...CUSTOMER_QUICK_MESSAGES, ...DRIVER_QUICK_MESSAGES];
    expect(allTemplates.length).toBeGreaterThanOrEqual(6);
    for (const tpl of allTemplates) {
      expect(tpl.text.length).toBeLessThanOrEqual(160);
      expect(tpl.text).not.toMatch(/\b\d{10}\b/);
      expect(tpl.text).not.toMatch(/@/);
    }
  });

  it('maintains Firestore rules and blueprint parity for new collections', () => {
    const rules = read('firestore.rules');
    const blueprint = read('firebase-blueprint.json');
    expect(rules).toContain('match /recurring_bookings/{scheduleId}');
    expect(rules).toContain('match /messages/{messageId}');
    expect(rules).toContain('isValidRecurringBooking');
    expect(rules).toContain('isValidTripMessage');
    expect(blueprint).toContain('"/recurring_bookings/{scheduleId}"');
    expect(blueprint).toContain('"/bookings/{bookingId}/messages/{messageId}"');
  });
});

describe('Dynamic Surge Pricing, FAQ Accordion & Customer CSV Export', () => {
  it('applies no surge during off-peak hours outside high-demand corridors', () => {
    const offPeak = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 4,
      pickupHour24: 14,
      pickupZone: 'Begumpet',
    });
    expect(offPeak.surgeMultiplier).toBe(1);
    expect(offPeak.surgeSurchargeInr).toBe(0);
    expect(offPeak.isPeakTrafficWindow).toBe(false);
  });

  it('applies transparent peak-hour and high-demand zone surge for HITEC City and Gachibowli', () => {
    const hitecEvening = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 3,
      pickupHour24: 18,
      pickupZone: 'HITEC City',
    });
    expect(hitecEvening.isPeakTrafficWindow).toBe(true);
    expect(hitecEvening.surgeZoneLabel).toBe('HITEC City');
    expect(hitecEvening.surgeMultiplier).toBe(1.35);
    expect(hitecEvening.surgeSurchargeInr).toBeGreaterThan(0);
    expect(hitecEvening.surgeReason).toContain('HITEC City');

    const gachibowliMorning = evaluateHyderabadSurge({
      pickupHour24: 9,
      pickupAddress: 'Tower B, Financial District, Gachibowli',
    });
    expect(gachibowliMorning.isPeakTrafficWindow).toBe(true);
    expect(gachibowliMorning.zoneLabel).toBe('Gachibowli');
    expect(gachibowliMorning.surgeMultiplier).toBe(1.27);
    expect(gachibowliMorning.surgeMultiplier).toBeLessThanOrEqual(MAX_SURGE_MULTIPLIER);

    const weekend = evaluateHyderabadSurge({
      pickupHour24: 19,
      pickupZone: 'Shamshabad Airport',
      isWeekend: true,
    });
    expect(weekend.isPeakTrafficWindow).toBe(true);
    expect(weekend.surgeMultiplier).toBe(1.22);
  });

  it('keeps rideSubtotal reconciled with surge in payment and trip safety engines', () => {
    const paymentSrc = read('server/services/paymentService.ts');
    const safetySrc = read('server/services/tripSafetyService.ts');
    expect(paymentSrc).toContain('breakdown.surgeSurchargeInr ?? 0');
    expect(safetySrc).toContain('breakdown.surgeSurchargeInr ?? 0');
  });

  it('provides customer and driver FAQ items wired into WelcomeAuthPage via LuxuryLandingPage', () => {
    const customerFaqs = FAQ_ITEMS.filter((f) => f.category === 'customer');
    const driverFaqs = FAQ_ITEMS.filter((f) => f.category === 'driver');
    expect(customerFaqs.length).toBeGreaterThanOrEqual(4);
    expect(driverFaqs.length).toBeGreaterThanOrEqual(4);
    for (const item of FAQ_ITEMS) {
      expect(item.question.trim().length).toBeGreaterThan(8);
      expect(item.answer.trim().length).toBeGreaterThan(20);
    }
    expect(read('src/components/portal/LuxuryLandingPage.tsx')).toContain('<FaqAccordion />');
  });

  it('wires formula-safe customer trip and invoice CSV export into CustomerDashboard', () => {
    const firestoreSrc = read('src/services/firestore.ts');
    const dashboardSrc = read('src/pages/CustomerDashboard.tsx');
    expect(firestoreSrc).toContain('export function downloadCustomerTripsAndInvoicesCsv');
    expect(firestoreSrc).toContain('DriveMithra-Trips-Invoices-');
    expect(dashboardSrc).toContain('downloadCustomerTripsAndInvoicesCsv(bookings, payments)');
    expect(dashboardSrc).toContain('pickupZone: pickupArea || undefined');
    expect(dashboardSrc).toContain('estimate.surgeSurchargeInr');
  });

  it('enforces deterministic tip_<bookingId> rules and wires TipChauffeurModal in CustomerDashboard', () => {
    const rules = read('firestore.rules');
    const blueprint = read('firebase-blueprint.json');
    const dashboardSrc = read('src/pages/CustomerDashboard.tsx');
    expect(rules).toContain('function isValidDriverTip');
    expect(rules).toContain('match /driver_tips/{tipId}');
    expect(rules).toContain("tipId == ('tip_' + incoming().bookingId)");
    expect(blueprint).toContain('"/driver_tips/{tipId}"');
    expect(dashboardSrc).toContain('<TipChauffeurModal');
    expect(dashboardSrc).toContain('submitDriverTip');
  });
});

describe('Admin Surge Controls, Driver Tips Earnings & Owner Finance Reconciliation', () => {
  it('honors Admin surgeConfig overrides including disabling surge, corridor bonus, and max cap', () => {
    const disabled = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 3,
      pickupHour24: 18,
      pickupZone: 'HITEC City',
      surgeConfig: { surgeEnabled: false },
    });
    expect(disabled.surgeMultiplier).toBe(1);
    expect(disabled.surgeSurchargeInr).toBe(0);
    expect(disabled.isPeakTrafficWindow).toBe(false);

    const customCapped = evaluateHyderabadSurge({
      pickupHour24: 18,
      pickupZone: 'Gachibowli',
      surgeConfig: {
        surgeEnabled: true,
        peakEveningBonusPercent: 30,
        hitecGachibowliBonusPercent: 25,
        maxSurgeMultiplier: 1.4,
      },
    });
    expect(customCapped.surgeMultiplier).toBe(1.4);
    expect(customCapped.zoneLabel).toBe('Gachibowli');
  });

  it('separates GBV from actual platform revenue, reconciles GST/tips/payouts, and flags audit issues', () => {
    const bookings = [
      {
        bookingId: 'b1',
        bookingReference: 'DM-101',
        bookingStatus: 'completed',
        paymentStatus: 'paid',
        estimatedFare: 1000,
        finalFare: 1100,
      },
      {
        bookingId: 'b2',
        bookingReference: 'DM-102',
        bookingStatus: 'completed',
        paymentStatus: 'pending',
        estimatedFare: 800,
      },
      {
        bookingId: 'b3',
        bookingReference: 'DM-103',
        bookingStatus: 'cancelled',
        paymentStatus: 'pending',
        estimatedFare: 600,
      },
    ] as BookingRecord[];

    const payments = [
      {
        paymentId: 'pay1',
        bookingId: 'b1',
        bookingReference: 'DM-101',
        customerId: 'c1',
        amount: 1100,
        rideSubtotalInr: 900,
        platformFeeInr: 100,
        gstInr: 50, // expected 1050 -> +50 discrepancy
        platformCommissionInr: 180,
        driverNetEarningsInr: 720,
        paymentStatus: 'captured',
      },
    ] as PaymentRecord[];

    const earnings = [
      { earningId: 'e1', bookingId: 'b1', netEarnings: 720 },
    ] as DriverEarningRecord[];

    const payouts = [
      { payoutId: 'po1', amount: 500, payoutStatus: 'processed' },
      { payoutId: 'po2', amount: 150, payoutStatus: 'requested' },
    ] as PayoutRecord[];

    const tips = [
      { tipId: 'tip_b1', bookingId: 'b1', amountInr: 150, status: 'recorded' },
    ] as DriverTipRecord[];

    const summary = computeFinanceReconciliation({
      bookings,
      payments,
      earnings,
      payouts,
      tips,
    });

    // Excludes cancelled booking b3 (600)
    expect(summary.grossBookingValueInr).toBe(1900);
    // Actual platform revenue = commission (180) + fee (100) != GBV
    expect(summary.actualPlatformRevenueInr).toBe(280);
    expect(summary.gstCollectedInr).toBe(50);
    expect(summary.driverNetPoolInr).toBe(720);
    expect(summary.digitalTipsTotalInr).toBe(150);
    expect(summary.digitalTipsCount).toBe(1);
    expect(summary.payoutsProcessedInr).toBe(500);
    expect(summary.payoutsPendingInr).toBe(150);
    expect(summary.unsettledDriverBalanceInr).toBe(220);
    expect(summary.unpaidCompletedCount).toBe(1);
    expect(summary.ledgerDiscrepancies).toHaveLength(1);
    expect(summary.ledgerDiscrepancies[0]?.diffInr).toBe(50);
    expect(summary.reconciliationHealth).toBe('attention');
  });

  it('keeps surge setting rules/blueprint parity and wires Admin, Customer, Driver, and Owner portals', () => {
    const rules = read('firestore.rules');
    const blueprint = read('firebase-blueprint.json');
    const adminSrc = read('src/pages/AdminDashboard.tsx');
    const customerSrc = read('src/pages/CustomerDashboard.tsx');
    const driverSrc = read('src/pages/DriverDashboard.tsx');
    const ownerSrc = read('src/pages/OwnerPortal.tsx');

    for (const field of [
      'surgeEnabled',
      'peakMorningBonusPercent',
      'peakEveningBonusPercent',
      'hitecGachibowliBonusPercent',
      'maxSurgeMultiplier',
    ]) {
      expect(rules).toContain(`'${field}'`);
      expect(blueprint).toContain(`"${field}"`);
    }

    expect(adminSrc).toContain('Dynamic Surge Controls');
    expect(adminSrc).toContain('hitecGachibowliBonusPercent');
    expect(customerSrc).toContain('surgeConfig:');
    expect(driverSrc).toContain('listDriverReceivedTips');
    expect(driverSrc).toContain('<DriverTipsCard');
    expect(ownerSrc).toContain('adminListDriverTips');
    expect(ownerSrc).toContain('<OwnerFinanceReconciliationPanel');
    expect(ownerSrc).toContain('downloadFinanceReconciliationCsv');
  });
});

describe('Reschedule 2-Hour Cutoff, Trip-Share Redaction & Tip Settlement', () => {
  it('allows free reschedule >=2 hours before pickup and blocks inside the 2-hour window', () => {
    const now = new Date('2026-12-30T10:00:00').getTime();

    const ok = evaluateRescheduleEligibility(
      { bookingStatus: 'accepted', bookingDate: '2026-12-30', pickupTime: '12:30' },
      now,
    );
    expect(ok.allowed).toBe(true);
    expect(ok.minutesUntilPickup).toBe(150);

    const blocked = evaluateRescheduleEligibility(
      { bookingStatus: 'accepted', bookingDate: '2026-12-30', pickupTime: '11:15' },
      now,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain('2 hours');

    const started = evaluateRescheduleEligibility(
      { bookingStatus: 'in_progress', bookingDate: '2026-12-31', pickupTime: '10:00' },
      now,
    );
    expect(started.allowed).toBe(false);

    expect(validateRescheduleSlot('2026-12-30', '10:05', now)).toMatch(/15 minutes/i);
    expect(validateRescheduleSlot('2026-12-30', '14:00', now)).toBeNull();
  });

  it('redacts street-level pickup addresses down to broad area names', () => {
    expect(redactAddressToZone('Plot 42, Road No 12, Banjara Hills', 'Hyderabad')).toBe(
      'Banjara Hills',
    );
    expect(redactAddressToZone('Flat 301, Tower B, Gachibowli, 500032', 'Hyderabad')).toBe(
      'Gachibowli',
    );
    expect(redactAddressToZone('', 'Hyderabad')).toBe('Hyderabad');
  });

  it('locks driver_tips updates strictly to recorded->settled by finance admins and wires AdminTipSettlementCard', () => {
    const rules = read('firestore.rules');
    const adminSrc = read('src/pages/AdminDashboard.tsx');
    const firestoreSrc = read('src/services/firestore.ts');
    const appSrc = read('src/App.tsx');

    expect(rules).toContain("existing().status == 'recorded'");
    expect(rules).toContain("incoming().status == 'settled'");
    expect(rules).toContain("affectedKeys().hasOnly(['status'])");
    expect(firestoreSrc).toContain('export async function adminSettleDriverTip');
    expect(firestoreSrc).toContain('export async function adminSettleDriverTipsBatch');
    expect(adminSrc).toContain('<AdminTipSettlementCard');
    expect(appSrc).toContain('driverFirstName');
    expect(appSrc).not.toContain('snapshot.pickupAddress');
  });
});


