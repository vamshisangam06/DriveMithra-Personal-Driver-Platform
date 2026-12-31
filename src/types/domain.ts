export type UserRole = 'customer' | 'driver' | 'admin' | 'super_admin';

export type PortalWorkspaceId =
  | 'customer'
  | 'driver'
  | 'operations'
  | 'owner'
  | 'admin'
  | 'developer'
  | 'onboarding';

export type PrivilegedWorkspaceId = 'operations' | 'owner' | 'admin' | 'developer';

export type StaffAccessRole = 'staff' | 'admin' | 'super_admin';

export type StaffPermission =
  | 'ops_dispatch'
  | 'ops_support'
  | 'ops_safety'
  | 'verify_drivers'
  | 'view_analytics'
  | 'manage_pricing'
  | 'manage_finance'
  | 'manage_campaigns'
  | 'manage_settings'
  | 'view_diagnostics';

export interface StaffAccessRecord {
  uid: string;
  email?: string;
  displayName?: string;
  role: StaffAccessRole;
  active?: boolean;
  allowedWorkspaces?: PrivilegedWorkspaceId[];
  permissions?: StaffPermission[];
  grantedBy?: string;
  notes?: string;
  grantedAt?: unknown;
  updatedAt?: unknown;
}

export type AccountStatus = 'active' | 'suspended' | 'pending_verification';

export type DriverVerificationStatus =
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'suspended';

export type DriverAvailabilityStatus = 'offline' | 'online' | 'busy' | 'suspended';

export type VehicleType = 'hatchback' | 'sedan' | 'suv' | 'luxury' | 'mpv';
export type TransmissionType = 'manual' | 'automatic';
export type FuelType = 'petrol' | 'diesel' | 'cng' | 'electric' | 'hybrid';

export type BookingCategory =
  | 'hourly'
  | 'one_way'
  | 'round_trip'
  | 'half_day'
  | 'full_day'
  | 'scheduled';

export type BookingStatus =
  | 'requested'
  | 'matching'
  | 'accepted'
  | 'driver_arriving'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired'
  | 'rejected'
  | 'payment_pending'
  | 'payment_completed'
  | 'payment_failed'
  | 'refund_pending'
  | 'refunded';

export type PaymentStatus =
  | 'pending'
  | 'order_created'
  | 'paid'
  | 'failed'
  | 'refund_pending'
  | 'refunded';

export type PaymentMethodType = 'upi' | 'card' | 'netbanking' | 'wallet' | 'other';

export interface UserProfile {
  uid: string;
  fullName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  phoneVerified: boolean;
  city: string;
  profileImage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  phoneNumber: string;
  email: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  updatedAt?: unknown;
}

