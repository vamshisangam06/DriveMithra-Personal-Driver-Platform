import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  BarChart3,
  CalendarClock,
  ClipboardList,
  CreditCard,
  Database,
  Download,
  Eye,
  FileCheck2,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from '../components/pwa/PWAControls';
import {
  adminListAuditLogs,
  adminListBookings,
  adminListDriverEarnings,
  adminListDrivers,
  adminListEmergencyIncidents,
  adminListPayments,
  adminListPayouts,
  adminListRefunds,
  adminListReviews,
  adminListSupportTickets,
  adminListUsers,
  adminManualAssignDriver,
  adminModerateReview,
  adminProcessPayout,
  adminProcessRefund,
  adminResolveSupportTicket,
  adminReviewDriverDocument,
  adminSavePromotionalCampaign,
  adminSaveSystemSettings,
  adminSeedHyderabadDefaults,
  adminTogglePromotionalCampaign,
  adminToggleServiceArea,
  adminUpdateDriverVerification,
  adminUpdateEmergencyIncident,
  adminUpdatePricingRule,
  DEFAULT_SYSTEM_SETTINGS,
  downloadBookingReceiptHtml,
  downloadBookingsReportCsv,
  downloadDriverPerformanceCsv,
  downloadPayoutsCsv,
  downloadRevenueReportCsv,
  fetchCustomerProfile,
  fetchDriverPrivateInfo,
  fetchRazorpayStatus,
  fetchSystemSettings,
  getDriverDocumentDownloadUrl,
  listBookingEvents,
  listCustomerVehicles,
  listDriverDocuments,
  listPricingRules,
  listPromotionalCampaigns,
  listServiceAreas,
  subscribeDriverLocation,
  type RazorpayClientConfigStatus,
} from '../services/firestore';
import {
  buildOperationsAnalyticsReport,
  filterBookingsForReport,
  type ReportDateRange,
} from '../../server/services/reportingService';
import { LiveTripMap } from '../components/maps/LiveTripMap';
import type {
  AdminAuditLog,
  BookingEventRecord,
  BookingRecord,
  CustomerProfile,
  CustomerVehicle,
  DriverDocumentRecord,
  DriverEarningRecord,
  DriverLocationRecord,
  DriverPrivateInfo,
  DriverProfile,
  EmergencyIncidentRecord,
  EmergencyStatus,
  PaymentRecord,
  PayoutRecord,
  PricingRule,
  PromotionalCampaign,
  RefundRecord,
  ReviewRecord,
  ReviewStatus,
  ServiceArea,
  SupportTicketRecord,
  SupportTicketStatus,
  SystemSettingsRecord,
  UserProfile,
} from '../types/domain';
import { formatInr } from '../utils/validation';
import {
  Button,
  Card,
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  Modal,
  StatusLabel,
} from '../components/ui/Primitives';

type AdminSection =
  | 'overview'
  | 'live_ops'
  | 'drivers'
  | 'customers'
  | 'bookings'
  | 'payments'
  | 'payouts'
  | 'reviews'
  | 'reports'
  | 'incidents'
  | 'support'
  | 'pricing'
  | 'areas'
  | 'settings'
  | 'audit';

