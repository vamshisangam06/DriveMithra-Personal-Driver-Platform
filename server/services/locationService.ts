import type { ServiceArea } from '../../src/types/domain.ts';

export interface HyderabadLocality {
  id: string;
  label: string;
  zone: string;
  city: string;
  lat: number;
  lng: number;
}

export const HYDERABAD_LOCALITIES: HyderabadLocality[] = [
  { id: 'loc_banjara', label: 'Banjara Hills, Hyderabad', zone: 'Banjara Hills', city: 'Hyderabad', lat: 17.4156, lng: 78.4347 },
  { id: 'loc_jubilee', label: 'Jubilee Hills, Hyderabad', zone: 'Jubilee Hills', city: 'Hyderabad', lat: 17.4326, lng: 78.4071 },
  { id: 'loc_hitec', label: 'HITEC City / Mindspace, Hyderabad', zone: 'HITEC City', city: 'Hyderabad', lat: 17.4435, lng: 78.3772 },
  { id: 'loc_gachibowli', label: 'Gachibowli, Hyderabad', zone: 'Gachibowli', city: 'Hyderabad', lat: 17.4401, lng: 78.3489 },
  { id: 'loc_madhapur', label: 'Madhapur, Hyderabad', zone: 'Madhapur', city: 'Hyderabad', lat: 17.4486, lng: 78.3908 },
  { id: 'loc_kondapur', label: 'Kondapur, Hyderabad', zone: 'Kondapur', city: 'Hyderabad', lat: 17.4622, lng: 78.3568 },
  { id: 'loc_secunderabad', label: 'Secunderabad Station / Parade Ground', zone: 'Secunderabad', city: 'Hyderabad', lat: 17.4399, lng: 78.4983 },
  { id: 'loc_begumpet', label: 'Begumpet, Hyderabad', zone: 'Begumpet', city: 'Hyderabad', lat: 17.4447, lng: 78.4664 },
  { id: 'loc_rgia', label: 'Shamshabad RGIA Airport, Hyderabad', zone: 'Shamshabad Airport', city: 'Hyderabad', lat: 17.2403, lng: 78.4294 },
  { id: 'loc_fin_dist', label: 'Financial District / Nanakramguda', zone: 'Gachibowli', city: 'Hyderabad', lat: 17.4175, lng: 78.3414 },
  { id: 'loc_manikonda', label: 'Manikonda, Hyderabad', zone: 'Gachibowli', city: 'Hyderabad', lat: 17.4021, lng: 78.3822 },
  { id: 'loc_somajiguda', label: 'Somajiguda, Hyderabad', zone: 'Banjara Hills', city: 'Hyderabad', lat: 17.4239, lng: 78.4583 },
  { id: 'loc_ameerpet', label: 'Ameerpet, Hyderabad', zone: 'Begumpet', city: 'Hyderabad', lat: 17.4375, lng: 78.4483 },
  { id: 'loc_kukatpally', label: 'Kukatpally / KPHB, Hyderabad', zone: 'Kondapur', city: 'Hyderabad', lat: 17.4948, lng: 78.3996 },
  { id: 'loc_miyapur', label: 'Miyapur, Hyderabad', zone: 'Kondapur', city: 'Hyderabad', lat: 17.4968, lng: 78.3614 },
  { id: 'loc_kompally', label: 'Kompally, Secunderabad', zone: 'Secunderabad', city: 'Hyderabad', lat: 17.5376, lng: 78.4846 },
  { id: 'loc_sainikpuri', label: 'Sainikpuri / AS Rao Nagar', zone: 'Secunderabad', city: 'Hyderabad', lat: 17.4849, lng: 78.5453 },
  { id: 'loc_uppal', label: 'Uppal, Hyderabad', zone: 'Secunderabad', city: 'Hyderabad', lat: 17.4018, lng: 78.5602 },
  { id: 'loc_lb_nagar', label: 'LB Nagar, Hyderabad', zone: 'Secunderabad', city: 'Hyderabad', lat: 17.3457, lng: 78.5522 },
  { id: 'loc_attapur', label: 'Attapur / Mehdipatnam, Hyderabad', zone: 'Banjara Hills', city: 'Hyderabad', lat: 17.3728, lng: 78.4316 },
  { id: 'loc_nampally', label: 'Nampally / Abids, Hyderabad', zone: 'Banjara Hills', city: 'Hyderabad', lat: 17.3895, lng: 78.4744 },
  { id: 'loc_film_nagar', label: 'Film Nagar, Hyderabad', zone: 'Jubilee Hills', city: 'Hyderabad', lat: 17.4161, lng: 78.4112 },
];

