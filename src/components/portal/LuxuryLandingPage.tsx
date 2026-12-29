import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Car,
  ChevronDown,
  Clock,
  Mail,
  Menu,
  PhoneCall,
  X,
} from 'lucide-react';
import type { BookingCategory } from '../../types/domain';
import { PWAInstallButton } from '../pwa/PWAControls';
import { Modal } from '../ui/Primitives';
import type { PublicSubPage } from '../../pages/LegalAndContactPages';
import {
  LuxuryFareEstimator,
  LuxuryHyderabadZoneExplorer,
  LuxuryLocationAutocomplete,
} from './LuxuryMobilityTools';

import heroChauffeurSedan from '../../assets/images/hero_chauffeur_sedan_1798476569923.jpg';
import servicePersonalDriver from '../../assets/images/service_personal_driver_1798476570513.jpg';
import serviceCorporateTravel from '../../assets/images/service_corporate_travel_1798476570176.jpg';
import serviceHourlyDriver from '../../assets/images/service_hourly_driver_1798476570174.jpg';
import serviceRoundTrip from '../../assets/images/service_round_trip_1798476571630.jpg';
import driverRecruitmentPortrait from '../../assets/images/driver_recruitment_portrait_1798476570587.jpg';

export const PENDING_BOOKING_DRAFT_KEY = 'drivemithra_pending_booking_draft';

export interface PendingBookingDraft {
  pickupAddress: string;
  destinationAddress: string;
  bookingDate: string;
  pickupTime: string;
  bookingType: BookingCategory;
  durationHours?: number;
  pickupZone?: string;
}

const UNSUPPORTED_CITIES = [
  'bengaluru',
  'bangalore',
  'mumbai',
  'delhi',
  'chennai',
  'pune',
  'kolkata',
  'vijayawada',
  'visakhapatnam',
];

const SERVICE_OPTIONS: { value: BookingCategory; label: string }[] = [
  { value: 'one_way', label: 'Personal Driver (One-Way)' },
  { value: 'full_day', label: 'Corporate Travel (Full-Day)' },
  { value: 'round_trip', label: 'Outstation & Round Trips' },
  { value: 'hourly', label: 'Hourly Driver' },
  { value: 'half_day', label: 'Half-Day Package (4 hrs)' },
  { value: 'scheduled', label: 'Scheduled Advance' },
];

interface ServiceCardItem {
  title: string;
  description: string;
  bookingType: BookingCategory;
  categoryNote: string;
  image: string;
  alt: string;
}

const SERVICE_CARDS: ServiceCardItem[] = [
  {
    title: 'Personal Driver',
    description:
      'A convenient choice for everyday travel and personal commitments in the comfort of your own car.',
    bookingType: 'one_way',
    categoryNote: 'One-way city journeys',
    image: servicePersonalDriver,
    alt: 'Professional DriveMithra chauffeur opening the rear door of a black executive sedan',
  },
  {
    title: 'Corporate Travel',
    description:
      'Professional driver arrangements for business schedules, client visits, and full-day meetings.',
    bookingType: 'full_day',
    categoryNote: 'Full-day packages',
    image: serviceCorporateTravel,
    alt: 'Executive black sedan arriving at a contemporary glass corporate tower entrance at golden hour',
  },
  {
    title: 'Outstation Journeys',
    description:
      'Plan longer and return journeys with a driver suited to your travel requirements where supported.',
    bookingType: 'round_trip',
    categoryNote: 'Round-trip & scheduled bookings',
    image: serviceRoundTrip,
    alt: 'Quiet ivory leather rear cabin looking out onto an airport expressway at sunrise',
  },
  {
    title: 'Hourly Driver',
    description:
      'Flexible driver bookings for multiple stops, errands, dining, and scheduled urban travel.',
    bookingType: 'hourly',
    categoryNote: 'Hourly & half-day options',
    image: serviceHourlyDriver,
    alt: 'Dark navy luxury sedan gliding along a wide city boulevard during twilight',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Choose Your Journey',
    description: 'Enter your pickup location, destination, date and preferred time.',
  },
  {
    number: '02',
    title: 'Find Your Driver',
    description: 'Explore available booking options and driver information.',
  },
  {
    number: '03',
    title: 'Confirm Your Booking',
    description: 'Review your journey details and complete the supported payment process.',
  },
  {
    number: '04',
    title: 'Enjoy the Journey',
    description: 'Access your booking details and trip updates through DriveMithra.',
  },
];

