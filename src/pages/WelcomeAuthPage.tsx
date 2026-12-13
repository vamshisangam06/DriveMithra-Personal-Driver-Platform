import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Lock,
  Mail,
  Navigation,
  PhoneCall,
  RefreshCw,
  Smartphone,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, ErrorBanner, StatusLabel } from '../components/ui/Primitives';
import { PWAInstallButton } from '../components/pwa/PWAControls';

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

const FARE_SLABS = [
  {
    packageName: 'Hourly Chauffeur',
    included: '1 hr',
    baseFare: '₹249',
    extraHour: '₹149/hr',
    bestFor: 'Errands, clinic visits, dining',
  },
  {
    packageName: 'One-Way City Drop',
    included: '2 hrs',
    baseFare: '₹349',
    extraHour: '₹159/hr',
    bestFor: 'Airport drops, office commute',
  },
  {
    packageName: 'Round Trip',
    included: '3 hrs',
    baseFare: '₹449',
    extraHour: '₹139/hr',
    bestFor: 'Meetings & return wait-and-drive',
  },
  {
    packageName: 'Half-Day Package',
    included: '4 hrs',
    baseFare: '₹549',
    extraHour: '₹135/hr',
    bestFor: 'Shopping, family events',
  },
  {
    packageName: 'Full-Day Package',
    included: '8 hrs',
    baseFare: '₹999',
    extraHour: '₹129/hr',
    bestFor: 'Full-day work & multi-stop schedule',
  },
  {
    packageName: 'Scheduled Advance',
    included: '1 hr',
    baseFare: '₹299',
    extraHour: '₹149/hr',
    bestFor: 'Early morning flights & pre-booked trips',
  },
];

type AuthMethod = 'google' | 'email_password' | 'email_link' | 'phone';
type AuthIntent = 'signin' | 'signup';

