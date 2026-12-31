import React, { useMemo, useState } from 'react';
import { ArrowRight, Car, Clock, Moon, ShieldCheck, Sun } from 'lucide-react';
import {
  calculateFareEstimate,
  DEFAULT_HYDERABAD_PRICING_RULES,
} from '../../../server/services/pricingEngine';
import type { BookingCategory, TransmissionType, VehicleType } from '../../types/domain';
import { Button, Card } from '../ui/Primitives';

const PACKAGE_OPTIONS: {
  id: BookingCategory;
  label: string;
  defaultHours: number;
  minHours: number;
  maxHours: number;
  note: string;
}[] = [
  {
    id: 'hourly',
    label: 'Hourly',
    defaultHours: 2,
    minHours: 1,
    maxHours: 12,
    note: 'Errands, clinic visits, dining',
  },
  {
    id: 'one_way',
    label: 'One-Way Drop',
    defaultHours: 2,
    minHours: 2,
    maxHours: 8,
    note: 'RGIA Airport or single-direction drop',
  },
  {
    id: 'round_trip',
    label: 'Round Trip',
    defaultHours: 4,
    minHours: 3,
    maxHours: 12,
    note: 'Wait-and-drive business or family visits',
  },
  {
    id: 'half_day',
    label: 'Half-Day (4h)',
    defaultHours: 4,
    minHours: 4,
    maxHours: 8,
    note: '4-hour block with lower extra-hour rate',
  },
  {
    id: 'full_day',
    label: 'Full-Day (8h)',
    defaultHours: 8,
    minHours: 8,
    maxHours: 14,
    note: 'Full-day work & multi-stop schedule',
  },
  {
    id: 'scheduled',
    label: 'Scheduled',
    defaultHours: 3,
    minHours: 1,
    maxHours: 12,
    note: 'Early morning flights & advance slots',
  },
];

const VEHICLE_CLASSES: { id: VehicleType; label: string }[] = [
  { id: 'hatchback', label: 'Hatchback' },
  { id: 'sedan', label: 'Sedan' },
  { id: 'suv', label: 'SUV / MPV' },
  { id: 'luxury', label: 'Luxury' },
];

