import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Car, Clock, MapPin, Moon, ShieldCheck, Sun } from 'lucide-react';
import {
  calculateFareEstimate,
  DEFAULT_HYDERABAD_PRICING_RULES,
} from '../../../server/services/pricingEngine';

type PricingRuleShape = Partial<(typeof DEFAULT_HYDERABAD_PRICING_RULES)[BookingCategory]>;
import type { BookingCategory, TransmissionType, VehicleType } from '../../types/domain';
import { HYDERABAD_ZONE_DETAILS } from './HyderabadZonesAndFaq';

export interface AutocompleteLocality {
  id: string;
  label: string;
  zone: string;
  city: string;
  lat: number;
  lng: number;
}

interface LuxuryLocationAutocompleteProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string, selectedZone?: string) => void;
  placeholder: string;
  iconColorClass?: string;
  matchedZone?: string | null;
}

export function LuxuryLocationAutocomplete({
  id,
  label,
  value,
  onChange,
  placeholder,
  iconColorClass = 'text-[#C5A46D]',
  matchedZone,
}: LuxuryLocationAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<AutocompleteLocality[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const fetchSuggestions = (query: string) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/locations/search?q=${encodeURIComponent(query)}`);
        if (!res.ok) return;
        const json = (await res.json()) as { results?: AutocompleteLocality[] };
        if (Array.isArray(json.results)) {
          setSuggestions(json.results);
          setActiveIndex(-1);
        }
      } catch {
        // fail silently so manual address entry always keeps working
      } finally {
        setLoading(false);
      }
    }, 180);
  };

  const handleSelect = (loc: AutocompleteLocality) => {
    onChange(loc.label, loc.zone);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="block text-xs font-semibold text-[#172B43]">
          {label}
        </label>
        {matchedZone ? (
          <span className="text-[11px] font-medium text-[#12A89D] truncate">{matchedZone}</span>
        ) : null}
      </div>
      <div className="relative">
        <MapPin className={`w-4 h-4 ${iconColorClass} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`} />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          onFocus={() => {
            setOpen(true);
            fetchSuggestions(value);
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal, undefined);
            setOpen(true);
            fetchSuggestions(nextVal);
          }}
          onKeyDown={(e) => {
            if (!open || suggestions.length === 0) {
              if (e.key === 'Escape') setOpen(false);
              return;
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % suggestions.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && activeIndex >= 0) {
              e.preventDefault();
              handleSelect(suggestions[activeIndex]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className="w-full h-11 pl-9 pr-3 rounded-md border border-slate-200 bg-[#F6F2E9]/40 text-sm text-[#172B43] placeholder:text-[#68778A]/80 focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
        />
      </div>

      {open && (suggestions.length > 0 || loading) ? (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#14243A]/15 rounded-lg shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100"
        >
          {loading && suggestions.length === 0 ? (
            <li className="px-3.5 py-2.5 text-xs text-[#68778A]">Searching Hyderabad areas...</li>
          ) : (
            suggestions.map((loc, idx) => (
              <li key={loc.id} role="option" aria-selected={idx === activeIndex}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(loc);
                  }}
                  className={`w-full px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    idx === activeIndex ? 'bg-[#F6F2E9]' : 'hover:bg-[#F6F2E9]/70'
                  }`}
                >
                  <span className="text-xs font-medium text-[#14243A] truncate">{loc.label}</span>
                  <span className="text-[11px] text-[#12A89D] shrink-0">{loc.zone}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

export function LuxuryHyderabadZoneExplorer({
  selectedZone,
  onSelectZone,
  onBookZone,
}: {
  selectedZone: string;
  onSelectZone: (zoneName: string) => void;
  onBookZone: (zoneName: string) => void;
}) {
  const activeDetail =
    HYDERABAD_ZONE_DETAILS.find((z) => z.name === selectedZone) ?? HYDERABAD_ZONE_DETAILS[0];

  return (
    <section
      id="service-areas"
      className="bg-[#F6F2E9] py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10"
    >
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-xl space-y-3">
            <div className="flex items-center gap-3">
              <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
              >
                Hyderabad Launch Coverage
              </p>
            </div>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A] leading-tight"
            >
              Nine Key Corridors Across Hyderabad &amp; Secunderabad.
            </h2>
          </div>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm text-[#68778A] max-w-sm leading-relaxed"
          >
            Select any zone to view typical arrival estimates and package demand. Live driver assignment is confirmed inside your booking portal.
          </p>
        </div>

        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {HYDERABAD_ZONE_DETAILS.map((zone) => {
              const active = zone.name === activeDetail.name;
              return (
                <button
                  key={zone.name}
                  type="button"
                  onClick={() => onSelectZone(zone.name)}
                  className={`px-4 py-3.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                    active
                      ? 'bg-[#14243A] text-white border-[#14243A] shadow-md'
                      : 'bg-white text-[#172B43] border-[#14243A]/10 hover:border-[#C5A46D]/70'
                  }`}
                >
                  <span className="text-sm font-semibold leading-snug">{zone.name}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      active ? 'text-[#C5A46D]' : 'text-[#68778A]'
                    }`}
                  >
                    {zone.typicalEta}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            key={activeDetail.name}
            className="lg:col-span-5 bg-white border border-[#14243A]/10 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6 animate-panel-enter"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#14243A]/10 pb-4">
                <div>
                  <p className="text-xs font-medium tracking-wider text-[#C5A46D] uppercase">
                    Active Zone
                  </p>
                  <h3
                    style={{ fontFamily: 'var(--font-editorial)' }}
                    className="text-2xl sm:text-3xl font-medium text-[#14243A] mt-1"
                  >
                    {activeDetail.name}
                  </h3>
                </div>
                <MapPin className="w-5 h-5 text-[#12A89D] shrink-0 mt-1" />
              </div>

              <div className="space-y-2 text-sm text-[#68778A]">
                <p className="font-medium text-[#172B43]">{activeDetail.corridor}</p>
                <p className="leading-relaxed">{activeDetail.coverageNotes}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <p className="text-[#68778A]">Typical arrival window</p>
                  <p className="font-semibold text-[#14243A] tabular-nums mt-0.5">
                    {activeDetail.typicalEta}
                  </p>
                </div>
                <div>
                  <p className="text-[#68778A]">Popular packages</p>
                  <p className="font-semibold text-[#14243A] mt-0.5">
                    {activeDetail.popularPackages}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onBookZone(activeDetail.name)}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-6 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Plan Journey from {activeDetail.name}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

