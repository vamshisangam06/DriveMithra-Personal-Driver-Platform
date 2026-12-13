import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, ErrorBanner } from '../components/ui/Primitives';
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

export function WelcomeAuthPage() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    setActivePortal,
    authError,
    clearAuthError,
    signInWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetPhoneOtp,
    otpSent,
    signOut,
    completeCustomerOnboarding,
    completeDriverOnboarding,
  } = useAuth();

  const [selectedRole, setSelectedRole] = useState<'customer' | 'driver'>('customer');
  const [authMethod, setAuthMethod] = useState<'google' | 'phone'>('google');
  const [driverStep, setDriverStep] = useState<1 | 2>(1);
  const [adminRegisterMode, setAdminRegisterMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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

  const toggleItem = <T extends string>(list: T[], value: T, setter: (v: T[]) => void) => {
    if (list.includes(value)) {
      if (list.length > 1) setter(list.filter((i) => i !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch {
      // handled in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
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
    setLocalError(null);
    clearAuthError();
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
    setLocalError(null);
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
    setLocalError(null);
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
    setLocalError(null);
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

  const scrollToAuth = (role: 'customer' | 'driver') => {
    setSelectedRole(role);
    document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Invisible reCAPTCHA mount for Firebase Phone OTP */}
      <div id="drivemithra-recaptcha-container" />

      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 font-display"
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
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            For Car Owners
          </button>
          <button
            type="button"
            onClick={() => scrollToAuth('driver')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            For Drivers
          </button>
          <a href="#hyderabad-zones" className="hover:text-slate-900 whitespace-nowrap shrink-0">
            Hyderabad Zones
          </a>
          <a href="#how-it-works" className="hover:text-slate-900 whitespace-nowrap shrink-0">
            How It Works
          </a>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          {firebaseUser ? (
            <Button variant="secondary" size="sm" onClick={signOut}>
              Sign Out
            </Button>
          ) : (
            <Button size="sm" onClick={() => scrollToAuth('customer')}>
              Get Started
            </Button>
          )}
        </div>
      </header>

      {/* Main Split Viewport */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Hero Column */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#0D9488] tracking-wide">
                Your Car. Your Driver. Your Mithra. · Hyderabad & Secunderabad · INR (₹)
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1F3A] mt-2.5 leading-[1.12] [text-wrap:balance]">
                Book a verified personal driver or drive cars in Hyderabad.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-3.5 max-w-2xl leading-relaxed">
                Car owners hire background-checked chauffeurs by the hour, half-day, or full-day to drive their own car. Experienced drivers register to get verified and earn reliably across Hyderabad.
              </p>

              {/* Quick Entry Buttons on Mobile & Desktop */}
              <div className="flex flex-wrap gap-3 mt-5">
                <Button size="md" onClick={() => scrollToAuth('customer')}>
                  <Car className="w-4 h-4" />
                  Book a Driver (Customer)
                </Button>
                <Button variant="secondary" size="md" onClick={() => scrollToAuth('driver')}>
                  <BadgeCheck className="w-4 h-4 text-[#0D9488]" />
                  Join DriveMithra Partner
                </Button>
              </div>
            </div>

            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0B1F3A] aspect-[16/9]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hyderabad_chauffeur_hero_1796970444538.jpg"
                  alt="Professional uniformed chauffeur opening a white SUV door in HITEC City, Hyderabad"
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
              <div className="absolute inset-0 bg-gradient-to-t from-[#061325]/85 via-[#061325]/25 to-transparent flex items-end p-5 sm:p-6">
                <div className="text-white">
                  <p className="text-xs text-slate-200">
                    Banjara Hills · Jubilee Hills · HITEC City · Gachibowli · Secunderabad
                  </p>
                  <p className="text-sm sm:text-base font-semibold mt-1">
                    Manual & automatic car specialists · Hourly & full-day packages
                  </p>
                </div>
              </div>
            </div>

            {/* 3-Card Benefits Strip */}
            <div id="how-it-works" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card>
                <Car className="w-5 h-5 text-[#1D4ED8] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Customers: Your Car</h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Save your cars once, pick hourly or day packages, and see transparent INR fares.
                </p>
              </Card>
              <Card>
                <ShieldCheck className="w-5 h-5 text-[#0D9488] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Drivers: Verified Work</h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Submit your DL & Aadhaar once, pick your Hyderabad zones, and toggle availability.
                </p>
              </Card>
              <Card>
                <Lock className="w-5 h-5 text-[#0B1F3A] mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Protected Accounts</h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Strict privacy isolation for phone numbers, documents, and bookings.
                </p>
              </Card>
            </div>
          </div>

          {/* Right Auth & Registration Panel */}
          <div id="auth-panel" className="lg:col-span-5 flex flex-col">
            <Card className="flex-1 flex flex-col justify-between p-5 sm:p-7">
              <div>
                {/* Role Switcher Tabs (Always visible so users immediately see Customer vs Driver path) */}
                {(!firebaseUser || !userProfile || (isAdmin && adminRegisterMode)) ? (
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRole('customer');
                        setLocalError(null);
                      }}
                      className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        selectedRole === 'customer'
                          ? 'bg-white text-[#0B1F3A] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Customer (Car Owner)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRole('driver');
                        setLocalError(null);
                      }}
                      className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        selectedRole === 'driver'
                          ? 'bg-white text-[#0B1F3A] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Driver (Chauffeur)
                    </button>
                  </div>
                ) : null}

                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  {!firebaseUser
                    ? selectedRole === 'customer'
                      ? 'Customer Sign In & Registration'
                      : 'Driver Sign In & Application'
                    : userProfile
                      ? 'Your DriveMithra Account'
                      : selectedRole === 'customer'
                        ? 'Complete Customer Profile'
                        : 'Complete Driver Application'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {!firebaseUser
                    ? selectedRole === 'customer'
                      ? 'Sign in with Google or mobile OTP to add your car and book personal drivers.'
                      : 'Sign in with Google or mobile OTP to submit your Driving Licence and Hyderabad zones.'
                    : `Signed in as ${firebaseUser.email || firebaseUser.phoneNumber || firebaseUser.uid}`}
                </p>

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

                {!firebaseUser ? (
                  <div className="mt-5 space-y-5">
                    {/* Auth Method Tabs */}
                    <div className="flex border-b border-slate-200 gap-6">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod('google');
                          clearAuthError();
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          authMethod === 'google'
                            ? 'border-[#1D4ED8] text-[#0B1F3A]'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Google Sign-In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod('phone');
                          clearAuthError();
                        }}
                        className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                          authMethod === 'phone'
                            ? 'border-[#1D4ED8] text-[#0B1F3A]'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Mobile OTP (+91)
                      </button>
                    </div>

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
                            ? 'Connecting...'
                            : selectedRole === 'customer'
                              ? 'Continue with Google as Customer'
                              : 'Continue with Google as Driver'}
                        </Button>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5 leading-relaxed">
                          <p className="font-semibold text-slate-800">
                            {selectedRole === 'customer'
                              ? 'What happens next for Customers:'
                              : 'What happens next for Drivers:'}
                          </p>
                          {selectedRole === 'customer' ? (
                            <p>
                              1. Sign in · 2. Enter your Hyderabad pickup area · 3. Save your car & view live INR fare estimates.
                            </p>
                          ) : (
                            <p>
                              1. Sign in · 2. Enter DL, Aadhaar last 4 & Hyderabad zones · 3. Get verified by Operations to go online.
                            </p>
                          )}
                        </div>
                      </div>
                    ) : !otpSent ? (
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
                        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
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
                    )}

                    <div id="hyderabad-zones" className="border-t border-slate-200 pt-4">
                      <p className="text-xs font-semibold text-slate-700">Launch Service Area</p>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Hyderabad · Secunderabad · Cyberabad · Shamshabad Airport · Currency INR (₹)
                      </p>
                    </div>
                  </div>
                ) : (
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
                      <div className="space-y-3">
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                          <div className="text-sm text-emerald-900">
                            Registered as <strong className="capitalize">{userProfile.role}</strong> in{' '}
                            {userProfile.city}.
                          </div>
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
                              Register Customer / Driver
                            </Button>
                          ) : null}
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
                          {submitting ? 'Creating Customer Account...' : 'Complete Customer Registration'}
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
                                      onClick={() => toggleItem(drvLanguages, lang, setDrvLanguages)}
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
                Verified accounts & privacy protected by Cloud Firestore Security Rules.
              </p>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
