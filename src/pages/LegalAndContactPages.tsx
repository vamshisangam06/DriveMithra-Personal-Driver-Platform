import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  MapPin,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_HYDERABAD_PRICING_RULES } from '../../server/services/pricingEngine';
import { submitPublicContactInquiry } from '../services/firestore';
import type { ContactInquiryTopic } from '../types/domain';

export type PublicSubPage = 'contact' | 'privacy' | 'terms' | 'cancellation';

interface LegalAndContactPageProps {
  page: PublicSubPage;
  onNavigateHome: () => void;
  onNavigatePage: (page: PublicSubPage) => void;
  onNavigateAuth: (intent: 'signin' | 'signup', role?: 'customer' | 'driver') => void;
}

const LAST_UPDATED = 'December 28, 2026';

export function LegalAndContactPage({
  page,
  onNavigateHome,
  onNavigatePage,
  onNavigateAuth,
}: LegalAndContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState<ContactInquiryTopic>('Booking & Service Area');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ticketRef, setTicketRef] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (cleanMsg.length < 10) {
      setFormError('Please enter at least 10 characters describing how we can help.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await submitPublicContactInquiry({
        fullName: cleanName,
        email: cleanEmail,
        phone: phone.trim(),
        topic,
        message: cleanMsg,
      });
      setTicketRef(result.ticketRef);
      setSubmitted(true);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'We could not save your enquiry right now. Please try again shortly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const tabItems: { id: PublicSubPage; label: string }[] = [
    { id: 'contact', label: 'Contact Us' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms & Conditions' },
    { id: 'cancellation', label: 'Cancellation Policy' },
  ];

  const pageHeadings: Record<PublicSubPage, { eyebrow: string; title: string; subtitle: string }> = {
    contact: {
      eyebrow: 'Support & Enquiries',
      title: 'Contact DriveMithra',
      subtitle:
        'Questions about personal driver bookings in Hyderabad, corporate partnerships, or joining as a chauffeur partner.',
    },
    privacy: {
      eyebrow: 'Legal & Data Protection',
      title: 'Privacy Policy',
      subtitle:
        'How DriveMithra collects, protects, uses, and retains personal, location, vehicle, and verification data.',
    },
    terms: {
      eyebrow: 'Legal Agreements',
      title: 'Terms & Conditions',
      subtitle:
        'The terms governing customer bookings, personal vehicles, driver partner conduct, payments, and dispute handling.',
    },
    cancellation: {
      eyebrow: 'Booking & Refunds',
      title: 'Cancellation & Refund Policy',
      subtitle:
        'Transparent stage-based cancellation charges and refund timelines aligned with our active Hyderabad fare rules.',
    },
  };

  const heading = pageHeadings[page];
  const hourlyRule = DEFAULT_HYDERABAD_PRICING_RULES.hourly;
  const fullDayRule = DEFAULT_HYDERABAD_PRICING_RULES.full_day;

  return (
    <div className="min-h-screen bg-[#F6F2E9] text-[#172B43] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#14243A]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateHome}
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-xl sm:text-2xl font-semibold tracking-tight text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            DriveMithra
          </button>

          <nav
            aria-label="Legal and support navigation"
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200"
          >
            {tabItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigatePage(tab.id)}
                className={`transition-colors cursor-pointer whitespace-nowrap ${
                  page === tab.id ? 'text-[#C5A46D]' : 'hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onNavigateHome}
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md border border-white/25 hover:border-[#C5A46D] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      {/* Hero Band */}
      <section className="bg-[#14243A] text-white px-5 sm:px-8 py-14 sm:py-20 border-b border-white/10">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
            >
              {heading.eyebrow}
            </p>
          </div>
          <h1
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-3xl sm:text-5xl font-medium leading-tight text-white"
          >
            {heading.title}
          </h1>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed"
          >
            {heading.subtitle}
          </p>
          {page !== 'contact' ? (
            <p
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-xs text-slate-400 pt-1"
            >
              Last updated: {LAST_UPDATED} · Applicable to Hyderabad &amp; Secunderabad operations
            </p>
          ) : null}
        </div>
      </section>

      {/* Mobile Tab Bar */}
      <div className="md:hidden bg-white border-b border-[#14243A]/10 px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
        {tabItems.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onNavigatePage(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              page === tab.id
                ? 'bg-[#14243A] text-white'
                : 'bg-[#F6F2E9] text-[#172B43]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <main
        style={{ fontFamily: 'var(--font-manrope)' }}
        className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-12 sm:py-16"
      >
        {page === 'contact' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-[#14243A]/10 rounded-xl p-6 space-y-4">
                <h2
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="text-2xl font-medium text-[#14243A]"
                >
                  Hyderabad Desk
                </h2>
                <div className="space-y-3 text-sm text-[#68778A]">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#C5A46D] shrink-0 mt-0.5" />
                    <span>
                      Serving Banjara Hills, Jubilee Hills, HITEC City, Gachibowli, Madhapur, Kondapur, Begumpet, Secunderabad &amp; Shamshabad Airport.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#C5A46D] shrink-0 mt-0.5" />
                    <span>Support desk hours: Daily, 6:00 AM – 11:00 PM IST</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <PhoneCall className="w-4 h-4 text-[#D64C4C] shrink-0 mt-0.5" />
                    <span>Emergency Safety Helpline (India): 112 (24×7)</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                    <span>Signed-in users can open tracked Support Tickets directly from their Customer or Driver workspace.</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#14243A] text-white rounded-xl p-6 space-y-3">
                <p className="text-xs font-semibold tracking-wider text-[#C5A46D] uppercase">
                  Already Booked?
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">
                  For fastest resolution on an active booking, fare adjustment, or refund request, sign in to submit a ticket tied directly to your booking reference.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('signin', 'customer')}
                    className="h-9 px-4 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-xs font-semibold cursor-pointer"
                  >
                    Customer Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('signin', 'driver')}
                    className="h-9 px-4 rounded-md border border-white/25 hover:border-[#C5A46D] text-white text-xs font-semibold cursor-pointer"
                  >
                    Driver Sign In
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#14243A]/10 rounded-xl p-6 sm:p-8">
              {submitted ? (
                <div className="py-8 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#12A89D]/10 text-[#12A89D] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3
                    style={{ fontFamily: 'var(--font-editorial)' }}
                    className="text-2xl font-medium text-[#14243A]"
                  >
                    Enquiry Received
                  </h3>
                  {ticketRef ? (
                    <p className="inline-block px-3 py-1 rounded-md bg-[#F6F2E9] border border-[#C5A46D]/40 text-xs font-mono font-semibold text-[#14243A]">
                      Reference: {ticketRef}
                    </p>
                  ) : null}
                  <p className="text-sm text-[#68778A] max-w-md mx-auto leading-relaxed">
                    Thank you, <span className="font-semibold text-[#172B43]">{name.trim()}</span>. Your message regarding{' '}
                    <span className="font-medium text-[#172B43]">{topic}</span> has been saved securely for our Hyderabad Operations team. Please keep your reference number handy for follow-ups.
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigateAuth('signin', 'customer')}
                      className="h-10 px-5 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Portal Support
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setTicketRef(null);
                        setMessage('');
                      }}
                      className="h-10 px-5 rounded-md border border-slate-200 text-[#172B43] text-xs font-semibold cursor-pointer"
                    >
                      Send Another Message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <h2
                    style={{ fontFamily: 'var(--font-editorial)' }}
                    className="text-2xl font-medium text-[#14243A]"
                  >
                    Send an Enquiry
                  </h2>
                  <p className="text-xs text-[#68778A]">
                    Fields marked with * are required. Do not include sensitive KYC numbers or payment card details here.
                  </p>

                  {formError ? (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      {formError}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-[#172B43] mb-1.5">
                        Full Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        className="w-full h-11 px-3 rounded-md border border-slate-200 bg-[#F6F2E9]/35 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-[#172B43] mb-1.5">
                        Email Address *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-11 px-3 rounded-md border border-slate-200 bg-[#F6F2E9]/35 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#172B43] mb-1.5">
                        Phone Number (Optional)
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91"
                        className="w-full h-11 px-3 rounded-md border border-slate-200 bg-[#F6F2E9]/35 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-topic" className="block text-xs font-semibold text-[#172B43] mb-1.5">
                        Topic
                      </label>
                      <select
                        id="contact-topic"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value as ContactInquiryTopic)}
                        className="w-full h-11 px-3 rounded-md border border-slate-200 bg-[#F6F2E9]/35 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D] cursor-pointer"
                      >
                        <option value="Booking & Service Area">Booking &amp; Service Area</option>
                        <option value="Corporate / Executive Travel">Corporate / Executive Travel</option>
                        <option value="Become a Driver Partner">Become a Driver Partner</option>
                        <option value="Billing, Fare or Refund">Billing, Fare or Refund</option>
                        <option value="Privacy / Data Request">Privacy / Data Request</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-[#172B43] mb-1.5">
                      Message *
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can our Hyderabad team assist you?"
                      className="w-full p-3 rounded-md border border-slate-200 bg-[#F6F2E9]/35 text-sm focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-7 rounded-md bg-[#14243A] hover:bg-[#1D324F] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {submitting ? 'Submitting Enquiry…' : 'Submit Enquiry'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : page === 'privacy' ? (
          <article className="bg-white border border-[#14243A]/10 rounded-xl p-6 sm:p-10 space-y-8 text-sm text-[#68778A] leading-relaxed">
            <div className="p-4 rounded-lg bg-[#F6F2E9] border border-[#C5A46D]/40 text-xs text-[#172B43] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#C5A46D] shrink-0 mt-0.5" />
              <p>
                Pre-launch notice: Final registered corporate entity name, registered office address, and Grievance Officer contact details must be added before commercial launch under India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act).
              </p>
            </div>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                1. Information We Collect
              </h2>
              <p>
                Depending on whether you register as a Customer or Driver Partner, DriveMithra collects your name, email address, phone number, emergency contact details, saved vehicle details (make, model, registration number, transmission, fuel type), pickup and drop addresses, booking history, and trip timestamps.
              </p>
              <p>
                For Driver Partners, we additionally collect onboarding verification records (Driving Licence, Aadhaar last-4/reference, PAN, and Police Clearance certificates) stored in restricted access collections accessible only to the driver and authorized verification staff.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                2. Location Data &amp; Trip Tracking
              </h2>
              <p>
                Location coordinates are processed solely to confirm service-area coverage within Hyderabad, estimate arrival times, dispatch drivers, and power active trip tracking shared with the booked customer. Background or live location sharing is active only when a driver explicitly enables sharing during duty.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                3. Payments &amp; Financial Records
              </h2>
              <p>
                Online payments are processed through Razorpay. DriveMithra stores order IDs, payment IDs, receipts, fare breakdowns, GST amounts, and refund references—never raw debit/credit card numbers, CVVs, or UPI PINs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                4. Browser Storage &amp; Draft Journeys
              </h2>
              <p>
                When you enter journey details on the landing page before signing in, those draft details are temporarily stored in your browser&apos;s session storage and automatically cleared once loaded into your Customer booking form. Sidebar layout preferences are stored locally in your browser.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                5. Access Control, Retention &amp; Your Rights
              </h2>
              <p>
                Role-based security rules restrict private contact records, OTP challenges, KYC documents, and payment logs to their owners and explicitly authorized staff. You may review or update your profile information inside your workspace and request account or data deletion (subject to tax, dispute, and safety retention obligations) via Support.
              </p>
            </section>
          </article>
        ) : page === 'terms' ? (
          <article className="bg-white border border-[#14243A]/10 rounded-xl p-6 sm:p-10 space-y-8 text-sm text-[#68778A] leading-relaxed">
            <div className="p-4 rounded-lg bg-[#F6F2E9] border border-[#C5A46D]/40 text-xs text-[#172B43] flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-[#C5A46D] shrink-0 mt-0.5" />
              <p>
                Pre-launch notice: These terms outline DriveMithra&apos;s operational model and should undergo legal counsel review with final corporate entity details prior to commercial launch.
              </p>
            </div>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                1. Role of the Platform
              </h2>
              <p>
                DriveMithra operates a technology booking platform connecting vehicle owners (&ldquo;Customers&rdquo;) with independent, verified personal drivers (&ldquo;Driver Partners&rdquo;) within active Hyderabad &amp; Secunderabad service zones. DriveMithra does not rent or own the vehicles driven during trips.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                2. Customer Vehicle Responsibilities
              </h2>
              <p>
                Customers confirm that any vehicle handed over for a booking is roadworthy, legally registered, properly insured (covering third-party and authorized driver use), and carries valid PUC and Registration Certificate (RC) documentation. DriveMithra is not responsible for pre-existing mechanical defects, fuel, tolls, or parking fees.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                3. OTP Start Verification &amp; Handover Checklist
              </h2>
              <p>
                Both Customer and Driver Partner should verify the trip-start OTP and complete the vehicle handover checklist (exterior walkaround, fuel level, keys &amp; documents) before departure. Recorded start and completion timestamps serve as the basis for billing extra hours.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                4. Driver Conduct &amp; Safety
              </h2>
              <p>
                Driver Partners must hold a valid Indian driving licence appropriate for the vehicle class, obey all traffic laws, maintain professional conduct, and never operate a vehicle under the influence of alcohol or prohibited substances. In any emergency in India, call <strong>112</strong> immediately and trigger the in-app SOS alert.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                5. Fares, Taxes &amp; Jurisdiction
              </h2>
              <p>
                Fares are calculated in Indian Rupees (INR) according to the selected package, duration, applicable night window surcharge (10:00 PM – 6:00 AM), platform dispatch fee, and GST. Disputes are governed by the laws of India with jurisdiction in Hyderabad, Telangana.
              </p>
            </section>
          </article>
        ) : (
          <article className="bg-white border border-[#14243A]/10 rounded-xl p-6 sm:p-10 space-y-8 text-sm text-[#68778A] leading-relaxed">
            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                1. Before a Driver Is Assigned
              </h2>
              <p>
                Bookings cancelled while in <strong>Requested</strong> or <strong>Matching</strong> status (before a chauffeur accepts the trip) incur <strong>₹0 cancellation fee</strong>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                2. After Assignment or Driver Dispatch
              </h2>
              <p>
                Once a verified chauffeur accepts your trip or begins travelling toward your pickup location, a modest dispatch compensation fee may apply depending on the selected package (for reference: ₹{hourlyRule.cancellationFeeInr} for Hourly bookings and ₹{fullDayRule.cancellationFeeInr} for Full-Day bookings). The exact preview amount is always shown in your Customer workspace before you confirm cancellation.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                3. After OTP Verification / Trip Start
              </h2>
              <p>
                Once a trip has started with OTP verification, the minimum booked package fare applies for the duty period completed. If a trip must end early due to an emergency or vehicle issue, contact Operations via your workspace support ticket desk for review.
              </p>
            </section>

            <section className="space-y-2">
              <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
                4. Refund Processing Timelines
              </h2>
              <p>
                Approved refunds for online Razorpay payments are initiated to the original payment source (UPI, card, or net banking). Depending on your bank or payment provider, refunds typically settle within <strong>5–7 business days</strong>. You can monitor refund status inside your Customer workspace.
              </p>
            </section>
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#0C1726] text-slate-400 px-5 sm:px-8 py-8 text-xs border-t border-white/10">
        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
        >
          <p>Copyright © 2026 DriveMithra. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            {tabItems.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigatePage(tab.id)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
