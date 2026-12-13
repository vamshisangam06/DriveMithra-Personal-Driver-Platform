import { distanceMetersBetween } from './geolocation';
import type { BookingStatus, DriverLocationRecord } from '../types/domain';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type TrackingPhase =
  | 'approach'
  | 'arrived'
  | 'in_progress_routed'
  | 'in_progress_hourly';

export interface TrackingPhaseMeta {
  phase: TrackingPhase;
  badgeText: string;
  headline: string;
  targetLabel: string;
}

export interface TargetDistanceResult {
  originPoint: LatLngPoint | null;
  targetPoint: LatLngPoint | null;
  targetKind: 'pickup' | 'destination' | 'none';
  fallbackDistanceKm?: number;
  distanceFromPickupKm?: number;
}

export interface TripProgressMetrics {
  elapsedSeconds: number;
  elapsedMinutes: number;
  scheduledMinutes: number;
  progressPercent: number;
  overtimeMinutes: number;
  formattedElapsed: string;
  formattedScheduled: string;
}

export type GpsFreshnessState = 'awaiting' | 'live' | 'delayed' | 'stale';

export interface GpsFreshnessInfo {
  state: GpsFreshnessState;
  ageSeconds: number | null;
  label: string;
}

export function extractTimestampMs(ts: unknown): number | null {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return ts;
  }
  if (ts instanceof Date && !Number.isNaN(ts.getTime())) {
    return ts.getTime();
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const ns = typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds) ? obj.nanoseconds : 0;
      return Math.round(obj.seconds * 1000 + ns / 1_000_000);
    }
  }
  return null;
}

export function resolveTrackingPhase(
  bookingStatus: BookingStatus,
  hasDestination: boolean,
): TrackingPhaseMeta {
  if (bookingStatus === 'arrived') {
    return {
      phase: 'arrived',
      badgeText: 'At Pickup',
      headline: 'Chauffeur arrived at your pickup point',
      targetLabel: hasDestination ? 'Destination Route' : 'Pickup Point',
    };
  }
  if (bookingStatus === 'in_progress') {
    if (hasDestination) {
      return {
        phase: 'in_progress_routed',
        badgeText: 'Active Ride',
        headline: 'On trip toward destination',
        targetLabel: 'To Destination',
      };
    }
    return {
      phase: 'in_progress_hourly',
      badgeText: 'Active Ride',
      headline: 'Chauffeur session underway',
      targetLabel: 'From Pickup',
    };
  }
  if (bookingStatus === 'driver_arriving') {
    return {
      phase: 'approach',
      badgeText: 'Approaching Pickup',
      headline: 'Chauffeur is en route to your pickup',
      targetLabel: 'To Pickup',
    };
  }
  return {
    phase: 'approach',
    badgeText: 'Chauffeur Assigned',
    headline: 'Chauffeur preparing for pickup',
    targetLabel: 'To Pickup',
  };
}

export function computeTargetPointAndDistance(params: {
  bookingStatus: BookingStatus;
  pickupCoords: LatLngPoint;
  destinationCoords?: LatLngPoint;
  driverLocation?: DriverLocationRecord | null;
  storedDistanceKm?: number;
}): TargetDistanceResult {
  const { bookingStatus, pickupCoords, destinationCoords, driverLocation, storedDistanceKm } =
    params;

  const driverActivePoint: LatLngPoint | null =
    driverLocation && driverLocation.sharingEnabled
      ? { lat: driverLocation.latitude, lng: driverLocation.longitude }
      : null;

  const isTripUnderway = bookingStatus === 'arrived' || bookingStatus === 'in_progress';

  const originPoint = isTripUnderway ? (driverActivePoint ?? pickupCoords) : driverActivePoint;
  const targetPoint = isTripUnderway
    ? (destinationCoords ?? null)
    : driverActivePoint
      ? pickupCoords
      : null;

  const targetKind: TargetDistanceResult['targetKind'] = isTripUnderway
    ? destinationCoords
      ? 'destination'
      : 'none'
    : driverActivePoint
      ? 'pickup'
      : 'none';

  const distanceFromPickupKm =
    driverActivePoint
      ? Math.round(
          (distanceMetersBetween(
            driverActivePoint.lat,
            driverActivePoint.lng,
            pickupCoords.lat,
            pickupCoords.lng,
          ) /
            1000) *
            1.32 *
            10,
        ) / 10
      : undefined;

  let fallbackDistanceKm: number | undefined;
  if (bookingStatus === 'arrived' && !destinationCoords) {
    fallbackDistanceKm = 0;
  } else if (driverActivePoint && targetPoint) {
    fallbackDistanceKm =
      Math.round(
        (distanceMetersBetween(
          driverActivePoint.lat,
          driverActivePoint.lng,
          targetPoint.lat,
          targetPoint.lng,
        ) /
          1000) *
          1.32 *
          10,
      ) / 10;
  } else if (!isTripUnderway) {
    fallbackDistanceKm = storedDistanceKm;
  }

  return {
    originPoint,
    targetPoint,
    targetKind,
    fallbackDistanceKm,
    distanceFromPickupKm,
  };
}

