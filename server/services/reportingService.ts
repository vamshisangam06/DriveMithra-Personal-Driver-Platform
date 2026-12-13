import type {
  BookingRecord,
  DriverEarningRecord,
  DriverProfile,
  PaymentRecord,
  PayoutRecord,
  ReviewRecord,
  UserProfile,
} from '../../src/types/domain.ts';

export type ReportDateRange = 'all' | 'today' | '7d' | '30d';

export interface ReportFilterOptions {
  dateRange?: ReportDateRange;
  status?: string;
  driverId?: string;
  zone?: string;
  nowMs?: number;
}

export interface DriverRatingSummary {
  publishedCount: number;
  averageRating: number;
  starsBreakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface DriverPerformanceRow {
  driverId: string;
  fullName: string;
  verificationStatus: DriverProfile['verificationStatus'];
  availabilityStatus: DriverProfile['availabilityStatus'];
  assignedBookings: number;
  completedTrips: number;
  netEarningsInr: number;
  averageRating: number;
  reviewCount: number;
}

export interface CustomerActivityRow {
  customerId: string;
  fullName: string;
  city: string;
  totalBookings: number;
  completedTrips: number;
  totalSpendInr: number;
}

export interface ZoneBreakdownRow {
  zone: string;
  bookings: number;
  completed: number;
  grossFareInr: number;
}

export interface OperationsAnalyticsReport {
  totalBookings: number;
  completedBookings: number;
  cancelledOrExpiredBookings: number;
  activeBookings: number;
  completionRatePercent: number;
  cancellationRatePercent: number;
  grossBookingValueInr: number;
  capturedRevenueInr: number;
  platformCommissionInr: number;
  driverNetEarningsInr: number;
  payoutsProcessedInr: number;
  payoutsPendingInr: number;
  driverPerformance: DriverPerformanceRow[];
  customerActivity: CustomerActivityRow[];
  zoneBreakdown: ZoneBreakdownRow[];
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstDateString(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function computeDriverRatingSummary(
  reviews: ReviewRecord[],
  fallbackAverage = 5.0,
): DriverRatingSummary {
  const published = reviews.filter((r) => r.status === 'published');
  const starsBreakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  for (const r of published) {
    const rounded = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    starsBreakdown[rounded] += 1;
  }

  if (published.length === 0) {
    return {
      publishedCount: 0,
      averageRating: fallbackAverage,
      starsBreakdown,
    };
  }

  const total = published.reduce((sum, r) => sum + r.rating, 0);
  return {
    publishedCount: published.length,
    averageRating: Math.round((total / published.length) * 10) / 10,
    starsBreakdown,
  };
}

export function filterBookingsForReport(
  bookings: BookingRecord[],
  filters: ReportFilterOptions = {},
): BookingRecord[] {
  const nowMs = filters.nowMs ?? Date.now();
  const todayIst = toIstDateString(nowMs);
  const cutoff7d = toIstDateString(nowMs - 6 * 24 * 60 * 60 * 1000);
  const cutoff30d = toIstDateString(nowMs - 29 * 24 * 60 * 60 * 1000);

  return bookings.filter((b) => {
    if (filters.dateRange === 'today' && b.bookingDate !== todayIst) return false;
    if (filters.dateRange === '7d' && b.bookingDate < cutoff7d) return false;
    if (filters.dateRange === '30d' && b.bookingDate < cutoff30d) return false;
    if (filters.status && filters.status !== 'all' && b.bookingStatus !== filters.status) {
      return false;
    }
    if (filters.driverId && filters.driverId !== 'all' && b.assignedDriverId !== filters.driverId) {
      return false;
    }
    if (filters.zone && filters.zone !== 'all') {
      const target = filters.zone.toLowerCase();
      const areaMatch = (b.pickupArea ?? '').toLowerCase().includes(target);
      const addrMatch = b.pickupAddress.toLowerCase().includes(target);
      if (!areaMatch && !addrMatch) return false;
    }
    return true;
  });
}

const COMPLETED_STATUSES = new Set([
  'completed',
  'payment_pending',
  'payment_completed',
  'payment_failed',
  'refund_pending',
]);

const ACTIVE_STATUSES = new Set([
  'requested',
  'matching',
  'accepted',
  'driver_arriving',
  'arrived',
  'in_progress',
]);

export function buildOperationsAnalyticsReport(params: {
  bookings: BookingRecord[];
  payments: PaymentRecord[];
  driverEarnings: DriverEarningRecord[];
  payouts: PayoutRecord[];
  drivers: DriverProfile[];
  users: UserProfile[];
  reviews?: ReviewRecord[];
}): OperationsAnalyticsReport {
  const { bookings, payments, driverEarnings, payouts, drivers, users, reviews = [] } = params;
  const bookingIds = new Set(bookings.map((b) => b.bookingId));

  const totalBookings = bookings.length;
  const completedBookings = bookings.filter((b) => COMPLETED_STATUSES.has(b.bookingStatus)).length;
  const cancelledOrExpiredBookings = bookings.filter((b) =>
    ['cancelled', 'expired', 'rejected', 'refunded'].includes(b.bookingStatus),
  ).length;
  const activeBookings = bookings.filter((b) => ACTIVE_STATUSES.has(b.bookingStatus)).length;

  const completionRatePercent =
    totalBookings > 0 ? Math.round((completedBookings / totalBookings) * 100) : 0;
  const cancellationRatePercent =
    totalBookings > 0 ? Math.round((cancelledOrExpiredBookings / totalBookings) * 100) : 0;

  const grossBookingValueInr = bookings
    .filter((b) => !['cancelled', 'expired', 'rejected'].includes(b.bookingStatus))
    .reduce((sum, b) => sum + (b.finalFare ?? b.estimatedFare ?? 0), 0);

  const filteredPayments = payments.filter((p) => bookingIds.has(p.bookingId));
  const capturedPayments = filteredPayments.filter((p) => p.paymentStatus === 'captured');
  const capturedRevenueInr = capturedPayments.reduce((sum, p) => sum + p.amount, 0);
  const platformCommissionInr = capturedPayments.reduce(
    (sum, p) => sum + (p.platformCommissionInr ?? 0),
    0,
  );

  const filteredEarnings = driverEarnings.filter((e) => bookingIds.has(e.bookingId));
  const driverNetEarningsInr = filteredEarnings.reduce((sum, e) => sum + e.netEarnings, 0);

  const payoutsProcessedInr = payouts
    .filter((p) => p.payoutStatus === 'processed')
    .reduce((sum, p) => sum + p.amount, 0);
  const payoutsPendingInr = payouts
    .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
    .reduce((sum, p) => sum + p.amount, 0);

  const driverPerformance: DriverPerformanceRow[] = drivers
    .map((d) => {
      const dBookings = bookings.filter((b) => b.assignedDriverId === d.driverId);
      const dCompleted = dBookings.filter((b) => COMPLETED_STATUSES.has(b.bookingStatus)).length;
      const dEarn = filteredEarnings
        .filter((e) => e.driverId === d.driverId)
        .reduce((sum, e) => sum + e.netEarnings, 0);
      const dReviews = reviews.filter((r) => r.driverId === d.driverId && r.status === 'published');
      const ratingSummary = computeDriverRatingSummary(dReviews, d.averageRating);

      return {
        driverId: d.driverId,
        fullName: d.fullName,
        verificationStatus: d.verificationStatus,
        availabilityStatus: d.availabilityStatus,
        assignedBookings: dBookings.length,
        completedTrips: dCompleted,
        netEarningsInr: dEarn,
        averageRating: ratingSummary.averageRating,
        reviewCount: ratingSummary.publishedCount,
      };
    })
    .sort((a, b) => b.completedTrips - a.completedTrips || b.netEarningsInr - a.netEarningsInr);

  const customerUsers = users.filter((u) => u.role === 'customer');
  const customerActivity: CustomerActivityRow[] = customerUsers
    .map((u) => {
      const cBookings = bookings.filter((b) => b.customerId === u.uid);
      const cCompleted = cBookings.filter((b) => COMPLETED_STATUSES.has(b.bookingStatus)).length;
      const cSpend = capturedPayments
        .filter((p) => p.customerId === u.uid)
        .reduce((sum, p) => sum + p.amount, 0);
      return {
        customerId: u.uid,
        fullName: u.fullName,
        city: u.city,
        totalBookings: cBookings.length,
        completedTrips: cCompleted,
        totalSpendInr: cSpend,
      };
    })
    .sort((a, b) => b.totalBookings - a.totalBookings || b.totalSpendInr - a.totalSpendInr);

  const zoneMap = new Map<string, ZoneBreakdownRow>();
  for (const b of bookings) {
    const zone = b.pickupArea || 'Hyderabad Metro';
    const curr = zoneMap.get(zone) ?? { zone, bookings: 0, completed: 0, grossFareInr: 0 };
    curr.bookings += 1;
    if (COMPLETED_STATUSES.has(b.bookingStatus)) curr.completed += 1;
    if (!['cancelled', 'expired', 'rejected'].includes(b.bookingStatus)) {
      curr.grossFareInr += b.finalFare ?? b.estimatedFare ?? 0;
    }
    zoneMap.set(zone, curr);
  }
  const zoneBreakdown = Array.from(zoneMap.values()).sort((a, b) => b.bookings - a.bookings);

  return {
    totalBookings,
    completedBookings,
    cancelledOrExpiredBookings,
    activeBookings,
    completionRatePercent,
    cancellationRatePercent,
    grossBookingValueInr,
    capturedRevenueInr,
    platformCommissionInr,
    driverNetEarningsInr,
    payoutsProcessedInr,
    payoutsPendingInr,
    driverPerformance,
    customerActivity,
    zoneBreakdown,
  };
}
