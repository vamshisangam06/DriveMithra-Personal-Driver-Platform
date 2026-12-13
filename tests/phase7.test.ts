import { describe, expect, it } from 'vitest';
import { matchEligibleDrivers, type DriverMatchCandidate } from '../server/services/matchingEngine.ts';
import {
  buildOperationsAnalyticsReport,
  computeDriverRatingSummary,
  filterBookingsForReport,
} from '../server/services/reportingService.ts';
import type {
  BookingRecord,
  DriverEarningRecord,
  DriverProfile,
  PaymentRecord,
  PayoutRecord,
  ReviewRecord,
  UserProfile,
} from '../src/types/domain.ts';

describe('Phase 7 — Preferred Driver Matching, Ratings & Operations Analytics', () => {
  const candidates: DriverMatchCandidate[] = [
    {
      driverId: 'drv_near',
      fullName: 'Ramesh Rao',
      experienceYears: 8,
      averageRating: 4.9,
      totalTrips: 120,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual', 'automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_fav_online',
      fullName: 'Suresh Reddy',
      experienceYears: 5,
      averageRating: 4.8,
      totalTrips: 64,
      serviceAreas: ['Gachibowli'],
      transmissionCapabilities: ['automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_fav_offline',
      fullName: 'Mahesh Kumar',
      experienceYears: 10,
      averageRating: 5.0,
      totalTrips: 210,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual', 'automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'offline',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_fav_manual_only',
      fullName: 'Kiran Goud',
      experienceYears: 7,
      averageRating: 4.9,
      totalTrips: 80,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
  ];

  it('prioritizes an eligible preferred driver while still excluding offline or incompatible ones', () => {
    const prioritized = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates,
      preferredDriverId: 'drv_fav_online',
    });

    expect(prioritized[0].driverId).toBe('drv_fav_online');
    expect(prioritized[0].preferred).toBe(true);
    expect(prioritized[1].driverId).toBe('drv_near');

    const withOfflinePref = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates,
      preferredDriverId: 'drv_fav_offline',
    });
    expect(withOfflinePref.some((d) => d.driverId === 'drv_fav_offline')).toBe(false);

    const withIncompatibleTrans = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates,
      preferredDriverId: 'drv_fav_manual_only',
    });
    expect(withIncompatibleTrans.some((d) => d.driverId === 'drv_fav_manual_only')).toBe(false);
  });

  it('computes driver rating summaries excluding hidden reviews and keeping breakdown counts', () => {
    const reviews: ReviewRecord[] = [
      {
        reviewId: 'rev_1',
        bookingId: 'bkg_1',
        bookingReference: 'SRT-100001',
        customerId: 'cust_1',
        customerName: 'Ananya',
        driverId: 'drv_1',
        driverName: 'Suresh Reddy',
        rating: 5,
        comment: 'Very punctual.',
        tags: ['Punctual'],
        status: 'published',
        reported: false,
        createdAt: '2026-12-10',
        updatedAt: '2026-12-10',
      },
      {
        reviewId: 'rev_2',
        bookingId: 'bkg_2',
        bookingReference: 'SRT-100002',
        customerId: 'cust_2',
        customerName: 'Vikram',
        driverId: 'drv_1',
        driverName: 'Suresh Reddy',
        rating: 4,
        comment: 'Good ride.',
        tags: ['Smooth Driving'],
        status: 'published',
        reported: false,
        createdAt: '2026-12-10',
        updatedAt: '2026-12-10',
      },
      {
        reviewId: 'rev_3',
        bookingId: 'bkg_3',
        bookingReference: 'SRT-100003',
        customerId: 'cust_3',
        customerName: 'Spam',
        driverId: 'drv_1',
        driverName: 'Suresh Reddy',
        rating: 1,
        comment: 'Hidden spam review',
        tags: [],
        status: 'hidden',
        reported: true,
        createdAt: '2026-12-10',
        updatedAt: '2026-12-10',
      },
    ];

    const summary = computeDriverRatingSummary(reviews, 4.9);
    expect(summary.publishedCount).toBe(2);
    expect(summary.averageRating).toBe(4.5);
    expect(summary.starsBreakdown[5]).toBe(1);
    expect(summary.starsBreakdown[4]).toBe(1);
    expect(summary.starsBreakdown[1]).toBe(0);

    const emptySummary = computeDriverRatingSummary([], 4.8);
    expect(emptySummary.publishedCount).toBe(0);
    expect(emptySummary.averageRating).toBe(4.8);
  });

  it('filters bookings accurately and aggregates operations analytics KPIs', () => {
    const nowMs = Date.UTC(2026, 11, 11, 6, 0, 0); // 2026-12-11 IST
    const bookings: BookingRecord[] = [
      {
        bookingId: 'bkg_a',
        bookingReference: 'SRT-200001',
        customerId: 'cust_1',
        vehicleId: 'veh_1',
        vehicleSummary: 'Hyundai Creta',
        bookingType: 'hourly',
        city: 'Hyderabad',
        pickupAddress: 'Road No 12, Banjara Hills',
        pickupArea: 'Banjara Hills',
        bookingDate: '2026-12-11',
        pickupTime: '09:00',
        estimatedDurationHours: 4,
        estimatedFare: 899,
        finalFare: 950,
        assignedDriverId: 'drv_1',
        assignedDriverName: 'Suresh Reddy',
        bookingStatus: 'payment_completed',
        paymentStatus: 'paid',
        createdAt: '2026-12-11',
        updatedAt: '2026-12-11',
      },
      {
        bookingId: 'bkg_b',
        bookingReference: 'SRT-200002',
        customerId: 'cust_1',
        vehicleId: 'veh_1',
        vehicleSummary: 'Hyundai Creta',
        bookingType: 'one_way',
        city: 'Hyderabad',
        pickupAddress: 'Mindspace, HITEC City',
        pickupArea: 'HITEC City',
        bookingDate: '2026-11-01',
        pickupTime: '14:00',
        estimatedDurationHours: 2,
        estimatedFare: 599,
        assignedDriverId: 'drv_2',
        assignedDriverName: 'Ramesh Rao',
        bookingStatus: 'cancelled',
        paymentStatus: 'pending',
        createdAt: '2026-11-01',
        updatedAt: '2026-11-01',
      },
    ];

    const todayOnly = filterBookingsForReport(bookings, { dateRange: 'today', nowMs });
    expect(todayOnly).toHaveLength(1);
    expect(todayOnly[0].bookingId).toBe('bkg_a');

    const zoneFiltered = filterBookingsForReport(bookings, { zone: 'Banjara Hills' });
    expect(zoneFiltered).toHaveLength(1);

    const payments: PaymentRecord[] = [
      {
        paymentId: 'pay_bkg_a',
        bookingId: 'bkg_a',
        bookingReference: 'SRT-200001',
        customerId: 'cust_1',
        driverId: 'drv_1',
        amount: 950,
        rideSubtotalInr: 800,
        platformFeeInr: 100,
        gstInr: 50,
        platformCommissionInr: 160,
        driverNetEarningsInr: 640,
        currency: 'INR',
        paymentGateway: 'razorpay',
        gatewayOrderId: 'order_bkg_a',
        paymentMethod: 'upi',
        paymentStatus: 'captured',
        createdAt: '2026-12-11',
        updatedAt: '2026-12-11',
      },
    ];

    const earnings: DriverEarningRecord[] = [
      {
        earningId: 'earn_bkg_a',
        driverId: 'drv_1',
        bookingId: 'bkg_a',
        bookingReference: 'SRT-200001',
        grossFare: 950,
        rideSubtotalInr: 800,
        platformCommission: 160,
        deductions: 150,
        netEarnings: 640,
        earningStatus: 'available',
        createdAt: '2026-12-11',
        updatedAt: '2026-12-11',
      },
    ];

    const payouts: PayoutRecord[] = [
      {
        payoutId: 'payo_1',
        driverId: 'drv_1',
        driverName: 'Suresh Reddy',
        amount: 500,
        payoutMethod: 'upi',
        accountHint: 'suresh@okicici',
        earningIds: ['earn_old'],
        payoutStatus: 'processed',
        createdAt: '2026-12-10',
        updatedAt: '2026-12-10',
      },
    ];

    const drivers: DriverProfile[] = [
      {
        driverId: 'drv_1',
        uid: 'drv_1',
        fullName: 'Suresh Reddy',
        city: 'Hyderabad',
        experienceYears: 5,
        languages: ['Telugu', 'English'],
        serviceAreas: ['Banjara Hills'],
        transmissionCapabilities: ['automatic'],
        verificationStatus: 'verified',
        availabilityStatus: 'online',
        averageRating: 4.8,
        totalTrips: 10,
        createdAt: '2026-12-01',
        updatedAt: '2026-12-11',
      },
    ];

    const users: UserProfile[] = [
      {
        uid: 'cust_1',
        role: 'customer',
        fullName: 'Ananya',
        city: 'Hyderabad',
        accountStatus: 'active',
        phoneVerified: true,
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    ];

    const report = buildOperationsAnalyticsReport({
      bookings,
      payments,
      driverEarnings: earnings,
      payouts,
      drivers,
      users,
    });

    expect(report.totalBookings).toBe(2);
    expect(report.completedBookings).toBe(1);
    expect(report.cancelledOrExpiredBookings).toBe(1);
    expect(report.completionRatePercent).toBe(50);
    expect(report.cancellationRatePercent).toBe(50);
    expect(report.grossBookingValueInr).toBe(950);
    expect(report.capturedRevenueInr).toBe(950);
    expect(report.platformCommissionInr).toBe(160);
    expect(report.driverNetEarningsInr).toBe(640);
    expect(report.payoutsProcessedInr).toBe(500);
    expect(report.driverPerformance[0].netEarningsInr).toBe(640);
    expect(report.customerActivity[0].totalSpendInr).toBe(950);
    expect(report.zoneBreakdown).toHaveLength(2);
  });
});