export interface CustomerProfile {
  customerId: string;
  uid: string;
  fullName: string;
  city: string;
  defaultAddress: string;
  savedAddresses: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerVehicle {
  vehicleId: string;
  customerId: string;
  vehicleType: VehicleType;
  brand: string;
  model: string;
  registrationNumber: string;
  transmissionType: TransmissionType;
  fuelType: FuelType;
  nickname?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriverProfile {
  driverId: string;
  uid: string;
  fullName: string;
  profileImage?: string;
  experienceYears: number;
  languages: string[];
  serviceAreas: string[];
  transmissionCapabilities: TransmissionType[];
  verificationStatus: DriverVerificationStatus;
  availabilityStatus: DriverAvailabilityStatus;
  averageRating: number;
  totalTrips: number;
  city: string;
  rejectionReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DriverDocumentType =
  | 'driving_licence'
  | 'aadhaar'
  | 'pan'
  | 'police_clearance'
  | 'profile_photo';

export type DriverDocumentStatus = 'pending' | 'under_review' | 'verified' | 'rejected';

export interface DriverPrivateInfo {
  driverId: string;
  phoneNumber: string;
  email: string;
  licenceNumber: string;
  licenceExpiry: string;
  aadhaarLast4: string;
  documentsReady: boolean;
  updatedAt?: unknown;
}

export interface DriverDocumentRecord {
  documentId: string;
  driverId: string;
  documentType: DriverDocumentType;
  storagePath: string;
  fileName?: string;
  mimeType?: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  verificationStatus: DriverDocumentStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: unknown;
  uploadedAt?: unknown;
}

export type NotificationCategory = 'trip' | 'payment' | 'safety' | 'account';

export interface NotificationRecord {
  notificationId: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  bookingId?: string;
  category?: NotificationCategory;
  dedupeKey?: string;
  createdAt?: unknown;
}

export type BookingRequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'cancelled';

export interface LocationSuggestion {
  id: string;
  label: string;
  zone: string;
  city: string;
  lat: number;
  lng: number;
}

export interface VehicleHandoverChecklist {
  exteriorWalkaroundOk: boolean;
  fuelLevelChecked: boolean;
  keysAndDocsVerified: boolean;
}

export interface BookingOtpPrivateRecord {
  otp: string;
  otpExpiresAtMs: number;
  updatedAt?: unknown;
}

export interface BookingRecord {
  bookingId: string;
  bookingReference: string;
  customerId: string;
  assignedDriverId?: string;
  assignedDriverName?: string;
  vehicleId: string;
  vehicleSummary: string;
  vehicleTransmission?: TransmissionType;
  bookingType: BookingCategory;
  city: string;
  pickupAddress: string;
  pickupArea?: string;
  pickupLat?: number;
  pickupLng?: number;
  destinationAddress?: string;
  destinationLat?: number;
  destinationLng?: number;
  bookingDate: string;
  pickupTime: string;
  estimatedDurationHours: number;
  estimatedFare: number;
  driverEstimatedEarnings?: number;
  finalFare?: number;
  driverFinalEarnings?: number;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  matchingExpiresAtMs?: number;
  specialInstructions?: string;
  cancellationReason?: string;
  cancellationFeeInr?: number;
  driverEtaMinutes?: number;
  driverDistanceKm?: number;
  lastLocationSyncAtMs?: number;
  pickupOtpHash?: string;
  otpSalt?: string;
  otpExpiresAtMs?: number;
  otpChallengeSignature?: string;
  otpAttempts?: number;
  otpVerified?: boolean;
  otpVerifiedAt?: unknown;
  handoverConfirmedByDriver?: boolean;
  handoverConfirmedByCustomer?: boolean;
  handoverChecklist?: VehicleHandoverChecklist;
  handoverNotes?: string;
  handoverConfirmedAt?: unknown;
  startedAt?: unknown;
  startedAtMs?: number;
  completedAt?: unknown;
  completedAtMs?: number;
  actualDurationMinutes?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  receiptNumber?: string;
  rideSubtotalInr?: number;
  platformFeeInr?: number;
  gstInr?: number;
  platformCommissionInr?: number;
  paidAt?: unknown;
  refundReason?: string;
  refundRequestedAt?: unknown;
  preferredDriverId?: string;
  preferredDriverName?: string;
  acceptedAt?: unknown;
  driverArrivingAt?: unknown;
  arrivedAt?: unknown;
  cancelledAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriverLocationRecord {
  driverId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  heading?: number;
  speed?: number;
  sharingEnabled: boolean;
  activeBookingId?: string;
  updatedAt?: unknown;
}

export interface BookingRequestRecord {
  requestId: string;
  bookingId: string;
  customerId: string;
  driverId: string;
  requestStatus: BookingRequestStatus;
  bookingReference: string;
  bookingType: BookingCategory;
  pickupAddress: string;
  pickupArea?: string;
  destinationAddress?: string;
  vehicleSummary: string;
  vehicleTransmission: TransmissionType;
  bookingDate: string;
  pickupTime: string;
  estimatedDurationHours: number;
  estimatedFare: number;
  driverEstimatedEarnings: number;
  distanceKm?: number;
  sentAt?: unknown;
  expiresAtMs: number;
  respondedAt?: unknown;
}

export interface BookingEventRecord {
  eventId: string;
  bookingId: string;
  actorUid: string;
  actorRole: UserRole;
  fromStatus: string;
  toStatus: string;
  note?: string;
  createdAt?: unknown;
}

export interface PricingRule {
  ruleId: string;
  city: string;
  bookingType: BookingCategory;
  label: string;
  baseFareInr: number;
  hourlyRateInr: number;
  includedHours: number;
  nightSurchargeInr: number;
  platformFeePercent: number;
  commissionPercent: number;
  gstPercent: number;
  cancellationFeeInr: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface ServiceArea {
  areaId: string;
  city: string;
  state: string;
  zoneName: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  logId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface FareEstimateBreakdown {
  currency: 'INR';
  bookingType: BookingCategory;
  durationHours: number;
  isNightWindow: boolean;
  isPeakTrafficWindow?: boolean;
  surgeMultiplier?: number;
  surgeSurchargeInr?: number;
  surgeZoneLabel?: string;
  surgeReason?: string;
  baseFareInr: number;
  extraHoursChargeInr: number;
  nightSurchargeInr: number;
  platformFeeInr: number;
  gstInr: number;
  totalEstimatedFareInr: number;
  driverEstimatedEarningsInr: number;
  platformCommissionInr: number;
  cancellationPolicyNote: string;
}

export type EmergencyIncidentType = 'sos' | 'safety_incident' | 'breakdown';
export type EmergencySeverity = 'critical' | 'high' | 'medium';
export type EmergencyStatus = 'open' | 'acknowledged' | 'resolved';

export interface EmergencyIncidentRecord {
  incidentId: string;
  bookingId?: string;
  bookingReference?: string;
  reporterUid: string;
  reporterName: string;
  reporterRole: UserRole;
  customerId?: string;
  driverId?: string;
  incidentType: EmergencyIncidentType;
  severity: EmergencySeverity;
  description: string;
  latitude?: number;
  longitude?: number;
  status: EmergencyStatus;
  adminNotes?: string;
  resolvedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportTicketCategory =
  | 'safety'
  | 'handover'
  | 'fare'
  | 'driver_conduct'
  | 'app_issue'
  | 'other';

export type SupportTicketStatus = 'open' | 'in_review' | 'resolved';

export interface SupportTicketRecord {
  ticketId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  bookingId?: string;
  bookingReference?: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  adminResolution?: string;
  resolvedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  paymentId: string;
  bookingId: string;
  bookingReference: string;
  customerId: string;
  driverId?: string;
  amount: number;
  rideSubtotalInr: number;
  platformFeeInr: number;
  gstInr: number;
  platformCommissionInr: number;
  driverNetEarningsInr: number;
  currency: 'INR';
  paymentGateway: 'razorpay';
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  serverProof?: string;
  receiptNumber?: string;
  paymentMethod?: PaymentMethodType;
  paymentStatus: 'created' | 'authorized' | 'captured' | 'failed' | 'refund_pending' | 'refunded';
  refundStatus?: 'none' | 'requested' | 'processed' | 'rejected';
  paidAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DriverEarningRecord {
  earningId: string;
  driverId: string;
  bookingId: string;
  bookingReference: string;
  grossFare: number;
  rideSubtotalInr: number;
  platformCommission: number;
  deductions: number;
  netEarnings: number;
  earningStatus: 'pending' | 'available' | 'paid_out';
  payoutId?: string;
  earnedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PayoutMethod = 'upi' | 'bank_transfer';
export type PayoutStatus = 'requested' | 'approved' | 'processed' | 'rejected';

export interface PayoutRecord {
  payoutId: string;
  driverId: string;
  driverName: string;
  amount: number;
  payoutMethod: PayoutMethod;
  accountHint: string;
  payoutStatus: PayoutStatus;
  transactionReference?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  earningIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  processedAt?: unknown;
}

export type RefundStatus = 'requested' | 'approved' | 'processed' | 'rejected';

export interface RefundRecord {
  refundId: string;
  bookingId: string;
  bookingReference: string;
  paymentId: string;
  customerId: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  gatewayRefundId?: string;
  adminNotes?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteDriverRecord {
  favoriteId: string;
  customerId: string;
  driverId: string;
  driverName: string;
  experienceYears: number;
  averageRating: number;
  totalTrips: number;
  serviceAreas: string[];
  transmissionCapabilities: TransmissionType[];
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DriverCircleLabel = 'Family' | 'Office' | 'Airport' | 'General';

export interface DriverCircleMemberRecord {
  memberId: string;
  customerId: string;
  driverId: string;
  driverName: string;
  circleLabel: DriverCircleLabel;
  priorityOrder: number;
  experienceYears: number;
  averageRating: number;
  serviceAreas: string[];
  transmissionCapabilities: TransmissionType[];
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ReviewStatus = 'published' | 'hidden';

export interface ReviewRecord {
  reviewId: string;
  bookingId: string;
  bookingReference: string;
  customerId: string;
  customerName: string;
  driverId: string;
  driverName: string;
  rating: number;
  comment: string;
  tags: string[];
  status: ReviewStatus;
  reported: boolean;
  reportReason?: string;
  reportedBy?: string;
  adminNotes?: string;
  moderatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PromotionalCampaign {
  campaignId: string;
  code: string;
  title: string;
  description: string;
  discountPercent: number;
  maxDiscountInr: number;
  minBookingInr: number;
  active: boolean;
  validUntil: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemSettingsRecord {
  settingId: 'platform';
  defaultCity: string;
  matchingWindowMinutes: number;
  autoDispatchRadiusKm: number;
  supportHelpline: string;
  allowNewRegistrations: boolean;
  maintenanceNotice: string;
  surgeEnabled?: boolean;
  peakMorningBonusPercent?: number;
  peakEveningBonusPercent?: number;
  hitecGachibowliBonusPercent?: number;
  maxSurgeMultiplier?: number;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type ContactInquiryTopic =
  | 'Booking & Service Area'
  | 'Corporate / Executive Travel'
  | 'Become a Driver Partner'
  | 'Billing, Fare or Refund'
  | 'Privacy / Data Request';

export type ContactInquiryStatus = 'open' | 'in_review' | 'resolved';

export interface ContactInquiryRecord {
  inquiryId: string;
  ticketRef: string;
  fullName: string;
  email: string;
  phone: string;
  topic: ContactInquiryTopic;
  message: string;
  status: ContactInquiryStatus;
  adminNotes?: string;
  resolvedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RecurringFrequency = 'daily' | 'weekdays' | 'weekly' | 'custom';
export type RecurringScheduleStatus = 'active' | 'paused';

export interface RecurringBookingRecord {
  scheduleId: string;
  customerId: string;
  label: string;
  vehicleId: string;
  vehicleSummary: string;
  bookingType: BookingCategory;
  pickupAddress: string;
  pickupArea?: string;
  destinationAddress?: string;
  pickupTime: string;
  estimatedDurationHours: number;
  frequency: RecurringFrequency;
  daysOfWeek: number[]; // 0 = Sun ... 6 = Sat
  nextRunDate: string; // YYYY-MM-DD
  preferredDriverId?: string;
  preferredDriverName?: string;
  specialInstructions?: string;
  status: RecurringScheduleStatus;
  lastBookedBookingId?: string;
  lastBookedAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TripMessageRecord {
  messageId: string;
  bookingId: string;
  senderUid: string;
  senderRole: 'customer' | 'driver' | 'admin' | 'super_admin';
  senderLabel: string;
  templateKey: string;
  text: string;
  createdAt?: unknown;
}

export type DriverTipStatus = 'recorded' | 'settled';

export interface DriverTipRecord {
  tipId: string;
  bookingId: string;
  bookingReference: string;
  customerId: string;
  customerName: string;
  driverId: string;
  driverName: string;
  amountInr: number;
  note?: string;
  status: DriverTipStatus;
  createdAt?: unknown;
}
