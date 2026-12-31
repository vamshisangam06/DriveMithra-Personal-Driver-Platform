import React, { useState } from 'react';
import { CheckCircle2, HeartHandshake, IndianRupee } from 'lucide-react';
import type { BookingRecord } from '../../types/domain';
import { formatInr } from '../../utils/validation';
import { Button, ErrorBanner, Modal } from '../ui/Primitives';

interface TipChauffeurModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onSubmit: (booking: BookingRecord, amountInr: number, note: string) => Promise<void>;
}

const PRESET_TIPS = [50, 100, 150, 250];
const MIN_TIP_INR = 10;
const MAX_TIP_INR = 5000;

export function TipChauffeurModal({
  booking,
  onClose,
  onSubmit,
}: TipChauffeurModalProps) {
  const [selectedPreset, setSelectedPreset] = useState<number | null>(100);
  const [customAmount, setCustomAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const resolvedAmount =
    selectedPreset !== null ? selectedPreset : Number(customAmount.trim() || '0');

  function handlePreset(amount: number) {
    setSelectedPreset(amount);
    setCustomAmount('');
    setError('');
  }

  function handleCustomChange(value: string) {
    setCustomAmount(value);
    setSelectedPreset(null);
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    if (!Number.isFinite(resolvedAmount) || resolvedAmount < MIN_TIP_INR || resolvedAmount > MAX_TIP_INR) {
      setError(`Please enter a tip between ₹${MIN_TIP_INR} and ₹${MAX_TIP_INR}.`);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSubmit(booking, Math.round(resolvedAmount), note.trim());
      setNote('');
      setCustomAmount('');
      setSelectedPreset(100);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record your tip. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(booking)}
      title={`Tip Chauffeur · ${booking?.assignedDriverName ?? ''}`}
      onClose={onClose}
    >
      {booking ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl bg-[#F6F4EF] border border-[#C5A46D]/35 p-3.5 flex items-start gap-3">
            <HeartHandshake className="w-5 h-5 text-[#8C6A30] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-[#172B43]">
              <p className="font-semibold text-[#14243A]">
                100% goes to {booking.assignedDriverName || 'your chauffeur'}
              </p>
              <p className="text-[#68778A] mt-0.5">
                Trip{' '}
                <span className="font-mono font-medium text-[#14243A]">
                  {booking.bookingReference}
                </span>{' '}
                · {booking.vehicleSummary}. Recorded as a digital chauffeur tip on this booking.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#172B43]">Select Tip Amount</span>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_TIPS.map((amount) => {
                const active = selectedPreset === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handlePreset(amount)}
                    className={`h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-[#14243A] border-[#14243A]/15 hover:border-[#C5A46D]'
                    }`}
                  >
                    ₹{amount}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#172B43]">Or Enter Custom Amount (₹10 – ₹5,000)</span>
            <div className="relative">
              <IndianRupee
                className="w-4 h-4 text-[#68778A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="number"
                min={MIN_TIP_INR}
                max={MAX_TIP_INR}
                value={customAmount}
                onChange={(e) => handleCustomChange(e.target.value)}
                placeholder="e.g., 200"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#14243A]/15 text-sm text-[#14243A] tabular-nums focus:outline-none focus:border-[#12A89D]"
              />
            </div>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#172B43]">Thank-You Note (Optional)</span>
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Very smooth driving in HITEC City traffic!"
              className="w-full h-10 px-3 rounded-lg border border-[#14243A]/15 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={onClose}>
              Skip for Now
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={submitting || !Number.isFinite(resolvedAmount) || resolvedAmount < MIN_TIP_INR}
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting
                ? 'Recording Tip...'
                : resolvedAmount >= MIN_TIP_INR
                  ? `Add Tip · ${formatInr(Math.round(resolvedAmount))}`
                  : 'Add Tip'}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
