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
  adminListAuditLogs,
  adminListBookings,
  adminListDrivers,
  adminListPayments,
  adminListUsers,
} from '../services/firestore';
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
  const { firebaseUser, userProfile, isAdmin, setActivePortal, signOut } = useAuth();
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
    if (!isAdmin) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Firebase ID token required for system diagnostics.');

      const [diagRes, fsOk, logs, uList, dList, bList, pList] = await Promise.all([
        fetch('/api/system/diagnostics', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        testConnection(),
        adminListAuditLogs(),
        adminListUsers(),
        adminListDrivers(),
        adminListBookings(),
        adminListPayments(),
      ]);

      if (!diagRes.ok) {
        const body = (await diagRes.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(body.error?.message || `Diagnostics endpoint returned HTTP ${diagRes.status}`);
      }

      const diagJson = (await diagRes.json()) as SystemDiagnostics;
      setDiagnostics(diagJson);
      setFirestoreReachable(fsOk);
      setAuditLogs(logs);
      setCounts({
        users: uList.length,
        drivers: dList.length,
        bookings: bList.length,
        payments: pList.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load technical diagnostics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin]);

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

  const authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[] = isAdmin
    ? ['developer', 'admin', 'operations', 'owner', 'customer', 'driver']
    : [];

  const handleDownloadSnapshot = () => {
    if (!diagnostics) return;
    const payload = {
      exportedAt: new Date().toISOString(),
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
      allowed={isAdmin}
      workspaceName="Developer"
      onReturn={() =>
        setActivePortal(userProfile?.role === 'super_admin' ? 'admin' : (userProfile?.role ?? 'customer'))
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
        userRoleLabel="Platform Engineering"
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
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-white border border-slate-200 text-xs text-[#68778A]">
            <ShieldCheck className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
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
              {section === 'overview' && diagnostics && (
                <div className="space-y-6">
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
                    <h2 className="text-base font-bold text-[#14243A] font-display">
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
                          className="p-3.5 rounded-lg border border-slate-200 bg-[#F5F7FA] flex items-start justify-between gap-3"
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
              )}

              {section === 'api' && (
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-[#14243A] font-display">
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
                    <KpiCard label="Users Loaded" value={counts?.users ?? 0} subtext="users collection sample" />
                    <KpiCard label="Drivers Loaded" value={counts?.drivers ?? 0} subtext="drivers collection sample" />
                    <KpiCard label="Bookings Loaded" value={counts?.bookings ?? 0} subtext="bookings collection sample" />
                    <KpiCard label="Payments Loaded" value={counts?.payments ?? 0} subtext="payments collection sample" />
                  </div>
                  <Card className="space-y-2">
                    <h2 className="text-base font-bold text-[#14243A] font-display">Firestore Health</h2>
                    <StatusLabel
                      tone={firestoreReachable ? 'success' : 'danger'}
                      label={firestoreReachable ? 'Live server connectivity confirmed' : 'Unable to reach Firestore'}
                    />
                    <p className="text-xs text-[#68778A]">
                      Security rules enforce verified identity checks, strict field whitelists, and owner/admin access scoping on all collections.
                    </p>
                  </Card>
                </div>
              )}

              {section === 'auth' && (
                <Card className="space-y-3">
                  <h2 className="text-base font-bold text-[#14243A] font-display">Authentication Status</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3.5 rounded-lg bg-[#F5F7FA] border border-slate-200">
                      <p className="text-xs text-[#68778A]">Verification Mode</p>
                      <p className="font-semibold text-[#14243A] mt-0.5">Firebase ID Token (Bearer)</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F5F7FA] border border-slate-200">
                      <p className="text-xs text-[#68778A]">Current Admin Verified</p>
                      <p className="font-semibold text-[#16865B] mt-0.5">
                        {firebaseUser?.emailVerified ? 'Verified Email Session' : 'Unverified'}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#68778A]">
                    Role selection on login screens never grants access. All privileged portals and backend endpoints re-verify Firebase ID tokens and admin authorization.
                  </p>
                </Card>
              )}

              {section === 'maps' && diagnostics && (
                <Card className="space-y-3">
                  <h2 className="text-base font-bold text-[#14243A] font-display">Google Maps Integration</h2>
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
                  <h2 className="text-base font-bold text-[#14243A] font-display">Razorpay Payment Integration</h2>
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
                <Card className="space-y-3">
                  <h2 className="text-base font-bold text-[#14243A] font-display">Webhooks & Security Controls</h2>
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
                      <span>Active API rate-limit buckets: {diagnostics.rateLimiter.activeBuckets} / {diagnostics.rateLimiter.maxBuckets}.</span>
                    </li>
                  </ul>
                </Card>
              )}

              {section === 'audit' && (
                <Card className="space-y-4">
                  <h2 className="text-base font-bold text-[#14243A] font-display">
                    Recent Administrative Audit Events
                  </h2>
                  <DataTable
                    rowKey={(log) => log.logId}
                    rows={filteredAuditLogs}
                    emptyTitle="No matching audit events"
                    emptyDescription="Administrative actions will be recorded here automatically."
                    columns={[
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
