import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { evaluateRescheduleEligibility } from '../utils/bookingPolicy';
import {
  Award,
  Bell,
  CalendarClock,
  Car,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FileText,
  Flag,
  Heart,
  HeartHandshake,
  History,
  Home,
  LifeBuoy,
  MapPin,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from '../components/pwa/PWAControls';
import {
  addFavoriteDriver,
  cancelCustomerBooking,
  confirmCustomerVehicleHandover,
  createAndDispatchBooking,
  createCustomerVehicle,
  createEmergencyIncident,
  createRazorpayOrderForBooking,
  createRecurringBooking,
  createSupportTicket,
  deleteCustomerVehicle,
  deleteRecurringBooking,
  downloadBookingReceiptHtml,
  downloadCustomerTripsAndInvoicesCsv,
  estimateFareFromServer,
  expireCustomerBooking,
  fetchCustomerBookingOtp,
  fetchCustomerProfile,
  fetchSystemSettings,
  fetchUserPrivateContact,
  generateAndSaveBookingOtp,
  generateTripShareLink,
  getCancellationPreviewFromServer,
  listBookingEvents,
  listBookingRequestsForCustomer,
  listCustomerDriverCircle,
  listCustomerDriverTips,
  listCustomerFavoriteDrivers,
  listCustomerPayments,
  listCustomerRecurringBookings,
  listCustomerRefunds,
  listCustomerReviews,
  listCustomerVehicles,
  listPricingRules,
  listPromotionalCampaigns,
  listPublishedReviews,
  listServiceAreas,
  listUserNotifications,
  listUserSupportTickets,
  listVerifiedDriversForDirectory,
  loadRazorpayCheckoutScript,
  markAllNotificationsRead,
  markBookingPaymentFailed,
  markNotificationRead,
  removeDriverFromCircle,
  removeFavoriteDriver,
  reportDriverReview,
  rescheduleCustomerBooking,
  requestBookingRefund,
  retryBookingMatching,
  saveDriverToCircle,
  searchPickupLocations,
  submitBookingReview,
  submitDriverTip,
  subscribeCustomerBookings,
  subscribeDriverLocation,
  subscribeUserNotifications,
  updateCustomerEmergencyContact,
  updateCustomerProfile,
  updateCustomerVehicle,
  updateRecurringBooking,
  verifyAndRecordBookingPayment,
  type CreateRecurringBookingInput,
  type ServerTripAccountingSummary,
} from '../services/firestore';
import { computeDriverRatingSummary } from '../../server/services/reportingService';
import {
  captureSingleDeviceFix,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserPushNotification,
} from '../services/geolocation';
import { CustomerLiveTrackingPanel } from '../components/customer/CustomerLiveTrackingPanel';
import { RecurringBookingsCard } from '../components/customer/RecurringBookingsCard';
import { TipChauffeurModal } from '../components/customer/TipChauffeurModal';
import { NotificationCenterPanel } from '../components/notifications/NotificationCenterPanel';
import { TripQuickMessages } from '../components/trip/TripQuickMessages';
import { computeNextOccurrenceDate } from '../utils/recurringBookings';
import {
  DriverProfileCard,
  VerifiedTrustBadge,
  type DriverCardData,
} from '../components/customer/DriverProfileCard';
import type {
  BookingCategory,
  BookingEventRecord,
  BookingOtpPrivateRecord,
  BookingRecord,
  BookingRequestRecord,
  CustomerProfile,
  CustomerVehicle,
  DriverCircleLabel,
  DriverCircleMemberRecord,
  DriverLocationRecord,
  DriverProfile,
  DriverTipRecord,
  EmergencyIncidentType,
  EmergencySeverity,
  FareEstimateBreakdown,
  FavoriteDriverRecord,
  FuelType,
  LocationSuggestion,
  NotificationRecord,
  PaymentRecord,
  PortalWorkspaceId,
  PricingRule,
  PromotionalCampaign,
  RecurringBookingRecord,
  RefundRecord,
  ReviewRecord,
  ServiceArea,
  SupportTicketCategory,
  SupportTicketRecord,
  SystemSettingsRecord,
  TransmissionType,
  UserPrivateContact,
  VehicleHandoverChecklist,
  VehicleType,
} from '../types/domain';
import { formatInr } from '../utils/validation';
import {
  PENDING_BOOKING_DRAFT_KEY,
  type PendingBookingDraft,
} from '../components/portal/LuxuryLandingPage';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  StatusLabel,
} from '../components/ui/Primitives';
import { WorkspaceShell, type WorkspaceNavItem } from '../components/workspace/WorkspaceShell';

type CustomerTab = 'home' | 'bookings' | 'vehicles' | 'circle' | 'profile';
type CustomerNavId = CustomerTab | 'active_trip' | 'payments';

const BOOKING_TYPES: { value: BookingCategory; label: string; defaultHours: number }[] = [
  { value: 'hourly', label: 'Hourly', defaultHours: 3 },
  { value: 'one_way', label: 'One-Way Drop', defaultHours: 2 },
  { value: 'round_trip', label: 'Round Trip', defaultHours: 4 },
  { value: 'half_day', label: 'Half-Day (4h)', defaultHours: 4 },
  { value: 'full_day', label: 'Full-Day (8h)', defaultHours: 8 },
  { value: 'scheduled', label: 'Scheduled', defaultHours: 6 },
];

