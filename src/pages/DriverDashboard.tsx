import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Flag,
  Home,
  IndianRupee,
  KeyRound,
  LifeBuoy,
  MapPin,
  Navigation,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  acceptBookingRequest,
  checkDriverEligibilityFromServer,
  completeTripWithServerFare,
  createEmergencyIncident,
  createSupportTicket,
  deleteDriverDocument,
  driverReleaseAcceptedBooking,
  expireDriverRequest,
  fetchDriverPrivateInfo,
  fetchDriverProfile,
  fetchEtaFromServer,
  getDriverDocumentDownloadUrl,
  listDriverDocuments,
  listDriverEarnings,
  listDriverOwnReviews,
  listDriverPayments,
  listDriverPayouts,
  listDriverReceivedTips,
  listPricingRules,
  listUserNotifications,
  listUserSupportTickets,
  markAllNotificationsRead,
  markDriverArrived,
  markDriverEnRoute,
  markNotificationRead,
  publishDriverLocationUpdate,
  rejectBookingRequest,
  reportDriverReview,
  requestDriverPayout,
  stopDriverLocationSharing,
  submitDriverForVerification,
  subscribeDriverAssignedBookings,
  subscribeDriverBookingRequests,
  subscribeUserNotifications,
  syncBookingLiveEta,
  updateDriverAvailability,
  updateDriverDetails,
  updateDriverServiceProfile,
  uploadDriverDocument,
  verifyOtpAndStartTrip,
} from '../services/firestore';
import { computeDriverRatingSummary } from '../../server/services/reportingService';
import {
  captureSingleDeviceFix,
  getBrowserNotificationPermission,
  queryGeolocationPermission,
  requestBrowserNotificationPermission,
  requestScreenWakeLock,
  shouldPublishLocationUpdate,
  showBrowserPushNotification,
  startDriverGpsWatch,
  type DeviceGpsFix,
  type GpsPermissionState,
} from '../services/geolocation';
import { PWAInstallButton } from '../components/pwa/PWAControls';
import { LiveTripMap } from '../components/maps/LiveTripMap';
import { DriverScorecardPanel } from '../components/driver/DriverScorecardPanel';
import { DriverTipsCard } from '../components/driver/DriverTipsCard';
import { NotificationCenterPanel } from '../components/notifications/NotificationCenterPanel';
import { TripQuickMessages } from '../components/trip/TripQuickMessages';
import type {
  BookingRecord,
  BookingRequestRecord,
  DriverDocumentRecord,
  DriverDocumentType,
  DriverEarningRecord,
  DriverPrivateInfo,
  DriverProfile,
  DriverTipRecord,
  EmergencyIncidentType,
  EmergencySeverity,
  NotificationRecord,
  PaymentRecord,
  PayoutMethod,
  PayoutRecord,
  PortalWorkspaceId,
  PricingRule,
  ReviewRecord,
  SupportTicketCategory,
  SupportTicketRecord,
  TransmissionType,
  VehicleHandoverChecklist,
} from '../types/domain';
import { formatInr } from '../utils/validation';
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

type DriverTab = 'home' | 'documents' | 'earnings' | 'profile';
type DriverNavId = DriverTab | 'requests';

const HYDERABAD_ZONES = [
  'Banjara Hills',
  'Jubilee Hills',
  'HITEC City',
  'Gachibowli',
  'Madhapur',
  'Kondapur',
  'Secunderabad',
  'Begumpet',
  'Shamshabad Airport',
];

const DRIVER_LANGUAGES = ['English', 'Telugu', 'Hindi', 'Urdu'];

const DOCUMENT_TYPE_LABELS: Record<DriverDocumentType, string> = {
  driving_licence: 'Driving Licence',
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  police_clearance: 'Police Clearance Certificate',
  profile_photo: 'Profile Photograph',
};

