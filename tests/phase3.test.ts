import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  searchHyderabadLocations,
  validatePickupWithinServiceAreas,
} from '../server/services/locationService';
import { matchEligibleDrivers, type DriverMatchCandidate } from '../server/services/matchingEngine';
import { calculateFareEstimate } from '../server/services/pricingEngine';
import { validateBookingTransition } from '../server/services/stateMachine';
import { HYDERABAD_DEFAULT_ZONES } from '../src/services/firestore';

describe('Phase 3 — Hyderabad Location Search & Service Area Validation', () => {
  it('returns curated Hyderabad & Secunderabad localities for matching queries', () => {
    const banjara = searchHyderabadLocations('Banjara');
    expect(banjara.length).toBeGreaterThan(0);
    expect(banjara[0].zone).toBe('Banjara Hills');

    const airport = searchHyderabadLocations('RGIA');
    expect(airport.some((l) => l.zone === 'Shamshabad Airport')).toBe(true);
  });

  it('approves pickups inside active Hyderabad zones and blocks out-of-city requests', () => {
    const valid = validatePickupWithinServiceAreas(
      'Road No 12, Banjara Hills, Hyderabad',
      undefined,
      HYDERABAD_DEFAULT_ZONES,
    );
    expect(valid.supported).toBe(true);
    expect(valid.matchedZone).toBe('Banjara Hills');

    const outsideCity = validatePickupWithinServiceAreas(
      'Indiranagar 100 Feet Road, Bengaluru',
      undefined,
      HYDERABAD_DEFAULT_ZONES,
    );
    expect(outsideCity.supported).toBe(false);
    expect(outsideCity.reason).toContain('Hyderabad & Secunderabad only');
  });

  it('blocks bookings when all service areas are paused by admin', () => {
    const pausedZones = HYDERABAD_DEFAULT_ZONES.map((z) => ({ ...z, active: false }));
    const res = validatePickupWithinServiceAreas('HITEC City, Hyderabad', undefined, pausedZones);
    expect(res.supported).toBe(false);
    expect(res.reason).toContain('paused');
  });
});

describe('Phase 3 — Driver Matching Engine', () => {
  const baseCandidates: DriverMatchCandidate[] = [
    {
      driverId: 'drv_verified_banjara',
      fullName: 'Ramesh Goud',
      experienceYears: 7,
      averageRating: 4.9,
      totalTrips: 140,
      serviceAreas: ['Banjara Hills', 'Jubilee Hills'],
      transmissionCapabilities: ['manual', 'automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_verified_hitec',
      fullName: 'Suresh Reddy',
      experienceYears: 5,
      averageRating: 4.7,
      totalTrips: 82,
      serviceAreas: ['HITEC City', 'Gachibowli'],
      transmissionCapabilities: ['automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_unverified',
      fullName: 'Pending Driver',
      experienceYears: 10,
      averageRating: 5.0,
      totalTrips: 200,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual', 'automatic'],
      verificationStatus: 'under_review',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_offline',
      fullName: 'Offline Driver',
      experienceYears: 6,
      averageRating: 4.8,
      totalTrips: 90,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual', 'automatic'],
      verificationStatus: 'verified',
      availabilityStatus: 'offline',
      city: 'Hyderabad',
    },
    {
      driverId: 'drv_manual_only',
      fullName: 'Manual Only Driver',
      experienceYears: 8,
      averageRating: 4.8,
      totalTrips: 110,
      serviceAreas: ['Banjara Hills'],
      transmissionCapabilities: ['manual'],
      verificationStatus: 'verified',
      availabilityStatus: 'online',
      city: 'Hyderabad',
    },
  ];

  it('strictly filters out unverified, offline, and transmission-incompatible drivers', () => {
    const matches = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates: baseCandidates,
    });

    const matchedIds = matches.map((m) => m.driverId);
    expect(matchedIds).toEqual(['drv_verified_banjara', 'drv_verified_hitec']);
    expect(matchedIds).not.toContain('drv_unverified');
    expect(matchedIds).not.toContain('drv_offline');
    expect(matchedIds).not.toContain('drv_manual_only');
  });

  it('excludes drivers who previously declined or timed out on retry', () => {
    const matches = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates: baseCandidates,
      excludeDriverIds: ['drv_verified_banjara'],
    });
    expect(matches.map((m) => m.driverId)).toEqual(['drv_verified_hitec']);
  });
});

describe('Phase 3 — Server Pricing & Booking Lifecycle State Machine', () => {
  it('computes server-controlled INR fare, GST, and driver earnings', () => {
    const est = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 3,
      pickupHour24: 23, // night window
    });
    // Base 249 + 2 extra hrs * 149 (298) + night 150 = 697 subtotal
    expect(est.isNightWindow).toBe(true);
    expect(est.baseFareInr).toBe(249);
    expect(est.extraHoursChargeInr).toBe(298);
    expect(est.nightSurchargeInr).toBe(150);
    expect(est.totalEstimatedFareInr).toBeGreaterThan(697);
    expect(est.driverEstimatedEarningsInr).toBeLessThan(697);
  });

  it('supports Phase 3 matching, expiry, acceptance, and driver release transitions', () => {
    expect(
      validateBookingTransition({
        from: 'requested',
        to: 'matching',
        actorRole: 'customer',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'matching',
        to: 'expired',
        actorRole: 'customer',
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'matching',
        to: 'accepted',
        actorRole: 'driver',
        driverVerified: true,
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'accepted',
        to: 'matching',
        actorRole: 'driver',
        driverVerified: true,
        driverAssigned: true,
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'expired',
        to: 'accepted',
        actorRole: 'driver',
        driverVerified: true,
      }).allowed,
    ).toBe(false);
  });
});

describe('Phase 3 — Firestore Rules Single-Winner Concurrency & Integrity', () => {
  const firestoreRules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('prevents two drivers from accepting the same booking by requiring !assignedDriverId', () => {
    expect(firestoreRules).toContain("!('assignedDriverId' in existing())");
    expect(firestoreRules).toContain("existing().bookingStatus in ['requested', 'matching']");
    expect(firestoreRules).toContain("incoming().bookingStatus == 'accepted'");
    expect(firestoreRules).toContain('incoming().assignedDriverId == request.auth.uid');
    expect(firestoreRules).toContain("verificationStatus == 'verified'");
  });

  it('blocks customers from dispatching booking_requests to unverified drivers or altering fare', () => {
    expect(firestoreRules).toContain(
      "get(/databases/$(database)/documents/drivers/$(incoming().driverId)).data.verificationStatus == 'verified'",
    );
    expect(firestoreRules).toContain('incoming().estimatedFare == existing().estimatedFare');
  });
});
