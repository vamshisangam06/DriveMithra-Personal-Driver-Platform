import type {
  BookingRecord,
  DriverEarningRecord,
  DriverTipRecord,
  PaymentRecord,
  PayoutRecord,
} from '../types/domain';

export interface LedgerDiscrepancy {
  paymentId: string;
  bookingReference: string;
  recordedAmount: number;
  expectedAmount: number;
  diffInr: number;
}

export interface FinanceReconciliationInput {
  bookings: BookingRecord[];
  payments: PaymentRecord[];
  earnings: DriverEarningRecord[];
  payouts: PayoutRecord[];
  tips: DriverTipRecord[];
}

export interface FinanceReconciliationSummary {
  grossBookingValueInr: number;
  capturedGrossInr: number;
  platformCommissionInr: number;
  platformFeesInr: number;
  actualPlatformRevenueInr: number;
  gstCollectedInr: number;
  driverNetPoolInr: number;
  digitalTipsTotalInr: number;
  digitalTipsCount: number;
  payoutsPendingInr: number;
  payoutsProcessedInr: number;
  unsettledDriverBalanceInr: number;
  unpaidCompletedCount: number;
  refundedTotalInr: number;
  ledgerDiscrepancies: LedgerDiscrepancy[];
  reconciliationHealth: 'balanced' | 'attention';
}

const roundInr = (value: number): number => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Computes transparent financial reconciliation strictly separating
 * Gross Booking Value (GBV), Actual Platform Revenue (commission + platform fees),
 * GST pass-through, Driver Net Pool, Chauffeur Digital Tips, and Razorpay payouts.
 */
export function computeFinanceReconciliation({
  bookings,
  payments,
  earnings,
  payouts,
  tips,
}: FinanceReconciliationInput): FinanceReconciliationSummary {
  const activeBookings = bookings.filter(
    (b) => b.bookingStatus !== 'cancelled' && b.bookingStatus !== 'rejected',
  );

  const grossBookingValueInr = roundInr(
    activeBookings.reduce((sum, b) => sum + (b.finalFare ?? b.estimatedFare ?? 0), 0),
  );

  const capturedPayments = payments.filter((p) => p.paymentStatus === 'captured');
  const refundedPayments = payments.filter((p) => p.paymentStatus === 'refunded');

  const capturedGrossInr = roundInr(
    capturedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
  );
  const platformCommissionInr = roundInr(
    capturedPayments.reduce((sum, p) => sum + (Number(p.platformCommissionInr) || 0), 0),
  );
  const platformFeesInr = roundInr(
    capturedPayments.reduce((sum, p) => sum + (Number(p.platformFeeInr) || 0), 0),
  );
  const actualPlatformRevenueInr = roundInr(platformCommissionInr + platformFeesInr);
  const gstCollectedInr = roundInr(
    capturedPayments.reduce((sum, p) => sum + (Number(p.gstInr) || 0), 0),
  );
  const refundedTotalInr = roundInr(
    refundedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
  );

  // Driver net pool prefers captured payment ledger and falls back to earnings ledger
  const driverNetFromPayments = roundInr(
    capturedPayments.reduce((sum, p) => sum + (Number(p.driverNetEarningsInr) || 0), 0),
  );
  const driverNetFromEarnings = roundInr(
    earnings.reduce((sum, e) => sum + (Number(e.netEarnings) || 0), 0),
  );
  const driverNetPoolInr =
    capturedPayments.length > 0 ? driverNetFromPayments : driverNetFromEarnings;

  const digitalTipsTotalInr = roundInr(
    tips.reduce((sum, t) => sum + (Number(t.amountInr) || 0), 0),
  );
  const digitalTipsCount = tips.length;

  const payoutsPendingInr = roundInr(
    payouts
      .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
  );
  const payoutsProcessedInr = roundInr(
    payouts
      .filter((p) => p.payoutStatus === 'processed')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
  );

  const unsettledDriverBalanceInr = roundInr(
    Math.max(0, driverNetPoolInr - payoutsProcessedInr),
  );

  const capturedBookingIds = new Set(capturedPayments.map((p) => p.bookingId));
  const unpaidCompletedCount = bookings.filter(
    (b) =>
      b.bookingStatus === 'completed' &&
      b.paymentStatus !== 'paid' &&
      b.paymentStatus !== 'refunded' &&
      !capturedBookingIds.has(b.bookingId),
  ).length;

  const ledgerDiscrepancies: LedgerDiscrepancy[] = [];
  for (const p of capturedPayments) {
    const expectedAmount = roundInr(
      (Number(p.rideSubtotalInr) || 0) +
        (Number(p.platformFeeInr) || 0) +
        (Number(p.gstInr) || 0),
    );
    const recordedAmount = roundInr(Number(p.amount) || 0);
    const diffInr = roundInr(recordedAmount - expectedAmount);
    if (Math.abs(diffInr) > 1) {
      ledgerDiscrepancies.push({
        paymentId: p.paymentId,
        bookingReference: p.bookingReference,
        recordedAmount,
        expectedAmount,
        diffInr,
      });
    }
  }

  const reconciliationHealth: 'balanced' | 'attention' =
    ledgerDiscrepancies.length === 0 && unpaidCompletedCount === 0 ? 'balanced' : 'attention';

  return {
    grossBookingValueInr,
    capturedGrossInr,
    platformCommissionInr,
    platformFeesInr,
    actualPlatformRevenueInr,
    gstCollectedInr,
    driverNetPoolInr,
    digitalTipsTotalInr,
    digitalTipsCount,
    payoutsPendingInr,
    payoutsProcessedInr,
    unsettledDriverBalanceInr,
    unpaidCompletedCount,
    refundedTotalInr,
    ledgerDiscrepancies,
    reconciliationHealth,
  };
}