export function DriverDashboard() {
  const { firebaseUser, isAdmin, allowedWorkspaces, setActivePortal, signOut } = useAuth();
  const uid = firebaseUser?.uid ?? '';

  const [tab, setTab] = useState<DriverTab>('home');
  const [activeNav, setActiveNav] = useState<DriverNavId>('home');
  const [driverSearch, setDriverSearch] = useState('');
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'pending' | 'processed' | 'rejected'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<DriverPrivateInfo | null>(null);
  const [documents, setDocuments] = useState<DriverDocumentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<BookingRequestRecord[]>([]);
  const [assignedBookings, setAssignedBookings] = useState<BookingRecord[]>([]);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<BookingRecord | null>(null);
  const [releaseReason, setReleaseReason] = useState('');
  const [releasing, setReleasing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [eligibility, setEligibility] = useState<{
    canGoOnline: boolean;
    canAcceptBookings: boolean;
    reason?: string;
  } | null>(null);

  const [toggling, setToggling] = useState(false);
  const [savingAreas, setSavingAreas] = useState(false);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);

  // Document Upload Form
  const [docType, setDocType] = useState<DriverDocumentType>('driving_licence');
  const [docNumber, setDocNumber] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Document Preview Modal
  const [previewDoc, setPreviewDoc] = useState<DriverDocumentRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Profile Edit State
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editExp, setEditExp] = useState('1');
  const [editLicence, setEditLicence] = useState('');
  const [editLicenceExpiry, setEditLicenceExpiry] = useState('');
  const [editAadhaar4, setEditAadhaar4] = useState('');
  const [editLanguages, setEditLanguages] = useState<string[]>([]);
  const [editTransmissions, setEditTransmissions] = useState<TransmissionType[]>(['manual']);
  const [savingProfile, setSavingProfile] = useState(false);

  // Phase 4: Real-Time Device GPS & Browser Push Alerts
  const [gpsPermission, setGpsPermission] = useState<GpsPermissionState>('prompt');
  const [gpsSharingActive, setGpsSharingActive] = useState(false);
  const [liveFix, setLiveFix] = useState<DeviceGpsFix | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [updatingTripStatus, setUpdatingTripStatus] = useState(false);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission(),
  );

  // Phase 5: Pickup OTP Verification, Handover Checklist, Completion, SOS & Support
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [handoverChecklists, setHandoverChecklists] = useState<
    Record<string, VehicleHandoverChecklist>
  >({});
  const [handoverNotesMap, setHandoverNotesMap] = useState<Record<string, string>>({});
  const [verifyingOtpBookingId, setVerifyingOtpBookingId] = useState<string | null>(null);
  const [completingBookingId, setCompletingBookingId] = useState<string | null>(null);

  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosBooking, setSosBooking] = useState<BookingRecord | null>(null);
  const [sosType, setSosType] = useState<EmergencyIncidentType>('sos');
  const [sosSeverity, setSosSeverity] = useState<EmergencySeverity>('high');
  const [sosDesc, setSosDesc] = useState('');
  const [submittingSos, setSubmittingSos] = useState(false);

  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<SupportTicketCategory>('handover');
  const [ticketBookingId, setTicketBookingId] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Phase 6: Earnings Ledger, Customer Payment Status & Payout Requests
  const [earnings, setEarnings] = useState<DriverEarningRecord[]>([]);
  const [driverPayments, setDriverPayments] = useState<PaymentRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [receivedTips, setReceivedTips] = useState<DriverTipRecord[]>([]);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('upi');
  const [payoutAccountHint, setPayoutAccountHint] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  // Phase 7: Driver Reviews & Report Flow
  const [ownReviews, setOwnReviews] = useState<ReviewRecord[]>([]);
  const [reportTargetReview, setReportTargetReview] = useState<ReviewRecord | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const gpsWatchStopRef = useRef<(() => void) | null>(null);
  const lastPublishedFixRef = useRef<DeviceGpsFix | null>(null);
  const lastPublishedTimeRef = useRef<number>(0);
  const lastEtaSyncTimeRef = useRef<number>(0);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationsBootstrappedRef = useRef<boolean>(false);

  const loadDriver = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [
        drv,
        priv,
        docs,
        notifs,
        rules,
        tickets,
        earnList,
        payList,
        payoutList,
        revList,
        tipsList,
      ] = await Promise.all([
        fetchDriverProfile(uid),
        fetchDriverPrivateInfo(uid),
        listDriverDocuments(uid),
        listUserNotifications(uid),
        listPricingRules(),
        listUserSupportTickets(uid),
        listDriverEarnings(uid),
        listDriverPayments(uid),
        listDriverPayouts(uid),
        listDriverOwnReviews(uid),
        listDriverReceivedTips(uid).catch(() => []),
      ]);
      setDriver(drv);
      setPrivateInfo(priv);
      setDocuments(docs);
      setNotifications(notifs);
      setPricingRules(rules);
      setSupportTickets(tickets);
      setEarnings(earnList);
      setDriverPayments(payList);
      setPayouts(payoutList);
      setOwnReviews(revList);
      setReceivedTips(tipsList);
      if (drv) {
        setSelectedAreas(drv.serviceAreas);
        setEditName(drv.fullName);
        setEditExp(String(drv.experienceYears));
        setEditLanguages(drv.languages);
        setEditTransmissions(drv.transmissionCapabilities);
        const serverEligibility = await checkDriverEligibilityFromServer(
          drv.verificationStatus,
          drv.availabilityStatus,
        );
        setEligibility(serverEligibility);
      }
      if (priv) {
        setEditPhone(priv.phoneNumber);
        setEditLicence(priv.licenceNumber);
        setEditLicenceExpiry(priv.licenceExpiry);
        setEditAadhaar4(priv.aadhaarLast4);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver profile.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadDriver();
  }, [loadDriver]);

  // Real-time dispatch requests, assigned bookings, and live notifications
  useEffect(() => {
    if (!uid) return;
    const unsubReqs = subscribeDriverBookingRequests(
      uid,
      (reqs) => {
        setIncomingRequests(reqs);
      },
      (err) => setError(err.message),
    );
    const unsubAssigned = subscribeDriverAssignedBookings(
      uid,
      (bkgs) => {
        setAssignedBookings(bkgs);
      },
      (err) => setError(err.message),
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
      unsubReqs();
      unsubAssigned();
      unsubNotifs();
    };
  }, [uid]);

  useEffect(() => {
    void queryGeolocationPermission().then(setGpsPermission);
  }, []);

  const pendingRequests = useMemo(
    () => incomingRequests.filter((r) => r.requestStatus === 'pending'),
    [incomingRequests],
  );

  const activeAssignedBookings = useMemo(
    () =>
      assignedBookings.filter((b) =>
        ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(b.bookingStatus),
      ),
    [assignedBookings],
  );

  const hasInProgressBooking = useMemo(
    () => activeAssignedBookings.some((b) => b.bookingStatus === 'in_progress'),
    [activeAssignedBookings],
  );

  useEffect(() => {
    if (pendingRequests.length === 0 && !hasInProgressBooking) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pendingRequests.length, hasInProgressBooking]);

  const primaryActiveBooking = activeAssignedBookings[0] ?? null;

  const stopLiveGpsTracking = useCallback(
    async (disableFirestore = true) => {
      if (gpsWatchStopRef.current) {
        gpsWatchStopRef.current();
        gpsWatchStopRef.current = null;
      }
      setGpsSharingActive(false);
      if (disableFirestore && uid) {
        await stopDriverLocationSharing(uid);
      }
    },
    [uid],
  );

  // Stop live GPS watch & sharing automatically if booking finishes, cancels, releases, or component unmounts
  useEffect(() => {
    if (!primaryActiveBooking && gpsSharingActive) {
      void stopLiveGpsTracking(true);
    }
  }, [primaryActiveBooking, gpsSharingActive, stopLiveGpsTracking]);

  useEffect(() => {
    return () => {
      if (gpsWatchStopRef.current) {
        gpsWatchStopRef.current();
        gpsWatchStopRef.current = null;
      }
      if (uid) {
        void stopDriverLocationSharing(uid);
      }
    };
  }, [uid]);

  // Keep driver phone screen awake during live GPS sharing on mobile devices
  useEffect(() => {
    if (!gpsSharingActive) return;
    let releaseWakeLock: (() => Promise<void>) | null = null;
    let cancelled = false;
    void requestScreenWakeLock().then((release) => {
      if (cancelled) {
        void release();
      } else {
        releaseWakeLock = release;
      }
    });
    return () => {
      cancelled = true;
      if (releaseWakeLock) {
        void releaseWakeLock();
      }
    };
  }, [gpsSharingActive]);

  const startLiveGpsTracking = useCallback(
    (booking: BookingRecord, transitionEnRoute: boolean) => {
      if (!driver || !uid) return;
      if (driver.verificationStatus !== 'verified') {
        setGpsError('Only verified drivers can broadcast live trip GPS.');
        return;
      }

      if (gpsWatchStopRef.current) {
        gpsWatchStopRef.current();
        gpsWatchStopRef.current = null;
      }

      setGpsError(null);
      setGpsSharingActive(true);
      let firstFixHandled = false;

      const stop = startDriverGpsWatch({
        onFix: (fix) => {
          setLiveFix(fix);
          setGpsPermission('granted');
          setGpsError(null);

          const shouldPublish = shouldPublishLocationUpdate(
            lastPublishedFixRef.current,
            fix,
            lastPublishedTimeRef.current,
          );

          if (!firstFixHandled || shouldPublish) {
            firstFixHandled = true;
            lastPublishedFixRef.current = fix;
            lastPublishedTimeRef.current = fix.timestampMs;

            void publishDriverLocationUpdate(uid, fix, booking.bookingId);

            if (transitionEnRoute && booking.bookingStatus === 'accepted') {
              transitionEnRoute = false;
              void markDriverEnRoute(driver, booking, {
                latitude: fix.latitude,
                longitude: fix.longitude,
              }).catch((err) => {
                setError(
                  err instanceof Error ? err.message : 'Unable to mark status as driver arriving.',
                );
              });
            } else if (
              typeof booking.pickupLat === 'number' &&
              typeof booking.pickupLng === 'number' &&
              booking.bookingStatus === 'driver_arriving' &&
              Date.now() - lastEtaSyncTimeRef.current >= 20000
            ) {
              lastEtaSyncTimeRef.current = Date.now();
              void fetchEtaFromServer({
                driverLat: fix.latitude,
                driverLng: fix.longitude,
                targetLat: booking.pickupLat,
                targetLng: booking.pickupLng,
              }).then((eta) => {
                if (eta) {
                  void syncBookingLiveEta(
                    booking.bookingId,
                    eta.etaMinutes,
                    eta.roadDistanceKm,
                  );
                }
              });
            }
          }
        },
        onError: (msg, permissionDenied) => {
          setGpsError(msg);
          if (permissionDenied) {
            setGpsPermission('denied');
            void stopLiveGpsTracking(true);
          }
        },
      });

      gpsWatchStopRef.current = stop;
    },
    [driver, uid, stopLiveGpsTracking],
  );

  const handleMarkArrived = async (booking: BookingRecord) => {
    if (!driver) return;
    setUpdatingTripStatus(true);
    setError(null);
    try {
      await markDriverArrived(driver, booking);
      setNotice(`Marked Arrived for ${booking.bookingReference}. Ask the customer for their 4-digit Pickup OTP.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update arrival status.');
    } finally {
      setUpdatingTripStatus(false);
    }
  };

  const getChecklistForBooking = (bookingId: string): VehicleHandoverChecklist =>
    handoverChecklists[bookingId] ?? {
      exteriorWalkaroundOk: false,
      fuelLevelChecked: false,
      keysAndDocsVerified: false,
    };

  const toggleChecklistField = (
    bookingId: string,
    field: keyof VehicleHandoverChecklist,
  ) => {
    const prev = getChecklistForBooking(bookingId);
    setHandoverChecklists((curr) => ({
      ...curr,
      [bookingId]: { ...prev, [field]: !prev[field] },
    }));
  };

  const handleVerifyOtpAndStart = async (booking: BookingRecord) => {
    if (!driver) return;
    const entered = (otpInputs[booking.bookingId] ?? '').trim();
    const checklist = getChecklistForBooking(booking.bookingId);
    const notes = handoverNotesMap[booking.bookingId] ?? '';
    setVerifyingOtpBookingId(booking.bookingId);
    setError(null);
    setNotice(null);
    try {
      await verifyOtpAndStartTrip(driver, booking, entered, checklist, notes);
      setOtpInputs((curr) => ({ ...curr, [booking.bookingId]: '' }));
      setNotice(`OTP verified & handover confirmed! Trip ${booking.bookingReference} is now in progress.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify Pickup OTP and start trip.');
    } finally {
      setVerifyingOtpBookingId(null);
    }
  };

  const handleCompleteTrip = async (booking: BookingRecord) => {
    if (!driver) return;
    setCompletingBookingId(booking.bookingId);
    setError(null);
    setNotice(null);
    try {
      const rule = pricingRules.find((r) => r.bookingType === booking.bookingType);
      const summary = await completeTripWithServerFare(driver, booking, rule);
      await stopLiveGpsTracking(false);
      setDriver((prev) =>
        prev
          ? {
              ...prev,
              availabilityStatus: 'online',
              totalTrips: (prev.totalTrips ?? 0) + 1,
            }
          : prev,
      );
      const nextEligibility = await checkDriverEligibilityFromServer(
        driver.verificationStatus,
        'online',
      );
      setEligibility(nextEligibility);
      setNotice(
        `Trip ${booking.bookingReference} completed (${summary.actualDurationMinutes} mins · ${summary.billableHours}h billable). Final fare ${formatInr(summary.finalFareInr)} · Est. net payout ${formatInr(summary.driverNetEarningsInr)}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete trip right now.');
    } finally {
      setCompletingBookingId(null);
    }
  };

  const handleTriggerDriverSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driver) return;
    setSubmittingSos(true);
    setError(null);
    try {
      const gpsFix = liveFix ?? (await captureSingleDeviceFix(4000));
      await createEmergencyIncident({
        booking: sosBooking ?? primaryActiveBooking,
        reporterUid: uid,
        reporterName: driver.fullName,
        reporterRole: 'driver',
        incidentType: sosType,
        severity: sosSeverity,
        description: sosDesc,
        ...(gpsFix ? { latitude: gpsFix.latitude, longitude: gpsFix.longitude } : {}),
      });
      setSosModalOpen(false);
      setSosDesc('');
      setSosBooking(null);
      setNotice('Safety / SOS incident logged with DriveMithra Operations. Call 112 immediately for urgent emergencies.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log safety incident.');
    } finally {
      setSubmittingSos(false);
    }
  };

  const handleSubmitDriverTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driver) return;
    setSubmittingTicket(true);
    setError(null);
    try {
      const chosenBooking = assignedBookings.find((b) => b.bookingId === ticketBookingId) ?? null;
      const created = await createSupportTicket({
        userId: uid,
        userName: driver.fullName,
        userRole: 'driver',
        booking: chosenBooking,
        category: ticketCategory,
        subject: ticketSubject,
        description: ticketDesc,
      });
      setSupportTickets((prev) => [created, ...prev]);
      setTicketModalOpen(false);
      setTicketSubject('');
      setTicketDesc('');
      setTicketBookingId('');
      setNotice(`Support ticket ${created.ticketId} submitted to DriveMithra Operations.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit support ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleEnableBrowserAlerts = async () => {
    const result = await requestBrowserNotificationPermission();
    setPushPerm(result);
    if (result === 'granted') {
      setNotice('Browser alerts enabled for new booking offers and customer updates.');
    }
  };

  const handleAcceptRequest = async (reqItem: BookingRequestRecord) => {
    if (!driver) return;
    setRespondingRequestId(reqItem.requestId);
    setError(null);
    setNotice(null);
    try {
      await acceptBookingRequest(driver, reqItem);
      const nextEligibility = await checkDriverEligibilityFromServer(
        driver.verificationStatus,
        'busy',
      );
      setEligibility(nextEligibility);
      setDriver((prev) => (prev ? { ...prev, availabilityStatus: 'busy' } : prev));
      setNotice(
        `Booking ${reqItem.bookingReference} assigned to you! Pickup at ${reqItem.pickupAddress}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept booking request.');
    } finally {
      setRespondingRequestId(null);
    }
  };

  const handleRejectRequest = async (reqItem: BookingRequestRecord) => {
    setRespondingRequestId(reqItem.requestId);
    setError(null);
    try {
      await rejectBookingRequest(reqItem);
      setNotice(`Declined request ${reqItem.bookingReference}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decline request.');
    } finally {
      setRespondingRequestId(null);
    }
  };

  const handleReleaseAssignedBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driver || !releaseTarget) return;
    setReleasing(true);
    setError(null);
    try {
      await driverReleaseAcceptedBooking(
        driver,
        releaseTarget,
        releaseReason || 'Driver unavailable before pickup',
      );
      const nextEligibility = await checkDriverEligibilityFromServer(
        driver.verificationStatus,
        'online',
      );
      setEligibility(nextEligibility);
      setDriver((prev) => (prev ? { ...prev, availabilityStatus: 'online' } : prev));
      setNotice(`Released ${releaseTarget.bookingReference} back to matching queue.`);
      setReleaseTarget(null);
      setReleaseReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not release booking.');
    } finally {
      setReleasing(false);
    }
  };

  const handleToggleAvailability = async () => {
    if (!driver) return;
    if (driver.verificationStatus !== 'verified') {
      setError('Only verified drivers approved by an administrator can go online.');
      return;
    }
    const next = driver.availabilityStatus === 'online' ? 'offline' : 'online';
    setToggling(true);
    setError(null);
    try {
      await updateDriverAvailability(uid, next);
      const nextEligibility = await checkDriverEligibilityFromServer(
        driver.verificationStatus,
        next,
      );
      setEligibility(nextEligibility);
      setDriver((prev) => (prev ? { ...prev, availabilityStatus: next } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setToggling(false);
    }
  };

  const handleSaveServiceAreas = async () => {
    if (!driver || selectedAreas.length === 0) return;
    setSavingAreas(true);
    setNotice(null);
    setError(null);
    try {
      await updateDriverServiceProfile(uid, {
        experienceYears: driver.experienceYears,
        languages: driver.languages,
        serviceAreas: selectedAreas,
        transmissionCapabilities: driver.transmissionCapabilities,
      });
      setDriver((prev) => (prev ? { ...prev, serviceAreas: selectedAreas } : prev));
      setNotice('Hyderabad service zones updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update service zones.');
    } finally {
      setSavingAreas(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Choose a JPG, PNG, WebP, or PDF file to upload.');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setNotice(null);
    try {
      const created = await uploadDriverDocument(
        uid,
        selectedFile,
        {
          documentType: docType,
          documentNumber: docNumber.trim() || undefined,
          expiryDate: docExpiry.trim() || undefined,
        },
        setUploadProgress,
      );
      setDocuments((prev) => [created, ...prev]);
      setSelectedFile(null);
      setDocNumber('');
      setDocExpiry('');
      setNotice(`${DOCUMENT_TYPE_LABELS[docType]} uploaded securely for verification.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload document.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleOpenPreview = async (record: DriverDocumentRecord) => {
    setPreviewDoc(record);
    setPreviewUrl(null);
    setLoadingPreview(true);
    try {
      const url = await getDriverDocumentDownloadUrl(record.storagePath);
      setPreviewUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load document preview.');
      setPreviewDoc(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDeleteDocument = async (record: DriverDocumentRecord) => {
    setError(null);
    try {
      await deleteDriverDocument(record);
      setDocuments((prev) => prev.filter((d) => d.documentId !== record.documentId));
      setNotice('Document removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove document.');
    }
  };

  const handleSubmitForReview = async () => {
    if (!driver) return;
    setSubmittingReview(true);
    setError(null);
    setNotice(null);
    try {
      await submitDriverForVerification(uid);
      setDriver((prev) => (prev ? { ...prev, verificationStatus: 'under_review' } : prev));
      setNotice('Your profile and documents have been submitted to DriveMithra Operations for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit for review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driver) return;
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await updateDriverDetails(uid, {
        fullName: editName,
        phoneNumber: editPhone,
        city: driver.city,
        experienceYears: Number(editExp) || 1,
        languages: editLanguages,
        serviceAreas: selectedAreas,
        transmissionCapabilities: editTransmissions,
        licenceNumber: editLicence,
        licenceExpiry: editLicenceExpiry,
        aadhaarLast4: editAadhaar4,
      });
      await loadDriver();
      setNotice('Driver profile and licence details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update driver profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleItem = <T extends string>(list: T[], value: T, setter: (v: T[]) => void) => {
    if (list.includes(value)) {
      if (list.length > 1) setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const verificationTone = (status: string) => {
    if (status === 'verified') return 'success';
    if (status === 'rejected' || status === 'suspended') return 'danger';
    return 'warning';
  };

  const hasLicenceDoc = documents.some((d) => d.documentType === 'driving_licence');
  const hasAadhaarDoc = documents.some((d) => d.documentType === 'aadhaar');
  const unreadCount = notifications.filter((n) => !n.read).length;

  const completedAssignedBookings = useMemo(
    () =>
      assignedBookings.filter((b) =>
        [
          'completed',
          'payment_pending',
          'payment_completed',
          'payment_failed',
          'refund_pending',
          'refunded',
        ].includes(b.bookingStatus),
      ),
    [assignedBookings],
  );

  const earningsSummary = useMemo(() => {
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(Date.now() + istOffsetMs);
    const todayKey = istNow.toISOString().slice(0, 10);
    const monthKey = todayKey.slice(0, 7);
    const weekStartMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

    const lockedEarningIds = new Set(
      payouts
        .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
        .flatMap((p) => p.earningIds ?? []),
    );

    let todayNet = 0;
    let weeklyNet = 0;
    let monthlyNet = 0;
    let grossTotal = 0;
    let commissionTotal = 0;
    let deductionsTotal = 0;
    let netTotal = 0;
    let availableBalance = 0;
    let unlockedCount = 0;

    for (const e of earnings) {
      const ms = e.earnedAtMs || 0;
      const dayKey = new Date(ms + istOffsetMs).toISOString().slice(0, 10);
      if (ms > 0 && dayKey === todayKey) todayNet += e.netEarnings;
      if (ms >= weekStartMs) weeklyNet += e.netEarnings;
      if (ms > 0 && dayKey.slice(0, 7) === monthKey) monthlyNet += e.netEarnings;

      grossTotal += e.grossFare;
      commissionTotal += e.platformCommission;
      deductionsTotal += e.deductions;
      netTotal += e.netEarnings;
      if (e.earningStatus === 'available' && !lockedEarningIds.has(e.earningId)) {
        availableBalance += e.netEarnings;
        unlockedCount += 1;
      }
    }

    const pendingPayouts = payouts
      .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
      .reduce((sum, p) => sum + p.amount, 0);
    const settledPayouts = payouts
      .filter((p) => p.payoutStatus === 'processed')
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      todayNet: Math.round(todayNet),
      weeklyNet: Math.round(weeklyNet),
      monthlyNet: Math.round(monthlyNet),
      grossTotal: Math.round(grossTotal),
      commissionTotal: Math.round(commissionTotal),
      deductionsTotal: Math.round(deductionsTotal),
      netTotal: Math.round(netTotal),
      availableBalance: Math.round(availableBalance),
      pendingPayouts: Math.round(pendingPayouts),
      settledPayouts: Math.round(settledPayouts),
      unlockedCount,
    };
  }, [earnings, payouts]);

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driver) return;
    setSubmittingPayout(true);
    setError(null);
    setNotice(null);
    try {
      const created = await requestDriverPayout(
        driver,
        earnings,
        payouts,
        payoutMethod,
        payoutAccountHint,
      );
      setPayouts((prev) => [created, ...prev]);
      setPayoutAccountHint('');
      setNotice(
        `Payout request of ${formatInr(created.amount)} submitted for settlement via ${created.payoutMethod.toUpperCase()}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payout request.');
    } finally {
      setSubmittingPayout(false);
    }
  };

  const ratingSummary = useMemo(
    () => computeDriverRatingSummary(ownReviews, driver?.averageRating ?? 5.0),
    [ownReviews, driver?.averageRating],
  );

  const handleReportReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetReview || !uid) return;
    setSubmittingReport(true);
    setError(null);
    try {
      await reportDriverReview(reportTargetReview.reviewId, uid, reportReason);
      setOwnReviews((prev) =>
        prev.map((r) =>
          r.reviewId === reportTargetReview.reviewId
            ? { ...r, reported: true, reportReason: reportReason.trim() }
            : r,
        ),
      );
      setNotice('Review reported to DriveMithra Operations for moderation.');
      setReportTargetReview(null);
      setReportReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to report review.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const formatElapsedTrip = (startedAtMs: number | undefined, currentMs: number) => {
    if (!startedAtMs) return '00:00';
    const totalSecs = Math.max(0, Math.floor((currentMs - startedAtMs) / 1000));
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };

  const driverNavItems: WorkspaceNavItem<DriverNavId>[] = [
    { id: 'home', label: 'Duty Dashboard', group: 'Dispatch', icon: Home },
    {
      id: 'requests',
      label: 'Trip Requests',
      group: 'Dispatch',
      icon: CalendarClock,
      badge: pendingRequests.length,
    },
    { id: 'earnings', label: 'Earnings & Payouts', group: 'Finance', icon: IndianRupee },
    { id: 'documents', label: 'KYC & Verification', group: 'Compliance', icon: FileCheck2 },
    {
      id: 'profile',
      label: 'Profile & Support',
      group: 'Account',
      icon: User,
      badge: unreadCount,
    },
  ];

  const driverPageTitles: Record<DriverTab, string> = {
    home: 'Duty Dashboard & Live Trips',
    documents: 'Documents & Verification',
    earnings: 'Earnings & Payout History',
    profile: 'Profile, Ratings & Support',
  };

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] =
    allowedWorkspaces.length > 0 ? allowedWorkspaces : ['driver'];

  const handleSelectDriverNav = (id: DriverNavId) => {
    setActiveNav(id);
    if (id === 'requests') {
      setTab('home');
      window.setTimeout(() => {
        document.getElementById('driver-requests-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
      return;
    }
    setTab(id);
  };

  const mobileBottomNav = (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center">
      {(
        [
          ['home', 'Duty', Home],
          ['documents', 'KYC', FileCheck2],
          ['earnings', 'Earnings', IndianRupee],
          ['profile', 'Profile', User],
        ] as [DriverTab, string, React.ComponentType<{ className?: string }>][]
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
      workspace="driver"
      workspaceSubtitle="DriveMithra Partner"
      navItems={driverNavItems}
      activeId={activeNav === 'requests' && tab === 'home' ? 'requests' : tab}
      onSelectNav={handleSelectDriverNav}
      pageTitle={driverPageTitles[tab]}
      breadcrumbs={['DriveMithra', 'Driver', driverPageTitles[tab]]}
      userEmail={firebaseUser?.email}
      userRoleLabel={driver?.fullName || 'Partner Account'}
      authorizedWorkspaces={authorizedWorkspaces}
      onSwitchWorkspace={(target) => setActivePortal(target)}
      onSignOut={() => void signOut()}
      onRefresh={() => void loadDriver()}
      refreshing={loading}
      searchValue={driverSearch}
      onSearchChange={setDriverSearch}
      searchPlaceholder="Search trip ref, payout UTR, doc..."
      headerActions={<PWAInstallButton compact />}
      bottomNav={mobileBottomNav}
    >
      <div className="space-y-6">
        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
        {notice ? (
          <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : !driver ? (
          <EmptyState
            icon={<ShieldAlert className="w-5 h-5" />}
            title="Driver profile not registered yet"
            description="Submit your Driving Licence, Aadhaar last 4, and Hyderabad service zones to activate the Driver Console."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button onClick={() => setActivePortal('onboarding')}>
                  Complete Driver Application
                </Button>
                {isAdmin ? (
                  <Button variant="secondary" onClick={() => setActivePortal('admin')}>
                    Back to Admin
                  </Button>
                ) : null}
              </div>
            }
          />
        ) : (
          <>
            {tab === 'home' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-7 space-y-5">
                  <div className="rounded-xl bg-[#14243A] text-white p-5 sm:p-6 border border-[#14243A] space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2.5">
                          <span className="h-px w-8 bg-[#C5A46D]" aria-hidden="true" />
                          <span className="text-[11px] font-medium tracking-[0.12em] text-[#C5A46D] uppercase">
                            Chauffeur Partner · {driver.city}
                          </span>
                        </div>
                        <h1
                          style={{ fontFamily: 'var(--font-editorial)' }}
                          className="text-2xl sm:text-[26px] font-medium text-white leading-tight"
                        >
                          {driver.fullName}
                        </h1>
                        <p className="text-xs text-slate-300">
                          {driver.experienceYears} yrs experience · ★ {ratingSummary.averageRating} ({ratingSummary.publishedCount} review{ratingSummary.publishedCount === 1 ? '' : 's'})
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
                          driver.verificationStatus === 'verified'
                            ? 'border-[#12A89D]/50 bg-[#12A89D]/15 text-[#5EEAD4]'
                            : 'border-[#C5A46D]/50 bg-[#C5A46D]/15 text-[#E8D2A4]'
                        }`}
                      >
                        KYC: {driver.verificationStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] text-slate-300">Current Duty Status</p>
                        <p className="text-lg font-semibold text-white capitalize mt-0.5">
                          {driver.availabilityStatus}
                        </p>
                        {eligibility?.reason ? (
                          <p className="text-xs text-[#E8D2A4] mt-1">{eligibility.reason}</p>
                        ) : null}
                        {driver.rejectionReason && driver.verificationStatus === 'rejected' ? (
                          <p className="text-xs text-red-300 mt-1">
                            Rejection reason: {driver.rejectionReason}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {driver.verificationStatus !== 'verified' ? (
                          <Button variant="secondary" onClick={() => setTab('documents')}>
                            Upload KYC Docs
                          </Button>
                        ) : null}
                        <Button
                          variant={driver.availabilityStatus === 'online' ? 'secondary' : 'accent'}
                          disabled={toggling || !eligibility?.canGoOnline}
                          onClick={handleToggleAvailability}
                        >
                          {driver.availabilityStatus === 'online' ? 'Go Offline' : 'Go Online'}
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h2
                      style={{ fontFamily: 'var(--font-editorial)' }}
                      className="text-lg font-medium text-[#14243A] mb-2.5"
                    >
                      Active Hyderabad Service Zones
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {HYDERABAD_ZONES.map((zone) => {
                        const active = selectedAreas.includes(zone);
                        return (
                          <button
                            key={zone}
                            type="button"
                            onClick={() => {
                              if (active && selectedAreas.length > 1) {
                                setSelectedAreas(selectedAreas.filter((z) => z !== zone));
                              } else if (!active) {
                                setSelectedAreas([...selectedAreas, zone]);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                              active
                                ? 'bg-[#14243A] text-white border-[#14243A]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {zone}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3">
                      <Button size="sm" onClick={handleSaveServiceAreas} disabled={savingAreas}>
                        {savingAreas ? 'Updating...' : 'Save Service Zones'}
                      </Button>
                    </div>
                  </div>
                </Card>

                <div className="lg:col-span-5 space-y-6">
                  {activeAssignedBookings.length > 0 ? (
                    <Card className="border-teal-200 bg-teal-50/30 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                          Active Assigned Trip & Live GPS
                        </h2>
                        <StatusLabel
                          tone={gpsSharingActive ? 'success' : 'info'}
                          label={gpsSharingActive ? 'GPS Live' : 'GPS Off'}
                        />
                      </div>

                      {gpsError ? (
                        <ErrorBanner message={gpsError} onDismiss={() => setGpsError(null)} />
                      ) : null}

                      {gpsPermission === 'denied' ? (
                        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                          Location access is blocked in your browser. Allow location permission for this site to broadcast live pickup GPS to the customer.
                        </p>
                      ) : null}

                      {activeAssignedBookings.map((b) => {
                        const pickupPoint = {
                          lat: b.pickupLat ?? 17.385,
                          lng: b.pickupLng ?? 78.4867,
                        };
                        const destinationPoint =
                          b.destinationLat !== undefined && b.destinationLng !== undefined
                            ? { lat: b.destinationLat, lng: b.destinationLng }
                            : undefined;
                        const driverLiveRecord =
                          gpsSharingActive && liveFix
                            ? {
                                driverId: uid,
                                latitude: liveFix.latitude,
                                longitude: liveFix.longitude,
                                accuracy: liveFix.accuracy,
                                heading: liveFix.heading,
                                speed: liveFix.speed,
                                sharingEnabled: true,
                                activeBookingId: b.bookingId,
                              }
                            : null;

                        return (
                          <div
                            key={b.bookingId}
                            className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-slate-800">
                                {b.bookingReference}
                              </span>
                              <StatusLabel
                                tone={b.bookingStatus === 'arrived' ? 'success' : 'info'}
                                label={b.bookingStatus.replace('_', ' ')}
                              />
                            </div>
                            <p className="text-sm font-semibold text-slate-900">{b.vehicleSummary}</p>
                            <p className="text-xs text-slate-600">
                              Pickup: {b.pickupAddress}
                              {b.destinationAddress ? ` → ${b.destinationAddress}` : ''}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {b.bookingDate} at {b.pickupTime} · {b.estimatedDurationHours} hrs · Est. Net Payout{' '}
                              <span className="font-mono font-semibold text-[#12A89D]">
                                {formatInr(b.driverEstimatedEarnings ?? b.estimatedFare)}
                              </span>
                            </p>
                            {b.specialInstructions ? (
                              <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg">
                                Note: {b.specialInstructions}
                              </p>
                            ) : null}

                            <LiveTripMap
                              bookingReference={b.bookingReference}
                              bookingStatus={b.bookingStatus}
                              pickupAddress={b.pickupAddress}
                              pickupCoords={pickupPoint}
                              destinationAddress={b.destinationAddress}
                              destinationCoords={destinationPoint}
                              driverName={driver.fullName}
                              driverLocation={driverLiveRecord}
                              etaMinutes={b.driverEtaMinutes}
                              distanceKm={b.driverDistanceKm}
                              heightClassName="h-[240px]"
                              onRouteComputed={({ distanceKm, etaMinutes }) => {
                                if (
                                  gpsSharingActive &&
                                  b.bookingStatus === 'driver_arriving' &&
                                  Date.now() - lastEtaSyncTimeRef.current >= 20000
                                ) {
                                  lastEtaSyncTimeRef.current = Date.now();
                                  void syncBookingLiveEta(b.bookingId, etaMinutes, distanceKm);
                                }
                              }}
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <div className="flex flex-wrap items-center gap-2">
                                {!gpsSharingActive ? (
                                  <Button
                                    size="sm"
                                    variant="accent"
                                    onClick={() =>
                                      startLiveGpsTracking(b, b.bookingStatus === 'accepted')
                                    }
                                  >
                                    <Navigation className="w-3.5 h-3.5" />
                                    {b.bookingStatus === 'accepted'
                                      ? 'Head to Pickup & Share GPS'
                                      : 'Resume GPS Sharing'}
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => void stopLiveGpsTracking(true)}
                                  >
                                    Stop GPS Sharing
                                  </Button>
                                )}

                                {b.bookingStatus === 'driver_arriving' ? (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={updatingTripStatus}
                                    onClick={() => void handleMarkArrived(b)}
                                  >
                                    <MapPin className="w-3.5 h-3.5" />
                                    {updatingTripStatus ? 'Updating...' : 'Mark Arrived'}
                                  </Button>
                                ) : null}

                                <a
                                  href={`https://www.google.com/maps/dir/?api=1&destination=${pickupPoint.lat},${pickupPoint.lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#14243A] hover:bg-slate-50"
                                >
                                  Open Google Maps
                                </a>
                              </div>

                              {b.bookingStatus === 'accepted' ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setReleaseTarget(b);
                                    setReleaseReason('');
                                  }}
                                >
                                  Release Booking
                                </Button>
                              ) : null}

                              {['driver_arriving', 'arrived', 'in_progress'].includes(b.bookingStatus) ? (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setSosBooking(b);
                                    setSosType('sos');
                                    setSosSeverity('high');
                                    setSosDesc('');
                                    setSosModalOpen(true);
                                  }}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  Safety / SOS
                                </Button>
                              ) : null}
                            </div>

                            {b.bookingStatus === 'arrived' ? (
                              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <KeyRound className="w-4 h-4 text-[#12A89D]" />
                                    <p className="text-xs font-semibold text-[#14243A]">
                                      Pickup OTP & Vehicle Handover Checklist
                                    </p>
                                  </div>
                                  {(b.otpAttempts ?? 0) > 0 ? (
                                    <span className="text-[11px] font-mono text-amber-800 tabular-nums">
                                      Attempts: {b.otpAttempts}/5
                                    </span>
                                  ) : null}
                                </div>

                                {!b.pickupOtpHash ? (
                                  <p className="text-xs text-amber-800">
                                    Waiting for customer&apos;s Pickup OTP. Ask the customer to open Live Tracking in their app.
                                  </p>
                                ) : null}

                                <div className="space-y-1.5 text-xs text-slate-700">
                                  {(
                                    [
                                      ['exteriorWalkaroundOk', 'Exterior walkaround & condition checked with customer'],
                                      ['fuelLevelChecked', 'Fuel / EV charge level & odometer noted'],
                                      ['keysAndDocsVerified', 'Vehicle keys, RC & insurance papers verified inside car'],
                                    ] as [keyof VehicleHandoverChecklist, string][]
                                  ).map(([field, label]) => {
                                    const checked = getChecklistForBooking(b.bookingId)[field];
                                    return (
                                      <label
                                        key={field}
                                        className="flex items-start gap-2 cursor-pointer select-none"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => toggleChecklistField(b.bookingId, field)}
                                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#12A89D]"
                                        />
                                        <span>{label}</span>
                                      </label>
                                    );
                                  })}
                                </div>

                                <input
                                  type="text"
                                  value={handoverNotesMap[b.bookingId] ?? ''}
                                  onChange={(e) =>
                                    setHandoverNotesMap((curr) => ({
                                      ...curr,
                                      [b.bookingId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional handover note (e.g. Fuel half tank, minor bumper scratch noted)"
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                                />

                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={otpInputs[b.bookingId] ?? ''}
                                    onChange={(e) =>
                                      setOtpInputs((curr) => ({
                                        ...curr,
                                        [b.bookingId]: e.target.value.replace(/\D/g, ''),
                                      }))
                                    }
                                    placeholder="4-digit Customer OTP"
                                    className="sm:w-44 h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest tabular-nums"
                                  />
                                  <Button
                                    size="sm"
                                    variant="accent"
                                    disabled={
                                      verifyingOtpBookingId === b.bookingId ||
                                      !b.pickupOtpHash ||
                                      (otpInputs[b.bookingId] ?? '').length < 4
                                    }
                                    onClick={() => void handleVerifyOtpAndStart(b)}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {verifyingOtpBookingId === b.bookingId
                                      ? 'Verifying...'
                                      : 'Verify OTP & Start Trip'}
                                  </Button>
                                </div>
                              </div>
                            ) : null}

                            {b.bookingStatus === 'in_progress' ? (
                              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-semibold text-[#14243A]">
                                      Trip In Progress
                                    </p>
                                    <p className="text-[11px] text-slate-600">
                                      OTP verified ·{' '}
                                      {b.handoverConfirmedByCustomer
                                        ? 'Customer confirmed handover'
                                        : 'Driver handover logged'}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-[10px] uppercase tracking-wide text-slate-500">
                                      Elapsed Time
                                    </p>
                                    <p className="text-lg font-bold font-mono tabular-nums text-[#12A89D]">
                                      {formatElapsedTrip(b.startedAtMs, nowMs)}
                                    </p>
                                  </div>
                                </div>

                                <Button
                                  size="sm"
                                  variant="primary"
                                  className="w-full"
                                  disabled={completingBookingId === b.bookingId}
                                  onClick={() => void handleCompleteTrip(b)}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  {completingBookingId === b.bookingId
                                    ? 'Calculating Final Fare...'
                                    : 'Complete Trip & Calculate Fare'}
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </Card>
                  ) : null}

                  <div id="driver-requests-section" className="scroll-mt-20">
                  <Card>
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                          Incoming Booking Requests
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          First verified driver acceptance wins atomically
                        </p>
                      </div>
                      {pendingRequests.length > 0 ? (
                        <span className="text-xs font-semibold font-mono text-[#12A89D] tabular-nums">
                          {pendingRequests.length} open
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-4">
                      {!eligibility?.canAcceptBookings ? (
                        <EmptyState
                          icon={<Clock className="w-5 h-5" />}
                          title={
                            driver.verificationStatus === 'verified'
                              ? driver.availabilityStatus === 'busy'
                                ? 'Currently on an active assignment'
                                : 'You are currently Offline'
                              : 'Verification Required to Accept Bookings'
                          }
                          description={
                            driver.verificationStatus === 'verified'
                              ? driver.availabilityStatus === 'busy'
                                ? 'Complete or release your current assignment, or switch back to Online when free.'
                                : 'Switch your duty status to Online to receive booking requests.'
                              : 'Unverified drivers cannot accept bookings. Complete your KYC uploads in the KYC & Docs tab.'
                          }
                        />
                      ) : pendingRequests.length === 0 ? (
                        <EmptyState
                          icon={<CalendarClock className="w-5 h-5" />}
                          title="Listening for nearby requests"
                          description="Verified customer car requests matching your Hyderabad service zones and gearbox capabilities will appear here live."
                        />
                      ) : (
                        <div className="space-y-3">
                          {pendingRequests.map((reqItem) => {
                            const secsLeft = Math.max(
                              0,
                              Math.floor((reqItem.expiresAtMs - nowMs) / 1000),
                            );
                            const isExpired = secsLeft <= 0;
                            const busy = respondingRequestId === reqItem.requestId;

                            return (
                              <div
                                key={reqItem.requestId}
                                className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-xs font-semibold text-slate-800">
                                    {reqItem.bookingReference} · {reqItem.bookingType.replace('_', ' ')}
                                  </span>
                                  <span
                                    className={`font-mono text-xs font-semibold tabular-nums ${
                                      isExpired ? 'text-red-700' : 'text-[#12A89D]'
                                    }`}
                                  >
                                    {isExpired ? 'Expired' : `${secsLeft}s left`}
                                  </span>
                                </div>

                                <div>
                                  <p className="text-sm font-semibold text-[#14243A]">
                                    {reqItem.vehicleSummary}{' '}
                                    <span className="text-xs font-normal text-slate-600 capitalize">
                                      ({reqItem.vehicleTransmission})
                                    </span>
                                  </p>
                                  <p className="text-xs text-slate-700 mt-1">
                                    Pickup: {reqItem.pickupAddress}
                                    {reqItem.distanceKm !== undefined ? ` (~${reqItem.distanceKm} km)` : ''}
                                  </p>
                                  {reqItem.destinationAddress ? (
                                    <p className="text-xs text-slate-500 mt-0.5">
                                      Drop: {reqItem.destinationAddress}
                                    </p>
                                  ) : null}
                                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                                    {reqItem.bookingDate} at {reqItem.pickupTime} · {reqItem.estimatedDurationHours} hrs
                                  </p>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-slate-200 gap-2">
                                  <div>
                                    <p className="text-[11px] text-slate-500">Est. Driver Payout</p>
                                    <p className="text-base font-bold font-mono tabular-nums text-[#14243A]">
                                      {formatInr(reqItem.driverEstimatedEarnings)}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {isExpired ? (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => void expireDriverRequest(reqItem)}
                                      >
                                        Dismiss
                                      </Button>
                                    ) : (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          disabled={busy}
                                          onClick={() => void handleRejectRequest(reqItem)}
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          Decline
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="accent"
                                          disabled={busy}
                                          onClick={() => void handleAcceptRequest(reqItem)}
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          {busy ? 'Claiming...' : 'Accept'}
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </Card>
                  </div>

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
                        <span className="text-[11px] font-medium text-[#12A89D]">
                          Push Alerts On
                        </span>
                      ) : null
                    }
                  />
                </div>

                {primaryActiveBooking ? (
                  <div className="lg:col-span-12">
                    <TripQuickMessages
                      booking={primaryActiveBooking}
                      currentUid={uid}
                      role="driver"
                      senderLabel={driver.fullName || 'Chauffeur'}
                    />
                  </div>
                ) : null}

                <div className="lg:col-span-12">
                  <DriverScorecardPanel
                    driver={driver}
                    privateInfo={privateInfo}
                    documents={documents}
                    requests={incomingRequests}
                    bookings={assignedBookings}
                    onOpenDocuments={() => setTab('documents')}
                  />
                </div>
              </div>
            ) : null}

            {tab === 'documents' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <Card className="lg:col-span-5 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h1 className="text-lg font-bold text-[#14243A]">Upload KYC Document</h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        JPG, PNG, WebP, or PDF (max 5 MB) · Stored privately
                      </p>
                    </div>
                    <StatusLabel
                      tone={verificationTone(driver.verificationStatus)}
                      label={driver.verificationStatus.replace('_', ' ')}
                    />
                  </div>

                  <form onSubmit={handleUploadDocument} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Document Type
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value as DriverDocumentType)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        <option value="driving_licence">Driving Licence (Required)</option>
                        <option value="aadhaar">Aadhaar Card (Required)</option>
                        <option value="profile_photo">Profile Photograph</option>
                        <option value="pan">PAN Card</option>
                        <option value="police_clearance">Police Clearance Certificate</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Document Number (Optional)
                        </label>
                        <input
                          type="text"
                          value={docNumber}
                          onChange={(e) => setDocNumber(e.target.value.toUpperCase())}
                          placeholder="TS09..."
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Expiry Date (If applicable)
                        </label>
                        <input
                          type="date"
                          value={docExpiry}
                          onChange={(e) => setDocExpiry(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Choose File
                      </label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                        className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-[#14243A] hover:file:bg-slate-200 cursor-pointer"
                      />
                    </div>

                    {uploading ? (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-[#12A89D] transition-all"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Uploading securely: {uploadProgress}%
                        </p>
                      </div>
                    ) : null}

                    <Button type="submit" className="w-full" disabled={uploading || !selectedFile}>
                      <Upload className="w-4 h-4" />
                      {uploading ? 'Uploading Document...' : 'Upload Document'}
                    </Button>
                  </form>

                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <p className="text-xs font-semibold text-slate-800">
                      Verification Checklist
                    </p>
                    <div className="text-xs text-slate-600 space-y-1">
                      <p>
                        {hasLicenceDoc ? 'Ready' : 'Needed'} · Driving Licence copy
                      </p>
                      <p>{hasAadhaarDoc ? 'Ready' : 'Needed'} · Aadhaar Card copy</p>
                    </div>
                    {driver.verificationStatus === 'pending' ||
                    driver.verificationStatus === 'rejected' ? (
                      <Button
                        variant="accent"
                        className="w-full"
                        disabled={submittingReview || !hasLicenceDoc || !hasAadhaarDoc}
                        onClick={handleSubmitForReview}
                      >
                        {submittingReview
                          ? 'Submitting...'
                          : 'Submit Application for Verification'}
                      </Button>
                    ) : null}
                  </div>
                </Card>

                <Card className="lg:col-span-7 space-y-5">
                  <div>
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Submitted KYC Records</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      DL: <span className="font-mono">{privateInfo?.licenceNumber || '—'}</span> ·
                      Expiry: <span className="tabular-nums">{privateInfo?.licenceExpiry || '—'}</span> ·
                      Aadhaar: <span className="font-mono">XXXX {privateInfo?.aadhaarLast4 || '0000'}</span>
                    </p>
                  </div>

                  {documents.length === 0 ? (
                    <EmptyState
                      icon={<FileCheck2 className="w-5 h-5" />}
                      title="No documents uploaded yet"
                      description="Upload your Driving Licence and Aadhaar Card using the form so Operations can verify your chauffeur profile."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {documents
                        .filter((docItem) => {
                          const q = driverSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            DOCUMENT_TYPE_LABELS[docItem.documentType].toLowerCase().includes(q) ||
                            (docItem.fileName ?? '').toLowerCase().includes(q) ||
                            (docItem.documentNumber ?? '').toLowerCase().includes(q) ||
                            docItem.verificationStatus.toLowerCase().includes(q)
                          );
                        })
                        .map((docItem) => (
                        <div
                          key={docItem.documentId}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {DOCUMENT_TYPE_LABELS[docItem.documentType]}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {docItem.fileName || docItem.storagePath}
                              {docItem.documentNumber ? ` · ${docItem.documentNumber}` : ''}
                            </p>
                            {docItem.rejectionReason ? (
                              <p className="text-xs text-red-700 mt-1">
                                Rejection note: {docItem.rejectionReason}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusLabel
                              tone={verificationTone(docItem.verificationStatus)}
                              label={docItem.verificationStatus}
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleOpenPreview(docItem)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Preview
                            </Button>
                            {docItem.verificationStatus === 'pending' ||
                            docItem.verificationStatus === 'rejected' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleDeleteDocument(docItem)}
                              >
                                <Trash2 className="w-4 h-4 text-red-600" />
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            ) : null}

            {tab === 'earnings' ? (
              <div className="space-y-6">
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h1 className="text-lg font-bold text-[#14243A]">
                        Chauffeur Earnings & Payout Settlement
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Server-verified earnings credited when customers settle via Razorpay · IST timezone
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => void loadDriver()}>
                      Refresh Ledger
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mt-5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500">Today Net</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
                        {formatInr(earningsSummary.todayNet)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500">7-Day Net</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
                        {formatInr(earningsSummary.weeklyNet)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="text-xs text-slate-500">This Month</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#14243A] mt-1">
                        {formatInr(earningsSummary.monthlyNet)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                      <p className="text-xs text-teal-800">Available Balance</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#12A89D] mt-1">
                        {formatInr(earningsSummary.availableBalance)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <p className="text-xs text-amber-800">Pending Payouts</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-amber-800 mt-1">
                        {formatInr(earningsSummary.pendingPayouts)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-600">Settled Total</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-800 mt-1">
                        {formatInr(earningsSummary.settledPayouts)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-6 text-xs text-slate-600 tabular-nums">
                    <span>
                      Gross Customer Fares:{' '}
                      <strong className="font-mono text-slate-900">
                        {formatInr(earningsSummary.grossTotal)}
                      </strong>
                    </span>
                    <span>
                      Platform Commission:{' '}
                      <strong className="font-mono text-slate-900">
                        -{formatInr(earningsSummary.commissionTotal)}
                      </strong>
                    </span>
                    <span>
                      Deductions:{' '}
                      <strong className="font-mono text-slate-900">
                        -{formatInr(earningsSummary.deductionsTotal)}
                      </strong>
                    </span>
                    <span>
                      Lifetime Net Credited:{' '}
                      <strong className="font-mono text-[#12A89D]">
                        {formatInr(earningsSummary.netTotal)}
                      </strong>
                    </span>
                  </div>
                </Card>

                <DriverTipsCard tips={receivedTips} />

                {/* Request Payout Form */}
                <Card>
                  <div className="flex items-center gap-2 mb-3">
                    <Wallet className="w-4 h-4 text-[#12A89D]" />
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Request Payout</h2>
                  </div>
                  {earningsSummary.availableBalance < 100 ? (
                    <p className="text-sm text-slate-500">
                      A minimum of <strong className="font-mono">₹100</strong> in unlocked settled trip earnings is required to submit a payout request. Current available balance:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {formatInr(earningsSummary.availableBalance)}
                      </span>
                      .
                    </p>
                  ) : (
                    <form onSubmit={handleRequestPayout} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Transfer Method
                        </label>
                        <select
                          value={payoutMethod}
                          onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          <option value="upi">UPI Instant Settlement</option>
                          <option value="bank_transfer">IMPS / NEFT Bank Transfer</option>
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          {payoutMethod === 'upi' ? 'UPI ID' : 'Bank Account / IFSC Hint'}
                        </label>
                        <input
                          required
                          minLength={3}
                          type="text"
                          value={payoutAccountHint}
                          onChange={(e) => setPayoutAccountHint(e.target.value)}
                          placeholder={
                            payoutMethod === 'upi'
                              ? 'e.g. ramesh.driver@okicici'
                              : 'e.g. HDFC •••• 4821 · HDFC0000123'
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <Button type="submit" variant="accent" disabled={submittingPayout} className="h-11">
                        {submittingPayout
                          ? 'Submitting...'
                          : `Request ${formatInr(earningsSummary.availableBalance)}`}
                      </Button>
                    </form>
                  )}
                </Card>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A] mb-3">
                      Trip Earnings & Customer Payment Status
                    </h2>
                    {completedAssignedBookings.length === 0 && earnings.length === 0 ? (
                      <EmptyState
                        icon={<IndianRupee className="w-5 h-5" />}
                        title="No completed trips yet"
                        description="Complete a trip after verifying the customer Pickup OTP to track customer payment status and net payout here."
                      />
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {completedAssignedBookings
                          .filter((cb) => {
                            const q = driverSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              cb.bookingReference.toLowerCase().includes(q) ||
                              cb.vehicleSummary.toLowerCase().includes(q) ||
                              cb.bookingDate.toLowerCase().includes(q) ||
                              (cb.paymentStatus ?? '').toLowerCase().includes(q)
                            );
                          })
                          .map((cb) => {
                          const ledger = earnings.find((e) => e.bookingId === cb.bookingId);
                          const payRec = driverPayments.find((p) => p.bookingId === cb.bookingId);
                          const custPayStatus =
                            payRec?.paymentStatus || cb.paymentStatus || 'pending';
                          return (
                            <div
                              key={cb.bookingId}
                              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-slate-900">
                                    {cb.bookingReference}
                                  </span>
                                  <StatusLabel
                                    tone={
                                      custPayStatus === 'captured' || custPayStatus === 'paid'
                                        ? 'success'
                                        : custPayStatus === 'failed'
                                          ? 'danger'
                                          : 'warning'
                                    }
                                    label={`Customer: ${custPayStatus}`}
                                  />
                                  {ledger ? (
                                    <StatusLabel
                                      tone={ledger.earningStatus === 'paid_out' ? 'info' : 'neutral'}
                                      label={ledger.earningStatus.replace('_', ' ')}
                                    />
                                  ) : null}
                                </div>
                                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                                  {cb.bookingDate} · {cb.vehicleSummary} ·{' '}
                                  {cb.actualDurationMinutes
                                    ? `${cb.actualDurationMinutes} mins`
                                    : `${cb.estimatedDurationHours} hrs`}
                                </p>
                              </div>
                              <div className="text-left sm:text-right">
                                <p className="text-sm font-bold font-mono tabular-nums text-[#12A89D]">
                                  +
                                  {formatInr(
                                    ledger?.netEarnings ??
                                      cb.driverFinalEarnings ??
                                      cb.driverEstimatedEarnings ??
                                      0,
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  Gross {formatInr(ledger?.grossFare ?? cb.finalFare ?? cb.estimatedFare)}
                                  {ledger ? ` · Comm ${formatInr(ledger.platformCommission)}` : ''}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>

                  <Card>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Payout Settlement History
                      </h2>
                      {payouts.length > 0 ? (
                        <div className="flex flex-wrap gap-1 p-1 bg-[#F6F4EF] border border-[#14243A]/10 rounded-lg">
                          {(
                            [
                              ['all', 'All'],
                              ['pending', 'Pending'],
                              ['processed', 'Processed'],
                              ['rejected', 'Rejected'],
                            ] as ['all' | 'pending' | 'processed' | 'rejected', string][]
                          ).map(([f, label]) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setPayoutFilter(f)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                payoutFilter === f
                                  ? 'bg-white text-[#14243A] shadow-sm'
                                  : 'text-[#68778A] hover:text-[#172B43]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {payouts.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        Your payout requests and UTR settlement confirmations from DriveMithra Operations will appear here.
                      </p>
                    ) : (() => {
                      const q = driverSearch.trim().toLowerCase();
                      const filteredPayouts = payouts.filter((po) => {
                        const matchesFilter =
                          payoutFilter === 'all' ||
                          (payoutFilter === 'pending' &&
                            (po.payoutStatus === 'requested' || po.payoutStatus === 'approved')) ||
                          po.payoutStatus === payoutFilter;
                        const matchesQuery =
                          !q ||
                          po.payoutId.toLowerCase().includes(q) ||
                          po.payoutMethod.toLowerCase().includes(q) ||
                          (po.transactionReference ?? '').toLowerCase().includes(q) ||
                          po.payoutStatus.toLowerCase().includes(q);
                        return matchesFilter && matchesQuery;
                      });
                      if (filteredPayouts.length === 0) {
                        return (
                          <p className="text-sm text-[#68778A] py-4">
                            No payouts match the selected filter or search query.
                          </p>
                        );
                      }
                      return (
                      <div className="divide-y divide-slate-100">
                        {filteredPayouts.map((po) => (
                          <div key={po.payoutId} className="py-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-900">
                                  {po.payoutId}
                                </span>
                                <StatusLabel
                                  tone={
                                    po.payoutStatus === 'processed'
                                      ? 'success'
                                      : po.payoutStatus === 'rejected'
                                        ? 'danger'
                                        : po.payoutStatus === 'approved'
                                          ? 'info'
                                          : 'warning'
                                  }
                                  label={po.payoutStatus}
                                />
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {po.payoutMethod.toUpperCase()} · {po.accountHint} ·{' '}
                                {po.earningIds.length} trip{po.earningIds.length === 1 ? '' : 's'}
                              </p>
                              {po.transactionReference ? (
                                <p className="text-xs font-mono text-emerald-700 mt-0.5">
                                  UTR / Ref: {po.transactionReference}
                                </p>
                              ) : null}
                              {po.rejectionReason ? (
                                <p className="text-xs text-red-700 mt-0.5">
                                  Reason: {po.rejectionReason}
                                </p>
                              ) : null}
                            </div>
                            <span className="font-mono font-bold text-sm tabular-nums text-[#14243A]">
                              {formatInr(po.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                      );
                    })()}
                  </Card>
                </div>
              </div>
            ) : null}

            {tab === 'profile' ? (
              <Card className="max-w-2xl">
                <h1 className="text-lg font-bold text-[#14243A]">Edit Driver Profile</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Keep your contact number, licence validity, languages, and transmission skills up to date.
                </p>
                <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Full Legal Name
                      </label>
                      <input
                        required
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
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
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Experience (Years)
                      </label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={60}
                        value={editExp}
                        onChange={(e) => setEditExp(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Driving Licence Number
                      </label>
                      <input
                        required
                        type="text"
                        value={editLicence}
                        onChange={(e) => setEditLicence(e.target.value.toUpperCase())}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Licence Expiry
                      </label>
                      <input
                        required
                        type="date"
                        value={editLicenceExpiry}
                        onChange={(e) => setEditLicenceExpiry(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Aadhaar Last 4 Digits
                    </label>
                    <input
                      required
                      type="text"
                      maxLength={4}
                      value={editAadhaar4}
                      onChange={(e) => setEditAadhaar4(e.target.value)}
                      className="w-40 h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-2">
                      Languages Spoken
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {DRIVER_LANGUAGES.map((lang) => {
                        const active = editLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => toggleItem(editLanguages, lang, setEditLanguages)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                              active
                                ? 'bg-[#12A89D] text-white border-[#12A89D]'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {lang}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-2">
                      Transmissions
                    </span>
                    <div className="flex gap-2">
                      {(['manual', 'automatic'] as const).map((tr) => {
                        const active = editTransmissions.includes(tr);
                        return (
                          <button
                            key={tr}
                            type="button"
                            onClick={() =>
                              toggleItem(editTransmissions, tr, setEditTransmissions)
                            }
                            className={`px-4 py-2 rounded-xl text-xs font-semibold border capitalize cursor-pointer ${
                              active
                                ? 'bg-[#12A89D] text-white border-[#12A89D]'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {tr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
                  </Button>
                </form>
              </Card>
            ) : null}

            {tab === 'profile' ? (
              <div className="space-y-6 max-w-2xl">
                {/* Customer Ratings & Reviews Card */}
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Customer Ratings & Reviews
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Verified customer feedback across completed Hyderabad trips
                      </p>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                      <span className="font-mono font-bold text-sm text-[#14243A]">
                        {ratingSummary.averageRating}
                      </span>
                      <span className="text-xs text-slate-600">
                        ({ratingSummary.publishedCount} review{ratingSummary.publishedCount === 1 ? '' : 's'})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-center text-xs">
                    {([5, 4, 3, 2, 1] as const).map((star) => (
                      <div
                        key={star}
                        className="p-2 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <p className="font-semibold text-slate-700">{star}★</p>
                        <p className="font-mono font-bold text-[#14243A] mt-0.5">
                          {ratingSummary.starsBreakdown[star]}
                        </p>
                      </div>
                    ))}
                  </div>

                  {ownReviews.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No customer reviews submitted yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {ownReviews.map((rev) => (
                        <div key={rev.reviewId} className="py-3 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {rev.customerName}
                              </span>
                              <span className="font-mono text-xs font-bold text-amber-700">
                                {rev.rating}★
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {rev.bookingReference}
                              </span>
                              {rev.status === 'hidden' ? (
                                <StatusLabel tone="neutral" label="Hidden by Admin" />
                              ) : null}
                            </div>
                            {!rev.reported ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setReportTargetReview(rev);
                                  setReportReason('');
                                }}
                              >
                                <Flag className="w-3.5 h-3.5" />
                                Report Review
                              </Button>
                            ) : (
                              <StatusLabel tone="warning" label="Flagged for Moderation" />
                            )}
                          </div>
                          <p className="text-xs text-slate-700">{rev.comment}</p>
                          {rev.tags.length > 0 ? (
                            <p className="text-[11px] text-[#12A89D] font-medium">
                              Highlights: {rev.tags.join(' · ')}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Safety & Operations Support Tickets
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Report vehicle handover concerns, fare questions, or trip issues to Hyderabad Operations
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setSosBooking(primaryActiveBooking);
                          setSosType('safety_incident');
                          setSosSeverity('high');
                          setSosDesc('');
                          setSosModalOpen(true);
                        }}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Safety Alert
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setTicketModalOpen(true)}
                      >
                        <LifeBuoy className="w-3.5 h-3.5" />
                        Raise Ticket
                      </Button>
                    </div>
                  </div>

                  {supportTickets.length === 0 ? (
                    <p className="text-xs text-slate-500">No support tickets raised yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {supportTickets.map((t) => (
                        <div key={t.ticketId} className="py-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-slate-900">{t.subject}</p>
                            <StatusLabel
                              tone={
                                t.status === 'resolved'
                                  ? 'success'
                                  : t.status === 'in_review'
                                    ? 'info'
                                    : 'warning'
                              }
                              label={t.status.replace('_', ' ')}
                            />
                          </div>
                          <p className="text-xs text-slate-600">{t.description}</p>
                          {t.adminResolution ? (
                            <p className="text-xs text-[#12A89D]">
                              Operations resolution: {t.adminResolution}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Document Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        title={previewDoc ? DOCUMENT_TYPE_LABELS[previewDoc.documentType] : 'Document Preview'}
        onClose={() => {
          setPreviewDoc(null);
          setPreviewUrl(null);
        }}
      >
        {loadingPreview ? (
          <LoadingSkeleton rows={3} />
        ) : previewUrl && previewDoc ? (
          <div className="space-y-4">
            {previewDoc.mimeType === 'application/pdf' ? (
              <iframe
                src={previewUrl}
                title={previewDoc.fileName || 'Document PDF'}
                className="w-full h-96 rounded-xl border border-slate-200"
              />
            ) : (
              <img
                src={previewUrl}
                alt={previewDoc.fileName || 'Uploaded KYC document'}
                referrerPolicy="no-referrer"
                className="w-full max-h-96 object-contain rounded-xl border border-slate-200 bg-slate-50"
              />
            )}
            <p className="text-xs text-slate-500">
              File: {previewDoc.fileName || previewDoc.storagePath}
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Release Assigned Booking Modal */}
      <Modal
        open={Boolean(releaseTarget)}
        title={`Release Booking ${releaseTarget?.bookingReference ?? ''}`}
        onClose={() => setReleaseTarget(null)}
      >
        <form onSubmit={handleReleaseAssignedBooking} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Releasing an accepted booking before pickup returns it to the matching queue so another verified Hyderabad driver can accept it.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reason for Releasing
            </label>
            <input
              required
              type="text"
              value={releaseReason}
              onChange={(e) => setReleaseReason(e.target.value)}
              placeholder="e.g. Delayed in traffic / Vehicle issue"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setReleaseTarget(null)}>
              Keep Assignment
            </Button>
            <Button type="submit" variant="danger" disabled={releasing}>
              {releasing ? 'Releasing...' : 'Confirm Release'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Driver Emergency SOS & Safety Incident Modal */}
      <Modal
        open={sosModalOpen}
        title="Chauffeur Safety & SOS Alert"
        onClose={() => setSosModalOpen(false)}
      >
        <form onSubmit={handleTriggerDriverSos} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
            <p className="font-semibold">Immediate Emergency Helpline</p>
            <p>
              For life-threatening emergencies or accidents in Hyderabad, call{' '}
              <a href="tel:112" className="font-mono font-bold underline">
                112
              </a>{' '}
              immediately. Submitting below creates an urgent alert for DriveMithra Operations with your latest real GPS fix if available.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alert Type
              </label>
              <select
                value={sosType}
                onChange={(e) => setSosType(e.target.value as EmergencyIncidentType)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="sos">Emergency SOS</option>
                <option value="safety_incident">Safety Incident</option>
                <option value="breakdown">Vehicle Breakdown</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Severity
              </label>
              <select
                value={sosSeverity}
                onChange={(e) => setSosSeverity(e.target.value as EmergencySeverity)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Details / Current Situation
            </label>
            <textarea
              required
              rows={3}
              value={sosDesc}
              onChange={(e) => setSosDesc(e.target.value)}
              placeholder="Describe location landmark or assistance needed..."
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSosModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={submittingSos}>
              {submittingSos ? 'Sending Alert...' : 'Send SOS to Operations'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Driver Support Ticket Modal */}
      <Modal
        open={ticketModalOpen}
        title="Raise Support Ticket"
        onClose={() => setTicketModalOpen(false)}
      >
        <form onSubmit={handleSubmitDriverTicket} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value as SupportTicketCategory)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="handover">Vehicle Handover</option>
                <option value="fare">Fare / Duration</option>
                <option value="safety">Safety Concern</option>
                <option value="app_issue">App / GPS Issue</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Related Booking (Optional)
              </label>
              <select
                value={ticketBookingId}
                onChange={(e) => setTicketBookingId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">General Account / No Booking</option>
                {assignedBookings.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.bookingReference} · {b.bookingDate}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
            <input
              required
              type="text"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              required
              rows={3}
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              placeholder="Share details so DriveMithra Operations can resolve it quickly..."
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTicketModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingTicket}>
              {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Report Inaccurate Review Modal */}
      <Modal
        open={Boolean(reportTargetReview)}
        title="Report Review to DriveMithra Operations"
        onClose={() => setReportTargetReview(null)}
      >
        {reportTargetReview ? (
          <form onSubmit={handleReportReview} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              “{reportTargetReview.comment}” — {reportTargetReview.customerName} (
              {reportTargetReview.rating}★)
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Dispute / Report
              </label>
              <textarea
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Explain why this review is inaccurate or violates guidelines..."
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
              <Button type="submit" variant="danger" disabled={submittingReport}>
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </WorkspaceShell>
  );
}
