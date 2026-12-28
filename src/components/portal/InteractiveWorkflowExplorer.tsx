import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  MapPin,
  Navigation,
  Pause,
  Play,
  ReceiptIndianRupee,
  ShieldCheck,
  Star,
  Wallet,
} from 'lucide-react';
import { Button, Card } from '../ui/Primitives';

interface WorkflowStepItem {
  number: string;
  title: string;
  subtitle: string;
  detail: string;
  previewHeader: string;
  previewPrimary: string;
  previewSecondary: string;
  previewMetricLabel: string;
  previewMetricValue: string;
}

const CUSTOMER_STEPS: WorkflowStepItem[] = [
  {
    number: '01',
    title: 'Select Car & Hyderabad Zone',
    subtitle: 'Garage vehicle + instant INR package',
    detail:
      'Pick your saved hatchback, sedan, SUV, or luxury car, choose Manual or Automatic, and lock an upfront Hourly, Half-Day, or Full-Day quote.',
    previewHeader: 'Customer Booking Request · HITEC City',
    previewPrimary: 'Honda City ZX · Automatic · Petrol',
    previewSecondary: 'Half-Day Package (4 hrs) · Est. ₹626 incl. GST',
    previewMetricLabel: 'Dispatch Radius',
    previewMetricValue: '12 km active',
  },
  {
    number: '02',
    title: 'Inspect Verified Mithra Profile',
    subtitle: 'Background-checked DL & Aadhaar KYC',
    detail:
      'Review chauffeur driving experience, language fluency (Telugu, Hindi, English, Urdu), verified KYC trust badges, and published customer ratings.',
    previewHeader: 'Assigned Chauffeur · Background Verified',
    previewPrimary: 'Srinivas Rao · 7 yrs exp · 4.9★ (142 trips)',
    previewSecondary: 'DL Verified · Police Clearance · Automatic & Manual',
    previewMetricLabel: 'Verification',
    previewMetricValue: '4 / 4 Docs Clear',
  },
  {
    number: '03',
    title: 'Live Approach Map & Start OTP',
    subtitle: 'Real-time GPS tracking + 4-digit handshake',
    detail:
      'Watch your driver approach on the live map, share a signed family safety link, and exchange your 4-digit Trip Start OTP before handing over the car keys.',
    previewHeader: 'Live Approach Telemetry · On Route',
    previewPrimary: '1.8 km away · Arriving in 6 mins',
    previewSecondary: 'Route: Jubilee Hills Checkpost -> Banjara Hills Rd 12',
    previewMetricLabel: 'Live ETA',
    previewMetricValue: '6 min(s)',
  },
  {
    number: '04',
    title: 'Razorpay Settlement & Tax Receipt',
    subtitle: 'UPI / Cards + instant downloadable invoice',
    detail:
      'Review actual trip duration, settle via Razorpay UPI, cards, or netbanking, download your DriveMithra GST receipt, and add trusted drivers to your Circle.',
    previewHeader: 'Completed Trip · Invoice Settled',
    previewPrimary: 'Paid via UPI · Receipt DM-RCPT-2041',
    previewSecondary: 'Subtotal + Safety Fee + 5% GST · Saved to Circle',
    previewMetricLabel: 'Receipt Status',
    previewMetricValue: 'Verified',
  },
];

