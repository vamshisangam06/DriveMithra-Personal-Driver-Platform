import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  PhoneCall,
  RefreshCw,
  Smartphone,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, ErrorBanner, StatusLabel } from '../components/ui/Primitives';
import {
  LuxuryLandingEditorial,
  LuxuryLandingHeader,
  LuxuryLandingHero,
  type PendingBookingDraft,
} from '../components/portal/LuxuryLandingPage';
import { LegalAndContactPage, type PublicSubPage } from './LegalAndContactPages';
import type { BookingCategory } from '../types/domain';

function resolvePublicSubPage(pathname: string): PublicSubPage | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/contact') return 'contact';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/terms') return 'terms';
  if (clean === '/cancellation') return 'cancellation';
  return null;
}

const ROUTE_SEO: Record<PublicSubPage | 'home', { title: string; description: string }> = {
  home: {
    title: 'DriveMithra — Personal Driver Booking Platform',
    description:
      'Your Car. Your Driver. Your Mithra. Book verified background-checked personal drivers for your own car across Hyderabad, Telangana with DriveMithra.',
  },
  contact: {
    title: 'Contact DriveMithra — Hyderabad Personal Driver Support',
    description:
      'Contact DriveMithra for Hyderabad personal driver bookings, corporate travel enquiries, chauffeur partner onboarding, and support desk hours.',
  },
  privacy: {
    title: 'Privacy Policy — DriveMithra',
    description:
      'Learn how DriveMithra collects, protects, uses, and retains personal, location, vehicle, and KYC verification data.',
  },
  terms: {
    title: 'Terms & Conditions — DriveMithra',
    description:
      'Read DriveMithra terms covering customer vehicle responsibility, driver partner obligations, OTP handover, pricing, and Hyderabad jurisdiction.',
  },
  cancellation: {
    title: 'Cancellation & Refund Policy — DriveMithra',
    description:
      'Transparent stage-based cancellation charges and Razorpay refund timelines for DriveMithra personal driver bookings in Hyderabad.',
  },
};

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

type AuthMethod = 'google' | 'email_password' | 'email_link' | 'phone';
type AuthIntent = 'signin' | 'signup';

