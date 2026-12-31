import React, { useEffect, useState } from 'react';
import { Car, CheckCircle2, MapPin, PhoneCall, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Button, Card, LoadingSkeleton, StatusLabel } from './components/ui/Primitives';
import { WelcomeAuthPage } from './pages/WelcomeAuthPage';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { DriverDashboard } from './pages/DriverDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { OperationsPortal } from './pages/OperationsPortal';
import { OwnerPortal } from './pages/OwnerPortal';
import { DeveloperPortal } from './pages/DeveloperPortal';
import { OfflineIndicator } from './components/pwa/PWAControls';

interface VerifiedTripShareSnapshot {
  bookingId: string;
  bookingReference: string;
  city: string;
  vehicleSummary: string;
  driverFirstName: string;
  pickupArea: string;
  destinationArea?: string;
  bookingStatus: string;
  etaMinutes?: number;
  issuedAtMs: number;
  expMs: number;
}

function SharedTripView({ token, onExit }: { token: string; onExit: () => void }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<VerifiedTripShareSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/trips/share-verify?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          valid?: boolean;
          payload?: VerifiedTripShareSnapshot;
          reason?: string;
        };
        if (cancelled) return;
        if (!res.ok || !json.valid || !json.payload) {
          setError(json.reason || 'This trip share link is invalid or has expired.');
          return;
        }
        setSnapshot(json.payload);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to verify this shared trip link right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full space-y-4">
        <div className="text-center">
          <p
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-2xl font-medium text-[#14243A]"
          >
            DriveMithra Safe Ride Share
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Read-only trip status link · Hyderabad
          </p>
        </div>

        <Card className="space-y-4 border-[#C5A46D]/25">
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error || !snapshot ? (
            <div className="text-center space-y-4 py-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#14243A]">Shared Trip Unavailable</h1>
                <p className="text-sm text-slate-600 mt-1">
                  {error || 'This link could not be verified.'}
                </p>
              </div>
              <Button onClick={onExit}>Open DriveMithra Portal</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Booking Reference</p>
                  <p className="text-base font-bold font-mono text-[#14243A]">
                    {snapshot.bookingReference}
                  </p>
                </div>
                <StatusLabel
                  tone={snapshot.bookingStatus === 'completed' ? 'success' : 'info'}
                  label={snapshot.bookingStatus.replace('_', ' ')}
                />
              </div>

              <div className="rounded-xl bg-[#F6F4EF] border border-[#C5A46D]/25 px-3 py-2 text-[11px] text-[#14243A]/80">
                Privacy-protected read-only view: phone numbers, email addresses, OTP codes, and exact street addresses are never shared on this link.
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <Car className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Vehicle</p>
                    <p className="font-medium text-slate-900">{snapshot.vehicleSummary}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Assigned Verified Chauffeur</p>
                    <p className="font-medium text-slate-900">{snapshot.driverFirstName}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div>
                      <p className="text-xs text-slate-500">Pickup Area ({snapshot.city})</p>
                      <p className="text-slate-800">{snapshot.pickupArea}</p>
                    </div>
                    {snapshot.destinationArea ? (
                      <div>
                        <p className="text-xs text-slate-500">Destination Area</p>
                        <p className="text-slate-800">{snapshot.destinationArea}</p>
                      </div>
                    ) : null}
                  </div>
                </div>

                {typeof snapshot.etaMinutes === 'number' ? (
                  <div className="flex items-center gap-2 text-xs text-[#12A89D] font-medium tabular-nums">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Estimated pickup ETA: {snapshot.etaMinutes} min(s)</span>
                  </div>
                ) : null}
              </div>

              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                <div className="text-xs text-red-900">
                  <p className="font-semibold">24x7 Safety Helpline</p>
                  <p>For urgent assistance in India, dial 112.</p>
                </div>
                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-red-600 text-white text-xs font-semibold shrink-0"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call 112
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                <span className="tabular-nums">
                  Link expires {new Date(snapshot.expMs).toLocaleString()}
                </span>
                <Button size="sm" variant="secondary" onClick={onExit}>
                  DriveMithra Home
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function SplashGate() {
  return (
    <div className="min-h-screen bg-[#14243A] text-white flex flex-col items-center justify-center p-6">
      <div className="w-14 h-14 rounded-xl bg-[#12A89D]/20 border border-[#12A89D]/40 flex items-center justify-center mb-4">
        <span className="text-xl font-extrabold tracking-tight text-[#5EEAD4] font-display">DM</span>
      </div>
      <h1 className="text-3xl font-bold tracking-tight font-display">DriveMithra</h1>
      <p className="text-sm text-slate-300 mt-2">
        Your Car. Your Driver. Your Mithra. · Hyderabad
      </p>
      <div className="w-40 h-1 bg-white/15 rounded-full overflow-hidden mt-6">
        <div className="h-full w-1/2 bg-[#12A89D]" />
      </div>
    </div>
  );
}

function UnauthorizedPortal({
  expectedRole,
  onBack,
}: {
  expectedRole: string;
  onBack: () => void;
}) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <Card className="max-w-md w-full text-center">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-[#14243A]">Portal Access Restricted</h2>
        <p className="text-sm text-slate-600 mt-2">
          Your account is not authorized for the <span className="capitalize">{expectedRole}</span> portal.
        </p>
        <div className="mt-6 flex justify-center">
          <Button onClick={onBack}>Return to Your Portal</Button>
        </div>
      </Card>
    </div>
  );
}

function PortalRouter() {
  const {
    authReady,
    firebaseUser,
    userProfile,
    isAdmin,
    isSuperAdmin,
    allowedWorkspaces,
    hasWorkspaceAccess,
    activePortal,
    setActivePortal,
  } = useAuth();

  if (!authReady) {
    return <SplashGate />;
  }

  if (!firebaseUser || activePortal === 'onboarding') {
    return <WelcomeAuthPage />;
  }

  if (!userProfile && !isAdmin) {
    return <WelcomeAuthPage />;
  }

  const fallbackPortal =
    allowedWorkspaces[0] ??
    (userProfile?.role === 'driver' ? 'driver' : userProfile?.role === 'customer' ? 'customer' : 'onboarding');
  const targetPortal = (activePortal ?? (isSuperAdmin ? 'admin' : fallbackPortal)) as
    | 'customer'
    | 'driver'
    | 'operations'
    | 'owner'
    | 'admin'
    | 'developer'
    | 'onboarding'
    | null;

  if (!targetPortal || targetPortal === 'onboarding') {
    return <WelcomeAuthPage />;
  }

  if (targetPortal === 'operations') {
    if (!hasWorkspaceAccess('operations')) {
      return (
        <UnauthorizedPortal
          expectedRole="operations"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <OperationsPortal />;
  }

  if (targetPortal === 'owner') {
    if (!hasWorkspaceAccess('owner')) {
      return (
        <UnauthorizedPortal
          expectedRole="owner"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <OwnerPortal />;
  }

  if (targetPortal === 'developer') {
    if (!hasWorkspaceAccess('developer')) {
      return (
        <UnauthorizedPortal
          expectedRole="developer"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <DeveloperPortal />;
  }

  if (targetPortal === 'admin') {
    if (!hasWorkspaceAccess('admin')) {
      return (
        <UnauthorizedPortal
          expectedRole="admin"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <AdminDashboard />;
  }

  if (targetPortal === 'driver') {
    if (!hasWorkspaceAccess('driver')) {
      return (
        <UnauthorizedPortal
          expectedRole="driver"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <DriverDashboard />;
  }

  if (targetPortal === 'customer') {
    if (!hasWorkspaceAccess('customer')) {
      return (
        <UnauthorizedPortal
          expectedRole="customer"
          onBack={() => setActivePortal(fallbackPortal)}
        />
      );
    }
    return <CustomerDashboard />;
  }

  return <WelcomeAuthPage />;
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [shareTripToken, setShareTripToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const token = new URLSearchParams(window.location.search).get('shareTrip');
    return token && token.trim().length > 0 ? token.trim() : null;
  });

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleExitSharedTrip = () => {
    setShareTripToken(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
  };

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded ? (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      ) : null}
      {shareTripToken ? (
        <SharedTripView token={shareTripToken} onExit={handleExitSharedTrip} />
      ) : (
        <AuthProvider>
          <PortalRouter />
        </AuthProvider>
      )}
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