export function appendTrailCoordinate(
  trail: LatLngPoint[],
  next: LatLngPoint | null,
  minStepMeters = 12,
  maxPoints = 60,
): LatLngPoint[] {
  if (!next || !Number.isFinite(next.lat) || !Number.isFinite(next.lng)) {
    return trail;
  }
  if (trail.length === 0) {
    return [{ lat: next.lat, lng: next.lng }];
  }
  const last = trail[trail.length - 1];
  const moved = distanceMetersBetween(last.lat, last.lng, next.lat, next.lng);
  if (moved < minStepMeters) {
    return trail;
  }
  const updated = [...trail, { lat: next.lat, lng: next.lng }];
  if (updated.length > maxPoints) {
    return updated.slice(updated.length - maxPoints);
  }
  return updated;
}

export function formatCompassBearing(heading?: number): string | null {
  if (typeof heading !== 'number' || !Number.isFinite(heading) || heading < 0 || heading > 360) {
    return null;
  }
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((heading % 360) / 45)) % 8;
  return `${dirs[idx]} (${Math.round(heading)}°)`;
}

export function computeTripProgressMetrics(params: {
  startedAtMs?: number;
  estimatedDurationHours: number;
  nowMs: number;
}): TripProgressMetrics {
  const scheduledHours = Math.max(1, params.estimatedDurationHours || 1);
  const scheduledMinutes = Math.round(scheduledHours * 60);
  const elapsedSeconds = params.startedAtMs
    ? Math.max(0, Math.floor((params.nowMs - params.startedAtMs) / 1000))
    : 0;
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  const progressPercent = Math.min(100, Math.round((elapsedSeconds / (scheduledMinutes * 60)) * 100));
  const overtimeMinutes = Math.max(0, elapsedMinutes - scheduledMinutes);

  const hrs = Math.floor(elapsedSeconds / 3600);
  const mins = Math.floor((elapsedSeconds % 3600) / 60);
  const secs = elapsedSeconds % 60;

  const formattedElapsed = params.startedAtMs
    ? hrs > 0
      ? `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
      : `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
    : '00m 00s';

  const schedHrs = Math.floor(scheduledMinutes / 60);
  const schedMins = scheduledMinutes % 60;
  const formattedScheduled =
    schedMins > 0 ? `${schedHrs}h ${schedMins}m package` : `${schedHrs}h 00m package`;

  return {
    elapsedSeconds,
    elapsedMinutes,
    scheduledMinutes,
    progressPercent,
    overtimeMinutes,
    formattedElapsed,
    formattedScheduled,
  };
}

export function classifyGpsFreshness(
  updatedAtMs: number | null,
  nowMs: number,
  sharingEnabled?: boolean,
): GpsFreshnessInfo {
  if (!sharingEnabled) {
    return {
      state: 'awaiting',
      ageSeconds: null,
      label: 'Awaiting GPS',
    };
  }
  if (!updatedAtMs) {
    return {
      state: 'live',
      ageSeconds: 0,
      label: 'Live GPS active',
    };
  }
  const ageSeconds = Math.max(0, Math.round((nowMs - updatedAtMs) / 1000));
  if (ageSeconds <= 18) {
    return {
      state: 'live',
      ageSeconds,
      label: ageSeconds <= 2 ? 'Live · just now' : `Live · ${ageSeconds}s ago`,
    };
  }
  if (ageSeconds <= 60) {
    return {
      state: 'delayed',
      ageSeconds,
      label: `Updated ${ageSeconds}s ago`,
    };
  }
  const mins = Math.floor(ageSeconds / 60);
  return {
    state: 'stale',
    ageSeconds,
    label: `Last seen ${mins}m ago`,
  };
}
