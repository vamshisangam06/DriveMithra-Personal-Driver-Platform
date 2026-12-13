import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computePickupEtaEstimate } from '../server/services/locationService';
import { validateBookingTransition } from '../server/services/stateMachine';
import {
  distanceMetersBetween,
  mapGeolocationError,
  shouldPublishLocationUpdate,
  type DeviceGpsFix,
} from '../src/services/geolocation';

describe('Phase 4 — Server Pickup ETA & Hyderabad Distance Calculations', () => {
  it('computes non-zero road distance and realistic ETA between Banjara Hills and HITEC City', () => {
    // Banjara Hills -> HITEC City (~6.8 km straight line, ~9.0 km road distance)
    const eta = computePickupEtaEstimate(17.4156, 78.4347, 17.4435, 78.3772);
    expect(eta.straightLineKm).toBeGreaterThan(5);
    expect(eta.roadDistanceKm).toBeGreaterThan(eta.straightLineKm);
    expect(eta.etaMinutes).toBeGreaterThanOrEqual(10);
  });

  it('returns 0 distance and 0 ETA when driver is already at pickup coordinates', () => {
    const eta = computePickupEtaEstimate(17.4156, 78.4347, 17.4156, 78.4347);
    expect(eta.straightLineKm).toBe(0);
    expect(eta.roadDistanceKm).toBe(0);
    expect(eta.etaMinutes).toBe(0);
  });
});

describe('Phase 4 — Real Device GPS Throttling & Error Handling', () => {
  const baseFix: DeviceGpsFix = {
    latitude: 17.4156,
    longitude: 78.4347,
    accuracy: 18,
    timestampMs: 1_700_000_000_000,
  };

  it('publishes initial GPS fix immediately and throttles stationary fixes under 25m and 8s', () => {
    expect(shouldPublishLocationUpdate(null, baseFix, 0)).toBe(true);

    const minorJitterSameTime: DeviceGpsFix = {
      ...baseFix,
      latitude: 17.41565, // ~5.5 meters
      timestampMs: baseFix.timestampMs + 3000,
    };
    expect(shouldPublishLocationUpdate(baseFix, minorJitterSameTime, baseFix.timestampMs)).toBe(
      false,
    );
  });

  it('publishes when driver moves >= 25 meters or when >= 8 seconds elapse', () => {
    const movedOver25m: DeviceGpsFix = {
      ...baseFix,
      latitude: 17.416, // ~44 meters north
      timestampMs: baseFix.timestampMs + 2000,
    };
    expect(distanceMetersBetween(baseFix.latitude, baseFix.longitude, movedOver25m.latitude, movedOver25m.longitude)).toBeGreaterThan(25);
    expect(shouldPublishLocationUpdate(baseFix, movedOver25m, baseFix.timestampMs)).toBe(true);

    const stationaryAfter8s: DeviceGpsFix = {
      ...baseFix,
      timestampMs: baseFix.timestampMs + 8500,
    };
    expect(shouldPublishLocationUpdate(baseFix, stationaryAfter8s, baseFix.timestampMs)).toBe(true);
  });

  it('maps browser geolocation denial, unavailability, and timeout errors to helpful messages', () => {
    const denied = mapGeolocationError({
      code: 1,
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
      message: 'User denied Geolocation',
    } as GeolocationPositionError);
    expect(denied.toLowerCase()).toContain('permission denied');

    const unavailable = mapGeolocationError({
      code: 2,
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
      message: 'Position unavailable',
    } as GeolocationPositionError);
    expect(unavailable.toLowerCase()).toContain('unavailable');
  });
});

describe('Phase 4 — En Route & Arrival State Transitions', () => {
  it('allows verified assigned driver to transition accepted -> driver_arriving -> arrived', () => {
    expect(
      validateBookingTransition({
        from: 'accepted',
        to: 'driver_arriving',
        actorRole: 'driver',
        driverAssigned: true,
        driverVerified: true,
      }).allowed,
    ).toBe(true);

    expect(
      validateBookingTransition({
        from: 'driver_arriving',
        to: 'arrived',
        actorRole: 'driver',
        driverAssigned: true,
        driverVerified: true,
      }).allowed,
    ).toBe(true);
  });

  it('rejects unverified drivers or direct customer attempts to mark driver arrived', () => {
    expect(
      validateBookingTransition({
        from: 'accepted',
        to: 'driver_arriving',
        actorRole: 'driver',
        driverAssigned: true,
        driverVerified: false,
      }).allowed,
    ).toBe(false);

    expect(
      validateBookingTransition({
        from: 'driver_arriving',
        to: 'arrived',
        actorRole: 'customer',
      }).allowed,
    ).toBe(false);
  });
});

describe('Phase 4 — Live Location Firestore Privacy Rules & Maps Compliance', () => {
  const firestoreRules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const liveMapSource = readFileSync(
    resolve(process.cwd(), 'src/components/maps/LiveTripMap.tsx'),
    'utf8',
  );

  it('restricts driver_locations reads to owner, admin, or active assigned customer with sharingEnabled', () => {
    expect(firestoreRules).toContain('match /driver_locations/{driverId}');
    expect(firestoreRules).toContain('existing().sharingEnabled == true');
    expect(firestoreRules).toContain('assignedDriverId == driverId');
    expect(firestoreRules).toContain("bookingStatus in ['accepted', 'driver_arriving', 'arrived', 'in_progress']");
    expect(firestoreRules).toContain('allow list: if isAdmin()');
    expect(firestoreRules).toContain("verificationStatus == 'verified'");
  });

  it('enforces @vis.gl/react-google-maps modern Routes API, mapId, locale, and AI Studio attribution ID', () => {
    expect(liveMapSource).toContain("mapId=\"DEMO_MAP_ID\"");
    expect(liveMapSource).toContain("gmp_mcp_codeassist_v1_aistudio");
    expect(liveMapSource).toContain("useMapsLibrary('routes')");
    expect(liveMapSource).toContain('Route.computeRoutes');
    expect(liveMapSource).toContain("language=\"en\"");
    expect(liveMapSource).toContain("region=\"IN\"");
    expect(liveMapSource).not.toContain('DirectionsService');
    expect(liveMapSource).not.toContain('google.maps.Marker(');
  });
});