const WHY_POINTS = [
  {
    title: 'Convenience at Every Step',
    description: 'Book and manage your driver arrangements through one easy-to-use platform.',
  },
  {
    title: 'Driver Information and Verification',
    description: 'Access driver information and verification status where provided by the platform.',
  },
  {
    title: 'A More Connected Journey',
    description: 'Keep your booking details and trip updates accessible throughout your journey.',
  },
  {
    title: 'Transparent Booking Experience',
    description: 'Review available journey and fare details before confirming your booking.',
  },
  {
    title: 'Technology That Works for You',
    description: 'A modern platform designed to bring customers, drivers and booking operations together.',
  },
];

const FAQS = [
  {
    question: 'How can I book a driver?',
    answer:
      'Choose your pickup and destination, select your preferred date and time, and follow the booking process on DriveMithra.',
  },
  {
    question: 'Can I book a driver for outstation travel?',
    answer:
      'Outstation bookings can be made where this service is available on the platform. Check your pickup zone and service selection inside the booking portal.',
  },
  {
    question: 'How can I become a DriveMithra driver?',
    answer:
      'Choose Become a Driver, register your details and complete the required onboarding and verification process.',
  },
  {
    question: 'How do I manage my bookings?',
    answer:
      'Sign in to your customer account to access your bookings, vehicle profiles, receipts, and available trip information.',
  },
  {
    question: 'What payment methods are available?',
    answer:
      'Available payment methods, including supported online payment options, are displayed during the booking and checkout process.',
  },
  {
    question: 'How can I get assistance?',
    answer:
      'Contact DriveMithra through the available customer support channels inside your portal or use the helpline details in the Contact section.',
  },
];

type PolicyKey = 'privacy' | 'terms' | 'cancellation' | 'contact' | 'help' | null;