export function AdminDashboard() {
  const { firebaseUser, userProfile, setActivePortal, signOut } = useAuth();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [incidents, setIncidents] = useState<EmergencyIncidentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [driverEarnings, setDriverEarnings] = useState<DriverEarningRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [razorpayStatus, setRazorpayStatus] = useState<RazorpayClientConfigStatus | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Phase 5: Incident & Support Ticket Management Modals
  const [activeIncident, setActiveIncident] = useState<EmergencyIncidentRecord | null>(null);
  const [incidentNotes, setIncidentNotes] = useState('');
  const [updatingIncident, setUpdatingIncident] = useState(false);

  const [activeTicket, setActiveTicket] = useState<SupportTicketRecord | null>(null);
  const [ticketResolution, setTicketResolution] = useState('');
  const [updatingTicket, setUpdatingTicket] = useState(false);

  // Phase 6: Refund & Payout Processing Modals
  const [activeRefund, setActiveRefund] = useState<RefundRecord | null>(null);
  const [refundNotes, setRefundNotes] = useState('');
  const [executeGatewayRefund, setExecuteGatewayRefund] = useState(true);
  const [processingRefund, setProcessingRefund] = useState(false);

  const [activePayout, setActivePayout] = useState<PayoutRecord | null>(null);
  const [payoutRefOrReason, setPayoutRefOrReason] = useState('');
  const [processingPayout, setProcessingPayout] = useState(false);

  // Pricing Edit Modal (Full Controls)
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [ruleBase, setRuleBase] = useState('');
  const [ruleHourly, setRuleHourly] = useState('');
  const [ruleIncludedHours, setRuleIncludedHours] = useState('');
  const [ruleNightSurcharge, setRuleNightSurcharge] = useState('');
  const [rulePlatformFee, setRulePlatformFee] = useState('');
  const [ruleCommission, setRuleCommission] = useState('');
  const [ruleGst, setRuleGst] = useState('');
  const [ruleCancellationFee, setRuleCancellationFee] = useState('');
  const [ruleActive, setRuleActive] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // Phase 7: Reviews Moderation, Reports & Analytics, Campaigns & Platform Settings
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'flagged' | 'hidden'>('all');
  const [activeReview, setActiveReview] = useState<ReviewRecord | null>(null);
  const [reviewModNotes, setReviewModNotes] = useState('');
  const [moderatingReview, setModeratingReview] = useState(false);

  const [reportDateRange, setReportDateRange] = useState<ReportDateRange>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reportDriverFilter, setReportDriverFilter] = useState<string>('all');
  const [reportZoneFilter, setReportZoneFilter] = useState<string>('all');

  const [promoCampaigns, setPromoCampaigns] = useState<PromotionalCampaign[]>([]);
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromoId, setEditingPromoId] = useState<string | undefined>(undefined);
  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDescription, setPromoDescription] = useState('');
  const [promoDiscountPercent, setPromoDiscountPercent] = useState('15');
  const [promoMaxDiscount, setPromoMaxDiscount] = useState('250');
  const [promoMinBooking, setPromoMinBooking] = useState('499');
  const [promoValidUntil, setPromoValidUntil] = useState('2027-12-31');
  const [promoActive, setPromoActive] = useState(true);
  const [savingPromo, setSavingPromo] = useState(false);

  const [sysCity, setSysCity] = useState(DEFAULT_SYSTEM_SETTINGS.defaultCity);
  const [sysMatchWindow, setSysMatchWindow] = useState(
    String(DEFAULT_SYSTEM_SETTINGS.matchingWindowMinutes),
  );
  const [sysRadiusKm, setSysRadiusKm] = useState(
    String(DEFAULT_SYSTEM_SETTINGS.autoDispatchRadiusKm),
  );
  const [sysHelpline, setSysHelpline] = useState(DEFAULT_SYSTEM_SETTINGS.supportHelpline);
  const [sysAllowReg, setSysAllowReg] = useState(DEFAULT_SYSTEM_SETTINGS.allowNewRegistrations);
  const [sysNotice, setSysNotice] = useState('');
  const [savingSysSettings, setSavingSysSettings] = useState(false);
  const [sysSettingsSavedMsg, setSysSettingsSavedMsg] = useState<string | null>(null);

  // Driver Rejection Reason Modal
  const [rejectTarget, setRejectTarget] = useState<DriverProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Driver KYC & Document Review Modal
  const [reviewDriver, setReviewDriver] = useState<DriverProfile | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewPrivateInfo, setReviewPrivateInfo] = useState<DriverPrivateInfo | null>(null);
  const [reviewDocs, setReviewDocs] = useState<DriverDocumentRecord[]>([]);
  const [activePreviewUrl, setActivePreviewUrl] = useState<string | null>(null);
  const [activePreviewDoc, setActivePreviewDoc] = useState<DriverDocumentRecord | null>(null);
  const [docRejectReason, setDocRejectReason] = useState('');

  // Customer Details Modal
  const [inspectCustomerUser, setInspectCustomerUser] = useState<UserProfile | null>(null);
  const [inspectCustomerLoading, setInspectCustomerLoading] = useState(false);
  const [inspectCustomerProfile, setInspectCustomerProfile] = useState<CustomerProfile | null>(null);
  const [inspectCustomerVehicles, setInspectCustomerVehicles] = useState<CustomerVehicle[]>([]);

  // Phase 3: Manual Driver Assignment & Booking Timeline Inspection Modals
  const [assignTarget, setAssignTarget] = useState<BookingRecord | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);
  const [inspectBooking, setInspectBooking] = useState<BookingRecord | null>(null);
  const [inspectBookingEvents, setInspectBookingEvents] = useState<BookingEventRecord[]>([]);
  const [inspectBookingLoading, setInspectBookingLoading] = useState(false);
  const [inspectBookingDriverLoc, setInspectBookingDriverLoc] = useState<DriverLocationRecord | null>(
    null,
  );

  useEffect(() => {
    if (
      !inspectBooking?.assignedDriverId ||
      !['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
        inspectBooking.bookingStatus,
      )
    ) {
      setInspectBookingDriverLoc(null);
      return;
    }
    const unsub = subscribeDriverLocation(
      inspectBooking.assignedDriverId,
      (loc) => setInspectBookingDriverLoc(loc),
      () => setInspectBookingDriverLoc(null),
    );
    return () => {
      unsub();
      setInspectBookingDriverLoc(null);
    };
  }, [inspectBooking?.bookingId, inspectBooking?.assignedDriverId, inspectBooking?.bookingStatus]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        uList,
        dList,
        bList,
        pList,
        sList,
        aList,
        iList,
        tList,
        payList,
        earnList,
        payoutList,
        refundList,
        rzpStatus,
        revList,
        promoList,
        sysCfg,
      ] = await Promise.all([
        adminListUsers(),
        adminListDrivers(),
        adminListBookings(),
        listPricingRules(),
        listServiceAreas(),
        adminListAuditLogs(),
        adminListEmergencyIncidents(),
        adminListSupportTickets(),
        adminListPayments(),
        adminListDriverEarnings(),
        adminListPayouts(),
        adminListRefunds(),
        fetchRazorpayStatus(),
        adminListReviews(),
        listPromotionalCampaigns(false),
        fetchSystemSettings(),
      ]);
      setUsers(uList);
      setDrivers(dList);
      setBookings(bList);
      setPricingRules(pList);
      setServiceAreas(sList);
      setAuditLogs(aList);
      setIncidents(iList);
      setTickets(tList);
      setPayments(payList);
      setDriverEarnings(earnList);
      setPayouts(payoutList);
      setRefunds(refundList);
      setRazorpayStatus(rzpStatus);
      setReviews(revList);
      setPromoCampaigns(promoList);
      setSysCity(sysCfg.defaultCity);
      setSysMatchWindow(String(sysCfg.matchingWindowMinutes));
      setSysRadiusKm(String(sysCfg.autoDispatchRadiusKm));
      setSysHelpline(sysCfg.supportHelpline);
      setSysAllowReg(sysCfg.allowNewRegistrations);
      setSysNotice(sysCfg.maintenanceNotice || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin operations data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSeedDefaults = async () => {
    setSeeding(true);
    setError(null);
    try {
      await adminSeedHyderabadDefaults();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize Hyderabad defaults.');
    } finally {
      setSeeding(false);
    }
  };

  const handleVerifyDriver = async (
    driverId: string,
    status: DriverProfile['verificationStatus'],
    reason?: string,
  ) => {
    setError(null);
    try {
      await adminUpdateDriverVerification(driverId, status, reason);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver status.');
    }
  };

  const handleOpenRuleEditor = (rule: PricingRule) => {
    setEditingRule(rule);
    setRuleBase(String(rule.baseFareInr));
    setRuleHourly(String(rule.hourlyRateInr));
    setRuleIncludedHours(String(rule.includedHours));
    setRuleNightSurcharge(String(rule.nightSurchargeInr));
    setRulePlatformFee(String(rule.platformFeePercent));
    setRuleCommission(String(rule.commissionPercent));
    setRuleGst(String(rule.gstPercent));
    setRuleCancellationFee(String(rule.cancellationFeeInr));
    setRuleActive(rule.active);
  };

  const openDriverReviewModal = async (driver: DriverProfile) => {
    setReviewDriver(driver);
    setReviewLoading(true);
    setActivePreviewUrl(null);
    setActivePreviewDoc(null);
    setDocRejectReason('');
    try {
      const [priv, docs] = await Promise.all([
        fetchDriverPrivateInfo(driver.driverId),
        listDriverDocuments(driver.driverId),
      ]);
      setReviewPrivateInfo(priv);
      setReviewDocs(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver KYC documents.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handlePreviewAdminDoc = async (docItem: DriverDocumentRecord) => {
    setError(null);
    try {
      const url = await getDriverDocumentDownloadUrl(docItem.storagePath);
      setActivePreviewDoc(docItem);
      setActivePreviewUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document preview.');
    }
  };

  const handleReviewDocument = async (
    docItem: DriverDocumentRecord,
    status: 'verified' | 'rejected',
  ) => {
    setError(null);
    try {
      await adminReviewDriverDocument(
        docItem.documentId,
        docItem.driverId,
        status,
        status === 'rejected' ? docRejectReason || 'Document unreadable or mismatch' : undefined,
      );
      const updatedDocs = await listDriverDocuments(docItem.driverId);
      setReviewDocs(updatedDocs);
      setDocRejectReason('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update document review status.');
    }
  };

  const openCustomerInspectModal = async (user: UserProfile) => {
    setInspectCustomerUser(user);
    setInspectCustomerLoading(true);
    try {
      const [cust, vehs] = await Promise.all([
        fetchCustomerProfile(user.uid),
        listCustomerVehicles(user.uid),
      ]);
      setInspectCustomerProfile(cust);
      setInspectCustomerVehicles(vehs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer details.');
    } finally {
      setInspectCustomerLoading(false);
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    setSavingRule(true);
    setError(null);
    try {
      await adminUpdatePricingRule(editingRule, {
        baseFareInr: Number(ruleBase),
        hourlyRateInr: Number(ruleHourly),
        includedHours: Number(ruleIncludedHours),
        nightSurchargeInr: Number(ruleNightSurcharge),
        platformFeePercent: Number(rulePlatformFee),
        commissionPercent: Number(ruleCommission),
        gstPercent: Number(ruleGst),
        cancellationFeeInr: Number(ruleCancellationFee),
        active: ruleActive,
      });
      setEditingRule(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update pricing rule.');
    } finally {
      setSavingRule(false);
    }
  };

  const handleModerateReviewAction = async (
    nextStatus: ReviewStatus,
    dismissReport: boolean,
  ) => {
    if (!activeReview) return;
    setModeratingReview(true);
    setError(null);
    try {
      await adminModerateReview(activeReview.reviewId, nextStatus, dismissReport, reviewModNotes);
      setActiveReview(null);
      setReviewModNotes('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to moderate review.');
    } finally {
      setModeratingReview(false);
    }
  };

  const openPromoEditor = (promo?: PromotionalCampaign) => {
    if (promo) {
      setEditingPromoId(promo.campaignId);
      setPromoCode(promo.code);
      setPromoTitle(promo.title);
      setPromoDescription(promo.description);
      setPromoDiscountPercent(String(promo.discountPercent));
      setPromoMaxDiscount(String(promo.maxDiscountInr));
      setPromoMinBooking(String(promo.minBookingInr));
      setPromoValidUntil(promo.validUntil);
      setPromoActive(promo.active);
    } else {
      setEditingPromoId(undefined);
      setPromoCode('HYD15');
      setPromoTitle('Hyderabad Chauffeur Welcome Offer');
      setPromoDescription('Flat discount on your next verified DriveMithra chauffeur booking in Hyderabad.');
      setPromoDiscountPercent('15');
      setPromoMaxDiscount('250');
      setPromoMinBooking('499');
      setPromoValidUntil('2027-12-31');
      setPromoActive(true);
    }
    setPromoModalOpen(true);
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPromo(true);
    setError(null);
    try {
      await adminSavePromotionalCampaign(
        {
          code: promoCode.toUpperCase().trim(),
          title: promoTitle,
          description: promoDescription,
          discountPercent: Number(promoDiscountPercent),
          maxDiscountInr: Number(promoMaxDiscount),
          minBookingInr: Number(promoMinBooking),
          validUntil: promoValidUntil,
          active: promoActive,
        },
        editingPromoId,
      );
      setPromoModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save promotional campaign.');
    } finally {
      setSavingPromo(false);
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSysSettings(true);
    setSysSettingsSavedMsg(null);
    setError(null);
    try {
      await adminSaveSystemSettings({
        defaultCity: sysCity,
        matchingWindowMinutes: Number(sysMatchWindow),
        autoDispatchRadiusKm: Number(sysRadiusKm),
        supportHelpline: sysHelpline,
        allowNewRegistrations: sysAllowReg,
        maintenanceNotice: sysNotice,
      });
      setSysSettingsSavedMsg('Platform settings saved and recorded in audit logs.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save platform settings.');
    } finally {
      setSavingSysSettings(false);
    }
  };

  const openBookingInspectModal = async (booking: BookingRecord) => {
    setInspectBooking(booking);
    setInspectBookingLoading(true);
    setInspectBookingEvents([]);
    try {
      const events = await listBookingEvents(booking.bookingId);
      setInspectBookingEvents(events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load booking timeline events.');
    } finally {
      setInspectBookingLoading(false);
    }
  };

  const openManualAssignModal = (booking: BookingRecord) => {
    setAssignTarget(booking);
    const firstEligible = drivers.find(
      (d) => d.verificationStatus === 'verified' && d.availabilityStatus !== 'suspended',
    );
    setSelectedDriverId(firstEligible?.driverId ?? '');
    setAssignReason('');
  };

  const handleConfirmManualAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !selectedDriverId) return;
    const chosenDriver = drivers.find((d) => d.driverId === selectedDriverId);
    if (!chosenDriver) return;
    setAssigningDriver(true);
    setError(null);
    try {
      await adminManualAssignDriver(assignTarget, chosenDriver, assignReason);
      setAssignTarget(null);
      setSelectedDriverId('');
      setAssignReason('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to manually assign driver.');
    } finally {
      setAssigningDriver(false);
    }
  };

  const handleUpdateIncident = async (status: EmergencyStatus) => {
    if (!activeIncident) return;
    setUpdatingIncident(true);
    setError(null);
    try {
      await adminUpdateEmergencyIncident(activeIncident.incidentId, status, incidentNotes);
      setActiveIncident(null);
      setIncidentNotes('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update emergency incident.');
    } finally {
      setUpdatingIncident(false);
    }
  };

  const handleUpdateTicket = async (status: SupportTicketStatus) => {
    if (!activeTicket) return;
    setUpdatingTicket(true);
    setError(null);
    try {
      await adminResolveSupportTicket(activeTicket.ticketId, status, ticketResolution);
      setActiveTicket(null);
      setTicketResolution('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update support ticket.');
    } finally {
      setUpdatingTicket(false);
    }
  };

  const customerCount = users.filter((u) => u.role === 'customer').length;
  const verifiedDriversCount = drivers.filter((d) => d.verificationStatus === 'verified').length;
  const pendingDriversCount = drivers.filter(
    (d) => d.verificationStatus === 'pending' || d.verificationStatus === 'under_review',
  ).length;
  const onlineDriversCount = drivers.filter((d) => d.availabilityStatus === 'online').length;
  const activeBookingsCount = bookings.filter((b) =>
    ['requested', 'matching', 'accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
      b.bookingStatus,
    ),
  ).length;
  const openIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;

  const totalCapturedRevenueInr = payments
    .filter((p) => p.paymentStatus === 'captured')
    .reduce((sum, p) => sum + p.amount, 0);
  const totalCommissionInr = payments
    .filter((p) => p.paymentStatus === 'captured')
    .reduce((sum, p) => sum + (p.platformCommissionInr ?? 0), 0);
  const totalDriverNetEarningsInr = driverEarnings.reduce((sum, e) => sum + e.netEarnings, 0);
  const pendingPayoutsInr = payouts
    .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
    .reduce((sum, p) => sum + p.amount, 0);
  const openRefundsCount = refunds.filter((r) => r.status === 'requested').length;

  const handleProcessPayoutAction = async (
    nextStatus: 'approved' | 'processed' | 'rejected',
  ) => {
    if (!activePayout) return;
    setProcessingPayout(true);
    setError(null);
    try {
      await adminProcessPayout(activePayout, nextStatus, payoutRefOrReason);
      setActivePayout(null);
      setPayoutRefOrReason('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update driver payout.');
    } finally {
      setProcessingPayout(false);
    }
  };

  const handleProcessRefundAction = async (action: 'processed' | 'rejected') => {
    if (!activeRefund) return;
    setProcessingRefund(true);
    setError(null);
    try {
      await adminProcessRefund(
        activeRefund,
        action,
        refundNotes,
        action === 'processed' ? executeGatewayRefund : false,
      );
      setActiveRefund(null);
      setRefundNotes('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process refund.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const filteredDrivers = drivers.filter((d) => {
    const matchesSearch =
      !searchTerm ||
      d.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.serviceAreas.some((z) => z.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === 'all' || d.verificationStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredBookings = bookings.filter((b) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.bookingReference.toLowerCase().includes(q) ||
      b.pickupAddress.toLowerCase().includes(q) ||
      b.vehicleSummary.toLowerCase().includes(q) ||
      (b.assignedDriverName ?? '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || b.bookingStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredReportBookings = filterBookingsForReport(bookings, {
    dateRange: reportDateRange,
    status: reportStatusFilter,
    driverId: reportDriverFilter,
    zone: reportZoneFilter,
  });

  const analyticsReport = buildOperationsAnalyticsReport({
    bookings: filteredReportBookings,
    payments,
    driverEarnings,
    payouts,
    drivers,
    users,
    reviews,
  });

  const liveOpsBookings = bookings.filter((b) =>
    ['requested', 'matching', 'accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
      b.bookingStatus,
    ),
  );

  const filteredReviews = reviews.filter((r) => {
    if (reviewFilter === 'flagged') return r.reported;
    if (reviewFilter === 'hidden') return r.status === 'hidden';
    return true;
  });

  const navItems: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'live_ops', label: 'Live Operations', icon: Radio },
    { id: 'drivers', label: 'Drivers & KYC', icon: BadgeCheck },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'bookings', label: 'Bookings', icon: CalendarClock },
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
    { id: 'payouts', label: 'Earnings & Payouts', icon: Wallet },
    { id: 'reviews', label: 'Reviews Moderation', icon: Star },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'incidents', label: 'Safety & SOS', icon: ShieldAlert },
    { id: 'support', label: 'Support Tickets', icon: LifeBuoy },
    { id: 'pricing', label: 'Pricing Rules', icon: IndianRupee },
    { id: 'areas', label: 'Service Areas', icon: MapPin },
    { id: 'settings', label: 'Campaigns & Settings', icon: Settings },
    { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="lg:w-64 bg-[#0B1F3A] text-white shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-6 h-16 flex items-center gap-2.5 border-b border-white/10">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/10 border border-white/20 text-teal-300 text-[11px] font-extrabold tracking-tight">
              DM
            </span>
            <span className="text-lg font-bold tracking-tight font-display">
              DriveMithra Ops
            </span>
          </div>
          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setStatusFilter('all');
                  }}
                  className={`flex items-center gap-3 px-3.5 h-11 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
          <p className="text-xs text-slate-300 truncate">{firebaseUser?.email}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => setActivePortal('customer')}
            >
              Customer
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => setActivePortal('driver')}
            >
              Driver
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-slate-200 hover:bg-white/10 hover:text-white"
            onClick={() => setActivePortal('onboarding')}
          >
            Registration / Portals
          </Button>
          <Button variant="ghost" size="sm" className="w-full text-slate-200 hover:bg-white/10 hover:text-white" onClick={signOut}>
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Operations Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between gap-6">
          <div className="text-sm text-slate-500 whitespace-nowrap">
            <span>DriveMithra Admin</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-[#0B1F3A] capitalize">{section}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <Button variant="secondary" size="sm" onClick={handleSeedDefaults} disabled={seeding}>
              <Database className="w-4 h-4" />
              {seeding ? 'Syncing...' : 'Sync Hyderabad Defaults'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void loadAll()}>
              Refresh
            </Button>
          </div>
        </header>

        <main className="p-6 space-y-6 max-w-7xl w-full">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : (
            <>
              {section === 'overview' ? (
                <div className="space-y-6">
                  {/* KPI Row */}
                  <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4">
                    <Card>
                      <p className="text-xs text-slate-500">Customers</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                        {customerCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Total Drivers</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                        {drivers.length}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Verified Drivers</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0D9488] mt-1">
                        {verifiedDriversCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Pending KYC</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                        {pendingDriversCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Online Now</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8] mt-1">
                        {onlineDriversCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Active Bookings</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                        {activeBookingsCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Open SOS Alerts</p>
                      <p
                        className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                          openIncidentsCount > 0 ? 'text-red-700' : 'text-[#0D9488]'
                        }`}
                      >
                        {openIncidentsCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Open Tickets</p>
                      <p
                        className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                          openTicketsCount > 0 ? 'text-amber-700' : 'text-[#0B1F3A]'
                        }`}
                      >
                        {openTicketsCount}
                      </p>
                    </Card>
                  </div>

                  {/* Financial KPI Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                      <p className="text-xs text-slate-500">Captured Revenue (INR)</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                        {formatInr(totalCapturedRevenueInr)}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Platform Commission</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#0D9488] mt-1">
                        {formatInr(totalCommissionInr)}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Driver Net Credited</p>
                      <p className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8] mt-1">
                        {formatInr(totalDriverNetEarningsInr)}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Pending Payouts · Refunds</p>
                      <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                        {formatInr(pendingPayoutsInr)}{' '}
                        <span className="text-xs font-sans font-normal text-slate-500">
                          ({openRefundsCount} refund{openRefundsCount === 1 ? '' : 's'})
                        </span>
                      </p>
                    </Card>
                  </div>

                  {/* Integration & Platform Status */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card>
                      <div className="flex items-center gap-2 mb-4">
                        <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
                        <h2 className="text-base font-semibold text-[#0B1F3A]">
                          Platform Infrastructure Checklist
                        </h2>
                      </div>
                      <ul className="space-y-2.5 text-sm text-slate-700">
                        <li className="flex items-center justify-between">
                          <span>Firebase Auth & Firestore Database</span>
                          <StatusLabel tone="success" label="Connected" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Firestore Security Rules (PII & Financial Guard)</span>
                          <StatusLabel tone="success" label="Deployed" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Google Maps Platform (Routes / Live Tracking)</span>
                          <StatusLabel tone="success" label="Connected" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Razorpay INR Gateway ({razorpayStatus?.mode ?? 'checking'})</span>
                          <StatusLabel
                            tone={razorpayStatus?.configured ? 'success' : 'warning'}
                            label={
                              razorpayStatus?.configured
                                ? `Connected (${razorpayStatus.mode})`
                                : 'Secrets Needed'
                            }
                          />
                        </li>
                      </ul>
                    </Card>

                    <Card>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <Activity className="w-5 h-5 text-[#1D4ED8]" />
                          <h2 className="text-base font-semibold text-[#0B1F3A]">
                            Pending Driver Approvals
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSection('drivers')}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Open Queue
                        </button>
                      </div>
                      {drivers.filter(
                        (d) =>
                          d.verificationStatus === 'pending' ||
                          d.verificationStatus === 'under_review',
                      ).length === 0 ? (
                        <p className="text-sm text-slate-500">
                          No drivers currently awaiting verification review.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {drivers
                            .filter(
                              (d) =>
                                d.verificationStatus === 'pending' ||
                                d.verificationStatus === 'under_review',
                            )
                            .slice(0, 4)
                            .map((d) => (
                              <div key={d.driverId} className="py-3 flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-medium text-slate-900">
                                    {d.fullName}{' '}
                                    <span className="text-xs text-slate-500">
                                      ({d.verificationStatus.replace('_', ' ')})
                                    </span>
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {d.experienceYears} yrs · {d.serviceAreas.slice(0, 2).join(', ')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => void openDriverReviewModal(d)}
                                  >
                                    Review Docs
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="accent"
                                    onClick={() => handleVerifyDriver(d.driverId, 'verified')}
                                  >
                                    Approve
                                  </Button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              ) : null}

              {section === 'drivers' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search drivers or Hyderabad zones..."
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(
                        ['all', 'pending', 'under_review', 'verified', 'rejected', 'suspended'] as const
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                            statusFilter === st
                              ? 'bg-white text-[#0B1F3A] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <DataTable
                    rows={filteredDrivers}
                    rowKey={(d) => d.driverId}
                    emptyTitle="No drivers match filters"
                    columns={[
                      {
                        key: 'name',
                        header: 'Driver',
                        render: (d) => (
                          <div>
                            <p className="font-medium text-slate-900">{d.fullName}</p>
                            <p className="text-xs text-slate-500">{d.languages.join(', ')}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'zones',
                        header: 'Service Areas',
                        render: (d) => (
                          <span className="text-xs text-slate-600">
                            {d.serviceAreas.slice(0, 3).join(' · ')}
                          </span>
                        ),
                      },
                      {
                        key: 'exp',
                        header: 'Exp',
                        align: 'right',
                        render: (d) => <span className="font-mono">{d.experienceYears}y</span>,
                      },
                      {
                        key: 'status',
                        header: 'Verification',
                        render: (d) => (
                          <StatusLabel
                            tone={
                              d.verificationStatus === 'verified'
                                ? 'success'
                                : d.verificationStatus === 'pending' ||
                                    d.verificationStatus === 'under_review'
                                  ? 'warning'
                                  : 'danger'
                            }
                            label={d.verificationStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        align: 'right',
                        render: (d) => (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void openDriverReviewModal(d)}
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              KYC Docs
                            </Button>
                            {d.verificationStatus !== 'verified' ? (
                              <Button
                                size="sm"
                                variant="accent"
                                onClick={() => handleVerifyDriver(d.driverId, 'verified')}
                              >
                                {d.verificationStatus === 'suspended' ||
                                d.verificationStatus === 'rejected'
                                  ? 'Reactivate'
                                  : 'Verify'}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleVerifyDriver(d.driverId, 'suspended')}
                              >
                                Suspend
                              </Button>
                            )}
                            {d.verificationStatus !== 'rejected' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setRejectTarget(d);
                                  setRejectReason('');
                                }}
                              >
                                Reject
                              </Button>
                            ) : null}
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}

              {section === 'customers' ? (
                <DataTable
                  rows={users.filter((u) => u.role === 'customer')}
                  rowKey={(u) => u.uid}
                  emptyTitle="No customers registered yet"
                  columns={[
                    {
                      key: 'name',
                      header: 'Customer Name',
                      render: (u) => <span className="font-medium text-slate-900">{u.fullName}</span>,
                    },
                    {
                      key: 'city',
                      header: 'City',
                      render: (u) => <span>{u.city}</span>,
                    },
                    {
                      key: 'status',
                      header: 'Account Status',
                      render: (u) => (
                        <StatusLabel
                          tone={u.accountStatus === 'active' ? 'success' : 'warning'}
                          label={u.accountStatus}
                        />
                      ),
                    },
                    {
                      key: 'uid',
                      header: 'UID',
                      render: (u) => <span className="font-mono text-xs text-slate-500">{u.uid}</span>,
                    },
                    {
                      key: 'inspect',
                      header: 'Details',
                      align: 'right',
                      render: (u) => (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void openCustomerInspectModal(u)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </Button>
                      ),
                    },
                  ]}
                />
              ) : null}

              {section === 'bookings' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search booking ref, pickup area, vehicle, driver..."
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(
                        [
                          'all',
                          'requested',
                          'matching',
                          'accepted',
                          'driver_arriving',
                          'arrived',
                          'in_progress',
                          'completed',
                          'cancelled',
                          'expired',
                        ] as const
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                            statusFilter === st
                              ? 'bg-white text-[#0B1F3A] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <DataTable
                    rows={filteredBookings}
                    rowKey={(b) => b.bookingId}
                    emptyTitle="No bookings match current filters"
                    columns={[
                      {
                        key: 'ref',
                        header: 'Reference',
                        render: (b) => (
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                              {b.bookingReference}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {b.bookingType.replace('_', ' ')}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'vehicle',
                        header: 'Vehicle & Schedule',
                        render: (b) => (
                          <div>
                            <p className="font-medium text-slate-900 text-xs">{b.vehicleSummary}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {b.bookingDate} · {b.pickupTime} ({b.estimatedDurationHours}h)
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'pickup',
                        header: 'Pickup',
                        render: (b) => (
                          <span className="text-xs text-slate-600 line-clamp-2 max-w-[220px]">
                            {b.pickupAddress}
                          </span>
                        ),
                      },
                      {
                        key: 'driver',
                        header: 'Assigned Driver',
                        render: (b) => (
                          <span className="text-xs text-slate-700 font-medium">
                            {b.assignedDriverName || 'Unassigned'}
                          </span>
                        ),
                      },
                      {
                        key: 'fare',
                        header: 'Fare',
                        align: 'right',
                        render: (b) => (
                          <div className="text-right">
                            <span className="font-mono tabular-nums">
                              {formatInr(b.finalFare ?? b.estimatedFare)}
                            </span>
                            {b.actualDurationMinutes ? (
                              <p className="text-[10px] text-slate-500 tabular-nums">
                                {b.actualDurationMinutes}m final
                              </p>
                            ) : null}
                          </div>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (b) => (
                          <StatusLabel
                            tone={
                              b.bookingStatus === 'accepted' || b.bookingStatus === 'completed'
                                ? 'success'
                                : b.bookingStatus === 'cancelled' || b.bookingStatus === 'expired'
                                  ? 'danger'
                                  : 'info'
                            }
                            label={b.bookingStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        align: 'right',
                        render: (b) => (
                          <div className="flex items-center justify-end gap-2">
                            {['requested', 'matching'].includes(b.bookingStatus) ? (
                              <Button
                                size="sm"
                                variant="accent"
                                onClick={() => openManualAssignModal(b)}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Assign Driver
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void openBookingInspectModal(b)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
                                b.bookingStatus,
                              )
                                ? 'Live Map & Inspect'
                                : 'Inspect'}
                            </Button>
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}

              {section === 'incidents' ? (
                <DataTable
                  rows={incidents}
                  rowKey={(i) => i.incidentId}
                  emptyTitle="No emergency or safety incidents reported"
                  emptyDescription="Any SOS alert or safety incident triggered by customers or drivers appears here immediately."
                  columns={[
                    {
                      key: 'reporter',
                      header: 'Reporter',
                      render: (i) => (
                        <div>
                          <p className="font-medium text-slate-900 text-xs">{i.reporterName}</p>
                          <p className="text-[11px] text-slate-500 capitalize">{i.reporterRole}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'type',
                      header: 'Type & Severity',
                      render: (i) => (
                        <div>
                          <p className="text-xs font-semibold text-[#0B1F3A] uppercase">
                            {i.incidentType.replace('_', ' ')}
                          </p>
                          <p className="text-[11px] text-red-700 capitalize">{i.severity}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'booking',
                      header: 'Booking',
                      render: (i) => (
                        <span className="font-mono text-xs text-slate-700">
                          {i.bookingReference || 'General'}
                        </span>
                      ),
                    },
                    {
                      key: 'desc',
                      header: 'Description',
                      render: (i) => (
                        <span className="text-xs text-slate-600 line-clamp-2 max-w-[240px]">
                          {i.description}
                        </span>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (i) => (
                        <StatusLabel
                          tone={
                            i.status === 'resolved'
                              ? 'success'
                              : i.status === 'acknowledged'
                                ? 'warning'
                                : 'danger'
                          }
                          label={i.status}
                        />
                      ),
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      align: 'right',
                      render: (i) => (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setActiveIncident(i);
                            setIncidentNotes(i.adminNotes ?? '');
                          }}
                        >
                          Respond
                        </Button>
                      ),
                    },
                  ]}
                />
              ) : null}

              {section === 'support' ? (
                <DataTable
                  rows={tickets}
                  rowKey={(t) => t.ticketId}
                  emptyTitle="No support tickets submitted yet"
                  emptyDescription="Customer and chauffeur support requests appear here for Operations resolution."
                  columns={[
                    {
                      key: 'user',
                      header: 'Submitted By',
                      render: (t) => (
                        <div>
                          <p className="font-medium text-slate-900 text-xs">{t.userName}</p>
                          <p className="text-[11px] text-slate-500 capitalize">{t.userRole}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'category',
                      header: 'Category',
                      render: (t) => (
                        <span className="text-xs capitalize text-slate-700">
                          {t.category.replace('_', ' ')}
                        </span>
                      ),
                    },
                    {
                      key: 'subject',
                      header: 'Subject & Booking',
                      render: (t) => (
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{t.subject}</p>
                          {t.bookingReference ? (
                            <p className="text-[11px] font-mono text-slate-500">
                              {t.bookingReference}
                            </p>
                          ) : null}
                        </div>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (t) => (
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
                      ),
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      align: 'right',
                      render: (t) => (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setActiveTicket(t);
                            setTicketResolution(t.adminResolution ?? '');
                          }}
                        >
                          Manage
                        </Button>
                      ),
                    },
                  ]}
                />
              ) : null}

              {section === 'pricing' ? (
                <DataTable
                  rows={pricingRules}
                  rowKey={(r) => r.ruleId}
                  columns={[
                    {
                      key: 'label',
                      header: 'Category',
                      render: (r) => <span className="font-medium text-slate-900">{r.label}</span>,
                    },
                    {
                      key: 'base',
                      header: 'Base Fare',
                      align: 'right',
                      render: (r) => <span className="font-mono">{formatInr(r.baseFareInr)}</span>,
                    },
                    {
                      key: 'hourly',
                      header: 'Extra Hr',
                      align: 'right',
                      render: (r) => <span className="font-mono">{formatInr(r.hourlyRateInr)}</span>,
                    },
                    {
                      key: 'commission',
                      header: 'Commission',
                      align: 'right',
                      render: (r) => <span className="font-mono">{r.commissionPercent}%</span>,
                    },
                    {
                      key: 'edit',
                      header: 'Configure',
                      align: 'right',
                      render: (r) => (
                        <Button size="sm" variant="secondary" onClick={() => handleOpenRuleEditor(r)}>
                          Edit
                        </Button>
                      ),
                    },
                  ]}
                />
              ) : null}

              {section === 'areas' ? (
                <DataTable
                  rows={serviceAreas}
                  rowKey={(a) => a.areaId}
                  columns={[
                    {
                      key: 'zone',
                      header: 'Zone Name',
                      render: (a) => <span className="font-medium text-slate-900">{a.zoneName}</span>,
                    },
                    {
                      key: 'city',
                      header: 'City / State',
                      render: (a) => <span>{a.city}, {a.state}</span>,
                    },
                    {
                      key: 'radius',
                      header: 'Radius',
                      align: 'right',
                      render: (a) => <span className="font-mono">{a.radiusKm} km</span>,
                    },
                    {
                      key: 'active',
                      header: 'Status',
                      render: (a) => (
                        <StatusLabel
                          tone={a.active ? 'success' : 'neutral'}
                          label={a.active ? 'Active' : 'Paused'}
                        />
                      ),
                    },
                    {
                      key: 'toggle',
                      header: 'Action',
                      align: 'right',
                      render: (a) => (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void adminToggleServiceArea(a).then(loadAll)}
                        >
                          {a.active ? 'Pause' : 'Enable'}
                        </Button>
                      ),
                    },
                  ]}
                />
              ) : null}

              {section === 'payments' ? (
                <div className="space-y-6">
                  <Card className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#0B1F3A]">
                        Razorpay Gateway & Customer Payment Ledger
                      </h2>
                      <p className="text-xs text-slate-500">
                        Mode:{' '}
                        <span className="font-mono font-semibold">
                          {razorpayStatus?.configured
                            ? `LIVE KEYS ACTIVE (${razorpayStatus.mode})`
                            : 'NOT CONFIGURED (Set RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET)'}
                        </span>{' '}
                        · Webhook:{' '}
                        <span className="font-mono">
                          {razorpayStatus?.webhookConfigured ? 'Verified' : 'Optional/Pending'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs tabular-nums">
                      <span>
                        Captured:{' '}
                        <strong className="font-mono text-[#0B1F3A]">
                          {formatInr(totalCapturedRevenueInr)}
                        </strong>
                      </span>
                      <span>
                        Commission:{' '}
                        <strong className="font-mono text-[#0D9488]">
                          {formatInr(totalCommissionInr)}
                        </strong>
                      </span>
                    </div>
                  </Card>

                  <DataTable
                    rows={payments}
                    rowKey={(p) => p.paymentId}
                    emptyTitle="No customer payment records yet"
                    emptyDescription="Verified Razorpay orders, captures, receipts, and itemized tax breakdowns appear here."
                    columns={[
                      {
                        key: 'booking',
                        header: 'Booking / Receipt',
                        render: (p) => (
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                              {p.bookingReference}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {p.receiptNumber || p.gatewayOrderId || p.paymentId}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'method',
                        header: 'Gateway / Method',
                        render: (p) => (
                          <div>
                            <p className="text-xs font-medium uppercase text-slate-800">
                              {p.paymentMethod || 'razorpay'}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {p.gatewayPaymentId || 'Order created'}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'breakdown',
                        header: 'Sub + Fee + GST',
                        render: (p) => (
                          <span className="font-mono text-xs text-slate-600 tabular-nums">
                            {formatInr(p.rideSubtotalInr ?? 0)} + {formatInr(p.platformFeeInr ?? 0)} +{' '}
                            {formatInr(p.gstInr ?? 0)}
                          </span>
                        ),
                      },
                      {
                        key: 'amount',
                        header: 'Amount',
                        align: 'right',
                        render: (p) => (
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatInr(p.amount)}
                          </span>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (p) => (
                          <StatusLabel
                            tone={
                              p.paymentStatus === 'captured'
                                ? 'success'
                                : p.paymentStatus === 'failed'
                                  ? 'danger'
                                  : p.paymentStatus === 'refunded'
                                    ? 'neutral'
                                    : 'warning'
                            }
                            label={p.paymentStatus}
                          />
                        ),
                      },
                      {
                        key: 'receipt',
                        header: 'Invoice',
                        align: 'right',
                        render: (p) => {
                          const b = bookings.find((bk) => bk.bookingId === p.bookingId);
                          return b && p.paymentStatus !== 'created' && p.paymentStatus !== 'failed' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => downloadBookingReceiptHtml(b, p)}
                            >
                              <Download className="w-3.5 h-3.5" />
                              HTML
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          );
                        },
                      },
                    ]}
                  />

                  <div className="space-y-2">
                    <h2 className="text-base font-semibold text-[#0B1F3A]">
                      Customer Refund Queue ({refunds.length})
                    </h2>
                    <DataTable
                      rows={refunds}
                      rowKey={(r) => r.refundId}
                      emptyTitle="No refund requests"
                      emptyDescription="Customer refund requests submitted after completed payments appear here for review."
                      columns={[
                        {
                          key: 'ref',
                          header: 'Booking / Refund ID',
                          render: (r) => (
                            <div>
                              <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                                {r.bookingReference}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">{r.refundId}</p>
                            </div>
                          ),
                        },
                        {
                          key: 'reason',
                          header: 'Customer Reason',
                          render: (r) => <p className="text-xs text-slate-700 max-w-md">{r.reason}</p>,
                        },
                        {
                          key: 'amount',
                          header: 'Amount',
                          align: 'right',
                          render: (r) => (
                            <span className="font-mono font-bold tabular-nums">
                              {formatInr(r.amount)}
                            </span>
                          ),
                        },
                        {
                          key: 'status',
                          header: 'Status',
                          render: (r) => (
                            <StatusLabel
                              tone={
                                r.status === 'processed'
                                  ? 'success'
                                  : r.status === 'rejected'
                                    ? 'danger'
                                    : 'warning'
                              }
                              label={r.status}
                            />
                          ),
                        },
                        {
                          key: 'manage',
                          header: 'Actions',
                          align: 'right',
                          render: (r) => (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setActiveRefund(r);
                                setRefundNotes(r.adminNotes ?? '');
                                setExecuteGatewayRefund(Boolean(razorpayStatus?.configured));
                              }}
                            >
                              Manage
                            </Button>
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              ) : null}

              {section === 'payouts' ? (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#0B1F3A]">
                        Chauffeur Payout Settlement Queue
                      </h2>
                      <p className="text-xs text-slate-500">
                        Approve driver withdrawal requests, record bank/UPI UTR numbers, or export CSV payout sheets
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={payouts.length === 0}
                      onClick={() => downloadPayoutsCsv(payouts)}
                    >
                      <Download className="w-4 h-4" />
                      Export Payouts CSV
                    </Button>
                  </div>

                  <DataTable
                    rows={payouts}
                    rowKey={(p) => p.payoutId}
                    emptyTitle="No driver payout requests yet"
                    emptyDescription="When verified drivers request settlement of available earnings (min ₹100), requests appear here."
                    columns={[
                      {
                        key: 'driver',
                        header: 'Chauffeur / Payout ID',
                        render: (p) => (
                          <div>
                            <p className="text-xs font-semibold text-slate-900">{p.driverName}</p>
                            <p className="text-[11px] font-mono text-slate-500">{p.payoutId}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'method',
                        header: 'Method & Account',
                        render: (p) => (
                          <div>
                            <p className="text-xs uppercase font-medium text-slate-800">
                              {p.payoutMethod}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">{p.accountHint}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'trips',
                        header: 'Trips',
                        align: 'right',
                        render: (p) => (
                          <span className="font-mono text-xs">{p.earningIds.length}</span>
                        ),
                      },
                      {
                        key: 'amount',
                        header: 'Amount',
                        align: 'right',
                        render: (p) => (
                          <span className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                            {formatInr(p.amount)}
                          </span>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status / UTR',
                        render: (p) => (
                          <div>
                            <StatusLabel
                              tone={
                                p.payoutStatus === 'processed'
                                  ? 'success'
                                  : p.payoutStatus === 'rejected'
                                    ? 'danger'
                                    : p.payoutStatus === 'approved'
                                      ? 'info'
                                      : 'warning'
                              }
                              label={p.payoutStatus}
                            />
                            {p.transactionReference ? (
                              <p className="text-[11px] font-mono text-emerald-700 mt-0.5">
                                {p.transactionReference}
                              </p>
                            ) : null}
                          </div>
                        ),
                      },
                      {
                        key: 'manage',
                        header: 'Actions',
                        align: 'right',
                        render: (p) => (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setActivePayout(p);
                              setPayoutRefOrReason(
                                p.transactionReference || p.rejectionReason || '',
                              );
                            }}
                          >
                            Manage
                          </Button>
                        ),
                      },
                    ]}
                  />

                  <div className="space-y-2">
                    <h2 className="text-base font-semibold text-[#0B1F3A]">
                      Driver Earnings Ledger ({driverEarnings.length})
                    </h2>
                    <DataTable
                      rows={driverEarnings}
                      rowKey={(e) => e.earningId}
                      emptyTitle="No driver earnings credited yet"
                      emptyDescription="Per-trip chauffeur net earnings are recorded automatically upon Razorpay payment capture."
                      columns={[
                        {
                          key: 'booking',
                          header: 'Booking',
                          render: (e) => (
                            <span className="font-mono text-xs font-semibold text-[#0B1F3A]">
                              {e.bookingReference}
                            </span>
                          ),
                        },
                        {
                          key: 'driver',
                          header: 'Driver ID',
                          render: (e) => (
                            <span className="font-mono text-xs text-slate-600">
                              {e.driverId.slice(0, 12)}
                            </span>
                          ),
                        },
                        {
                          key: 'gross',
                          header: 'Gross',
                          align: 'right',
                          render: (e) => <span className="font-mono">{formatInr(e.grossFare)}</span>,
                        },
                        {
                          key: 'comm',
                          header: 'Commission',
                          align: 'right',
                          render: (e) => (
                            <span className="font-mono text-slate-600">
                              -{formatInr(e.platformCommission)}
                            </span>
                          ),
                        },
                        {
                          key: 'net',
                          header: 'Net',
                          align: 'right',
                          render: (e) => (
                            <span className="font-mono font-bold text-[#0D9488]">
                              {formatInr(e.netEarnings)}
                            </span>
                          ),
                        },
                        {
                          key: 'status',
                          header: 'Settlement',
                          render: (e) => (
                            <StatusLabel
                              tone={e.earningStatus === 'paid_out' ? 'success' : 'info'}
                              label={e.earningStatus.replace('_', ' ')}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              ) : null}

              {section === 'live_ops' ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card>
                      <p className="text-xs text-slate-500">Live Dispatch Queue</p>
                      <p className="text-2xl font-bold font-mono text-[#0B1F3A] mt-1">
                        {
                          liveOpsBookings.filter((b) =>
                            ['requested', 'matching'].includes(b.bookingStatus),
                          ).length
                        }
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Active Chauffeur Trips</p>
                      <p className="text-2xl font-bold font-mono text-[#0D9488] mt-1">
                        {
                          liveOpsBookings.filter((b) =>
                            ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
                              b.bookingStatus,
                            ),
                          ).length
                        }
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Online Verified Drivers</p>
                      <p className="text-2xl font-bold font-mono text-[#1D4ED8] mt-1">
                        {onlineDriversCount}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Flagged SOS Alerts</p>
                      <p
                        className={`text-2xl font-bold font-mono mt-1 ${
                          openIncidentsCount > 0 ? 'text-red-700' : 'text-[#0D9488]'
                        }`}
                      >
                        {openIncidentsCount}
                      </p>
                    </Card>
                  </div>

                  <DataTable
                    rows={liveOpsBookings}
                    rowKey={(b) => b.bookingId}
                    emptyTitle="No active bookings in live dispatch"
                    emptyDescription="Requests awaiting matching or trips currently en route / in progress appear here in real time."
                    columns={[
                      {
                        key: 'ref',
                        header: 'Booking',
                        render: (b) => (
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                              {b.bookingReference}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {b.bookingType.replace('_', ' ')} · {b.bookingDate} {b.pickupTime}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'area',
                        header: 'Pickup & Vehicle',
                        render: (b) => (
                          <div>
                            <p className="text-xs font-medium text-slate-900">
                              {b.pickupArea || 'Hyderabad'} · {b.vehicleSummary}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                              {b.pickupAddress}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'driver',
                        header: 'Chauffeur',
                        render: (b) => (
                          <div>
                            <p className="text-xs font-medium text-slate-800">
                              {b.assignedDriverName || 'Awaiting Acceptance'}
                            </p>
                            {b.preferredDriverName && !b.assignedDriverId ? (
                              <p className="text-[11px] text-[#1D4ED8]">
                                Preferred: {b.preferredDriverName}
                              </p>
                            ) : null}
                          </div>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Live Status',
                        render: (b) => (
                          <StatusLabel
                            tone={
                              b.bookingStatus === 'in_progress'
                                ? 'success'
                                : ['requested', 'matching'].includes(b.bookingStatus)
                                  ? 'warning'
                                  : 'info'
                            }
                            label={b.bookingStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      {
                        key: 'actions',
                        header: 'Operations',
                        align: 'right',
                        render: (b) => (
                          <div className="flex items-center justify-end gap-2">
                            {['requested', 'matching'].includes(b.bookingStatus) ? (
                              <Button
                                size="sm"
                                variant="accent"
                                onClick={() => openManualAssignModal(b)}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Assign Driver
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void openBookingInspectModal(b)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect & Map
                            </Button>
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}

              {section === 'reviews' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#0B1F3A]">
                        Customer Reviews & Moderation ({reviews.length})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Inspect customer ratings, review flagged disputes, hide abusive reviews, or clear false flags
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(
                        [
                          ['all', 'All Reviews'],
                          ['flagged', 'Flagged Reports'],
                          ['hidden', 'Hidden'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setReviewFilter(key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                            reviewFilter === key
                              ? 'bg-white text-[#0B1F3A] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <DataTable
                    rows={filteredReviews}
                    rowKey={(r) => r.reviewId}
                    emptyTitle="No reviews match this filter"
                    emptyDescription="Verified customer ratings and flagged reports appear here for moderation."
                    columns={[
                      {
                        key: 'trip',
                        header: 'Booking / Chauffeur',
                        render: (r) => (
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                              {r.bookingReference}
                            </p>
                            <p className="text-xs text-slate-600">
                              {r.customerName} → {r.driverName}
                            </p>
                          </div>
                        ),
                      },
                      {
                        key: 'rating',
                        header: 'Rating & Feedback',
                        render: (r) => (
                          <div className="max-w-md space-y-1">
                            <p className="text-xs font-semibold text-amber-700 font-mono">
                              {r.rating}★ {r.tags.length > 0 ? `· ${r.tags.join(', ')}` : ''}
                            </p>
                            <p className="text-xs text-slate-700">{r.comment}</p>
                            {r.reported && r.reportReason ? (
                              <p className="text-[11px] text-red-700 font-medium">
                                Flag reason: {r.reportReason}
                              </p>
                            ) : null}
                          </div>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (r) => (
                          <div className="flex flex-col gap-1 items-start">
                            <StatusLabel
                              tone={r.status === 'published' ? 'success' : 'neutral'}
                              label={r.status}
                            />
                            {r.reported ? <StatusLabel tone="danger" label="Flagged" /> : null}
                          </div>
                        ),
                      },
                      {
                        key: 'moderate',
                        header: 'Action',
                        align: 'right',
                        render: (r) => (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setActiveReview(r);
                              setReviewModNotes(r.adminNotes ?? '');
                            }}
                          >
                            Moderate
                          </Button>
                        ),
                      },
                    ]}
                  />
                </div>
              ) : null}

              {section === 'reports' ? (
                <div className="space-y-6">
                  <Card className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-[#0B1F3A]">
                          Hyderabad Operations Analytics & CSV Exports
                        </h2>
                        <p className="text-xs text-slate-500">
                          Filter bookings by date window, status, chauffeur, or zone and download structured CSV reports
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => downloadBookingsReportCsv(filteredReportBookings)}
                        >
                          <Download className="w-3.5 h-3.5" />
                          Bookings CSV
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => downloadRevenueReportCsv(payments)}
                        >
                          <Download className="w-3.5 h-3.5" />
                          Revenue CSV
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            downloadDriverPerformanceCsv(analyticsReport.driverPerformance)
                          }
                        >
                          <Download className="w-3.5 h-3.5" />
                          Driver Perf CSV
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => downloadPayoutsCsv(payouts)}
                        >
                          <Download className="w-3.5 h-3.5" />
                          Payouts CSV
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Date Range (IST)
                        </label>
                        <select
                          value={reportDateRange}
                          onChange={(e) => setReportDateRange(e.target.value as ReportDateRange)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                        >
                          <option value="all">All Time</option>
                          <option value="today">Today</option>
                          <option value="7d">Last 7 Days</option>
                          <option value="30d">Last 30 Days</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Booking Status
                        </label>
                        <select
                          value={reportStatusFilter}
                          onChange={(e) => setReportStatusFilter(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                        >
                          <option value="all">All Statuses</option>
                          {[
                            'requested',
                            'matching',
                            'accepted',
                            'in_progress',
                            'completed',
                            'payment_completed',
                            'cancelled',
                            'expired',
                            'refunded',
                          ].map((s) => (
                            <option key={s} value={s}>
                              {s.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Chauffeur
                        </label>
                        <select
                          value={reportDriverFilter}
                          onChange={(e) => setReportDriverFilter(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                        >
                          <option value="all">All Drivers</option>
                          {drivers.map((d) => (
                            <option key={d.driverId} value={d.driverId}>
                              {d.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Hyderabad Zone
                        </label>
                        <select
                          value={reportZoneFilter}
                          onChange={(e) => setReportZoneFilter(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                        >
                          <option value="all">All Zones</option>
                          {serviceAreas.map((a) => (
                            <option key={a.areaId} value={a.zoneName}>
                              {a.zoneName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </Card>

                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    <Card>
                      <p className="text-xs text-slate-500">Filtered Bookings</p>
                      <p className="text-2xl font-bold font-mono text-[#0B1F3A] mt-1">
                        {analyticsReport.totalBookings}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Completion Rate</p>
                      <p className="text-2xl font-bold font-mono text-[#0D9488] mt-1">
                        {analyticsReport.completionRatePercent}%
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Cancellation Rate</p>
                      <p className="text-2xl font-bold font-mono text-amber-700 mt-1">
                        {analyticsReport.cancellationRatePercent}%
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Gross Booking Value</p>
                      <p className="text-xl font-bold font-mono text-[#0B1F3A] mt-1">
                        {formatInr(analyticsReport.grossBookingValueInr)}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Captured Revenue</p>
                      <p className="text-xl font-bold font-mono text-[#1D4ED8] mt-1">
                        {formatInr(analyticsReport.capturedRevenueInr)}
                      </p>
                    </Card>
                    <Card>
                      <p className="text-xs text-slate-500">Platform Commission</p>
                      <p className="text-xl font-bold font-mono text-[#0D9488] mt-1">
                        {formatInr(analyticsReport.platformCommissionInr)}
                      </p>
                    </Card>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-[#0B1F3A]">
                      Driver Performance ({analyticsReport.driverPerformance.length})
                    </h3>
                    <DataTable
                      rows={analyticsReport.driverPerformance}
                      rowKey={(r) => r.driverId}
                      emptyTitle="No driver performance data for current filters"
                      columns={[
                        {
                          key: 'name',
                          header: 'Chauffeur',
                          render: (r) => <span className="font-medium text-slate-900">{r.fullName}</span>,
                        },
                        {
                          key: 'status',
                          header: 'Status',
                          render: (r) => (
                            <StatusLabel
                              tone={r.verificationStatus === 'verified' ? 'success' : 'warning'}
                              label={r.verificationStatus}
                            />
                          ),
                        },
                        {
                          key: 'trips',
                          header: 'Completed / Assigned',
                          align: 'right',
                          render: (r) => (
                            <span className="font-mono text-xs">
                              {r.completedTrips} / {r.assignedBookings}
                            </span>
                          ),
                        },
                        {
                          key: 'rating',
                          header: 'Avg Rating',
                          align: 'right',
                          render: (r) => (
                            <span className="font-mono text-xs text-amber-700 font-semibold">
                              {r.averageRating}★ ({r.reviewCount})
                            </span>
                          ),
                        },
                        {
                          key: 'net',
                          header: 'Net Credited',
                          align: 'right',
                          render: (r) => (
                            <span className="font-mono font-bold text-[#0D9488]">
                              {formatInr(r.netEarningsInr)}
                            </span>
                          ),
                        },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-[#0B1F3A]">
                        Customer Activity ({analyticsReport.customerActivity.length})
                      </h3>
                      <DataTable
                        rows={analyticsReport.customerActivity}
                        rowKey={(c) => c.customerId}
                        emptyTitle="No customer bookings match filters"
                        columns={[
                          {
                            key: 'cust',
                            header: 'Customer',
                            render: (c) => <span className="font-medium text-xs">{c.fullName}</span>,
                          },
                          {
                            key: 'trips',
                            header: 'Completed / Total',
                            align: 'right',
                            render: (c) => (
                              <span className="font-mono text-xs">
                                {c.completedTrips} / {c.totalBookings}
                              </span>
                            ),
                          },
                          {
                            key: 'spend',
                            header: 'Captured Spend',
                            align: 'right',
                            render: (c) => (
                              <span className="font-mono font-semibold text-[#0B1F3A]">
                                {formatInr(c.totalSpendInr)}
                              </span>
                            ),
                          },
                        ]}
                      />
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-[#0B1F3A]">
                        Hyderabad Zone Breakdown ({analyticsReport.zoneBreakdown.length})
                      </h3>
                      <DataTable
                        rows={analyticsReport.zoneBreakdown}
                        rowKey={(z) => z.zone}
                        emptyTitle="No zone activity yet"
                        columns={[
                          {
                            key: 'zone',
                            header: 'Zone',
                            render: (z) => <span className="font-medium text-xs">{z.zone}</span>,
                          },
                          {
                            key: 'count',
                            header: 'Completed / Total',
                            align: 'right',
                            render: (z) => (
                              <span className="font-mono text-xs">
                                {z.completed} / {z.bookings}
                              </span>
                            ),
                          },
                          {
                            key: 'gross',
                            header: 'Gross Value',
                            align: 'right',
                            render: (z) => (
                              <span className="font-mono font-semibold text-[#0B1F3A]">
                                {formatInr(z.grossFareInr)}
                              </span>
                            ),
                          },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {section === 'settings' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <Card className="lg:col-span-5 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold text-[#0B1F3A]">
                        Platform Application Settings
                      </h2>
                      <p className="text-xs text-slate-500">
                        Global matching window, dispatch radius, support helpline, and registration controls
                      </p>
                    </div>
                    {sysSettingsSavedMsg ? (
                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900">
                        {sysSettingsSavedMsg}
                      </div>
                    ) : null}
                    <form onSubmit={handleSaveSystemSettings} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Default Launch City
                        </label>
                        <input
                          required
                          type="text"
                          value={sysCity}
                          onChange={(e) => setSysCity(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Matching Window (mins)
                          </label>
                          <input
                            required
                            type="number"
                            min={1}
                            max={60}
                            value={sysMatchWindow}
                            onChange={(e) => setSysMatchWindow(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Dispatch Radius (km)
                          </label>
                          <input
                            required
                            type="number"
                            min={2}
                            max={50}
                            value={sysRadiusKm}
                            onChange={(e) => setSysRadiusKm(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          24/7 Support Helpline
                        </label>
                        <input
                          required
                          type="text"
                          value={sysHelpline}
                          onChange={(e) => setSysHelpline(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Operations Banner Notice (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={sysNotice}
                          onChange={(e) => setSysNotice(e.target.value)}
                          placeholder="e.g. Heavy rain in HITEC City — allow extra 10 mins pickup time"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={sysAllowReg}
                          onChange={(e) => setSysAllowReg(e.target.checked)}
                        />
                        <span>Allow new Customer & Driver registrations</span>
                      </label>
                      <Button type="submit" disabled={savingSysSettings} className="w-full">
                        {savingSysSettings ? 'Saving Settings...' : 'Save Platform Settings'}
                      </Button>
                    </form>
                  </Card>

                  <Card className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Tag className="w-5 h-5 text-[#1D4ED8]" />
                        <div>
                          <h2 className="text-base font-semibold text-[#0B1F3A]">
                            Promotional Campaigns ({promoCampaigns.length})
                          </h2>
                          <p className="text-xs text-slate-500">
                            Manage active Hyderabad discount codes visible to customers
                          </p>
                        </div>
                      </div>
                      <Button size="sm" onClick={() => openPromoEditor()}>
                        New Campaign
                      </Button>
                    </div>

                    {promoCampaigns.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No promotional campaigns created yet. Create a launch code like HYD15 for customers.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {promoCampaigns.map((promo) => (
                          <div
                            key={promo.campaignId}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200">
                                  {promo.code}
                                </span>
                                <span className="text-sm font-semibold text-slate-900">
                                  {promo.title}
                                </span>
                                <StatusLabel
                                  tone={promo.active ? 'success' : 'neutral'}
                                  label={promo.active ? 'Active' : 'Paused'}
                                />
                              </div>
                              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                                {promo.discountPercent}% off up to {formatInr(promo.maxDiscountInr)} ·
                                Min order {formatInr(promo.minBookingInr)} · Valid until{' '}
                                {promo.validUntil}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openPromoEditor(promo)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void adminTogglePromotionalCampaign(promo).then(loadAll)
                                }
                              >
                                {promo.active ? 'Pause' : 'Activate'}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              ) : null}

              {section === 'audit' ? (
                <DataTable
                  rows={auditLogs}
                  rowKey={(l) => l.logId}
                  emptyTitle="No audit logs yet"
                  emptyDescription="Administrative approvals, pricing changes, and zone updates are logged here."
                  columns={[
                    {
                      key: 'action',
                      header: 'Action',
                      render: (l) => <span className="font-mono text-xs font-semibold">{l.action}</span>,
                    },
                    {
                      key: 'actor',
                      header: 'Admin',
                      render: (l) => <span className="text-xs text-slate-600">{l.actorEmail}</span>,
                    },
                    {
                      key: 'summary',
                      header: 'Summary',
                      render: (l) => <span className="text-sm text-slate-800">{l.summary}</span>,
                    },
                  ]}
                />
              ) : null}
            </>
          )}
        </main>
      </div>

      {/* Pricing Editor Modal (Full Controls) */}
      <Modal
        open={Boolean(editingRule)}
        title={`Configure ${editingRule?.label ?? 'Pricing Rule'}`}
        onClose={() => setEditingRule(null)}
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Base Package Fare (INR)
              </label>
              <input
                required
                type="number"
                min={0}
                value={ruleBase}
                onChange={(e) => setRuleBase(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Additional Hourly Rate (INR)
              </label>
              <input
                required
                type="number"
                min={0}
                value={ruleHourly}
                onChange={(e) => setRuleHourly(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Included Base Hours
              </label>
              <input
                required
                type="number"
                min={1}
                max={24}
                value={ruleIncludedHours}
                onChange={(e) => setRuleIncludedHours(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Night Surcharge (INR)
              </label>
              <input
                required
                type="number"
                min={0}
                value={ruleNightSurcharge}
                onChange={(e) => setRuleNightSurcharge(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Platform Service Fee (%)
              </label>
              <input
                required
                type="number"
                min={0}
                max={40}
                value={rulePlatformFee}
                onChange={(e) => setRulePlatformFee(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Driver Commission (%)
              </label>
              <input
                required
                type="number"
                min={0}
                max={50}
                value={ruleCommission}
                onChange={(e) => setRuleCommission(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Applicable GST (%)
              </label>
              <input
                required
                type="number"
                min={0}
                max={28}
                value={ruleGst}
                onChange={(e) => setRuleGst(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cancellation Fee (INR)
              </label>
              <input
                required
                type="number"
                min={0}
                value={ruleCancellationFee}
                onChange={(e) => setRuleCancellationFee(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ruleActive}
              onChange={(e) => setRuleActive(e.target.checked)}
            />
            <span>Rule active for live booking quotes</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setEditingRule(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingRule}>
              {savingRule ? 'Saving...' : 'Save Rule'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reject Driver Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        title={`Reject ${rejectTarget?.fullName ?? 'Driver'}`}
        onClose={() => setRejectTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectTarget) return;
            void handleVerifyDriver(rejectTarget.driverId, 'rejected', rejectReason).then(() =>
              setRejectTarget(null),
            );
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Rejection Reason (Recorded in Audit Log)
            </label>
            <input
              required
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Driving licence expired or mismatch"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" type="submit">
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>

      {/* Driver KYC & Document Review Modal */}
      <Modal
        open={Boolean(reviewDriver)}
        title={`Driver KYC Review: ${reviewDriver?.fullName ?? ''}`}
        onClose={() => {
          setReviewDriver(null);
          setActivePreviewUrl(null);
          setActivePreviewDoc(null);
        }}
      >
        {reviewLoading ? (
          <LoadingSkeleton rows={4} />
        ) : reviewDriver ? (
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Driving Licence</span>
                <span className="font-mono font-semibold text-slate-900">
                  {reviewPrivateInfo?.licenceNumber || '—'} (Exp: {reviewPrivateInfo?.licenceExpiry || '—'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Aadhaar Last 4</span>
                <span className="font-mono font-semibold text-slate-900">
                  XXXX {reviewPrivateInfo?.aadhaarLast4 || '0000'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone / Email</span>
                <span className="font-mono text-slate-900">
                  {reviewPrivateInfo?.phoneNumber || '—'} · {reviewPrivateInfo?.email || '—'}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Uploaded Documents ({reviewDocs.length})
              </p>
              {reviewDocs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No documents uploaded yet by this driver.
                </p>
              ) : (
                <div className="space-y-2">
                  {reviewDocs.map((docItem) => (
                    <div
                      key={docItem.documentId}
                      className="p-3 rounded-xl border border-slate-200 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-slate-900 capitalize">
                            {docItem.documentType.replace('_', ' ')}
                          </p>
                          <p className="text-xs text-slate-500">
                            {docItem.fileName || docItem.storagePath}
                          </p>
                        </div>
                        <StatusLabel
                          tone={
                            docItem.verificationStatus === 'verified'
                              ? 'success'
                              : docItem.verificationStatus === 'rejected'
                                ? 'danger'
                                : 'warning'
                          }
                          label={docItem.verificationStatus}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handlePreviewAdminDoc(docItem)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="accent"
                          onClick={() => void handleReviewDocument(docItem, 'verified')}
                        >
                          Approve Doc
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void handleReviewDocument(docItem, 'rejected')}
                        >
                          Reject Doc
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {reviewDocs.length > 0 ? (
                <input
                  type="text"
                  value={docRejectReason}
                  onChange={(e) => setDocRejectReason(e.target.value)}
                  placeholder="Optional note when rejecting a document..."
                  className="w-full h-10 px-3 mt-2 rounded-xl border border-slate-200 text-xs"
                />
              ) : null}
            </div>

            {activePreviewUrl && activePreviewDoc ? (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                {activePreviewDoc.mimeType === 'application/pdf' ? (
                  <iframe
                    src={activePreviewUrl}
                    title="KYC PDF Preview"
                    className="w-full h-64 rounded-lg"
                  />
                ) : (
                  <img
                    src={activePreviewUrl}
                    alt={activePreviewDoc.fileName || 'Driver document'}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-64 object-contain rounded-lg"
                  />
                )}
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              {reviewDriver.verificationStatus !== 'verified' ? (
                <Button
                  variant="accent"
                  onClick={() => {
                    void handleVerifyDriver(reviewDriver.driverId, 'verified').then(() =>
                      setReviewDriver(null),
                    );
                  }}
                >
                  Approve & Verify Driver
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    void handleVerifyDriver(reviewDriver.driverId, 'suspended').then(() =>
                      setReviewDriver(null),
                    );
                  }}
                >
                  Suspend Driver
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Customer Details Modal */}
      <Modal
        open={Boolean(inspectCustomerUser)}
        title={`Customer Details: ${inspectCustomerUser?.fullName ?? ''}`}
        onClose={() => setInspectCustomerUser(null)}
      >
        {inspectCustomerLoading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs text-slate-500">Default Pickup Address</p>
              <p className="font-medium text-slate-900">
                {inspectCustomerProfile?.defaultAddress || 'Not specified'}
              </p>
              <p className="text-xs text-slate-500 pt-1">
                Saved Addresses: {inspectCustomerProfile?.savedAddresses?.length ?? 0}
              </p>
              {inspectCustomerUser ? (
                <p className="text-xs font-medium text-[#0B1F3A] pt-1">
                  Bookings: {bookings.filter((b) => b.customerId === inspectCustomerUser.uid).length}{' '}
                  · Captured Spend:{' '}
                  {formatInr(
                    payments
                      .filter(
                        (p) =>
                          p.customerId === inspectCustomerUser.uid &&
                          p.paymentStatus === 'captured',
                      )
                      .reduce((sum, p) => sum + p.amount, 0),
                  )}
                </p>
              ) : null}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Registered Vehicles ({inspectCustomerVehicles.length})
              </p>
              {inspectCustomerVehicles.length === 0 ? (
                <p className="text-xs text-slate-500">No vehicles added yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {inspectCustomerVehicles.map((v) => (
                    <div
                      key={v.vehicleId}
                      className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-900">
                        {v.brand} {v.model} ({v.transmissionType})
                      </span>
                      <span className="font-mono text-slate-600">{v.registrationNumber}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Driver Assignment Modal */}
      <Modal
        open={Boolean(assignTarget)}
        title={`Manual Driver Assignment: ${assignTarget?.bookingReference ?? ''}`}
        onClose={() => setAssignTarget(null)}
      >
        {assignTarget ? (
          <form onSubmit={handleConfirmManualAssign} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {assignTarget.vehicleSummary} · {formatInr(assignTarget.estimatedFare)}
              </p>
              <p className="text-slate-600">Pickup: {assignTarget.pickupAddress}</p>
              <p className="text-slate-500 tabular-nums">
                Schedule: {assignTarget.bookingDate} at {assignTarget.pickupTime}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Select Verified Chauffeur
              </label>
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                required
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Choose a verified driver...</option>
                {drivers
                  .filter(
                    (d) =>
                      d.verificationStatus === 'verified' && d.availabilityStatus !== 'suspended',
                  )
                  .map((d) => (
                    <option key={d.driverId} value={d.driverId}>
                      {d.fullName} · {d.availabilityStatus.toUpperCase()} · {d.experienceYears}y exp ·{' '}
                      {d.transmissionCapabilities.join('/')} · {d.serviceAreas.slice(0, 2).join(', ')}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Operations Assignment Reason
              </label>
              <textarea
                rows={2}
                required
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
                placeholder="e.g. Peak hour priority dispatch for Banjara Hills automatic booking"
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setAssignTarget(null)}>
                Cancel
              </Button>
              <Button variant="accent" type="submit" disabled={assigningDriver || !selectedDriverId}>
                {assigningDriver ? 'Assigning...' : 'Confirm Assignment'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Booking Details & Audit Timeline Modal */}
      <Modal
        open={Boolean(inspectBooking)}
        title={`Booking Timeline: ${inspectBooking?.bookingReference ?? ''}`}
        onClose={() => setInspectBooking(null)}
      >
        {inspectBooking ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
              <p className="font-semibold text-slate-900">
                {inspectBooking.vehicleSummary} ·{' '}
                <span className="capitalize">{inspectBooking.bookingStatus.replace('_', ' ')}</span>
              </p>
              <p className="text-slate-600">Pickup: {inspectBooking.pickupAddress}</p>
              {inspectBooking.destinationAddress ? (
                <p className="text-slate-600">Destination: {inspectBooking.destinationAddress}</p>
              ) : null}
              <p className="text-slate-500">
                Driver: {inspectBooking.assignedDriverName || 'Unassigned'} · Fare:{' '}
                {formatInr(inspectBooking.finalFare ?? inspectBooking.estimatedFare)}
                {inspectBooking.actualDurationMinutes
                  ? ` (${inspectBooking.actualDurationMinutes} mins final)`
                  : ''}
              </p>
              <p className="text-slate-500">
                Pickup OTP: {inspectBooking.otpVerified ? 'Verified' : 'Pending'} · Handover:{' '}
                {inspectBooking.handoverConfirmedByDriver ? 'Driver OK' : 'Pending'} /{' '}
                {inspectBooking.handoverConfirmedByCustomer ? 'Customer OK' : 'Pending'}
              </p>
            </div>

            {inspectBooking.assignedDriverId &&
            ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(
              inspectBooking.bookingStatus,
            ) ? (
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Live Chauffeur Tracking
                </p>
                <LiveTripMap
                  bookingReference={inspectBooking.bookingReference}
                  bookingStatus={inspectBooking.bookingStatus}
                  pickupAddress={inspectBooking.pickupAddress}
                  pickupCoords={{
                    lat: inspectBooking.pickupLat ?? 17.385,
                    lng: inspectBooking.pickupLng ?? 78.4867,
                  }}
                  destinationAddress={inspectBooking.destinationAddress}
                  destinationCoords={
                    inspectBooking.destinationLat !== undefined &&
                    inspectBooking.destinationLng !== undefined
                      ? {
                          lat: inspectBooking.destinationLat,
                          lng: inspectBooking.destinationLng,
                        }
                      : undefined
                  }
                  driverName={inspectBooking.assignedDriverName}
                  driverLocation={inspectBookingDriverLoc}
                  etaMinutes={inspectBooking.driverEtaMinutes}
                  distanceKm={inspectBooking.driverDistanceKm}
                  heightClassName="h-[220px]"
                />
              </div>
            ) : null}

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">State Transition History</p>
              {inspectBookingLoading ? (
                <LoadingSkeleton rows={3} />
              ) : inspectBookingEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No transition events recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {inspectBookingEvents.map((ev) => (
                    <div
                      key={ev.eventId}
                      className="p-2.5 rounded-xl border border-slate-200 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {ev.fromStatus || 'init'} → {ev.toStatus}
                        </p>
                        <p className="text-slate-500">{ev.note}</p>
                      </div>
                      <span className="font-mono text-[11px] uppercase text-slate-400">
                        {ev.actorRole}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Emergency SOS / Safety Incident Response Modal */}
      <Modal
        open={Boolean(activeIncident)}
        title={`Incident ${activeIncident?.incidentId ?? ''}`}
        onClose={() => setActiveIncident(null)}
      >
        {activeIncident ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs">
              <p className="font-semibold text-red-900 uppercase">
                {activeIncident.incidentType.replace('_', ' ')} · {activeIncident.severity}
              </p>
              <p className="text-slate-800">
                Reporter: {activeIncident.reporterName} ({activeIncident.reporterRole})
                {activeIncident.bookingReference
                  ? ` · Booking ${activeIncident.bookingReference}`
                  : ''}
              </p>
              <p className="text-slate-700 leading-relaxed">{activeIncident.description}</p>
              {typeof activeIncident.latitude === 'number' &&
              typeof activeIncident.longitude === 'number' ? (
                <p className="pt-1">
                  <a
                    href={`https://www.google.com/maps?q=${activeIncident.latitude},${activeIncident.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono font-semibold text-[#1D4ED8] underline"
                  >
                    Open Reported GPS ({activeIncident.latitude.toFixed(5)},{' '}
                    {activeIncident.longitude.toFixed(5)})
                  </a>
                </p>
              ) : (
                <p className="text-slate-500">No GPS coordinates attached to this alert.</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Operations Response Notes
              </label>
              <textarea
                rows={3}
                value={incidentNotes}
                onChange={(e) => setIncidentNotes(e.target.value)}
                placeholder="Record action taken, call verification, or resolution summary..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100">
              {activeIncident.driverId ? (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={updatingIncident}
                  onClick={() => {
                    if (!activeIncident.driverId) return;
                    void handleVerifyDriver(
                      activeIncident.driverId,
                      'suspended',
                      `Suspended following safety incident ${activeIncident.incidentId}`,
                    );
                  }}
                >
                  Suspend Driver
                </Button>
              ) : (
                <span />
              )}

              <div className="flex flex-wrap gap-2">
                {activeIncident.status === 'open' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={updatingIncident}
                    onClick={() => void handleUpdateIncident('acknowledged')}
                  >
                    Acknowledge
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="accent"
                  disabled={updatingIncident}
                  onClick={() => void handleUpdateIncident('resolved')}
                >
                  {updatingIncident ? 'Saving...' : 'Mark Resolved'}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Support Ticket Resolution Modal */}
      <Modal
        open={Boolean(activeTicket)}
        title={`Support Ticket: ${activeTicket?.subject ?? ''}`}
        onClose={() => setActiveTicket(null)}
      >
        {activeTicket ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
              <p className="font-semibold text-slate-900">
                {activeTicket.userName} ({activeTicket.userRole}) ·{' '}
                <span className="capitalize">{activeTicket.category.replace('_', ' ')}</span>
              </p>
              {activeTicket.bookingReference ? (
                <p className="font-mono text-slate-600">Booking: {activeTicket.bookingReference}</p>
              ) : null}
              <p className="text-slate-700 leading-relaxed pt-1">{activeTicket.description}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Admin Resolution Note
              </label>
              <textarea
                rows={3}
                value={ticketResolution}
                onChange={(e) => setTicketResolution(e.target.value)}
                placeholder="Write resolution details visible to the user..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              {activeTicket.status === 'open' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={updatingTicket}
                  onClick={() => void handleUpdateTicket('in_review')}
                >
                  Mark In Review
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="accent"
                disabled={updatingTicket}
                onClick={() => void handleUpdateTicket('resolved')}
              >
                {updatingTicket ? 'Saving...' : 'Resolve Ticket'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Refund Review & Processing Modal */}
      <Modal
        open={Boolean(activeRefund)}
        title={`Manage Refund · ${activeRefund?.bookingReference ?? ''}`}
        onClose={() => setActiveRefund(null)}
      >
        {activeRefund ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-[#0B1F3A]">
                Refund Amount: {formatInr(activeRefund.amount)} · Status: {activeRefund.status}
              </p>
              <p className="text-slate-600">Payment ID: {activeRefund.paymentId}</p>
              <p className="text-slate-700 pt-1">Customer Reason: {activeRefund.reason}</p>
            </div>

            {activeRefund.status === 'requested' ? (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={executeGatewayRefund}
                    onChange={(e) => setExecuteGatewayRefund(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Execute refund directly on Razorpay API ({razorpayStatus?.configured ? 'Configured' : 'Requires Razorpay keys'})
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Admin Review Notes
                  </label>
                  <textarea
                    rows={2}
                    value={refundNotes}
                    onChange={(e) => setRefundNotes(e.target.value)}
                    placeholder="Record approval verification or rejection reason..."
                    className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={processingRefund}
                    onClick={() => void handleProcessRefundAction('rejected')}
                  >
                    Reject Refund
                  </Button>
                  <Button
                    size="sm"
                    variant="accent"
                    disabled={processingRefund}
                    onClick={() => void handleProcessRefundAction('processed')}
                  >
                    {processingRefund ? 'Processing...' : 'Approve & Refund'}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <Button variant="secondary" onClick={() => setActiveRefund(null)}>
                  Close
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Driver Payout Settlement Modal */}
      <Modal
        open={Boolean(activePayout)}
        title={`Manage Payout · ${activePayout?.driverName ?? ''}`}
        onClose={() => setActivePayout(null)}
      >
        {activePayout ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-[#0B1F3A]">
                Amount: {formatInr(activePayout.amount)} · {activePayout.payoutMethod.toUpperCase()}
              </p>
              <p className="text-slate-600">Account / UPI Hint: {activePayout.accountHint}</p>
              <p className="text-slate-600">
                Linked Trips: {activePayout.earningIds.length} · Current Status: {activePayout.payoutStatus}
              </p>
            </div>

            {activePayout.payoutStatus === 'requested' || activePayout.payoutStatus === 'approved' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bank UTR / UPI Transaction Reference (required to Mark Paid Out) or Rejection Reason
                  </label>
                  <input
                    type="text"
                    value={payoutRefOrReason}
                    onChange={(e) => setPayoutRefOrReason(e.target.value)}
                    placeholder="e.g. UTR312456789012 or invalid UPI VPA"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={processingPayout}
                    onClick={() => void handleProcessPayoutAction('rejected')}
                  >
                    Reject
                  </Button>
                  {activePayout.payoutStatus === 'requested' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={processingPayout}
                      onClick={() => void handleProcessPayoutAction('approved')}
                    >
                      Approve
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="accent"
                    disabled={processingPayout}
                    onClick={() => void handleProcessPayoutAction('processed')}
                  >
                    {processingPayout ? 'Updating...' : 'Mark Paid Out'}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <Button variant="secondary" onClick={() => setActivePayout(null)}>
                  Close
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Review Moderation Modal */}
      <Modal
        open={Boolean(activeReview)}
        title={`Moderate Review · ${activeReview?.bookingReference ?? ''}`}
        onClose={() => setActiveReview(null)}
      >
        {activeReview ? (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-semibold text-[#0B1F3A]">
                {activeReview.customerName} → {activeReview.driverName} ({activeReview.rating}★)
              </p>
              <p className="text-slate-700">“{activeReview.comment}”</p>
              {activeReview.reported ? (
                <p className="text-red-700 font-medium pt-1">
                  Report Reason: {activeReview.reportReason || 'Flagged for moderation'}
                </p>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Admin Moderation Notes (Audit Logged)
              </label>
              <textarea
                rows={2}
                value={reviewModNotes}
                onChange={(e) => setReviewModNotes(e.target.value)}
                placeholder="Record justification for hiding review or clearing report..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={moderatingReview}
                onClick={() => void handleModerateReviewAction('hidden', true)}
              >
                Hide Review
              </Button>
              <Button
                size="sm"
                variant="accent"
                disabled={moderatingReview}
                onClick={() => void handleModerateReviewAction('published', true)}
              >
                {activeReview.reported ? 'Keep Published & Clear Flag' : 'Keep Published'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Create / Edit Promotional Campaign Modal */}
      <Modal
        open={promoModalOpen}
        title={editingPromoId ? 'Edit Promotional Campaign' : 'Create Promotional Campaign'}
        onClose={() => setPromoModalOpen(false)}
      >
        <form onSubmit={handleSavePromo} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Promo Code
              </label>
              <input
                required
                type="text"
                maxLength={24}
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="HYD15"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Valid Until
              </label>
              <input
                required
                type="date"
                value={promoValidUntil}
                onChange={(e) => setPromoValidUntil(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Campaign Title
            </label>
            <input
              required
              type="text"
              minLength={3}
              maxLength={80}
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Campaign Description
            </label>
            <textarea
              required
              minLength={5}
              maxLength={240}
              rows={2}
              value={promoDescription}
              onChange={(e) => setPromoDescription(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Discount (%)
              </label>
              <input
                required
                type="number"
                min={1}
                max={60}
                value={promoDiscountPercent}
                onChange={(e) => setPromoDiscountPercent(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Cap (INR)
              </label>
              <input
                required
                type="number"
                min={10}
                max={5000}
                value={promoMaxDiscount}
                onChange={(e) => setPromoMaxDiscount(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Min Fare (INR)
              </label>
              <input
                required
                type="number"
                min={0}
                max={20000}
                value={promoMinBooking}
                onChange={(e) => setPromoMinBooking(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={promoActive}
              onChange={(e) => setPromoActive(e.target.checked)}
            />
            <span>Campaign active immediately</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPromoModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingPromo}>
              {savingPromo ? 'Saving...' : 'Save Campaign'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
