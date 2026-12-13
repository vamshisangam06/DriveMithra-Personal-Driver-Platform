import type { BookingStatus, UserRole } from '../../src/types/domain.ts';

export const TERMINAL_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'cancelled',
  'expired',
  'rejected',
  'refunded',
]);

const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  requested: ['matching', 'accepted', 'cancelled', 'expired'],
  matching: ['accepted', 'rejected', 'cancelled', 'expired'],
  accepted: ['driver_arriving', 'matching', 'cancelled'],
  driver_arriving: ['arrived', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'payment_pending'],
  completed: ['payment_pending', 'payment_completed', 'payment_failed'],
  payment_pending: ['payment_completed', 'payment_failed'],
  payment_failed: ['payment_pending', 'payment_completed', 'cancelled'],
  payment_completed: ['refund_pending'],
  refund_pending: ['refunded', 'payment_completed'],
  cancelled: [],
  expired: [],
  rejected: [],
  refunded: [],
};

const ACTOR_ALLOWED_TARGETS: Record<UserRole, ReadonlySet<BookingStatus>> = {
  customer: new Set([
    'matching',
    'cancelled',
    'expired',
    'payment_pending',
    'payment_completed',
    'payment_failed',
    'refund_pending',
  ]),
  driver: new Set([
    'accepted',
    'rejected',
    'matching',
    'driver_arriving',
    'arrived',
    'in_progress',
    'completed',
  ]),
  admin: new Set([
    'matching',
    'accepted',
    'driver_arriving',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'expired',
    'rejected',
    'payment_pending',
    'payment_completed',
    'payment_failed',
    'refund_pending',
    'refunded',
  ]),
  super_admin: new Set([
    'matching',
    'accepted',
    'driver_arriving',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'expired',
    'rejected',
    'payment_pending',
    'payment_completed',
    'payment_failed',
    'refund_pending',
    'refunded',
  ]),
};

export interface TransitionCheckInput {
  from: BookingStatus;
  to: BookingStatus;
  actorRole: UserRole;
  otpVerified?: boolean;
  driverAssigned?: boolean;
  driverVerified?: boolean;
}

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface DriverEligibilityResult {
  canGoOnline: boolean;
  canAcceptBookings: boolean;
  reason?: string;
}

export function evaluateDriverBookingEligibility(
  verificationStatus: string,
  availabilityStatus: string,
): DriverEligibilityResult {
  if (verificationStatus !== 'verified') {
    return {
      canGoOnline: false,
      canAcceptBookings: false,
      reason: `Driver verification status is "${verificationStatus}". Admin approval is required before going online or accepting bookings.`,
    };
  }
  if (availabilityStatus === 'suspended') {
    return {
      canGoOnline: false,
      canAcceptBookings: false,
      reason: 'Driver account is suspended.',
    };
  }
  if (availabilityStatus !== 'online') {
    return {
      canGoOnline: true,
      canAcceptBookings: false,
      reason: 'Switch duty status to Online to receive and accept bookings.',
    };
  }
  return {
    canGoOnline: true,
    canAcceptBookings: true,
  };
}

export function validateBookingTransition(input: TransitionCheckInput): TransitionCheckResult {
  const {
    from,
    to,
    actorRole,
    otpVerified = false,
    driverAssigned = false,
    driverVerified = true,
  } = input;

  if (from === to) {
    return { allowed: false, reason: 'Booking is already in the requested status.' };
  }

  if (TERMINAL_BOOKING_STATUSES.has(from) && actorRole !== 'admin' && actorRole !== 'super_admin') {
    return { allowed: false, reason: `Cannot transition out of terminal status "${from}".` };
  }

  const validTargets = ALLOWED_TRANSITIONS[from] ?? [];
  if (!validTargets.includes(to)) {
    return { allowed: false, reason: `Transition from "${from}" to "${to}" is not permitted.` };
  }

  const actorTargets = ACTOR_ALLOWED_TARGETS[actorRole];
  if (!actorTargets || !actorTargets.has(to)) {
    return { allowed: false, reason: `Role "${actorRole}" is not authorized to set status "${to}".` };
  }

  if (
    actorRole === 'driver' &&
    !driverVerified &&
    (to === 'accepted' ||
      to === 'driver_arriving' ||
      to === 'arrived' ||
      to === 'in_progress' ||
      to === 'completed')
  ) {
    return {
      allowed: false,
      reason: 'Unverified drivers cannot accept or execute bookings.',
    };
  }

  if ((to === 'driver_arriving' || to === 'arrived' || to === 'in_progress' || to === 'completed') && !driverAssigned) {
    return { allowed: false, reason: 'A verified driver must be assigned before trip execution.' };
  }

  if (to === 'in_progress' && !otpVerified) {
    return { allowed: false, reason: 'Customer pickup OTP must be verified before starting the trip.' };
  }

  return { allowed: true };
}
