import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, Navigation, Radio } from 'lucide-react';
import type { BookingStatus, DriverLocationRecord } from '../../types/domain';
import {
  appendTrailCoordinate,
  classifyGpsFreshness,
  computeTargetPointAndDistance,
  extractTimestampMs,
  formatCompassBearing,
  resolveTrackingPhase,
  type LatLngPoint,
} from '../../services/trackingMetrics';

export type { LatLngPoint };

export interface LiveTripMapProps {
  bookingReference: string;
  bookingStatus: BookingStatus;
  pickupAddress: string;
  pickupCoords: LatLngPoint;
  destinationAddress?: string;
  destinationCoords?: LatLngPoint;
  driverName?: string;
  driverLocation?: DriverLocationRecord | null;
  etaMinutes?: number;
  distanceKm?: number;
  heightClassName?: string;
  nowMs?: number;
  showLiveControls?: boolean;
  onRouteComputed?: (summary: { distanceKm: number; etaMinutes: number }) => void;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

interface MapsPolyline {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setOptions: (options: Record<string, unknown>) => void;
  setPath?: (path: LatLngPoint[]) => void;
}

interface ComputedRouteItem {
  createPolylines: () => MapsPolyline[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface RoutesLibraryHandle {
  Route: {
    computeRoutes: (request: Record<string, unknown>) => Promise<{ routes?: ComputedRouteItem[] }>;
  };
}

type ComputeRoutesPromise = Promise<{ routes?: ComputedRouteItem[] }>;

function quantizeCoord(point: LatLngPoint, precision = 3): string {
  return `${point.lat.toFixed(precision)},${point.lng.toFixed(precision)}`;
}

function isQuotaErrorMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('over_query_limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('overquotamaperror') ||
    lower.includes('quota')
  );
}

interface InnerMapProps {
  bookingReference: string;
  bookingStatus: BookingStatus;
  pickupAddress: string;
  pickupCoords: LatLngPoint;
  destinationAddress?: string;
  destinationCoords?: LatLngPoint;
  driverName?: string;
  driverLocation?: DriverLocationRecord | null;
  autoFollow: boolean;
  fitTrigger: number;
  trailPoints: LatLngPoint[];
  onUserPan: () => void;
  onRouteSummary: (details: { distanceKm: number; etaMinutes: number } | null) => void;
  onMapError: (msg: string | null) => void;
}

function LiveTripMapCanvas({
  bookingReference,
  bookingStatus,
  pickupAddress,
  pickupCoords,
  destinationAddress,
  destinationCoords,
  driverName,
  driverLocation,
  autoFollow,
  fitTrigger,
  trailPoints,
  onUserPan,
  onRouteSummary,
  onMapError,
}: InnerMapProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const loadingStatus = useApiLoadingStatus();

  const [selectedMarker, setSelectedMarker] = useState<'pickup' | 'destination' | 'driver' | null>(
    null,
  );

  const driverActivePoint: LatLngPoint | null =
    driverLocation && driverLocation.sharingEnabled
      ? { lat: driverLocation.latitude, lng: driverLocation.longitude }
      : null;

  const isTripUnderway = bookingStatus === 'arrived' || bookingStatus === 'in_progress';

  const routeOriginPoint: LatLngPoint | null = isTripUnderway
    ? (driverActivePoint ?? pickupCoords)
    : driverActivePoint;

  const routeDestinationPoint: LatLngPoint | null = isTripUnderway
    ? (destinationCoords ?? null)
    : driverActivePoint
      ? pickupCoords
      : null;

  const originKey = routeOriginPoint ? quantizeCoord(routeOriginPoint, 3) : '';
  const destinationKey = routeDestinationPoint ? quantizeCoord(routeDestinationPoint, 3) : '';

  const polylinesRef = useRef<MapsPolyline[]>([]);
  const trailPolylineRef = useRef<MapsPolyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const originRef = useRef<LatLngPoint | null>(routeOriginPoint);
  const destinationRef = useRef<LatLngPoint | null>(routeDestinationPoint);
  const onRouteSummaryRef = useRef(onRouteSummary);
  const onMapErrorRef = useRef(onMapError);
  const onUserPanRef = useRef(onUserPan);

  useEffect(() => {
    originRef.current = routeOriginPoint;
    destinationRef.current = routeDestinationPoint;
    onRouteSummaryRef.current = onRouteSummary;
    onMapErrorRef.current = onMapError;
    onUserPanRef.current = onUserPan;
  });

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(
        new CustomEvent('gmp-quota-exceeded', {
          detail: { message: 'Google Maps authorization failed or quota limit reached.' },
        }),
      );
      onMapErrorRef.current(
        'Live Google Map tiles are temporarily unavailable. Distance & ETA telemetry continue updating below.',
      );
    } else if (loadingStatus === APILoadingStatus.FAILED) {
      onMapErrorRef.current('Unable to reach Google Maps JavaScript API right now.');
    }
  }, [loadingStatus]);

  // Pause auto-follow whenever the customer manually pans/drags the map
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', () => {
      onUserPanRef.current();
    });
    return () => {
      listener?.remove?.();
    };
  }, [map]);

  // Follow driver updates smoothly when autoFollow is enabled
  useEffect(() => {
    if (!map || !autoFollow) return;
    if (driverActivePoint) {
      map.panTo(driverActivePoint);
    } else if (!routeOriginPoint || !routeDestinationPoint) {
      map.panTo(pickupCoords);
    }
  }, [
    map,
    autoFollow,
    pickupCoords.lat,
    pickupCoords.lng,
    driverActivePoint?.lat,
    driverActivePoint?.lng,
    routeOriginPoint,
    routeDestinationPoint,
  ]);

  // Fit all active markers in view when user presses Fit Route
  useEffect(() => {
    if (!map || !coreLib || fitTrigger === 0) return;
    const points: LatLngPoint[] = [pickupCoords];
    if (destinationCoords) points.push(destinationCoords);
    if (driverActivePoint) points.push(driverActivePoint);

    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(14);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    points.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, { top: 48, right: 40, bottom: 40, left: 40 });
  }, [
    map,
    coreLib,
    fitTrigger,
    pickupCoords.lat,
    pickupCoords.lng,
    destinationCoords?.lat,
    destinationCoords?.lng,
    driverActivePoint?.lat,
    driverActivePoint?.lng,
  ]);

  // Render live traveled GPS trail using imperative Polyline in useRef
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (trailPoints.length < 2) {
      if (trailPolylineRef.current) {
        trailPolylineRef.current.setMap(null);
        trailPolylineRef.current = null;
      }
      return;
    }

    if (!trailPolylineRef.current) {
      trailPolylineRef.current = new mapsLib.Polyline({
        path: trailPoints,
        strokeColor: '#0D9488',
        strokeOpacity: 0.72,
        strokeWeight: 4,
        zIndex: 20,
      }) as unknown as MapsPolyline;
      trailPolylineRef.current.setMap(map);
    } else {
      trailPolylineRef.current.setOptions({ path: trailPoints });
      if (trailPolylineRef.current.getMap() !== map) {
        trailPolylineRef.current.setMap(map);
      }
    }
  }, [map, mapsLib, trailPoints]);

  useEffect(() => {
    if (!originKey || !destinationKey || originKey === destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      if (originKey && destinationKey && originKey === destinationKey) {
        onRouteSummaryRef.current({ distanceKm: 0, etaMinutes: 0 });
      } else {
        onRouteSummaryRef.current(null);
      }
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const reqOrigin = originRef.current;
      const reqDestination = destinationRef.current;
      if (!reqOrigin || !reqDestination) return;

      const request: Record<string, unknown> = {
        origin: { lat: reqOrigin.lat, lng: reqOrigin.lng },
        destination: { lat: reqDestination.lat, lng: reqDestination.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      const routesService = routesLib as unknown as RoutesLibraryHandle;
      activePromise = routesService.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onMapErrorRef.current(null);

    activePromise
      .then(({ routes }: { routes?: ComputedRouteItem[] }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current(null);
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: MapsPolyline) => {
          polyline.setOptions({
            strokeColor: isTripUnderway ? '#0D9488' : '#1D4ED8',
            strokeOpacity: 0.92,
            strokeWeight: 5,
            zIndex: 30,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport && typeof map.fitBounds === 'function') {
          map.fitBounds(primaryRoute.viewport as Parameters<typeof map.fitBounds>[0]);
        }

        const distKm = Math.round(((primaryRoute.distanceMeters ?? 0) / 1000) * 10) / 10;
        const etaMin = Math.max(1, Math.round((primaryRoute.durationMillis ?? 0) / 60000));
        onRouteSummaryRef.current({ distanceKm: distKm, etaMinutes: etaMin });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const message = err instanceof Error ? err.message : 'Unable to compute driving route.';
        if (isQuotaErrorMessage(message)) {
          window.dispatchEvent(
            new CustomEvent('gmp-quota-exceeded', {
              detail: { message },
            }),
          );
        }
        onMapErrorRef.current('Route preview unavailable; showing live straight-line distance.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, isTripUnderway]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (trailPolylineRef.current) {
        trailPolylineRef.current.setMap(null);
        trailPolylineRef.current = null;
      }
    };
  }, []);

  const headingDeg =
    typeof driverLocation?.heading === 'number' && Number.isFinite(driverLocation.heading)
      ? driverLocation.heading
      : 0;
  const bearingLabel = formatCompassBearing(driverLocation?.heading);

  return (
    <>
      {/* Pickup Pin */}
      <AdvancedMarker
        position={pickupCoords}
        title={`Pickup · ${pickupAddress}`}
        onClick={() => setSelectedMarker('pickup')}
      >
        <Pin background="#0B1F3A" borderColor="#1E3A8A" glyphColor="#FFFFFF" />
      </AdvancedMarker>

      {/* Optional Drop / Destination Pin */}
      {destinationCoords ? (
        <AdvancedMarker
          position={destinationCoords}
          title={`Destination · ${destinationAddress || 'Drop point'}`}
          onClick={() => setSelectedMarker('destination')}
        >
          <Pin background="#0D9488" borderColor="#0F766E" glyphColor="#FFFFFF" />
        </AdvancedMarker>
      ) : null}

      {/* Real-Time Driver Marker (only rendered while driver actively shares GPS) */}
      {driverActivePoint ? (
        <AdvancedMarker
          position={driverActivePoint}
          title={driverName ? `${driverName} (Live)` : 'Assigned Chauffeur'}
          zIndex={50}
          onClick={() => setSelectedMarker('driver')}
        >
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-white text-[11px] font-semibold shadow-md border-2 border-white whitespace-nowrap ${
              isTripUnderway ? 'bg-[#0D9488]' : 'bg-[#1D4ED8]'
            }`}
          >
            <span
              className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-white/20 transition-transform duration-300 ease-out"
              style={{ transform: `rotate(${headingDeg}deg)` }}
            >
              <Navigation className="w-2.5 h-2.5 fill-current" />
            </span>
            <span>{driverName ? driverName.split(' ')[0] : 'Chauffeur'}</span>
            {driverLocation?.speed !== undefined && driverLocation.speed > 0.5 ? (
              <span className="font-mono text-[10px] text-white/90 tabular-nums">
                {Math.round(driverLocation.speed * 3.6)}km/h
              </span>
            ) : null}
          </div>
        </AdvancedMarker>
      ) : null}

      {selectedMarker === 'pickup' ? (
        <InfoWindow position={pickupCoords} onCloseClick={() => setSelectedMarker(null)}>
          <div className="text-xs text-slate-800 max-w-[210px]">
            <p className="font-semibold text-[#0B1F3A]">Pickup Location</p>
            <p className="mt-0.5">{pickupAddress}</p>
            <p className="mt-1 font-mono text-[10px] text-slate-500">{bookingReference}</p>
          </div>
        </InfoWindow>
      ) : null}

      {selectedMarker === 'destination' && destinationCoords ? (
        <InfoWindow position={destinationCoords} onCloseClick={() => setSelectedMarker(null)}>
          <div className="text-xs text-slate-800 max-w-[210px]">
            <p className="font-semibold text-[#0D9488]">Destination</p>
            <p className="mt-0.5">{destinationAddress || 'Drop point'}</p>
          </div>
        </InfoWindow>
      ) : null}

      {selectedMarker === 'driver' && driverActivePoint ? (
        <InfoWindow position={driverActivePoint} onCloseClick={() => setSelectedMarker(null)}>
          <div className="text-xs text-slate-800 max-w-[210px] space-y-0.5">
            <p className="font-semibold text-[#1D4ED8]">{driverName || 'Assigned Chauffeur'}</p>
            <p className="tabular-nums">
              GPS Accuracy: ±{Math.round(driverLocation?.accuracy ?? 25)} m
            </p>
            {driverLocation?.speed !== undefined ? (
              <p className="tabular-nums">
                Speed: {Math.round(driverLocation.speed * 3.6)} km/h
              </p>
            ) : null}
            {bearingLabel ? <p className="tabular-nums">Heading: {bearingLabel}</p> : null}
          </div>
        </InfoWindow>
      ) : null}
    </>
  );
}

export function LiveTripMap({
  bookingReference,
  bookingStatus,
  pickupAddress,
  pickupCoords,
  destinationAddress,
  destinationCoords,
  driverName,
  driverLocation,
  etaMinutes,
  distanceKm,
  heightClassName = 'h-[320px] md:h-[360px]',
  nowMs,
  showLiveControls = true,
  onRouteComputed,
}: LiveTripMapProps) {
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: number;
    etaMinutes: number;
  } | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [autoFollow, setAutoFollow] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [trailPoints, setTrailPoints] = useState<LatLngPoint[]>([]);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  // Reset GPS breadcrumb trail whenever the tracked booking changes
  useEffect(() => {
    setTrailPoints([]);
    setAutoFollow(true);
    setFitTrigger(0);
    setRouteSummary(null);
  }, [bookingReference]);

  // Append only genuine Firestore GPS updates to the traveled route trail
  useEffect(() => {
    if (!driverLocation || !driverLocation.sharingEnabled) return;
    const nextPt = { lat: driverLocation.latitude, lng: driverLocation.longitude };
    setTrailPoints((prev) => appendTrailCoordinate(prev, nextPt, 12, 60));
  }, [driverLocation?.latitude, driverLocation?.longitude, driverLocation?.sharingEnabled]);

  const handleRouteSummary = useCallback(
    (summary: { distanceKm: number; etaMinutes: number } | null) => {
      setRouteSummary(summary);
      if (summary) {
        onRouteComputedRef.current?.(summary);
      }
    },
    [],
  );

  const handleUserPan = useCallback(() => {
    setAutoFollow(false);
  }, []);

  const targetMetrics = useMemo(
    () =>
      computeTargetPointAndDistance({
        bookingStatus,
        pickupCoords,
        destinationCoords,
        driverLocation,
        storedDistanceKm: distanceKm,
      }),
    [bookingStatus, pickupCoords, destinationCoords, driverLocation, distanceKm],
  );

  const isTripUnderway = bookingStatus === 'arrived' || bookingStatus === 'in_progress';
  const hasDestination = Boolean(destinationCoords);

  const displayDistance =
    routeSummary?.distanceKm ??
    targetMetrics.fallbackDistanceKm ??
    (bookingStatus === 'in_progress' && !hasDestination
      ? targetMetrics.distanceFromPickupKm
      : distanceKm);

  const displayEta =
    bookingStatus === 'arrived' && !hasDestination
      ? 0
      : bookingStatus === 'in_progress' && !hasDestination
        ? undefined
        : (routeSummary?.etaMinutes ??
          (!isTripUnderway ? etaMinutes : undefined) ??
          (targetMetrics.fallbackDistanceKm !== undefined
            ? Math.max(1, Math.round((targetMetrics.fallbackDistanceKm / 24) * 60))
            : undefined));

  const accuracyMeters = driverLocation?.sharingEnabled ? Math.round(driverLocation.accuracy) : null;
  const weakGpsSignal = accuracyMeters !== null && accuracyMeters > 150;
  const speedKmh =
    driverLocation?.sharingEnabled && typeof driverLocation.speed === 'number'
      ? Math.round(driverLocation.speed * 3.6)
      : null;

  const updatedAtMs = useMemo(
    () => extractTimestampMs(driverLocation?.updatedAt),
    [driverLocation?.updatedAt],
  );
  const currentMs = nowMs ?? Date.now();
  const freshness = classifyGpsFreshness(
    updatedAtMs,
    currentMs,
    Boolean(driverLocation?.sharingEnabled),
  );
  const phaseMeta = resolveTrackingPhase(bookingStatus, hasDestination);

  const distanceHeading =
    bookingStatus === 'in_progress' && !hasDestination
      ? 'From Pickup'
      : hasDestination && isTripUnderway
        ? 'To Destination'
        : 'Road Distance';

  return (
    <div className="space-y-2.5">
      {!MAPS_API_KEY ? (
        <div
          className={`w-full ${heightClassName} rounded-xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-5 text-center`}
        >
          <p className="text-sm font-semibold text-[#0B1F3A]">
            Google Maps API Key Not Configured
          </p>
          <p className="text-xs text-slate-600 mt-1 max-w-md tabular-nums">
            Pickup coordinates ({pickupCoords.lat.toFixed(4)}, {pickupCoords.lng.toFixed(4)}) and real-time GPS distance telemetry remain active below.
          </p>
        </div>
      ) : (
        <div
          className={`relative w-full ${heightClassName} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}
        >
          <APIProvider
            apiKey={MAPS_API_KEY}
            libraries={['marker', 'routes', 'maps', 'core']}
            language="en"
            region="IN"
          >
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={pickupCoords}
              defaultZoom={13}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <LiveTripMapCanvas
                bookingReference={bookingReference}
                bookingStatus={bookingStatus}
                pickupAddress={pickupAddress}
                pickupCoords={pickupCoords}
                destinationAddress={destinationAddress}
                destinationCoords={destinationCoords}
                driverName={driverName}
                driverLocation={driverLocation}
                autoFollow={autoFollow}
                fitTrigger={fitTrigger}
                trailPoints={trailPoints}
                onUserPan={handleUserPan}
                onRouteSummary={handleRouteSummary}
                onMapError={setMapError}
              />
            </GoogleMap>
          </APIProvider>

          {showLiveControls ? (
            <>
              <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-start justify-between gap-2">
                <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0B1F3A] text-white text-xs font-medium shadow-md">
                  <Radio
                    className={`w-3.5 h-3.5 shrink-0 ${
                      freshness.state === 'live'
                        ? 'text-teal-300'
                        : freshness.state === 'delayed'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  />
                  <span>{phaseMeta.badgeText}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-200 tabular-nums">{freshness.label}</span>
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAutoFollow((prev) => !prev)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold shadow-md border transition-colors whitespace-nowrap ${
                      autoFollow
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {autoFollow ? 'Following Driver' : 'Follow Driver'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitTrigger((c) => c + 1)}
                    aria-label="Fit trip route in map view"
                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 text-xs font-semibold shadow-md inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>Fit Route</span>
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {mapError ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {mapError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <div>
          <p className="text-slate-500">{isTripUnderway && hasDestination ? 'Drop ETA' : 'Live ETA'}</p>
          <p className="font-mono font-semibold text-[#0B1F3A] tabular-nums mt-0.5">
            {displayEta !== undefined
              ? displayEta === 0
                ? 'Arrived'
                : `${displayEta} min`
              : bookingStatus === 'in_progress' && !hasDestination
                ? 'Hourly Ride'
                : 'Awaiting GPS'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">{distanceHeading}</p>
          <p className="font-mono font-semibold text-[#0B1F3A] tabular-nums mt-0.5">
            {displayDistance !== undefined ? `${displayDistance} km` : '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Speed & Signal</p>
          <p
            className={`font-mono font-semibold tabular-nums mt-0.5 ${
              weakGpsSignal ? 'text-amber-700' : 'text-[#0D9488]'
            }`}
          >
            {accuracyMeters !== null
              ? `${speedKmh !== null ? `${speedKmh} km/h · ` : ''}±${accuracyMeters}m`
              : 'Off'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">GPS Telemetry</p>
          <p className="font-mono text-slate-700 tabular-nums mt-0.5 truncate">
            {driverLocation?.sharingEnabled
              ? `${driverLocation.latitude.toFixed(4)}, ${driverLocation.longitude.toFixed(4)}`
              : `${pickupCoords.lat.toFixed(4)}, ${pickupCoords.lng.toFixed(4)}`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B1F3A] inline-block" />
            Pickup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full inline-block ${
                isTripUnderway ? 'bg-[#0D9488]' : 'bg-[#1D4ED8]'
              }`}
            />
            Chauffeur
          </span>
          {destinationCoords ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488] inline-block border border-[#0F766E]" />
              Destination
            </span>
          ) : null}
          {trailPoints.length >= 2 ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-[#0D9488] inline-block" />
              Traveled Path ({trailPoints.length} fixes)
            </span>
          ) : null}
        </div>
        {driverLocation?.sharingEnabled ? (
          <span className="tabular-nums text-slate-600">{freshness.label}</span>
        ) : null}
      </div>
    </div>
  );
}
