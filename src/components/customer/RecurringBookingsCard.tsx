import React, { useMemo, useState } from 'react';
import { CalendarClock, Car, Pause, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import type {
  BookingCategory,
  CustomerVehicle,
  FavoriteDriverRecord,
  RecurringBookingRecord,
  RecurringFrequency,
} from '../../types/domain';
import {
  WEEKDAY_OPTIONS,
  computeNextOccurrenceDate,
  formatRecurrenceLabel,
  getDefaultDaysForFrequency,
  validateRecurringSchedule,
} from '../../utils/recurringBookings';
import type { CreateRecurringBookingInput } from '../../services/firestore';
import { Button, Card, EmptyState, ErrorBanner, Modal, StatusLabel } from '../ui/Primitives';

interface RecurringBookingsCardProps {
  schedules: RecurringBookingRecord[];
  vehicles: CustomerVehicle[];
  favoriteDrivers?: FavoriteDriverRecord[];
  defaultAddress?: string;
  onCreate: (vehicle: CustomerVehicle, input: CreateRecurringBookingInput) => Promise<void>;
  onToggleStatus: (schedule: RecurringBookingRecord) => Promise<void>;
  onBookNextSlot: (schedule: RecurringBookingRecord) => Promise<void>;
  onDelete: (scheduleId: string) => Promise<void>;
}

const BOOKING_TYPES: Array<{ value: BookingCategory; label: string }> = [
  { value: 'hourly', label: 'Hourly Chauffeur' },
  { value: 'half_day', label: 'Half Day (6h)' },
  { value: 'full_day', label: 'Full Day (10h)' },
  { value: 'round_trip', label: 'Round Trip' },
  { value: 'scheduled', label: 'Scheduled Pickup' },
];

export function RecurringBookingsCard({
  schedules,
  vehicles,
  favoriteDrivers = [],
  defaultAddress = '',
  onCreate,
  onToggleStatus,
  onBookNextSlot,
  onDelete,
}: RecurringBookingsCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [label, setLabel] = useState('');
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.vehicleId ?? '');
  const [bookingType, setBookingType] = useState<BookingCategory>('hourly');
  const [pickupAddress, setPickupAddress] = useState(defaultAddress);
  const [pickupArea, setPickupArea] = useState('Banjara Hills');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [pickupTime, setPickupTime] = useState('08:30');
  const [durationHours, setDurationHours] = useState(4);
  const [frequency, setFrequency] = useState<RecurringFrequency>('weekdays');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);
  const [preferredDriverId, setPreferredDriverId] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');

  const nextPreviewDate = useMemo(
    () => computeNextOccurrenceDate(daysOfWeek, new Date(), true),
    [daysOfWeek],
  );

  function openNewModal() {
    setError('');
    setLabel('');
    setVehicleId(vehicles[0]?.vehicleId ?? '');
    setPickupAddress(defaultAddress || '');
    setPickupTime('08:30');
    setDurationHours(4);
    setFrequency('weekdays');
    setDaysOfWeek([1, 2, 3, 4, 5]);
    setPreferredDriverId('');
    setSpecialInstructions('');
    setModalOpen(true);
  }

  function handleFrequencyChange(nextFreq: RecurringFrequency) {
    setFrequency(nextFreq);
    if (nextFreq !== 'custom') {
      setDaysOfWeek(getDefaultDaysForFrequency(nextFreq));
    }
  }

  function toggleDay(dayValue: number) {
    setFrequency('custom');
    setDaysOfWeek((prev) =>
      prev.includes(dayValue) ? prev.filter((d) => d !== dayValue) : [...prev, dayValue],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const validationError = validateRecurringSchedule({
      label,
      pickupAddress,
      pickupArea,
      pickupTime,
      estimatedDurationHours: durationHours,
      daysOfWeek,
      vehicleId,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    const vehicle = vehicles.find((v) => v.vehicleId === vehicleId);
    if (!vehicle) {
      setError('Selected vehicle was not found in your garage.');
      return;
    }
    const fav = favoriteDrivers.find((d) => d.driverId === preferredDriverId);

    setSaving(true);
    try {
      await onCreate(vehicle, {
        label: label.trim(),
        bookingType,
        pickupAddress: pickupAddress.trim(),
        pickupArea: pickupArea.trim(),
        destinationAddress: destinationAddress.trim() || undefined,
        pickupTime,
        estimatedDurationHours: durationHours,
        frequency,
        daysOfWeek,
        nextRunDate: nextPreviewDate,
        preferredDriverId: fav?.driverId,
        preferredDriverName: fav?.driverName,
        specialInstructions: specialInstructions.trim() || undefined,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save recurring ride.');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(id: string, fn: () => Promise<void>) {
    setError('');
    setBusyId(id);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 text-[#C5A46D]" aria-hidden="true" />
            <h3
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-lg font-medium text-[#14243A]"
            >
              Recurring Ride Schedules
            </h3>
          </div>
          <p className="text-xs text-[#68778A] mt-0.5">
            Save regular office, school, or airport commutes and dispatch the next slot in one tap.
          </p>
        </div>
        <Button
          size="sm"
          onClick={openNewModal}
          disabled={vehicles.length === 0}
          title={vehicles.length === 0 ? 'Add a vehicle first to create a recurring schedule' : undefined}
        >
          <Plus className="w-4 h-4" />
          New Recurring Ride
        </Button>
      </div>

      {error ? <ErrorBanner message={error} onDismiss={() => setError('')} /> : null}

      {schedules.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="w-5 h-5" />}
          title="No recurring schedules yet"
          description={
            vehicles.length === 0
              ? 'Add a vehicle to your garage first, then save recurring rides for faster daily bookings.'
              : 'Create a recurring template for weekday commutes or weekly airport runs with your preferred chauffeur.'
          }
          action={
            vehicles.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={openNewModal}>
                <Plus className="w-4 h-4" />
                Add First Schedule
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {schedules.map((s) => {
            const isActive = s.status === 'active';
            const isBusy = busyId === s.scheduleId;
            return (
              <div
                key={s.scheduleId}
                className="rounded-xl border border-[#14243A]/10 bg-[#F6F4EF]/55 p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[#C5A46D]/60"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-[#14243A] truncate">{s.label}</h4>
                      <p className="text-xs text-[#68778A] mt-0.5">
                        {formatRecurrenceLabel(s.frequency, s.daysOfWeek)} · {s.pickupTime} ·{' '}
                        {s.estimatedDurationHours}h
                      </p>
                    </div>
                    <StatusLabel
                      tone={isActive ? 'success' : 'neutral'}
                      label={isActive ? 'Active' : 'Paused'}
                    />
                  </div>

                  <div className="text-xs text-[#172B43] space-y-1">
                    <p className="truncate flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-[#12A89D] shrink-0" aria-hidden="true" />
                      <span>{s.vehicleSummary}</span>
                    </p>
                    <p className="truncate text-[#68778A]">Pickup: {s.pickupAddress}</p>
                    {s.preferredDriverName ? (
                      <p className="text-[#8C6A30] truncate">
                        Preferred chauffeur: {s.preferredDriverName}
                      </p>
                    ) : null}
                    <p className="font-medium text-[#14243A] tabular-nums">
                      Next slot: {s.nextRunDate}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#14243A]/10">
                  <Button
                    size="sm"
                    variant="accent"
                    disabled={!isActive || isBusy}
                    onClick={() => runAction(s.scheduleId, () => onBookNextSlot(s))}
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    {isBusy ? 'Booking...' : 'Book Next Slot'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() => runAction(s.scheduleId, () => onToggleStatus(s))}
                  >
                    {isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isActive ? 'Pause' : 'Resume'}
                  </Button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(s.scheduleId, () => onDelete(s.scheduleId))}
                    aria-label={`Delete schedule ${s.label}`}
                    className="ml-auto inline-flex items-center justify-center h-9 w-9 rounded-lg text-[#68778A] hover:text-[#D64C4C] hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Create Recurring Ride Schedule" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Schedule Name</span>
              <input
                type="text"
                required
                maxLength={60}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Office Commute"
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Vehicle</span>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] bg-white focus:outline-none focus:border-[#12A89D]"
              >
                {vehicles.map((v) => (
                  <option key={v.vehicleId} value={v.vehicleId}>
                    {v.brand} {v.model} ({v.registrationNumber})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Pickup Area / Locality</span>
              <input
                type="text"
                required
                maxLength={80}
                value={pickupArea}
                onChange={(e) => setPickupArea(e.target.value)}
                placeholder="e.g., Jubilee Hills"
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Service Type</span>
              <select
                value={bookingType}
                onChange={(e) => setBookingType(e.target.value as BookingCategory)}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] bg-white focus:outline-none focus:border-[#12A89D]"
              >
                {BOOKING_TYPES.map((bt) => (
                  <option key={bt.value} value={bt.value}>
                    {bt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#172B43]">Pickup Address</span>
            <input
              type="text"
              required
              maxLength={300}
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder="House / tower, road, landmark"
              className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#172B43]">Destination (Optional)</span>
            <input
              type="text"
              maxLength={300}
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              placeholder="e.g., HITEC City Mindspace"
              className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Pickup Time</span>
              <input
                type="time"
                required
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Duration (Hours)</span>
              <input
                type="number"
                min={1}
                max={24}
                required
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Frequency</span>
              <select
                value={frequency}
                onChange={(e) => handleFrequencyChange(e.target.value as RecurringFrequency)}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] bg-white focus:outline-none focus:border-[#12A89D]"
              >
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom Days</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#172B43]">Repeat Days</span>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_OPTIONS.map((day) => {
                const selected = daysOfWeek.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    aria-pressed={selected}
                    className={`h-9 min-w-[44px] px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-[#68778A] border-[#14243A]/15 hover:border-[#C5A46D]'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#68778A] tabular-nums">
              Next scheduled booking date: <span className="font-medium text-[#14243A]">{nextPreviewDate}</span>
            </p>
          </div>

          {favoriteDrivers.length > 0 ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#172B43]">Preferred Chauffeur (Optional)</span>
              <select
                value={preferredDriverId}
                onChange={(e) => setPreferredDriverId(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] bg-white focus:outline-none focus:border-[#12A89D]"
              >
                <option value="">Auto-match best nearby verified chauffeur</option>
                {favoriteDrivers.map((d) => (
                  <option key={d.driverId} value={d.driverId}>
                    {d.driverName} · ★ {d.averageRating.toFixed(1)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#172B43]">Instructions (Optional)</span>
            <input
              type="text"
              maxLength={300}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="Gate code note, lobby preference, etc."
              className="w-full h-10 rounded-lg border border-[#14243A]/15 px-3 text-sm text-[#14243A] focus:outline-none focus:border-[#12A89D]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