export function WelcomeAuthPage() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    isSuperAdmin,
    allowedWorkspaces,
    needsEmailVerification,
    setActivePortal,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    sendEmailMagicLink,
    completeEmailMagicLink,
    pendingEmailLinkCompletion,
    resendVerificationEmail,
    refreshVerificationStatus,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtp,
    otpSent,
    signOut,
    completeCustomerOnboarding,
    completeDriverOnboarding,
  } = useAuth();

  const [selectedRole, setSelectedRole] = useState<'customer' | 'driver'>('customer');
  const [authIntent, setAuthIntent] = useState<AuthIntent>('signin');
  const [authMethod, setAuthMethod] = useState<AuthMethod>('google');
  const [driverStep, setDriverStep] = useState<1 | 2>(1);
  const [adminRegisterMode, setAdminRegisterMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [selectedServiceType, setSelectedServiceType] = useState<BookingCategory>('one_way');
  const [selectedZone, setSelectedZone] = useState<string>('Banjara Hills');
  const [prefillPickup, setPrefillPickup] = useState<string | undefined>(undefined);
  const [prefillZone, setPrefillZone] = useState<string | null>(null);
  const [prefillTime, setPrefillTime] = useState<string | undefined>(undefined);
  const [prefillDurationHours, setPrefillDurationHours] = useState<number | undefined>(undefined);
  const [savedDraftSummary, setSavedDraftSummary] = useState<string | null>(null);
  const [publicPage, setPublicPage] = useState<PublicSubPage | null>(() =>
    typeof window === 'undefined' ? null : resolvePublicSubPage(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => {
      setPublicPage(resolvePublicSubPage(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const meta = ROUTE_SEO[publicPage ?? 'home'];
    document.title = meta.title;
    const descTag = document.querySelector('meta[name="description"]');
    if (descTag) {
      descTag.setAttribute('content', meta.description);
    }
  }, [publicPage]);

  const navigatePublicPage = (nextPage: PublicSubPage | null) => {
    setPublicPage(nextPage);
    if (typeof window !== 'undefined') {
      const targetPath = nextPage ? `/${nextPage}` : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Email & Password state
  const [emailFullName, setEmailFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);

  // Passwordless Email Link state
  const [magicEmail, setMagicEmail] = useState('');
  const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
  const [confirmMagicEmail, setConfirmMagicEmail] = useState('');

  // Phone OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // Customer form state
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');

  // Driver form state
  const [drvName, setDrvName] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvExp, setDrvExp] = useState('4');
  const [drvLicence, setDrvLicence] = useState('');
  const [drvLicenceExpiry, setDrvLicenceExpiry] = useState('2030-12-31');
  const [drvAadhaarLast4, setDrvAadhaarLast4] = useState('');
  const [drvAreas, setDrvAreas] = useState<string[]>(['Banjara Hills', 'HITEC City']);
  const [drvLanguages, setDrvLanguages] = useState<string[]>(['English', 'Telugu', 'Hindi']);
  const [drvTransmissions, setDrvTransmissions] = useState<('manual' | 'automatic')[]>([
    'manual',
    'automatic',
  ]);

  const prefilledUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (firebaseUser && prefilledUidRef.current !== firebaseUser.uid) {
      prefilledUidRef.current = firebaseUser.uid;
      if (firebaseUser.displayName) {
        setCustName((prev) => prev || firebaseUser.displayName || '');
        setDrvName((prev) => prev || firebaseUser.displayName || '');
      }
      if (firebaseUser.phoneNumber) {
        setCustPhone((prev) => prev || firebaseUser.phoneNumber || '');
        setDrvPhone((prev) => prev || firebaseUser.phoneNumber || '');
      }
    } else if (!firebaseUser) {
      prefilledUidRef.current = null;
    }
  }, [firebaseUser]);

  const resetMessages = () => {
    setLocalError(null);
    setStatusNotice(null);
    clearAuthError();
  };

  const toggleItem = <T extends string>(list: T[], value: T, setter: (v: T[]) => void) => {
    if (list.includes(value)) {
      if (list.length > 1) setter(list.filter((i) => i !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleGoogleSignIn = async () => {
    resetMessages();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      if (forgotPasswordMode) {
        await sendPasswordReset(emailInput);
        setStatusNotice(
          `Password reset link sent to ${emailInput.trim()}. Check your inbox and spam folder.`,
        );
        setForgotPasswordMode(false);
      } else if (authIntent === 'signin') {
        await signInWithEmail(emailInput, passwordInput);
      } else {
        await signUpWithEmail(emailFullName, emailInput, passwordInput);
        setStatusNotice(
          `Account created! We sent a verification link to ${emailInput.trim()}. Verify your email to continue.`,
        );
      }
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await sendEmailMagicLink(magicEmail);
      setMagicLinkSentTo(magicEmail.trim());
      setStatusNotice(`One-tap sign-in link sent to ${magicEmail.trim()}.`);
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await completeEmailMagicLink(confirmMagicEmail);
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    resetMessages();
    setSubmitting(true);
    try {
      await resendVerificationEmail();
      setStatusNotice('Verification email resent. Open the link in your inbox, then click Refresh Status.');
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshVerification = async () => {
    resetMessages();
    setSubmitting(true);
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) {
        setLocalError(
          'Your email is not verified yet. Open the verification link sent to your inbox first, then tap Refresh Status.',
        );
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await sendPhoneOtp(otpPhone, 'drivemithra-recaptcha-container');
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await verifyPhoneOtp(otpCode);
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await completeCustomerOnboarding({
        fullName: custName || firebaseUser?.displayName || 'Customer',
        phoneNumber: custPhone,
        city: 'Hyderabad',
        defaultAddress: custAddress,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDriverStepOneNext = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!drvName.trim() || drvName.trim().length < 2) {
      setLocalError('Please enter your full legal name.');
      return;
    }
    if (!drvPhone.trim() || drvPhone.replace(/\D/g, '').length < 10) {
      setLocalError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!drvLicence.trim() || drvLicence.trim().length < 6) {
      setLocalError('Please enter your Driving Licence number.');
      return;
    }
    if (!/^\d{4}$/.test(drvAadhaarLast4.trim())) {
      setLocalError('Enter the last 4 digits of your Aadhaar number.');
      return;
    }
    setDriverStep(2);
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      await completeDriverOnboarding({
        fullName: drvName || firebaseUser?.displayName || 'Driver',
        phoneNumber: drvPhone,
        city: 'Hyderabad',
        experienceYears: Number(drvExp) || 1,
        languages: drvLanguages,
        serviceAreas: drvAreas,
        transmissionCapabilities: drvTransmissions,
        licenceNumber: drvLicence,
        licenceExpiry: drvLicenceExpiry,
        aadhaarLast4: drvAadhaarLast4,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not submit driver onboarding.');
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToAuth = (role: 'customer' | 'driver', intent?: AuthIntent) => {
    setSelectedRole(role);
    if (intent) setAuthIntent(intent);
    resetMessages();
    document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmitBookingDraft = (draft: PendingBookingDraft) => {
    setCustAddress((prev) => prev || draft.pickupAddress);
    const serviceLabel = draft.bookingType.replace('_', ' ');
    const summary = `${draft.pickupAddress}${draft.destinationAddress ? ` → ${draft.destinationAddress}` : ''} · ${draft.bookingDate} at ${draft.pickupTime} (${serviceLabel})`;
    setSavedDraftSummary(summary);
    setSelectedRole('customer');
    setAuthIntent('signin');
    setLocalError(null);
    clearAuthError();
    setStatusNotice('Your journey details are saved. Sign in or create a customer account to continue.');
    document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectServiceCard = (bookingType: BookingCategory) => {
    setSelectedServiceType(bookingType);
    document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleBookZone = (zoneName: string) => {
    setSelectedZone(zoneName);
    setPrefillPickup(`${zoneName}, Hyderabad`);
    setPrefillZone(zoneName);
    document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleApplyEstimate = (payload: {
    bookingType: BookingCategory;
    durationHours: number;
    pickupTime: string;
    zone: string;
  }) => {
    setSelectedServiceType(payload.bookingType);
    setSelectedZone(payload.zone);
    setPrefillPickup(`${payload.zone}, Hyderabad`);
    setPrefillZone(payload.zone);
    setPrefillTime(payload.pickupTime);
    setPrefillDurationHours(payload.durationHours);
    document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (publicPage) {
    return (
      <LegalAndContactPage
        page={publicPage}
        onNavigateHome={() => navigatePublicPage(null)}
        onNavigatePage={(p) => navigatePublicPage(p)}
        onNavigateAuth={(intent, role = 'customer') => {
          navigatePublicPage(null);
          setSelectedRole(role);
          setAuthIntent(intent);
          window.setTimeout(() => {
            document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F2E9] flex flex-col text-[#172B43]">
      {/* Invisible reCAPTCHA mount for Firebase Phone OTP */}
      <div id="drivemithra-recaptcha-container" />

      {/* Section 1: Sticky Luxury Navigation */}
      <LuxuryLandingHeader
        signedIn={Boolean(firebaseUser)}
        onSignIn={() => scrollToAuth('customer', 'signin')}
        onBookDriver={() => {
          document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onBecomeDriver={() => scrollToAuth('driver', 'signup')}
        onSignOut={() => void signOut()}
        onNavigatePage={(p) => navigatePublicPage(p)}
      />

      <main className="flex-1 w-full">
        {/* Sections 2 & 3: Spacious Luxury Hero + Booking Search Panel */}
        <LuxuryLandingHero
          onBookDriver={() => {
            document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onExploreServices={() => {
            document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSubmitBookingDraft={handleSubmitBookingDraft}
          selectedServiceType={selectedServiceType}
          onServiceTypeChange={setSelectedServiceType}
          prefillPickup={prefillPickup}
          prefillZone={prefillZone}
          prefillTime={prefillTime}
          prefillDurationHours={prefillDurationHours}
        />

        {/* Member & Driver Access Portal (Preserves full Firebase Auth & Onboarding) */}
        <section
          id="auth-panel"
          className="bg-[#F6F2E9] py-12 sm:py-16 px-5 sm:px-8 border-t border-[#14243A]/10"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-5 lg:pt-4">
              <div className="flex items-center gap-3">
                <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
                <p
                  style={{ fontFamily: 'var(--font-manrope)' }}
                  className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
                >
                  Account Access
                </p>
              </div>
              <h2
                style={{ fontFamily: 'var(--font-editorial)' }}
                className="text-3xl sm:text-4xl font-medium text-[#14243A] leading-tight [text-wrap:balance]"
              >
                Sign In to Continue Your Journey.
              </h2>
              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-sm sm:text-base text-[#68778A] leading-relaxed"
              >
                Access your Customer workspace to confirm bookings, save vehicles, and follow live trip updates — or sign in as a Driver Partner to manage your onboarding and requests.
              </p>

              {savedDraftSummary ? (
                <div className="p-4 rounded-lg bg-white border border-[#C5A46D]/60 space-y-1">
                  <p
                    style={{ fontFamily: 'var(--font-manrope)' }}
                    className="text-[11px] font-semibold tracking-wider text-[#C5A46D] uppercase"
                  >
                    Saved Journey Draft
                  </p>
                  <p
                    style={{ fontFamily: 'var(--font-manrope)' }}
                    className="text-xs sm:text-sm font-medium text-[#14243A]"
                  >
                    {savedDraftSummary}
                  </p>
                </div>
              ) : null}

              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-xs text-[#68778A] leading-relaxed pt-2 border-t border-[#14243A]/10"
              >
                Privileged Operations, Owner, Admin, and Developer workspaces require verified server-enforced authorization and are never granted through customer or driver registration.
              </p>
            </div>

            <div className="lg:col-span-7 flex flex-col">
              <Card className="flex-1 flex flex-col justify-between p-5 sm:p-7 border-[#14243A]/10">
                <div>
                  {/* Portal Role Switcher (Visible before account exists or when admin registers someone) */}
                  {!firebaseUser || !userProfile || (isAdmin && adminRegisterMode) ? (
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRole('customer');
                          resetMessages();
                        }}
                        className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          selectedRole === 'customer'
                            ? 'bg-white text-[#14243A] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Customer Portal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRole('driver');
                          resetMessages();
                        }}
                        className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          selectedRole === 'driver'
                            ? 'bg-white text-[#14243A] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Driver Partner
                      </button>
                    </div>
                  ) : null}

                  {/* Header Title & Subtext */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#14243A]">
                        {pendingEmailLinkCompletion
                          ? 'Confirm Your Email Address'
                          : needsEmailVerification
                            ? 'Verify Your Email Address'
                            : !firebaseUser
                              ? selectedRole === 'customer'
                                ? authIntent === 'signin'
                                  ? 'Customer Sign In'
                                  : 'Create Customer Account'
                                : authIntent === 'signin'
                                  ? 'DriveMithra Partner Sign In'
                                  : 'Apply as Driver Partner'
                              : userProfile
                                ? 'Your DriveMithra Account'
                                : selectedRole === 'customer'
                                  ? 'Complete Customer Profile'
                                  : 'Complete Driver KYC Application'}
                      </h2>
                      <p className="text-sm text-slate-500 mt-1">
                        {pendingEmailLinkCompletion
                          ? 'Re-enter the email address you used to request your sign-in link.'
                          : needsEmailVerification
                            ? `Verification required for ${firebaseUser?.email} before creating your DriveMithra profile.`
                            : !firebaseUser
                              ? selectedRole === 'customer'
                                ? 'Access your saved cars, book chauffeurs, and track live arrival in Hyderabad.'
                                : 'Manage duty status, KYC verification, incoming bookings, and INR payouts.'
                              : `Authenticated as ${firebaseUser.email || firebaseUser.phoneNumber || firebaseUser.uid}`}
                      </p>
                    </div>
                  </div>

                  {/* Sign In vs Create Account Toggle (when signed out) */}
                  {!firebaseUser && !pendingEmailLinkCompletion ? (
                    <div className="mt-4 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <span className="text-slate-600 font-medium">
                        {authIntent === 'signin'
                          ? 'New to DriveMithra?'
                          : 'Already have an account?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthIntent((prev) => (prev === 'signin' ? 'signup' : 'signin'));
                          setForgotPasswordMode(false);
                          resetMessages();
                        }}
                        className="font-semibold text-[#12A89D] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {authIntent === 'signin' ? 'Create Account' : 'Sign In Instead'}
                      </button>
                    </div>
                  ) : null}

                  {/* Error & Status Notices */}
                  {authError || localError ? (
                    <div className="mt-4">
                      <ErrorBanner
                        message={(localError || authError) as string}
                        onDismiss={() => {
                          setLocalError(null);
                          clearAuthError();
                        }}
                      />
                    </div>
                  ) : null}

                  {statusNotice ? (
                    <div
                      role="status"
                      className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{statusNotice}</span>
                    </div>
                  ) : null}

                  {/* Case A: Passwordless Email Link opened in another browser */}
                  {pendingEmailLinkCompletion && !firebaseUser ? (
                    <form onSubmit={handleCompleteMagicLink} className="mt-5 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Email Address
                        </label>
                        <input
                          required
                          type="email"
                          value={confirmMagicEmail}
                          onChange={(e) => setConfirmMagicEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                        />
                      </div>
                      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                        {submitting ? 'Completing Sign-In...' : 'Complete Email Link Sign-In'}
                      </Button>
                    </form>
                  ) : !firebaseUser ? (
                    /* Case B: Unauthenticated Multi-Option Login & Sign-Up */
                    <div className="mt-5 space-y-5">
                      {/* 4 Real Authentication Options */}
                      <div
                        className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl"
                        role="tablist"
                        aria-label="Sign-in options"
                      >
                        {[
                          { id: 'google' as const, label: 'Google' },
                          { id: 'email_password' as const, label: 'Email' },
                          { id: 'email_link' as const, label: 'Email Link' },
                          { id: 'phone' as const, label: 'Mobile OTP' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={authMethod === tab.id}
                            onClick={() => {
                              setAuthMethod(tab.id);
                              setForgotPasswordMode(false);
                              resetMessages();
                            }}
                            className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              authMethod === tab.id
                                ? 'bg-white text-[#14243A] shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {/* Method 1: Google Sign-In */}
                      {authMethod === 'google' ? (
                        <div className="space-y-4">
                          <Button
                            size="lg"
                            className="w-full"
                            variant={selectedRole === 'driver' ? 'accent' : 'primary'}
                            onClick={handleGoogleSignIn}
                            disabled={submitting}
                          >
                            {submitting
                              ? 'Connecting Google...'
                              : authIntent === 'signin'
                                ? selectedRole === 'customer'
                                  ? 'Sign In with Google (Customer)'
                                  : 'Sign In with Google (Partner)'
                                : selectedRole === 'customer'
                                  ? 'Sign Up with Google (Customer)'
                                  : 'Apply with Google (Partner)'}
                          </Button>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAuthMethod('email_password');
                                resetMessages();
                              }}
                              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5 text-[#12A89D]" />
                              Use Email & Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAuthMethod('phone');
                                resetMessages();
                              }}
                              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Smartphone className="w-3.5 h-3.5 text-[#12A89D]" />
                              Use Mobile OTP
                            </button>
                          </div>

                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2 leading-relaxed">
                            <p className="font-semibold text-slate-800">
                              {selectedRole === 'customer'
                                ? 'Customer Journey (3 Steps):'
                                : 'Driver Partner Journey (3 Steps):'}
                            </p>
                            {selectedRole === 'customer' ? (
                              <ol className="space-y-1 text-slate-600 list-decimal list-inside">
                                <li>Authenticate with Google, Email, or +91 Mobile OTP.</li>
                                <li>Save your car (Hatchback, Sedan, SUV, Manual/Auto).</li>
                                <li>Get transparent INR quotes & track your driver live.</li>
                              </ol>
                            ) : (
                              <ol className="space-y-1 text-slate-600 list-decimal list-inside">
                                <li>Authenticate with Google, Email, or +91 Mobile OTP.</li>
                                <li>Submit DL number, Aadhaar last 4 & Hyderabad zones.</li>
                                <li>Get KYC verified by Ops & toggle Online to receive trips.</li>
                              </ol>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {/* Method 2: Email & Password (Sign In, Create Account, Forgot Password) */}
                      {authMethod === 'email_password' ? (
                        <form onSubmit={handleEmailPasswordSubmit} className="space-y-3.5">
                          {forgotPasswordMode ? (
                            <>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#14243A]">Reset Password</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForgotPasswordMode(false);
                                    resetMessages();
                                  }}
                                  className="text-[#12A89D] hover:underline cursor-pointer"
                                >
                                  Back to Sign In
                                </button>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Registered Email Address
                                </label>
                                <input
                                  required
                                  type="email"
                                  value={emailInput}
                                  onChange={(e) => setEmailInput(e.target.value)}
                                  placeholder="you@example.com"
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                                />
                              </div>
                              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                                <KeyRound className="w-4 h-4" />
                                {submitting ? 'Sending Reset Link...' : 'Send Password Reset Email'}
                              </Button>
                            </>
                          ) : (
                            <>
                              {authIntent === 'signup' ? (
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Full Name
                                  </label>
                                  <input
                                    required
                                    type="text"
                                    value={emailFullName}
                                    onChange={(e) => setEmailFullName(e.target.value)}
                                    placeholder={
                                      selectedRole === 'customer' ? 'Karthik Reddy' : 'Srinivas Rao'
                                    }
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                                  />
                                </div>
                              ) : null}

                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Email Address
                                </label>
                                <input
                                  required
                                  type="email"
                                  autoComplete="email"
                                  value={emailInput}
                                  onChange={(e) => setEmailInput(e.target.value)}
                                  placeholder="you@example.com"
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="block text-xs font-medium text-slate-700">
                                    Password
                                  </label>
                                  {authIntent === 'signin' ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setForgotPasswordMode(true);
                                        resetMessages();
                                      }}
                                      className="text-xs font-medium text-[#12A89D] hover:underline cursor-pointer"
                                    >
                                      Forgot password?
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-500">Min. 6 characters</span>
                                  )}
                                </div>
                                <div className="relative">
                                  <input
                                    required
                                    type={showPassword ? 'text' : 'password'}
                                    minLength={authIntent === 'signup' ? 6 : 1}
                                    autoComplete={
                                      authIntent === 'signup' ? 'new-password' : 'current-password'
                                    }
                                    value={passwordInput}
                                    onChange={(e) => setPasswordInput(e.target.value)}
                                    placeholder="Enter password"
                                    className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                                  />
                                  <button
                                    type="button"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                                  >
                                    {showPassword ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              <Button
                                type="submit"
                                size="lg"
                                variant={selectedRole === 'driver' ? 'accent' : 'primary'}
                                className="w-full"
                                disabled={submitting}
                              >
                                {authIntent === 'signup' ? (
                                  <UserPlus className="w-4 h-4" />
                                ) : (
                                  <Mail className="w-4 h-4" />
                                )}
                                {submitting
                                  ? authIntent === 'signup'
                                    ? 'Creating Account...'
                                    : 'Signing In...'
                                  : authIntent === 'signup'
                                    ? 'Create Account & Verify Email'
                                    : 'Sign In with Email'}
                              </Button>
                            </>
                          )}
                        </form>
                      ) : null}

                      {/* Method 3: Passwordless Email Link */}
                      {authMethod === 'email_link' ? (
                        <form onSubmit={handleSendMagicLink} className="space-y-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Email Address for One-Tap Link
                            </label>
                            <input
                              required
                              type="email"
                              value={magicEmail}
                              onChange={(e) => setMagicEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                            />
                            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                              We email a verified sign-in link that opens your DriveMithra portal directly without needing a password.
                            </p>
                          </div>
                          <Button
                            type="submit"
                            size="lg"
                            variant={selectedRole === 'driver' ? 'accent' : 'primary'}
                            className="w-full"
                            disabled={submitting}
                          >
                            <Sparkles className="w-4 h-4" />
                            {submitting
                              ? 'Sending Link...'
                              : magicLinkSentTo
                                ? 'Resend One-Tap Link'
                                : 'Send One-Tap Sign-In Link'}
                          </Button>
                        </form>
                      ) : null}

                      {/* Method 4: Mobile OTP (+91) */}
                      {authMethod === 'phone' ? (
                        !otpSent ? (
                          <form onSubmit={handleSendOtp} className="space-y-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Indian Mobile Number
                              </label>
                              <div className="flex">
                                <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 text-sm font-mono text-slate-600">
                                  +91
                                </span>
                                <input
                                  required
                                  type="tel"
                                  value={otpPhone}
                                  onChange={(e) => setOtpPhone(e.target.value)}
                                  placeholder="98490 12345"
                                  className="w-full h-11 px-3.5 rounded-r-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                                />
                              </div>
                            </div>
                            <Button
                              type="submit"
                              size="lg"
                              variant={selectedRole === 'driver' ? 'accent' : 'primary'}
                              className="w-full"
                              disabled={submitting}
                            >
                              <Smartphone className="w-4 h-4" />
                              {submitting ? 'Sending OTP...' : 'Send 6-Digit OTP'}
                            </Button>
                          </form>
                        ) : (
                          <form onSubmit={handleVerifyOtp} className="space-y-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Enter 6-Digit OTP sent to {otpPhone}
                              </label>
                              <input
                                required
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={otpCode}
                                onChange={(e) => setOtpCode(e.target.value)}
                                placeholder="123456"
                                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-base font-mono tracking-widest tabular-nums focus:outline-none focus:border-[#12A89D]"
                              />
                            </div>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                className="flex-1"
                                onClick={resetPhoneOtp}
                              >
                                Change Number
                              </Button>
                              <Button type="submit" className="flex-1" disabled={submitting}>
                                {submitting ? 'Verifying...' : 'Verify OTP'}
                              </Button>
                            </div>
                          </form>
                        )
                      ) : null}

                      <div className="border-t border-slate-200 pt-4 text-xs text-slate-500 space-y-1">
                        <p className="font-semibold text-slate-700">Launch Service Area & Currency</p>
                        <p className="leading-relaxed">
                          Hyderabad · Secunderabad · Cyberabad · Shamshabad Airport · INR (₹)
                        </p>
                      </div>
                    </div>
                  ) : needsEmailVerification ? (
                    /* Case C: Email/Password user awaiting Email Verification before Onboarding */
                    <div className="mt-5 space-y-4">
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm space-y-2 leading-relaxed">
                        <p className="font-semibold flex items-center gap-2">
                          <Mail className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>Verify {firebaseUser.email} to unlock onboarding</span>
                        </p>
                        <p className="text-amber-900">
                          Check your inbox, <strong>Spam / Junk</strong>, or <strong>Promotions</strong> folder for an email from{' '}
                          <span className="font-mono text-xs">noreply@sixth-circuit-qskkt.firebaseapp.com</span>. Click the verification link, then tap{' '}
                          <strong>I&apos;ve Verified · Refresh</strong>.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <Button
                          onClick={handleRefreshVerification}
                          disabled={submitting}
                          className="w-full"
                        >
                          <RefreshCw className="w-4 h-4" />
                          {submitting ? 'Checking...' : "I've Verified · Refresh"}
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={handleResendVerification}
                          disabled={submitting}
                          className="w-full"
                        >
                          Resend Verification Email
                        </Button>
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-2.5">
                        <p className="text-xs text-slate-500">
                          Not receiving emails? Sign in instantly with Google using the same email address:
                        </p>
                        <Button
                          type="button"
                          variant="secondary"
                          className="w-full"
                          onClick={handleGoogleSignIn}
                          disabled={submitting}
                        >
                          Continue with Google (Instant Verified)
                        </Button>
                        <button
                          type="button"
                          onClick={signOut}
                          className="text-xs font-medium text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                        >
                          Sign out and use another sign-in option
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Case D: Verified User — Portal Launcher or Role Onboarding */
                    <div className="mt-5 space-y-5">
                      {isAdmin ? (
                        <div className="p-4 rounded-xl bg-[#F6F4EF] border border-[#14243A]/12 space-y-3">
                          <div>
                            <p style={{ fontFamily: 'var(--font-editorial)' }} className="text-base font-medium text-[#14243A]">
                              Authorized Enterprise Workspaces
                            </p>
                            <p className="text-xs text-[#68778A] mt-0.5">
                              {isSuperAdmin
                                ? 'Verified Super Admin access unlocks all four enterprise portals.'
                                : 'Your account is granted access to the authorized workspace(s) below.'}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {allowedWorkspaces.includes('operations') ? (
                              <Button size="sm" variant="primary" onClick={() => setActivePortal('operations')}>
                                Operations
                              </Button>
                            ) : null}
                            {allowedWorkspaces.includes('owner') ? (
                              <Button size="sm" variant="accent" onClick={() => setActivePortal('owner')}>
                                Owner Analytics
                              </Button>
                            ) : null}
                            {allowedWorkspaces.includes('admin') ? (
                              <Button size="sm" variant="secondary" onClick={() => setActivePortal('admin')}>
                                Admin Console
                              </Button>
                            ) : null}
                            {allowedWorkspaces.includes('developer') ? (
                              <Button size="sm" variant="secondary" onClick={() => setActivePortal('developer')}>
                                Developer Health
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {userProfile && !(isAdmin && adminRegisterMode) ? (
                        <div className="space-y-4">
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                            <div className="text-sm text-emerald-950 space-y-1">
                              <p>
                                Signed in as <strong>{userProfile.fullName}</strong>
                              </p>
                              <p className="text-xs text-emerald-800">
                                Role: <span className="capitalize font-medium">{userProfile.role.replace('_', ' ')}</span> · City:{' '}
                                {userProfile.city}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs px-1">
                            <span className="text-[#68778A]">Account status</span>
                            <StatusLabel
                              tone={userProfile.accountStatus === 'active' ? 'success' : 'warning'}
                              label={userProfile.accountStatus.replace('_', ' ')}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <Button
                              className="w-full"
                              onClick={() =>
                                setActivePortal(
                                  allowedWorkspaces[0] ??
                                    (userProfile.role === 'driver' ? 'driver' : 'customer'),
                                )
                              }
                            >
                              <UserCheck className="w-4 h-4" />
                              Open {(allowedWorkspaces[0] ?? userProfile.role).replace('_', ' ')} Portal
                            </Button>
                            {isAdmin ? (
                              <Button
                                variant="secondary"
                                className="w-full"
                                onClick={() => setAdminRegisterMode(true)}
                              >
                                Register Profile
                              </Button>
                            ) : (
                              <Button variant="secondary" className="w-full" onClick={signOut}>
                                Switch Account
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : selectedRole === 'customer' ? (
                        <form onSubmit={handleCustomerSubmit} className="space-y-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Full Name
                            </label>
                            <input
                              required
                              type="text"
                              value={custName}
                              onChange={(e) => setCustName(e.target.value)}
                              placeholder="e.g. Karthik Reddy"
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Mobile Number (+91)
                            </label>
                            <input
                              required
                              type="tel"
                              value={custPhone}
                              onChange={(e) => setCustPhone(e.target.value)}
                              placeholder="+91 98490 12345"
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Default Hyderabad Pickup Area / Address
                            </label>
                            <input
                              required
                              type="text"
                              value={custAddress}
                              onChange={(e) => setCustAddress(e.target.value)}
                              placeholder="Road No. 12, Banjara Hills, Hyderabad"
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                            />
                          </div>
                          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                            {submitting
                              ? 'Creating Customer Account...'
                              : 'Complete Customer Registration'}
                          </Button>
                        </form>
                      ) : (
                        /* 2-Step Mobile-Friendly Driver Onboarding */
                        <div className="space-y-4">
                          <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-100 pb-2.5">
                            <span className="font-semibold text-[#14243A]">
                              Step {driverStep} of 2 ·{' '}
                              {driverStep === 1
                                ? 'Personal & Licence Details'
                                : 'Zones, Languages & Gearboxes'}
                            </span>
                          </div>

                          {driverStep === 1 ? (
                            <form onSubmit={handleDriverStepOneNext} className="space-y-3.5">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Full Legal Name (as on Licence)
                                </label>
                                <input
                                  required
                                  type="text"
                                  value={drvName}
                                  onChange={(e) => setDrvName(e.target.value)}
                                  placeholder="Srinivas Rao"
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#12A89D]"
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Mobile Number (+91)
                                  </label>
                                  <input
                                    required
                                    type="tel"
                                    value={drvPhone}
                                    onChange={(e) => setDrvPhone(e.target.value)}
                                    placeholder="+91 90001 54321"
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Driving Experience (Years)
                                  </label>
                                  <input
                                    required
                                    type="number"
                                    min={1}
                                    max={60}
                                    value={drvExp}
                                    onChange={(e) => setDrvExp(e.target.value)}
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Driving Licence Number
                                  </label>
                                  <input
                                    required
                                    type="text"
                                    value={drvLicence}
                                    onChange={(e) => setDrvLicence(e.target.value.toUpperCase())}
                                    placeholder="TS0920190012345"
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:border-[#12A89D]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Aadhaar Last 4 Digits
                                  </label>
                                  <input
                                    required
                                    type="text"
                                    maxLength={4}
                                    inputMode="numeric"
                                    value={drvAadhaarLast4}
                                    onChange={(e) => setDrvAadhaarLast4(e.target.value)}
                                    placeholder="4821"
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums focus:outline-none focus:border-[#12A89D]"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Driving Licence Expiry Date
                                </label>
                                <input
                                  required
                                  type="date"
                                  value={drvLicenceExpiry}
                                  onChange={(e) => setDrvLicenceExpiry(e.target.value)}
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#12A89D]"
                                />
                              </div>
                              <Button type="submit" size="lg" variant="accent" className="w-full">
                                Next: Select Service Zones
                                <ArrowRight className="w-4 h-4" />
                              </Button>
                            </form>
                          ) : (
                            <form onSubmit={handleDriverSubmit} className="space-y-4">
                              <div>
                                <span className="block text-xs font-medium text-slate-700 mb-2">
                                  Hyderabad Service Zones (Tap to select)
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {HYDERABAD_ZONES.map((zone) => {
                                    const active = drvAreas.includes(zone);
                                    return (
                                      <button
                                        key={zone}
                                        type="button"
                                        onClick={() => toggleItem(drvAreas, zone, setDrvAreas)}
                                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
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
                              </div>

                              <div>
                                <span className="block text-xs font-medium text-slate-700 mb-2">
                                  Languages Spoken
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {DRIVER_LANGUAGES.map((lang) => {
                                    const active = drvLanguages.includes(lang);
                                    return (
                                      <button
                                        key={lang}
                                        type="button"
                                        onClick={() =>
                                          toggleItem(drvLanguages, lang, setDrvLanguages)
                                        }
                                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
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
                                  Car Gearboxes You Drive
                                </span>
                                <div className="grid grid-cols-2 gap-2">
                                  {(['manual', 'automatic'] as const).map((tr) => {
                                    const active = drvTransmissions.includes(tr);
                                    return (
                                      <button
                                        key={tr}
                                        type="button"
                                        onClick={() =>
                                          toggleItem(drvTransmissions, tr, setDrvTransmissions)
                                        }
                                        className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border capitalize cursor-pointer ${
                                          active
                                            ? 'bg-[#12A89D] text-white border-[#12A89D]'
                                            : 'bg-white text-slate-600 border-slate-200'
                                        }`}
                                      >
                                        {tr} Transmission
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="flex gap-2 pt-1">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  onClick={() => setDriverStep(1)}
                                >
                                  <ArrowLeft className="w-4 h-4" />
                                  Back
                                </Button>
                                <Button
                                  type="submit"
                                  variant="accent"
                                  className="flex-1"
                                  disabled={submitting}
                                >
                                  {submitting ? 'Submitting...' : 'Submit Driver Application'}
                                </Button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-400 mt-6 pt-4 border-t border-slate-100">
                  Protected by Firebase Authentication & Cloud Firestore role-isolated security rules.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Sections 4–12: Introduction, Services, Zones, Fare Estimator, How It Works, Why DriveMithra, Recruitment, About, FAQs, CTA, Footer */}
        <LuxuryLandingEditorial
          onBookDriver={() => {
            document.getElementById('plan-journey')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onBecomeDriver={() => scrollToAuth('driver', 'signup')}
          onDriverSignIn={() => scrollToAuth('driver', 'signin')}
          onCustomerSignIn={() => scrollToAuth('customer', 'signin')}
          onSelectService={handleSelectServiceCard}
          onNavigatePage={(p) => navigatePublicPage(p)}
          selectedZone={selectedZone}
          onSelectZone={setSelectedZone}
          onBookZone={handleBookZone}
          onApplyEstimate={handleApplyEstimate}
        />
      </main>
    </div>
  );
}
