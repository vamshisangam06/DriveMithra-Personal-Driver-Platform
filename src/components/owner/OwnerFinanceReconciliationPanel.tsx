import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HeartHandshake,
  Landmark,
  ReceiptIndianRupee,
  Wallet,
} from 'lucide-react';
import type {
  BookingRecord,
  DriverEarningRecord,
  DriverTipRecord,
  PaymentRecord,
  PayoutRecord,
} from '../../types/domain';
import { formatInr } from '../../utils/validation';
import { computeFinanceReconciliation } from '../../utils/financeReconciliation';
import { Button, Card } from '../ui/Primitives';

interface OwnerFinanceReconciliationPanelProps {
  bookings: BookingRecord[];
  payments: PaymentRecord[];
  earnings: DriverEarningRecord[];
  payouts: PayoutRecord[];
  tips: DriverTipRecord[];
  onExportCsv: () => void;
}

export const OwnerFinanceReconciliationPanel: React.FC<OwnerFinanceReconciliationPanelProps> = ({
  bookings,
  payments,
  earnings,
  payouts,
  tips,
  onExportCsv,
}) => {
  const rec = useMemo(
    () =>
      computeFinanceReconciliation({
        bookings,
        payments,
        earnings,
        payouts,
        tips,
      }),
    [bookings, payments, earnings, payouts, tips],
  );

  const isBalanced = rec.reconciliationHealth === 'balanced';

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-lg font-medium text-[#14243A]"
            >
              Ledger Reconciliation &amp; Tax Separation
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                isBalanced
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isBalanced ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              )}
              {isBalanced ? 'Balanced' : 'Action Needed'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Separates customer Gross Booking Value (GBV) from actual platform revenue, GST
            pass-through, payable chauffeur pool, and direct 100%-chauffeur tips.
          </p>
        </div>

        <Button size="sm" variant="secondary" onClick={onExportCsv}>
          <Download className="w-3.5 h-3.5 mr-1.5" />
          Export Reconciliation CSV
        </Button>
      </div>

      {/* Explicit accounting separation grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl bg-[#F6F4EF] border border-[#C5A46D]/30">
          <p className="text-[11px] uppercase tracking-wider text-[#8C6A30] font-semibold">
            Booking Volume (GBV)
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(rec.grossBookingValueInr)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Not platform profit</p>
        </div>

        <div className="p-3.5 rounded-xl bg-teal-50/70 border border-[#12A89D]/30">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-teal-800 font-semibold">
            <ReceiptIndianRupee className="w-3.5 h-3.5 text-[#12A89D]" />
            Platform Revenue
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(rec.actualPlatformRevenueInr)}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
            Comm {formatInr(rec.platformCommissionInr)} + Fee {formatInr(rec.platformFeesInr)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-600 font-semibold">
            <Landmark className="w-3.5 h-3.5 text-slate-500" />
            GST Pass-Through
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(rec.gstCollectedInr)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Collected for tax filing</p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-600 font-semibold">
            <Wallet className="w-3.5 h-3.5 text-slate-500" />
            Driver Net Pool
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(rec.driverNetPoolInr)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Settled: {formatInr(rec.payoutsProcessedInr)}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F6F4EF]/80 border border-[#C5A46D]/25">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#8C6A30] font-semibold">
            <HeartHandshake className="w-3.5 h-3.5 text-[#C5A46D]" />
            Chauffeur Tips
          </div>
          <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(rec.digitalTipsTotalInr)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {rec.digitalTipsCount} tip{rec.digitalTipsCount === 1 ? '' : 's'} · 0% commission
          </p>
        </div>
      </div>

      {/* Audit & Settlement Checks */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <div className="rounded-lg border border-slate-200 px-3.5 py-2.5 bg-white">
          <p className="text-[11px] text-slate-500">Ledger Math Discrepancies</p>
          <p
            className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
              rec.ledgerDiscrepancies.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {rec.ledgerDiscrepancies.length === 0
              ? '0 mismatches'
              : `${rec.ledgerDiscrepancies.length} mismatch${rec.ledgerDiscrepancies.length === 1 ? '' : 'es'}`}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 px-3.5 py-2.5 bg-white">
          <p className="text-[11px] text-slate-500">Unpaid Completed Trips</p>
          <p
            className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
              rec.unpaidCompletedCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {rec.unpaidCompletedCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 px-3.5 py-2.5 bg-white">
          <p className="text-[11px] text-slate-500">Pending Driver Payouts</p>
          <p className="text-sm font-bold font-mono tabular-nums text-[#14243A] mt-0.5">
            {formatInr(rec.payoutsPendingInr)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 px-3.5 py-2.5 bg-white">
          <p className="text-[11px] text-slate-500">Unsettled Driver Balance</p>
          <p className="text-sm font-bold font-mono tabular-nums text-[#14243A] mt-0.5">
            {formatInr(rec.unsettledDriverBalanceInr)}
          </p>
        </div>
      </div>

      {rec.ledgerDiscrepancies.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
          <p className="text-xs font-semibold text-amber-900">
            Captured Payment Breakdown Mismatches (&gt; ₹1 variance)
          </p>
          <div className="space-y-1.5">
            {rec.ledgerDiscrepancies.slice(0, 5).map((d) => (
              <div
                key={d.paymentId}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 font-mono tabular-nums"
              >
                <span>{d.bookingReference}</span>
                <span>
                  Recorded {formatInr(d.recordedAmount)} vs Expected {formatInr(d.expectedAmount)} (
                  {d.diffInr > 0 ? '+' : ''}
                  {formatInr(d.diffInr)})
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
};
