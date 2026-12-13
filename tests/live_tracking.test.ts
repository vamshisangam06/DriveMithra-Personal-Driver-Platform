import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  appendTrailCoordinate,
  classifyGpsFreshness,
  computeTargetPointAndDistance,
  computeTripProgressMetrics,
  extractTimestampMs,
  formatCompassBearing,
  resolveTrackingPhase,
} from '../src/services/trackingMetrics';

describe('Real-Time GPS Tracking Metrics & Helpers', () => {
  const pickupCoords = { lat: 17.4401, lng: 78.3489 }; // Gachibowli
  const destinationCoords = { lat: 17.4239, lng: 78.4738 }; // Banjara Hills / Tank Bund

  it('resolves distinct customer phase messaging for approach, arrival, routed ride, and hourly ride', () => {
    expect(resolveTrackingPhase('accepted', true).badgeText).toBe('Chauffeur Assigned');
    expect(resolveTrackingPhase('driver_arriving', false).badgeText).toBe('Approaching Pickup');
    expect(resolveTrackingPhase('arrived', true).phase).toBe('arrived');
    expect(resolveTrackingPhase('in_progress', true).phase).toBe('in_progress_routed');
    expect(resolveTrackingPhase('in_progress', false).phase).toBe('in_progress_hourly');
  });

  it('targets pickup during approach and switches to destination during active ride', () => {
    const driverNearHitec = {
      driverId: 'drv-1',
      latitude: 17.4504,
      longitude: 78.3809,
      accuracy: 12,
      sharingEnabled: true,
    };

    const approach = computeTargetPointAndDistance({
      bookingStatus: 'driver_arriving',
      pickupCoords,
      destinationCoords,
      driverLocation: driverNearHitec,
      storedDistanceKm: 5.5,
    });
    expect(approach.targetKind).toBe('pickup');
    expect(approach.targetPoint).toEqual(pickupCoords);
    expect(approach.fallbackDistanceKm).toBeGreaterThan(2);

    const inProgressRouted = computeTargetPointAndDistance({
      bookingStatus: 'in_progress',
      pickupCoords,
      destinationCoords,
      driverLocation: driverNearHitec,
    });
    expect(inProgressRouted.targetKind).toBe('destination');
    expect(inProgressRouted.targetPoint).toEqual(destinationCoords);
    expect(inProgressRouted.fallbackDistanceKm).toBeGreaterThan(9);

    const arrivedNoDrop = computeTargetPointAndDistance({
      bookingStatus: 'arrived',
      pickupCoords,
      driverLocation: driverNearHitec,
    });
    expect(arrivedNoDrop.fallbackDistanceKm).toBe(0);

    const hourlyActive = computeTargetPointAndDistance({
      bookingStatus: 'in_progress',
      pickupCoords,
      driverLocation: driverNearHitec,
    });
    expect(hourlyActive.targetKind).toBe('none');
    expect(hourlyActive.distanceFromPickupKm).toBeGreaterThan(2);
  });

  it('deduplicates GPS trail points under minStepMeters and caps array length', () => {
    let trail = appendTrailCoordinate([], { lat: 17.4401, lng: 78.3489 }, 12, 3);
    expect(trail).toHaveLength(1);

    // Tiny GPS jitter (~2m) should be ignored
    trail = appendTrailCoordinate(trail, { lat: 17.44011, lng: 78.34891 }, 12, 3);
    expect(trail).toHaveLength(1);

    // Meaningful steps (>12m) should append and cap at maxPoints=3
    trail = appendTrailCoordinate(trail, { lat: 17.4415, lng: 78.35 }, 12, 3);
    trail = appendTrailCoordinate(trail, { lat: 17.443, lng: 78.352 }, 12, 3);
    trail = appendTrailCoordinate(trail, { lat: 17.445, lng: 78.354 }, 12, 3);
    expect(trail).toHaveLength(3);
    expect(trail[0]).toEqual({ lat: 17.4415, lng: 78.35 });
  });

  it('computes elapsed time, package completion percent, and overtime cleanly', () => {
    const start = 1_700_000_000_000;
    const midTrip = computeTripProgressMetrics({
      startedAtMs: start,
      estimatedDurationHours: 2,
      nowMs: start + 60 * 60 * 1000, // 1h elapsed of 2h
    });
    expect(midTrip.progressPercent).toBe(50);
    expect(midTrip.overtimeMinutes).toBe(0);
    expect(midTrip.formattedElapsed).toBe('1h 00m 00s');
    expect(midTrip.formattedScheduled).toBe('2h 00m package');

    const overtimeTrip = computeTripProgressMetrics({
      startedAtMs: start,
      estimatedDurationHours: 1,
      nowMs: start + 75 * 60 * 1000, // 1h 15m elapsed of 1h
    });
    expect(overtimeTrip.progressPercent).toBe(100);
    expect(overtimeTrip.overtimeMinutes).toBe(15);
  });

  it('classifies GPS freshness and parses Firestore-style timestamps', () => {
    const now = 1_700_000_100_000;
    const tsSeconds = Math.floor((now - 5000) / 1000);
    const parsed = extractTimestampMs({ seconds: tsSeconds, nanoseconds: 0 });
    expect(parsed).toBe(tsSeconds * 1000);

    expect(classifyGpsFreshness(parsed, now, true).state).toBe('live');
    expect(classifyGpsFreshness(now - 35_000, now, true).state).toBe('delayed');
    expect(classifyGpsFreshness(now - 125_000, now, true).state).toBe('stale');
    expect(classifyGpsFreshness(null, now, false).state).toBe('awaiting');
  });

  it('formats compass bearings safely', () => {
    expect(formatCompassBearing(0)).toBe('N (0°)');
    expect(formatCompassBearing(90)).toBe('E (90°)');
    expect(formatCompassBearing(225)).toBe('SW (225°)');
    expect(formatCompassBearing(undefined)).toBeNull();
  });

  it('maintains Google Maps compliance and real-time subscription integrity in tracking UI', () => {
    const liveMapSrc = readFileSync(
      resolve(process.cwd(), 'src/components/maps/LiveTripMap.tsx'),
      'utf8',
    );
    const customerPanelSrc = readFileSync(
      resolve(process.cwd(), 'src/components/customer/CustomerLiveTrackingPanel.tsx'),
      'utf8',
    );

    expect(liveMapSrc).toContain('mapId="DEMO_MAP_ID"');
    expect(liveMapSrc).toContain('gmp_mcp_codeassist_v1_aistudio');
    expect(liveMapSrc).toContain("useMapsLibrary('routes')");
    expect(liveMapSrc).toContain('Route.computeRoutes');
    expect(liveMapSrc).not.toContain('DirectionsService');
    expect(liveMapSrc).not.toContain('google.maps.Marker(');
    expect(liveMapSrc).not.toContain('setInterval');
    expect(customerPanelSrc).toContain('<LiveTripMap');
    expect(customerPanelSrc).not.toContain('setInterval');
  });
});
