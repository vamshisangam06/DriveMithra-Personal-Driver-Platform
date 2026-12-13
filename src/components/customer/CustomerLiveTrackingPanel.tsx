import React, { useMemo } from 'react';
import {
  Bell,
  Car,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  MapPin,
  Navigation,
  RefreshCw,
  Share2,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { Button, Card, StatusLabel } from '../ui/Primitives';
import { LiveTripMap } from '../maps/LiveTripMap';
import { VerifiedTrustBadge } from './DriverProfileCard';
import {
  classifyGpsFreshness,
  computeTripProgressMetrics,
  extractTimestampMs,
  resolveTrackingPhase,
} from '../../services/trackingMetrics';
import type {
  BookingOtpPrivateRecord,
  BookingRecord,
  DriverLocationRecord,
  VehicleHandoverChecklist,
} from '../../types/domain';

export interface CustomerLiveTrackingPanelProps {
  booking: BookingRecord;
  driverLocation: DriverLocationRecord | null;
  nowMs: number;
  driverRating?: {
    averageRating: number;
    publishedCount: number;
    onInspectDossier?: () => void;
  } | null;
  activeOtp: BookingOtpPrivateRecord | null;
  generatingOtp: boolean;
  otpCopied: boolean;
  onCopyOtp: (otp: string) => void;
  onRegenerateOtp: (booking: BookingRecord) => void;
  pushPerm: NotificationPermission | 'unsupported';
  onEnablePush: () => void;
  onOpenTripShare: (booking: BookingRecord) => void;
  onOpenSos: () => void;
  handoverChecklist: VehicleHandoverChecklist;
  onChangeHandoverChecklist: (next: VehicleHandoverChecklist) => void;
  handoverNotes: string;
  onChangeHandoverNotes: (notes: string) => void;
  savingHandover: boolean;
  onConfirmHandover: (booking: BookingRecord) => void;
  compact?: boolean;
}

const STEP_ITEMS = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'driver_arriving', label: 'En Route' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'in_progress', label: 'Active Ride' },
] as const;

