import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CreditCard,
  Download,
  History,
  LifeBuoy,
  MapPin,
  RotateCcw,
  ShieldAlert,
  User,
  UserCheck,
} from 'lucide-react';
import type {
  BookingEventRecord,
  BookingRecord,
  DriverLocationRecord,
  DriverProfile,
  EmergencyIncidentRecord,
  PaymentRecord,
  RefundRecord,
  SupportTicketRecord,
  UserProfile,
} from '../../types/domain';
import {
  downloadBookingReceiptHtml,
  listBookingEvents,
  subscribeDriverLocation,
} from '../../services/firestore';
import { formatInr } from '../../utils/validation';
import { extractTimestampMs } from '../../services/trackingMetrics';
import { LiveTripMap } from '../maps/LiveTripMap';
import {
  Button,
  EmptyState,
  LoadingSkeleton,
  Modal,
  StatusLabel,
  TelemetryFreshnessLabel,
} from '../ui/Primitives';

export type BookingDetailTab =
  | 'overview'
  | 'customer'
  | 'driver'
  | 'route'
  | 'payment'
  | 'refunds'
  | 'support'
  | 'history';

const DETAIL_TABS: { id: BookingDetailTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: CalendarClock },
  { id: 'customer', label: 'Customer', icon: User },
  { id: 'driver', label: 'Driver', icon: UserCheck },
  { id: 'route', label: 'Route & Trip', icon: MapPin },
  { id: 'payment', label: 'Payment', icon: CreditCard },
  { id: 'refunds', label: 'Refunds', icon: RotateCcw },
  { id: 'support', label: 'Support & Safety', icon: LifeBuoy },
  { id: 'history', label: 'Activity History', icon: History },
];

interface BookingDetailModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  users?: UserProfile[];
  drivers?: DriverProfile[];
  payments?: PaymentRecord[];
  refunds?: RefundRecord[];
  tickets?: SupportTicketRecord[];
  incidents?: EmergencyIncidentRecord[];
  onAssignDriver?: (booking: BookingRecord) => void;
}

function formatTs(val: unknown): string {
  if (!val) return '—';
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
  }
  const maybe = val as { toDate?: () => Date; seconds?: number };
  if (typeof maybe.toDate === 'function') {
    return maybe.toDate().toLocaleString();
  }
  if (typeof maybe.seconds === 'number') {
    return new Date(maybe.seconds * 1000).toLocaleString();
  }
  return '—';
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (['completed', 'payment_completed', 'captured', 'processed', 'resolved', 'verified'].includes(status)) {
    return 'success';
  }
  if (['cancelled', 'expired', 'rejected', 'payment_failed', 'failed', 'open'].includes(status)) {
    return 'danger';
  }
  if (['requested', 'matching', 'payment_pending', 'refund_pending', 'pending', 'under_review'].includes(status)) {
    return 'warning';
  }
  if (['accepted', 'driver_arriving', 'arrived', 'in_progress', 'acknowledged', 'in_review'].includes(status)) {
    return 'info';
  }
  return 'neutral';
}