export const ZONE_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  'Banjara Hills': { lat: 17.4156, lng: 78.4347 },
  'Jubilee Hills': { lat: 17.4326, lng: 78.4071 },
  'HITEC City': { lat: 17.4435, lng: 78.3772 },
  Gachibowli: { lat: 17.4401, lng: 78.3489 },
  Madhapur: { lat: 17.4486, lng: 78.3908 },
  Kondapur: { lat: 17.4622, lng: 78.3568 },
  Secunderabad: { lat: 17.4399, lng: 78.4983 },
  Begumpet: { lat: 17.4447, lng: 78.4664 },
  'Shamshabad Airport': { lat: 17.2403, lng: 78.4294 },
};

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function searchHyderabadLocations(rawQuery: string): HyderabadLocality[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return HYDERABAD_LOCALITIES.slice(0, 8);
  }
  return HYDERABAD_LOCALITIES.filter(
    (loc) =>
      loc.label.toLowerCase().includes(q) ||
      loc.zone.toLowerCase().includes(q) ||
      loc.city.toLowerCase().includes(q),
  ).slice(0, 10);
}

export function resolveLocalityFromAddress(address: string): HyderabadLocality | null {
  const normalized = address.trim().toLowerCase();
  if (!normalized) return null;

  for (const loc of HYDERABAD_LOCALITIES) {
    const zoneLower = loc.zone.toLowerCase();
    const shortName = loc.label.split(',')[0].toLowerCase();
    if (normalized.includes(zoneLower) || normalized.includes(shortName)) {
      return loc;
    }
  }
  return null;
}

export interface ServiceAreaCheckResult {
  supported: boolean;
  matchedZone: string;
  city: string;
  coordinates: { lat: number; lng: number };
  reason?: string;
}

export function validatePickupWithinServiceAreas(
  pickupAddress: string,
  pickupCoords?: { lat: number; lng: number },
  serviceAreas?: Pick<ServiceArea, 'areaId' | 'city' | 'zoneName' | 'centerLat' | 'centerLng' | 'radiusKm' | 'active'>[],
): ServiceAreaCheckResult {
  const activeZones = (serviceAreas ?? []).filter((z) => z.active);
  const resolved = resolveLocalityFromAddress(pickupAddress);
  const coords = pickupCoords ?? (resolved ? { lat: resolved.lat, lng: resolved.lng } : { lat: 17.4239, lng: 78.427 });

  const normalizedAddr = pickupAddress.toLowerCase();
  const explicitOutsideCity = [
    'bengaluru',
    'bangalore',
    'mumbai',
    'delhi',
    'chennai',
    'pune',
    'kolkata',
    'vijayawada',
    'visakhapatnam',
  ].find((city) => normalizedAddr.includes(city));

  if (explicitOutsideCity) {
    return {
      supported: false,
      matchedZone: 'Outside Service Boundary',
      city: explicitOutsideCity,
      coordinates: coords,
      reason: `DriveMithra is currently operating in Hyderabad & Secunderabad only. "${pickupAddress}" is outside active service zones.`,
    };
  }

  if (activeZones.length === 0) {
    return {
      supported: false,
      matchedZone: 'Paused',
      city: 'Hyderabad',
      coordinates: coords,
      reason: 'All Hyderabad service zones are currently paused by operations.',
    };
  }

  // If explicit coordinates or resolved locality exist, verify Haversine boundary against active zones
  if (pickupCoords || resolved) {
    let bestZone = activeZones[0];
    let bestDist = Infinity;
    for (const zone of activeZones) {
      const d = haversineDistanceKm(coords.lat, coords.lng, zone.centerLat, zone.centerLng);
      if (d < bestDist) {
        bestDist = d;
        bestZone = zone;
      }
      if (d <= zone.radiusKm + 4) {
        return {
          supported: true,
          matchedZone: resolved?.zone ?? zone.zoneName,
          city: zone.city,
          coordinates: coords,
        };
      }
    }

    return {
      supported: false,
      matchedZone: bestZone.zoneName,
      city: bestZone.city,
      coordinates: coords,
      reason: `Pickup location (${bestDist} km from ${bestZone.zoneName}) is outside our active ${bestZone.radiusKm} km service radius.`,
    };
  }

  // Fallback for custom street names inside Hyderabad when no specific outside city was named
  return {
    supported: true,
    matchedZone: activeZones[0].zoneName,
    city: 'Hyderabad',
    coordinates: coords,
  };
}

export interface PickupEtaResult {
  straightLineKm: number;
  roadDistanceKm: number;
  etaMinutes: number;
}

export function computePickupEtaEstimate(
  driverLat: number,
  driverLng: number,
  targetLat: number,
  targetLng: number,
): PickupEtaResult {
  const straightLineKm = haversineDistanceKm(driverLat, driverLng, targetLat, targetLng);
  if (straightLineKm < 0.05) {
    return {
      straightLineKm,
      roadDistanceKm: 0,
      etaMinutes: 0,
    };
  }
  const roadDistanceKm = Math.max(0.1, Math.round(straightLineKm * 1.32 * 10) / 10);
  // Average urban speed in Hyderabad ~24 km/h
  const etaMinutes = straightLineKm < 0.15 ? 1 : Math.max(2, Math.round((roadDistanceKm / 24) * 60));
  return {
    straightLineKm,
    roadDistanceKm,
    etaMinutes,
  };
}
