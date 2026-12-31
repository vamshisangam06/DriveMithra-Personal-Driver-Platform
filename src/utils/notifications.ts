import type { NotificationCategory, NotificationRecord } from '../types/domain';

export function classifyNotification(
  n: Pick<NotificationRecord, 'title' | 'body' | 'category'>
): NotificationCategory {
  if (
    n.category === 'trip' ||
    n.category === 'payment' ||
    n.category === 'safety' ||
    n.category === 'account'
  ) {
    return n.category;
  }
  const haystack = `${n.title} ${n.body}`.toLowerCase();
  if (
    haystack.includes('sos') ||
    haystack.includes('emergency') ||
    haystack.includes('safety') ||
    haystack.includes('incident') ||
    haystack.includes('alert')
  ) {
    return 'safety';
  }
  if (
    haystack.includes('payment') ||
    haystack.includes('refund') ||
    haystack.includes('payout') ||
    haystack.includes('receipt') ||
    haystack.includes('invoice') ||
    haystack.includes('earning') ||
    haystack.includes('razorpay')
  ) {
    return 'payment';
  }
  if (
    haystack.includes('kyc') ||
    haystack.includes('document') ||
    haystack.includes('licence') ||
    haystack.includes('license') ||
    haystack.includes('approved') ||
    haystack.includes('suspended') ||
    haystack.includes('account') ||
    haystack.includes('expir')
  ) {
    return 'account';
  }
  return 'trip';
}

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

function getCreatedAtMs(n: NotificationRecord): number {
  const raw = n.createdAt as unknown;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const t = Date.parse(raw);
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

/**
 * Deduplicates notifications while preserving newest items first.
 * Uses explicit `dedupeKey` when available; otherwise collapses identical
 * `title::bookingId` notifications sent within a 10-minute window.
 */
export function deduplicateNotifications(items: NotificationRecord[]): NotificationRecord[] {
  const sorted = [...items].sort((a, b) => getCreatedAtMs(b) - getCreatedAtMs(a));
  const seenKeys = new Set<string>();
  const lastTitleTs = new Map<string, number>();
  const result: NotificationRecord[] = [];

  for (const item of sorted) {
    if (item.dedupeKey && item.dedupeKey.trim().length > 0) {
      const key = item.dedupeKey.trim();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      result.push(item);
      continue;
    }

    const fallbackKey = `${item.title.trim().toLowerCase()}::${item.bookingId ?? ''}`;
    const ts = getCreatedAtMs(item);
    const prevTs = lastTitleTs.get(fallbackKey);
    if (prevTs !== undefined && Math.abs(prevTs - ts) <= DEDUPE_WINDOW_MS) {
      continue;
    }
    lastTitleTs.set(fallbackKey, ts);
    result.push(item);
  }

  return result;
}

export interface QuickMessageTemplate {
  key: string;
  label: string;
  text: string;
}

/**
 * Privacy-safe masked quick message templates.
 * Strictly zero phone numbers, emails, or external links.
 */
export const CUSTOMER_QUICK_MESSAGES: QuickMessageTemplate[] = [
  {
    key: 'cust_at_gate',
    label: 'At main gate',
    text: 'I am waiting near the main entrance gate.',
  },
  {
    key: 'cust_ready_5',
    label: 'Ready in 5m',
    text: 'Please wait a moment — I will be down in 5 minutes.',
  },
  {
    key: 'cust_car_ready',
    label: 'Car ready',
    text: 'My car keys are ready for handover when you arrive.',
  },
  {
    key: 'cust_lobby',
    label: 'Lobby pickup',
    text: 'Please ask reception to guide you to the pickup lobby.',
  },
];

export const DRIVER_QUICK_MESSAGES: QuickMessageTemplate[] = [
  {
    key: 'drv_on_way',
    label: 'On my way',
    text: 'I am on my way to your pickup location now.',
  },
  {
    key: 'drv_traffic_5',
    label: 'Minor traffic',
    text: 'Light traffic ahead — I expect to reach in about 5 minutes.',
  },
  {
    key: 'drv_arrived',
    label: 'Arrived outside',
    text: 'I have arrived at the pickup point. Please share the Start OTP when ready.',
  },
  {
    key: 'drv_waiting',
    label: 'Waiting at gate',
    text: 'Waiting safely near the main gate for vehicle handover.',
  },
];