const DRIVER_STEPS: WorkflowStepItem[] = [
  {
    number: '01',
    title: 'Submit 4-Document KYC Once',
    subtitle: 'Driving Licence, Aadhaar, PAN & Police Clearance',
    detail:
      'Complete mobile onboarding in two steps, choose your preferred Hyderabad zones and gearbox types, and track document review in real time.',
    previewHeader: 'DriveMithra Partner · KYC Onboarding',
    previewPrimary: 'DL + Aadhaar + PAN + Police Verification',
    previewSecondary: 'Zones: Banjara Hills, Jubilee Hills, HITEC City',
    previewMetricLabel: 'Ops Audit SLA',
    previewMetricValue: '24 hrs',
  },
  {
    number: '02',
    title: 'Toggle Online When Ready',
    subtitle: 'Accept matched car duties near you',
    detail:
      'Switch duty status to Online anytime, preview pickup area, car transmission, duration, and guaranteed net chauffeur payout before accepting.',
    previewHeader: 'Incoming Duty Alert · 2.1 km away',
    previewPrimary: 'Hyundai Creta (Automatic) · 4h Half-Day',
    previewSecondary: 'Estimated Net Chauffeur Payout: ₹450',
    previewMetricLabel: 'Accept Window',
    previewMetricValue: '5 mins',
  },
  {
    number: '03',
    title: 'Verify Customer PIN & Drive',
    subtitle: 'Stream live GPS progress & duty status',
    detail:
      'Tap En Route, mark Arrived at pickup, enter the customer’s 4-digit Trip Start OTP, and stream live trip coordinates back to the customer portal.',
    previewHeader: 'Active Duty · In Progress',
    previewPrimary: 'Start PIN Verified · GPS Streaming Active',
    previewSecondary: 'Timer running · Overtime billed fairly per hour',
    previewMetricLabel: 'Duty Status',
    previewMetricValue: 'In Progress',
  },
  {
    number: '04',
    title: 'Instant Ledger & UPI Payouts',
    subtitle: '82%–84% chauffeur earnings share',
    detail:
      'Every completed trip credits your verified earnings ledger immediately. Request bank or UPI withdrawals directly from DriveMithra Partner.',
    previewHeader: 'Partner Earnings Ledger',
    previewPrimary: 'Available Balance: ₹4,820 · 84% Net Share',
    previewSecondary: 'Withdraw to verified UPI ID or Bank Account',
    previewMetricLabel: 'Payout Mode',
    previewMetricValue: 'UPI / IMPS',
  },
];

