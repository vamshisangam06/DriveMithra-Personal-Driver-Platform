import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  LifeBuoy,
  MapPin,
  Radio,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminListBookings,
  adminListContactInquiries,
  adminListDrivers,
  adminListEmergencyIncidents,
  adminListPayments,
  adminListRefunds,
  adminListSupportTickets,
  adminListUsers,
  adminManualAssignDriver,
  adminResolveSupportTicket,
  adminUpdateContactInquiryStatus,
  adminUpdateEmergencyIncident,
  subscribeDriverLocation,
} from '../services/firestore';
import type {
  BookingRecord,
  ContactInquiryRecord,
  ContactInquiryStatus,
  DriverLocationRecord,
  DriverProfile,
  EmergencyIncidentRecord,
  EmergencyStatus,
  PaymentRecord,
  PortalWorkspaceId,
  RefundRecord,
  SupportTicketRecord,
  SupportTicketStatus,
  UserProfile,
} from '../types/domain';
import { formatInr } from '../utils/validation';
import { extractTimestampMs } from '../services/trackingMetrics';
import { LiveTripMap } from '../components/maps/LiveTripMap';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorBanner,
  KpiCard,
  LoadingSkeleton,
  Modal,
  PermissionGuard,
  StatusLabel,
  TelemetryFreshnessLabel,
} from '../components/ui/Primitives';
import { WorkspaceShell, type WorkspaceNavItem } from '../components/workspace/WorkspaceShell';
import { BookingDetailModal } from '../components/admin/BookingDetailModal';

type OpsSection =
  | 'overview'
  | 'live_trips'
  | 'queue'
  | 'assignment'
  | 'drivers'
  | 'customers'
  | 'cancellations'
  | 'support'
  | 'safety';

const ACTIVE_BOOKING_STATES = new Set([
  'requested',
  'matching',
  'accepted',
  'driver_arriving',
  'arrived',
  'in_progress',
]);

const SECTION_TITLES: Record<OpsSection, string> = {
  overview: 'Operations Overview',
  live_trips: 'Live Trips & GPS Freshness',
  queue: 'Booking Queue',
  assignment: 'Driver Assignment',
  drivers: 'Drivers & Availability',
  customers: 'Customer Directory',
  cancellations: 'Cancellations Log',
  support: 'Support Escalations',
  safety: 'Safety Incidents & SOS',
};

