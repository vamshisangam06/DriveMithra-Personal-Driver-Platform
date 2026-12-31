import type {
  BookingRecord,
  BookingRequestRecord,
  DriverDocumentRecord,
  DriverDocumentType,
  DriverPrivateInfo,
  DriverProfile,
} from '../types/domain';

export type DocumentExpiryStatus = 'valid' | 'expiring_soon' | 'expired' | 'missing';

export interface DocumentExpiryEvaluation {
  status: DocumentExpiryStatus;
  daysRemaining: number | null;
}

export const EXPIRY_WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const REQUIRED_DRIVER_DOCS: DriverDocumentType[] = [
  'driving_licence',
  'aadhaar',
  'pan',
  'police_clearance',
  'profile_photo',
];

export const DOC_TYPE_LABELS: Record<DriverDocumentType, string> = {
  driving_licence: 'Driving Licence',
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  police_clearance: 'Police Clearance',
  profile_photo: 'Profile Photo',
};

export function evaluateDocumentExpiry(
  expiryDate?: string | null,
  nowMs: number = Date.now()
): DocumentExpiryEvaluation {
  const raw = typeof expiryDate === 'string' ? expiryDate.trim() : '';
  if (!raw) {
    return { status: 'missing', daysRemaining: null };
  }
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59`).getTime()
    : Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    return { status: 'missing', daysRemaining: null };
  }
  const daysRemaining = Math.ceil((parsed - nowMs) / DAY_MS);
  if (daysRemaining < 0) {
    return { status: 'expired', daysRemaining };
  }
  if (daysRemaining <= EXPIRY_WARNING_DAYS) {
    return { status: 'expiring_soon', daysRemaining };
  }
  return { status: 'valid', daysRemaining };
}

export interface DriverComplianceReport {
  score: number;
  missingRequired: DriverDocumentType[];
  expiringDocs: Array<{ doc: DriverDocumentRecord; daysRemaining: number }>;
  expiredDocs: Array<{ doc: DriverDocumentRecord; daysRemaining: number }>;
  licenceExpiry: DocumentExpiryEvaluation;
  readyForDispatch: boolean;
}

export function computeDriverComplianceReport(
  documents: DriverDocumentRecord[],
  driver: Pick<DriverProfile, 'verificationStatus'> | null,
  privateInfo?: Pick<DriverPrivateInfo, 'licenceExpiry'> | null,
  nowMs: number = Date.now()
): DriverComplianceReport {
  const presentTypes = new Set(documents.map((d) => d.documentType));
  const missingRequired = REQUIRED_DRIVER_DOCS.filter((type) => !presentTypes.has(type));

  const expiringDocs: Array<{ doc: DriverDocumentRecord; daysRemaining: number }> = [];
  const expiredDocs: Array<{ doc: DriverDocumentRecord; daysRemaining: number }> = [];

  for (const doc of documents) {
    if (!doc.expiryDate) continue;
    const ev = evaluateDocumentExpiry(doc.expiryDate, nowMs);
    if (ev.status === 'expired' && ev.daysRemaining !== null) {
      expiredDocs.push({ doc, daysRemaining: ev.daysRemaining });
    } else if (ev.status === 'expiring_soon' && ev.daysRemaining !== null) {
      expiringDocs.push({ doc, daysRemaining: ev.daysRemaining });
    }
  }

  const licenceDocExpiry = documents.find((d) => d.documentType === 'driving_licence')?.expiryDate;
  const licenceExpiry = evaluateDocumentExpiry(privateInfo?.licenceExpiry || licenceDocExpiry, nowMs);

  let score = 100;
  score -= missingRequired.length * 14;
  score -= expiredDocs.length * 25;
  score -= expiringDocs.length * 8;
  if (licenceExpiry.status === 'expired' && expiredDocs.every((e) => e.doc.documentType !== 'driving_licence')) {
    score -= 25;
  } else if (
    licenceExpiry.status === 'expiring_soon' &&
    expiringDocs.every((e) => e.doc.documentType !== 'driving_licence')
  ) {
    score -= 8;
  }
  score = Math.max(0, Math.min(100, score));

  const readyForDispatch =
    Boolean(driver && driver.verificationStatus === 'verified') &&
    missingRequired.length === 0 &&
    expiredDocs.length === 0 &&
    licenceExpiry.status !== 'expired';

  return {
    score,
    missingRequired,
    expiringDocs,
    expiredDocs,
    licenceExpiry,
    readyForDispatch,
  };
}

export type ReliabilityTier = 'Elite' | 'Reliable' | 'Standard' | 'Needs Attention';

export interface DriverScorecard {
  acceptanceRate: number;
  completionRate: number;
  cancellationRate: number;
  rating: number;
  totalOffers: number;
  acceptedOffers: number;
  completedTrips: number;
  cancelledTrips: number;
  reliabilityTier: ReliabilityTier;
}

export function computeDriverScorecard(
  driver: Pick<DriverProfile, 'averageRating' | 'totalTrips'> | null,
  requests: BookingRequestRecord[],
  bookings: BookingRecord[]
): DriverScorecard {
  const responded = requests.filter((r) =>
    ['accepted', 'rejected', 'expired'].includes(r.requestStatus)
  );
  const acceptedOffers = responded.filter((r) => r.requestStatus === 'accepted').length;
  const totalOffers = responded.length;
  const acceptanceRate = totalOffers > 0 ? Math.round((acceptedOffers / totalOffers) * 100) : 100;

  const completedFromList = bookings.filter((b) => b.bookingStatus === 'completed').length;
  const completedTrips = Math.max(completedFromList, driver?.totalTrips ?? 0);
  const cancelledTrips = bookings.filter((b) => b.bookingStatus === 'cancelled').length;
  const closedTrips = completedTrips + cancelledTrips;

  const completionRate = closedTrips > 0 ? Math.round((completedTrips / closedTrips) * 100) : 100;
  const cancellationRate = closedTrips > 0 ? Math.round((cancelledTrips / closedTrips) * 100) : 0;
  const rating = Number((driver?.averageRating ?? 5).toFixed(1));

  let reliabilityTier: ReliabilityTier = 'Standard';
  if (totalOffers >= 3 && acceptanceRate < 65) {
    reliabilityTier = 'Needs Attention';
  } else if (closedTrips >= 2 && cancellationRate > 20) {
    reliabilityTier = 'Needs Attention';
  } else if (rating < 3.8 && completedTrips >= 3) {
    reliabilityTier = 'Needs Attention';
  } else if (acceptanceRate >= 90 && completionRate >= 92 && rating >= 4.7) {
    reliabilityTier = 'Elite';
  } else if (acceptanceRate >= 78 && completionRate >= 85 && rating >= 4.3) {
    reliabilityTier = 'Reliable';
  }

  return {
    acceptanceRate,
    completionRate,
    cancellationRate,
    rating,
    totalOffers,
    acceptedOffers,
    completedTrips,
    cancelledTrips,
    reliabilityTier,
  };
}