const POLICY_CONTENT: Record<Exclude<PolicyKey, null>, { title: string; paragraphs: string[] }> = {
  privacy: {
    title: 'Privacy Policy',
    paragraphs: [
      'DriveMithra protects personal customer and driver information using authenticated access controls and isolated private sub-records.',
      'Contact numbers, driving licence details, and identity verification documents are only visible to the owning account and authorized operations staff reviewing verification or active support tickets.',
      'Payment secrets and card credentials are never stored directly on DriveMithra servers; supported online payments are processed securely through the integrated payment gateway.',
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    paragraphs: [
      'DriveMithra connects car owners with independent personal driver partners for supported trip categories and service areas.',
      'Service availability, driver matching, and applicable fares are confirmed inside the booking portal based on your pickup zone, vehicle transmission, and requested schedule.',
      'Customers and drivers must follow safe handover verification practices, including trip start OTP confirmation where active.',
    ],
  },
  cancellation: {
    title: 'Cancellation Policy',
    paragraphs: [
      'Bookings may be cancelled directly from your Customer workspace prior to trip start. Applicable cancellation charges, if any, are previewed before you confirm cancellation.',
      'Refund eligibility for completed online payments is governed by the booking status and verified payment review inside the platform.',
    ],
  },
  help: {
    title: 'Help Centre',
    paragraphs: [
      'Sign in to your Customer or Driver workspace to raise a support ticket linked directly to your booking reference, track its resolution status, or request fare assistance.',
      'For urgent safety situations during an active journey in India, dial 112 immediately and use the in-app SOS alert to notify DriveMithra Operations.',
    ],
  },
  contact: {
    title: 'Contact DriveMithra',
    paragraphs: [
      'Support & Operations Desk: Available through the in-app Support section for signed-in customers and driver partners.',
      'Launch Service Region: Hyderabad & Secunderabad, Telangana, India.',
      'Emergency Helpline (India): Dial 112 for immediate assistance.',
    ],
  },
};

function LuxuryImage({
  src,
  alt,
  className,
  fallbackTitle,
  priority = false,
}: {
  src: string;
  alt: string;
  className: string;
  fallbackTitle: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`bg-gradient-to-br from-[#14243A] to-[#1D324F] flex flex-col items-center justify-center text-white/80 p-6 ${className}`}>
        <Car className="w-8 h-8 mb-2 text-[#C5A46D]" />
        <span className="text-xs tracking-wide">{fallbackTitle}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface LuxuryLandingHeaderProps {
  signedIn: boolean;
  onSignIn: () => void;
  onBookDriver: () => void;
  onBecomeDriver: () => void;
  onSignOut: () => void;
  onNavigatePage?: (page: PublicSubPage) => void;
}

export function LuxuryLandingHeader({
  signedIn,
  onSignIn,
  onBookDriver,
  onBecomeDriver,
  onSignOut,
  onNavigatePage,
}: LuxuryLandingHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { label: 'Home', href: '#top' },
    { label: 'Services', href: '#services' },
    { label: 'Areas', href: '#service-areas' },
    { label: 'Pricing', href: '#fare-estimator' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'About Us', href: '#about' },
  ];

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#14243A]/95 backdrop-blur-md border-b border-white/10'
          : 'bg-[#14243A] border-b border-white/5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-6">
        <a
          href="#top"
          style={{ fontFamily: 'var(--font-editorial)' }}
          className="text-xl sm:text-2xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          DriveMithra
        </a>

        <nav
          aria-label="Primary navigation"
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-200"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-[#C5A46D] transition-colors whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onBecomeDriver}
            className="hover:text-[#C5A46D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Become a Driver
          </button>
          {onNavigatePage ? (
            <button
              type="button"
              onClick={() => onNavigatePage('contact')}
              className="hover:text-[#C5A46D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact
            </button>
          ) : (
            <a
              href="#contact"
              className="hover:text-[#C5A46D] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          )}
        </nav>

        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="hidden md:flex items-center gap-4 shrink-0"
        >
          {signedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onBookDriver}
            className="h-10 px-5 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book a Driver
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          className="lg:hidden p-2 -mr-2 text-slate-200 hover:text-white cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileMenuOpen ? (
        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="lg:hidden bg-[#0C1726] border-t border-white/10 px-5 py-5 space-y-4"
        >
          <nav className="flex flex-col space-y-3 text-sm font-medium text-slate-200">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-1.5 hover:text-[#C5A46D] transition-colors"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onBecomeDriver();
              }}
              className="py-1.5 text-left hover:text-[#C5A46D] transition-colors cursor-pointer"
            >
              Become a Driver
            </button>
          </nav>
          <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
            {signedIn ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="h-11 rounded-md border border-white/20 text-white text-sm font-semibold cursor-pointer"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className="h-11 rounded-md border border-white/20 text-white text-sm font-semibold cursor-pointer"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onBookDriver();
              }}
              className="h-11 rounded-md bg-[#12A89D] text-white text-sm font-semibold cursor-pointer"
            >
              Book a Driver
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}

interface LuxuryLandingHeroProps {
  onBookDriver: () => void;
  onExploreServices: () => void;
  onSubmitBookingDraft: (draft: PendingBookingDraft) => void;
  selectedServiceType: BookingCategory;
  onServiceTypeChange: (service: BookingCategory) => void;
  prefillPickup?: string;
  prefillZone?: string | null;
  prefillTime?: string;
  prefillDurationHours?: number;
}

export function LuxuryLandingHero({
  onBookDriver,
  onExploreServices,
  onSubmitBookingDraft,
  selectedServiceType,
  onServiceTypeChange,
  prefillPickup,
  prefillZone,
  prefillTime,
  prefillDurationHours,
}: LuxuryLandingHeroProps) {
  const [pickup, setPickup] = useState(prefillPickup || '');
  const [pickupZone, setPickupZone] = useState<string | null>(prefillZone || null);
  const [drop, setDrop] = useState('');
  const [dropZone, setDropZone] = useState<string | null>(null);
  const [journeyDate, setJourneyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pickupTime, setPickupTime] = useState(prefillTime || '10:00');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillPickup) {
      setPickup(prefillPickup);
      setPickupZone(prefillZone ?? null);
      setFormError(null);
    }
  }, [prefillPickup, prefillZone]);

  useEffect(() => {
    if (prefillTime) {
      setPickupTime(prefillTime);
    }
  }, [prefillTime]);

  const handleFindDriver = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPickup = pickup.trim();
    if (!cleanPickup || cleanPickup.length < 3) {
      setFormError('Please select or enter a valid Hyderabad pickup location.');
      return;
    }
    const lowerPickup = cleanPickup.toLowerCase();
    const outsideCity = UNSUPPORTED_CITIES.find((c) => lowerPickup.includes(c));
    if (outsideCity) {
      setFormError(
        `DriveMithra currently operates in Hyderabad & Secunderabad only. "${cleanPickup}" is outside active service zones.`,
      );
      return;
    }
    if (!journeyDate) {
      setFormError('Please choose your journey date.');
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    if (journeyDate < todayStr) {
      setFormError('Please select today or a future journey date.');
      return;
    }
    if (!pickupTime) {
      setFormError('Please select a pickup time.');
      return;
    }
    setFormError(null);
    const draft: PendingBookingDraft = {
      pickupAddress: cleanPickup,
      destinationAddress: drop.trim(),
      bookingDate: journeyDate,
      pickupTime,
      bookingType: selectedServiceType,
      ...(prefillDurationHours ? { durationHours: prefillDurationHours } : {}),
      ...(pickupZone ? { pickupZone } : {}),
    };
    try {
      window.sessionStorage.setItem(PENDING_BOOKING_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage unavailability
    }
    onSubmitBookingDraft(draft);
  };

  return (
    <div id="top">
      {/* Section 2: Spacious Luxury Hero */}
      <section className="relative bg-[#14243A] text-white overflow-hidden">
        <div className="absolute inset-0">
          <LuxuryImage
            src={heroChauffeurSedan}
            alt="Obsidian black luxury executive sedan parked beneath a marble portico at twilight"
            fallbackTitle="DriveMithra Executive Mobility"
            priority
            className="w-full h-full object-cover object-right"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0C1726]/95 via-[#14243A]/78 to-[#14243A]/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0C1726]/70 via-transparent to-[#0C1726]/30" />
        </div>

        <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-20 pb-28 sm:pt-28 sm:pb-36 lg:pt-32 lg:pb-44">
          <div className="max-w-2xl space-y-6">
            <div className="flex items-center gap-3">
              <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
              >
                Personal Driver Services, Reimagined
              </p>
            </div>

            <h1
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-[clamp(2.5rem,5vw,4.35rem)] font-medium leading-[1.08] tracking-tight text-white [text-wrap:balance]"
            >
              Your Journey. Your Driver. Your Way.
            </h1>

            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl"
            >
              Experience the comfort of having a professional driver whenever you need one. DriveMithra brings customers and drivers together through a convenient, dependable and seamless booking experience.
            </p>

            <div
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="flex flex-wrap items-center gap-4 pt-2"
            >
              <button
                type="button"
                onClick={onBookDriver}
                className="inline-flex items-center gap-2 h-12 px-7 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Book Your Driver</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExploreServices}
                className="inline-flex items-center h-12 px-7 rounded-md border border-white/30 hover:border-[#C5A46D] hover:text-[#F6F2E9] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Explore Our Services
              </button>
            </div>

            <p
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-sm italic text-[#F6F2E9]/85 pt-2"
            >
              Wherever life takes you, make every journey more comfortable.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Booking Search Panel */}
      <section
        id="plan-journey"
        className="relative bg-[#F6F2E9] px-5 sm:px-8 pb-16 sm:pb-20"
      >
        <div className="max-w-7xl mx-auto -mt-14 sm:-mt-20 relative z-10">
          <div className="bg-white rounded-xl border border-[#14243A]/10 shadow-[0_20px_50px_-24px_rgba(20,36,58,0.22)] p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-7">
              <div>
                <h2
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="text-2xl sm:text-3xl font-medium text-[#14243A]"
                >
                  Plan Your Journey
                </h2>
                <p
                  style={{ fontFamily: 'var(--font-manrope)' }}
                  className="text-sm text-[#68778A] mt-1.5"
                >
                  Your next journey starts here. Tell us where you&apos;re going, and we&apos;ll help you get there.
                </p>
              </div>
              <span className="h-px w-16 bg-[#C5A46D] hidden md:block mb-2" aria-hidden="true" />
            </div>

            <form
              onSubmit={handleFindDriver}
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end"
            >
              <div className="lg:col-span-3">
                <LuxuryLocationAutocomplete
                  id="lp-pickup"
                  label="Pickup Location"
                  value={pickup}
                  matchedZone={pickupZone}
                  onChange={(nextVal, zone) => {
                    setPickup(nextVal);
                    setPickupZone(zone ?? null);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Banjara Hills, Hyderabad"
                  iconColorClass="text-[#C5A46D]"
                />
              </div>

              <div className="lg:col-span-3">
                <LuxuryLocationAutocomplete
                  id="lp-drop"
                  label="Drop Location"
                  value={drop}
                  matchedZone={dropZone}
                  onChange={(nextVal, zone) => {
                    setDrop(nextVal);
                    setDropZone(zone ?? null);
                  }}
                  placeholder="Optional destination"
                  iconColorClass="text-[#68778A]"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="lp-date"
                  className="block text-xs font-semibold text-[#172B43] mb-1.5"
                >
                  Journey Date
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#68778A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="lp-date"
                    type="date"
                    value={journeyDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setJourneyDate(e.target.value)}
                    className="w-full h-11 pl-9 pr-2.5 rounded-md border border-slate-200 bg-[#F6F2E9]/40 text-sm text-[#172B43] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                  />
                </div>
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="lp-time"
                  className="block text-xs font-semibold text-[#172B43] mb-1.5"
                >
                  Pickup Time
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-[#68778A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="lp-time"
                    type="time"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                    className="w-full h-11 pl-9 pr-2.5 rounded-md border border-slate-200 bg-[#F6F2E9]/40 text-sm text-[#172B43] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                  />
                </div>
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="lp-service"
                  className="block text-xs font-semibold text-[#172B43] mb-1.5"
                >
                  Type of Service
                </label>
                <select
                  id="lp-service"
                  value={selectedServiceType}
                  onChange={(e) => onServiceTypeChange(e.target.value as BookingCategory)}
                  className="w-full h-11 px-3 rounded-md border border-slate-200 bg-[#F6F2E9]/40 text-sm text-[#172B43] focus:outline-none focus:ring-2 focus:ring-[#12A89D] cursor-pointer"
                >
                  {SERVICE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 lg:col-span-12 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#68778A]">
                  {formError ? (
                    <span className="text-[#D64C4C] font-medium">{formError}</span>
                  ) : (
                    'Actual service availability and fare details are confirmed inside your booking portal.'
                  )}
                </p>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 h-11 px-8 rounded-md bg-[#14243A] hover:bg-[#1D324F] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Find My Driver</span>
                  <ArrowRight className="w-4 h-4 text-[#C5A46D]" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}

interface LuxuryLandingEditorialProps {
  onBookDriver: () => void;
  onBecomeDriver: () => void;
  onDriverSignIn: () => void;
  onCustomerSignIn: () => void;
  onSelectService: (bookingType: BookingCategory) => void;
  onNavigatePage?: (page: PublicSubPage) => void;
  selectedZone?: string;
  onSelectZone?: (zoneName: string) => void;
  onBookZone?: (zoneName: string) => void;
  onApplyEstimate?: (payload: {
    bookingType: BookingCategory;
    durationHours: number;
    pickupTime: string;
    zone: string;
  }) => void;
}

export function LuxuryLandingEditorial({
  onBookDriver,
  onBecomeDriver,
  onDriverSignIn,
  onCustomerSignIn,
  onSelectService,
  onNavigatePage,
  selectedZone = 'Banjara Hills',
  onSelectZone,
  onBookZone,
  onApplyEstimate,
}: LuxuryLandingEditorialProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [internalZone, setInternalZone] = useState(selectedZone);
  const activeZone = onSelectZone ? selectedZone : internalZone;
  const handleSelectZone = onSelectZone ?? setInternalZone;
  const [policyModal, setPolicyModal] = useState<PolicyKey>(null);

  return (
    <>
      {/* Section 4: Brand Introduction */}
      <section className="bg-[#F6F2E9] pt-8 pb-20 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
          >
            Welcome to DriveMithra
          </p>
          <h2
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-3xl sm:text-5xl font-medium text-[#14243A] leading-tight [text-wrap:balance]"
          >
            More Than a Ride. A Better Way to Move.
          </h2>
          <div className="w-14 h-px bg-[#C5A46D] mx-auto" aria-hidden="true" />
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-base sm:text-lg text-[#172B43]/85 leading-relaxed"
          >
            Your time matters. Your comfort matters. And the person behind the wheel matters.
          </p>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm sm:text-base text-[#68778A] leading-relaxed max-w-2xl mx-auto"
          >
            DriveMithra is designed to make personal driver booking simpler and more convenient. Whether you&apos;re travelling across the city, attending an important meeting, or planning a longer journey, our platform helps you connect with drivers and manage your bookings with ease.
          </p>
          <p
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-sm italic text-[#14243A]"
          >
            A more thoughtful approach to everyday mobility.
          </p>
        </div>
      </section>

      {/* Section 5: Our Services */}
      <section id="services" className="bg-white py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
            >
              Designed Around Your Journey
            </p>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A] [text-wrap:balance]"
            >
              The Right Driver for Every Occasion.
            </h2>
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-sm sm:text-base text-[#68778A]"
            >
              Discover convenient driver services designed to fit different travel needs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10">
            {SERVICE_CARDS.map((service) => (
              <article
                key={service.title}
                className="group border border-[#14243A]/10 rounded-lg overflow-hidden bg-white flex flex-col transition-all duration-200 hover:border-[#C5A46D]/70 hover:shadow-[0_14px_34px_-18px_rgba(20,36,58,0.2)]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#14243A]">
                  <LuxuryImage
                    src={service.image}
                    alt={service.alt}
                    fallbackTitle={service.title}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <p
                      style={{ fontFamily: 'var(--font-manrope)' }}
                      className="text-xs text-[#68778A]"
                    >
                      {service.categoryNote}
                    </p>
                    <h3
                      style={{ fontFamily: 'var(--font-editorial)' }}
                      className="text-2xl font-medium text-[#14243A]"
                    >
                      {service.title}
                    </h3>
                    <p
                      style={{ fontFamily: 'var(--font-manrope)' }}
                      className="text-sm text-[#68778A] leading-relaxed"
                    >
                      {service.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onSelectService(service.bookingType)}
                      style={{ fontFamily: 'var(--font-manrope)' }}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[#12A89D] hover:text-[#0E8B82] transition-colors cursor-pointer"
                    >
                      <span>Select this service</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Integrated Hyderabad Service-Area Explorer */}
      <LuxuryHyderabadZoneExplorer
        selectedZone={activeZone}
        onSelectZone={handleSelectZone}
        onBookZone={(zone) => (onBookZone ? onBookZone(zone) : onBookDriver())}
      />

      {/* Integrated Interactive Fare Estimator (real pricing engine) */}
      <LuxuryFareEstimator
        selectedZone={activeZone}
        onApplyEstimate={(payload) =>
          onApplyEstimate
            ? onApplyEstimate(payload)
            : onSelectService(payload.bookingType)
        }
      />

      {/* Section 6: How It Works */}
      <section id="how-it-works" className="bg-[#F6F2E9] py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
            >
              Simple From Start to Finish
            </p>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A] [text-wrap:balance]"
            >
              Your Journey, Made Simple.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div key={step.number} className="pt-6 border-t border-[#C5A46D]/60 space-y-3">
                <p
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="text-4xl font-medium text-[#C5A46D] tabular-nums"
                >
                  {step.number}
                </p>
                <h3
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="text-xl font-medium text-[#14243A]"
                >
                  {step.title}
                </h3>
                <p
                  style={{ fontFamily: 'var(--font-manrope)' }}
                  className="text-sm text-[#68778A] leading-relaxed"
                >
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 7: Why DriveMithra? */}
      <section className="bg-white py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A] leading-tight [text-wrap:balance]"
            >
              Thoughtfully Designed Around You.
            </h2>
            <div className="w-12 h-px bg-[#C5A46D]" aria-hidden="true" />
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-sm sm:text-base text-[#68778A] leading-relaxed"
            >
              Every detail of DriveMithra is built to give car owners clarity and drivers a dependable operating experience — without unnecessary friction.
            </p>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#14243A]/10 border-t border-b border-[#14243A]/10">
            {WHY_POINTS.map((point) => (
              <div key={point.title} className="py-6 sm:py-7 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-6">
                <h3
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="sm:col-span-5 text-lg font-medium text-[#14243A]"
                >
                  {point.title}
                </h3>
                <p
                  style={{ fontFamily: 'var(--font-manrope)' }}
                  className="sm:col-span-7 text-sm text-[#68778A] leading-relaxed"
                >
                  {point.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 8: Driver Recruitment */}
      <section className="bg-[#14243A] text-white py-20 sm:py-28 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="flex items-center gap-3">
              <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
              >
                For Professional Drivers
              </p>
            </div>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-5xl font-medium text-white leading-tight [text-wrap:balance]"
            >
              Your Skills. Your Journey. Your Opportunity.
            </h2>
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-base text-slate-200 leading-relaxed max-w-xl"
            >
              Take the next step in your driving career with DriveMithra.
            </p>
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl"
            >
              Join our driver network, complete your profile and verification, and connect with customers looking for personal driver services.
            </p>
            <div
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="flex flex-wrap items-center gap-4 pt-2"
            >
              <button
                type="button"
                onClick={onBecomeDriver}
                className="inline-flex items-center gap-2 h-12 px-7 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Become a Driver</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onDriverSignIn}
                className="inline-flex items-center h-12 px-7 rounded-md border border-white/30 hover:border-[#C5A46D] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Driver Sign In
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-lg overflow-hidden border border-white/10 h-full min-h-[300px] aspect-[4/3] lg:aspect-auto">
              <LuxuryImage
                src={driverRecruitmentPortrait}
                alt="Confident DriveMithra professional chauffeur standing beside a black executive sedan"
                fallbackTitle="DriveMithra Driver Network"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 9: About DriveMithra */}
      <section id="about" className="bg-[#F6F2E9] py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-3xl sm:text-4xl font-medium text-[#14243A] leading-tight [text-wrap:balance]"
          >
            Moving People Forward, One Journey at a Time.
          </h2>
          <div className="w-12 h-px bg-[#C5A46D] mx-auto" aria-hidden="true" />
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-base text-[#172B43]/85 leading-relaxed"
          >
            DriveMithra was created around a simple idea: booking a personal driver should be easier, more organised and more convenient.
          </p>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm sm:text-base text-[#68778A] leading-relaxed"
          >
            We bring customers, drivers and booking management together through one connected platform. From discovering driver services to managing bookings and tracking journeys, DriveMithra aims to make every interaction simpler.
          </p>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm font-medium text-[#14243A] pt-2"
          >
            Our vision:{' '}
            <span
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="italic font-normal text-base text-[#172B43]"
            >
              To create a connected and dependable personal driver ecosystem.
            </span>
          </p>
        </div>
      </section>

      {/* Section 10: Frequently Asked Questions */}
      <section id="faqs" className="bg-white py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A]"
            >
              Frequently Asked Questions
            </h2>
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-sm text-[#68778A]"
            >
              Straightforward answers about booking, driver onboarding, and platform support.
            </p>
          </div>

          <div className="divide-y divide-[#14243A]/10 border-t border-b border-[#14243A]/10">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span
                      style={{ fontFamily: 'var(--font-editorial)' }}
                      className="text-lg sm:text-xl font-medium text-[#14243A]"
                    >
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[#C5A46D] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen ? (
                    <p
                      style={{ fontFamily: 'var(--font-manrope)' }}
                      className="pb-5 text-sm text-[#68778A] leading-relaxed max-w-3xl"
                    >
                      {item.answer}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 11: Final Call to Action */}
      <section className="relative bg-[#14243A] text-white py-24 sm:py-32 px-5 sm:px-8 overflow-hidden">
        <div className="absolute inset-0">
          <LuxuryImage
            src={heroChauffeurSedan}
            alt="Luxury black sedan awaiting departure beneath warm portico lighting"
            fallbackTitle="DriveMithra"
            className="w-full h-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-[#0C1726]/75" />
        </div>
        <div className="relative max-w-3xl mx-auto text-center space-y-6">
          <div className="w-14 h-px bg-[#C5A46D] mx-auto" aria-hidden="true" />
          <h2
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-3xl sm:text-5xl font-medium text-white leading-tight [text-wrap:balance]"
          >
            Every Journey Deserves a Better Beginning.
          </h2>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-base text-slate-200"
          >
            Make your next journey more convenient with DriveMithra.
          </p>
          <p
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-lg italic text-[#C5A46D]"
          >
            Book your driver. Travel your way.
          </p>
          <div
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="flex flex-wrap items-center justify-center gap-4 pt-3"
          >
            <button
              type="button"
              onClick={onBookDriver}
              className="inline-flex items-center gap-2 h-12 px-8 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Book a Driver</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBecomeDriver}
              className="inline-flex items-center h-12 px-8 rounded-md border border-white/35 hover:border-[#C5A46D] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Join as a Driver
            </button>
          </div>
        </div>
      </section>

      {/* Section 12: Premium Footer */}
      <footer id="contact" className="bg-[#0C1726] text-slate-300 border-t border-white/10 px-5 sm:px-8 pt-16 pb-10">
        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10"
        >
          <div className="lg:col-span-4 space-y-3">
            <p
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-2xl font-semibold text-white"
            >
              DriveMithra
            </p>
            <p className="text-sm text-slate-400 italic max-w-xs">
              A better way to travel, powered by people and technology.
            </p>
            <div className="flex flex-col gap-1.5 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <PhoneCall className="w-3.5 h-3.5 text-[#C5A46D]" />
                <span>Emergency Helpline (India): 112</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#C5A46D]" />
                <span>In-app support for signed-in accounts</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs font-semibold tracking-wider text-[#C5A46D] uppercase">Explore</p>
            <ul className="space-y-2.5">
              <li>
                <a href="#top" className="hover:text-white transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="#services" className="hover:text-white transition-colors">
                  Services
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-white transition-colors">
                  About Us
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs font-semibold tracking-wider text-[#C5A46D] uppercase">For You</p>
            <ul className="space-y-2.5">
              <li>
                <button type="button" onClick={onBookDriver} className="hover:text-white transition-colors cursor-pointer">
                  Book a Driver
                </button>
              </li>
              <li>
                <button type="button" onClick={onBecomeDriver} className="hover:text-white transition-colors cursor-pointer">
                  Become a Driver
                </button>
              </li>
              <li>
                <button type="button" onClick={onCustomerSignIn} className="hover:text-white transition-colors cursor-pointer">
                  Customer Sign In
                </button>
              </li>
              <li>
                <button type="button" onClick={onDriverSignIn} className="hover:text-white transition-colors cursor-pointer">
                  Driver Sign In
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs font-semibold tracking-wider text-[#C5A46D] uppercase">Support</p>
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => (onNavigatePage ? onNavigatePage('contact') : setPolicyModal('contact'))}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setPolicyModal('help')} className="hover:text-white transition-colors cursor-pointer">
                  Help Centre
                </button>
              </li>
              <li>
                <a href="#faqs" className="hover:text-white transition-colors">
                  FAQs
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <p className="text-xs font-semibold tracking-wider text-[#C5A46D] uppercase">Legal</p>
            <ul className="space-y-2.5">
              <li>
                <button
                  type="button"
                  onClick={() => (onNavigatePage ? onNavigatePage('privacy') : setPolicyModal('privacy'))}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => (onNavigatePage ? onNavigatePage('terms') : setPolicyModal('terms'))}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Terms and Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => (onNavigatePage ? onNavigatePage('cancellation') : setPolicyModal('cancellation'))}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Cancellation Policy
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="max-w-7xl mx-auto pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400"
        >
          <p>Copyright © 2026 DriveMithra. All rights reserved.</p>
          <PWAInstallButton compact />
        </div>
      </footer>

      <Modal
        open={Boolean(policyModal)}
        title={policyModal ? POLICY_CONTENT[policyModal].title : ''}
        onClose={() => setPolicyModal(null)}
      >
        {policyModal ? (
          <div className="space-y-3 text-sm text-[#68778A] leading-relaxed">
            {POLICY_CONTENT[policyModal].paragraphs.map((text, idx) => (
              <p key={idx}>{text}</p>
            ))}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
