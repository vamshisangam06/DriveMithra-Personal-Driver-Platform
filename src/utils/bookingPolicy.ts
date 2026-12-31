import type { BookingRecord } from '../types/domain';

export const RESCHEDULE_MIN_NOTICE_MINUTES = 120;
export const RESCHEDULE_ALLOWED_STATUSES = [
  'requested',
  'matching',
  'accepted',
  'driver_arriving',
] as const;

export interface RescheduleEligibility {
  allowed: boolean;
  minutesUntilPickup: number | null;
  reason?: string;
}

/**
 * Parses a local booking date (YYYY-MM-DD) and time (HH:MM) into epoch ms.
 */
export function parsePickupTimestampMs(bookingDate: string, pickupTime: string): number | null {
  const cleanDate = (bookingDate || '').trim();
  const cleanTime = (pickupTime || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanTime)) {
    return null;
  }
  const ms = new Date(`${cleanDate}T${cleanTime}:00`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Enforces DriveMithra's Hyderabad booking policy:
 * Free reschedule up to 2 hours (120 minutes) before scheduled pickup,
 * only while the booking has not yet arrived, started, completed, or closed.
 */
export function evaluateRescheduleEligibility(
  booking: Pick<BookingRecord, 'bookingStatus' | 'bookingDate' | 'pickupTime'>,
  nowMs = Date.now(),
): RescheduleEligibility {
  if (!(RESCHEDULE_ALLOWED_STATUSES as readonly string[]).includes(booking.bookingStatus)) {
    return {
      allowed: false,
      minutesUntilPickup: null,
      reason: 'Only upcoming bookings before chauffeur arrival can be rescheduled.',
    };
  }

  const pickupMs = parsePickupTimestampMs(booking.bookingDate, booking.pickupTime);
  if (pickupMs === null) {
    return {
      allowed: true,
      minutesUntilPickup: null,
    };
  }

  const minutesUntilPickup = Math.floor((pickupMs - nowMs) / 60_000);
  if (minutesUntilPickup < RESCHEDULE_MIN_NOTICE_MINUTES) {
    return {
      allowed: false,
      minutesUntilPickup,
      reason:
        minutesUntilPickup <= 0
          ? 'Pickup time has already passed. Please contact support or book a new ride.'
          : `Free rescheduling closes 2 hours before pickup (${Math.max(minutesUntilPickup, 0)} min remaining). Please contact support or cancel under standard policy.`,
    };
  }

  return {
    allowed: true,
    minutesUntilPickup,
  };
}

/**
 * Validates the customer's newly selected reschedule slot.
 */
export function validateRescheduleSlot(
  newBookingDate: string,
  newPickupTime: string,
  nowMs = Date.now(),
): string | null {
  const cleanDate = newBookingDate.trim();
  const cleanTime = newPickupTime.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return 'Please choose a valid pickup date (YYYY-MM-DD).';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanTime)) {
    return 'Please choose a valid pickup time (HH:MM).';
  }
  const targetMs = parsePickupTimestampMs(cleanDate, cleanTime);
  if (targetMs === null || targetMs < nowMs + 15 * 60_000) {
    return 'Rescheduled pickup must be at least 15 minutes from now.';
  }
  return null;
}

/**
 * Privacy helper: derives a broad area/zone label without exposing house numbers or street details.
 */
export function redactAddressToZone(address?: string, city = 'Hyderabad'): string {
  const cleaned = (address || '').trim();
  if (!cleaned) return city;
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^\d{6}$/.test(p));
  if (parts.length >= 2) {
    return parts[parts.length - 1]!.slice(0, 64);
  }
  // If single segment contains street/door numbers, strip leading digits and fall back to city
  const withoutNumbers = cleaned.replace(/\b(plot|flat|house|road|rd|no|tower|block|floor)\b\.?\s*[a-z0-9/-]*/gi, '').replace(/\d+/g, '').trim();
  return withoutNumbers.length >= 3 ? withoutNumbers.slice(0, 48) : city;
}
