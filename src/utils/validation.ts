import { z } from 'zod';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const VEHICLE_REG_REGEX = /^[A-Z0-9- ]+$/;

export const customerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name (min 2 chars)').max(100),
  phoneNumber: z
    .string()
    .trim()
    .min(10, 'Enter a valid 10-digit Indian mobile number')
    .max(20),
  city: z.string().trim().min(2).max(64).default('Hyderabad'),
  defaultAddress: z.string().trim().min(4, 'Enter your primary Hyderabad pickup area').max(250),
});

export const driverOnboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full legal name').max(100),
  phoneNumber: z
    .string()
    .trim()
    .min(10, 'Enter a valid 10-digit mobile number')
    .max(20),
  city: z.string().trim().min(2).max(64).default('Hyderabad'),
  experienceYears: z.number().min(1, 'Minimum 1 year driving experience').max(60),
  languages: z.array(z.string().trim().min(2).max(40)).min(1).max(10),
  serviceAreas: z.array(z.string().trim().min(2).max(64)).min(1).max(15),
  transmissionCapabilities: z
    .array(z.enum(['manual', 'automatic']))
    .min(1, 'Select at least one transmission capability')
    .max(2),
  licenceNumber: z.string().trim().min(6, 'Enter valid Driving Licence number').max(40),
  licenceExpiry: z.string().trim().min(8, 'Select licence expiry date').max(20),
  aadhaarLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Enter exactly the last 4 digits of Aadhaar'),
});

export const vehicleSchema = z.object({
  vehicleType: z.enum(['hatchback', 'sedan', 'suv', 'luxury', 'mpv']),
  brand: z.string().trim().min(1, 'Brand is required').max(60),
  model: z.string().trim().min(1, 'Model is required').max(60),
  registrationNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, 'Enter valid registration e.g. TS 09 EA 4321')
    .max(20)
    .regex(VEHICLE_REG_REGEX, 'Use uppercase letters, numbers, spaces, or hyphens only'),
  transmissionType: z.enum(['manual', 'automatic']),
  fuelType: z.enum(['petrol', 'diesel', 'cng', 'electric', 'hybrid']),
  nickname: z.string().trim().max(40).optional(),
});

export const bookingDraftSchema = z.object({
  vehicleId: z.string().trim().min(1).max(128).regex(ID_REGEX),
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  pickupAddress: z.string().trim().min(4, 'Enter a pickup address in Hyderabad').max(300),
  pickupArea: z.string().trim().max(80).optional(),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  destinationAddress: z.string().trim().max(300).optional(),
  destinationLat: z.number().min(-90).max(90).optional(),
  destinationLng: z.number().min(-180).max(180).optional(),
  bookingDate: z.string().trim().min(8).max(20),
  pickupTime: z.string().trim().min(4).max(16),
  estimatedDurationHours: z.number().min(1).max(24),
  specialInstructions: z.string().trim().max(300).optional(),
  preferredDriverId: z.string().trim().min(1).max(128).regex(ID_REGEX).optional(),
  preferredDriverName: z.string().trim().min(1).max(100).optional(),
});

export const reviewSubmissionSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3, 'Write a brief review (min 3 characters)').max(500),
  tags: z.array(z.string().trim().min(2).max(32)).max(6),
});

export const promotionalCampaignSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Promo code must be 3–24 characters')
    .max(24)
    .regex(/^[A-Z0-9_-]+$/, 'Use uppercase letters, numbers, hyphens, or underscores'),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().min(5).max(240),
  discountPercent: z.number().min(1).max(60),
  maxDiscountInr: z.number().min(10).max(5000),
  minBookingInr: z.number().min(0).max(20000),
  active: z.boolean(),
  validUntil: z.string().trim().min(8).max(20),
});

export const systemSettingsSchema = z.object({
  defaultCity: z.string().trim().min(2).max(64),
  matchingWindowMinutes: z.number().int().min(1).max(60),
  autoDispatchRadiusKm: z.number().min(2).max(50),
  supportHelpline: z.string().trim().min(6).max(32),
  allowNewRegistrations: z.boolean(),
  maintenanceNotice: z.string().trim().max(300),
  surgeEnabled: z.boolean().optional(),
  peakMorningBonusPercent: z.number().min(0).max(40).optional(),
  peakEveningBonusPercent: z.number().min(0).max(50).optional(),
  hitecGachibowliBonusPercent: z.number().min(0).max(40).optional(),
  maxSurgeMultiplier: z.number().min(1).max(2.5).optional(),
});

export const pricingRuleUpdateSchema = z.object({
  baseFareInr: z.number().min(0).max(50000),
  hourlyRateInr: z.number().min(0).max(10000),
  includedHours: z.number().int().min(1).max(24),
  nightSurchargeInr: z.number().min(0).max(5000),
  platformFeePercent: z.number().min(0).max(40),
  commissionPercent: z.number().min(0).max(50),
  gstPercent: z.number().min(0).max(28),
  cancellationFeeInr: z.number().min(0).max(2000),
  active: z.boolean(),
});

export const customerProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  phoneNumber: z.string().trim().min(10, 'Enter a valid 10-digit mobile number').max(20),
  city: z.string().trim().min(2).max(64).default('Hyderabad'),
  defaultAddress: z.string().trim().min(4, 'Enter a default pickup address').max(250),
  savedAddresses: z.array(z.string().trim().min(1).max(250)).max(10),
});

export const driverDocumentMetadataSchema = z.object({
  documentType: z.enum([
    'driving_licence',
    'aadhaar',
    'pan',
    'police_clearance',
    'profile_photo',
  ]),
  documentNumber: z.string().trim().max(64).optional(),
  issueDate: z.string().trim().max(20).optional(),
  expiryDate: z.string().trim().max(20).optional(),
});

export const ALLOWED_KYC_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_KYC_FILE_BYTES = 5 * 1024 * 1024;

export function validateKycFile(
  file: { name: string; type: string; size: number },
  documentType: string,
): { valid: boolean; error?: string } {
  if (!file || file.size <= 0) {
    return { valid: false, error: 'Select a valid non-empty file.' };
  }
  if (file.size > MAX_KYC_FILE_BYTES) {
    return { valid: false, error: 'File size must be 5 MB or smaller.' };
  }
  if (!ALLOWED_KYC_MIME_TYPES.includes(file.type as (typeof ALLOWED_KYC_MIME_TYPES)[number])) {
    return { valid: false, error: 'Allowed formats: JPG, PNG, WebP, or PDF.' };
  }
  if (documentType === 'profile_photo' && file.type === 'application/pdf') {
    return { valid: false, error: 'Profile photo must be an image (JPG, PNG, or WebP).' };
  }
  return { valid: true };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
