import React, { useMemo } from 'react';
import { HeartHandshake, Sparkles } from 'lucide-react';
import type { DriverTipRecord } from '../../types/domain';
import { formatInr } from '../../utils/validation';
import { Card, StatusLabel } from '../ui/Primitives';

interface DriverTipsCardProps {
  tips: DriverTipRecord[];
}

export const DriverTipsCard: React.FC<DriverTipsCardProps> = ({ tips }) => {
  const summary = useMemo(() => {
    const totalInr = tips.reduce((sum, tip) => sum + (Number(tip.amountInr) || 0), 0);
    const count = tips.length;
    const avgInr = count > 0 ? Math.round(totalInr / count) : 0;
    const sorted = [...tips].sort((a, b) => {
      const ams =
        typeof a.createdAt === 'object' && a.createdAt !== null && 'seconds' in a.createdAt
          ? Number((a.createdAt as { seconds: number }).seconds) * 1000
          : typeof a.createdAt === 'string'
            ? Date.parse(a.createdAt) || 0
            : 0;
      const bms =
        typeof b.createdAt === 'object' && b.createdAt !== null && 'seconds' in b.createdAt
          ? Number((b.createdAt as { seconds: number }).seconds) * 1000
          : typeof b.createdAt === 'string'
            ? Date.parse(b.createdAt) || 0
            : 0;
      return bms - ams;
    });
    return { totalInr, count, avgInr, sorted };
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
              Chauffeur Digital Tips
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              100% of recorded customer tips belong to you — zero DriveMithra commission deducted.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F6F4EF] text-[#14243A] border border-[#C5A46D]/40">
          <Sparkles className="w-3 h-3 text-[#C5A46D]" />
          Direct Appreciation
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-[#F6F4EF] border border-[#C5A46D]/25">
          <p className="text-xs text-slate-600">Total Tips Received</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(summary.totalInr)}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
          <p className="text-xs text-slate-600">Tipped Trips</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#12A89D] mt-1">
            {summary.count}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
          <p className="text-xs text-slate-600">Average Tip</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#14243A] mt-1">
            {formatInr(summary.avgInr)}
          </p>
        </div>
      </div>

      {summary.sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <p className="text-sm font-medium text-[#14243A]">No digital tips yet</p>
          <p className="text-xs text-slate-500 mt-1">
            When customers add a post-trip thank-you tip after a completed booking, it will appear here immediately.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white overflow-hidden">
          {summary.sorted.slice(0, 12).map((tip) => (
            <div
              key={tip.tipId}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 hover:bg-[#F6F4EF]/50 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#14243A] font-mono">
                    {tip.bookingReference}
                  </span>
                  <span className="text-xs text-slate-500">from {tip.customerName}</span>
                  <StatusLabel
                    tone={tip.status === 'settled' ? 'success' : 'info'}
                    label={tip.status === 'settled' ? 'Settled' : 'Recorded'}
                  />
                </div>
                {tip.note ? (
                  <p className="text-xs text-slate-600 mt-1 italic">“{tip.note}”</p>
                ) : null}
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold font-mono tabular-nums text-[#12A89D]">
                  +{formatInr(tip.amountInr)}
                </p>
                <p className="text-[11px] text-slate-400">
                  {tip.status === 'settled' ? 'Paid out' : 'Recorded'}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