const FARE_PACKAGES: {
  id: BookingCategory;
  label: string;
  defaultHours: number;
  minHours: number;
  maxHours: number;
  note: string;
}[] = [
  { id: 'hourly', label: 'Hourly', defaultHours: 2, minHours: 1, maxHours: 12, note: 'City errands, clinic visits, dining' },
  { id: 'one_way', label: 'One-Way Drop', defaultHours: 2, minHours: 2, maxHours: 8, note: 'RGIA Airport or single-direction drop' },
  { id: 'round_trip', label: 'Round Trip', defaultHours: 4, minHours: 3, maxHours: 12, note: 'Wait-and-drive return trips' },
  { id: 'half_day', label: 'Half-Day (4h)', defaultHours: 4, minHours: 4, maxHours: 8, note: '4-hour block with reduced extra-hour rate' },
  { id: 'full_day', label: 'Full-Day (8h)', defaultHours: 8, minHours: 8, maxHours: 14, note: 'Full-day meetings & multi-stop schedule' },
  { id: 'scheduled', label: 'Scheduled', defaultHours: 3, minHours: 1, maxHours: 12, note: 'Early flights & pre-booked slots' },
];

const VEHICLE_CLASSES: { id: VehicleType; label: string }[] = [
  { id: 'hatchback', label: 'Hatchback' },
  { id: 'sedan', label: 'Sedan' },
  { id: 'suv', label: 'SUV / MPV' },
  { id: 'luxury', label: 'Luxury' },
];