export function BookingDetailModal({
  booking,
  onClose,
  users = [],
  drivers = [],
  payments = [],
  refunds = [],
  tickets = [],
  incidents = [],
  onAssignDriver,
}: BookingDetailModalProps) {
  const [activeTab, setActiveTab] = useState<BookingDetailTab>('overview');
  const [events, setEvents] = useState<BookingEventRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [driverLocation, setDriverLocation] = useState<DriverLocationRecord | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!booking) return;
    setActiveTab('overview');
    setNowMs(Date.now());
    let cancelled = false;
    setLoadingEvents(true);
    listBookingEvents(booking.bookingId)
      .then((ev) => {
        if (!cancelled) setEvents(ev);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [booking?.bookingId]);

  useEffect(() => {
    const driverId = booking?.assignedDriverId;
    if (!booking || !driverId) {
      setDriverLocation(null);
      return;
    }
    return subscribeDriverLocation(
      driverId,
      (loc) => setDriverLocation(loc),
      () => setDriverLocation(null),
    );
  }, [booking?.bookingId, booking?.assignedDriverId]);

  if (!booking) return null;

  const customer = users.find((u) => u.uid === booking.customerId);
  const driver = drivers.find((d) => d.driverId === booking.assignedDriverId);
  const bookingPayments = payments.filter((p) => p.bookingId === booking.bookingId);
  const bookingRefunds = refunds.filter((r) => r.bookingId === booking.bookingId);
  const bookingTickets = tickets.filter((t) => t.bookingId === booking.bookingId);
  const bookingIncidents = incidents.filter((i) => i.bookingId === booking.bookingId);
  const primaryPayment = bookingPayments.find((p) => p.paymentStatus === 'captured') ?? bookingPayments[0];

  const canAssign = ['requested', 'matching', 'accepted', 'driver_arriving', 'arrived'].includes(
    booking.bookingStatus,
  );

  return (
    <Modal
      open={Boolean(booking)}
      title={`Booking Details · ${booking.bookingReference}`}
      onClose={onClose}
      size="xl"
    >
      <div className="space-y-5">
        {/* Top Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <StatusLabel
              tone={statusTone(booking.bookingStatus)}
              label={booking.bookingStatus.replace(/_/g, ' ')}
            />
            <span className="text-slate-300" aria-hidden="true">·</span>
            <StatusLabel
              tone={statusTone(booking.paymentStatus)}
              label={`Payment: ${booking.paymentStatus.replace(/_/g, ' ')}`}
            />
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs text-[#68778A] tabular-nums">
              {booking.bookingDate} at {booking.pickupTime}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onAssignDriver && canAssign ? (
              <Button size="sm" variant="accent" onClick={() => onAssignDriver(booking)}>
                {booking.assignedDriverId ? 'Reassign Driver' : 'Assign Driver'}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => downloadBookingReceiptHtml(booking, primaryPayment)}
            >
              <Download className="w-3.5 h-3.5" />
              Receipt
            </Button>
          </div>
        </div>

        {/* 8-Tab Navigation Bar */}
        <div className="flex gap-1 overflow-x-auto pb-1 border-b border-slate-200">
          {DETAIL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#12A89D] text-[#14243A] font-semibold'
                    : 'border-transparent text-[#68778A] hover:text-[#172B43]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Bodies */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10 space-y-2">
              <p className="text-xs font-semibold text-[#68778A]">Booking Info</p>
              <p className="font-mono font-bold text-[#14243A]">{booking.bookingReference}</p>
              <p className="text-xs text-[#172B43] capitalize">
                Service: {booking.bookingType.replace('_', ' ')} ({booking.estimatedDurationHours} hrs)
              </p>
              <p className="text-xs text-[#172B43]">Vehicle: {booking.vehicleSummary}</p>
              {booking.vehicleTransmission ? (
                <p className="text-xs text-[#68778A] capitalize">
                  Transmission: {booking.vehicleTransmission}
                </p>
              ) : null}
            </div>

            <div className="p-4 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10 space-y-2">
              <p className="text-xs font-semibold text-[#68778A]">Fare Summary</p>
              <p className="text-xl font-bold text-[#14243A] tabular-nums">
                {formatInr(booking.finalFare ?? booking.estimatedFare)}
              </p>
              <p className="text-xs text-[#68778A] tabular-nums">
                Estimated Fare: {formatInr(booking.estimatedFare)}
              </p>
              {typeof booking.driverEstimatedEarnings === 'number' ? (
                <p className="text-xs text-[#16865B] tabular-nums">
                  Chauffeur Earnings: {formatInr(booking.driverFinalEarnings ?? booking.driverEstimatedEarnings)}
                </p>
              ) : null}
              {booking.cancellationReason ? (
                <p className="text-xs text-[#D64C4C]">
                  Cancellation: {booking.cancellationReason}
                </p>
              ) : null}
            </div>

            {booking.specialInstructions ? (
              <div className="sm:col-span-2 p-3.5 rounded-lg border border-slate-200 bg-white text-xs text-[#172B43]">
                <span className="font-semibold text-[#68778A]">Special Instructions: </span>
                {booking.specialInstructions}
              </div>
            ) : null}
          </div>
        )}

        {activeTab === 'customer' && (
          <div className="p-4 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10 space-y-2 text-sm">
            <p className="text-xs font-semibold text-[#68778A]">Customer Account</p>
            <p className="text-base font-bold text-[#14243A]">
              {customer?.fullName || 'Registered Customer'}
            </p>
            <p className="text-xs text-[#68778A] font-mono">Customer ID: {booking.customerId}</p>
            <p className="text-xs text-[#172B43]">City: {customer?.city || booking.city}</p>
            <p className="text-xs text-[#172B43]">
              Vehicle Booked: {booking.vehicleSummary}
            </p>
            {customer ? (
              <StatusLabel
                tone={customer.accountStatus === 'active' ? 'success' : 'warning'}
                label={`Account ${customer.accountStatus.replace('_', ' ')}`}
              />
            ) : null}
          </div>
        )}

        {activeTab === 'driver' && (
          <div className="space-y-4">
            {booking.assignedDriverId ? (
              <div className="p-4 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-bold text-[#14243A]">
                    {driver?.fullName || booking.assignedDriverName || 'Assigned Chauffeur'}
                  </p>
                  {driver ? (
                    <StatusLabel
                      tone={statusTone(driver.verificationStatus)}
                      label={driver.verificationStatus.replace('_', ' ')}
                    />
                  ) : null}
                </div>
                <p className="text-xs font-mono text-[#68778A]">
                  Driver ID: {booking.assignedDriverId}
                </p>
                {driver ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs">
                    <div>
                      <p className="text-[#68778A]">Experience</p>
                      <p className="font-semibold text-[#172B43]">{driver.experienceYears} years</p>
                    </div>
                    <div>
                      <p className="text-[#68778A]">Rating</p>
                      <p className="font-semibold text-[#172B43] tabular-nums">
                        {driver.averageRating > 0 ? driver.averageRating.toFixed(1) : 'New'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#68778A]">Availability</p>
                      <p className="font-semibold text-[#172B43] capitalize">{driver.availabilityStatus}</p>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyState
                icon={<UserCheck className="w-5 h-5" />}
                title="No driver assigned yet"
                description="Assign a verified chauffeur to begin dispatch and live GPS tracking."
                action={
                  onAssignDriver && canAssign ? (
                    <Button size="sm" variant="accent" onClick={() => onAssignDriver(booking)}>
                      Assign Driver Now
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        )}

        {activeTab === 'route' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="text-[#68778A]">Pickup ({booking.pickupArea || booking.city})</p>
                <p className="font-medium text-[#172B43]">{booking.pickupAddress}</p>
                {booking.destinationAddress ? (
                  <p className="text-[#68778A] pt-1">Destination: {booking.destinationAddress}</p>
                ) : null}
              </div>
              <TelemetryFreshnessLabel
                lastUpdatedMs={
                  driverLocation?.sharingEnabled === false
                    ? null
                    : (extractTimestampMs(driverLocation?.updatedAt) ??
                        booking.lastLocationSyncAtMs ??
                        null)
                }
                nowMs={nowMs}
              />
            </div>

            <LiveTripMap
              bookingReference={booking.bookingReference}
              bookingStatus={booking.bookingStatus}
              pickupAddress={booking.pickupAddress}
              pickupCoords={{
                lat: booking.pickupLat ?? 17.4239,
                lng: booking.pickupLng ?? 78.427,
              }}
              destinationAddress={booking.destinationAddress}
              destinationCoords={
                typeof booking.destinationLat === 'number' &&
                typeof booking.destinationLng === 'number'
                  ? { lat: booking.destinationLat, lng: booking.destinationLng }
                  : undefined
              }
              driverLocation={driverLocation}
              driverName={booking.assignedDriverName}
              etaMinutes={booking.driverEtaMinutes}
              distanceKm={booking.driverDistanceKm}
              nowMs={nowMs}
            />
          </div>
        )}

        {activeTab === 'payment' && (
          <div className="space-y-3">
            {bookingPayments.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="w-5 h-5" />}
                title="No payment transactions yet"
                description="Razorpay orders and verified payment captures linked to this booking appear here."
              />
            ) : (
              bookingPayments.map((p) => (
                <div
                  key={p.paymentId}
                  className="p-4 rounded-lg border border-[#14243A]/10 bg-[#F6F4EF] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#14243A]">{p.gatewayOrderId}</span>
                    <StatusLabel tone={statusTone(p.paymentStatus)} label={p.paymentStatus} />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div>
                      <p className="text-[#68778A]">Total Paid</p>
                      <p className="font-bold text-[#14243A] tabular-nums">{formatInr(p.amount)}</p>
                    </div>
                    <div>
                      <p className="text-[#68778A]">Ride Subtotal</p>
                      <p className="font-semibold tabular-nums">{formatInr(p.rideSubtotalInr)}</p>
                    </div>
                    <div>
                      <p className="text-[#68778A]">Commission</p>
                      <p className="font-semibold text-[#0E8B82] tabular-nums">{formatInr(p.platformCommissionInr)}</p>
                    </div>
                    <div>
                      <p className="text-[#68778A]">Driver Net</p>
                      <p className="font-semibold text-[#16865B] tabular-nums">{formatInr(p.driverNetEarningsInr)}</p>
                    </div>
                  </div>
                  {p.gatewayPaymentId ? (
                    <p className="font-mono text-[#68778A]">Payment ID: {p.gatewayPaymentId}</p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'refunds' && (
          <div className="space-y-3">
            {bookingRefunds.length === 0 ? (
              <EmptyState
                icon={<RotateCcw className="w-5 h-5" />}
                title="No refunds recorded"
                description="Refund requests and gateway refund records linked to this booking appear here."
              />
            ) : (
              bookingRefunds.map((r) => (
                <div
                  key={r.refundId}
                  className="p-4 rounded-lg border border-[#14243A]/10 bg-[#F6F4EF] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#14243A]">{formatInr(r.amount)} · {r.reason}</p>
                    <p className="text-[#68778A] font-mono mt-0.5">{r.refundId}</p>
                  </div>
                  <StatusLabel tone={statusTone(r.status)} label={r.status} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'support' && (
          <div className="space-y-3">
            {bookingTickets.length === 0 && bookingIncidents.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="w-5 h-5" />}
                title="No support tickets or safety incidents"
                description="Escalations or SOS alerts associated with this booking will show here."
              />
            ) : (
              <>
                {bookingIncidents.map((inc) => (
                  <div
                    key={inc.incidentId}
                    className="p-3.5 rounded-lg border border-red-200 bg-red-50/60 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#D64C4C] capitalize">
                        Safety · {inc.incidentType.replace('_', ' ')} ({inc.severity})
                      </span>
                      <StatusLabel tone={statusTone(inc.status)} label={inc.status} />
                    </div>
                    <p className="text-[#172B43]">{inc.description}</p>
                  </div>
                ))}
                {bookingTickets.map((t) => (
                  <div
                    key={t.ticketId}
                    className="p-3.5 rounded-lg border border-[#14243A]/10 bg-[#F6F4EF] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#14243A]">{t.subject}</span>
                      <StatusLabel tone={statusTone(t.status)} label={t.status.replace('_', ' ')} />
                    </div>
                    <p className="text-[#68778A]">{t.description}</p>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-3">
            {loadingEvents ? (
              <LoadingSkeleton rows={3} />
            ) : events.length === 0 ? (
              <EmptyState
                icon={<History className="w-5 h-5" />}
                title="No activity events logged"
                description="Lifecycle transitions for this booking are captured automatically."
              />
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="p-3 rounded-lg border border-slate-200 bg-white flex flex-wrap items-start justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#14243A]">
                        {ev.fromStatus.replace(/_/g, ' ')} → {ev.toStatus.replace(/_/g, ' ')}
                      </p>
                      {ev.note ? <p className="text-[#68778A] mt-0.5">{ev.note}</p> : null}
                      <p className="text-[#68778A] mt-0.5 capitalize">Actor role: {ev.actorRole}</p>
                    </div>
                    <span className="text-[#68778A] tabular-nums">{formatTs(ev.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
