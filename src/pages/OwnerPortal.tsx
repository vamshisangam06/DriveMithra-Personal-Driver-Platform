import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  Download,
  FileText,
  IndianRupee,
  MapPin,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminListBookings,
  adminListDriverEarnings,
  adminListDrivers,
  adminListPayments,
  adminListPayouts,
  adminListReviews,
  adminListUsers,
  downloadBookingsReportCsv,
  downloadDriverPerformanceCsv,
  downloadPayoutsCsv,
  downloadRevenueReportCsv,
} from '../services/firestore';
import {
  buildOperationsAnalyticsReport,
  filterBookingsForReport,
  type ReportDateRange,
} from '../../server/services/reportingService';
import type {
  BookingRecord,
  DriverEarningRecord,
  DriverProfile,
  PaymentRecord,
  PayoutRecord,
  PortalWorkspaceId,
  ReviewRecord,
  UserProfile,
} from '../types/domain';
import { formatInr } from '../utils/validation';
import {
  Button,
  Card,
  DataTable,
  ErrorBanner,
  KpiCard,
  LoadingSkeleton,
  PermissionGuard,
  StatusLabel,
} from '../components/ui/Primitives';
import { WorkspaceShell, type WorkspaceNavItem } from '../components/workspace/WorkspaceShell';

type OwnerSection =
  | 'overview'
  | 'revenue'
  | 'bookings'
  | 'customers'
  | 'drivers'
  | 'areas'
  | 'payouts'
  | 'reports';

const SECTION_TITLES: Record<OwnerSection, string> = {
  overview: 'Business Overview',
  revenue: 'Revenue & Profitability',
  bookings: 'Bookings Analytics',
  customers: 'Customer Growth',
  drivers: 'Driver Performance',
  areas: 'Service Area Performance',
  payouts: 'Payout Overview',
  reports: 'Business Reports & Exports',
};