function bookingTone(status: BookingRecord['bookingStatus']): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (['completed', 'payment_completed'].includes(status)) return 'success';
  if (['cancelled', 'expired', 'rejected', 'payment_failed'].includes(status)) return 'danger';
  if (['requested', 'matching', 'payment_pending', 'refund_pending'].includes(status)) return 'warning';
  if (['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(status)) return 'info';
  return 'neutral';
}

export function OperationsPortal() {
  const {
    firebaseUser,
    userProfile,
    allowedWorkspaces,
    hasWorkspaceAccess,
    hasPermission,
    roleLabel,
    setActivePortal,
    signOut,
  } = useAuth();
  const canAccessOperations = hasWorkspaceAccess('operations');
  const canDispatch = hasPermission('ops_dispatch');
  const canSupport = hasPermission('ops_support');
  const canSafety = hasPermission('ops_safety');
  const [section, setSection] = useState<OpsSection>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiryRecord[]>([]);
  const [incidents, setIncidents] = useState<EmergencyIncidentRecord[]>([]);
  const [inspectBooking, setInspectBooking] = useState<BookingRecord | null>(null);

  // Live Map selection
  const [selectedLiveBookingId, setSelectedLiveBookingId] = useState<string | null>(null);
  const [liveDriverLoc, setLiveDriverLoc] = useState<DriverLocationRecord | null>(null);

  // Driver Assignment Modal
  const [assignTarget, setAssignTarget] = useState<BookingRecord | null>(null);
  const [assignDriverId, setAssignDriverId] = useState('');
  const [assignReason, setAssignReason] = useState('Operations dispatch assignment');
  const [assigning, setAssigning] = useState(false);

  // Support Resolution Modal
  const [ticketTarget, setTicketTarget] = useState<SupportTicketRecord | null>(null);
  const [ticketStatus, setTicketStatus] = useState<SupportTicketStatus>('resolved');
  const [ticketNote, setTicketNote] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);

  // Public Contact Enquiry Modal
  const [inquiryTarget, setInquiryTarget] = useState<ContactInquiryRecord | null>(null);
  const [inquiryStatus, setInquiryStatus] = useState<ContactInquiryStatus>('in_review');
  const [inquiryNote, setInquiryNote] = useState('');
  const [savingInquiry, setSavingInquiry] = useState(false);

  // Incident Action Modal
  const [incidentTarget, setIncidentTarget] = useState<EmergencyIncidentRecord | null>(null);
  const [incidentStatus, setIncidentStatus] = useState<EmergencyStatus>('acknowledged');
  const [incidentNote, setIncidentNote] = useState('');
  const [savingIncident, setSavingIncident] = useState(false);

  const [driverFilter, setDriverFilter] = useState<'all' | 'online' | 'busy' | 'offline' | 'pending'>('all');
  const [queueFilter, setQueueFilter] = useState<'all' | 'unassigned' | 'in_progress' | 'completed' | 'cancelled'>('all');

  const loadData = useCallback(async (isRefresh = false) => {
    if (!canAccessOperations) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [bData, dData, uData, pData, rData, tData, iData, cData] = await Promise.all([
        adminListBookings(),
        adminListDrivers(),
        adminListUsers(),
        adminListPayments(),
        adminListRefunds(),
        adminListSupportTickets(),
        adminListEmergencyIncidents(),
        canSupport ? adminListContactInquiries() : Promise.resolve([] as ContactInquiryRecord[]),
      ]);
      setBookings(bData);
      setDrivers(dData);
      setUsers(uData);
      setPayments(pData);
      setRefunds(rData);
      setTickets(tData);
      setIncidents(iData);
      setInquiries(cData);
      setNowMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load operations workspace data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canAccessOperations, canSupport]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Periodically refresh telemetry age labels without polling Firestore
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const activeBookings = useMemo(
    () => bookings.filter((b) => ACTIVE_BOOKING_STATES.has(b.bookingStatus)),
    [bookings],
  );

  const selectedLiveBooking = useMemo(
    () =>
      activeBookings.find((b) => b.bookingId === selectedLiveBookingId) ??
      activeBookings.find((b) => Boolean(b.assignedDriverId)) ??
      activeBookings[0] ??
      null,
    [activeBookings, selectedLiveBookingId],
  );

  useEffect(() => {
    const driverId = selectedLiveBooking?.assignedDriverId;
    if (!driverId) {
      setLiveDriverLoc(null);
      return;
    }
    return subscribeDriverLocation(
      driverId,
      (loc) => setLiveDriverLoc(loc),
      () => setLiveDriverLoc(null),
    );
  }, [selectedLiveBooking?.assignedDriverId]);

  const unassignedBookings = useMemo(
    () =>
      activeBookings.filter(
        (b) => !b.assignedDriverId || ['requested', 'matching'].includes(b.bookingStatus),
      ),
    [activeBookings],
  );

  const cancelledBookings = useMemo(
    () => bookings.filter((b) => ['cancelled', 'expired', 'rejected'].includes(b.bookingStatus)),
    [bookings],
  );

  const onlineDrivers = useMemo(
    () => drivers.filter((d) => d.verificationStatus === 'verified' && d.availabilityStatus === 'online'),
    [drivers],
  );

  const verifiedDrivers = useMemo(
    () => drivers.filter((d) => d.verificationStatus === 'verified'),
    [drivers],
  );

  const openIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'resolved'),
    [incidents],
  );

  const openTickets = useMemo(
    () => tickets.filter((t) => t.status !== 'resolved'),
    [tickets],
  );

  const customers = useMemo(
    () => users.filter((u) => u.role === 'customer'),
    [users],
  );

  const q = search.trim().toLowerCase();

  const matchesBookingQuery = (b: BookingRecord) =>
    !q ||
    b.bookingReference.toLowerCase().includes(q) ||
    b.pickupAddress.toLowerCase().includes(q) ||
    (b.pickupArea ?? '').toLowerCase().includes(q) ||
    (b.assignedDriverName ?? '').toLowerCase().includes(q) ||
    b.vehicleSummary.toLowerCase().includes(q);

  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      const matchesFilter =
        driverFilter === 'all' ||
        (driverFilter === 'pending' && d.verificationStatus !== 'verified') ||
        (driverFilter !== 'pending' && d.availabilityStatus === driverFilter);
      const matchesSearch =
        !q ||
        d.fullName.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.serviceAreas.some((a) => a.toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [drivers, driverFilter, q]);

  const handleManualAssign = async () => {
    if (!canDispatch) {
      setError('Your staff role does not have driver dispatch permission.');
      return;
    }
    if (!assignTarget || !assignDriverId) return;
    const targetDriver = drivers.find((d) => d.driverId === assignDriverId);
    if (!targetDriver) return;
    setAssigning(true);
    setError(null);
    setNotice(null);
    try {
      await adminManualAssignDriver(assignTarget, targetDriver, assignReason.trim() || 'Operations dispatch');
      setNotice(`Assigned ${targetDriver.fullName} to booking ${assignTarget.bookingReference}.`);
      setAssignTarget(null);
      setAssignDriverId('');
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign driver.');
    } finally {
      setAssigning(false);
    }
  };

  const handleSaveTicket = async () => {
    if (!canSupport) {
      setError('Your staff role does not have support escalation permission.');
      return;
    }
    if (!ticketTarget) return;
    setSavingTicket(true);
    setError(null);
    try {
      await adminResolveSupportTicket(ticketTarget.ticketId, ticketStatus, ticketNote);
      setNotice(`Support ticket ${ticketTarget.ticketId} updated to ${ticketStatus.replace('_', ' ')}.`);
      setTicketTarget(null);
      setTicketNote('');
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update support ticket.');
    } finally {
      setSavingTicket(false);
    }
  };

  const handleSaveInquiry = async () => {
    if (!canSupport) {
      setError('Your staff role does not have support escalation permission.');
      return;
    }
    if (!inquiryTarget) return;
    setSavingInquiry(true);
    setError(null);
    try {
      await adminUpdateContactInquiryStatus(inquiryTarget.inquiryId, inquiryStatus, inquiryNote);
      setNotice(`Enquiry ${inquiryTarget.ticketRef} updated to ${inquiryStatus.replace('_', ' ')}.`);
      setInquiryTarget(null);
      setInquiryNote('');
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update public enquiry.');
    } finally {
      setSavingInquiry(false);
    }
  };

  const handleSaveIncident = async () => {
    if (!canSafety) {
      setError('Your staff role does not have safety incident response permission.');
      return;
    }
    if (!incidentTarget) return;
    setSavingIncident(true);
    setError(null);
    try {
      await adminUpdateEmergencyIncident(incidentTarget.incidentId, incidentStatus, incidentNote);
      setNotice(`Safety incident ${incidentTarget.incidentId} marked as ${incidentStatus}.`);
      setIncidentTarget(null);
      setIncidentNote('');
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update safety incident.');
    } finally {
      setSavingIncident(false);
    }
  };

  const navItems: WorkspaceNavItem<OpsSection>[] = [
    { id: 'overview', label: 'Operations Overview', group: 'Dispatch', icon: Radio },
    { id: 'live_trips', label: 'Live Trips', group: 'Dispatch', icon: MapPin, badge: activeBookings.length },
    { id: 'queue', label: 'Booking Queue', group: 'Dispatch', icon: CalendarClock, badge: unassignedBookings.length },
    { id: 'assignment', label: 'Driver Assignment', group: 'Dispatch', icon: UserCheck },
    { id: 'drivers', label: 'Drivers & Availability', group: 'Fleet & People', icon: BadgeCheck },
    { id: 'customers', label: 'Customers', group: 'Fleet & People', icon: Users },
    { id: 'cancellations', label: 'Cancellations', group: 'Exceptions', icon: XCircle },
    { id: 'support', label: 'Support Escalations', group: 'Exceptions', icon: LifeBuoy, badge: openTickets.length },
    { id: 'safety', label: 'Safety Incidents', group: 'Exceptions', icon: ShieldAlert, badge: openIncidents.length },
  ];

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] = allowedWorkspaces;

  return (
    <PermissionGuard
      allowed={canAccessOperations}
      workspaceName="Operations"
      onReturn={() =>
        setActivePortal(
          allowedWorkspaces[0] ?? (userProfile?.role === 'driver' ? 'driver' : 'customer'),
        )
      }
    >
      <WorkspaceShell
        workspace="operations"
        workspaceSubtitle="Operations Dispatch"
        navItems={navItems}
        activeId={section}
        onSelectNav={(id) => {
          setSection(id);
          setNotice(null);
        }}
        pageTitle={SECTION_TITLES[section]}
        breadcrumbs={['DriveMithra', 'Operations', SECTION_TITLES[section]]}
        userEmail={firebaseUser?.email}
        userRoleLabel={roleLabel}
        authorizedWorkspaces={authorizedWorkspaces}
        onSwitchWorkspace={(target) => setActivePortal(target)}
        onSignOut={() => void signOut()}
        onRefresh={() => void loadData(true)}
        refreshing={refreshing}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search ref, zone, driver..."
      >
        <div className="space-y-6">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
          {notice ? (
            <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
              <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
              <span>{notice}</span>
            </div>
          ) : null}

          {loading ? (
            <Card>
              <LoadingSkeleton rows={5} />
            </Card>
          ) : (
            <>
              {section === 'overview' && (
                <div className="space-y-6">
                  <div className="rounded-xl bg-[#14243A] text-white p-5 sm:p-6 border border-[#14243A] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex items-center gap-2.5">
                        <span className="h-px w-8 bg-[#C5A46D]" aria-hidden="true" />
                        <span className="text-[11px] font-medium tracking-[0.14em] text-[#C5A46D] uppercase">
                          Dispatch Command · Hyderabad
                        </span>
                      </div>
                      <h2
                        style={{ fontFamily: 'var(--font-editorial)' }}
                        className="text-2xl sm:text-3xl font-medium tracking-tight text-white"
                      >
                        {activeBookings.length}{' '}
                        <span className="text-base font-normal text-slate-300">
                          active trip{activeBookings.length === 1 ? '' : 's'}
                        </span>
                      </h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {onlineDrivers.length} of {verifiedDrivers.length} verified chauffeurs online
                        {canSupport
                          ? ` · ${inquiries.filter((inq) => inq.status !== 'resolved').length} open website enquir${inquiries.filter((inq) => inq.status !== 'resolved').length === 1 ? 'y' : 'ies'}`
                          : ''}
                        .
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <Button variant="accent" size="sm" onClick={() => setSection('live_trips')}>
                        <Radio className="w-3.5 h-3.5" />
                        Live Trips Map
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSection(openIncidents.length > 0 ? 'safety' : 'assignment')}
                      >
                        {openIncidents.length > 0 ? `Safety Desk (${openIncidents.length})` : 'Assignment Board'}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard
                      label="Active Trips"
                      value={activeBookings.length}
                      subtext="Requested through in-progress"
                      tone="teal"
                      icon={<Radio className="w-4 h-4" />}
                    />
                    <KpiCard
                      label="Unassigned Queue"
                      value={unassignedBookings.length}
                      subtext="Needs driver confirmation"
                      tone={unassignedBookings.length > 0 ? 'warning' : 'success'}
                      icon={<CalendarClock className="w-4 h-4" />}
                    />
                    <KpiCard
                      label="Online Verified Drivers"
                      value={onlineDrivers.length}
                      subtext={`Out of ${verifiedDrivers.length} verified chauffeurs`}
                      tone="gold"
                      icon={<BadgeCheck className="w-4 h-4" />}
                    />
                    <KpiCard
                      label="Open Safety / SOS"
                      value={openIncidents.length}
                      subtext={
                        canSupport
                          ? `${openTickets.length} ticket${openTickets.length === 1 ? '' : 's'} · ${inquiries.filter((i) => i.status !== 'resolved').length} enquir${inquiries.filter((i) => i.status !== 'resolved').length === 1 ? 'y' : 'ies'}`
                          : `${openTickets.length} open support tickets`
                      }
                      tone={openIncidents.length > 0 ? 'danger' : 'default'}
                      icon={<ShieldAlert className="w-4 h-4" />}
                    />
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <Card className="xl:col-span-7 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                            Priority Unassigned Bookings
                          </h2>
                          <p className="text-xs text-[#68778A]">
                            Assign verified drivers immediately to protect arrival SLAs.
                          </p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => setSection('queue')}>
                          View Full Queue
                        </Button>
                      </div>
                      <DataTable
                        rowKey={(b) => b.bookingId}
                        rows={unassignedBookings.slice(0, 6)}
                        emptyTitle="Queue clear"
                        emptyDescription="All active bookings currently have an assigned driver."
                        columns={[
                          {
                            key: 'ref',
                            header: 'Reference',
                            render: (b) => (
                              <div>
                                <p className="font-mono text-xs font-semibold text-[#14243A]">
                                  {b.bookingReference}
                                </p>
                                <p className="text-xs text-[#68778A]">{b.pickupArea || b.city}</p>
                              </div>
                            ),
                          },
                          {
                            key: 'schedule',
                            header: 'Schedule',
                            sortValue: (b) => `${b.bookingDate} ${b.pickupTime}`,
                            render: (b) => (
                              <span className="text-xs tabular-nums">
                                {b.bookingDate} · {b.pickupTime}
                              </span>
                            ),
                          },
                          {
                            key: 'status',
                            header: 'Status',
                            sortValue: (b) => b.bookingStatus,
                            render: (b) => (
                              <StatusLabel
                                tone={bookingTone(b.bookingStatus)}
                                label={b.bookingStatus.replace(/_/g, ' ')}
                              />
                            ),
                          },
                          {
                            key: 'action',
                            header: 'Action',
                            align: 'right',
                            render: (b) => (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setInspectBooking(b)}
                                >
                                  Inspect
                                </Button>
                                {canDispatch ? (
                                  <Button
                                    size="sm"
                                    variant="accent"
                                    onClick={() => {
                                      setAssignTarget(b);
                                      setAssignDriverId(b.assignedDriverId ?? verifiedDrivers[0]?.driverId ?? '');
                                    }}
                                  >
                                    Assign
                                  </Button>
                                ) : null}
                              </div>
                            ),
                          },
                        ]}
                      />
                    </Card>

                    <Card className="xl:col-span-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                            Escalations &amp; Incidents
                          </h2>
                          <p className="text-xs text-[#68778A]">
                            Active SOS alerts and escalated support tickets.
                          </p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => setSection('safety')}>
                          Safety Desk
                        </Button>
                      </div>
                      {openIncidents.length === 0 && openTickets.length === 0 ? (
                        <EmptyState
                          icon={<CheckCircle2 className="w-5 h-5" />}
                          title="No active escalations"
                          description="All safety incidents and escalated support tickets are resolved."
                        />
                      ) : (
                        <div className="space-y-3">
                          {openIncidents.slice(0, 3).map((inc) => (
                            <div
                              key={inc.incidentId}
                              className="p-3.5 rounded-lg border border-red-200 bg-red-50/60 flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#D64C4C]">
                                  {inc.incidentType.replace('_', ' ').toUpperCase()} · {inc.severity}
                                </p>
                                <p className="text-sm font-medium text-[#172B43] mt-0.5 truncate">
                                  {inc.reporterName} — {inc.bookingReference || 'General'}
                                </p>
                                <p className="text-xs text-[#68778A] line-clamp-2 mt-0.5">
                                  {inc.description}
                                </p>
                              </div>
                              {canSafety ? (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setIncidentTarget(inc);
                                    setIncidentStatus(inc.status === 'open' ? 'acknowledged' : 'resolved');
                                    setIncidentNote(inc.adminNotes ?? '');
                                  }}
                                >
                                  Handle
                                </Button>
                              ) : (
                                <StatusLabel tone="neutral" label="View only" />
                              )}
                            </div>
                          ))}
                          {openTickets.slice(0, 3).map((t) => (
                            <div
                              key={t.ticketId}
                              className="p-3.5 rounded-lg border border-[#14243A]/10 bg-[#F6F4EF] flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#68778A]">
                                  Ticket · {t.category.replace('_', ' ')}
                                </p>
                                <p className="text-sm font-semibold text-[#14243A] truncate">
                                  {t.subject}
                                </p>
                                <p className="text-xs text-[#68778A] truncate">{t.userName}</p>
                              </div>
                              {canSupport ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setTicketTarget(t);
                                    setTicketStatus('resolved');
                                    setTicketNote(t.adminResolution ?? '');
                                  }}
                                >
                                  Review
                                </Button>
                              ) : (
                                <StatusLabel tone="neutral" label="View only" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              )}

              {section === 'live_trips' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <Card className="xl:col-span-5 space-y-3">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                      Active Trip Feed
                    </h2>
                    {activeBookings.length === 0 ? (
                      <EmptyState
                        icon={<Radio className="w-5 h-5" />}
                        title="No active trips"
                        description="Live bookings will appear here with GPS freshness tracking."
                      />
                    ) : (
                      <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                        {activeBookings.filter(matchesBookingQuery).map((b) => {
                          const selected = selectedLiveBooking?.bookingId === b.bookingId;
                          return (
                            <button
                              key={b.bookingId}
                              type="button"
                              onClick={() => setSelectedLiveBookingId(b.bookingId)}
                              className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#12A89D] bg-teal-50/40'
                                  : 'border-[#14243A]/10 bg-white hover:bg-[#F6F4EF]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-semibold text-[#14243A]">
                                  {b.bookingReference}
                                </span>
                                <StatusLabel
                                  tone={bookingTone(b.bookingStatus)}
                                  label={b.bookingStatus.replace(/_/g, ' ')}
                                />
                              </div>
                              <p className="text-xs text-[#172B43] mt-1 truncate">
                                {b.pickupAddress}
                              </p>
                              <div className="flex items-center justify-between gap-2 mt-2">
                                <span className="text-xs text-[#68778A] truncate">
                                  Driver: {b.assignedDriverName || 'Unassigned'}
                                </span>
                                <TelemetryFreshnessLabel
                                  lastUpdatedMs={b.lastLocationSyncAtMs}
                                  nowMs={nowMs}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Card>

                  <Card className="xl:col-span-7 space-y-4">
                    {selectedLiveBooking ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs text-[#68778A]">Selected Trip</p>
                            <h2 className="text-base font-bold text-[#14243A] font-display font-mono">
                              {selectedLiveBooking.bookingReference}
                            </h2>
                          </div>
                          <div className="flex items-center gap-3">
                            <TelemetryFreshnessLabel
                              lastUpdatedMs={
                                liveDriverLoc?.sharingEnabled === false
                                  ? null
                                  : (extractTimestampMs(liveDriverLoc?.updatedAt) ??
                                      selectedLiveBooking.lastLocationSyncAtMs ??
                                      null)
                              }
                              nowMs={nowMs}
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setInspectBooking(selectedLiveBooking)}
                            >
                              Inspect Details
                            </Button>
                            {canDispatch ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setAssignTarget(selectedLiveBooking);
                                  setAssignDriverId(
                                    selectedLiveBooking.assignedDriverId ?? verifiedDrivers[0]?.driverId ?? '',
                                  );
                                }}
                              >
                                Reassign Driver
                              </Button>
                            ) : null}
                          </div>
                        </div>

                        <p className="text-xs text-[#68778A]">
                          Coordinates are never plotted as live when GPS sharing stops or the last sync exceeds 90 seconds.
                        </p>

                        <LiveTripMap
                          bookingReference={selectedLiveBooking.bookingReference}
                          bookingStatus={selectedLiveBooking.bookingStatus}
                          pickupAddress={selectedLiveBooking.pickupAddress}
                          pickupCoords={{
                            lat: selectedLiveBooking.pickupLat ?? 17.4239,
                            lng: selectedLiveBooking.pickupLng ?? 78.427,
                          }}
                          destinationAddress={selectedLiveBooking.destinationAddress}
                          destinationCoords={
                            typeof selectedLiveBooking.destinationLat === 'number' &&
                            typeof selectedLiveBooking.destinationLng === 'number'
                              ? {
                                  lat: selectedLiveBooking.destinationLat,
                                  lng: selectedLiveBooking.destinationLng,
                                }
                              : undefined
                          }
                          driverLocation={liveDriverLoc}
                          driverName={selectedLiveBooking.assignedDriverName}
                          etaMinutes={selectedLiveBooking.driverEtaMinutes}
                          distanceKm={selectedLiveBooking.driverDistanceKm}
                          nowMs={nowMs}
                        />

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                          <div>
                            <p className="text-[#68778A]">Chauffeur</p>
                            <p className="font-semibold text-[#172B43] mt-0.5">
                              {selectedLiveBooking.assignedDriverName || 'Unassigned'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#68778A]">Vehicle</p>
                            <p className="font-semibold text-[#172B43] mt-0.5 truncate">
                              {selectedLiveBooking.vehicleSummary}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#68778A]">Reported ETA</p>
                            <p className="font-semibold text-[#172B43] mt-0.5 tabular-nums">
                              {typeof selectedLiveBooking.driverEtaMinutes === 'number'
                                ? `${selectedLiveBooking.driverEtaMinutes} min`
                                : 'Unavailable'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#68778A]">Fare Estimate</p>
                            <p className="font-semibold text-[#14243A] mt-0.5 tabular-nums">
                              {formatInr(selectedLiveBooking.finalFare ?? selectedLiveBooking.estimatedFare)}
                            </p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <EmptyState
                        icon={<MapPin className="w-5 h-5" />}
                        title="Select a trip to inspect"
                        description="Choose an active booking from the list to view pickup coordinates and telemetry status."
                      />
                    )}
                  </Card>
                </div>
              )}

              {(section === 'queue' || section === 'assignment') && (() => {
                const baseRows = (section === 'queue' ? activeBookings : bookings).filter(matchesBookingQuery);
                const countUnassigned = baseRows.filter(
                  (b) => !b.assignedDriverId || ['requested', 'matching'].includes(b.bookingStatus),
                ).length;
                const countInProgress = baseRows.filter((b) =>
                  ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(b.bookingStatus),
                ).length;
                const countCompleted = baseRows.filter((b) =>
                  ['completed', 'payment_pending', 'payment_completed'].includes(b.bookingStatus),
                ).length;
                const countCancelled = baseRows.filter((b) =>
                  ['cancelled', 'expired', 'rejected', 'refunded'].includes(b.bookingStatus),
                ).length;
                const filteredRows = baseRows.filter((b) => {
                  if (queueFilter === 'unassigned') {
                    return !b.assignedDriverId || ['requested', 'matching'].includes(b.bookingStatus);
                  }
                  if (queueFilter === 'in_progress') {
                    return ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(b.bookingStatus);
                  }
                  if (queueFilter === 'completed') {
                    return ['completed', 'payment_pending', 'payment_completed'].includes(b.bookingStatus);
                  }
                  if (queueFilter === 'cancelled') {
                    return ['cancelled', 'expired', 'rejected', 'refunded'].includes(b.bookingStatus);
                  }
                  return true;
                });
                return (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        {section === 'queue' ? 'Incoming & Active Booking Queue' : 'Driver Assignment Board'}
                      </h2>
                      <p className="text-xs text-[#68778A]">
                        Verify eligibility and assign or reassign verified chauffeurs.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-0.5 p-1 bg-[#F6F4EF] rounded-lg border border-[#14243A]/10">
                      {(
                        [
                          ['all', `All (${baseRows.length})`],
                          ['unassigned', `Unassigned (${countUnassigned})`],
                          ['in_progress', `In Progress (${countInProgress})`],
                          ...(section === 'assignment'
                            ? ([
                                ['completed', `Completed (${countCompleted})`],
                                ['cancelled', `Cancelled (${countCancelled})`],
                              ] as const)
                            : []),
                        ] as ['all' | 'unassigned' | 'in_progress' | 'completed' | 'cancelled', string][]
                      ).map(([f, label]) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setQueueFilter(f)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                            queueFilter === f
                              ? 'bg-white text-[#14243A] shadow-sm'
                              : 'text-[#68778A] hover:text-[#172B43]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <DataTable
                    rowKey={(b) => b.bookingId}
                    rows={filteredRows}
                    emptyTitle="No matching bookings"
                    emptyDescription="Adjust your status filter or search query to inspect other bookings."
                    columns={[
                      {
                        key: 'ref',
                        header: 'Reference',
                        render: (b) => (
                          <div>
                            <p className="font-mono text-xs font-semibold text-[#14243A]">{b.bookingReference}</p>
                            <p className="text-xs text-[#68778A] capitalize">{b.bookingType.replace('_', ' ')}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'pickup',
                        header: 'Pickup Zone',
                        sortValue: (b) => `${b.bookingDate} ${b.pickupTime}`,
                        render: (b) => (
                          <div className="max-w-[240px]">
                            <p className="text-xs font-medium text-[#172B43] truncate">{b.pickupAddress}</p>
                            <p className="text-xs text-[#68778A]">{b.bookingDate} · {b.pickupTime}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'driver',
                        header: 'Assigned Driver',
                        sortValue: (b) => b.assignedDriverName || 'zzz',
                        render: (b) => (
                          <span className="text-xs text-[#172B43]">
                            {b.assignedDriverName || 'Unassigned'}
                          </span>
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        sortValue: (b) => b.bookingStatus,
                        render: (b) => (
                          <StatusLabel
                            tone={bookingTone(b.bookingStatus)}
                            label={b.bookingStatus.replace(/_/g, ' ')}
                          />
                        ),
                      },
                      {
                        key: 'fare',
                        header: 'Fare',
                        align: 'right',
                        sortValue: (b) => b.finalFare ?? b.estimatedFare,
                        render: (b) => formatInr(b.finalFare ?? b.estimatedFare),
                      },
                      {
                        key: 'actions',
                        header: 'Dispatch',
                        align: 'right',
                        render: (b) => (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setInspectBooking(b)}
                            >
                              Inspect
                            </Button>
                            {canDispatch && ACTIVE_BOOKING_STATES.has(b.bookingStatus) ? (
                              <Button
                                size="sm"
                                variant={b.assignedDriverId ? 'secondary' : 'accent'}
                                onClick={() => {
                                  setAssignTarget(b);
                                  setAssignDriverId(b.assignedDriverId ?? verifiedDrivers[0]?.driverId ?? '');
                                }}
                              >
                                {b.assignedDriverId ? 'Reassign' : 'Assign'}
                              </Button>
                            ) : null}
                          </div>
                        ),
                      },
                    ]}
                  />
                </Card>
                );
              })()}

              {section === 'drivers' && (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                      Chauffeur Availability Roster
                    </h2>
                    <div className="flex flex-wrap gap-0.5 p-1 bg-[#F6F4EF] rounded-lg border border-[#14243A]/10">
                      {(['all', 'online', 'busy', 'offline', 'pending'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setDriverFilter(f)}
                          className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                            driverFilter === f
                              ? 'bg-[#14243A] text-white shadow-xs'
                              : 'text-[#68778A] hover:text-[#14243A]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <DataTable
                    rowKey={(d) => d.driverId}
                    rows={filteredDrivers}
                    emptyTitle="No drivers match filter"
                    emptyDescription="Try changing the availability filter or search term."
                    columns={[
                      {
                        key: 'name',
                        header: 'Chauffeur',
                        render: (d) => (
                          <div>
                            <p className="font-semibold text-[#14243A]">{d.fullName}</p>
                            <p className="text-xs text-[#68778A]">{d.experienceYears} yrs · {d.transmissionCapabilities.join(', ')}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'zones',
                        header: 'Service Areas',
                        render: (d) => (
                          <span className="text-xs text-[#68778A]">
                            {d.serviceAreas.slice(0, 3).join(', ')}
                          </span>
                        ),
                      },
                      {
                        key: 'kyc',
                        header: 'KYC',
                        render: (d) => (
                          <StatusLabel
                            tone={d.verificationStatus === 'verified' ? 'success' : d.verificationStatus === 'rejected' ? 'danger' : 'warning'}
                            label={d.verificationStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      {
                        key: 'avail',
                        header: 'Availability',
                        render: (d) => (
                          <StatusLabel
                            tone={d.availabilityStatus === 'online' ? 'success' : d.availabilityStatus === 'busy' ? 'info' : 'neutral'}
                            label={d.availabilityStatus}
                          />
                        ),
                      },
                      {
                        key: 'rating',
                        header: 'Rating',
                        align: 'right',
                        sortValue: (d) => d.averageRating,
                        render: (d) => (d.averageRating > 0 ? d.averageRating.toFixed(1) : 'New'),
                      },
                    ]}
                  />
                </Card>
              )}

              {section === 'customers' && (
                <Card className="space-y-4">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                    Registered Customers
                  </h2>
                  <DataTable
                    rowKey={(u) => u.uid}
                    rows={customers.filter(
                      (c) =>
                        !q ||
                        c.fullName.toLowerCase().includes(q) ||
                        c.city.toLowerCase().includes(q),
                    )}
                    emptyTitle="No customers found"
                    emptyDescription="Customer accounts will appear here after registration."
                    columns={[
                      { key: 'name', header: 'Name', render: (c) => <span className="font-medium text-[#14243A]">{c.fullName}</span> },
                      { key: 'city', header: 'City', render: (c) => c.city },
                      {
                        key: 'status',
                        header: 'Account Status',
                        render: (c) => (
                          <StatusLabel
                            tone={c.accountStatus === 'active' ? 'success' : 'warning'}
                            label={c.accountStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      {
                        key: 'trips',
                        header: 'Bookings',
                        align: 'right',
                        render: (c) => bookings.filter((b) => b.customerId === c.uid).length,
                      },
                    ]}
                  />
                </Card>
              )}

              {section === 'cancellations' && (
                <Card className="space-y-4">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                    Cancellations, Expired &amp; Rejected Trips
                  </h2>
                  <DataTable
                    rowKey={(b) => b.bookingId}
                    rows={cancelledBookings.filter(matchesBookingQuery)}
                    emptyTitle="No cancellations recorded"
                    emptyDescription="Cancelled, expired, or rejected bookings will be tracked here."
                    columns={[
                      { key: 'ref', header: 'Reference', render: (b) => <span className="font-mono text-xs font-semibold">{b.bookingReference}</span> },
                      { key: 'status', header: 'Outcome', render: (b) => <StatusLabel tone="danger" label={b.bookingStatus} /> },
                      { key: 'reason', header: 'Reason', render: (b) => <span className="text-xs text-[#68778A]">{b.cancellationReason || 'No reason specified'}</span> },
                      { key: 'fee', header: 'Fee', align: 'right', render: (b) => formatInr(b.cancellationFeeInr ?? 0) },
                    ]}
                  />
                </Card>
              )}

              {section === 'support' && (
                <div className="space-y-4">
                  <Card className="space-y-4">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                      Support Escalations Queue
                    </h2>
                    <DataTable
                      rowKey={(t) => t.ticketId}
                      rows={tickets.filter(
                        (t) =>
                          !q ||
                          t.subject.toLowerCase().includes(q) ||
                          t.userName.toLowerCase().includes(q) ||
                          (t.bookingReference ?? '').toLowerCase().includes(q),
                      )}
                      emptyTitle="No support tickets"
                      emptyDescription="Escalated customer and driver requests will appear here."
                      columns={[
                        {
                          key: 'subj',
                          header: 'Subject',
                          render: (t) => (
                            <div>
                              <p className="font-medium text-[#14243A]">{t.subject}</p>
                              <p className="text-xs text-[#68778A]">{t.userName} · {t.userRole}</p>
                            </div>
                          ),
                        },
                        { key: 'cat', header: 'Category', render: (t) => <span className="capitalize text-xs">{t.category.replace('_', ' ')}</span> },
                        {
                          key: 'status',
                          header: 'Status',
                          render: (t) => (
                            <StatusLabel
                              tone={t.status === 'resolved' ? 'success' : t.status === 'in_review' ? 'info' : 'warning'}
                              label={t.status.replace('_', ' ')}
                            />
                          ),
                        },
                        {
                          key: 'act',
                          header: 'Action',
                          align: 'right',
                          render: (t) =>
                            canSupport ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setTicketTarget(t);
                                  setTicketStatus(t.status === 'resolved' ? 'resolved' : 'in_review');
                                  setTicketNote(t.adminResolution ?? '');
                                }}
                              >
                                Update
                              </Button>
                            ) : (
                              <StatusLabel tone="neutral" label="Read only" />
                            ),
                        },
                      ]}
                    />
                  </Card>

                  {canSupport && (
                    <Card className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                          Public Website Enquiries
                        </h2>
                        <span className="text-xs text-[#68778A]">Submitted from /contact</span>
                      </div>
                      <DataTable
                        rowKey={(inq) => inq.inquiryId}
                        rows={inquiries.filter(
                          (inq) =>
                            !q ||
                            inq.ticketRef.toLowerCase().includes(q) ||
                            inq.fullName.toLowerCase().includes(q) ||
                            inq.email.toLowerCase().includes(q) ||
                            inq.topic.toLowerCase().includes(q),
                        )}
                        emptyTitle="No public enquiries"
                        emptyDescription="Messages submitted through the DriveMithra Contact page appear here."
                        columns={[
                          {
                            key: 'ref',
                            header: 'Reference',
                            render: (inq) => (
                              <div>
                                <p className="font-mono text-xs font-semibold text-[#14243A]">{inq.ticketRef}</p>
                                <p className="text-xs text-[#68778A]">{inq.fullName} · {inq.email}</p>
                              </div>
                            ),
                          },
                          {
                            key: 'topic',
                            header: 'Topic',
                            render: (inq) => <span className="text-xs text-[#172B43]">{inq.topic}</span>,
                          },
                          {
                            key: 'status',
                            header: 'Status',
                            render: (inq) => (
                              <StatusLabel
                                tone={inq.status === 'resolved' ? 'success' : inq.status === 'in_review' ? 'info' : 'warning'}
                                label={inq.status.replace('_', ' ')}
                              />
                            ),
                          },
                          {
                            key: 'act',
                            header: 'Action',
                            align: 'right',
                            render: (inq) => (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setInquiryTarget(inq);
                                  setInquiryStatus(inq.status === 'resolved' ? 'resolved' : 'in_review');
                                  setInquiryNote(inq.adminNotes ?? '');
                                }}
                              >
                                Review
                              </Button>
                            ),
                          },
                        ]}
                      />
                    </Card>
                  )}
                </div>
              )}

              {section === 'safety' && (
                <Card className="space-y-4">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                    Safety Incidents &amp; SOS Log
                  </h2>
                  <DataTable
                    rowKey={(i) => i.incidentId}
                    rows={incidents.filter(
                      (i) =>
                        !q ||
                        i.reporterName.toLowerCase().includes(q) ||
                        i.description.toLowerCase().includes(q) ||
                        (i.bookingReference ?? '').toLowerCase().includes(q),
                    )}
                    emptyTitle="No safety incidents"
                    emptyDescription="SOS alerts and breakdown reports will appear here immediately."
                    columns={[
                      {
                        key: 'type',
                        header: 'Incident',
                        render: (i) => (
                          <div>
                            <p className="font-semibold text-[#14243A] capitalize">{i.incidentType.replace('_', ' ')}</p>
                            <p className="text-xs text-[#68778A]">{i.reporterName} · {i.bookingReference || 'General'}</p>
                          </div>
                        ),
                      },
                      {
                        key: 'sev',
                        header: 'Severity',
                        render: (i) => (
                          <StatusLabel
                            tone={i.severity === 'critical' ? 'danger' : i.severity === 'high' ? 'warning' : 'info'}
                            label={i.severity}
                          />
                        ),
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (i) => (
                          <StatusLabel
                            tone={i.status === 'resolved' ? 'success' : i.status === 'acknowledged' ? 'info' : 'danger'}
                            label={i.status}
                          />
                        ),
                      },
                      {
                        key: 'action',
                        header: 'Response',
                        align: 'right',
                        render: (i) =>
                          canSafety ? (
                            <Button
                              size="sm"
                              variant={i.status === 'resolved' ? 'secondary' : 'danger'}
                              onClick={() => {
                                setIncidentTarget(i);
                                setIncidentStatus(i.status === 'open' ? 'acknowledged' : 'resolved');
                                setIncidentNote(i.adminNotes ?? '');
                              }}
                            >
                              {i.status === 'resolved' ? 'Notes' : 'Respond'}
                            </Button>
                          ) : (
                            <StatusLabel tone="neutral" label="Read only" />
                          ),
                      },
                    ]}
                  />
                </Card>
              )}
            </>
          )}
        </div>

        {/* Assign Driver Modal */}
        <Modal
          open={Boolean(assignTarget)}
          title={`Assign Driver · ${assignTarget?.bookingReference ?? ''}`}
          onClose={() => setAssignTarget(null)}
        >
          <div className="space-y-4">
            <div className="text-xs text-[#68778A] p-3 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10">
              <p className="font-medium text-[#172B43]">{assignTarget?.pickupAddress}</p>
              <p className="mt-0.5">
                {assignTarget?.vehicleSummary} · {assignTarget?.bookingDate} {assignTarget?.pickupTime}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">
                Select Verified Driver
              </label>
              <select
                value={assignDriverId}
                onChange={(e) => setAssignDriverId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">Choose driver...</option>
                {verifiedDrivers.map((d) => (
                  <option key={d.driverId} value={d.driverId}>
                    {d.fullName} ({d.availabilityStatus}) · {d.experienceYears} yrs
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">
                Dispatch Note (Audit Logged)
              </label>
              <input
                type="text"
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                placeholder="Reason for manual assignment"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setAssignTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="accent"
                disabled={!assignDriverId || assigning}
                onClick={() => void handleManualAssign()}
              >
                {assigning ? 'Assigning...' : 'Confirm Assignment'}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Support Ticket Modal */}
        <Modal
          open={Boolean(ticketTarget)}
          title={`Support Ticket · ${ticketTarget?.subject ?? ''}`}
          onClose={() => setTicketTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-[#68778A]">{ticketTarget?.description}</p>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">Status</label>
              <select
                value={ticketStatus}
                onChange={(e) => setTicketStatus(e.target.value as SupportTicketStatus)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">
                Resolution Notes
              </label>
              <textarea
                rows={3}
                value={ticketNote}
                onChange={(e) => setTicketNote(e.target.value)}
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                placeholder="Summary of resolution shared with the user..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTicketTarget(null)}>
                Cancel
              </Button>
              <Button disabled={savingTicket} onClick={() => void handleSaveTicket()}>
                {savingTicket ? 'Saving...' : 'Save Update'}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Public Contact Enquiry Modal */}
        <Modal
          open={Boolean(inquiryTarget)}
          title={`Enquiry · ${inquiryTarget?.ticketRef ?? ''}`}
          onClose={() => setInquiryTarget(null)}
        >
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-[#F6F4EF] border border-[#14243A]/10 text-xs text-[#172B43] space-y-1">
              <p className="font-semibold">
                {inquiryTarget?.fullName} ({inquiryTarget?.email}
                {inquiryTarget?.phone ? ` · ${inquiryTarget.phone}` : ''})
              </p>
              <p className="text-[#68778A]">{inquiryTarget?.topic}</p>
              <p className="pt-1 whitespace-pre-wrap">{inquiryTarget?.message}</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">Status</label>
              <select
                value={inquiryStatus}
                onChange={(e) => setInquiryStatus(e.target.value as ContactInquiryStatus)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">
                Staff Notes
              </label>
              <textarea
                rows={3}
                value={inquiryNote}
                onChange={(e) => setInquiryNote(e.target.value)}
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                placeholder="Record callback notes or resolution summary..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setInquiryTarget(null)}>
                Cancel
              </Button>
              <Button disabled={savingInquiry} onClick={() => void handleSaveInquiry()}>
                {savingInquiry ? 'Saving...' : 'Save Enquiry'}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Safety Incident Modal */}
        <Modal
          open={Boolean(incidentTarget)}
          title={`Safety Incident · ${incidentTarget?.incidentType.replace('_', ' ') ?? ''}`}
          onClose={() => setIncidentTarget(null)}
        >
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{incidentTarget?.description}</span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">Status</label>
              <select
                value={incidentStatus}
                onChange={(e) => setIncidentStatus(e.target.value as EmergencyStatus)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B43] mb-1.5">
                Operations Notes
              </label>
              <textarea
                rows={3}
                value={incidentNote}
                onChange={(e) => setIncidentNote(e.target.value)}
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                placeholder="Document call check-ins, dispatch escalation, or closure..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setIncidentTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={savingIncident}
                onClick={() => void handleSaveIncident()}
              >
                {savingIncident ? 'Saving...' : 'Update Incident'}
              </Button>
            </div>
          </div>
        </Modal>

        <BookingDetailModal
          booking={inspectBooking}
          onClose={() => setInspectBooking(null)}
          users={users}
          drivers={drivers}
          payments={payments}
          refunds={refunds}
          tickets={tickets}
          incidents={incidents}
          onAssignDriver={
            canDispatch
              ? (b) => {
                  setInspectBooking(null);
                  setAssignTarget(b);
                  setAssignDriverId(b.assignedDriverId ?? verifiedDrivers[0]?.driverId ?? '');
                }
              : undefined
          }
        />
      </WorkspaceShell>
    </PermissionGuard>
  );
}
