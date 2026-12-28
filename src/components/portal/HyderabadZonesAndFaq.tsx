import React, { useState } from 'react';
import { ArrowRight, ChevronDown, MapPin } from 'lucide-react';
import { Button, Card } from '../ui/Primitives';

export interface ZoneDetail {
  name: string;
  corridor: string;
  typicalEta: string;
  popularPackages: string;
  coverageNotes: string;
}

export const HYDERABAD_ZONE_DETAILS: ZoneDetail[] = [
  {
    name: 'Banjara Hills',
    corridor: 'Central Luxury & Medical Hub',
    typicalEta: '10–15 mins',
    popularPackages: 'Hourly · Half-Day · Evening Dining',
    coverageNotes: 'Automatic & luxury sedan specialists stationed along Road No. 1–14.',
  },
  {
    name: 'Jubilee Hills',
    corridor: 'Film Nagar & Residential West',
    typicalEta: '10–15 mins',
    popularPackages: 'Full-Day · Evening Return · Events',
    coverageNotes: 'High coverage of SUV & luxury car certified chauffeurs.',
  },
  {
    name: 'HITEC City',
    corridor: 'Cyberabad Tech Corridor',
    typicalEta: '8–14 mins',
    popularPackages: 'Office Commute · One-Way · Scheduled',
    coverageNotes: 'Peak morning & late-evening corporate shift drivers ready.',
  },
  {
    name: 'Gachibowli',
    corridor: 'Financial District & ORR',
    typicalEta: '10–16 mins',
    popularPackages: 'Airport ORR · Full-Day · Outstation',
    coverageNotes: 'Fast Outer Ring Road connectivity toward Shamshabad & Kokapet.',
  },
  {
    name: 'Madhapur',
    corridor: 'Durgam Cheruvu & Inorbit Zone',
    typicalEta: '8–14 mins',
    popularPackages: 'Hourly · Round Trip · Late-Night Safe Drop',
    coverageNotes: 'Ideal for evening dining, shopping errands, and tech park pickups.',
  },
  {
    name: 'Kondapur',
    corridor: 'Botanical Garden & Miyapur Link',
    typicalEta: '12–18 mins',
    popularPackages: 'Half-Day · Family Errands · Full-Day',
    coverageNotes: 'Manual & automatic hatchback/SUV drivers available across gated communities.',
  },
  {
    name: 'Secunderabad',
    corridor: 'Cantonment & Paradise Hub',
    typicalEta: '12–18 mins',
    popularPackages: 'Railway Drops · Half-Day · Outstation',
    coverageNotes: 'Experienced highway & city chauffeurs serving Trimulgherry to Tarnaka.',
  },
  {
    name: 'Begumpet',
    corridor: 'Somajiguda & Panjagutta Core',
    typicalEta: '10–16 mins',
    popularPackages: 'Business Meetings · Round Trip · Hourly',
    coverageNotes: 'Central dispatch bridge between Secunderabad and Banjara Hills.',
  },
  {
    name: 'Shamshabad Airport',
    corridor: 'RGIA Terminal & Airport Expressway',
    typicalEta: '15–22 mins',
    popularPackages: 'Scheduled Advance · One-Way Drop',
    coverageNotes: 'Pre-scheduled early morning flight pickups & family car return drives.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'What happens if my trip runs longer than the booked package?',
    answer:
      'DriveMithra meters extra duty time transparently using the hourly extension rate for your chosen package (₹129–₹159/hr), calculated from the driver’s OTP-verified start and completion timestamps—no hidden surge.',
  },
  {
    question: 'Can chauffeurs drive automatic, luxury, and electric vehicles?',
    answer:
      'Yes. Every chauffeur declares and verifies manual and/or automatic gearbox capabilities during onboarding. You can filter and choose specialists matched to hatchbacks, sedans, SUVs, luxury cars, and EVs.',
  },
  {
    question: 'How are drivers verified before they appear on DriveMithra?',
    answer:
      'Drivers submit Driving Licence, Aadhaar, PAN, and Police Clearance documents. Hyderabad Operations audits every file before enabling Online duty status.',
  },
  {
    question: 'How do monthly commuter plans or corporate bookings work?',
    answer:
      'Dedicated recurring commuter slots and B2B fleet bookings can be coordinated with our Hyderabad Operations team after sign-in—and you can immediately save favourite chauffeurs into your personal Driver Circle for priority repeat bookings.',
  },
];

export function HyderabadZonesExplorer({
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
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#14243A]">
          Explore Active Hyderabad Zones
        </h3>
        <span className="text-xs font-medium text-[#12A89D] tabular-nums">
          9 Zones Live
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {HYDERABAD_ZONE_DETAILS.map((zone) => {
          const active = zone.name === activeDetail.name;
          return (
            <button
              key={zone.name}
              type="button"
              onClick={() => onSelectZone(zone.name)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#14243A] text-white border-[#14243A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {zone.name}
            </button>
          );
        })}
      </div>

      <div
        key={activeDetail.name}
        className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 animate-panel-enter"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-[#14243A] inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#12A89D]" />
            <span>{activeDetail.name}</span>
          </p>
          <span className="text-xs font-medium text-[#12A89D] tabular-nums">
            Typical arrival {activeDetail.typicalEta}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          {activeDetail.corridor} · {activeDetail.popularPackages}
        </p>
        <p className="text-xs text-slate-700 leading-relaxed">{activeDetail.coverageNotes}</p>
        <div className="pt-1">
          <Button size="sm" variant="secondary" onClick={() => onBookZone(activeDetail.name)}>
            Book Driver in {activeDetail.name}
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function PortalFaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number>(0);

  return (
    <div className="space-y-2.5">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={item.question}
            className="border border-slate-200 rounded-2xl bg-white overflow-hidden transition-colors"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIdx(isOpen ? -1 : idx)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-[#14243A]">{item.question}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isOpen ? (
              <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3 animate-panel-enter">
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