function HorizontalBarChart({
  rows,
  formatValue,
  barColor = 'bg-[#12A89D]',
}: {
  rows: { label: string; value: number; meta?: string }[];
  formatValue: (v: number) => string;
  barColor?: string;
}) {
  const maxVal = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) {
    return <p className="text-sm text-[#68778A] py-4">No data in the selected date window.</p>;
  }
  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const pct = Math.max(2, Math.round((row.value / maxVal) * 100));
        return (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-[#172B43] truncate">{row.label}</span>
              <span className="tabular-nums font-semibold text-[#14243A] shrink-0">
                {formatValue(row.value)}
                {row.meta ? <span className="text-[#68778A] font-normal"> · {row.meta}</span> : null}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor} animate-bar-grow`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OwnerPortal() {
  const {
    firebaseUser,
    userProfile,
    allowedWorkspaces,
    hasWorkspaceAccess,
    roleLabel,
    setActivePortal,
    signOut,
  } = useAuth();
  const canAccessOwner = hasWorkspaceAccess('owner');
  const [section, setSection] = useState<OwnerSection>('overview');
  const [dateRange, setDateRange] = useState<ReportDateRange>('30d');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [earnings, setEarnings] = useState<DriverEarningRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!canAccessOwner) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [bData, payData, eData, poData, dData, uData, rData] = await Promise.all([
        adminListBookings(),
        adminListPayments(),
        adminListDriverEarnings(),
        adminListPayouts(),
        adminListDrivers(),
        adminListUsers(),
        adminListReviews(),
      ]);
      setBookings(bData);
      setPayments(payData);
      setEarnings(eData);
      setPayouts(poData);
      setDrivers(dData);
      setUsers(uData);
      setReviews(rData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load executive analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canAccessOwner]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredBookings = useMemo(
    () => filterBookingsForReport(bookings, { dateRange }),
    [bookings, dateRange],
  );

  const filteredPayments = useMemo(() => {
    const ids = new Set(filteredBookings.map((b) => b.bookingId));
    return payments.filter((p) => ids.has(p.bookingId));
  }, [filteredBookings, payments]);

  const q = search.trim().toLowerCase();

  const report = useMemo(
    () =>
      buildOperationsAnalyticsReport({
        bookings: filteredBookings,
        payments,
        driverEarnings: earnings,
        payouts,
        drivers,
        users,
        reviews,
      }),
    [filteredBookings, payments, earnings, payouts, drivers, users, reviews],
  );

  const activeDriversCount = useMemo(
    () => drivers.filter((d) => d.verificationStatus === 'verified').length,
    [drivers],
  );

  const avgRating = useMemo(() => {
    const published = reviews.filter((r) => r.status === 'published');
    if (published.length === 0) return '—';
    const avg = published.reduce((s, r) => s + r.rating, 0) / published.length;
    return `${avg.toFixed(1)} / 5`;
  }, [reviews]);

  // Distinguish New (1 booking) vs Repeat (2+ bookings) customers
  const customerRetention = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of filteredBookings) {
      counts.set(b.customerId, (counts.get(b.customerId) ?? 0) + 1);
    }
    let single = 0;
    let repeat = 0;
    for (const c of counts.values()) {
      if (c >= 2) repeat += 1;
      else single += 1;
    }
    return { activeCustomers: counts.size, single, repeat };
  }, [filteredBookings]);

  const bookingsByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of filteredBookings) {
      const key = b.bookingType.replace('_', ' ');
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredBookings]);

  const cancellationReasons = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of filteredBookings) {
      if (!['cancelled', 'expired', 'rejected'].includes(b.bookingStatus)) continue;
      const reason = b.cancellationReason?.trim() || (b.bookingStatus === 'expired' ? 'Matching expired' : 'Unspecified');
      map.set(reason, (map.get(reason) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredBookings]);

  const navItems: WorkspaceNavItem<OwnerSection>[] = [
    { id: 'overview', label: 'Business Overview', group: 'Executive', icon: TrendingUp },
    { id: 'revenue', label: 'Revenue & Profitability', group: 'Executive', icon: IndianRupee },
    { id: 'bookings', label: 'Bookings Analytics', group: 'Growth', icon: BarChart3 },
    { id: 'customers', label: 'Customer Growth', group: 'Growth', icon: Users },
    { id: 'drivers', label: 'Driver Performance', group: 'Supply', icon: BadgeCheck },
    { id: 'areas', label: 'Service Area Performance', group: 'Supply', icon: MapPin },
    { id: 'payouts', label: 'Payout Overview', group: 'Finance', icon: Wallet },
    { id: 'reports', label: 'Business Reports', group: 'Finance', icon: FileText },
  ];

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] = allowedWorkspaces;

  const dateRangeControl = (
    <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-slate-200 rounded-lg">
      {([
        { id: 'today', label: 'Today' },
        { id: '7d', label: '7d' },
        { id: '30d', label: '30d' },
        { id: 'all', label: 'All' },
      ] as { id: ReportDateRange; label: string }[]).map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => setDateRange(opt.id)}
          className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
            dateRange === opt.id
              ? 'bg-white text-[#14243A] shadow-sm'
              : 'text-[#68778A] hover:text-[#172B43]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <PermissionGuard
      allowed={canAccessOwner}
      workspaceName="Owner"
      onReturn={() =>
        setActivePortal(
          allowedWorkspaces[0] ?? (userProfile?.role === 'driver' ? 'driver' : 'customer'),
        )
      }
    >
      <WorkspaceShell
        workspace="owner"
        workspaceSubtitle="Owner Executive"
        navItems={navItems}
        activeId={section}
        onSelectNav={setSection}
        pageTitle={SECTION_TITLES[section]}
        breadcrumbs={['DriveMithra', 'Owner', SECTION_TITLES[section]]}
        userEmail={firebaseUser?.email}
        userRoleLabel={roleLabel}
        authorizedWorkspaces={authorizedWorkspaces}
        onSwitchWorkspace={(target) => setActivePortal(target)}
        onSignOut={() => void signOut()}
        onRefresh={() => void loadData(true)}
        refreshing={refreshing}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search driver, customer, zone..."
        headerActions={dateRangeControl}
      >
        <div className="space-y-6">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          {loading ? (
            <Card>
              <LoadingSkeleton rows={5} />
            </Card>
          ) : (
            <>
              {section === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard
                      label="Gross Booking Value (GBV)"
                      value={formatInr(report.grossBookingValueInr)}
                      subtext="Total booking value (not platform profit)"
                      tone="default"
                    />
                    <KpiCard
                      label="Platform Commission"
                      value={formatInr(report.platformCommissionInr)}
                      subtext="Captured commission before operating costs"
                      tone="teal"
                    />
                    <KpiCard
                      label="Completed Trips"
                      value={report.completedBookings}
                      subtext={`${report.completionRatePercent}% completion · ${report.cancellationRatePercent}% cancelled`}
                      tone="success"
                    />
                    <KpiCard
                      label="Pending Payouts"
                      value={formatInr(report.payoutsPendingInr)}
                      subtext={`${activeDriversCount} verified drivers · Avg rating ${avgRating}`}
                      tone={report.payoutsPendingInr > 0 ? 'warning' : 'default'}
                    />
                  </div>

                  <p className="text-xs text-[#68778A] bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                    Accounting note: Gross Booking Value reflects total customer fare value, Platform Commission reflects captured platform share, and Driver Net Earnings reflect payable chauffeur share. Net operating profit requires deducting gateway fees, refunds, taxes, and fixed overheads.
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card className="space-y-4">
                      <h2 className="text-base font-bold text-[#14243A] font-display">
                        Bookings by Service Type
                      </h2>
                      <HorizontalBarChart
                        rows={bookingsByType}
                        formatValue={(v) => `${v} trip${v === 1 ? '' : 's'}`}
                        barColor="bg-[#14243A]"
                      />
                    </Card>
                    <Card className="space-y-4">
                      <h2 className="text-base font-bold text-[#14243A] font-display">
                        Revenue by Hyderabad Zone
                      </h2>
                      <HorizontalBarChart
                        rows={report.zoneBreakdown.slice(0, 6).map((z) => ({
                          label: z.zone,
                          value: z.grossFareInr,
                          meta: `${z.bookings} trips`,
                        }))}
                        formatValue={(v) => formatInr(v)}
                        barColor="bg-[#12A89D]"
                      />
                    </Card>
                  </div>
                </div>
              )}

              {section === 'revenue' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#68778A] bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                    <span>
                      Period window:{' '}
                      <strong className="text-[#14243A] uppercase">{dateRange}</strong> ·
                      Excludes cancelled and rejected bookings from GBV.
                    </span>
                    <span className="tabular-nums font-semibold text-[#12A89D]">
                      Effective take rate:{' '}
                      {report.capturedRevenueInr > 0
                        ? `${Math.round((report.platformCommissionInr / report.capturedRevenueInr) * 1000) / 10}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard label="Gross Booking Value" value={formatInr(report.grossBookingValueInr)} subtext="Excludes cancelled/rejected" />
                    <KpiCard label="Captured Payments" value={formatInr(report.capturedRevenueInr)} subtext="Settled via Razorpay" tone="teal" />
                    <KpiCard label="Platform Commission" value={formatInr(report.platformCommissionInr)} subtext="Gross share before costs" tone="success" />
                    <KpiCard label="Driver Net Earnings" value={formatInr(report.driverNetEarningsInr)} subtext="Payable chauffeur pool" />
                  </div>
                  <Card className="space-y-4">
                    <h2 className="text-base font-bold text-[#14243A] font-display">
                      Value Waterfall Reconciliation
                    </h2>
                    <HorizontalBarChart
                      rows={[
                        { label: 'Gross Booking Value (GBV)', value: report.grossBookingValueInr },
                        { label: 'Captured Customer Payments', value: report.capturedRevenueInr },
                        { label: 'Driver Net Earnings Pool', value: report.driverNetEarningsInr },
                        { label: 'Platform Commission Revenue', value: report.platformCommissionInr },
                        { label: 'Processed Driver Payouts', value: report.payoutsProcessedInr },
                      ]}
                      formatValue={(v) => formatInr(v)}
                    />
                  </Card>
                </div>
              )}

              {section === 'bookings' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="space-y-4">
                    <h2 className="text-base font-bold text-[#14243A] font-display">
                      Volume by Booking Category
                    </h2>
                    <HorizontalBarChart
                      rows={bookingsByType}
                      formatValue={(v) => `${v} bookings`}
                      barColor="bg-[#14243A]"
                    />
                  </Card>
                  <Card className="space-y-4">
                    <h2 className="text-base font-bold text-[#14243A] font-display">
                      Cancellation Reasons
                    </h2>
                    <HorizontalBarChart
                      rows={cancellationReasons}
                      formatValue={(v) => `${v}`}
                      barColor="bg-[#D64C4C]"
                    />
                  </Card>
                </div>
              )}

              {section === 'customers' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard label="Active Customers" value={customerRetention.activeCustomers} subtext="Placed >= 1 booking in period" />
                    <KpiCard label="First-Time Customers" value={customerRetention.single} subtext="1 booking in window" tone="teal" />
                    <KpiCard label="Repeat Customers" value={customerRetention.repeat} subtext="2+ bookings in window" tone="success" />
                  </div>
                  <Card className="space-y-4">
                    <h2 className="text-base font-bold text-[#14243A] font-display">
                      Customer Activity Leaderboard
                    </h2>
                    <DataTable
                      rowKey={(c) => c.customerId}
                      rows={report.customerActivity.filter(
                        (c) =>
                          !q ||
                          c.fullName.toLowerCase().includes(q) ||
                          c.city.toLowerCase().includes(q),
                      )}
                      emptyTitle="No customer bookings yet"
                      emptyDescription="Customer spend and retention metrics appear once trips are booked."
                      columns={[
                        {
                          key: 'name',
                          header: 'Customer',
                          sortValue: (c) => c.fullName,
                          render: (c) => <span className="font-medium text-[#14243A]">{c.fullName}</span>,
                        },
                        { key: 'city', header: 'City', sortValue: (c) => c.city, render: (c) => c.city },
                        { key: 'total', header: 'Bookings', align: 'right', sortValue: (c) => c.totalBookings, render: (c) => c.totalBookings },
                        { key: 'comp', header: 'Completed', align: 'right', sortValue: (c) => c.completedTrips, render: (c) => c.completedTrips },
                        { key: 'spend', header: 'Captured Spend', align: 'right', sortValue: (c) => c.totalSpendInr, render: (c) => formatInr(c.totalSpendInr) },
                      ]}
                    />
                  </Card>
                </div>
              )}

              {section === 'drivers' && (
                <Card className="space-y-4">
                  <h2 className="text-base font-bold text-[#14243A] font-display">
                    Driver Performance Scorecard
                  </h2>
                  <DataTable
                    rowKey={(d) => d.driverId}
                    rows={report.driverPerformance.filter(
                      (d) =>
                        !q ||
                        d.fullName.toLowerCase().includes(q) ||
                        d.verificationStatus.toLowerCase().includes(q),
                    )}
                    emptyTitle="No driver metrics yet"
                    emptyDescription="Driver earnings and ratings populate as trips are completed."
                    columns={[
                      {
                        key: 'name',
                        header: 'Chauffeur',
                        sortValue: (d) => d.fullName,
                        render: (d) => <span className="font-semibold text-[#14243A]">{d.fullName}</span>,
                      },
                      {
                        key: 'kyc',
                        header: 'KYC',
                        sortValue: (d) => d.verificationStatus,
                        render: (d) => (
                          <StatusLabel
                            tone={d.verificationStatus === 'verified' ? 'success' : 'warning'}
                            label={d.verificationStatus.replace('_', ' ')}
                          />
                        ),
                      },
                      { key: 'assigned', header: 'Assigned', align: 'right', sortValue: (d) => d.assignedBookings, render: (d) => d.assignedBookings },
                      { key: 'completed', header: 'Completed', align: 'right', sortValue: (d) => d.completedTrips, render: (d) => d.completedTrips },
                      { key: 'rating', header: 'Avg Rating', align: 'right', sortValue: (d) => (d.reviewCount > 0 ? d.averageRating : 0), render: (d) => (d.reviewCount > 0 ? `${d.averageRating.toFixed(1)} (${d.reviewCount})` : '—') },
                      { key: 'earn', header: 'Net Earnings', align: 'right', sortValue: (d) => d.netEarningsInr, render: (d) => formatInr(d.netEarningsInr) },
                    ]}
                  />
                </Card>
              )}

              {section === 'areas' && (
                <div className="space-y-6">
                  <Card className="space-y-4">
                    <h2 className="text-base font-bold text-[#14243A] font-display">
                      Hyderabad Service Area Performance
                    </h2>
                    <HorizontalBarChart
                      rows={report.zoneBreakdown
                        .filter((z) => !q || z.zone.toLowerCase().includes(q))
                        .map((z) => ({
                          label: z.zone,
                          value: z.grossFareInr,
                          meta: `${z.completed}/${z.bookings} completed`,
                        }))}
                      formatValue={(v) => formatInr(v)}
                    />
                  </Card>
                  <DataTable
                    rowKey={(z) => z.zone}
                    rows={report.zoneBreakdown.filter((z) => !q || z.zone.toLowerCase().includes(q))}
                    emptyTitle="No zone data"
                    emptyDescription="Zone performance populates once bookings are created."
                    columns={[
                      { key: 'zone', header: 'Zone', sortValue: (z) => z.zone, render: (z) => <span className="font-medium text-[#14243A]">{z.zone}</span> },
                      { key: 'bookings', header: 'Bookings', align: 'right', sortValue: (z) => z.bookings, render: (z) => z.bookings },
                      { key: 'completed', header: 'Completed', align: 'right', sortValue: (z) => z.completed, render: (z) => z.completed },
                      { key: 'gbv', header: 'Gross Fare Value', align: 'right', sortValue: (z) => z.grossFareInr, render: (z) => formatInr(z.grossFareInr) },
                    ]}
                  />
                </div>
              )}

              {section === 'payouts' && (
                <div className="space-y-6">
                  <p className="text-xs text-[#68778A]">
                    Driver payout totals reflect all-time settlement withdrawal batches across completed trips.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <KpiCard label="Pending Payouts" value={formatInr(report.payoutsPendingInr)} subtext="Requested or approved settlements" tone="warning" />
                    <KpiCard label="Processed Payouts" value={formatInr(report.payoutsProcessedInr)} subtext="Completed chauffeur disbursements" tone="success" />
                  </div>
                  <DataTable
                    rowKey={(p) => p.payoutId}
                    rows={payouts.filter(
                      (p) =>
                        !q ||
                        p.driverName.toLowerCase().includes(q) ||
                        p.payoutStatus.toLowerCase().includes(q),
                    )}
                    emptyTitle="No payouts yet"
                    emptyDescription="Driver payout settlements appear here once requested."
                    columns={[
                      { key: 'driver', header: 'Driver', sortValue: (p) => p.driverName, render: (p) => p.driverName },
                      { key: 'method', header: 'Method', render: (p) => <span className="uppercase text-xs">{p.payoutMethod.replace('_', ' ')}</span> },
                      {
                        key: 'status',
                        header: 'Status',
                        sortValue: (p) => p.payoutStatus,
                        render: (p) => (
                          <StatusLabel
                            tone={p.payoutStatus === 'processed' ? 'success' : p.payoutStatus === 'rejected' ? 'danger' : 'warning'}
                            label={p.payoutStatus}
                          />
                        ),
                      },
                      { key: 'amt', header: 'Amount', align: 'right', sortValue: (p) => p.amount, render: (p) => formatInr(p.amount) },
                    ]}
                  />
                </div>
              )}

              {section === 'reports' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card className="space-y-3">
                    <h3 className="text-sm font-bold text-[#14243A] font-display">Bookings Report CSV</h3>
                    <p className="text-xs text-[#68778A]">
                      Exports {filteredBookings.length} booking records matching the selected date filter ({dateRange}).
                    </p>
                    <Button size="sm" onClick={() => downloadBookingsReportCsv(filteredBookings)}>
                      <Download className="w-4 h-4" />
                      Download Bookings CSV
                    </Button>
                  </Card>
                  <Card className="space-y-3">
                    <h3 className="text-sm font-bold text-[#14243A] font-display">Revenue & Payments CSV</h3>
                    <p className="text-xs text-[#68778A]">
                      Exports {filteredPayments.length} payment ledger entries matching the selected date filter ({dateRange}) with commission and GST breakdowns.
                    </p>
                    <Button size="sm" onClick={() => downloadRevenueReportCsv(filteredPayments)}>
                      <Download className="w-4 h-4" />
                      Download Revenue CSV
                    </Button>
                  </Card>
                  <Card className="space-y-3">
                    <h3 className="text-sm font-bold text-[#14243A] font-display">Driver Performance CSV</h3>
                    <p className="text-xs text-[#68778A]">
                      Exports {report.driverPerformance.length} chauffeur performance scorecards and ratings.
                    </p>
                    <Button size="sm" onClick={() => downloadDriverPerformanceCsv(report.driverPerformance)}>
                      <Download className="w-4 h-4" />
                      Download Drivers CSV
                    </Button>
                  </Card>
                  <Card className="space-y-3">
                    <h3 className="text-sm font-bold text-[#14243A] font-display">Driver Payouts CSV</h3>
                    <p className="text-xs text-[#68778A]">
                      Exports {payouts.length} driver payout records for bank/UPI reconciliation.
                    </p>
                    <Button size="sm" onClick={() => downloadPayoutsCsv(payouts)}>
                      <Download className="w-4 h-4" />
                      Download Payouts CSV
                    </Button>
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      </WorkspaceShell>
    </PermissionGuard>
  );
}
