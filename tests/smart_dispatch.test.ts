import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  estimateDriverEtaMinutes,
  matchEligibleDrivers,
  type DriverMatchCandidate,
} from '../server/services/matchingEngine';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const CANDIDATES: DriverMatchCandidate[] = [
  {
    driverId: 'drv_near',
    fullName: 'Near Chauffeur',
    experienceYears: 6,
    averageRating: 4.8,
    totalTrips: 120,
    serviceAreas: ['Banjara Hills'],
    transmissionCapabilities: ['manual', 'automatic'],
    verificationStatus: 'verified',
    availabilityStatus: 'online',
    city: 'Hyderabad',
  },
  {
    driverId: 'drv_far',
    fullName: 'Airport Chauffeur',
    experienceYears: 9,
    averageRating: 4.9,
    totalTrips: 210,
    serviceAreas: ['Shamshabad Airport'],
    transmissionCapabilities: ['manual', 'automatic'],
    verificationStatus: 'verified',
    availabilityStatus: 'online',
    city: 'Hyderabad',
  },
  {
    driverId: 'drv_offline',
    fullName: 'Offline Chauffeur',
    experienceYears: 5,
    averageRating: 4.7,
    totalTrips: 40,
    serviceAreas: ['Banjara Hills'],
    transmissionCapabilities: ['manual', 'automatic'],
    verificationStatus: 'verified',
    availabilityStatus: 'offline',
    city: 'Hyderabad',
  },
];

describe('Milestone 2.7 — Smart Booking & Dispatch', () => {
  it('enforces configurable maxRadiusKm and returns realistic ETA minutes', () => {
    const strictRadius = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates: CANDIDATES,
      maxRadiusKm: 10,
    });
    expect(strictRadius.map((d) => d.driverId)).toEqual(['drv_near']);
    expect(strictRadius[0].estimatedEtaMinutes).toBe(
      estimateDriverEtaMinutes(strictRadius[0].distanceKm),
    );
    expect(strictRadius[0].estimatedEtaMinutes).toBeGreaterThanOrEqual(4);

    const wideRadius = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates: CANDIDATES,
      maxRadiusKm: 30,
    });
    expect(wideRadius.map((d) => d.driverId)).toEqual(['drv_near', 'drv_far']);
    expect(wideRadius[1].estimatedEtaMinutes).toBeGreaterThan(wideRadius[0].estimatedEtaMinutes);
  });

  it('prioritizes preferred driver when eligible and within radius', () => {
    const matched = matchEligibleDrivers({
      city: 'Hyderabad',
      pickupZone: 'Banjara Hills',
      pickupCoords: { lat: 17.4156, lng: 78.4347 },
      vehicleTransmission: 'automatic',
      candidates: CANDIDATES,
      preferredDriverId: 'drv_far',
      maxRadiusKm: 30,
    });
    expect(matched[0].driverId).toBe('drv_far');
    expect(matched[0].preferred).toBe(true);
  });

  it('wires dispatchConfig and outsideRadius audit counts through the API and client service', () => {
    const api = read('server/routes/api.ts');
    expect(api).toContain('dispatchConfig:');
    expect(api).toContain('maxRadiusKm: configuredRadiusKm');
    expect(api).toContain('outsideRadius: 0');
    expect(api).toContain('appliedDispatchConfig:');

    const fsSvc = read('src/services/firestore.ts');
    expect(fsSvc).toContain('matchingWindowMinutes: sysCfg.matchingWindowMinutes');
    expect(fsSvc).toContain('autoDispatchRadiusKm: sysCfg.autoDispatchRadiusKm');
    expect(fsSvc).toContain('export async function rescheduleCustomerBooking');
    expect(fsSvc).toContain('Driver declined dispatch offer;');
  });

  it('hardens customer booking rescheduling in Firestore rules and exposes Reschedule UI', () => {
    const rules = read('firestore.rules');
    expect(rules).toContain(
      "existing().bookingStatus in ['requested', 'matching', 'accepted', 'driver_arriving']",
    );
    expect(rules).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['bookingDate', 'pickupTime', 'updatedAt'])",
    );

    const customer = read('src/pages/CustomerDashboard.tsx');
    expect(customer).toContain('rescheduleCustomerBooking');
    expect(customer).toContain('Reschedule Booking');
    expect(customer).toContain('Re-matching after driver release:');
  });

  it('keeps booking create/update payloads aligned with Firestore rules and surfaces operationType', () => {
    const rules = read('firestore.rules');
    const hasAllMatch = rules.match(/function isValidBooking\(data\)[\s\S]*?hasAll\(\[([^\]]+)\]/);
    const hasOnlyMatch = rules.match(/function isValidBooking\(data\)[\s\S]*?hasOnly\(\[([^\]]+)\]/);
    expect(hasAllMatch).toBeTruthy();
    expect(hasOnlyMatch).toBeTruthy();

    const extract = (raw: string) =>
      new Set((raw.match(/'([^']+)'/g) ?? []).map((s) => s.slice(1, -1)));
    const hasAll = extract(hasAllMatch![1]);
    const hasOnly = extract(hasOnlyMatch![1]);

    const createPayloadFields = [
      'bookingId',
      'bookingReference',
      'customerId',
      'vehicleId',
      'vehicleSummary',
      'vehicleTransmission',
      'bookingType',
      'city',
      'pickupAddress',
      'pickupArea',
      'pickupLat',
      'pickupLng',
      'destinationAddress',
      'destinationLat',
      'destinationLng',
      'bookingDate',
      'pickupTime',
      'estimatedDurationHours',
      'estimatedFare',
      'driverEstimatedEarnings',
      'bookingStatus',
      'paymentStatus',
      'matchingExpiresAtMs',
      'specialInstructions',
      'preferredDriverId',
      'preferredDriverName',
      'createdAt',
      'updatedAt',
    ];
    for (const key of hasAll) {
      expect(createPayloadFields).toContain(key);
    }
    for (const key of createPayloadFields) {
      expect(hasOnly.has(key)).toBe(true);
    }

    const fsSvc = read('src/services/firestore.ts');
    expect(fsSvc).toContain('.slice(0, 120)');
    expect(fsSvc).toContain('.slice(0, 80)');
    expect(fsSvc).toContain('Payment order amount (₹${existingAmount}) no longer matches');
    expect(fsSvc).toContain('handleFirestoreError(error, OperationType.WRITE, batchPath);');

    const primitives = read('src/components/ui/Primitives.tsx');
    expect(primitives).toContain('${parsed.operationType} on ${parsed.path}');
  });
});