export function CustomerLiveTrackingPanel({
  booking,
  driverLocation,
  nowMs,
  driverRating,
  activeOtp,
  generatingOtp,
  otpCopied,
  onCopyOtp,
  onRegenerateOtp,
  pushPerm,
  onEnablePush,
  onOpenTripShare,
  onOpenSos,
  handoverChecklist,
  onChangeHandoverChecklist,
  handoverNotes,
  onChangeHandoverNotes,
  savingHandover,
  onConfirmHandover,
  compact = false,
}: CustomerLiveTrackingPanelProps) {
  const pickupCoords = useMemo(
    () => ({
      lat: booking.pickupLat ?? 17.385,
      lng: booking.pickupLng ?? 78.4867,
    }),
    [booking.pickupLat, booking.pickupLng],
  );

  const destinationCoords = useMemo(
    () =>
      booking.destinationLat !== undefined && booking.destinationLng !== undefined
        ? {
            lat: booking.destinationLat,
            lng: booking.destinationLng,
          }
        : undefined,
    [booking.destinationLat, booking.destinationLng],
  );

  const hasDestination = Boolean(destinationCoords);
  const phaseMeta = resolveTrackingPhase(booking.bookingStatus, hasDestination);
  const tripProgress = useMemo(
    () =>
      computeTripProgressMetrics({
        startedAtMs: booking.startedAtMs,
        estimatedDurationHours: booking.estimatedDurationHours,
        nowMs,
      }),
    [booking.startedAtMs, booking.estimatedDurationHours, nowMs],
  );

  const updatedAtMs = useMemo(
    () => extractTimestampMs(driverLocation?.updatedAt),
    [driverLocation?.updatedAt],
  );
  const freshness = classifyGpsFreshness(
    updatedAtMs,
    nowMs,
    Boolean(driverLocation?.sharingEnabled),
  );

  const activeStepIdx = STEP_ITEMS.findIndex((item) => item.key === booking.bookingStatus);
  const isRideUnderway = booking.bookingStatus === 'in_progress';

  return (
    <Card className="border-teal-200 bg-white space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {booking.bookingReference} · {phaseMeta.headline}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#0B1F3A]">
              Chauffeur {booking.assignedDriverName || 'Assigned'}
            </h2>
            {booking.assignedDriverId && driverRating ? (
              <div className="flex flex-wrap items-center gap-2">
                <VerifiedTrustBadge
                  compact
                  onClick={driverRating.onInspectDossier}
                />
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-mono font-semibold text-amber-800 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  {driverRating.averageRating.toFixed(1)} ({driverRating.publishedCount})
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusLabel
            tone={
              freshness.state === 'live'
                ? 'success'
                : freshness.state === 'delayed'
                  ? 'warning'
                  : 'info'
            }
            label={freshness.label}
          />
          <StatusLabel
            tone={
              booking.bookingStatus === 'arrived' || booking.bookingStatus === 'in_progress'
                ? 'success'
                : 'info'
            }
            label={booking.bookingStatus.replace('_', ' ')}
          />
          {!compact && pushPerm === 'default' ? (
            <Button size="sm" variant="secondary" onClick={onEnablePush}>
              <Bell className="w-3.5 h-3.5" />
              Enable Alerts
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4-Step Real-Time Phase Stepper */}
      <div className="grid grid-cols-4 gap-2 text-center text-xs">
        {STEP_ITEMS.map((step, idx) => {
          const reached = activeStepIdx >= idx;
          const isCurrent = activeStepIdx === idx;
          return (
            <div
              key={step.key}
              className={`py-2 px-2 rounded-xl border font-medium transition-colors ${
                isCurrent
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                  : reached
                    ? 'bg-teal-50 text-[#0F766E] border-teal-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>

      {/* Route Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
        <div className="flex items-start gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-0.5">
            <p className="truncate">
              <span className="font-semibold text-[#0B1F3A]">Pickup:</span> {booking.pickupAddress}
            </p>
            <p className="truncate text-slate-500">
              <span className="font-semibold text-slate-700">Destination:</span>{' '}
              {booking.destinationAddress || 'Open hourly chauffeur package (no fixed drop)'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-slate-600">
          <Car className="w-3.5 h-3.5 text-[#1D4ED8]" />
          <span className="font-medium">{booking.vehicleSummary}</span>
        </div>
      </div>

      {/* Approach / Active-Ride Controls + Safety Grid */}
      {!compact ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {isRideUnderway ? (
            <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                  <Clock className="w-4 h-4 text-[#0D9488]" />
                  Active Ride Progress · Verified Handover
                </span>
                <span className="text-xs font-mono text-slate-600 tabular-nums">
                  {tripProgress.formattedScheduled}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">
                  {tripProgress.formattedElapsed}
                </p>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    tripProgress.overtimeMinutes > 0 ? 'text-amber-700' : 'text-[#0F766E]'
                  }`}
                >
                  {tripProgress.overtimeMinutes > 0
                    ? `+${tripProgress.overtimeMinutes}m over booked window`
                    : `${tripProgress.progressPercent}% of booked window`}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-teal-100 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    tripProgress.overtimeMinutes > 0 ? 'bg-amber-500' : 'bg-[#0D9488]'
                  }`}
                  style={{ width: `${tripProgress.progressPercent}%` }}
                />
              </div>

              <p className="text-xs text-slate-600">
                Chauffeur {booking.assignedDriverName} is driving your {booking.vehicleSummary}.
                {hasDestination
                  ? ' Follow the live teal destination route below.'
                  : ' Live distance from pickup and elapsed session time update automatically.'}
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#1D4ED8]" />
                  <span className="text-xs font-semibold text-[#0B1F3A]">
                    Pickup Security OTP
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={generatingOtp}
                  onClick={() => onRegenerateOtp(booking)}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {generatingOtp ? 'Generating...' : 'Regenerate'}
                </Button>
              </div>
              {activeOtp ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-2xl font-bold font-mono tracking-[0.22em] tabular-nums text-[#0B1F3A]">
                      {activeOtp.otp}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {activeOtp.otpExpiresAtMs > nowMs
                        ? `Expires in ${Math.max(1, Math.ceil((activeOtp.otpExpiresAtMs - nowMs) / 60000))}m · Share only at handover`
                        : 'OTP expired — tap Regenerate'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onCopyOtp(activeOtp.otp)}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {otpCopied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {generatingOtp
                    ? 'Generating one-time pickup PIN...'
                    : 'Tap Regenerate to create your 4-digit Pickup OTP.'}
                </p>
              )}
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0B1F3A]">
                Trip Safety & Family Sharing
              </p>
              <p className="text-xs text-slate-600">
                Share your live booking status and chauffeur summary with family or raise an instant safety alert.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => onOpenTripShare(booking)}>
                <Share2 className="w-3.5 h-3.5" />
                Share Trip with Family
              </Button>
              <Button size="sm" variant="danger" onClick={onOpenSos}>
                <ShieldAlert className="w-3.5 h-3.5" />
                Emergency SOS
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div className="flex items-center gap-2 font-mono tabular-nums text-[#0B1F3A]">
            {isRideUnderway ? (
              <>
                <Clock className="w-4 h-4 text-[#0D9488]" />
                <span className="font-semibold">Elapsed: {tripProgress.formattedElapsed}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600">{tripProgress.formattedScheduled}</span>
              </>
            ) : (
              <>
                <Navigation className="w-4 h-4 text-[#1D4ED8]" />
                <span className="font-semibold">
                  {activeOtp ? `Pickup OTP: ${activeOtp.otp}` : 'Approaching pickup point'}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => onOpenTripShare(booking)}>
              <Share2 className="w-3.5 h-3.5" />
              Share
            </Button>
            <Button size="sm" variant="danger" onClick={onOpenSos}>
              <ShieldAlert className="w-3.5 h-3.5" />
              SOS
            </Button>
          </div>
        </div>
      )}

      {/* Vehicle Handover Checklist (arrived or in_progress) */}
      {!compact && ['arrived', 'in_progress'].includes(booking.bookingStatus) ? (
        <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B1F3A]">
              Vehicle Handover Confirmation ({booking.vehicleSummary})
            </span>
            {booking.handoverConfirmedByCustomer ? (
              <StatusLabel tone="success" label="Customer Confirmed" />
            ) : (
              <StatusLabel tone="warning" label="Confirm Handover" />
            )}
          </div>
          {booking.handoverConfirmedByCustomer ? (
            <p className="text-xs text-slate-600">
              Exterior walkaround, fuel level, and keys/RC verification logged for this trip.
              {booking.handoverNotes ? ` Note: ${booking.handoverNotes}` : ''}
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={handoverChecklist.exteriorWalkaroundOk}
                    onChange={(e) =>
                      onChangeHandoverChecklist({
                        ...handoverChecklist,
                        exteriorWalkaroundOk: e.target.checked,
                      })
                    }
                  />
                  <span>Exterior inspected</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={handoverChecklist.fuelLevelChecked}
                    onChange={(e) =>
                      onChangeHandoverChecklist({
                        ...handoverChecklist,
                        fuelLevelChecked: e.target.checked,
                      })
                    }
                  />
                  <span>Fuel & odometer noted</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={handoverChecklist.keysAndDocsVerified}
                    onChange={(e) =>
                      onChangeHandoverChecklist({
                        ...handoverChecklist,
                        keysAndDocsVerified: e.target.checked,
                      })
                    }
                  />
                  <span>Keys & RC/Ins handed over</span>
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={handoverNotes}
                  onChange={(e) => onChangeHandoverNotes(e.target.value)}
                  placeholder="Optional handover note (e.g. half tank, minor bumper scratch)"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs"
                />
                <Button
                  size="sm"
                  variant="accent"
                  disabled={savingHandover}
                  onClick={() => onConfirmHandover(booking)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savingHandover ? 'Saving...' : 'Confirm Handover'}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Interactive Real-Time Google Map */}
      <LiveTripMap
        bookingReference={booking.bookingReference}
        bookingStatus={booking.bookingStatus}
        pickupAddress={booking.pickupAddress}
        pickupCoords={pickupCoords}
        destinationAddress={booking.destinationAddress}
        destinationCoords={destinationCoords}
        driverName={booking.assignedDriverName}
        driverLocation={driverLocation}
        etaMinutes={booking.driverEtaMinutes}
        distanceKm={booking.driverDistanceKm}
        heightClassName={compact ? 'h-[280px]' : 'h-[340px] md:h-[380px]'}
        nowMs={nowMs}
      />

      {!driverLocation ? (
        <p className="text-xs text-slate-500">
          Waiting for {booking.assignedDriverName || 'chauffeur'} to begin GPS broadcast. The live vehicle marker and driving route appear automatically once location sharing starts.
        </p>
      ) : null}
    </Card>
  );
}
