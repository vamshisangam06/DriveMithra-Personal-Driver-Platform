import React, { useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Car, CheckCircle2, Gauge, ShieldCheck } from 'lucide-react';
import type { VehicleType } from '../../types/domain';
import { Button, Card } from '../ui/Primitives';

interface ServiceTierSpec {
  id: VehicleType;
  shortLabel: string;
  title: string;
  models: string;
  startingRate: string;
  recommendedPackage: string;
  highlights: string[];
  driverStandard: string;
}

const SERVICE_TIERS: ServiceTierSpec[] = [
  {
    id: 'hatchback',
    shortLabel: 'Hatchback',
    title: 'Hatchbacks & Compact City Cars',
    models: 'Swift · i20 · Baleno · Tiago EV',
    startingRate: 'From ₹249',
    recommendedPackage: 'Hourly (2–4 hrs)',
    highlights: [
      'Agile city traffic & tight parking mastery',
      'Ideal for clinic visits, errands & school drops',
      'Manual & AMT gearbox certified chauffeurs',
    ],
    driverStandard: 'Min. 2+ yrs Hyderabad city driving & clean traffic record',
  },
  {
    id: 'sedan',
    shortLabel: 'Sedan',
    title: 'Executive Sedans',
    models: 'Honda City · Verna · Ciaz · Camry',
    startingRate: 'From ₹349',
    recommendedPackage: 'Half-Day / One-Way',
    highlights: [
      'Smooth acceleration for work calls in the back seat',
      'Airport ORR runs & client meeting itineraries',
      'Automatic CVT / DCT & manual transmission experts',
    ],
    driverStandard: 'Min. 4+ yrs executive chauffeur etiquette & English/Telugu/Hindi',
  },
  {
    id: 'suv',
    shortLabel: 'SUV',
    title: 'SUVs & Family MPVs',
    models: 'Innova Hycross · XUV700 · Creta · Safari',
    startingRate: 'From ₹549',
    recommendedPackage: 'Half-Day / Full-Day',
    highlights: [
      'Long-wheelbase handling & multi-stop family outings',
      'Highway endurance for Shamshabad & weekend drives',
      'Dedicated luggage & senior-passenger assistance',
    ],
    driverStandard: 'Min. 5+ yrs SUV & highway experience + 4-document KYC',
  },
  {
    id: 'luxury',
    shortLabel: 'Luxury',
    title: 'Luxury & Electric Fleet',
    models: 'BMW · Mercedes-Benz · Audi · BYD · Volvo',
    startingRate: 'From ₹999',
    recommendedPackage: 'Full-Day / Scheduled',
    highlights: [
      'Trained on ADAS, regenerative braking & keyless systems',
      'White-glove uniformed chauffeur presentation',
      'Strict zero-phone-distraction & cabin privacy protocol',
    ],
    driverStandard: 'Top-rated 4.9★ senior chauffeurs with police clearance',
  },
];

export function InteractiveServiceShowcase({
  selectedVehicle,
  onSelectVehicleForEstimate,
}: {
  selectedVehicle: VehicleType;
  onSelectVehicleForEstimate: (vehicle: VehicleType) => void;
}) {
  const [activeId, setActiveId] = useState<VehicleType>(selectedVehicle);

  useEffect(() => {
    setActiveId(selectedVehicle);
  }, [selectedVehicle]);

  const activeSpec = SERVICE_TIERS.find((t) => t.id === activeId) ?? SERVICE_TIERS[1];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {SERVICE_TIERS.map((tier) => {
          const active = tier.id === activeSpec.id;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => setActiveId(tier.id)}
              className={`text-left p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                active
                  ? 'bg-[#14243A] text-white border-[#14243A] shadow-md -translate-y-0.5'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:-translate-y-0.5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Car className={`w-5 h-5 ${active ? 'text-teal-300' : 'text-[#12A89D]'}`} />
                <span
                  className={`text-xs font-bold tabular-nums ${
                    active ? 'text-teal-300' : 'text-[#12A89D]'
                  }`}
                >
                  {tier.startingRate}
                </span>
              </div>
              <p className="text-sm font-bold mt-3">{tier.title}</p>
              <p
                className={`text-xs mt-1 truncate ${
                  active ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {tier.models}
              </p>
            </button>
          );
        })}
      </div>

      {/* Animated Detail Panel */}
      <Card
        key={activeSpec.id}
        className="p-5 sm:p-6 bg-white animate-panel-enter"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#12A89D]">{activeSpec.recommendedPackage}</span>
              <span aria-hidden="true">·</span>
              <span>{activeSpec.models}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-[#14243A]">{activeSpec.title}</h3>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 pt-1">
              {activeSpec.highlights.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <BadgeCheck className="w-4 h-4 text-[#12A89D] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#14243A]">Chauffeur Qualification</p>
                <p className="mt-0.5 leading-relaxed">{activeSpec.driverStandard}</p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#12A89D]" />
                Manual & Automatic matched
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#14243A]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#12A89D]" />
                KYC Checked
              </span>
            </div>
            <Button
              size="md"
              className="w-full"
              onClick={() => onSelectVehicleForEstimate(activeSpec.id)}
            >
              Estimate {activeSpec.shortLabel} Fare
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