export function CustomerDashboard() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    allowedWorkspaces,
    setActivePortal,
    refreshProfile,
    signOut,
  } = useAuth();
  const uid = firebaseUser?.uid ?? '';

  const [tab, setTab] = useState<CustomerTab>('home');
  const [activeNav, setActiveNav] = useState<CustomerNavId>('home');
  const [bookingFilter, setBookingFilter] = useState<'all' | 'active' | 'completed' | 'cancelled'>('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [vehicles, setVehicles] = useState<CustomerVehicle[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [sedanImgFailed, setSedanImgFailed] = useState(false);

  // Vehicle Modal (Create & Edit)
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehBrand, setVehBrand] = useState('Hyundai');
  const [vehModel, setVehModel] = useState('Creta');
  const [vehReg, setVehReg] = useState('TS 09 EA 4321');
  const [vehType, setVehType] = useState<VehicleType>('suv');
  const [vehTrans, setVehTrans] = useState<TransmissionType>('automatic');
  const [vehFuel, setVehFuel] = useState<FuelType>('petrol');
  const [vehNickname, setVehNickname] = useState('');
  const [savingVehicle, setSavingVehicle] = useState(false);

  // Booking Request Form & Location Search
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [bookingType, setBookingType] = useState<BookingCategory>('hourly');
  const [durationHours, setDurationHours] = useState(4);
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupArea, setPickupArea] = useState<string | undefined>(undefined);
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | undefined>(
    undefined,
  );
  const [pickupSuggestions, setPickupSuggestions] = useState<LocationSuggestion[]>([]);
  const [pickupFocused, setPickupFocused] = useState(false);

  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | undefined>(
    undefined,
  );
  const [destSuggestions, setDestSuggestions] = useState<LocationSuggestion[]>([]);
  const [destFocused, setDestFocused] = useState(false);

  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pickupTime, setPickupTime] = useState('10:00');
  const [instructions, setInstructions] = useState('');
  const [estimate, setEstimate] = useState<FareEstimateBreakdown | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingNotice, setBookingNotice] = useState<string | null>(null);
  const [retryingBookingId, setRetryingBookingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Booking Detail / Timeline Modal
  const [detailBooking, setDetailBooking] = useState<BookingRecord | null>(null);
  const [detailRequests, setDetailRequests] = useState<BookingRequestRecord[]>([]);
  const [detailEvents, setDetailEvents] = useState<BookingEventRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Cancel booking modal with policy preview
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelPreview, setCancelPreview] = useState<{
    cancellationFeeInr: number;
    policyNote: string;
  } | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Reschedule upcoming booking modal
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  const [sosModalOpen, setSosModalOpen] = useState(false);

  // Customer Profile & Saved Addresses Editor
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profDefaultAddress, setProfDefaultAddress] = useState('');
  const [profSavedAddresses, setProfSavedAddresses] = useState<string[]>([]);
  const [newSavedAddr, setNewSavedAddr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Emergency contact editor
  const [emgName, setEmgName] = useState('');
  const [emgPhone, setEmgPhone] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [contactSavedMsg, setContactSavedMsg] = useState<string | null>(null);

  // Phase 4: Real-time live driver tracking & push notifications
  const [liveDriverLocation, setLiveDriverLocation] = useState<DriverLocationRecord | null>(null);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  );
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationsBootstrappedRef = useRef<boolean>(false);

  // Phase 5: Pickup OTP, Vehicle Handover, Family Share, SOS Incident & Support Tickets
  const [activeOtp, setActiveOtp] = useState<BookingOtpPrivateRecord | null>(null);
  const [generatingOtp, setGeneratingOtp] = useState(false);
  const [otpCopied, setOtpCopied] = useState(false);
  const [custHandoverChecklist, setCustHandoverChecklist] = useState<VehicleHandoverChecklist>({
    exteriorWalkaroundOk: true,
    fuelLevelChecked: true,
    keysAndDocsVerified: true,
  });
  const [custHandoverNotes, setCustHandoverNotes] = useState('');
  const [savingHandover, setSavingHandover] = useState(false);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareLinkUrl, setShareLinkUrl] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [sosType, setSosType] = useState<EmergencyIncidentType>('sos');
  const [sosSeverity, setSosSeverity] = useState<EmergencySeverity>('critical');
  const [sosDescription, setSosDescription] = useState('');
  const [submittingSos, setSubmittingSos] = useState(false);
  const [sosSubmittedMsg, setSosSubmittedMsg] = useState<string | null>(null);

  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [supportBooking, setSupportBooking] = useState<BookingRecord | null>(null);
  const [supportCategory, setSupportCategory] = useState<SupportTicketCategory>('safety');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Phase 6: Razorpay Payments, Receipts & Refunds
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [payingBookingId, setPayingBookingId] = useState<string | null>(null);
  const [razorpaySetupInfo, setRazorpaySetupInfo] = useState<{
    booking: BookingRecord;
    message: string;
    accounting: ServerTripAccountingSummary;
  } | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    booking: BookingRecord;
    payment?: PaymentRecord;
  } | null>(null);
  const [refundTarget, setRefundTarget] = useState<BookingRecord | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Phase 7: Favourites, Driver Circle, Reviews, Rebook & Promotions
  const [verifiedDrivers, setVerifiedDrivers] = useState<DriverProfile[]>([]);
  const [favoriteDrivers, setFavoriteDrivers] = useState<FavoriteDriverRecord[]>([]);
  const [driverCircle, setDriverCircle] = useState<DriverCircleMemberRecord[]>([]);
  const [customerReviews, setCustomerReviews] = useState<ReviewRecord[]>([]);
  const [publishedReviews, setPublishedReviews] = useState<ReviewRecord[]>([]);
  const [promoCampaigns, setPromoCampaigns] = useState<PromotionalCampaign[]>([]);
  const [recurringBookings, setRecurringBookings] = useState<RecurringBookingRecord[]>([]);
  const [driverTips, setDriverTips] = useState<DriverTipRecord[]>([]);
  const [tipTarget, setTipTarget] = useState<BookingRecord | null>(null);
  const [systemSettings, setSystemSettings] = useState<SystemSettingsRecord | null>(null);

  const [preferredDriver, setPreferredDriver] = useState<{
    driverId: string;
    fullName: string;
  } | null>(null);
  const [circleFilter, setCircleFilter] = useState<'all' | DriverCircleLabel>('all');
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'online' | 'automatic' | 'manual'>('all');
  const [directorySort, setDirectorySort] = useState<
    'online_first' | 'top_rated' | 'most_trips' | 'experience'
  >('online_first');
  const [dossierDriver, setDossierDriver] = useState<DriverCardData | null>(null);
  const [dossierStarFilter, setDossierStarFilter] = useState<number | 'all'>('all');

  const [reviewTarget, setReviewTarget] = useState<BookingRecord | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewTags, setReviewTags] = useState<string[]>(['Punctual', 'Smooth Driving']);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [circleModalDriver, setCircleModalDriver] = useState<{
    driverId: string;
    fullName: string;
    experienceYears: number;
    averageRating: number;
    serviceAreas: string[];
    transmissionCapabilities: TransmissionType[];
  } | null>(null);
  const [circleModalLabel, setCircleModalLabel] = useState<DriverCircleLabel>('Family');
  const [circleModalNotes, setCircleModalNotes] = useState('');
  const [savingCircleMember, setSavingCircleMember] = useState(false);

  const [reportTargetReview, setReportTargetReview] = useState<ReviewRecord | null>(null);
  const [reportReviewReason, setReportReviewReason] = useState('');
  const [submittingReviewReport, setSubmittingReviewReport] = useState(false);

  const loadData = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [
        cust,
        contact,
        vehList,
        rulesList,
        areaList,
        notifList,
        ticketList,
        payList,
        refundList,
        dirDrivers,
        favList,
        circleList,
        custRevs,
        pubRevs,
        promos,
        recurringList,
        tipList,
        sysCfg,
      ] = await Promise.all([
        fetchCustomerProfile(uid),
        fetchUserPrivateContact(uid),
        listCustomerVehicles(uid),
        listPricingRules(),
        listServiceAreas(),
        listUserNotifications(uid),
        listUserSupportTickets(uid),
        listCustomerPayments(uid),
        listCustomerRefunds(uid),
        listVerifiedDriversForDirectory(),
        listCustomerFavoriteDrivers(uid),
        listCustomerDriverCircle(uid),
        listCustomerReviews(uid),
        listPublishedReviews(),
        listPromotionalCampaigns(true),
        listCustomerRecurringBookings(uid).catch(() => [] as RecurringBookingRecord[]),
        listCustomerDriverTips(uid).catch(() => [] as DriverTipRecord[]),
        fetchSystemSettings(),
      ]);
      setCustomerProfile(cust);
      setPrivateContact(contact);
      setVehicles(vehList);
      setPricingRules(rulesList);
      setServiceAreas(areaList);
      setNotifications(notifList);
      setSupportTickets(ticketList);
      setPayments(payList);
      setRefunds(refundList);
      setVerifiedDrivers(dirDrivers);
      setFavoriteDrivers(favList);
      setDriverCircle(circleList);
      setCustomerReviews(custRevs);
      setPublishedReviews(pubRevs);
      setPromoCampaigns(promos);
      setRecurringBookings(recurringList);
      setDriverTips(tipList);
      setSystemSettings(sysCfg);
      if (cust) {
        setProfName(cust.fullName);
        setProfDefaultAddress(cust.defaultAddress);
        setProfSavedAddresses(cust.savedAddresses ?? []);
        if (cust.defaultAddress) {
          setPickupAddress((prev) => prev || cust.defaultAddress);
        }
      }
      if (vehList.length > 0) {
        setSelectedVehicleId((prev) => prev || vehList[0].vehicleId);
      }
      if (contact) {
        setProfPhone(contact.phoneNumber ?? '');
        setEmgName(contact.emergencyContactName ?? '');
        setEmgPhone(contact.emergencyContactPhone ?? '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer dashboard.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Restore any journey search draft saved from the public landing page
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(PENDING_BOOKING_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<PendingBookingDraft>;
      if (draft.pickupAddress) setPickupAddress(draft.pickupAddress);
      if (draft.destinationAddress) setDestinationAddress(draft.destinationAddress);
      if (draft.bookingDate) setBookingDate(draft.bookingDate);
      if (draft.pickupTime) setPickupTime(draft.pickupTime);
      if (draft.bookingType) {
        const match = BOOKING_TYPES.find((bt) => bt.value === draft.bookingType);
        if (match) {
          setBookingType(match.value);
          setDurationHours(
            typeof draft.durationHours === 'number' && draft.durationHours >= 1 && draft.durationHours <= 24
              ? Math.round(draft.durationHours)
              : match.defaultHours,
          );
        }
      }
      setTab('home');
      setActiveNav('home');
      setBookingNotice('Your planned journey details are loaded below. Select your vehicle to continue.');
      window.sessionStorage.removeItem(PENDING_BOOKING_DRAFT_KEY);
    } catch {
      // ignore malformed draft
    }
  }, []);

  // Real-time customer bookings & notifications synchronization
  useEffect(() => {
    if (!uid) return;
    const unsubBookings = subscribeCustomerBookings(
      uid,
      (items) => {
        const sorted = [...items].sort((a, b) => {
          const da = `${a.bookingDate} ${a.pickupTime}`;
          const db = `${b.bookingDate} ${b.pickupTime}`;
          return db.localeCompare(da);
        });
        setBookings(sorted);
      },
      (err) => {
        setError(err.message);
      },
    );
    const unsubNotifs = subscribeUserNotifications(
      uid,
      (items) => {
        setNotifications(items);
        if (!notificationsBootstrappedRef.current) {
          items.forEach((n) => seenNotificationIdsRef.current.add(n.notificationId));
          notificationsBootstrappedRef.current = true;
          return;
        }
        items.forEach((n) => {
          if (!seenNotificationIdsRef.current.has(n.notificationId)) {
            seenNotificationIdsRef.current.add(n.notificationId);
            if (!n.read) {
              showBrowserPushNotification(n.title, n.body);
            }
          }
        });
      },
      () => {},
    );
    return () => {
      unsubBookings();
      unsubNotifs();
    };
  }, [uid]);

  const activeTrackableBooking = useMemo(
    () =>
      bookings.find(
        (b) =>
          Boolean(b.assignedDriverId) &&
          ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(b.bookingStatus),
      ) ?? null,
    [bookings],
  );

  const activeDriverRating = useMemo(() => {
    if (!activeTrackableBooking?.assignedDriverId) return null;
    const live = verifiedDrivers.find(
      (d) => d.driverId === activeTrackableBooking.assignedDriverId,
    );
    const revs = publishedReviews.filter(
      (r) => r.driverId === activeTrackableBooking.assignedDriverId,
    );
    const summary = computeDriverRatingSummary(revs, live?.averageRating ?? 4.9);
    return {
      averageRating: summary.averageRating,
      publishedCount: summary.publishedCount,
      onInspectDossier: live
        ? () => {
            setDossierDriver({
              driverId: live.driverId,
              fullName: live.fullName,
              experienceYears: live.experienceYears,
              averageRating: live.averageRating,
              totalTrips: live.totalTrips,
              serviceAreas: live.serviceAreas,
              transmissionCapabilities: live.transmissionCapabilities,
              languages: live.languages,
              availabilityStatus: live.availabilityStatus,
              isFavorite: favoriteDrivers.some((f) => f.driverId === live.driverId),
              inCircle: driverCircle.some((m) => m.driverId === live.driverId),
            });
            setDossierStarFilter('all');
          }
        : undefined,
    };
  }, [
    activeTrackableBooking?.assignedDriverId,
    verifiedDrivers,
    publishedReviews,
    favoriteDrivers,
    driverCircle,
  ]);

  // Subscribe to assigned driver's real-time GPS only while trip is active & authorized
  useEffect(() => {
    if (!activeTrackableBooking?.assignedDriverId) {
      setLiveDriverLocation(null);
      return;
    }
    const unsub = subscribeDriverLocation(
      activeTrackableBooking.assignedDriverId,
      (loc) => {
        if (
          loc &&
          loc.sharingEnabled &&
          loc.activeBookingId === activeTrackableBooking.bookingId
        ) {
          setLiveDriverLocation(loc);
        } else {
          setLiveDriverLocation(null);
        }
      },
      () => {
        setLiveDriverLocation(null);
      },
    );
    return () => {
      unsub();
      setLiveDriverLocation(null);
    };
  }, [activeTrackableBooking?.assignedDriverId, activeTrackableBooking?.bookingId]);

  const handleEnableBrowserAlerts = async () => {
    const result = await requestBrowserNotificationPermission();
    setPushPerm(result);
    if (result === 'granted') {
      setBookingNotice('Live trip alerts enabled for driver arrival and dispatch updates.');
    }
  };

  // Real-time countdown & active trip elapsed timer ticker
  const needsSecondTicker = useMemo(
    () =>
      bookings.some((b) =>
        ['matching', 'requested', 'accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
          b.bookingStatus,
        ),
      ),
    [bookings],
  );
  useEffect(() => {
    if (!needsSecondTicker) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [needsSecondTicker]);

  // Auto-load or generate Pickup OTP when an assigned booking awaits trip start
  useEffect(() => {
    if (
      !activeTrackableBooking ||
      !['accepted', 'driver_arriving', 'arrived'].includes(activeTrackableBooking.bookingStatus) ||
      activeTrackableBooking.otpVerified
    ) {
      setActiveOtp(null);
      return;
    }

    let cancelled = false;
    const syncOtp = async () => {
      try {
        const existing = await fetchCustomerBookingOtp(activeTrackableBooking.bookingId);
        if (
          existing &&
          existing.otpExpiresAtMs > Date.now() &&
          activeTrackableBooking.pickupOtpHash
        ) {
          if (!cancelled) setActiveOtp(existing);
          return;
        }
        if (!activeTrackableBooking.pickupOtpHash && !cancelled) {
          setGeneratingOtp(true);
          const created = await generateAndSaveBookingOtp(activeTrackableBooking);
          if (!cancelled) setActiveOtp(created);
        }
      } catch {
        // Silent auto-sync fallback; manual Regenerate OTP button remains available
      } finally {
        if (!cancelled) setGeneratingOtp(false);
      }
    };

    void syncOtp();
    return () => {
      cancelled = true;
    };
  }, [
    activeTrackableBooking?.bookingId,
    activeTrackableBooking?.bookingStatus,
    activeTrackableBooking?.pickupOtpHash,
    activeTrackableBooking?.otpVerified,
  ]);

  // Pickup & destination Hyderabad location search
  useEffect(() => {
    if (!pickupFocused) return;
    let active = true;
    const handle = setTimeout(() => {
      void searchPickupLocations(pickupAddress).then((items) => {
        if (active) setPickupSuggestions(items);
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [pickupAddress, pickupFocused]);

  useEffect(() => {
    if (!destFocused) return;
    let active = true;
    const handle = setTimeout(() => {
      void searchPickupLocations(destinationAddress).then((items) => {
        if (active) setDestSuggestions(items);
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [destinationAddress, destFocused]);

  const activePricingRule = useMemo(
    () => pricingRules.find((r) => r.bookingType === bookingType && r.active),
    [pricingRules, bookingType],
  );

  // Live server-side fare estimate using active pricing rule & dynamic Hyderabad surge
  useEffect(() => {
    let active = true;
    const hour24 = Number(pickupTime.split(':')[0] || '10');
    const parsedDate = bookingDate ? new Date(`${bookingDate}T12:00:00`) : null;
    const isWeekend =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.getDay() === 0 || parsedDate.getDay() === 6
        : false;
    setEstimating(true);
    estimateFareFromServer({
      bookingType,
      durationHours,
      pickupHour24: Number.isNaN(hour24) ? 10 : hour24,
      pickupZone: pickupArea || undefined,
      pickupAddress: pickupAddress || undefined,
      isWeekend,
      ruleOverride: activePricingRule,
      surgeConfig: systemSettings
        ? {
            surgeEnabled: systemSettings.surgeEnabled,
            peakMorningBonusPercent: systemSettings.peakMorningBonusPercent,
            peakEveningBonusPercent: systemSettings.peakEveningBonusPercent,
            hitecGachibowliBonusPercent: systemSettings.hitecGachibowliBonusPercent,
            maxSurgeMultiplier: systemSettings.maxSurgeMultiplier,
          }
        : undefined,
    })
      .then((res) => {
        if (active) setEstimate(res);
      })
      .catch(() => {
        if (active) setEstimate(null);
      })
      .finally(() => {
        if (active) setEstimating(false);
      });
    return () => {
      active = false;
    };
  }, [bookingType, durationHours, pickupTime, bookingDate, pickupArea, pickupAddress, activePricingRule, systemSettings]);

  const openAddVehicleModal = () => {
    setEditingVehicleId(null);
    setVehBrand('Hyundai');
    setVehModel('Creta');
    setVehReg('TS 09 EA 4321');
    setVehType('suv');
    setVehTrans('automatic');
    setVehFuel('petrol');
    setVehNickname('');
    setVehicleModalOpen(true);
  };

  const openEditVehicleModal = (vehicle: CustomerVehicle) => {
    setEditingVehicleId(vehicle.vehicleId);
    setVehBrand(vehicle.brand);
    setVehModel(vehicle.model);
    setVehReg(vehicle.registrationNumber);
    setVehType(vehicle.vehicleType);
    setVehTrans(vehicle.transmissionType);
    setVehFuel(vehicle.fuelType);
    setVehNickname(vehicle.nickname ?? '');
    setVehicleModalOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingVehicle(true);
    try {
      const payload = {
        vehicleType: vehType,
        brand: vehBrand,
        model: vehModel,
        registrationNumber: vehReg,
        transmissionType: vehTrans,
        fuelType: vehFuel,
        ...(vehNickname.trim() ? { nickname: vehNickname.trim() } : {}),
      };

      if (editingVehicleId) {
        const updated = await updateCustomerVehicle(editingVehicleId, payload);
        setVehicles((prev) =>
          prev.map((v) => (v.vehicleId === editingVehicleId ? updated : v)),
        );
      } else {
        const created = await createCustomerVehicle(uid, payload);
        setVehicles((prev) => [created, ...prev]);
        setSelectedVehicleId(created.vehicleId);
      }
      setVehicleModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save vehicle.');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    setError(null);
    try {
      await deleteCustomerVehicle(vehicleId);
      setVehicles((prev) => prev.filter((v) => v.vehicleId !== vehicleId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete vehicle.');
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingNotice(null);
    setError(null);
    const vehicle = vehicles.find((v) => v.vehicleId === selectedVehicleId);
    if (!vehicle) {
      setError('Please add and select one of your vehicles before requesting a driver.');
      return;
    }

    setSubmittingBooking(true);
    try {
      const result = await createAndDispatchBooking(
        uid,
        vehicle,
        {
          vehicleId: vehicle.vehicleId,
          bookingType,
          pickupAddress,
          pickupArea,
          ...(pickupCoords ? { pickupLat: pickupCoords.lat, pickupLng: pickupCoords.lng } : {}),
          destinationAddress,
          ...(destinationCoords
            ? { destinationLat: destinationCoords.lat, destinationLng: destinationCoords.lng }
            : {}),
          bookingDate,
          pickupTime,
          estimatedDurationHours: durationHours,
          specialInstructions: instructions,
          ...(preferredDriver
            ? {
                preferredDriverId: preferredDriver.driverId,
                preferredDriverName: preferredDriver.fullName,
              }
            : {}),
        },
        serviceAreas,
        activePricingRule,
      );
      setBookingNotice(
        result.matchedDriversCount > 0
          ? `Booking ${result.booking.bookingReference} (${formatInr(result.booking.estimatedFare)}) dispatched to ${result.matchedDriversCount} verified online driver(s) in ${result.matchedZone}${preferredDriver ? ` (prioritizing ${preferredDriver.fullName} if online)` : ''}.`
          : `Booking ${result.booking.bookingReference} saved in ${result.matchedZone}. No matching online drivers right now—you can tap Retry Match in My Trips or wait for Operations dispatch.`,
      );
      setInstructions('');
      setPreferredDriver(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create booking.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleRequestPreferredDriver = (driverId: string, fullName: string) => {
    setPreferredDriver({ driverId, fullName });
    setTab('home');
    setBookingNotice(
      `Preferred chauffeur ${fullName} selected. Dispatches preferentially if online & verified for your vehicle transmission.`,
    );
  };

  const handleRebook = (b: BookingRecord) => {
    const matchedVeh = vehicles.find((v) => v.vehicleId === b.vehicleId);
    if (matchedVeh) {
      setSelectedVehicleId(matchedVeh.vehicleId);
    }
    setBookingType(b.bookingType);
    setDurationHours(b.estimatedDurationHours);
    setPickupAddress(b.pickupAddress);
    setPickupArea(b.pickupArea);
    setPickupCoords(
      b.pickupLat !== undefined && b.pickupLng !== undefined
        ? { lat: b.pickupLat, lng: b.pickupLng }
        : undefined,
    );
    setDestinationAddress(b.destinationAddress || '');
    setDestinationCoords(
      b.destinationLat !== undefined && b.destinationLng !== undefined
        ? { lat: b.destinationLat, lng: b.destinationLng }
        : undefined,
    );
    setInstructions(b.specialInstructions || '');
    if (b.assignedDriverId && b.assignedDriverName) {
      setPreferredDriver({ driverId: b.assignedDriverId, fullName: b.assignedDriverName });
    } else {
      setPreferredDriver(null);
    }
    setTab('home');
    setBookingNotice(
      `Pre-filled trip details from ${b.bookingReference}${b.assignedDriverName ? ` with preferred chauffeur ${b.assignedDriverName}` : ''}. Pick your date & time and confirm.`,
    );
  };

  const handleToggleFavoriteDriver = async (driverInfo: {
    driverId: string;
    fullName: string;
    experienceYears?: number;
    averageRating?: number;
    totalTrips?: number;
    serviceAreas?: string[];
    transmissionCapabilities?: TransmissionType[];
  }) => {
    if (!uid) return;
    setError(null);
    const exists = favoriteDrivers.some((f) => f.driverId === driverInfo.driverId);
    try {
      if (exists) {
        await removeFavoriteDriver(uid, driverInfo.driverId);
        setFavoriteDrivers((prev) => prev.filter((f) => f.driverId !== driverInfo.driverId));
        setBookingNotice(`Removed ${driverInfo.fullName} from Favourite Drivers.`);
      } else {
        const matchedDir = verifiedDrivers.find((d) => d.driverId === driverInfo.driverId);
        const created = await addFavoriteDriver(uid, {
          driverId: driverInfo.driverId,
          fullName: driverInfo.fullName,
          experienceYears: driverInfo.experienceYears ?? matchedDir?.experienceYears ?? 2,
          averageRating: driverInfo.averageRating ?? matchedDir?.averageRating ?? 4.9,
          totalTrips: driverInfo.totalTrips ?? matchedDir?.totalTrips ?? 1,
          serviceAreas: driverInfo.serviceAreas ?? matchedDir?.serviceAreas ?? ['Hyderabad'],
          transmissionCapabilities:
            driverInfo.transmissionCapabilities ??
            matchedDir?.transmissionCapabilities ?? ['manual', 'automatic'],
        });
        setFavoriteDrivers((prev) => [
          created,
          ...prev.filter((f) => f.driverId !== driverInfo.driverId),
        ]);
        setBookingNotice(`Saved ${driverInfo.fullName} to your Favourite Drivers.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update favourite driver.');
    }
  };

  const handleSaveCircleMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !circleModalDriver) return;
    setSavingCircleMember(true);
    setError(null);
    try {
      const saved = await saveDriverToCircle(
        uid,
        circleModalDriver,
        circleModalLabel,
        driverCircle.length + 1,
        circleModalNotes,
      );
      setDriverCircle((prev) => [
        saved,
        ...prev.filter((m) => m.driverId !== circleModalDriver.driverId),
      ]);
      setBookingNotice(
        `Added ${circleModalDriver.fullName} to your "${circleModalLabel}" Driver Circle.`,
      );
      setCircleModalDriver(null);
      setCircleModalNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save driver to circle.');
    } finally {
      setSavingCircleMember(false);
    }
  };

  const handleRemoveCircleMember = async (driverId: string, fullName: string) => {
    if (!uid) return;
    setError(null);
    try {
      await removeDriverFromCircle(uid, driverId);
      setDriverCircle((prev) => prev.filter((m) => m.driverId !== driverId));
      setBookingNotice(`Removed ${fullName} from My Driver Circle.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove driver from circle.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    setError(null);
    try {
      const created = await submitBookingReview(
        reviewTarget,
        customerProfile?.fullName || userProfile?.fullName || 'DriveMithra Customer',
        {
          rating: reviewRating,
          comment: reviewComment,
          tags: reviewTags,
        },
      );
      setCustomerReviews((prev) => [created, ...prev]);
      setPublishedReviews((prev) => [created, ...prev]);
      setBookingNotice(
        `Thank you! Submitted ${created.rating}★ review for ${created.driverName}.`,
      );
      const reviewedBooking = reviewTarget;
      setReviewTarget(null);
      setReviewComment('');
      if (!driverTips.some((t) => t.bookingId === reviewedBooking.bookingId)) {
        setTipTarget(reviewedBooking);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSubmitReviewReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetReview || !uid) return;
    setSubmittingReviewReport(true);
    setError(null);
    try {
      await reportDriverReview(reportTargetReview.reviewId, uid, reportReviewReason);
      setPublishedReviews((prev) =>
        prev.map((r) =>
          r.reviewId === reportTargetReview.reviewId
            ? { ...r, reported: true, reportReason: reportReviewReason.trim() }
            : r,
        ),
      );
      setBookingNotice('Review flagged for DriveMithra Operations moderation.');
      setReportTargetReview(null);
      setReportReviewReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to report review.');
    } finally {
      setSubmittingReviewReport(false);
    }
  };

  const handleRetryMatching = async (booking: BookingRecord) => {
    setRetryingBookingId(booking.bookingId);
    setError(null);
    setBookingNotice(null);
    try {
      const vehicle = vehicles.find((v) => v.vehicleId === booking.vehicleId);
      const trans = booking.vehicleTransmission ?? vehicle?.transmissionType ?? 'manual';
      const rule = pricingRules.find((r) => r.bookingType === booking.bookingType && r.active);
      const res = await retryBookingMatching(booking, trans, serviceAreas, rule);
      setBookingNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retry driver matching.');
    } finally {
      setRetryingBookingId(null);
    }
  };

  const handleExpireBooking = async (booking: BookingRecord) => {
    setError(null);
    try {
      await expireCustomerBooking(booking);
      setBookingNotice(`Booking ${booking.bookingReference} marked expired.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not expire booking.');
    }
  };

  const openBookingDetails = async (booking: BookingRecord) => {
    setDetailBooking(booking);
    setDetailLoading(true);
    try {
      const [reqs, evts] = await Promise.all([
        listBookingRequestsForCustomer(uid, booking.bookingId),
        listBookingEvents(booking.bookingId),
      ]);
      setDetailRequests(reqs);
      setDetailEvents(evts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load booking timeline.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openRescheduleModal = (booking: BookingRecord) => {
    setRescheduleTarget(booking);
    setRescheduleDate(booking.bookingDate);
    setRescheduleTime(booking.pickupTime);
    setError(null);
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setError(null);
    setRescheduling(true);
    try {
      await rescheduleCustomerBooking(rescheduleTarget, rescheduleDate, rescheduleTime);
      setBookingNotice(
        `Booking ${rescheduleTarget.bookingReference} rescheduled to ${rescheduleDate} at ${rescheduleTime}.`,
      );
      setRescheduleTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule booking.');
    } finally {
      setRescheduling(false);
    }
  };

  const openCancelBookingModal = async (booking: BookingRecord) => {
    setCancelTarget(booking);
    setCancelReason('');
    const rule = pricingRules.find((r) => r.bookingType === booking.bookingType && r.active);
    const preview = await getCancellationPreviewFromServer(
      booking.bookingType,
      booking.bookingStatus,
      rule?.cancellationFeeInr,
    );
    setCancelPreview(preview);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError(null);
    setCancelling(true);
    try {
      await cancelCustomerBooking(
        cancelTarget,
        cancelReason || 'Cancelled by customer from portal',
        cancelPreview?.cancellationFeeInr ?? 0,
      );
      setBookingNotice(`Booking ${cancelTarget.bookingReference} cancelled.`);
      setCancelTarget(null);
      setCancelPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel booking.');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    setError(null);
    try {
      await updateCustomerProfile(uid, {
        fullName: profName,
        phoneNumber: profPhone,
        city: customerProfile?.city || 'Hyderabad',
        defaultAddress: profDefaultAddress,
        savedAddresses: profSavedAddresses,
      });
      await Promise.all([loadData(), refreshProfile()]);
      setProfileSavedMsg('Customer profile & saved addresses updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveEmergencyContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setContactSavedMsg(null);
    try {
      await updateCustomerEmergencyContact(uid, emgName, emgPhone);
      setContactSavedMsg('Emergency contact saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update contact.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleRegenerateOtp = async (booking: BookingRecord) => {
    setGeneratingOtp(true);
    setError(null);
    try {
      const created = await generateAndSaveBookingOtp(booking);
      setActiveOtp(created);
      setOtpCopied(false);
      setBookingNotice(`Generated fresh Pickup OTP for ${booking.bookingReference}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Pickup OTP.');
    } finally {
      setGeneratingOtp(false);
    }
  };

  const handleConfirmCustomerHandover = async (booking: BookingRecord) => {
    setSavingHandover(true);
    setError(null);
    try {
      await confirmCustomerVehicleHandover(booking, custHandoverChecklist, custHandoverNotes);
      setBookingNotice(`Vehicle handover checklist confirmed for ${booking.bookingReference}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm vehicle handover.');
    } finally {
      setSavingHandover(false);
    }
  };

  const handleOpenTripShare = async (booking: BookingRecord) => {
    setShareModalOpen(true);
    setShareLoading(true);
    setShareLinkUrl('');
    setShareCopied(false);
    setError(null);
    try {
      const res = await generateTripShareLink(
        booking,
        customerProfile?.fullName || userProfile?.fullName || undefined,
      );
      setShareLinkUrl(res.shareUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate trip share link.');
      setShareModalOpen(false);
    } finally {
      setShareLoading(false);
    }
  };

  const handleSubmitSosIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSos(true);
    setSosSubmittedMsg(null);
    setError(null);
    try {
      const fix = await captureSingleDeviceFix(3500);
      await createEmergencyIncident({
        booking: activeTrackableBooking,
        reporterUid: uid,
        reporterName: customerProfile?.fullName || userProfile?.fullName || 'DriveMithra Customer',
        reporterRole: 'customer',
        incidentType: sosType,
        severity: sosSeverity,
        description:
          sosDescription.trim() ||
          `Customer triggered ${sosType.toUpperCase()} safety alert${activeTrackableBooking ? ` for ${activeTrackableBooking.bookingReference}` : ''}.`,
        ...(fix ? { latitude: fix.latitude, longitude: fix.longitude } : {}),
      });
      setSosDescription('');
      setSosSubmittedMsg(
        'Emergency alert logged with DriveMithra Operations. Call 112 immediately if you are in danger.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit emergency alert.');
    } finally {
      setSubmittingSos(false);
    }
  };

  const handleSubmitSupportTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTicket(true);
    setError(null);
    try {
      const created = await createSupportTicket({
        userId: uid,
        userName: customerProfile?.fullName || userProfile?.fullName || 'DriveMithra Customer',
        userRole: 'customer',
        booking: supportBooking,
        category: supportCategory,
        subject: supportSubject,
        description: supportDescription,
      });
      setSupportTickets((prev) => [created, ...prev]);
      setSupportModalOpen(false);
      setSupportSubject('');
      setSupportDescription('');
      setSupportBooking(null);
      setBookingNotice(`Support ticket ${created.ticketId} submitted to DriveMithra Operations.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handlePayBooking = async (booking: BookingRecord) => {
    setPayingBookingId(booking.bookingId);
    setError(null);
    setBookingNotice(null);
    try {
      const rule = pricingRules.find((r) => r.bookingType === booking.bookingType && r.active);
      const orderResult = await createRazorpayOrderForBooking(booking, rule);
      if (!orderResult.configured) {
        setRazorpaySetupInfo({
          booking,
          message: orderResult.message,
          accounting: orderResult.accounting,
        });
        setPayingBookingId(null);
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (
        window as unknown as {
          Razorpay?: new (options: Record<string, unknown>) => {
            open: () => void;
            on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
          };
        }
      ).Razorpay;

      if (!loaded || !RazorpayCtor) {
        throw new Error(
          'Could not load Razorpay Checkout script. Check your network connection and retry.',
        );
      }

      const rzp = new RazorpayCtor({
        key: orderResult.keyId,
        amount: orderResult.amountPaise,
        currency: 'INR',
        name: 'DriveMithra Personal Driver',
        description: `Trip ${booking.bookingReference} · ${booking.vehicleSummary}`,
        order_id: orderResult.orderId,
        prefill: {
          name: customerProfile?.fullName || userProfile?.fullName || '',
          email: firebaseUser?.email || '',
          contact: privateContact?.phoneNumber || '',
        },
        notes: {
          bookingId: booking.bookingId,
          bookingReference: booking.bookingReference,
        },
        theme: { color: '#14243A' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await verifyAndRecordBookingPayment(
              booking,
              response,
              orderResult.orderAttestation,
            );
            const [payList, refundList] = await Promise.all([
              listCustomerPayments(uid),
              listCustomerRefunds(uid),
            ]);
            setPayments(payList);
            setRefunds(refundList);
            setBookingNotice(
              `Payment verified for ${booking.bookingReference} (${verified.paymentMethod.toUpperCase()}). Receipt #${verified.receiptNumber}.`,
            );
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error ? verifyErr.message : 'Payment verification failed.',
            );
          } finally {
            setPayingBookingId(null);
          }
        },
        modal: {
          ondismiss: () => {
            setPayingBookingId(null);
          },
        },
      });

      rzp.on('payment.failed', (resp) => {
        const desc = resp?.error?.description || 'Razorpay checkout declined or cancelled.';
        void markBookingPaymentFailed(booking, orderResult.orderId, desc).then(() =>
          listCustomerPayments(uid).then(setPayments),
        );
        setError(`Payment failed: ${desc}`);
        setPayingBookingId(null);
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
      setPayingBookingId(null);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSubmittingRefund(true);
    setError(null);
    setBookingNotice(null);
    try {
      const matchedPayment = payments.find((p) => p.bookingId === refundTarget.bookingId);
      const created = await requestBookingRefund(refundTarget, matchedPayment, refundReason);
      setRefunds((prev) => [created, ...prev.filter((r) => r.refundId !== created.refundId)]);
      setBookingNotice(
        `Refund request (${formatInr(created.amount)}) submitted for ${refundTarget.bookingReference}. DriveMithra Finance will review shortly.`,
      );
      setRefundTarget(null);
      setRefundReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const statusTone = (status: string) => {
    if (status === 'completed' || status === 'payment_completed' || status === 'captured' || status === 'processed') {
      return 'success';
    }
    if (status === 'cancelled' || status === 'rejected' || status === 'expired' || status === 'payment_failed' || status === 'failed') {
      return 'danger';
    }
    if (status === 'requested' || status === 'matching' || status === 'payment_pending' || status === 'refund_pending') {
      return 'warning';
    }
    if (status === 'refunded') return 'neutral';
    return 'info';
  };

  const activeBookingCount = bookings.filter((b) =>
    ['requested', 'matching', 'accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
      b.bookingStatus,
    ),
  ).length;
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const customerNavItems: WorkspaceNavItem<CustomerNavId>[] = [
    { id: 'home', label: 'Book a Driver', group: 'Trips', icon: Home },
    {
      id: 'active_trip',
      label: 'Active Trip',
      group: 'Trips',
      icon: MapPin,
      badge: activeTrackableBooking ? 1 : 0,
    },
    {
      id: 'bookings',
      label: 'My Bookings',
      group: 'Trips',
      icon: History,
      badge: activeBookingCount,
    },
    { id: 'payments', label: 'Payments & Invoices', group: 'Trips', icon: CreditCard },
    {
      id: 'vehicles',
      label: 'My Vehicles',
      group: 'Garage & Network',
      icon: Car,
      badge: vehicles.length,
    },
    { id: 'circle', label: 'Driver Circle', group: 'Garage & Network', icon: Heart },
    {
      id: 'profile',
      label: 'Profile & Support',
      group: 'Account',
      icon: User,
      badge: unreadNotifCount,
    },
  ];

  const customerPageTitles: Record<CustomerTab, string> = {
    home: activeTrackableBooking ? 'Active Trip & Book a Driver' : 'Book a Driver',
    bookings: 'My Bookings & Invoices',
    vehicles: 'My Vehicles',
    circle: 'Trusted Driver Circle',
    profile: 'My Profile & Support',
  };

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] =
    allowedWorkspaces.length > 0 ? allowedWorkspaces : ['customer'];

  const handleSelectCustomerNav = (id: CustomerNavId) => {
    setActiveNav(id);
    if (id === 'active_trip') {
      setTab('home');
      window.setTimeout(() => {
        const el = document.getElementById('customer-active-trip-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 60);
      return;
    }
    if (id === 'payments') {
      setTab('bookings');
      window.setTimeout(() => {
        document.getElementById('customer-payments-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
      return;
    }
    setTab(id);
  };

  const mobileBottomNav = (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center">
      {(
        [
          ['home', 'Book', Home],
          ['bookings', 'Trips', History],
          ['vehicles', 'Cars', Car],
          ['circle', 'Circle', Heart],
          ['profile', 'Profile', User],
        ] as [CustomerTab, string, React.ComponentType<{ className?: string }>][]
      ).map(([key, label, Icon]) => {
        const active = tab === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setActiveNav(key);
            }}
            className={`flex flex-col items-center justify-center h-full text-[11px] font-medium cursor-pointer ${
              active ? 'text-[#12A89D]' : 'text-slate-500'
            }`}
          >
            <Icon className="w-5 h-5 mb-0.5" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <WorkspaceShell
      workspace="customer"
      workspaceSubtitle="Customer Portal"
      navItems={customerNavItems}
      activeId={
        (activeNav === 'active_trip' && tab === 'home') ||
        (activeNav === 'payments' && tab === 'bookings')
          ? activeNav
          : tab
      }
      onSelectNav={handleSelectCustomerNav}
      pageTitle={customerPageTitles[tab]}
      breadcrumbs={['DriveMithra', 'Customer', customerPageTitles[tab]]}
      userEmail={firebaseUser?.email}
      userRoleLabel={userProfile?.fullName || 'Customer Account'}
      authorizedWorkspaces={authorizedWorkspaces}
      onSwitchWorkspace={(target) => setActivePortal(target)}
      onSignOut={() => void signOut()}
      onRefresh={() => void loadData()}
      refreshing={loading}
      searchValue={bookingSearch}
      onSearchChange={(val) => {
        setBookingSearch(val);
        if (val.trim() && tab !== 'bookings') {
          setTab('bookings');
          setActiveNav('bookings');
        }
      }}
      searchPlaceholder="Search booking ref, driver, pickup..."
      headerActions={
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <Button variant="danger" size="sm" onClick={() => setSosModalOpen(true)}>
            <ShieldAlert className="w-4 h-4" />
            <span className="hidden sm:inline">SOS</span>
          </Button>
        </div>
      }
      bottomNav={mobileBottomNav}
    >
      <div className="space-y-6">
        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
        {systemSettings?.maintenanceNotice ? (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            DriveMithra Hyderabad Operations Notice: {systemSettings.maintenanceNotice}
          </div>
        ) : null}
        {bookingNotice ? (
          <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm">
            {bookingNotice}
          </div>
        ) : null}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : !customerProfile && isAdmin ? (
          <Card className="max-w-lg mx-auto text-center py-8">
            <h1 className="text-lg font-bold text-[#14243A]">No Customer Profile Yet</h1>
            <p className="text-sm text-slate-600 mt-2">
              Register a Customer profile for your account to add personal vehicles and create bookings.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button onClick={() => setActivePortal('onboarding')}>
                Register Customer Profile
              </Button>
              <Button variant="secondary" onClick={() => setActivePortal('admin')}>
                Back to Admin Console
              </Button>
            </div>
          </Card>
        ) : (
          <>
            {tab === 'home' ? (
              <div className="space-y-6">
                {activeTrackableBooking ? (
                  <div id="customer-active-trip-section" className="scroll-mt-20">
                    <CustomerLiveTrackingPanel
                    booking={activeTrackableBooking}
                    driverLocation={liveDriverLocation}
                    nowMs={nowMs}
                    driverRating={activeDriverRating}
                    activeOtp={activeOtp}
                    generatingOtp={generatingOtp}
                    otpCopied={otpCopied}
                    onCopyOtp={(otp) => {
                      void navigator.clipboard?.writeText(otp);
                      setOtpCopied(true);
                      setTimeout(() => setOtpCopied(false), 2000);
                    }}
                    onRegenerateOtp={(b) => void handleRegenerateOtp(b)}
                    pushPerm={pushPerm}
                    onEnablePush={() => void handleEnableBrowserAlerts()}
                    onOpenTripShare={(b) => void handleOpenTripShare(b)}
                    onOpenSos={() => {
                      setSosSubmittedMsg(null);
                      setSosModalOpen(true);
                    }}
                    handoverChecklist={custHandoverChecklist}
                    onChangeHandoverChecklist={setCustHandoverChecklist}
                    handoverNotes={custHandoverNotes}
                    onChangeHandoverNotes={setCustHandoverNotes}
                    savingHandover={savingHandover}
                    onConfirmHandover={(b) => void handleConfirmCustomerHandover(b)}
                  />
                    <div className="mt-4">
                      <TripQuickMessages
                        booking={activeTrackableBooking}
                        currentUid={uid}
                        role="customer"
                        senderLabel={customerProfile?.fullName || userProfile?.fullName || 'Customer'}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Booking Launcher */}
                  <Card className="lg:col-span-7">
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div>
                      <p className="text-xs text-slate-500">
                        Customer Portal · {userProfile?.city || 'Hyderabad'} · INR (₹)
                      </p>
                      <h1 className="text-xl font-bold text-[#14243A] mt-1">
                        Request a Personal Driver
                      </h1>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={openAddVehicleModal}
                    >
                      <Plus className="w-4 h-4" />
                      Add Car
                    </Button>
                  </div>

                  <form onSubmit={handleCreateBooking} className="space-y-5">
                    {/* Booking Category Tabs */}
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-2">
                        Booking Category
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {BOOKING_TYPES.map((bt) => (
                          <button
                            key={bt.value}
                            type="button"
                            onClick={() => {
                              setBookingType(bt.value);
                              setDurationHours(bt.defaultHours);
                            }}
                            className={`h-11 px-3 rounded-xl text-xs font-medium border text-left transition-colors cursor-pointer ${
                              bookingType === bt.value
                                ? 'bg-[#14243A] text-white border-[#14243A]'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {bt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Vehicle Selector */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Your Vehicle
                      </label>
                      {vehicles.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-600">
                            No saved cars yet. Add your vehicle first so drivers know the transmission type.
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            onClick={openAddVehicleModal}
                          >
                            Add Vehicle
                          </Button>
                        </div>
                      ) : (
                        <select
                          value={selectedVehicleId}
                          onChange={(e) => setSelectedVehicleId(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#12A89D]"
                        >
                          {vehicles.map((v) => (
                            <option key={v.vehicleId} value={v.vehicleId}>
                              {v.brand} {v.model} · {v.registrationNumber} · {v.transmissionType}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="relative">
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Pickup Location (Hyderabad)
                        </label>
                        <input
                          required
                          type="text"
                          value={pickupAddress}
                          onFocus={() => setPickupFocused(true)}
                          onBlur={() => setTimeout(() => setPickupFocused(false), 180)}
                          onChange={(e) => {
                            setPickupAddress(e.target.value);
                            setPickupCoords(undefined);
                            setPickupArea(undefined);
                          }}
                          placeholder="Search Banjara Hills, HITEC City..."
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                        />
                        {pickupFocused && (pickupSuggestions.length > 0 || (customerProfile?.savedAddresses?.length ?? 0) > 0) ? (
                          <div className="absolute left-0 right-0 top-[72px] z-20 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                            {customerProfile?.savedAddresses?.map((saved) => (
                              <button
                                key={`saved_${saved}`}
                                type="button"
                                onMouseDown={() => {
                                  setPickupAddress(saved);
                                  setPickupCoords(undefined);
                                  setPickupArea(undefined);
                                  setPickupFocused(false);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <Home className="w-3.5 h-3.5 text-[#12A89D] shrink-0" />
                                <span className="truncate font-medium text-slate-800">{saved}</span>
                              </button>
                            ))}
                            {pickupSuggestions.map((loc) => (
                              <button
                                key={loc.id}
                                type="button"
                                onMouseDown={() => {
                                  setPickupAddress(loc.label);
                                  setPickupArea(loc.zone);
                                  setPickupCoords({ lat: loc.lat, lng: loc.lng });
                                  setPickupFocused(false);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="flex items-center gap-2 truncate text-slate-800">
                                  <MapPin className="w-3.5 h-3.5 text-[#12A89D] shrink-0" />
                                  <span className="truncate">{loc.label}</span>
                                </span>
                                <span className="text-[11px] text-slate-400 shrink-0">{loc.zone}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="relative">
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Destination (Optional for Hourly)
                        </label>
                        <input
                          type="text"
                          value={destinationAddress}
                          onFocus={() => setDestFocused(true)}
                          onBlur={() => setTimeout(() => setDestFocused(false), 180)}
                          onChange={(e) => {
                            setDestinationAddress(e.target.value);
                            setDestinationCoords(undefined);
                          }}
                          placeholder="Search HITEC City / Shamshabad RGIA"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                        />
                        {destFocused && destSuggestions.length > 0 ? (
                          <div className="absolute left-0 right-0 top-[72px] z-20 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                            {destSuggestions.map((loc) => (
                              <button
                                key={`dest_${loc.id}`}
                                type="button"
                                onMouseDown={() => {
                                  setDestinationAddress(loc.label);
                                  setDestinationCoords({ lat: loc.lat, lng: loc.lng });
                                  setDestFocused(false);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate text-slate-800">{loc.label}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Date
                        </label>
                        <input
                          required
                          type="date"
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Pickup Time
                        </label>
                        <input
                          required
                          type="time"
                          value={pickupTime}
                          onChange={(e) => setPickupTime(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Duration (Hours)
                        </label>
                        <input
                          required
                          type="number"
                          min={1}
                          max={24}
                          value={durationHours}
                          onChange={(e) => setDurationHours(Number(e.target.value) || 1)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Special Instructions for Driver
                      </label>
                      <input
                        type="text"
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="e.g. Call at main apartment gate, highway toll tag installed"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                      />
                    </div>

                    {/* Preferred Chauffeur from Favourites / Circle */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#14243A]">
                          Preferred Chauffeur (Optional)
                        </span>
                        {preferredDriver ? (
                          <button
                            type="button"
                            onClick={() => setPreferredDriver(null)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Clear
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTab('circle')}
                            className="text-xs font-semibold text-[#12A89D] hover:underline cursor-pointer"
                          >
                            Browse Driver Circle
                          </button>
                        )}
                      </div>
                      {preferredDriver ? (
                        (() => {
                          const live = verifiedDrivers.find(
                            (d) => d.driverId === preferredDriver.driverId,
                          );
                          const revs = publishedReviews.filter(
                            (r) => r.driverId === preferredDriver.driverId,
                          );
                          const summary = computeDriverRatingSummary(
                            revs,
                            live?.averageRating ?? 4.9,
                          );
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-emerald-50/70 via-white to-teal-50/70 px-3.5 py-2.5 rounded-xl border border-teal-200 animate-card-reveal">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-xs font-bold text-[#14243A]">
                                    {preferredDriver.fullName}
                                  </p>
                                  <VerifiedTrustBadge compact />
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-700">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                    {summary.averageRating.toFixed(1)} ({summary.publishedCount})
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Prioritized in dispatch if online & verified; standard acceptance rules apply.
                                </p>
                              </div>
                              <StatusLabel tone="success" label="Prioritized" />
                            </div>
                          );
                        })()
                      ) : favoriteDrivers.length > 0 || driverCircle.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {[
                            ...driverCircle.map((m) => ({
                              driverId: m.driverId,
                              fullName: m.driverName,
                              tag: m.circleLabel,
                              fallbackRating: m.averageRating,
                            })),
                            ...favoriteDrivers
                              .filter((f) => !driverCircle.some((m) => m.driverId === f.driverId))
                              .map((f) => ({
                                driverId: f.driverId,
                                fullName: f.driverName,
                                tag: 'Favourite',
                                fallbackRating: f.averageRating,
                              })),
                          ]
                            .slice(0, 5)
                            .map((pick) => {
                              const live = verifiedDrivers.find((d) => d.driverId === pick.driverId);
                              const isOnline = live?.availabilityStatus === 'online';
                              const revs = publishedReviews.filter(
                                (r) => r.driverId === pick.driverId,
                              );
                              const summary = computeDriverRatingSummary(
                                revs,
                                live?.averageRating ?? pick.fallbackRating,
                              );
                              return (
                                <button
                                  key={pick.driverId}
                                  type="button"
                                  onClick={() =>
                                    setPreferredDriver({
                                      driverId: pick.driverId,
                                      fullName: pick.fullName,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 hover:border-[#12A89D] hover:bg-teal-50/40 transition-all duration-150 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ShieldCheck
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isOnline ? 'text-emerald-600' : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="font-semibold text-[#14243A]">{pick.fullName}</span>
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-amber-700">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                    {summary.averageRating.toFixed(1)}
                                  </span>
                                  <span className="text-[10px] text-slate-500">· {pick.tag}</span>
                                </button>
                              );
                            })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Save favourite drivers from completed trips or your Driver Circle for one-tap priority requests.
                        </p>
                      )}
                    </div>

                    {promoCampaigns.length > 0 ? (
                      <div className="p-3.5 rounded-xl bg-[#F6F2E9]/85 border border-[#C5A46D]/40 flex items-center gap-2.5 text-xs text-[#14243A]">
                        <Sparkles className="w-4 h-4 text-[#8C6A30] shrink-0" />
                        <span>
                          Active Hyderabad offers:{' '}
                          <span className="font-medium">
                            {promoCampaigns
                              .slice(0, 2)
                              .map((p) => `${p.code} (${p.discountPercent}% off up to ₹${p.maxDiscountInr})`)
                              .join(' · ')}
                          </span>
                        </span>
                      </div>
                    ) : null}

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      disabled={submittingBooking || vehicles.length === 0 || !estimate}
                    >
                      {submittingBooking ? 'Matching Verified Drivers...' : 'Confirm & Find Driver'}
                    </Button>
                  </form>
                </Card>

                {/* Right Column: Server Fare Estimate & Account Snapshot */}
                <div className="lg:col-span-5 space-y-6">
                  <Card>
                    <h2
                      style={{ fontFamily: 'var(--font-editorial)' }}
                      className="text-lg font-medium text-[#14243A]"
                    >
                      Fare Estimate Summary
                    </h2>
                    <p className="text-xs text-[#68778A] mt-0.5">
                      Calculated live from active Hyderabad fare rules
                    </p>

                    {estimating && !estimate ? (
                      <div className="mt-4">
                        <LoadingSkeleton rows={3} />
                      </div>
                    ) : estimate ? (
                      <div className="mt-4 space-y-2.5 text-sm">
                        <div className="flex justify-between text-slate-600">
                          <span>Base Package</span>
                          <span className="font-mono tabular-nums">
                            {formatInr(estimate.baseFareInr)}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Additional Hours</span>
                          <span className="font-mono tabular-nums">
                            {formatInr(estimate.extraHoursChargeInr)}
                          </span>
                        </div>
                        {estimate.nightSurchargeInr > 0 ? (
                          <div className="flex justify-between text-slate-600">
                            <span>Night Surcharge (10 PM – 6 AM)</span>
                            <span className="font-mono tabular-nums">
                              {formatInr(estimate.nightSurchargeInr)}
                            </span>
                          </div>
                        ) : null}
                        {(estimate.surgeSurchargeInr ?? 0) > 0 ? (
                          <div className="rounded-lg bg-[#F6F4EF] border border-[#C5A46D]/40 px-3 py-2 space-y-1">
                            <div className="flex justify-between text-[#8C6A30] font-medium">
                              <span>
                                Dynamic Surge ({estimate.surgeMultiplier?.toFixed(2)}×)
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatInr(estimate.surgeSurchargeInr ?? 0)}
                              </span>
                            </div>
                            {estimate.surgeReason ? (
                              <p className="text-[11px] text-[#68778A]">{estimate.surgeReason}</p>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="flex justify-between text-slate-600">
                          <span>Platform Service Fee</span>
                          <span className="font-mono tabular-nums">
                            {formatInr(estimate.platformFeeInr)}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Applicable GST</span>
                          <span className="font-mono tabular-nums">
                            {formatInr(estimate.gstInr)}
                          </span>
                        </div>
                        <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
                          <span className="font-semibold text-[#14243A]">Estimated Total</span>
                          <span className="text-xl font-bold text-[#14243A] font-mono tabular-nums">
                            {formatInr(estimate.totalEstimatedFareInr)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 pt-2 leading-relaxed">
                          {estimate.cancellationPolicyNote}
                        </p>
                      </div>
                    ) : null}
                  </Card>

                  <Card>
                    <div className="flex items-center justify-between mb-3">
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Recent Bookings
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab('bookings')}
                        className="text-xs font-semibold text-[#12A89D] hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>
                    {bookings.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No bookings created yet. Request your first personal driver using the form.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {bookings.slice(0, 3).map((b) => (
                          <div key={b.bookingId} className="py-3 flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium text-slate-900">
                                <span className="font-mono">{b.bookingReference}</span> · {b.bookingType.replace('_', ' ')}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[220px]">
                                {b.pickupAddress}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                                {formatInr(b.estimatedFare)}
                              </p>
                              <StatusLabel tone={statusTone(b.bookingStatus)} label={b.bookingStatus} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              </div>
              </div>
            ) : null}

            {tab === 'bookings' ? (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-bold text-[#14243A]">Booking History & Matching</h1>
                    <p className="text-sm text-slate-500">
                      Live GPS tracking, driver assignments, CSV invoice exports, and server-verified cancellations
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={bookings.length === 0}
                      onClick={() => {
                        downloadCustomerTripsAndInvoicesCsv(bookings, payments);
                        setBookingNotice(
                          `Exported ${bookings.length} trip summary & invoice record(s) as CSV.`,
                        );
                      }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </Button>
                    <Button size="sm" onClick={() => setTab('home')}>
                      New Booking
                    </Button>
                  </div>
                </div>

                {activeTrackableBooking ? (
                  <CustomerLiveTrackingPanel
                    booking={activeTrackableBooking}
                    driverLocation={liveDriverLocation}
                    nowMs={nowMs}
                    driverRating={activeDriverRating}
                    activeOtp={activeOtp}
                    generatingOtp={generatingOtp}
                    otpCopied={otpCopied}
                    onCopyOtp={(otp) => {
                      void navigator.clipboard?.writeText(otp);
                      setOtpCopied(true);
                      setTimeout(() => setOtpCopied(false), 2000);
                    }}
                    onRegenerateOtp={(b) => void handleRegenerateOtp(b)}
                    pushPerm={pushPerm}
                    onEnablePush={() => void handleEnableBrowserAlerts()}
                    onOpenTripShare={(b) => void handleOpenTripShare(b)}
                    onOpenSos={() => {
                      setSosSubmittedMsg(null);
                      setSosModalOpen(true);
                    }}
                    handoverChecklist={custHandoverChecklist}
                    onChangeHandoverChecklist={setCustHandoverChecklist}
                    handoverNotes={custHandoverNotes}
                    onChangeHandoverNotes={setCustHandoverNotes}
                    savingHandover={savingHandover}
                    onConfirmHandover={(b) => void handleConfirmCustomerHandover(b)}
                    compact
                  />
                ) : null}

                <RecurringBookingsCard
                  schedules={recurringBookings}
                  vehicles={vehicles}
                  favoriteDrivers={favoriteDrivers}
                  defaultAddress={customerProfile?.defaultAddress || ''}
                  onCreate={async (vehicle: CustomerVehicle, input: CreateRecurringBookingInput) => {
                    const created = await createRecurringBooking(uid, vehicle, input);
                    setRecurringBookings((prev) =>
                      [...prev, created].sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate)),
                    );
                    setBookingNotice(`Saved recurring schedule "${created.label}" starting ${created.nextRunDate}.`);
                  }}
                  onToggleStatus={async (schedule) => {
                    const nextStatus = schedule.status === 'active' ? 'paused' : 'active';
                    await updateRecurringBooking(schedule.scheduleId, { status: nextStatus });
                    setRecurringBookings((prev) =>
                      prev.map((s) =>
                        s.scheduleId === schedule.scheduleId ? { ...s, status: nextStatus } : s,
                      ),
                    );
                  }}
                  onBookNextSlot={async (schedule) => {
                    const vehicle = vehicles.find((v) => v.vehicleId === schedule.vehicleId);
                    if (!vehicle) {
                      throw new Error('The vehicle linked to this schedule was removed from your garage.');
                    }
                    const ruleForType =
                      pricingRules.find((r) => r.bookingType === schedule.bookingType && r.active) ??
                      activePricingRule;
                    const result = await createAndDispatchBooking(
                      uid,
                      vehicle,
                      {
                        vehicleId: vehicle.vehicleId,
                        bookingType: schedule.bookingType,
                        pickupAddress: schedule.pickupAddress,
                        pickupArea: schedule.pickupArea || 'Hyderabad',
                        destinationAddress: schedule.destinationAddress,
                        bookingDate: schedule.nextRunDate,
                        pickupTime: schedule.pickupTime,
                        estimatedDurationHours: schedule.estimatedDurationHours,
                        specialInstructions: schedule.specialInstructions,
                        ...(schedule.preferredDriverId
                          ? {
                              preferredDriverId: schedule.preferredDriverId,
                              preferredDriverName: schedule.preferredDriverName,
                            }
                          : {}),
                      },
                      serviceAreas,
                      ruleForType,
                    );
                    const nextRunDate = computeNextOccurrenceDate(
                      schedule.daysOfWeek,
                      schedule.nextRunDate,
                      false,
                    );
                    await updateRecurringBooking(schedule.scheduleId, {
                      nextRunDate,
                      lastBookedBookingId: result.booking.bookingId,
                      lastBookedAtMs: Date.now(),
                    });
                    setRecurringBookings((prev) =>
                      prev
                        .map((s) =>
                          s.scheduleId === schedule.scheduleId
                            ? {
                                ...s,
                                nextRunDate,
                                lastBookedBookingId: result.booking.bookingId,
                                lastBookedAtMs: Date.now(),
                              }
                            : s,
                        )
                        .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate)),
                    );
                    setBookingNotice(
                      `Dispatched ${result.booking.bookingReference} for ${schedule.label} (${schedule.nextRunDate}). Next slot updated to ${nextRunDate}.`,
                    );
                  }}
                  onDelete={async (scheduleId) => {
                    await deleteRecurringBooking(scheduleId);
                    setRecurringBookings((prev) => prev.filter((s) => s.scheduleId !== scheduleId));
                  }}
                />

                {bookings.length === 0 ? (
                  <EmptyState
                    icon={<CalendarClock className="w-5 h-5" />}
                    title="No bookings yet"
                    description="Create a booking request for your personal car to see live matching, driver assignment, and invoices here."
                    action={<Button onClick={() => setTab('home')}>Book a Driver</Button>}
                  />
                ) : (() => {
                  const activeStates = new Set([
                    'requested',
                    'matching',
                    'accepted',
                    'driver_arriving',
                    'arrived',
                    'in_progress',
                  ]);
                  const completedStates = new Set([
                    'completed',
                    'payment_pending',
                    'payment_completed',
                  ]);
                  const cancelledStates = new Set([
                    'cancelled',
                    'expired',
                    'rejected',
                    'refund_pending',
                    'refunded',
                  ]);
                  const q = bookingSearch.trim().toLowerCase();
                  const countActive = bookings.filter((b) => activeStates.has(b.bookingStatus)).length;
                  const countCompleted = bookings.filter((b) => completedStates.has(b.bookingStatus)).length;
                  const countCancelled = bookings.filter((b) => cancelledStates.has(b.bookingStatus)).length;
                  const filteredBookings = bookings.filter((b) => {
                    const matchesFilter =
                      bookingFilter === 'all' ||
                      (bookingFilter === 'active' && activeStates.has(b.bookingStatus)) ||
                      (bookingFilter === 'completed' && completedStates.has(b.bookingStatus)) ||
                      (bookingFilter === 'cancelled' && cancelledStates.has(b.bookingStatus));
                    const matchesQuery =
                      !q ||
                      b.bookingReference.toLowerCase().includes(q) ||
                      b.pickupAddress.toLowerCase().includes(q) ||
                      (b.destinationAddress ?? '').toLowerCase().includes(q) ||
                      (b.assignedDriverName ?? '').toLowerCase().includes(q) ||
                      b.vehicleSummary.toLowerCase().includes(q);
                    return matchesFilter && matchesQuery;
                  });
                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1 p-1 bg-[#F6F4EF] border border-[#14243A]/10 rounded-lg">
                          {(
                            [
                              ['all', `All (${bookings.length})`],
                              ['active', `Active (${countActive})`],
                              ['completed', `Completed (${countCompleted})`],
                              ['cancelled', `Cancelled (${countCancelled})`],
                            ] as ['all' | 'active' | 'completed' | 'cancelled', string][]
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setBookingFilter(key)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                                bookingFilter === key
                                  ? 'bg-white text-[#14243A] shadow-sm'
                                  : 'text-[#68778A] hover:text-[#172B43]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {bookingSearch.trim() ? (
                          <span className="text-xs text-[#68778A] tabular-nums">
                            {filteredBookings.length} match{filteredBookings.length === 1 ? '' : 'es'}
                          </span>
                        ) : null}
                      </div>
                      {filteredBookings.length === 0 ? (
                        <EmptyState
                          icon={<CalendarClock className="w-5 h-5" />}
                          title="No matching bookings"
                          description="Try another status filter or clear your search query."
                          action={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setBookingFilter('all');
                                setBookingSearch('');
                              }}
                            >
                              Show All Bookings
                            </Button>
                          }
                        />
                      ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredBookings.map((b) => {
                      const canRetry =
                        b.bookingStatus === 'requested' || b.bookingStatus === 'matching';
                      const canCancel =
                        b.bookingStatus === 'requested' ||
                        b.bookingStatus === 'matching' ||
                        b.bookingStatus === 'accepted';
                      const remainingSec = b.matchingExpiresAtMs
                        ? Math.max(0, Math.floor((b.matchingExpiresAtMs - nowMs) / 1000))
                        : null;

                      return (
                        <Card key={b.bookingId} className="flex flex-col justify-between gap-4">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-700">
                                {b.bookingReference}
                              </span>
                              <StatusLabel tone={statusTone(b.bookingStatus)} label={b.bookingStatus} />
                            </div>
                            <h3 className="text-base font-semibold text-slate-900 mt-2">
                              {b.vehicleSummary}
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {b.bookingDate} at {b.pickupTime} · {b.estimatedDurationHours} hrs ·{' '}
                              {b.bookingType.replace('_', ' ')}
                            </p>
                            <p className="text-sm text-slate-700 mt-3">{b.pickupAddress}</p>
                            {b.destinationAddress ? (
                              <p className="text-xs text-slate-500 mt-1">
                                Destination: {b.destinationAddress}
                              </p>
                            ) : null}
                            {b.assignedDriverName ? (
                              <p className="text-xs font-semibold text-[#12A89D] mt-2">
                                Assigned Chauffeur: {b.assignedDriverName}
                              </p>
                            ) : canRetry ? (
                              <div className="mt-2 space-y-1.5">
                                {b.bookingStatus === 'matching' && b.cancellationReason ? (
                                  <p className="text-xs rounded-lg bg-[#F6F4EF] border border-[#C5A46D]/40 text-[#14243A] px-2.5 py-1.5">
                                    Re-matching after driver release: {b.cancellationReason}
                                  </p>
                                ) : null}
                                <p className="text-xs text-amber-800 tabular-nums">
                                  {remainingSec !== null && remainingSec > 0
                                    ? `Searching online drivers (${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s left)`
                                    : 'Matching window elapsed — retry dispatch or mark expired'}
                                </p>
                              </div>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                            <span className="text-base font-bold font-mono tabular-nums text-[#14243A]">
                              {formatInr(b.finalFare ?? b.estimatedFare)}
                              {b.finalFare !== undefined ? (
                                <span className="text-[11px] font-sans font-normal text-slate-500 ml-1">
                                  Final{b.actualDurationMinutes ? ` · ${b.actualDurationMinutes}m` : ''}
                                </span>
                              ) : null}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void openBookingDetails(b)}
                              >
                                Details
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleRebook(b)}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Rebook
                              </Button>
                              {b.assignedDriverId && b.assignedDriverName ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    void handleToggleFavoriteDriver({
                                      driverId: b.assignedDriverId!,
                                      fullName: b.assignedDriverName!,
                                    })
                                  }
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${
                                      favoriteDrivers.some((f) => f.driverId === b.assignedDriverId)
                                        ? 'fill-rose-500 text-rose-500'
                                        : 'text-slate-500'
                                    }`}
                                  />
                                  {favoriteDrivers.some((f) => f.driverId === b.assignedDriverId)
                                    ? 'Saved'
                                    : 'Favourite'}
                                </Button>
                              ) : null}
                              {b.assignedDriverId &&
                              [
                                'completed',
                                'payment_pending',
                                'payment_completed',
                                'payment_failed',
                                'refund_pending',
                                'refunded',
                              ].includes(b.bookingStatus) ? (
                                (() => {
                                  const existingRev = customerReviews.find(
                                    (r) => r.bookingId === b.bookingId,
                                  );
                                  const existingTip = driverTips.find(
                                    (t) => t.bookingId === b.bookingId,
                                  );
                                  return (
                                    <>
                                      {existingRev ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                          Rated {existingRev.rating}/5
                                        </span>
                                      ) : (
                                        <Button
                                          variant="accent"
                                          size="sm"
                                          onClick={() => {
                                            setReviewTarget(b);
                                            setReviewRating(5);
                                            setReviewTags(['Punctual', 'Smooth Driving']);
                                            setReviewComment('');
                                          }}
                                        >
                                          <Star className="w-3.5 h-3.5" />
                                          Rate Driver
                                        </Button>
                                      )}
                                      {existingTip ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F6F4EF] border border-[#C5A46D]/45 text-[#8C6A30] text-xs font-semibold tabular-nums">
                                          <HeartHandshake className="w-3.5 h-3.5" />
                                          Tipped {formatInr(existingTip.amountInr)}
                                        </span>
                                      ) : (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          onClick={() => setTipTarget(b)}
                                        >
                                          <HeartHandshake className="w-3.5 h-3.5 text-[#8C6A30]" />
                                          Tip Driver
                                        </Button>
                                      )}
                                    </>
                                  );
                                })()
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSupportBooking(b);
                                  setSupportCategory('safety');
                                  setSupportSubject('');
                                  setSupportDescription('');
                                  setSupportModalOpen(true);
                                }}
                              >
                                <LifeBuoy className="w-3.5 h-3.5" />
                                Support
                              </Button>
                              {canRetry ? (
                                <Button
                                  variant="accent"
                                  size="sm"
                                  disabled={retryingBookingId === b.bookingId}
                                  onClick={() => void handleRetryMatching(b)}
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  {retryingBookingId === b.bookingId ? 'Matching...' : 'Retry Match'}
                                </Button>
                              ) : null}
                              {canRetry && remainingSec === 0 ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void handleExpireBooking(b)}
                                >
                                  Mark Expired
                                </Button>
                              ) : null}
                              {['requested', 'matching', 'accepted', 'driver_arriving'].includes(
                                b.bookingStatus,
                              ) ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => openRescheduleModal(b)}
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  Reschedule
                                </Button>
                              ) : null}
                              {canCancel ? (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void openCancelBookingModal(b)}
                                >
                                  Cancel
                                </Button>
                              ) : null}
                              {['completed', 'payment_pending', 'payment_failed'].includes(
                                b.bookingStatus,
                              ) && b.paymentStatus !== 'paid' ? (
                                <Button
                                  variant="accent"
                                  size="sm"
                                  disabled={payingBookingId === b.bookingId}
                                  onClick={() => void handlePayBooking(b)}
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  {payingBookingId === b.bookingId
                                    ? 'Processing...'
                                    : b.bookingStatus === 'payment_failed'
                                      ? 'Retry Payment'
                                      : 'Pay Now'}
                                </Button>
                              ) : null}
                              {['payment_completed', 'refund_pending', 'refunded'].includes(
                                b.bookingStatus,
                              ) ? (
                                <>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() =>
                                      setReceiptPreview({
                                        booking: b,
                                        payment: payments.find((p) => p.bookingId === b.bookingId),
                                      })
                                    }
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    Receipt
                                  </Button>
                                  {b.bookingStatus === 'payment_completed' &&
                                  !refunds.some((r) => r.bookingId === b.bookingId) ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        setRefundTarget(b);
                                        setRefundReason('');
                                      }}
                                    >
                                      Request Refund
                                    </Button>
                                  ) : null}
                                </>
                              ) : null}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                      )}
                    </div>
                  );
                })()}

                <div id="customer-payments-section" className="scroll-mt-20">
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Payments, Receipts & Refunds
                      </h2>
                      <p className="text-xs text-slate-500">
                        Verified Razorpay transactions, downloadable tax receipts, and refund statuses
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {payments.length} payment{payments.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {payments.length === 0 && refunds.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Completed trips paid via Razorpay (UPI, Card, NetBanking, Wallet) will appear here with downloadable receipts.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {payments.map((p) => {
                        const matchedBooking = bookings.find((b) => b.bookingId === p.bookingId);
                        const matchedRefund = refunds.find((r) => r.bookingId === p.bookingId);
                        return (
                          <div
                            key={p.paymentId}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-[#14243A]">
                                  {p.bookingReference}
                                </span>
                                <StatusLabel tone={statusTone(p.paymentStatus)} label={p.paymentStatus} />
                                {matchedRefund ? (
                                  <StatusLabel
                                    tone={statusTone(matchedRefund.status)}
                                    label={`refund ${matchedRefund.status}`}
                                  />
                                ) : null}
                              </div>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {p.receiptNumber ? `Receipt #${p.receiptNumber}` : `Order ${p.gatewayOrderId || p.paymentId}`}
                                {p.paymentMethod ? ` · ${p.paymentMethod.toUpperCase()}` : ''}
                                {p.gatewayPaymentId ? ` · ${p.gatewayPaymentId}` : ''}
                              </p>
                              {matchedRefund ? (
                                <p className="text-xs text-amber-800">
                                  Refund reason: {matchedRefund.reason}
                                  {matchedRefund.gatewayRefundId
                                    ? ` · Ref ${matchedRefund.gatewayRefundId}`
                                    : ''}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold text-sm tabular-nums text-[#14243A]">
                                {formatInr(p.amount)}
                              </span>
                              {matchedBooking && p.paymentStatus !== 'created' && p.paymentStatus !== 'failed' ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => downloadBookingReceiptHtml(matchedBooking, p)}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Receipt
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
                </div>
              </div>
            ) : null}

            {tab === 'vehicles' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-bold text-[#14243A]">Saved Vehicles</h1>
                    <p className="text-sm text-slate-500">
                      Add or update your cars so drivers match your exact transmission type
                    </p>
                  </div>
                  <Button onClick={openAddVehicleModal}>
                    <Plus className="w-4 h-4" />
                    Add Vehicle
                  </Button>
                </div>

                {vehicles.length === 0 ? (
                  <EmptyState
                    icon={<Car className="w-5 h-5" />}
                    title="No vehicles saved"
                    description="Register your Hyundai Creta, Maruti Swift, Honda City, or any personal car."
                    action={
                      <Button onClick={openAddVehicleModal}>
                        Add Your First Car
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {vehicles.map((v) => (
                      <Card key={v.vehicleId} className="overflow-hidden p-0">
                        <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                          {!sedanImgFailed ? (
                            <img
                              src="/src/assets/images/customer_sedan_hyderabad_1796970443997.jpg"
                              alt={`${v.brand} ${v.model}`}
                              referrerPolicy="no-referrer"
                              onError={() => setSedanImgFailed(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <Car className="w-10 h-10" />
                            </div>
                          )}
                        </div>
                        <div className="p-5">
                          <p className="text-xs text-slate-500 capitalize">
                            {v.vehicleType} · {v.transmissionType} · {v.fuelType}
                          </p>
                          <h3 className="text-base font-semibold text-slate-900 mt-1">
                            {v.brand} {v.model}
                            {v.nickname ? ` (${v.nickname})` : ''}
                          </h3>
                          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              {v.registrationNumber}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditVehicleModal(v)}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteVehicle(v.vehicleId)}
                              >
                                <Trash2 className="w-4 h-4 text-red-600" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {tab === 'circle' ? (
              <div className="space-y-6">
                {/* Vibrant Header Banner */}
                <div className="rounded-2xl bg-gradient-to-r from-[#14243A] via-[#1D324F] to-[#0E8B82] text-white p-5 sm:p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-teal-200 font-medium">
                        <ShieldCheck className="w-4 h-4 text-emerald-300" />
                        <span>Police & KYC Background Verified Chauffeurs · Hyderabad</span>
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold font-display">
                        My Driver Circle & Verified Chauffeurs
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-200 max-w-2xl">
                        Inspect verified background checks, explore interactive 5-star customer rating histograms, and dispatch trusted drivers directly.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setTab('home')}
                      className="shadow-xs"
                    >
                      New Booking
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/15">
                    <div>
                      <p className="text-[11px] text-slate-300">Verified Chauffeurs</p>
                      <p className="text-lg font-bold font-mono tabular-nums">
                        {verifiedDrivers.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-emerald-200">Online Right Now</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-emerald-300">
                        {verifiedDrivers.filter((d) => d.availabilityStatus === 'online').length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-300">My Circle</p>
                      <p className="text-lg font-bold font-mono tabular-nums">
                        {driverCircle.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-rose-200">Saved Favourites</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-rose-200">
                        {favoriteDrivers.length}
                      </p>
                    </div>
                  </div>
                </div>

                {/* My Driver Circle Section */}
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-[#12A89D]">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                          My Driver Circle ({driverCircle.length})
                        </h2>
                        <p className="text-xs text-slate-500">
                          Click Overview, Checks, or Ratings inside any card to inspect trust & feedback
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl">
                      {(['all', 'Family', 'Office', 'Airport', 'General'] as const).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setCircleFilter(tag)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer ${
                            circleFilter === tag
                              ? 'bg-[#14243A] text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tag === 'all' ? 'All Tags' : tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {driverCircle.filter((m) => circleFilter === 'all' || m.circleLabel === circleFilter)
                    .length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No chauffeurs in this circle tag yet. Add verified drivers from Favourites or the Hyderabad Directory below.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {driverCircle
                        .filter((m) => circleFilter === 'all' || m.circleLabel === circleFilter)
                        .map((member) => {
                          const live = verifiedDrivers.find((d) => d.driverId === member.driverId);
                          const revs = publishedReviews.filter((r) => r.driverId === member.driverId);
                          const cardData: DriverCardData = {
                            driverId: member.driverId,
                            fullName: member.driverName,
                            experienceYears: live?.experienceYears ?? member.experienceYears,
                            averageRating: live?.averageRating ?? member.averageRating,
                            totalTrips: live?.totalTrips ?? 0,
                            serviceAreas: live?.serviceAreas ?? member.serviceAreas,
                            transmissionCapabilities:
                              live?.transmissionCapabilities ?? member.transmissionCapabilities,
                            languages: live?.languages,
                            availabilityStatus: live?.availabilityStatus ?? 'offline',
                            circleLabel: member.circleLabel,
                            circleNotes: member.notes,
                            isFavorite: favoriteDrivers.some((f) => f.driverId === member.driverId),
                            inCircle: true,
                          };
                          return (
                            <DriverProfileCard
                              key={member.memberId}
                              driver={cardData}
                              reviews={revs}
                              onRequestDriver={handleRequestPreferredDriver}
                              onToggleFavorite={(drv) => void handleToggleFavoriteDriver(drv)}
                              onOpenCircleModal={(drv) => {
                                setCircleModalDriver({
                                  driverId: drv.driverId,
                                  fullName: drv.fullName,
                                  experienceYears: drv.experienceYears,
                                  averageRating: drv.averageRating,
                                  serviceAreas: drv.serviceAreas,
                                  transmissionCapabilities: drv.transmissionCapabilities,
                                });
                                setCircleModalLabel(member.circleLabel);
                                setCircleModalNotes(member.notes ?? '');
                              }}
                              onRemove={() =>
                                void handleRemoveCircleMember(member.driverId, member.driverName)
                              }
                              onInspectDriver={(drv, starFilter) => {
                                setDossierDriver(drv);
                                setDossierStarFilter(starFilter ?? 'all');
                              }}
                              onReportReview={(rev) => {
                                setReportTargetReview(rev);
                                setReportReviewReason('');
                              }}
                            />
                          );
                        })}
                    </div>
                  )}
                </Card>

                {/* Favourite Drivers Section */}
                <Card className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                      <Heart className="w-4 h-4 fill-rose-500" />
                    </div>
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Favourite Drivers ({favoriteDrivers.length})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Your saved chauffeurs with live Hyderabad availability & verified trust checks
                      </p>
                    </div>
                  </div>

                  {favoriteDrivers.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Tap Favourite on any completed trip in My Trips or in the Verified Chauffeur Directory below to save drivers here.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {favoriteDrivers.map((fav) => {
                        const live = verifiedDrivers.find((d) => d.driverId === fav.driverId);
                        const revs = publishedReviews.filter((r) => r.driverId === fav.driverId);
                        const circleMatch = driverCircle.find((m) => m.driverId === fav.driverId);
                        const cardData: DriverCardData = {
                          driverId: fav.driverId,
                          fullName: fav.driverName,
                          experienceYears: live?.experienceYears ?? fav.experienceYears,
                          averageRating: live?.averageRating ?? fav.averageRating,
                          totalTrips: live?.totalTrips ?? fav.totalTrips,
                          serviceAreas: live?.serviceAreas ?? fav.serviceAreas,
                          transmissionCapabilities:
                            live?.transmissionCapabilities ?? fav.transmissionCapabilities,
                          languages: live?.languages,
                          availabilityStatus: live?.availabilityStatus ?? 'offline',
                          circleLabel: circleMatch?.circleLabel,
                          circleNotes: circleMatch?.notes,
                          isFavorite: true,
                          inCircle: Boolean(circleMatch),
                        };
                        return (
                          <DriverProfileCard
                            key={fav.favoriteId}
                            driver={cardData}
                            reviews={revs}
                            onRequestDriver={handleRequestPreferredDriver}
                            onToggleFavorite={(drv) => void handleToggleFavoriteDriver(drv)}
                            onOpenCircleModal={(drv) => {
                              setCircleModalDriver({
                                driverId: drv.driverId,
                                fullName: drv.fullName,
                                experienceYears: drv.experienceYears,
                                averageRating: drv.averageRating,
                                serviceAreas: drv.serviceAreas,
                                transmissionCapabilities: drv.transmissionCapabilities,
                              });
                              setCircleModalLabel(circleMatch?.circleLabel ?? 'Family');
                              setCircleModalNotes(circleMatch?.notes ?? '');
                            }}
                            onInspectDriver={(drv, starFilter) => {
                              setDossierDriver(drv);
                              setDossierStarFilter(starFilter ?? 'all');
                            }}
                            onReportReview={(rev) => {
                              setReportTargetReview(rev);
                              setReportReviewReason('');
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </Card>

                {/* Verified Hyderabad Chauffeur Directory & Published Reviews */}
                <Card className="space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#12A89D]">
                        <Award className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                          Verified Hyderabad Chauffeur Directory ({verifiedDrivers.length})
                        </h2>
                        <p className="text-xs text-slate-500">
                          Filter by live availability or transmission, inspect background verification & 5-star breakdown
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={directorySearch}
                        onChange={(e) => setDirectorySearch(e.target.value)}
                        placeholder="Search name or zone (e.g. Gachibowli)..."
                        className="h-10 px-3.5 rounded-xl border border-slate-200 text-xs w-full sm:w-56 focus:outline-none focus:border-[#12A89D]"
                      />
                      <select
                        value={directorySort}
                        onChange={(e) =>
                          setDirectorySort(
                            e.target.value as
                              | 'online_first'
                              | 'top_rated'
                              | 'most_trips'
                              | 'experience',
                          )
                        }
                        aria-label="Sort chauffeurs"
                        className="h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
                      >
                        <option value="online_first">Sort: Online First</option>
                        <option value="top_rated">Sort: Top Rated</option>
                        <option value="most_trips">Sort: Most Trips</option>
                        <option value="experience">Sort: Experience</option>
                      </select>
                    </div>
                  </div>

                  {/* Interactive Directory Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                    <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
                      {(
                        [
                          ['all', 'All Verified'],
                          ['online', 'Online Now'],
                          ['automatic', 'Automatic Cars'],
                          ['manual', 'Manual Cars'],
                        ] as const
                      ).map(([filterKey, label]) => (
                        <button
                          key={filterKey}
                          type="button"
                          onClick={() => setDirectoryFilter(filterKey)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer ${
                            directoryFilter === filterKey
                              ? 'bg-[#14243A] text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {verifiedDrivers.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No verified drivers found yet. Approved chauffeurs appear here automatically.
                    </p>
                  ) : (
                    (() => {
                      const filteredDirectory = verifiedDrivers
                        .filter((d) => {
                          const q = directorySearch.trim().toLowerCase();
                          if (q) {
                            const matchesSearch =
                              d.fullName.toLowerCase().includes(q) ||
                              d.serviceAreas.some((a) => a.toLowerCase().includes(q));
                            if (!matchesSearch) return false;
                          }
                          if (directoryFilter === 'online' && d.availabilityStatus !== 'online') {
                            return false;
                          }
                          if (
                            directoryFilter === 'automatic' &&
                            !d.transmissionCapabilities.includes('automatic')
                          ) {
                            return false;
                          }
                          if (
                            directoryFilter === 'manual' &&
                            !d.transmissionCapabilities.includes('manual')
                          ) {
                            return false;
                          }
                          return true;
                        })
                        .sort((a, b) => {
                          const aRevs = publishedReviews.filter((r) => r.driverId === a.driverId);
                          const bRevs = publishedReviews.filter((r) => r.driverId === b.driverId);
                          const aRating = computeDriverRatingSummary(aRevs, a.averageRating).averageRating;
                          const bRating = computeDriverRatingSummary(bRevs, b.averageRating).averageRating;
                          if (directorySort === 'online_first') {
                            const rank = (s: DriverProfile['availabilityStatus']) =>
                              s === 'online' ? 0 : s === 'busy' ? 1 : 2;
                            const diff = rank(a.availabilityStatus) - rank(b.availabilityStatus);
                            if (diff !== 0) return diff;
                            return bRating - aRating;
                          }
                          if (directorySort === 'top_rated') {
                            return bRating - aRating || b.totalTrips - a.totalTrips;
                          }
                          if (directorySort === 'most_trips') {
                            return b.totalTrips - a.totalTrips;
                          }
                          return b.experienceYears - a.experienceYears;
                        });

                      if (filteredDirectory.length === 0) {
                        return (
                          <p className="text-sm text-slate-500">
                            No verified chauffeurs match your current search or filter.
                          </p>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {filteredDirectory.map((drv) => {
                            const drvRevs = publishedReviews.filter(
                              (r) => r.driverId === drv.driverId,
                            );
                            const isFav = favoriteDrivers.some((f) => f.driverId === drv.driverId);
                            const circleMatch = driverCircle.find(
                              (m) => m.driverId === drv.driverId,
                            );
                            const cardData: DriverCardData = {
                              driverId: drv.driverId,
                              fullName: drv.fullName,
                              experienceYears: drv.experienceYears,
                              averageRating: drv.averageRating,
                              totalTrips: drv.totalTrips,
                              serviceAreas: drv.serviceAreas,
                              transmissionCapabilities: drv.transmissionCapabilities,
                              languages: drv.languages,
                              availabilityStatus: drv.availabilityStatus,
                              circleLabel: circleMatch?.circleLabel,
                              circleNotes: circleMatch?.notes,
                              isFavorite: isFav,
                              inCircle: Boolean(circleMatch),
                            };

                            return (
                              <DriverProfileCard
                                key={drv.driverId}
                                driver={cardData}
                                reviews={drvRevs}
                                onRequestDriver={handleRequestPreferredDriver}
                                onToggleFavorite={(driverInfo) =>
                                  void handleToggleFavoriteDriver(driverInfo)
                                }
                                onOpenCircleModal={(driverInfo) => {
                                  setCircleModalDriver({
                                    driverId: driverInfo.driverId,
                                    fullName: driverInfo.fullName,
                                    experienceYears: driverInfo.experienceYears,
                                    averageRating: driverInfo.averageRating,
                                    serviceAreas: driverInfo.serviceAreas,
                                    transmissionCapabilities: driverInfo.transmissionCapabilities,
                                  });
                                  setCircleModalLabel(circleMatch?.circleLabel ?? 'Family');
                                  setCircleModalNotes(circleMatch?.notes ?? '');
                                }}
                                onInspectDriver={(driverInfo, starFilter) => {
                                  setDossierDriver(driverInfo);
                                  setDossierStarFilter(starFilter ?? 'all');
                                }}
                                onReportReview={(rev) => {
                                  setReportTargetReview(rev);
                                  setReportReviewReason('');
                                }}
                              />
                            );
                          })}
                        </div>
                      );
                    })()
                  )}
                </Card>
              </div>
            ) : null}

            {tab === 'profile' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <Card className="lg:col-span-7">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Customer Profile & Saved Addresses
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {privateContact?.email || firebaseUser?.email || 'Verified Account'}
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={signOut}>
                      Sign Out
                    </Button>
                  </div>

                  <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          required
                          type="text"
                          value={profName}
                          onChange={(e) => setProfName(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Mobile Number (+91)
                        </label>
                        <input
                          required
                          type="tel"
                          value={profPhone}
                          onChange={(e) => setProfPhone(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Default Hyderabad Pickup Address
                      </label>
                      <input
                        required
                        type="text"
                        value={profDefaultAddress}
                        onChange={(e) => setProfDefaultAddress(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-2">
                        Saved Pickup Addresses ({profSavedAddresses.length}/10)
                      </span>
                      <div className="flex gap-2 mb-2">
                        <input
                          type="text"
                          value={newSavedAddr}
                          onChange={(e) => setNewSavedAddr(e.target.value)}
                          placeholder="Add Jubilee Hills / Office / Airport pickup spot"
                          className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const cleaned = newSavedAddr.trim();
                            if (cleaned && !profSavedAddresses.includes(cleaned)) {
                              setProfSavedAddresses((prev) => [...prev, cleaned].slice(0, 10));
                              setNewSavedAddr('');
                            }
                          }}
                        >
                          Add
                        </Button>
                      </div>
                      <div className="space-y-1.5">
                        {profSavedAddresses.map((addr) => (
                          <div
                            key={addr}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                          >
                            <span className="truncate text-slate-700">{addr}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {profDefaultAddress !== addr ? (
                                <button
                                  type="button"
                                  onClick={() => setProfDefaultAddress(addr)}
                                  className="text-[#12A89D] font-medium hover:underline cursor-pointer"
                                >
                                  Set Default
                                </button>
                              ) : (
                                <span className="text-emerald-700 font-semibold">Default</span>
                              )}
                              {profSavedAddresses.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProfSavedAddresses((prev) =>
                                      prev.filter((item) => item !== addr),
                                    )
                                  }
                                  className="text-red-600 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {profileSavedMsg ? (
                      <p className="text-xs text-emerald-700 font-medium">{profileSavedMsg}</p>
                    ) : null}
                    <Button type="submit" disabled={savingProfile}>
                      {savingProfile ? 'Saving Profile...' : 'Save Customer Profile'}
                    </Button>
                  </form>
                </Card>

                <div className="lg:col-span-5 space-y-6">
                  <Card>
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                      Emergency Family Contact (SOS)
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Isolated in private contact records for safety sharing.
                    </p>
                    <form onSubmit={handleSaveEmergencyContact} className="mt-4 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Contact Name
                        </label>
                        <input
                          required
                          type="text"
                          value={emgName}
                          onChange={(e) => setEmgName(e.target.value)}
                          placeholder="Spouse or Family Member"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Contact Phone (+91)
                        </label>
                        <input
                          required
                          type="tel"
                          value={emgPhone}
                          onChange={(e) => setEmgPhone(e.target.value)}
                          placeholder="+91 98490 00000"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                        />
                      </div>
                      {contactSavedMsg ? (
                        <p className="text-xs text-emerald-700 font-medium">{contactSavedMsg}</p>
                      ) : null}
                      <Button type="submit" disabled={savingContact}>
                        {savingContact ? 'Saving...' : 'Save Emergency Contact'}
                      </Button>
                    </form>
                  </Card>

                  <NotificationCenterPanel
                    notifications={notifications}
                    onMarkRead={async (notificationId) => {
                      await markNotificationRead(notificationId);
                      setNotifications((prev) =>
                        prev.map((item) =>
                          item.notificationId === notificationId ? { ...item, read: true } : item,
                        ),
                      );
                    }}
                    onMarkAllRead={async (unreadIds) => {
                      await markAllNotificationsRead(unreadIds);
                      const idSet = new Set(unreadIds);
                      setNotifications((prev) =>
                        prev.map((item) =>
                          idSet.has(item.notificationId) ? { ...item, read: true } : item,
                        ),
                      );
                    }}
                    pushAction={
                      pushPerm === 'default' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleEnableBrowserAlerts()}
                        >
                          <Bell className="w-3.5 h-3.5" />
                          Enable Push Alerts
                        </Button>
                      ) : pushPerm === 'granted' ? (
                        <span className="text-xs font-medium text-[#12A89D]">Push Alerts Enabled</span>
                      ) : null
                    }
                  />

                  <Card>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Support & Safety Tickets
                      </h2>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSupportBooking(activeTrackableBooking);
                          setSupportCategory('safety');
                          setSupportSubject('');
                          setSupportDescription('');
                          setSupportModalOpen(true);
                        }}
                      >
                        <LifeBuoy className="w-3.5 h-3.5" />
                        New Ticket
                      </Button>
                    </div>
                    {supportTickets.length === 0 ? (
                      <p className="text-sm text-slate-500">No support tickets raised yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {supportTickets.slice(0, 5).map((t) => (
                          <div key={t.ticketId} className="py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-slate-900">{t.subject}</span>
                              <StatusLabel
                                tone={t.status === 'resolved' ? 'success' : 'warning'}
                                label={t.status.replace('_', ' ')}
                              />
                            </div>
                            {t.adminResolution ? (
                              <p className="text-xs text-teal-800">
                                Operations note: {t.adminResolution}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Add / Edit Vehicle Modal */}
      <Modal
        open={vehicleModalOpen}
        title={editingVehicleId ? 'Edit Personal Vehicle' : 'Add Personal Vehicle'}
        onClose={() => setVehicleModalOpen(false)}
      >
        <form onSubmit={handleSaveVehicle} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
              <input
                required
                type="text"
                value={vehBrand}
                onChange={(e) => setVehBrand(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Model</label>
              <input
                required
                type="text"
                value={vehModel}
                onChange={(e) => setVehModel(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Registration Number
              </label>
              <input
                required
                type="text"
                value={vehReg}
                onChange={(e) => setVehReg(e.target.value.toUpperCase())}
                placeholder="TS 09 EA 4321"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nickname (Optional)
              </label>
              <input
                type="text"
                value={vehNickname}
                onChange={(e) => setVehNickname(e.target.value)}
                placeholder="Family Car"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Body</label>
              <select
                value={vehType}
                onChange={(e) => setVehType(e.target.value as VehicleType)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="hatchback">Hatchback</option>
                <option value="sedan">Sedan</option>
                <option value="suv">SUV</option>
                <option value="mpv">MPV</option>
                <option value="luxury">Luxury</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gearbox</label>
              <select
                value={vehTrans}
                onChange={(e) => setVehTrans(e.target.value as TransmissionType)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="manual">Manual</option>
                <option value="automatic">Automatic</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fuel</label>
              <select
                value={vehFuel}
                onChange={(e) => setVehFuel(e.target.value as FuelType)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="petrol">Petrol</option>
                <option value="diesel">Diesel</option>
                <option value="cng">CNG</option>
                <option value="electric">Electric</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setVehicleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingVehicle}>
              {savingVehicle ? 'Saving...' : editingVehicleId ? 'Update Vehicle' : 'Save Vehicle'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Booking Details & Timeline Modal */}
      <Modal
        open={Boolean(detailBooking)}
        title={`Booking ${detailBooking?.bookingReference ?? ''}`}
        onClose={() => setDetailBooking(null)}
      >
        {detailLoading ? (
          <LoadingSkeleton rows={3} />
        ) : detailBooking ? (
          <div className="space-y-4 text-sm max-h-[75vh] overflow-y-auto pr-1">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <StatusLabel tone={statusTone(detailBooking.bookingStatus)} label={detailBooking.bookingStatus} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vehicle</span>
                <span className="font-medium text-slate-900">{detailBooking.vehicleSummary}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pickup</span>
                <span className="font-medium text-slate-900 text-right max-w-[240px]">
                  {detailBooking.pickupAddress}
                </span>
              </div>
              {detailBooking.assignedDriverName ? (
                <div className="flex justify-between">
                  <span className="text-slate-500">Assigned Driver</span>
                  <span className="font-semibold text-[#12A89D]">
                    {detailBooking.assignedDriverName}
                  </span>
                </div>
              ) : null}
              {detailBooking.cancellationFeeInr ? (
                <div className="flex justify-between">
                  <span className="text-slate-500">Cancellation Fee</span>
                  <span className="font-mono text-red-700">
                    {formatInr(detailBooking.cancellationFeeInr)}
                  </span>
                </div>
              ) : null}
              {detailBooking.rideSubtotalInr !== undefined ? (
                <div className="pt-2 mt-2 border-t border-slate-200 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Chauffeur Fare Subtotal</span>
                    <span className="font-mono">{formatInr(detailBooking.rideSubtotalInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Platform Dispatch Fee</span>
                    <span className="font-mono">{formatInr(detailBooking.platformFeeInr ?? 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">GST</span>
                    <span className="font-mono">{formatInr(detailBooking.gstInr ?? 0)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>Total {detailBooking.paymentStatus === 'paid' ? 'Paid' : 'Due'}</span>
                    <span className="font-mono">
                      {formatInr(detailBooking.finalFare ?? detailBooking.estimatedFare)}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Driver Dispatch Offers ({detailRequests.length})
              </p>
              {detailRequests.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No online verified drivers matched yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {detailRequests.map((reqItem) => (
                    <div
                      key={reqItem.requestId}
                      className="px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono text-slate-600">
                        Driver {reqItem.driverId.slice(0, 8)}
                        {reqItem.distanceKm !== undefined ? ` · ${reqItem.distanceKm} km away` : ''}
                      </span>
                      <StatusLabel
                        tone={
                          reqItem.requestStatus === 'accepted'
                            ? 'success'
                            : reqItem.requestStatus === 'rejected' || reqItem.requestStatus === 'expired'
                              ? 'danger'
                              : 'warning'
                        }
                        label={reqItem.requestStatus}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Audit Timeline ({detailEvents.length})
              </p>
              <div className="space-y-1.5">
                {detailEvents.map((evt) => (
                  <div
                    key={evt.eventId}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <p className="font-semibold text-slate-800">
                      {evt.fromStatus} → {evt.toStatus}{' '}
                      <span className="text-slate-400 font-normal">({evt.actorRole})</span>
                    </p>
                    {evt.note ? <p className="text-slate-600 mt-0.5">{evt.note}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Cancellation Fee Preview & Reason Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        title={`Cancel Booking ${cancelTarget?.bookingReference ?? ''}`}
        onClose={() => {
          setCancelTarget(null);
          setCancelPreview(null);
        }}
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <p className="font-semibold text-slate-900">
              Cancellation Fee:{' '}
              <span className="font-mono">
                {formatInr(cancelPreview?.cancellationFeeInr ?? 0)}
              </span>
            </p>
            <p className="text-slate-600 leading-relaxed">
              {cancelPreview?.policyNote ?? 'Checking cancellation policy...'}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cancellation Reason (Optional)
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Plans rescheduled"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setCancelTarget(null);
                setCancelPreview(null);
              }}
            >
              Keep Booking
            </Button>
            <Button type="submit" variant="danger" disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rescheduleTarget)}
        title={`Reschedule Booking ${rescheduleTarget?.bookingReference ?? ''}`}
        onClose={() => setRescheduleTarget(null)}
      >
        {(() => {
          const eligibility = rescheduleTarget
            ? evaluateRescheduleEligibility(rescheduleTarget)
            : { allowed: false, minutesUntilPickup: null };
          return (
            <form onSubmit={handleConfirmReschedule} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#F6F4EF] border border-[#14243A]/10 text-xs text-[#172B43] space-y-1">
                <p className="font-semibold text-[#14243A]">{rescheduleTarget?.vehicleSummary}</p>
                <p className="text-[#68778A]">
                  Current slot: {rescheduleTarget?.bookingDate} at {rescheduleTarget?.pickupTime}
                </p>
                <p className="text-[#68778A]">
                  Policy: Free rescheduling is available up to 2 hours before scheduled pickup.
                </p>
                {rescheduleTarget?.assignedDriverName ? (
                  <p className="text-[#12A89D] font-medium">
                    Assigned driver {rescheduleTarget.assignedDriverName} will be notified immediately.
                  </p>
                ) : null}
              </div>
              {!eligibility.allowed && eligibility.reason ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  {eligibility.reason}
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#14243A] mb-1">
                    New Pickup Date
                  </label>
                  <input
                    required
                    type="date"
                    disabled={!eligibility.allowed}
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#14243A]/15 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#14243A] mb-1">
                    New Pickup Time
                  </label>
                  <input
                    required
                    type="time"
                    disabled={!eligibility.allowed}
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#14243A]/15 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="secondary" onClick={() => setRescheduleTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={rescheduling || !eligibility.allowed}
                >
                  {rescheduling ? 'Saving...' : 'Confirm New Time'}
                </Button>
              </div>
            </form>
          );
        })()}
      </Modal>

      <Modal
        open={sosModalOpen}
        title="Emergency SOS & Safety Alert"
        onClose={() => setSosModalOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            For immediate physical danger or road emergencies in Hyderabad / Telangana, dial national emergency response <strong>112</strong> or Telangana Police immediately.
          </p>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <PhoneCall className="w-4 h-4 text-red-600" />
              <span>Emergency Helplines (India)</span>
            </div>
            <p className="text-xs text-slate-600">National Emergency: 112 · Police: 100 · Ambulance: 108</p>
            {privateContact?.emergencyContactName ? (
              <p className="text-xs text-slate-700 pt-1">
                Saved Family Contact: {privateContact.emergencyContactName} ({privateContact.emergencyContactPhone})
              </p>
            ) : null}
          </div>

          <form onSubmit={handleSubmitSosIncident} className="space-y-3 border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold text-[#14243A]">
              Log High-Priority Safety Incident to DriveMithra Operations
              {activeTrackableBooking ? ` (${activeTrackableBooking.bookingReference})` : ''}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Alert Type</label>
                <select
                  value={sosType}
                  onChange={(e) => setSosType(e.target.value as EmergencyIncidentType)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="sos">Immediate SOS</option>
                  <option value="safety_incident">Safety Concern</option>
                  <option value="breakdown">Vehicle Breakdown</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Severity</label>
                <select
                  value={sosSeverity}
                  onChange={(e) => setSosSeverity(e.target.value as EmergencySeverity)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Situation Summary (Optional device GPS captured if permitted)
              </label>
              <textarea
                rows={2}
                required
                value={sosDescription}
                onChange={(e) => setSosDescription(e.target.value)}
                placeholder="Describe location landmark or emergency details..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            {sosSubmittedMsg ? (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                {sosSubmittedMsg}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setSosModalOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="danger" disabled={submittingSos}>
                <ShieldAlert className="w-4 h-4" />
                {submittingSos ? 'Sending Alert...' : 'Send SOS Alert'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Family Trip Share Link Modal */}
      <Modal
        open={shareModalOpen}
        title="Share Trip Status with Family"
        onClose={() => setShareModalOpen(false)}
      >
        {shareLoading ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-slate-600 leading-relaxed">
              This signed, privacy-safe link lets your family view your booking reference, car model, assigned chauffeur name, and route without exposing phone numbers or account credentials. Valid for 24 hours.
            </p>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs break-all text-slate-700">
              {shareLinkUrl}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShareModalOpen(false)}>
                Close
              </Button>
              <Button
                variant="accent"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareLinkUrl);
                  setShareCopied(true);
                  setTimeout(() => setShareCopied(false), 2000);
                }}
              >
                <Copy className="w-4 h-4" />
                {shareCopied ? 'Link Copied' : 'Copy Share Link'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Customer Support Ticket Modal */}
      <Modal
        open={supportModalOpen}
        title="Contact DriveMithra Safety & Support"
        onClose={() => setSupportModalOpen(false)}
      >
        <form onSubmit={handleSubmitSupportTicket} className="space-y-4">
          {supportBooking ? (
            <p className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              Linked Booking: {supportBooking.bookingReference} · {supportBooking.vehicleSummary}
            </p>
          ) : null}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={supportCategory}
              onChange={(e) => setSupportCategory(e.target.value as SupportTicketCategory)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="safety">Safety / Incident Report</option>
              <option value="handover">Vehicle Handover Issue</option>
              <option value="fare">Fare / Duration Question</option>
              <option value="driver_conduct">Chauffeur Conduct</option>
              <option value="app_issue">App / Technical Issue</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
            <input
              required
              minLength={3}
              maxLength={120}
              type="text"
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
            <textarea
              required
              minLength={5}
              maxLength={600}
              rows={3}
              value={supportDescription}
              onChange={(e) => setSupportDescription(e.target.value)}
              placeholder="Share trip details or what assistance you need..."
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSupportModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingTicket}>
              {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Razorpay Setup Required Modal (when server keys are not configured) */}
      <Modal
        open={Boolean(razorpaySetupInfo)}
        title="Razorpay Gateway Configuration Required"
        onClose={() => setRazorpaySetupInfo(null)}
      >
        {razorpaySetupInfo ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1.5 leading-relaxed">
              <p className="font-semibold">Live Test Checkout Unavailable</p>
              <p>{razorpaySetupInfo.message}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <p className="font-semibold text-[#14243A]">
                Server-Calculated Fare Breakdown ({razorpaySetupInfo.booking.bookingReference})
              </p>
              <div className="flex justify-between">
                <span className="text-slate-600">Chauffeur Subtotal</span>
                <span className="font-mono">
                  {formatInr(razorpaySetupInfo.accounting.rideSubtotalInr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Platform Fee</span>
                <span className="font-mono">
                  {formatInr(razorpaySetupInfo.accounting.platformFeeInr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">GST</span>
                <span className="font-mono">{formatInr(razorpaySetupInfo.accounting.gstInr)}</span>
              </div>
              <div className="flex justify-between font-bold text-[#14243A] border-t border-slate-200 pt-1.5">
                <span>Payable Total</span>
                <span className="font-mono">{formatInr(razorpaySetupInfo.accounting.grossFareInr)}</span>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">Required Environment Secrets:</p>
              <p className="font-mono bg-slate-100 rounded-lg px-3 py-2">
                RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
              </p>
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setRazorpaySetupInfo(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Itemized Payment Receipt Modal */}
      <Modal
        open={Boolean(receiptPreview)}
        title={`Payment Receipt · ${receiptPreview?.booking.bookingReference ?? ''}`}
        onClose={() => setReceiptPreview(null)}
      >
        {receiptPreview ? (
          <div className="space-y-4 text-sm">
            {(() => {
              const b = receiptPreview.booking;
              const p = receiptPreview.payment;
              const total = p?.amount ?? b.finalFare ?? b.estimatedFare;
              const sub = p?.rideSubtotalInr ?? b.rideSubtotalInr ?? Math.round(total * 0.88);
              const fee = p?.platformFeeInr ?? b.platformFeeInr ?? Math.round(total * 0.07);
              const gst = p?.gstInr ?? b.gstInr ?? Math.max(0, total - sub - fee);
              const rcpt = p?.receiptNumber || b.receiptNumber || `SRT-RCPT-${b.bookingReference}`;
              return (
                <>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Receipt Number</span>
                      <span className="font-mono font-semibold text-[#14243A]">{rcpt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Gateway Payment ID</span>
                      <span className="font-mono text-slate-800">
                        {p?.gatewayPaymentId || b.razorpayPaymentId || 'Verified'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Method</span>
                      <span className="uppercase font-medium text-slate-800">
                        {p?.paymentMethod || 'Razorpay'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Vehicle & Chauffeur</span>
                      <span className="text-slate-800">
                        {b.vehicleSummary}
                        {b.assignedDriverName ? ` · ${b.assignedDriverName}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex justify-between text-slate-600">
                      <span>Chauffeur Service Subtotal</span>
                      <span className="font-mono tabular-nums">{formatInr(sub)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Platform Dispatch & Safety Fee</span>
                      <span className="font-mono tabular-nums">{formatInr(fee)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>GST (Tax)</span>
                      <span className="font-mono tabular-nums">{formatInr(gst)}</span>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm text-[#14243A]">
                      <span>Total Paid</span>
                      <span className="font-mono tabular-nums">{formatInr(total)}</span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setReceiptPreview(null)}>
                      Close
                    </Button>
                    <Button
                      variant="accent"
                      onClick={() => downloadBookingReceiptHtml(b, p)}
                    >
                      <Download className="w-4 h-4" />
                      Download Receipt
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : null}
      </Modal>

      {/* Request Refund Modal */}
      <Modal
        open={Boolean(refundTarget)}
        title={`Request Refund · ${refundTarget?.bookingReference ?? ''}`}
        onClose={() => setRefundTarget(null)}
      >
        {refundTarget ? (
          <form onSubmit={handleSubmitRefund} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-[#14243A]">
                Paid Amount: {formatInr(refundTarget.finalFare ?? refundTarget.estimatedFare)}
              </p>
              <p className="text-slate-600">
                Refund requests are reviewed by DriveMithra Finance Operations and processed back to your original Razorpay payment method.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reason for Refund
              </label>
              <textarea
                required
                minLength={5}
                maxLength={300}
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Describe duplicate charge, billing discrepancy, or trip issue..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={submittingRefund}>
                {submittingRefund ? 'Submitting...' : 'Submit Refund Request'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Digital Tip Modal (after trip completion or review) */}
      <TipChauffeurModal
        booking={tipTarget}
        onClose={() => setTipTarget(null)}
        onSubmit={async (booking, amountInr, note) => {
          const created = await submitDriverTip(
            booking,
            customerProfile?.fullName || userProfile?.fullName || 'DriveMithra Customer',
            amountInr,
            note,
          );
          setDriverTips((prev) => [created, ...prev.filter((t) => t.bookingId !== booking.bookingId)]);
          setBookingNotice(
            `Recorded ${formatInr(created.amountInr)} digital tip for ${created.driverName}. Thank you!`,
          );
        }}
      />

      {/* Rate & Review Chauffeur Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        title={`Rate Chauffeur · ${reviewTarget?.assignedDriverName ?? ''}`}
        onClose={() => setReviewTarget(null)}
      >
        {reviewTarget ? (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Trip <span className="font-mono font-semibold text-[#14243A]">{reviewTarget.bookingReference}</span> ·{' '}
              {reviewTarget.vehicleSummary}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">Star Rating</span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                      reviewRating >= star
                        ? 'bg-amber-50 border-amber-300 text-amber-500'
                        : 'bg-white border-slate-200 text-slate-300'
                    }`}
                  >
                    <Star className={`w-5 h-5 ${reviewRating >= star ? 'fill-amber-400' : ''}`} />
                  </button>
                ))}
                <span className="ml-2 text-sm font-mono font-bold text-[#14243A]">
                  {reviewRating}/5
                </span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Quick Highlights
              </span>
              <div className="flex flex-wrap gap-2">
                {['Punctual', 'Smooth Driving', 'Polite', 'Clean Route', 'Safe Night Drive'].map(
                  (tag) => {
                    const active = reviewTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setReviewTags((prev) =>
                            active ? prev.filter((t) => t !== tag) : [...prev, tag],
                          )
                        }
                        className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-[#14243A] text-white border-[#14243A]'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Review Comment
              </label>
              <textarea
                required
                minLength={3}
                maxLength={500}
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your feedback on driving comfort, punctuality, and handover care..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Save Driver to Circle Modal */}
      <Modal
        open={Boolean(circleModalDriver)}
        title={`Save to My Driver Circle · ${circleModalDriver?.fullName ?? ''}`}
        onClose={() => setCircleModalDriver(null)}
      >
        {circleModalDriver ? (
          <form onSubmit={handleSaveCircleMember} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Circle Tag
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['Family', 'Office', 'Airport', 'General'] as DriverCircleLabel[]).map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setCircleModalLabel(lbl)}
                    className={`h-10 rounded-xl text-xs font-semibold border cursor-pointer ${
                      circleModalLabel === lbl
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Personal Note (Optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={circleModalNotes}
                onChange={(e) => setCircleModalNotes(e.target.value)}
                placeholder="e.g. Knows Shamshabad terminal & Banjara Hills villa gates"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCircleModalDriver(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={savingCircleMember}>
                {savingCircleMember ? 'Saving...' : 'Save to Circle'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Report Review Modal */}
      <Modal
        open={Boolean(reportTargetReview)}
        title="Report Review for Moderation"
        onClose={() => setReportTargetReview(null)}
      >
        {reportTargetReview ? (
          <form onSubmit={handleSubmitReviewReport} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              “{reportTargetReview.comment}” — {reportTargetReview.customerName}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Reporting
              </label>
              <textarea
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={reportReviewReason}
                onChange={(e) => setReportReviewReason(e.target.value)}
                placeholder="Describe inaccurate claim, abusive language, or policy concern..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReportTargetReview(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={submittingReviewReport}>
                {submittingReviewReport ? 'Reporting...' : 'Submit Report'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Interactive Chauffeur Trust & Rating Dossier Modal */}
      <Modal
        open={Boolean(dossierDriver)}
        title={`Chauffeur Trust & Rating Dossier · ${dossierDriver?.fullName ?? ''}`}
        onClose={() => setDossierDriver(null)}
      >
        {dossierDriver ? (
          (() => {
            const drvRevs = publishedReviews.filter((r) => r.driverId === dossierDriver.driverId);
            const summary = computeDriverRatingSummary(drvRevs, dossierDriver.averageRating);
            const filteredRevs =
              dossierStarFilter === 'all'
                ? drvRevs
                : drvRevs.filter((r) => Math.round(r.rating) === dossierStarFilter);
            const maxBar = Math.max(
              1,
              summary.starsBreakdown[5],
              summary.starsBreakdown[4],
              summary.starsBreakdown[3],
              summary.starsBreakdown[2],
              summary.starsBreakdown[1],
            );

            return (
              <div className="space-y-4 text-sm animate-card-reveal">
                {/* Summary Banner */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-[#14243A] via-[#1D324F] to-[#0E8B82] text-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold font-display">{dossierDriver.fullName}</h3>
                      <p className="text-xs text-slate-200 tabular-nums">
                        {dossierDriver.experienceYears} yrs exp · {dossierDriver.totalTrips} trips ·{' '}
                        {dossierDriver.transmissionCapabilities.join(' / ')}
                      </p>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-white/15 border border-white/20 text-right">
                      <p className="text-lg font-bold font-mono tabular-nums text-amber-300 flex items-center gap-1">
                        <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
                        {summary.averageRating.toFixed(1)}
                      </p>
                      <p className="text-[11px] text-slate-200 tabular-nums">
                        {summary.publishedCount} verified reviews
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 text-xs font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                      Police & Background Verified
                    </span>
                    <span className="text-xs text-teal-100">
                      Zones: {dossierDriver.serviceAreas.slice(0, 4).join(', ')}
                    </span>
                  </div>
                </div>

                {/* Background Verification Pillars */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                    <p className="font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      Police Clearance
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">PCC screened & approved</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-[#14243A]">
                    <p className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                      Aadhaar & PAN KYC
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">Identity & address cleared</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[#14243A]">
                    <p className="font-semibold flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#12A89D]" />
                      Commercial DL
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {dossierDriver.transmissionCapabilities.join(' & ')} certified
                    </p>
                  </div>
                </div>

                {/* Interactive Star Breakdown Filter */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14243A]">
                      Rating Distribution (Click bar to filter reviews)
                    </span>
                    {dossierStarFilter !== 'all' ? (
                      <button
                        type="button"
                        onClick={() => setDossierStarFilter('all')}
                        className="text-xs font-semibold text-[#12A89D] hover:underline cursor-pointer"
                      >
                        Show All Stars
                      </button>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    {([5, 4, 3, 2, 1] as const).map((star) => {
                      const count = summary.starsBreakdown[star];
                      const barPct =
                        summary.publishedCount > 0 ? Math.round((count / maxBar) * 100) : 0;
                      const active = dossierStarFilter === star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            setDossierStarFilter((prev) => (prev === star ? 'all' : star))
                          }
                          className={`w-full flex items-center gap-2 px-2 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                            active ? 'bg-amber-100/80 ring-1 ring-amber-300' : 'hover:bg-white'
                          }`}
                        >
                          <span className="w-8 font-mono font-semibold text-slate-700 text-left tabular-nums">
                            {star}★
                          </span>
                          <div className="flex-1 h-2.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-bar-grow"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span className="w-10 text-right font-mono text-slate-600 tabular-nums">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Filtered Customer Reviews */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {filteredRevs.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {dossierStarFilter === 'all'
                        ? 'No written customer reviews published yet for this chauffeur.'
                        : `No ${dossierStarFilter}-star reviews yet.`}
                    </p>
                  ) : (
                    filteredRevs.map((rev) => (
                      <div
                        key={rev.reviewId}
                        className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#14243A]">
                            {rev.customerName} ·{' '}
                            <span className="text-amber-700 font-mono">{rev.rating}★</span>
                          </span>
                          {!rev.reported ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReportTargetReview(rev);
                                setReportReviewReason('');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-red-700 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              Report
                            </button>
                          ) : (
                            <span className="text-[11px] text-amber-700 font-medium">Flagged</span>
                          )}
                        </div>
                        <p className="text-slate-700 leading-relaxed">{rev.comment}</p>
                        {rev.tags.length > 0 ? (
                          <p className="text-[11px] text-[#12A89D] font-medium">
                            {rev.tags.join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button variant="secondary" onClick={() => setDossierDriver(null)}>
                    Close
                  </Button>
                  <Button
                    variant="accent"
                    onClick={() => {
                      handleRequestPreferredDriver(
                        dossierDriver.driverId,
                        dossierDriver.fullName,
                      );
                      setDossierDriver(null);
                    }}
                  >
                    Request {dossierDriver.fullName}
                  </Button>
                </div>
              </div>
            );
          })()
        ) : null}
      </Modal>
    </WorkspaceShell>
  );
}
