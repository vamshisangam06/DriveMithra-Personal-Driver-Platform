import { describe, expect, it } from 'vitest';
import { calculateFareEstimate } from '../server/services/pricingEngine';
import { validateBookingTransition } from '../server/services/stateMachine';
import {
  bookingDraftSchema,
  customerOnboardingSchema,
  driverOnboardingSchema,
  vehicleSchema,
} from '../src/utils/validation';

describe('Phase 1 — Booking State Machine', () => {
  it('allows customer to cancel a requested booking', () => {
    const res = validateBookingTransition({
      from: 'requested',
      to: 'cancelled',
      actorRole: 'customer',
    });
    expect(res.allowed).toBe(true);
  });

  it('rejects starting trip without OTP verification', () => {
    const res = validateBookingTransition({
      from: 'arrived',
      to: 'in_progress',
      actorRole: 'driver',
      driverAssigned: true,
      otpVerified: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('OTP');
  });

  it('allows driver to start trip once driver is assigned and OTP is verified', () => {
    const res = validateBookingTransition({
      from: 'arrived',
      to: 'in_progress',
      actorRole: 'driver',
      driverAssigned: true,
      otpVerified: true,
    });
    expect(res.allowed).toBe(true);
  });

  it('rejects customer marking a booking completed', () => {
    const res = validateBookingTransition({
      from: 'in_progress',
      to: 'completed',
      actorRole: 'customer',
      driverAssigned: true,
    });
    expect(res.allowed).toBe(false);
  });

  it('rejects restarting a cancelled booking for non-admin', () => {
    const res = validateBookingTransition({
      from: 'cancelled',
      to: 'requested',
      actorRole: 'customer',
    });
    expect(res.allowed).toBe(false);
  });
});

describe('Phase 1 — Server Pricing Engine (INR / Hyderabad)', () => {
  it('computes base + extra hours + fees + driver net earnings for 6h hourly booking', () => {
    const estimate = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 6,
      pickupHour24: 14,
    });
    expect(estimate.currency).toBe('INR');
    expect(estimate.isNightWindow).toBe(false);
    expect(estimate.nightSurchargeInr).toBe(0);
    // base 249 + 5*149 = 994 rideSubtotal
    expect(estimate.baseFareInr).toBe(249);
    expect(estimate.extraHoursChargeInr).toBe(745);
    expect(estimate.totalEstimatedFareInr).toBeGreaterThan(994);
    expect(estimate.driverEstimatedEarningsInr + estimate.platformCommissionInr).toBe(994);
  });

  it('applies night surcharge between 22:00 and 05:59', () => {
    const night = calculateFareEstimate({
      bookingType: 'half_day',
      durationHours: 4,
      pickupHour24: 23,
    });
    expect(night.isNightWindow).toBe(true);
    expect(night.nightSurchargeInr).toBe(150);
  });
});

describe('Phase 1 — Validation Schemas', () => {
  it('validates Hyderabad customer onboarding', () => {
    const parsed = customerOnboardingSchema.safeParse({
      fullName: 'Karthik Reddy',
      phoneNumber: '+91 98490 12345',
      city: 'Hyderabad',
      defaultAddress: 'Road No 12, Banjara Hills, Hyderabad',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects invalid Aadhaar last-4 digits on driver onboarding', () => {
    const parsed = driverOnboardingSchema.safeParse({
      fullName: 'Srinivas Rao',
      phoneNumber: '+91 90001 54321',
      city: 'Hyderabad',
      experienceYears: 5,
      languages: ['Telugu', 'English'],
      serviceAreas: ['HITEC City'],
      transmissionCapabilities: ['manual', 'automatic'],
      licenceNumber: 'TS0920190012345',
      licenceExpiry: '2030-12-31',
      aadhaarLast4: '12AB',
    });
    expect(parsed.success).toBe(false);
  });

  it('normalizes vehicle registration number to uppercase and validates format', () => {
    const parsed = vehicleSchema.safeParse({
      vehicleType: 'suv',
      brand: 'Hyundai',
      model: 'Creta',
      registrationNumber: 'ts 09 ea 4321',
      transmissionType: 'automatic',
      fuelType: 'petrol',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.registrationNumber).toBe('TS 09 EA 4321');
    }
  });

  it('rejects out-of-range duration hours on booking draft', () => {
    const parsed = bookingDraftSchema.safeParse({
      vehicleId: 'veh_123',
      bookingType: 'hourly',
      pickupAddress: 'Gachibowli, Hyderabad',
      bookingDate: '2026-12-12',
      pickupTime: '10:00',
      estimatedDurationHours: 48,
    });
    expect(parsed.success).toBe(false);
  });
});