export function LuxuryFareEstimator({
  selectedZone,
  onApplyEstimate,
}: {
  selectedZone: string;
  onApplyEstimate: (payload: {
    bookingType: BookingCategory;
    durationHours: number;
    pickupTime: string;
    zone: string;
  }) => void;
}) {
  const [bookingType, setBookingType] = useState<BookingCategory>('hourly');
  const [durationHours, setDurationHours] = useState<number>(3);
  const [vehicleType, setVehicleType] = useState<VehicleType>('sedan');
  const [transmission, setTransmission] = useState<TransmissionType>('automatic');
  const [isNightSlot, setIsNightSlot] = useState(false);
  const [liveRules, setLiveRules] = useState<Record<string, PricingRuleShape>>({});

  useEffect(() => {
    let active = true;
    fetch('/api/config/launch-market')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { pricingRules?: (PricingRuleShape & { bookingType?: string })[] } | null) => {
        if (!active || !Array.isArray(json?.pricingRules)) return;
        const map: Record<string, PricingRuleShape> = {};
        for (const r of json.pricingRules) {
          if (r && r.bookingType) map[r.bookingType] = r;
        }
        setLiveRules(map);
      })
      .catch(() => {
        // default rules already imported
      });
    return () => {
      active = false;
    };
  }, []);

  const activePackage = FARE_PACKAGES.find((p) => p.id === bookingType) ?? FARE_PACKAGES[0];
  const rule = {
    ...DEFAULT_HYDERABAD_PRICING_RULES[bookingType],
    ...(liveRules[bookingType] ?? {}),
  };

  const estimate = useMemo(
    () =>
      calculateFareEstimate({
        bookingType,
        durationHours,
        pickupHour24: isNightSlot ? 23 : 10,
        pickupZone: selectedZone,
        ruleOverride: liveRules[bookingType],
      }),
    [bookingType, durationHours, isNightSlot, selectedZone, liveRules],
  );

  return (
    <section
      id="fare-estimator"
      className="bg-white py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10"
    >
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-xl space-y-3">
            <div className="flex items-center gap-3">
              <span className="h-px w-10 bg-[#C5A46D]" aria-hidden="true" />
              <p
                style={{ fontFamily: 'var(--font-manrope)' }}
                className="text-xs font-medium tracking-[0.18em] text-[#C5A46D] uppercase"
              >
                Transparent INR Pricing
              </p>
            </div>
            <h2
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-3xl sm:text-4xl font-medium text-[#14243A] leading-tight"
            >
              Interactive Fare Estimator.
            </h2>
          </div>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm text-[#68778A] max-w-sm leading-relaxed"
          >
            Preview exact Hyderabad base fares, extra-hour extensions, night window charges, and GST using our live pricing engine.
          </p>
        </div>

        <div
          style={{ fontFamily: 'var(--font-manrope)' }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Controls */}
          <div className="lg:col-span-7 bg-[#F6F2E9]/55 border border-[#14243A]/10 rounded-xl p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#172B43] mb-2.5">1. Select Package</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FARE_PACKAGES.map((pkg) => {
                  const active = bookingType === pkg.id;
                  const pkgBase =
                    liveRules[pkg.id]?.baseFareInr ??
                    DEFAULT_HYDERABAD_PRICING_RULES[pkg.id].baseFareInr;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => {
                        setBookingType(pkg.id);
                        setDurationHours(pkg.defaultHours);
                      }}
                      className={`min-h-[52px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#14243A] text-white border-[#14243A]'
                          : 'bg-white text-[#172B43] border-[#14243A]/10 hover:border-[#C5A46D]'
                      }`}
                    >
                      <span className="block text-xs font-semibold whitespace-nowrap">{pkg.label}</span>
                      <span
                        className={`block text-[11px] tabular-nums mt-0.5 ${
                          active ? 'text-[#C5A46D]' : 'text-[#68778A]'
                        }`}
                      >
                        From ₹{pkgBase}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#68778A] mt-2">{activePackage.note}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <p className="text-xs font-semibold text-[#172B43] mb-2">2. Your Vehicle Class</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {VEHICLE_CLASSES.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setVehicleType(cls.id)}
                      className={`h-10 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        vehicleType === cls.id
                          ? 'bg-[#12A89D] text-white border-[#12A89D]'
                          : 'bg-white text-[#172B43] border-[#14243A]/10 hover:border-[#C5A46D]'
                      }`}
                    >
                      {cls.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#172B43] mb-2">3. Gearbox &amp; Window</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['automatic', 'manual'] as const).map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => setTransmission(tr)}
                      className={`h-10 px-2.5 rounded-lg border text-xs font-medium capitalize transition-colors cursor-pointer ${
                        transmission === tr
                          ? 'bg-[#12A89D] text-white border-[#12A89D]'
                          : 'bg-white text-[#172B43] border-[#14243A]/10 hover:border-[#C5A46D]'
                      }`}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setIsNightSlot(false)}
                    className={`h-9 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      !isNightSlot
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-[#68778A] border-[#14243A]/10'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNightSlot(true)}
                    className={`h-9 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      isNightSlot
                        ? 'bg-[#14243A] text-white border-[#14243A]'
                        : 'bg-white text-[#68778A] border-[#14243A]/10'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    Night
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-[#172B43] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#12A89D]" />
                  4. Duty Duration
                </span>
                <span className="font-bold text-[#14243A] tabular-nums text-sm">
                  {durationHours} {durationHours === 1 ? 'hour' : 'hours'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease duration"
                  onClick={() =>
                    setDurationHours((prev) => Math.max(activePackage.minHours, prev - 1))
                  }
                  disabled={durationHours <= activePackage.minHours}
                  className="w-10 h-10 rounded-lg border border-[#14243A]/15 bg-white text-sm font-bold disabled:opacity-40 cursor-pointer shrink-0"
                >
                  -
                </button>
                <input
                  type="range"
                  aria-label="Duty duration in hours"
                  min={activePackage.minHours}
                  max={activePackage.maxHours}
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="w-full accent-[#12A89D] cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Increase duration"
                  onClick={() =>
                    setDurationHours((prev) => Math.min(activePackage.maxHours, prev + 1))
                  }
                  disabled={durationHours >= activePackage.maxHours}
                  className="w-10 h-10 rounded-lg border border-[#14243A]/15 bg-white text-sm font-bold disabled:opacity-40 cursor-pointer shrink-0"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-5 bg-[#14243A] text-white rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-4">
                <div>
                  <p className="text-xs text-[#C5A46D] font-medium">
                    {rule.label} · {durationHours}h · {selectedZone}
                  </p>
                  <p
                    key={`${estimate.totalEstimatedFareInr}-${bookingType}-${durationHours}-${isNightSlot}`}
                    className="text-4xl font-semibold tabular-nums mt-1.5 animate-panel-enter"
                    style={{ fontFamily: 'var(--font-editorial)' }}
                  >
                    ₹{estimate.totalEstimatedFareInr}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">
                    Estimated total incl. {rule.gstPercent}% GST · {transmission} {vehicleType}
                  </p>
                </div>
                <Car className="w-6 h-6 text-[#C5A46D] shrink-0" />
              </div>

              <dl className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between text-slate-200">
                  <dt>Base package ({rule.includedHours}h included)</dt>
                  <dd className="font-semibold tabular-nums">₹{estimate.baseFareInr}</dd>
                </div>
                <div className="flex justify-between text-slate-200">
                  <dt>
                    Extra hours ({Math.max(0, durationHours - rule.includedHours)}h × ₹{rule.hourlyRateInr})
                  </dt>
                  <dd className="font-semibold tabular-nums">₹{estimate.extraHoursChargeInr}</dd>
                </div>
                <div className="flex justify-between text-slate-200">
                  <dt>Night surcharge (10PM–6AM)</dt>
                  <dd className="font-semibold tabular-nums">₹{estimate.nightSurchargeInr}</dd>
                </div>
                {(estimate.surgeSurchargeInr ?? 0) > 0 ? (
                  <div className="flex justify-between text-[#E8D2A4]">
                    <dt>
                      Peak / Zone Surge ({estimate.surgeMultiplier?.toFixed(2)}×
                      {estimate.surgeZoneLabel ? ` · ${estimate.surgeZoneLabel}` : ''})
                    </dt>
                    <dd className="font-semibold tabular-nums">₹{estimate.surgeSurchargeInr}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between text-slate-200">
                  <dt>Platform fee ({rule.platformFeePercent}%)</dt>
                  <dd className="font-semibold tabular-nums">₹{estimate.platformFeeInr}</dd>
                </div>
                <div className="flex justify-between text-slate-200">
                  <dt>GST ({rule.gstPercent}%)</dt>
                  <dd className="font-semibold tabular-nums">₹{estimate.gstInr}</dd>
                </div>
              </dl>

              <div className="p-3.5 rounded-lg bg-white/8 border border-white/10 text-xs text-slate-200 flex items-center justify-between">
                <span>Estimated driver net payout</span>
                <span className="font-semibold text-[#5EEAD4] tabular-nums">
                  ₹{estimate.driverEstimatedEarningsInr}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  onApplyEstimate({
                    bookingType,
                    durationHours,
                    pickupTime: isNightSlot ? '22:30' : '10:00',
                    zone: selectedZone,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 h-11 px-6 rounded-md bg-[#12A89D] hover:bg-[#0E8B82] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Use This Estimate in Booking Form</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-slate-300 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
                <span>Final fare confirmed inside your booking portal</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