export function WelcomeAuthPage() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [sedanImgFailed, setSedanImgFailed] = useState(false);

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      {/* Invisible reCAPTCHA mount for Firebase Phone OTP */}
      <div id="drivemithra-recaptcha-container" />

      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 font-display"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#0B1F3A] text-teal-300 text-xs font-extrabold tracking-tight">
            DM
          </span>
          <span>DriveMithra</span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => scrollToAuth('customer')}
            className="hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Car Owners
          </button>
          <button
            type="button"
            onClick={() => scrollToAuth('driver')}
            className="hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Driver Partner
          </button>
          <a
            href="#rates-and-zones"
            className="hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Rates & Zones
          </a>
          <a
            href="#how-it-works"
            className="hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            How It Works
          </a>
          <a
            href="#safety"
            className="hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Safety
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          {firebaseUser ? (
            <Button variant="secondary" size="sm" onClick={signOut}>
              Sign Out
            </Button>
          ) : (
            <Button size="sm" onClick={() => scrollToAuth('customer', 'signin')}>
              Sign In
            </Button>
          )}
        </div>
      </header>

      {/* Main Portal Content */}
      <main id="top" className="flex-1 w-full">
        {/* Hero + Multi-Option Login & Registration Portal */}
        <section className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Hero & Proof Column */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-[#0D9488] tracking-wide">
                  Your Car. Your Driver. Your Mithra. · Hyderabad & Secunderabad · INR (₹)
                </p>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1F3A] mt-2.5 leading-[1.12] [text-wrap:balance]">
                  Hire a verified personal driver for your car, or drive cars across Hyderabad.
                </h1>
                <p className="text-sm sm:text-base text-slate-600 mt-3.5 max-w-2xl leading-relaxed">
                  Car owners book background-checked chauffeurs by the hour, half-day, or full-day with live GPS tracking and OTP start verification. Experienced drivers apply online with DL & Aadhaar KYC to earn transparently.
                </p>

                <div className="flex flex-wrap items-center gap-3 mt-5">
                  <Button size="md" onClick={() => scrollToAuth('customer', 'signup')}>
                    <Car className="w-4 h-4" />
                    Book a Driver
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => scrollToAuth('driver', 'signup')}
                  >
                    <BadgeCheck className="w-4 h-4 text-[#0D9488]" />
                    Apply as Driver Partner
                  </Button>
                </div>
              </div>

              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0B1F3A] aspect-[16/9]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hyderabad_chauffeur_hero_1796970444538.jpg"
                    alt="Uniformed DriveMithra chauffeur standing beside a customer vehicle in HITEC City, Hyderabad"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white p-8 bg-gradient-to-br from-[#0B1F3A] to-[#1D4ED8]">
                    <Car className="w-10 h-10 mb-3 opacity-80" />
                    <p className="text-sm font-medium">DriveMithra Chauffeur Dispatch · Hyderabad</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#061325]/85 via-[#061325]/30 to-transparent flex items-end p-5 sm:p-6">
                  <div className="text-white">
                    <p className="text-xs text-slate-200">
                      Banjara Hills · Jubilee Hills · HITEC City · Gachibowli · Secunderabad · Airport
                    </p>
                    <p className="text-sm sm:text-base font-semibold mt-1">
                      Manual, automatic, SUV & luxury car specialists · Live pickup ETA & family ride share
                    </p>
                  </div>
                </div>
              </div>

              {/* Claim-Adjacent Quantitative Proof Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-4">
                  <p className="text-lg font-bold text-[#0B1F3A] font-display tabular-nums">
                    ₹249 Base · 1 hr
                  </p>
                  <p className="text-xs font-medium text-slate-700 mt-1">Transparent INR Slabs</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Upfront hourly, 4h half-day (₹549), and 8h full-day (₹999) packages before booking.
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-lg font-bold text-[#0B1F3A] font-display tabular-nums">
                    4-Doc KYC Audit
                  </p>
                  <p className="text-xs font-medium text-slate-700 mt-1">Verified Chauffeurs</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Driving Licence, Aadhaar, PAN & Police Clearance reviewed by Hyderabad Ops.
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-lg font-bold text-[#0B1F3A] font-display tabular-nums">
                    9 Launch Zones
                  </p>
                  <p className="text-xs font-medium text-slate-700 mt-1">Hyderabad Dispatch</p>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Real-time chauffeur radar, trip start OTP, and Razorpay UPI/Card GST receipts.
                  </p>
                </Card>
              </div>
            </div>

            {/* Right Multi-Option Login, Sign-Up & Onboarding Card */}
            <div id="auth-panel" className="lg:col-span-5 flex flex-col">
              <Card className="flex-1 flex flex-col justify-between p-5 sm:p-7">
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
                            ? 'bg-white text-[#0B1F3A] shadow-xs'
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
                            ? 'bg-white text-[#0B1F3A] shadow-xs'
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
                      <h2 className="text-xl font-bold text-[#0B1F3A]">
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
                        className="font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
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
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                ? 'bg-white text-[#0B1F3A] shadow-xs'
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
                              <Mail className="w-3.5 h-3.5 text-[#1D4ED8]" />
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
                              <Smartphone className="w-3.5 h-3.5 text-[#0D9488]" />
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
                                <span className="font-semibold text-[#0B1F3A]">Reset Password</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForgotPasswordMode(false);
                                    resetMessages();
                                  }}
                                  className="text-[#1D4ED8] hover:underline cursor-pointer"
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
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                      className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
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
                                    className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                  className="w-full h-11 px-3.5 rounded-r-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-base font-mono tracking-widest tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#0B1F3A]">
                              Admin Operations Console
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Manage driver KYC approvals, pricing, and Hyderabad zones.
                            </p>
                          </div>
                          <Button size="sm" onClick={() => setActivePortal('admin')}>
                            Open Admin
                          </Button>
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
                                Role: <span className="capitalize font-medium">{userProfile.role}</span> · City:{' '}
                                {userProfile.city}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs px-1">
                            <span className="text-slate-500">Account status</span>
                            <StatusLabel
                              tone={userProfile.accountStatus === 'active' ? 'success' : 'warning'}
                              label={userProfile.accountStatus.replace('_', ' ')}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <Button
                              className="w-full"
                              onClick={() => setActivePortal(userProfile.role)}
                            >
                              <UserCheck className="w-4 h-4" />
                              Open {userProfile.role} Portal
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
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                            <span className="font-semibold text-[#0B1F3A]">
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
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#1D4ED8]"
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
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:border-[#1D4ED8]"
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
                                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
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
                                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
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
                                            ? 'bg-[#0D9488] text-white border-[#0D9488]'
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
                                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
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

        {/* Section 01: Transparent Hyderabad Rates & Active Dispatch Zones */}
        <section
          id="rates-and-zones"
          className="border-t border-slate-200 bg-white py-12 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#0D9488]">
                Hyderabad & Secunderabad Tariff Schedule · INR (₹)
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1.5 [text-wrap:balance]">
                01. Upfront packages with zero surge guessing
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Every booking calculates subtotal, platform safety fee (7–8%), and 5% GST before dispatch. Night surcharge (₹150–₹200) applies only for late-night pickups between 11:00 PM and 5:00 AM.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Fare Slabs Table */}
              <div className="lg:col-span-7 overflow-x-auto border border-slate-200 rounded-2xl bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-4 py-3.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
                        Booking Package
                      </th>
                      <th className="px-4 py-3.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
                        Included
                      </th>
                      <th className="px-4 py-3.5 text-xs font-semibold text-slate-600 text-right whitespace-nowrap">
                        Base Fare
                      </th>
                      <th className="px-4 py-3.5 text-xs font-semibold text-slate-600 text-right whitespace-nowrap">
                        Extra Hr
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {FARE_SLABS.map((slab) => (
                      <tr key={slab.packageName} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#0B1F3A]">{slab.packageName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{slab.bestFor}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 tabular-nums whitespace-nowrap">
                          {slab.included}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#0B1F3A] tabular-nums whitespace-nowrap">
                          {slab.baseFare}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                          {slab.extraHour}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Active Zones & Vehicle Showcase */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0B1F3A] aspect-[16/10]">
                  {!sedanImgFailed ? (
                    <img
                      src="/src/assets/images/customer_sedan_hyderabad_1796970443997.jpg"
                      alt="Private customer sedan parked along Banjara Hills boulevard in Hyderabad"
                      referrerPolicy="no-referrer"
                      onError={() => setSedanImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-white p-6 bg-gradient-to-br from-[#0B1F3A] to-[#0D9488]">
                      <Car className="w-8 h-8 mb-2 opacity-80" />
                      <p className="text-xs font-medium">Your Personal Vehicle · Hyderabad</p>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#061325]/85 via-[#061325]/25 to-transparent flex items-end p-4">
                    <div className="text-white">
                      <p className="text-xs text-slate-200">
                        Hatchbacks · Sedans · SUVs · Luxury · EVs
                      </p>
                      <p className="text-sm font-semibold mt-0.5">
                        Dedicated manual & automatic gearbox matching
                      </p>
                    </div>
                  </div>
                </div>

                <Card className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0B1F3A]">
                      Active Hyderabad Service Zones
                    </h3>
                    <span className="text-xs font-medium text-[#0D9488] tabular-nums">
                      9 Zones Live
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {HYDERABAD_ZONES.join(' · ')}
                  </p>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>Driver Partner Payout Share</span>
                    <span className="font-semibold text-[#0B1F3A] tabular-nums">
                      82%–84% Net Earnings
                    </span>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Section 02: Detailed Customer & Driver Partner Portal Comparison */}
        <section id="how-it-works" className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#1D4ED8]">Dual-Portal Architecture</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1.5 [text-wrap:balance]">
              02. Built separately for Car Owners and Chauffeur Partners
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Sign in once to unlock the portal tailored to your role, with dedicated workflows from vehicle management to verified trip settlements.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <Card className="p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#1D4ED8]">DriveMithra · Customer Portal</p>
                  <h3 className="text-xl font-bold text-[#0B1F3A] mt-1">For Car Owners</h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Travel comfortably in your own car for office commutes, family dinners, medical visits, or outstation highways.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 text-sm">
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      01. Garage & Saved Pickup Zones
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Save multiple cars with registration numbers, transmission type, and fuel type for 1-tap dispatch.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      02. Verified Chauffeur Selection & Favourites
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Inspect background-check status, ratings, languages, and build your trusted Driver Circle.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      03. Live GPS Tracking & Start OTP
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Follow your chauffeur’s approach on an interactive map, verify the 4-digit start OTP, and share a live trip link with family.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      04. Razorpay Checkout & GST Receipts
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Pay via UPI, cards, or netbanking and download official DriveMithra HTML tax invoices.
                    </p>
                  </div>
                </div>
              </div>

              <Button onClick={() => scrollToAuth('customer', 'signup')} className="w-full sm:w-auto">
                Start in Customer Portal
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Card>

            <Card className="p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#0D9488]">
                    DriveMithra Partner · Chauffeur Portal
                  </p>
                  <h3 className="text-xl font-bold text-[#0B1F3A] mt-1">For Chauffeurs</h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Zero vehicle ownership required. Drive verified customer cars in your preferred Hyderabad zones on your own schedule.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 text-sm">
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      01. Guided 4-Document KYC Onboarding
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Upload Driving Licence, Aadhaar, PAN, and Police Clearance once for quick review by Hyderabad Ops.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      02. Duty Status & Zone Matching
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Toggle Online/Offline anytime and receive requests tailored to your manual or automatic gearbox expertise.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      03. Live Trip Controls & Overtime Metering
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Update arrival status, verify customer start OTP, stream GPS progress, and log exact trip completion.
                    </p>
                  </div>
                  <div className="py-3">
                    <p className="font-semibold text-slate-900">
                      04. Real-Time Ledger & UPI/Bank Withdrawals
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Track net chauffeur earnings per trip and request payouts directly to your verified UPI ID or bank account.
                    </p>
                  </div>
                </div>
              </div>

              <Button
                variant="accent"
                onClick={() => scrollToAuth('driver', 'signup')}
                className="w-full sm:w-auto"
              >
                Apply in Driver Partner Portal
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Card>
          </div>
        </section>

        {/* Section 03: Safety, Identity & Financial Safeguards */}
        <section id="safety" className="border-t border-slate-200 bg-white py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#0D9488]">Safety & Account Governance</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1.5 [text-wrap:balance]">
                03. Built-in trust checkpoints on every ride
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <Card className="p-5 space-y-2">
                <FileCheck2 className="w-5 h-5 text-[#0D9488]" />
                <h3 className="text-sm font-semibold text-[#0B1F3A]">Verified KYC Identity</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Private Aadhaar, licence numbers, and phone contacts stay isolated in protected sub-records accessible only to the owner and Operations.
                </p>
              </Card>
              <Card className="p-5 space-y-2">
                <Lock className="w-5 h-5 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0B1F3A]">4-Digit Trip Start OTP</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Trips only start after the customer shares their unique start PIN with the assigned chauffeur at the vehicle pickup point.
                </p>
              </Card>
              <Card className="p-5 space-y-2">
                <Navigation className="w-5 h-5 text-[#0D9488]" />
                <h3 className="text-sm font-semibold text-[#0B1F3A]">Live Route & Family Share</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Generate signed, time-limited ride share links for family members showing chauffeur name, car details, and live status.
                </p>
              </Card>
              <Card className="p-5 space-y-2">
                <PhoneCall className="w-5 h-5 text-[#0B1F3A]" />
                <h3 className="text-sm font-semibold text-[#0B1F3A]">24x7 Hyderabad SOS Desk</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  One-tap emergency incident reporting with live coordinates and instant escalation to DriveMithra Operations and 112.
                </p>
              </Card>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 px-4 sm:px-8 py-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0B1F3A] font-display">DriveMithra</p>
            <p>Your Car. Your Driver. Your Mithra. · Hyderabad & Secunderabad · INR (₹)</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#rates-and-zones" className="hover:text-slate-900">
              Rates & Zones
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <a href="#safety" className="hover:text-slate-900">
              Safety
            </a>
            <PWAInstallButton compact />
          </div>
        </div>
      </footer>
    </div>
  );
}
