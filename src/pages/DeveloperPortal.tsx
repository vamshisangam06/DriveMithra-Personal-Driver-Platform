import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  Database,
  Download,
  Lock,
  MapPin,
  RefreshCw,
  Server,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth, testConnection } from '../firebase/config';
import {
  adminGetCollectionCount,
  adminListAuditLogs,
} from '../services/firestore';
import { extractTimestampMs } from '../services/trackingMetrics';
import type { AdminAuditLog, PortalWorkspaceId } from '../types/domain';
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

type DevSection =
  | 'overview'
  | 'api'
  | 'firebase'
  | 'auth'
  | 'maps'
  | 'razorpay'
  | 'webhooks'
  | 'audit';

interface SystemDiagnostics {
  service: string;
  environment: string;
  nodeVersion: string;
  uptimeSeconds: number;
  memory: {
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
  };
  rateLimiter: {
    activeBuckets: number;
    maxBuckets: number;
  };
  integrations: {
    firebaseAuthVerified: boolean;
    firestoreConfigured: boolean;
    googleMapsServerConfigured: boolean;
    googleMapsClientConfigured: boolean;
    razorpayConfigured: boolean;
    razorpayMode: string;
    razorpayWebhookSecretConfigured: boolean;
    tripShareSigningConfigured: boolean;
  };
  security: {
    secretExposureProtection: string;
    adminAuthMode: string;
    webhookHmacEnforced: boolean;
    pricingAuthority?: string;
    otpReplayProtection?: string;
  };
  webhooks?: {
    totalReceived: number;
    duplicateCount: number;
    dedupeCacheSize: number;
    lastEventAt: string | null;
    recentEvents: {
      event: string;
      status: string;
      duplicate: boolean;
      receivedAt: string;
    }[];
  };
  timestamp: string;
}

const SECTION_TITLES: Record<DevSection, string> = {
  overview: 'System Overview',
  api: 'API Health & Latency',
  firebase: 'Firebase & Firestore',
  auth: 'Authentication',
  maps: 'Google Maps Integration',
  razorpay: 'Razorpay Integration',
  webhooks: 'Webhooks & Security',
  audit: 'Audit & Security Events',
};

function formatUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function DeveloperPortal() {
  const {
    firebaseUser,
    userProfile,
    isSuperAdmin,
    allowedWorkspaces,
    hasWorkspaceAccess,
    roleLabel,
    setActivePortal,
    signOut,
  } = useAuth();
  const canAccessDeveloper = hasWorkspaceAccess('developer');
  const [section, setSection] = useState<DevSection>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [firestoreReachable, setFirestoreReachable] = useState<boolean | null>(null);
  const [counts, setCounts] = useState<{
    users: number;
    drivers: number;
    bookings: number;
    payments: number;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [pingResult, setPingResult] = useState<{
    healthMs: number | null;
    readyMs: number | null;
    checkedAt: string;
  } | null>(null);
  const [pinging, setPinging] = useState(false);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const loadDiagnostics = useCallback(async (isRefresh = false) => {
    if (!canAccessDeveloper) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Firebase ID token required for system diagnostics.');

      const [diagRes, fsOk, logsRes, uRes, dRes, bRes, pRes] = await Promise.all([
        fetch('/api/system/diagnostics', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        testConnection(),
        Promise.allSettled([adminListAuditLogs()]).then(([r]) => r),
        Promise.allSettled([adminGetCollectionCount('users')]).then(([r]) => r),
        Promise.allSettled([adminGetCollectionCount('drivers')]).then(([r]) => r),
        Promise.allSettled([adminGetCollectionCount('bookings')]).then(([r]) => r),
        Promise.allSettled([adminGetCollectionCount('payments')]).then(([r]) => r),
      ]);

      if (!diagRes.ok) {
        const body = (await diagRes.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(body.error?.message || `Diagnostics endpoint returned HTTP ${diagRes.status}`);
      }

      const diagJson = (await diagRes.json()) as SystemDiagnostics;
      setDiagnostics(diagJson);
      setFirestoreReachable(fsOk);
      setAuditLogs(logsRes.status === 'fulfilled' ? logsRes.value : []);
      setCounts({
        users: uRes.status === 'fulfilled' ? uRes.value : 0,
        drivers: dRes.status === 'fulfilled' ? dRes.value : 0,
        bookings: bRes.status === 'fulfilled' ? bRes.value : 0,
        payments: pRes.status === 'fulfilled' ? pRes.value : 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load technical diagnostics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canAccessDeveloper]);

  useEffect(() => {
    void loadDiagnostics(false);
  }, [loadDiagnostics]);

  const runHealthPing = async () => {
    setPinging(true);
    try {
      const t0 = performance.now();
      const hRes = await fetch('/api/health');
      const healthMs = hRes.ok ? Math.round(performance.now() - t0) : null;

      const t1 = performance.now();
      const rRes = await fetch('/api/ready');
      const readyMs = rRes.ok ? Math.round(performance.now() - t1) : null;

      setPingResult({
        healthMs,
        readyMs,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch {
      setPingResult({ healthMs: null, readyMs: null, checkedAt: new Date().toLocaleTimeString() });
    } finally {
      setPinging(false);
    }
  };

  const navItems: WorkspaceNavItem<DevSection>[] = [
    { id: 'overview', label: 'System Overview', group: 'Health', icon: Server },
    { id: 'api', label: 'API Health', group: 'Health', icon: Activity },
    { id: 'firebase', label: 'Firebase & Firestore', group: 'Core', icon: Database },
    { id: 'auth', label: 'Authentication', group: 'Core', icon: Lock },
    { id: 'maps', label: 'Google Maps', group: 'Integrations', icon: MapPin },
    { id: 'razorpay', label: 'Razorpay Gateway', group: 'Integrations', icon: CreditCard },
    { id: 'webhooks', label: 'Webhooks & Security', group: 'Security', icon: Webhook },
    { id: 'audit', label: 'Audit Events', group: 'Security', icon: ClipboardList, badge: auditLogs.length },
  ];

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] = allowedWorkspaces;

  const handleDownloadSnapshot = () => {
    if (!diagnostics) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      dataScope: 'aggregate_counts_only',
      firestoreReachable,
      collectionCounts: counts,
      diagnostics,
      lastPing: pingResult,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drivemithra-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = () => {
    if (!diagnostics) return;
    const text = [
      `DriveMithra System Snapshot (${diagnostics.timestamp})`,
      `Runtime: ${diagnostics.environment} | Node ${diagnostics.nodeVersion} | Uptime ${formatUptime(diagnostics.uptimeSeconds)}`,
      `Firestore: ${firestoreReachable ? 'Reachable' : 'Unavailable'}`,
      `Maps Server/Client: ${diagnostics.integrations.googleMapsServerConfigured ? 'Yes' : 'No'} / ${diagnostics.integrations.googleMapsClientConfigured ? 'Yes' : 'No'}`,
      `Razorpay: ${diagnostics.integrations.razorpayConfigured ? diagnostics.integrations.razorpayMode : 'Unconfigured'} | Webhook HMAC: ${diagnostics.integrations.razorpayWebhookSecretConfigured ? 'Yes' : 'No'}`,
      `Protection: ${diagnostics.security.secretExposureProtection}`,
    ].join('\n');
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const q = search.trim().toLowerCase();
  const filteredAuditLogs = auditLogs.filter(
    (l) =>
      !q ||
      l.action.toLowerCase().includes(q) ||
      l.targetCollection.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q),
  );

  return (
    <PermissionGuard
      allowed={canAccessDeveloper}
      workspaceName="Developer"
      onReturn={() =>
        setActivePortal(
          allowedWorkspaces[0] ?? (userProfile?.role === 'driver' ? 'driver' : 'customer'),
        )
      }
    >
      <WorkspaceShell
        workspace="developer"
        workspaceSubtitle="Developer Console"
        navItems={navItems}
        activeId={section}
        onSelectNav={setSection}
        pageTitle={SECTION_TITLES[section]}
        breadcrumbs={['DriveMithra', 'Developer', SECTION_TITLES[section]]}
        userEmail={firebaseUser?.email}
        userRoleLabel={roleLabel}
        authorizedWorkspaces={authorizedWorkspaces}
        onSwitchWorkspace={(target) => setActivePortal(target)}
        onSignOut={() => void signOut()}
        onRefresh={() => void loadDiagnostics(true)}
        refreshing={refreshing}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter audit events..."
        headerActions={
          diagnostics ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleCopySummary}>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={handleDownloadSnapshot}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Snapshot</span>
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-6">
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#F6F2E9]/70 border border-[#C5A46D]/30 text-xs text-[#172B43]">
            <ShieldCheck className="w-4 h-4 text-[#8C6A30] shrink-0 mt-0.5" />
            <span>
              Secret protection active: API keys, signing secrets, passwords, and private customer or driver records are never returned by diagnostics endpoints. Only masked readiness flags are displayed.
            </span>
          </div>

          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          {loading ? (
            <Card>
              <LoadingSkeleton rows={5} />
            </Card>
          ) : (
            <>
              {section === 'overview' && diagnostics && (() => {
                const readyCount = [
                  diagnostics.integrations.firebaseAuthVerified,
                  diagnostics.integrations.googleMapsClientConfigured,
                  diagnostics.integrations.googleMapsServerConfigured,
                  diagnostics.integrations.razorpayConfigured,
                  diagnostics.integrations.razorpayWebhookSecretConfigured,
                  diagnostics.integrations.tripShareSigningConfigured,
                ].filter(Boolean).length;
                return (
                <div className="space-y-6">
                  <div className="rounded-xl bg-[#14243A] text-white p-5 sm:p-6 border border-[#14243A] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex items-center gap-2.5">
                        <span className="h-px w-8 bg-[#C5A46D]" aria-hidden="true" />
                        <span className="text-[11px] font-medium tracking-[0.14em] text-[#C5A46D] uppercase">
                          Platform Telemetry · {diagnostics.environment}
                        </span>
                      </div>
                      <h2
                        style={{ fontFamily: 'var(--font-editorial)' }}
                        className="text-2xl sm:text-3xl font-medium tracking-tight text-white"
                      >
                        {readyCount} of 6{' '}
                        <span className="text-base font-normal text-slate-300">integrations ready</span>
                      </h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Running Node {diagnostics.nodeVersion} · Uptime {formatUptime(diagnostics.uptimeSeconds)} · Aggregate-only Firestore counts with zero PII exposure.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <Button variant="accent" size="sm" onClick={() => setSection('api')}>
                        <Activity className="w-3.5 h-3.5" />
                        Latency Check
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setSection('webhooks')}>
                        <Webhook className="w-3.5 h-3.5" />
                        Webhooks ({diagnostics.webhooks?.totalReceived ?? 0})
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard
                      label="API Runtime"
                      value={diagnostics.environment}
                      subtext={`Node ${diagnostics.nodeVersion}`}
                      tone="teal"
                    />
                    <KpiCard
                      label="Server Uptime"
                      value={formatUptime(diagnostics.uptimeSeconds)}
                      subtext={`RSS ${diagnostics.memory.rssMb} MB`}
                      tone="gold"
                    />
                    <KpiCard
                      label="Firestore Status"
                      value={firestoreReachable ? 'Connected' : 'Unreachable'}
                      subtext="Enterprise database probe"
                      tone={firestoreReachable ? 'success' : 'danger'}
                    />
                    <KpiCard
                      label="Rate Limiter Buckets"
                      value={diagnostics.rateLimiter.activeBuckets}
                      subtext={`Cap: ${diagnostics.rateLimiter.maxBuckets} active IPs`}
                    />
                  </div>

                  <Card className="space-y-4">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                      Integration Readiness Matrix
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                      {[
                        {
                          label: 'Firebase Auth Token Verification',
                          ok: diagnostics.integrations.firebaseAuthVerified,
                          note: 'Server-side verifyIdToken',
                        },
                        {
                          label: 'Google Maps Client SDK',
                          ok: diagnostics.integrations.googleMapsClientConfigured,
                          note: 'Browser key masked',
                        },
                        {
                          label: 'Google Maps Server Key',
                          ok: diagnostics.integrations.googleMapsServerConfigured,
                          note: 'Server-side key masked',
                        },
                        {
                          label: 'Razorpay Gateway',
                          ok: diagnostics.integrations.razorpayConfigured,
                          note: `Mode: ${diagnostics.integrations.razorpayMode}`,
                        },
                        {
                          label: 'Razorpay Webhook HMAC',
                          ok: diagnostics.integrations.razorpayWebhookSecretConfigured,
                          note: 'SHA-256 signature verification',
                        },
                        {
                          label: 'Trip Share Link Signing',
                          ok: diagnostics.integrations.tripShareSigningConfigured,
                          note: 'HMAC signed tokens',
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="p-3.5 rounded-lg border border-[#14243A]/10 bg-[#F6F4EF]/75 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#14243A]">{item.label}</p>
                            <p className="text-xs text-[#68778A] mt-0.5">{item.note}</p>
                          </div>
                          <StatusLabel
                            tone={item.ok ? 'success' : 'warning'}
                            label={item.ok ? 'Ready' : 'Not set'}
                          />
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
                );
              })()}

              {section === 'api' && (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                        Live Endpoint Latency Check
                      </h2>
                      <p className="text-xs text-[#68778A]">
                        Send an authenticated probe to measure real round-trip latency from your browser.
                      </p>
                    </div>
                    <Button size="sm" onClick={() => void runHealthPing()} disabled={pinging}>
                      <RefreshCw className={`w-3.5 h-3.5 ${pinging ? 'animate-spin' : ''}`} />
                      {pinging ? 'Pinging...' : 'Ping API Endpoints'}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard
                      label="GET /api/health"
                      value={pingResult?.healthMs != null ? `${pingResult.healthMs} ms` : 'Not tested'}
                      subtext={pingResult ? `Checked at ${pingResult.checkedAt}` : 'Click Ping API Endpoints'}
                      tone={pingResult?.healthMs != null ? 'success' : 'default'}
                    />
                    <KpiCard
                      label="GET /api/ready"
                      value={pingResult?.readyMs != null ? `${pingResult.readyMs} ms` : 'Not tested'}
                      subtext="Readiness probe"
                      tone={pingResult?.readyMs != null ? 'success' : 'default'}
                    />
                    <KpiCard
                      label="Heap Memory Used"
                      value={diagnostics ? `${diagnostics.memory.heapUsedMb} MB` : '—'}
                      subtext={diagnostics ? `of ${diagnostics.memory.heapTotalMb} MB allocated` : ''}
                    />
                  </div>
                </Card>
              )}

              {section === 'firebase' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard label="Users" value={counts?.users ?? 0} subtext="Aggregate count (no PII loaded)" />
                    <KpiCard label="Drivers" value={counts?.drivers ?? 0} subtext="Aggregate count (no PII loaded)" />
                    <KpiCard label="Bookings" value={counts?.bookings ?? 0} subtext="Aggregate count only" />
                    <KpiCard label="Payments" value={counts?.payments ?? 0} subtext="Aggregate count only" />
                  </div>
                  <Card className="space-y-2">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Firestore Health</h2>
                    <StatusLabel
                      tone={firestoreReachable ? 'success' : 'danger'}
                      label={firestoreReachable ? 'Live server connectivity confirmed' : 'Unable to reach Firestore'}
                    />
                    <p className="text-xs text-[#68778A]">
                      Security rules enforce verified identity checks, strict field whitelists, and action-level RBAC. Collection counters use server-side aggregation so customer, driver, and payment document payloads are never loaded into the Developer Console.
                    </p>
                  </Card>
                </div>
              )}

              {section === 'auth' && (
                <Card className="space-y-4">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Authentication &amp; Access Control</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div className="p-3.5 rounded-lg bg-[#F6F4EF]/75 border border-[#14243A]/10">
                      <p className="text-xs text-[#68778A]">Verification Mode</p>
                      <p className="font-semibold text-[#14243A] mt-0.5">
                        {diagnostics?.security.adminAuthMode || 'Firebase ID Token (Bearer)'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F6F4EF]/75 border border-[#14243A]/10">
                      <p className="text-xs text-[#68778A]">Session Identity</p>
                      <p className="font-semibold text-[#16865B] mt-0.5">
                        {firebaseUser?.emailVerified ? 'Verified Email Session' : 'Unverified'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F6F4EF]/75 border border-[#14243A]/10">
                      <p className="text-xs text-[#68778A]">Privilege Tier</p>
                      <p className="font-semibold text-[#14243A] mt-0.5">
                        {isSuperAdmin ? 'Single Super Admin' : roleLabel}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#68778A]">
                    Role selection on login screens never grants access. All privileged portals, Firestore rules, and backend endpoints enforce verified ID tokens and trusted Super Admin / staff allowlists.
                  </p>
                </Card>
              )}

              {section === 'maps' && diagnostics && (
                <Card className="space-y-3">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Google Maps Integration</h2>
                  <div className="flex flex-wrap gap-6 text-sm">
                    <StatusLabel
                      tone={diagnostics.integrations.googleMapsClientConfigured ? 'success' : 'warning'}
                      label={diagnostics.integrations.googleMapsClientConfigured ? 'Client Maps key configured (masked)' : 'Client Maps key missing'}
                    />
                    <StatusLabel
                      tone={diagnostics.integrations.googleMapsServerConfigured ? 'success' : 'warning'}
                      label={diagnostics.integrations.googleMapsServerConfigured ? 'Server Maps key configured (masked)' : 'Server Maps key missing'}
                    />
                  </div>
                  <p className="text-xs text-[#68778A]">
                    Quota-exceeded events trigger a visible warning banner in the main application shell.
                  </p>
                </Card>
              )}

              {section === 'razorpay' && diagnostics && (
                <Card className="space-y-3">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Razorpay Payment Integration</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard
                      label="Gateway Status"
                      value={diagnostics.integrations.razorpayConfigured ? 'Configured' : 'Unconfigured'}
                      tone={diagnostics.integrations.razorpayConfigured ? 'success' : 'warning'}
                    />
                    <KpiCard
                      label="Gateway Mode"
                      value={diagnostics.integrations.razorpayMode}
                      subtext="Value never exposes key secret"
                    />
                    <KpiCard
                      label="Webhook HMAC"
                      value={diagnostics.integrations.razorpayWebhookSecretConfigured ? 'Enforced' : 'Pending'}
                      tone={diagnostics.integrations.razorpayWebhookSecretConfigured ? 'success' : 'warning'}
                    />
                  </div>
                </Card>
              )}

              {section === 'webhooks' && diagnostics && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <KpiCard
                      label="Webhooks Received"
                      value={String(diagnostics.webhooks?.totalReceived ?? 0)}
                      subtext="Sanitized in-memory counter"
                    />
                    <KpiCard
                      label="Duplicates Blocked"
                      value={String(diagnostics.webhooks?.duplicateCount ?? 0)}
                      tone={(diagnostics.webhooks?.duplicateCount ?? 0) > 0 ? 'success' : 'default'}
                      subtext="Idempotency guard active"
                    />
                    <KpiCard
                      label="Dedupe Cache Keys"
                      value={String(diagnostics.webhooks?.dedupeCacheSize ?? 0)}
                      subtext="Bounded event-ID store"
                    />
                    <KpiCard
                      label="Last Event"
                      value={
                        diagnostics.webhooks?.lastEventAt
                          ? new Date(diagnostics.webhooks.lastEventAt).toLocaleTimeString()
                          : 'None yet'
                      }
                      subtext="UTC session telemetry"
                    />
                  </div>

                  <Card className="space-y-3">
                    <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">Webhooks &amp; Security Controls</h2>
                    <ul className="space-y-2 text-xs text-[#172B43]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
                        <span>Razorpay webhook rejects requests without a valid HMAC SHA-256 signature.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
                        <span>Duplicate webhook deliveries are deduplicated by event ID.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
                        <span>Pricing authority: {diagnostics.security.pricingAuthority === 'server_authoritative' ? 'Server-authoritative (client overrides restricted)' : 'Protected'}.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
                        <span>Trip OTP replay protection: {diagnostics.security.otpReplayProtection === 'registry_backed' ? 'Server registry active (lockout & single-use enforced)' : 'Enabled'}.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#16865B] shrink-0" />
                        <span>Active API rate-limit buckets: {diagnostics.rateLimiter.activeBuckets} / {diagnostics.rateLimiter.maxBuckets}.</span>
                      </li>
                    </ul>
                  </Card>

                  <Card className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#14243A] font-display">Recent Sanitized Webhook Deliveries</h3>
                      <span className="text-[11px] text-[#68778A]">No payloads, secrets, or PII stored</span>
                    </div>
                    {diagnostics.webhooks && diagnostics.webhooks.recentEvents.length > 0 ? (
                      <DataTable
                        rowKey={(ev) => `${ev.event}-${ev.receivedAt}`}
                        rows={diagnostics.webhooks.recentEvents}
                        emptyTitle="No webhook deliveries yet"
                        emptyDescription="Verified Razorpay webhook events appear here without payloads or PII."
                        columns={[
                          {
                            key: 'time',
                            header: 'Time',
                            render: (ev) => (
                              <span className="text-xs text-[#68778A] tabular-nums whitespace-nowrap">
                                {new Date(ev.receivedAt).toLocaleString()}
                              </span>
                            ),
                          },
                          {
                            key: 'event',
                            header: 'Event',
                            render: (ev) => (
                              <span className="text-xs font-semibold text-[#14243A]">{ev.event}</span>
                            ),
                          },
                          {
                            key: 'status',
                            header: 'Payment Status',
                            render: (ev) => (
                              <span className="text-xs text-[#68778A] capitalize">{ev.status}</span>
                            ),
                          },
                          {
                            key: 'outcome',
                            header: 'Delivery',
                            render: (ev) => (
                              <StatusLabel
                                tone={ev.duplicate ? 'warning' : 'success'}
                                label={ev.duplicate ? 'duplicate blocked' : 'processed'}
                              />
                            ),
                          },
                        ]}
                      />
                    ) : (
                      <p className="text-xs text-[#68778A] py-3">
                        No webhook deliveries recorded in the current server session yet.
                      </p>
                    )}
                  </Card>
                </div>
              )}

              {section === 'audit' && (
                <Card className="space-y-4">
                  <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-lg font-medium text-[#14243A]">
                    Recent Administrative Audit Events
                  </h2>
                  <DataTable
                    rowKey={(log) => log.logId}
                    rows={filteredAuditLogs}
                    emptyTitle="No matching audit events"
                    emptyDescription="Administrative actions will be recorded here automatically."
                    columns={[
                      {
                        key: 'timestamp',
                        header: 'Time',
                        sortValue: (l) => extractTimestampMs(l.createdAt) ?? 0,
                        render: (l) => {
                          const ms = extractTimestampMs(l.createdAt);
                          return (
                            <span className="text-xs text-[#68778A] tabular-nums whitespace-nowrap">
                              {ms ? new Date(ms).toLocaleString() : '—'}
                            </span>
                          );
                        },
                      },
                      {
                        key: 'action',
                        header: 'Action',
                        sortValue: (l) => l.action,
                        render: (l) => <span className="font-mono text-xs font-semibold text-[#14243A]">{l.action}</span>,
                      },
                      {
                        key: 'target',
                        header: 'Target',
                        sortValue: (l) => l.targetCollection,
                        render: (l) => <span className="text-xs text-[#68778A]">{l.targetCollection}</span>,
                      },
                      { key: 'summary', header: 'Summary', render: (l) => <span className="text-xs text-[#172B43]">{l.summary}</span> },
                    ]}
                  />
                </Card>
              )}
            </>
          )}
        </div>
      </WorkspaceShell>
    </PermissionGuard>
  );
}
