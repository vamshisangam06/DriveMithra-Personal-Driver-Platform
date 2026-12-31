import React, { useEffect, useState } from 'react';
import { Lock, MessageSquare, Send } from 'lucide-react';
import type { BookingRecord, TripMessageRecord } from '../../types/domain';
import { sendTripQuickMessage, subscribeTripMessages } from '../../services/firestore';
import { CUSTOMER_QUICK_MESSAGES, DRIVER_QUICK_MESSAGES } from '../../utils/notifications';
import { Card, ErrorBanner } from '../ui/Primitives';

interface TripQuickMessagesProps {
  booking: BookingRecord;
  currentUid: string;
  role: 'customer' | 'driver';
  senderLabel: string;
}

const ACTIVE_CHAT_STATUSES = new Set(['accepted', 'driver_arriving', 'arrived', 'in_progress']);

export function TripQuickMessages({
  booking,
  currentUid,
  role,
  senderLabel,
}: TripQuickMessagesProps) {
  const [messages, setMessages] = useState<TripMessageRecord[]>([]);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const canMessage = ACTIVE_CHAT_STATUSES.has(booking.bookingStatus) && Boolean(booking.assignedDriverId);
  const templates = role === 'customer' ? CUSTOMER_QUICK_MESSAGES : DRIVER_QUICK_MESSAGES;

  useEffect(() => {
    if (!canMessage) {
      setMessages([]);
      return;
    }
    const unsub = subscribeTripMessages(
      booking.bookingId,
      (rows) => setMessages(rows),
      (err) => setError(err.message),
    );
    return () => unsub();
  }, [booking.bookingId, canMessage]);

  if (!canMessage) return null;

  async function handleSend(key: string, text: string) {
    setError('');
    setSendingKey(key);
    try {
      await sendTripQuickMessage(booking, currentUid, role, senderLabel, key, text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send trip update.');
    } finally {
      setSendingKey(null);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#12A89D]" aria-hidden="true" />
          <h4
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-base font-medium text-[#14243A]"
          >
            In-Trip Quick Updates · {booking.bookingReference}
          </h4>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-[#68778A]">
          <Lock className="w-3.5 h-3.5 text-[#C5A46D]" aria-hidden="true" />
          Privacy-safe · no phone numbers shared
        </span>
      </div>

      {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}

      <div className="rounded-xl bg-[#F6F4EF]/75 border border-[#14243A]/10 p-3 space-y-2 max-h-48 overflow-y-auto">
        {messages.length === 0 ? (
          <p className="text-xs text-[#68778A] text-center py-2">
            No updates yet. Tap a masked quick message below to notify your{' '}
            {role === 'customer' ? 'chauffeur' : 'customer'}.
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderUid === currentUid;
            return (
              <div
                key={m.messageId}
                className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] text-[#68778A] mb-0.5">{m.senderLabel}</span>
                <div
                  className={`rounded-xl px-3 py-2 text-xs max-w-[85%] leading-relaxed ${
                    mine
                      ? 'bg-[#14243A] text-white'
                      : 'bg-white border border-[#14243A]/10 text-[#172B43]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {templates.map((tpl) => {
          const busy = sendingKey === tpl.key;
          return (
            <button
              key={tpl.key}
              type="button"
              disabled={sendingKey !== null}
              onClick={() => handleSend(tpl.key, tpl.text)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#14243A]/15 bg-white text-xs font-medium text-[#14243A] hover:border-[#12A89D] hover:bg-[#F6F4EF] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3 h-3 text-[#12A89D]" aria-hidden="true" />
              <span>{busy ? 'Sending...' : tpl.label}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
