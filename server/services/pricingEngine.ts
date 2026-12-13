import type { BookingCategory, FareEstimateBreakdown, PricingRule } from '../../src/types/domain.ts';

export const DEFAULT_HYDERABAD_PRICING_RULES: Record<BookingCategory, PricingRule> = {
  hourly: {
    ruleId: 'hyd_hourly',
    city: 'Hyderabad',
    bookingType: 'hourly',
    label: 'Hourly Chauffeur',
    baseFareInr: 249,
    hourlyRateInr: 149,
    includedHours: 1,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
  one_way: {
    ruleId: 'hyd_one_way',
    city: 'Hyderabad',
    bookingType: 'one_way',
    label: 'One-Way City Drop',
    baseFareInr: 349,
    hourlyRateInr: 159,
    includedHours: 2,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
  round_trip: {
    ruleId: 'hyd_round_trip',
    city: 'Hyderabad',
    bookingType: 'round_trip',
    label: 'Round Trip',
    baseFareInr: 449,
    hourlyRateInr: 139,
    includedHours: 3,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 120,
    active: true,
  },
  half_day: {
    ruleId: 'hyd_half_day',
    city: 'Hyderabad',
    bookingType: 'half_day',
    label: 'Half-Day Package (4 hrs)',
    baseFareInr: 549,
    hourlyRateInr: 135,
    includedHours: 4,
    nightSurchargeInr: 150,
    platformFeePercent: 7,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 149,
    active: true,
  },
  full_day: {
    ruleId: 'hyd_full_day',
    city: 'Hyderabad',
    bookingType: 'full_day',
    label: 'Full-Day Package (8 hrs)',
    baseFareInr: 999,
    hourlyRateInr: 129,
    includedHours: 8,
    nightSurchargeInr: 200,
    platformFeePercent: 7,
    commissionPercent: 16,
    gstPercent: 5,
    cancellationFeeInr: 199,
    active: true,
  },
  scheduled: {
    ruleId: 'hyd_scheduled',
    city: 'Hyderabad',
    bookingType: 'scheduled',
    label: 'Scheduled Advance',
    baseFareInr: 299,
    hourlyRateInr: 149,
    includedHours: 1,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
};

export interface EstimateRequestInput {
  bookingType: BookingCategory;
  durationHours: number;
  pickupHour24?: number;
  ruleOverride?: Partial<PricingRule>;
}

export function sanitizeRuleOverride(
  bookingType: BookingCategory,
  ruleOverride?: Partial<PricingRule>,
): PricingRule {
  const baseRule = DEFAULT_HYDERABAD_PRICING_RULES[bookingType];
  if (!ruleOverride) return baseRule;

  const minBaseFare = Math.round(baseRule.baseFareInr * 0.5);
  const minHourlyRate = Math.round(baseRule.hourlyRateInr * 0.5);

  return {
    ...baseRule,
    ...(typeof ruleOverride.baseFareInr === 'number' && Number.isFinite(ruleOverride.baseFareInr)
      ? { baseFareInr: Math.max(minBaseFare, Math.min(50000, Math.round(ruleOverride.baseFareInr))) }
      : {}),
    ...(typeof ruleOverride.hourlyRateInr === 'number' && Number.isFinite(ruleOverride.hourlyRateInr)
      ? { hourlyRateInr: Math.max(minHourlyRate, Math.min(10000, Math.round(ruleOverride.hourlyRateInr))) }
      : {}),
    ...(typeof ruleOverride.includedHours === 'number' && Number.isFinite(ruleOverride.includedHours)
      ? { includedHours: Math.max(1, Math.min(24, Math.round(ruleOverride.includedHours))) }
      : {}),
    ...(typeof ruleOverride.nightSurchargeInr === 'number' && Number.isFinite(ruleOverride.nightSurchargeInr)
      ? { nightSurchargeInr: Math.max(0, Math.min(5000, Math.round(ruleOverride.nightSurchargeInr))) }
      : {}),
    ...(typeof ruleOverride.platformFeePercent === 'number' && Number.isFinite(ruleOverride.platformFeePercent)
      ? { platformFeePercent: Math.max(0, Math.min(40, ruleOverride.platformFeePercent)) }
      : {}),
    ...(typeof ruleOverride.commissionPercent === 'number' && Number.isFinite(ruleOverride.commissionPercent)
      ? { commissionPercent: Math.max(0, Math.min(50, ruleOverride.commissionPercent)) }
      : {}),
    ...(typeof ruleOverride.gstPercent === 'number' && Number.isFinite(ruleOverride.gstPercent)
      ? { gstPercent: Math.max(baseRule.gstPercent, Math.min(28, ruleOverride.gstPercent)) }
      : {}),
    ...(typeof ruleOverride.cancellationFeeInr === 'number' && Number.isFinite(ruleOverride.cancellationFeeInr)
      ? { cancellationFeeInr: Math.max(0, Math.min(5000, Math.round(ruleOverride.cancellationFeeInr))) }
      : {}),
  };
}

export function calculateFareEstimate(input: EstimateRequestInput): FareEstimateBreakdown {
  const rule = sanitizeRuleOverride(input.bookingType, input.ruleOverride);

  const durationHours = Math.max(1, Math.min(24, Math.round(input.durationHours)));
  const extraHours = Math.max(0, durationHours - rule.includedHours);
  const extraHoursChargeInr = extraHours * rule.hourlyRateInr;

  const hour = input.pickupHour24 ?? 10;
  const isNightWindow = hour >= 22 || hour < 6;
  const nightSurchargeInr = isNightWindow ? rule.nightSurchargeInr : 0;

  const rideSubtotal = rule.baseFareInr + extraHoursChargeInr + nightSurchargeInr;
  const platformFeeInr = Math.round((rideSubtotal * rule.platformFeePercent) / 100);
  const taxableSubtotal = rideSubtotal + platformFeeInr;
  const gstInr = Math.round((taxableSubtotal * rule.gstPercent) / 100);
  const totalEstimatedFareInr = taxableSubtotal + gstInr;

  const platformCommissionInr = Math.round((rideSubtotal * rule.commissionPercent) / 100);
  const driverEstimatedEarningsInr = Math.max(0, rideSubtotal - platformCommissionInr);

  return {
    currency: 'INR',
    bookingType: input.bookingType,
    durationHours,
    isNightWindow,
    baseFareInr: rule.baseFareInr,
    extraHoursChargeInr,
    nightSurchargeInr,
    platformFeeInr,
    gstInr,
    totalEstimatedFareInr,
    driverEstimatedEarningsInr,
    platformCommissionInr,
    cancellationPolicyNote: `Free cancellation before driver dispatch. ₹${rule.cancellationFeeInr} cancellation fee applies once a driver is en route.`,
  };
}