export function InteractiveFareEstimator({
  selectedZone,
  vehicleType,
  onVehicleTypeChange,
  onBookEstimate,
}: {
  selectedZone: string;
  vehicleType: VehicleType;
  onVehicleTypeChange: (v: VehicleType) => void;
  onBookEstimate: (summary: string) => void;
}) {
  const [bookingType, setBookingType] = useState<BookingCategory>('hourly');
  const [durationHours, setDurationHours] = useState<number>(3);
  const [transmission, setTransmission] = useState<TransmissionType>('automatic');
  const [isNightSlot, setIsNightSlot] = useState<boolean>(false);

  const activePackage =
    PACKAGE_OPTIONS.find((p) => p.id === bookingType) ?? PACKAGE_OPTIONS[0];
  const rule = DEFAULT_HYDERABAD_PRICING_RULES[bookingType];

  const estimate = useMemo(
    () =>
      calculateFareEstimate({
        bookingType,
        durationHours,
        pickupHour24: isNightSlot ? 23 : 10,
        pickupZone: selectedZone,
      }),
    [bookingType, durationHours, isNightSlot, selectedZone],
  );

  const handlePackageSelect = (pkg: (typeof PACKAGE_OPTIONS)[number]) => {
    setBookingType(pkg.id);
    setDurationHours(pkg.defaultHours);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Interactive Trip Configurator */}
      <Card className="lg:col-span-7 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#14243A]">
              Live Hyderabad Fare Calculator
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Zone: <span className="font-medium text-slate-800">{selectedZone}</span> · Adjust package, car & hours to preview exact INR pricing
            </p>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              (estimate.surgeMultiplier ?? 1) > 1 ? 'text-[#B57A16]' : 'text-[#12A89D]'
            }`}
          >
            {(estimate.surgeMultiplier ?? 1) > 1
              ? `Dynamic Demand ${estimate.surgeMultiplier?.toFixed(2)}×`
              : 'Standard Rate (1.00×)'}
          </span>
        </div>

        {/* Package Segmented Grid */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-2">
            1. Select Trip Package
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PACKAGE_OPTIONS.map((pkg) => {
              const active = bookingType === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handlePackageSelect(pkg)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#14243A] text-white border-[#14243A] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-xs font-semibold whitespace-nowrap">
                    {pkg.label}
                  </span>
                  <span
                    className={`block text-[11px] tabular-nums mt-0.5 ${
                      active ? 'text-teal-200' : 'text-slate-500'
                    }`}
                  >
                    From ₹{DEFAULT_HYDERABAD_PRICING_RULES[pkg.id].baseFareInr}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2">{activePackage.note}</p>
        </div>

        {/* Car Class & Transmission */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              2. Your Car Category
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {VEHICLE_CLASSES.map((cls) => {
                const active = vehicleType === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onVehicleTypeChange(cls.id)}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#12A89D] text-white border-[#12A89D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cls.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              3. Gearbox & Pickup Window
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['automatic', 'manual'] as const).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setTransmission(tr)}
                  className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    transmission === tr
                      ? 'bg-[#12A89D] text-white border-[#12A89D]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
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
                className={`min-h-[38px] px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  !isNightSlot
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Day (6AM–10PM)
              </button>
              <button
                type="button"
                onClick={() => setIsNightSlot(true)}
                className={`min-h-[38px] px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  isNightSlot
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Night (10PM–6AM)
              </button>
            </div>
          </div>
        </div>

        {/* Duration Slider & Stepper */}
        <div className="pt-1">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#12A89D]" />
              4. Planned Duty Duration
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
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold disabled:opacity-40 cursor-pointer shrink-0"
            >
              -
            </button>
            <input
              type="range"
              aria-label="Planned duty duration in hours"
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
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold disabled:opacity-40 cursor-pointer shrink-0"
            >
              +
            </button>
          </div>
        </div>
      </Card>

      {/* Right Animated Fare Breakdown Card */}
      <Card className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between bg-[#14243A] text-white border-[#14243A]">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-4">
            <div>
              <p className="text-xs text-teal-300 font-medium">
                {rule.label} · {durationHours}h · {transmission} {vehicleType}
              </p>
              <p
                key={`${estimate.totalEstimatedFareInr}-${bookingType}-${durationHours}-${isNightSlot}`}
                className="text-3xl sm:text-4xl font-bold font-display tabular-nums mt-1.5 animate-panel-enter"
              >
                ₹{estimate.totalEstimatedFareInr}
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Estimated total incl. {rule.gstPercent}% GST & safety cover
              </p>
            </div>
            <Car className="w-6 h-6 text-teal-300 shrink-0" />
          </div>

          <dl className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-slate-200">
              <dt>Base package ({rule.includedHours}h included)</dt>
              <dd className="font-semibold tabular-nums">₹{estimate.baseFareInr}</dd>
            </div>
            <div className="flex items-center justify-between text-slate-200">
              <dt>
                Additional hours ({Math.max(0, durationHours - rule.includedHours)}h × ₹
                {rule.hourlyRateInr})
              </dt>
              <dd className="font-semibold tabular-nums">₹{estimate.extraHoursChargeInr}</dd>
            </div>
            <div className="flex items-center justify-between text-slate-200">
              <dt>Night window surcharge (10PM–6AM)</dt>
              <dd className="font-semibold tabular-nums">
                {estimate.nightSurchargeInr > 0 ? `₹${estimate.nightSurchargeInr}` : '₹0'}
              </dd>
            </div>
            {(estimate.surgeSurchargeInr ?? 0) > 0 ? (
              <div className="flex items-center justify-between text-[#E8D2A4]">
                <dt>
                  Peak / Zone Surge ({estimate.surgeMultiplier?.toFixed(2)}×
                  {estimate.surgeZoneLabel ? ` · ${estimate.surgeZoneLabel}` : ''})
                </dt>
                <dd className="font-semibold tabular-nums">₹{estimate.surgeSurchargeInr}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-slate-200">
              <dt>Platform dispatch & safety fee ({rule.platformFeePercent}%)</dt>
              <dd className="font-semibold tabular-nums">₹{estimate.platformFeeInr}</dd>
            </div>
            <div className="flex items-center justify-between text-slate-200">
              <dt>GST ({rule.gstPercent}%)</dt>
              <dd className="font-semibold tabular-nums">₹{estimate.gstInr}</dd>
            </div>
          </dl>

          <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-slate-200 space-y-1.5">
            <p className="font-semibold text-white flex items-center justify-between">
              <span>Chauffeur Partner Payout</span>
              <span className="text-teal-300 tabular-nums">
                ₹{estimate.driverEstimatedEarningsInr} net
              </span>
            </p>
            <p className="text-slate-300 leading-relaxed">{estimate.cancellationPolicyNote}</p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/15 space-y-2.5">
          <Button
            variant="accent"
            size="lg"
            className="w-full"
            onClick={() =>
              onBookEstimate(
                `${rule.label} (${durationHours}h) in ${selectedZone} · Est. ₹${estimate.totalEstimatedFareInr}`,
              )
            }
          >
            Book This {rule.label} · ₹{estimate.totalEstimatedFareInr}
            <ArrowRight className="w-4 h-4" />
          </Button>
          <p className="text-[11px] text-slate-300 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span>Matched only with KYC-verified {transmission} specialists</span>
          </p>
        </div>
      </Card>
    </div>
  );
}