export function InteractiveWorkflowExplorer({
  onLaunchPortal,
}: {
  onLaunchPortal: (role: 'customer' | 'driver') => void;
}) {
  const [roleView, setRoleView] = useState<'customer' | 'driver'>('customer');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [autoPlay, setAutoPlay] = useState<boolean>(true);
  const [pinVisible, setPinVisible] = useState<boolean>(true);
  const [demoRating, setDemoRating] = useState<number>(5);

  const steps = roleView === 'customer' ? CUSTOMER_STEPS : DRIVER_STEPS;
  const activeStep = steps[activeIndex] ?? steps[0];

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % 4);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoPlay, roleView]);

  const handleRoleSwitch = (nextRole: 'customer' | 'driver') => {
    setRoleView(nextRole);
    setActiveIndex(0);
  };

  const StepIcon =
    activeIndex === 0
      ? roleView === 'customer'
        ? Car
        : FileCheck2
      : activeIndex === 1
        ? BadgeCheck
        : activeIndex === 2
          ? Navigation
          : roleView === 'customer'
            ? ReceiptIndianRupee
            : Wallet;

  return (
    <div className="space-y-6">
      {/* Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex p-1 bg-slate-100 rounded-xl"
          role="tablist"
          aria-label="Workflow perspective"
        >
          <button
            type="button"
            role="tab"
            aria-selected={roleView === 'customer'}
            onClick={() => handleRoleSwitch('customer')}
            className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              roleView === 'customer'
                ? 'bg-white text-[#14243A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Journey (DriveMithra)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={roleView === 'driver'}
            onClick={() => handleRoleSwitch('driver')}
            className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              roleView === 'driver'
                ? 'bg-white text-[#14243A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chauffeur Journey (Partner)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAutoPlay((prev) => !prev)}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{autoPlay ? 'Pause Walkthrough' : 'Auto-Play Steps'}</span>
        </button>
      </div>

      {/* Stepper Grid + Live Stage Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Interactive Step List */}
        <div className="lg:col-span-6 space-y-2.5">
          {steps.map((step, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setAutoPlay(false);
                }}
                className={`w-full text-left p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                  active
                    ? 'bg-white border-[#14243A] shadow-sm -translate-y-0.5'
                    : 'bg-white/75 border-slate-200 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-bold font-mono shrink-0 tabular-nums transition-colors ${
                        active
                          ? roleView === 'customer'
                            ? 'bg-[#14243A] text-white'
                            : 'bg-[#12A89D] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {step.number}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#14243A]">{step.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{step.subtitle}</p>
                    </div>
                  </div>
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-1 transition-opacity ${
                      active ? 'text-[#12A89D] opacity-100' : 'text-slate-300 opacity-60'
                    }`}
                  />
                </div>
                {active ? (
                  <p className="text-xs text-slate-600 mt-3 pt-2.5 border-t border-slate-100 leading-relaxed animate-panel-enter">
                    {step.detail}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Right Interactive Live Screen Simulator */}
        <Card className="lg:col-span-6 p-6 flex flex-col justify-between bg-white">
          <div key={`${roleView}-${activeIndex}`} className="space-y-4 animate-panel-enter">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    roleView === 'customer'
                      ? 'bg-blue-50 text-[#12A89D]'
                      : 'bg-teal-50 text-[#12A89D]'
                  }`}
                >
                  <StepIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Stage {activeStep.number} of 04
                  </p>
                  <p className="text-sm font-bold text-[#14243A]">{activeStep.previewHeader}</p>
                </div>
              </div>
              <span className="text-xs font-mono font-semibold text-[#12A89D] tabular-nums">
                {activeStep.previewMetricValue}
              </span>
            </div>

            {/* Interactive SVG Live Hyderabad Route Canvas (Stage 2 or Stage 3 highlight) */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#071529] p-4 text-white">
              <div className="flex items-center justify-between text-[11px] text-slate-300 mb-2">
                <span>Hyderabad Live Dispatch Corridor</span>
                <span className="font-mono text-teal-300 tabular-nums">
                  {activeStep.previewMetricLabel}: {activeStep.previewMetricValue}
                </span>
              </div>
              <svg
                viewBox="0 0 420 110"
                className="w-full h-24"
                role="img"
                aria-label="Animated chauffeur approach route across Hyderabad zones"
              >
                <defs>
                  <linearGradient id="dmRouteGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#12A89D" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                </defs>
                {/* Subtle city grid lines */}
                <path
                  d="M0 30 H420 M0 75 H420 M90 0 V110 M210 0 V110 M330 0 V110"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                {/* Route base */}
                <path
                  d="M 42 78 Q 145 18, 225 58 T 378 36"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {/* Animated route progress flow */}
                <path
                  d="M 42 78 Q 145 18, 225 58 T 378 36"
                  fill="none"
                  stroke="url(#dmRouteGrad)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="animate-route-dash"
                />
                {/* Pickup pin */}
                <circle cx="42" cy="78" r="6" fill="#12A89D" />
                <text x="20" y="99" fill="#CBD5E1" fontSize="9" fontFamily="sans-serif">
                  Jubilee Hills
                </text>
                {/* Moving Chauffeur Badge */}
                <g className="animate-car-glide">
                  <rect x="195" y="42" width="54" height="20" rx="6" fill="#14243A" stroke="#2DD4BF" strokeWidth="1.5" />
                  <text x="222" y="55" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="700" fontFamily="monospace">
                    MITHRA
                  </text>
                </g>
                {/* Destination pin */}
                <circle cx="378" cy="36" r="6" fill="#3B82F6" />
                <text x="342" y="22" fill="#CBD5E1" fontSize="9" fontFamily="sans-serif">
                  HITEC City
                </text>
              </svg>
            </div>

            {/* Simulated Stage Interactive Content */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-base font-bold text-[#14243A]">{activeStep.previewPrimary}</p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {activeStep.previewSecondary}
              </p>

              {/* Interactive Stage Control: OTP Toggle on Step 03 or Interactive Rating on Step 04 */}
              {activeIndex === 2 ? (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#12A89D]" />
                    <span className="text-xs font-medium text-slate-700">Trip Start PIN:</span>
                    <span className="font-mono text-sm font-bold tracking-widest text-[#14243A] tabular-nums">
                      {pinVisible ? '4 8 2 9' : '• • • •'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinVisible((p) => !p)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {pinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{pinVisible ? 'Hide PIN' : 'Reveal PIN'}</span>
                  </button>
                </div>
              ) : null}

              {activeIndex === 3 && roleView === 'customer' ? (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Try Rating Your Chauffeur:
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        aria-label={`Rate ${starVal} stars`}
                        onClick={() => setDemoRating(starVal)}
                        className="p-1 rounded-md hover:bg-slate-200/70 transition-transform active:scale-90 cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            starVal <= demoRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-[#14243A] ml-1 tabular-nums">
                      {demoRating}.0
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Progress Bar */}
              <div className="pt-1">
                <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      roleView === 'customer' ? 'bg-[#12A89D]' : 'bg-[#12A89D]'
                    }`}
                    style={{ width: `${((activeIndex + 1) / 4) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="p-3 rounded-xl border border-slate-200 flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">PIN-Protected Handover</p>
                  <p className="mt-0.5">4-digit OTP verified before keys change hands.</p>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Hyderabad Zone Coverage</p>
                  <p className="mt-0.5">All 9 core business, residential & airport hubs.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#12A89D]" />
              <span>Real-time Firestore sync & audit logs</span>
            </p>
            <Button
              variant={roleView === 'customer' ? 'primary' : 'accent'}
              onClick={() => onLaunchPortal(roleView)}
            >
              {roleView === 'customer' ? 'Launch Customer Portal' : 'Apply as Driver Partner'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
