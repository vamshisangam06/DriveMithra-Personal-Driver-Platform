import React, { useMemo } from 'react';
import { CheckCircle2, HeartHandshake } from 'lucide-react';
import type { DriverTipRecord } from '../../types/domain';
import { formatInr } from '../../utils/validation';
import { Button, Card, StatusLabel } from '../ui/Primitives';

interface AdminTipSettlementCardProps {
  tips: DriverTipRecord[];
  settlingId: string | null;
  onSettleTip: (tip: DriverTipRecord) => void;
  onSettleDriverTips: (driverId: string, driverName: string, driverTips: DriverTipRecord[]) => void;
}

export const AdminTipSettlementCard: React.FC<AdminTipSettlementCardProps> = ({
  tips,
  settlingId,
  onSettleTip,
  onSettleDriverTips,
}) => {
  const { recordedTips, settledTips, recordedTotal, settledTotal, groupedByDriver } = useMemo(() => {
    const recorded = tips.filter((t) => t.status === 'recorded');
    const settled = tips.filter((t) => t.status === 'settled');
    const recTotal = recorded.reduce((s, t) => s + (Number(t.amountInr) || 0), 0);
    const setTotal = settled.reduce((s, t) => s + (Number(t.amountInr) || 0), 0);

    const byDriver = new Map<
      string,
      { driverId: string; driverName: string; totalInr: number; tips: DriverTipRecord[] }
    >();
    for (const tip of recorded) {
      const existing = byDriver.get(tip.driverId) ?? {
        driverId: tip.driverId,
        driverName: tip.driverName,
        totalInr: 0,
        tips: [],
      };
      existing.totalInr += Number(tip.amountInr) || 0;
      existing.tips.push(tip);
      byDriver.set(tip.driverId, existing);
    }

    return {
      recordedTips: recorded,
      settledTips: settled,
      recordedTotal: recTotal,
      settledTotal: setTotal,
      groupedByDriver: Array.from(byDriver.values()).sort((a, b) => b.totalInr - a.totalInr),
    };
  }, [tips]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#F6F4EF] border border-[#C5A46D]/30 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-4 h-4 text-[#C5A46D]" />
          </div>
          <div>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-lg font-medium text-[#14243A]"
            >
              Chauffeur Digital Tip Settlement
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              100% pass-through appreciation tips with zero commission. Mark recorded tips settled once disbursed with chauffeur payouts.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            Pending: <strong>{formatInr(recordedTotal)}</strong> ({recordedTips.length})
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
            Settled: <strong>{formatInr(settledTotal)}</strong> ({settledTips.length})
          </span>
        </div>
      </div>

      {recordedTips.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <p className="text-sm font-medium text-[#14243A]">All chauffeur tips are settled</p>
            <p className="text-xs text-slate-500">
              {settledTips.length > 0
                ? `${settledTips.length} tip(s) totaling ${formatInr(settledTotal)} have been marked settled.`
                : 'When customers add post-trip tips, they will queue here for payout settlement.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDriver.map((group) => (
            <div
              key={group.driverId}
              className="rounded-xl border border-slate-200 overflow-hidden bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#F6F4EF] border-b border-slate-200/80">
                <div>
                  <p className="text-sm font-semibold text-[#14243A]">{group.driverName}</p>
                  <p className="text-[11px] text-slate-500">
                    {group.tips.length} pending tip{group.tips.length === 1 ? '' : 's'} · Total{' '}
                    <span className="font-mono font-semibold text-[#14243A]">
                      {formatInr(group.totalInr)}
                    </span>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={settlingId !== null}
                  onClick={() =>
                    onSettleDriverTips(group.driverId, group.driverName, group.tips)
                  }
                >
                  {settlingId === `driver:${group.driverId}`
                    ? 'Settling...'
                    : `Settle All (${formatInr(group.totalInr)})`}
                </Button>
              </div>
              <div className="divide-y divide-slate-100">
                {group.tips.map((tip) => (
                  <div
                    key={tip.tipId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-[#14243A]">
                          {tip.bookingReference}
                        </span>
                        <span className="text-xs text-slate-500">from {tip.customerName}</span>
                        <StatusLabel tone="warning" label="Recorded" />
                      </div>
                      {tip.note ? (
                        <p className="text-[11px] text-slate-600 italic mt-0.5 truncate">
                          “{tip.note}”
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-[#12A89D]">
                        {formatInr(tip.amountInr)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={settlingId !== null}
                        onClick={() => onSettleTip(tip)}
                      >
                        {settlingId === tip.tipId ? 'Settling...' : 'Settle Tip'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
