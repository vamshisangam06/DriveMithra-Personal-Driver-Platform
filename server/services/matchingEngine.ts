import type { DriverProfile, TransmissionType } from '../../src/types/domain.ts';
import { haversineDistanceKm, ZONE_CENTROIDS } from './locationService.ts';

export interface DriverMatchCandidate {
  driverId: string;
  fullName: string;
  experienceYears: number;
  averageRating: number;
  totalTrips: number;
  serviceAreas: string[];
  transmissionCapabilities: TransmissionType[];
  verificationStatus: DriverProfile['verificationStatus'];
  availabilityStatus: DriverProfile['availabilityStatus'];
  city: string;
}

export interface MatchDriversInput {
  city: string;
  pickupZone: string;
  pickupCoords: { lat: number; lng: number };
  vehicleTransmission: TransmissionType;
  candidates: DriverMatchCandidate[];
  excludeDriverIds?: string[];
  preferredDriverId?: string;
  maxRadiusKm?: number;
  maxResults?: number;
}

export interface MatchedDriverResult {
  driverId: string;
  fullName: string;
  experienceYears: number;
  averageRating: number;
  totalTrips: number;
  matchedZone: string;
  distanceKm: number;
  estimatedEtaMinutes: number;
  score: number;
  preferred?: boolean;
}

export function estimateDriverEtaMinutes(distanceKm: number): number {
  const safeDist = Math.max(0.5, Number.isFinite(distanceKm) ? distanceKm : 5);
  return Math.max(4, Math.round((safeDist / 22) * 60));
}

export function estimateDriverDistanceKm(
  driver: DriverMatchCandidate,
  pickupZone: string,
  pickupCoords: { lat: number; lng: number },
): { distanceKm: number; matchedZone: string; exactZoneMatch: boolean } {
  const exact = driver.serviceAreas.find(
    (area) =>
      area.toLowerCase() === pickupZone.toLowerCase() ||
      pickupZone.toLowerCase().includes(area.toLowerCase()) ||
      area.toLowerCase().includes(pickupZone.toLowerCase()),
  );
  if (exact) {
    const c = ZONE_CENTROIDS[exact] ?? pickupCoords;
    return {
      distanceKm: Math.max(0.5, haversineDistanceKm(pickupCoords.lat, pickupCoords.lng, c.lat, c.lng)),
      matchedZone: exact,
      exactZoneMatch: true,
    };
  }

  let bestDistance = 12;
  let bestZone = driver.serviceAreas[0] ?? 'Hyderabad';
  for (const area of driver.serviceAreas) {
    const centroid = ZONE_CENTROIDS[area];
    if (!centroid) continue;
    const dist = haversineDistanceKm(pickupCoords.lat, pickupCoords.lng, centroid.lat, centroid.lng);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestZone = area;
    }
  }
  return {
    distanceKm: bestDistance,
    matchedZone: bestZone,
    exactZoneMatch: false,
  };
}

export function matchEligibleDrivers(input: MatchDriversInput): MatchedDriverResult[] {
  const excluded = new Set(input.excludeDriverIds ?? []);
  const maxResults = Math.max(1, Math.min(10, input.maxResults ?? 5));
  const maxRadiusKm =
    typeof input.maxRadiusKm === 'number' && Number.isFinite(input.maxRadiusKm)
      ? Math.max(2, Math.min(50, input.maxRadiusKm))
      : undefined;

  const eligible = input.candidates.filter((d) => {
    if (excluded.has(d.driverId)) return false;
    if (d.verificationStatus !== 'verified') return false;
    if (d.availabilityStatus !== 'online') return false;
    if (d.city.toLowerCase() !== input.city.toLowerCase()) return false;
    if (!d.transmissionCapabilities.includes(input.vehicleTransmission)) return false;
    return true;
  });

  const scored: MatchedDriverResult[] = [];
  for (const driver of eligible) {
    const { distanceKm, matchedZone, exactZoneMatch } = estimateDriverDistanceKm(
      driver,
      input.pickupZone,
      input.pickupCoords,
    );
    if (maxRadiusKm !== undefined && distanceKm > maxRadiusKm) {
      continue;
    }
    const zoneBonus = exactZoneMatch ? 40 : 0;
    const distanceScore = Math.max(0, 30 - distanceKm * 1.6);
    const ratingScore = (driver.averageRating || 4.2) * 4;
    const expScore = Math.min(10, driver.experienceYears);
    const isPreferred = Boolean(input.preferredDriverId && input.preferredDriverId === driver.driverId);
    const preferredBonus = isPreferred ? 100 : 0;

    scored.push({
      driverId: driver.driverId,
      fullName: driver.fullName,
      experienceYears: driver.experienceYears,
      averageRating: driver.averageRating,
      totalTrips: driver.totalTrips,
      matchedZone,
      distanceKm,
      estimatedEtaMinutes: estimateDriverEtaMinutes(distanceKm),
      score: Math.round((zoneBonus + distanceScore + ratingScore + expScore + preferredBonus) * 10) / 10,
      ...(isPreferred ? { preferred: true } : {}),
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, maxResults);
}
