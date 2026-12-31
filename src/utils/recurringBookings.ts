import type { RecurringFrequency } from '../types/domain';

export interface WeekdayOption {
  value: number; // 0 = Sun ... 6 = Sat
  label: string;
  short: string;
}

export const WEEKDAY_OPTIONS: WeekdayOption[] = [
  { value: 1, label: 'Mon', short: 'M' },
  { value: 2, label: 'Tue', short: 'T' },
  { value: 3, label: 'Wed', short: 'W' },
  { value: 4, label: 'Thu', short: 'T' },
  { value: 5, label: 'Fri', short: 'F' },
  { value: 6, label: 'Sat', short: 'S' },
  { value: 0, label: 'Sun', short: 'S' },
];

export function getDefaultDaysForFrequency(frequency: RecurringFrequency): number[] {
  if (frequency === 'weekdays') return [1, 2, 3, 4, 5];
  if (frequency === 'daily') return [0, 1, 2, 3, 4, 5, 6];
  return [1]; // weekly default Monday
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

/**
 * Computes the next YYYY-MM-DD occurrence matching one of `daysOfWeek`.
 * When `inclusive` is false, strictly advances after `fromDate` (useful after booking today's slot).
 */
export function computeNextOccurrenceDate(
  daysOfWeek: number[],
  fromDate: Date | string = new Date(),
  inclusive = true
): string {
  const validDays = Array.from(
    new Set(daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  );
  const base =
    typeof fromDate === 'string'
      ? parseIsoDate(fromDate) ?? new Date()
      : new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), 12, 0, 0, 0);

  if (validDays.length === 0) {
    const fallback = new Date(base);
    fallback.setDate(fallback.getDate() + (inclusive ? 0 : 1));
    return formatIsoDate(fallback);
  }

  const startOffset = inclusive ? 0 : 1;
  for (let offset = startOffset; offset <= 14; offset += 1) {
    const candidate = new Date(base);
    candidate.setDate(candidate.getDate() + offset);
    if (validDays.includes(candidate.getDay())) {
      return formatIsoDate(candidate);
    }
  }

  const fallback = new Date(base);
  fallback.setDate(fallback.getDate() + 1);
  return formatIsoDate(fallback);
}

export function formatRecurrenceLabel(frequency: RecurringFrequency, daysOfWeek: number[]): string {
  const normalized = Array.from(
    new Set(daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  );
  if (frequency === 'daily' || normalized.length === 7) return 'Every day';
  const sortedKey = [...normalized].sort((a, b) => a - b).join(',');
  if (frequency === 'weekdays' || sortedKey === '1,2,3,4,5') return 'Weekdays (Mon–Fri)';
  const labelMap = new Map(WEEKDAY_OPTIONS.map((w) => [w.value, w.label]));
  const ordered = WEEKDAY_OPTIONS.map((w) => w.value).filter((v) => normalized.includes(v));
  const names = ordered.map((d) => labelMap.get(d) ?? '').filter(Boolean);
  if (names.length === 0) return 'Weekly';
  return names.length === 1 ? `Every ${names[0]}` : names.join(', ');
}

export interface RecurringScheduleValidationInput {
  label: string;
  pickupAddress: string;
  pickupArea: string;
  pickupTime: string;
  estimatedDurationHours: number;
  daysOfWeek: number[];
  vehicleId: string;
}

export function validateRecurringSchedule(input: RecurringScheduleValidationInput): string | null {
  if (!input.label.trim()) return 'Please give this recurring ride a short name.';
  if (input.label.trim().length > 60) return 'Schedule name must be 60 characters or fewer.';
  if (!input.vehicleId.trim()) return 'Please select a vehicle from your garage.';
  if (input.pickupAddress.trim().length < 6) return 'Please enter a complete pickup address.';
  if (!input.pickupArea.trim()) return 'Please specify the pickup area or locality.';
  if (!/^\d{2}:\d{2}$/.test(input.pickupTime.trim())) return 'Please choose a valid pickup time (HH:MM).';
  const [hh, mm] = input.pickupTime.trim().split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return 'Pickup time must be between 00:00 and 23:59.';
  if (
    !Number.isFinite(input.estimatedDurationHours) ||
    input.estimatedDurationHours < 1 ||
    input.estimatedDurationHours > 24
  ) {
    return 'Duration must be between 1 and 24 hours.';
  }
  const validDays = input.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (validDays.length === 0) return 'Select at least one day of the week.';
  return null;
}
