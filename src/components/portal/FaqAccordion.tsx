import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export type FaqCategory = 'all' | 'customer' | 'driver';

export interface FaqItem {
  id: string;
  category: 'customer' | 'driver';
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'cust-book',
    category: 'customer',
    question: 'How do I book a personal driver for my own car in Hyderabad?',
    answer:
      'Sign in to your Customer Portal, pick a car from your garage, enter your Hyderabad pickup locality and time slot, review the live INR fare estimate, and confirm to dispatch nearby verified chauffeurs.',
  },
  {
    id: 'cust-surge',
    category: 'customer',
    question: 'How does dynamic surge pricing work in peak hours or HITEC City and Gachibowli?',
    answer:
      'During high-traffic windows (8–11 AM and 5–9 PM on weekdays, or 6–10 PM on weekends) and high-demand corridors like HITEC City, Gachibowli, and Shamshabad Airport, a transparent capped demand multiplier (up to 1.60×) is shown upfront in your fare summary before you confirm.',
  },
  {
    id: 'cust-safety',
    category: 'customer',
    question: 'How is vehicle handover and trip safety verified?',
    answer:
      'Every booking includes a private 4-digit Start OTP, an optional vehicle walkaround checklist, time-limited family live tracking links, privacy-safe masked quick messages, and one-tap SOS alerts linked to DriveMithra Operations.',
  },
  {
    id: 'cust-invoices',
    category: 'customer',
    question: 'Can I download past trip summaries, invoices, and GST receipts?',
    answer:
      'Yes. Inside My Trips you can open individual booking receipts and export your complete past trip summaries and invoice ledger as a CSV file anytime for personal or corporate expense claims.',
  },
  {
    id: 'cust-cancel',
    category: 'customer',
    question: 'What are the cancellation and refund rules?',
    answer:
      'Cancellations are free before a chauffeur is dispatched. Once a driver is en route, the applicable fee is previewed clearly before you confirm. Eligible Razorpay refunds are tracked right inside your Customer Portal.',
  },
  {
    id: 'drv-onboard',
    category: 'driver',
    question: 'How do I join DriveMithra as a verified chauffeur partner?',
    answer:
      'Select Become a Driver, complete the two-step partner application with your experience, languages, service zones, and transmission capabilities (Manual/Automatic), and upload your KYC documents privately for review.',
  },
  {
    id: 'drv-docs',
    category: 'driver',
    question: 'Which documents are required for driver verification and compliance?',
    answer:
      'You need a valid Driving Licence, Aadhaar Card, PAN Card, Police Clearance Certificate, and a clear Profile Photo. The Partner Portal tracks document expiry dates and alerts you 30 days before renewal is due.',
  },
  {
    id: 'drv-earnings',
    category: 'driver',
    question: 'How do driver earnings, peak-hour surge payouts, and withdrawals work?',
    answer:
      'Peak-hour and high-demand zone surcharges increase the ride subtotal, so your net earnings rise automatically on busy slots after the published platform commission. Available balances can be withdrawn via UPI or bank transfer.',
  },
  {
    id: 'drv-schedule',
    category: 'driver',
    question: 'Can I choose my own working zones and availability hours?',
    answer:
      'Yes. Once verified, you control your Online/Offline duty status directly from the Driver Partner Portal and receive dispatch offers prioritized for your selected Hyderabad zones and gearbox skills.',
  },
  {
    id: 'drv-scorecard',
    category: 'driver',
    question: 'How is the chauffeur quality scorecard calculated?',
    answer:
      'Your Reliability Tier uses transparent metrics visible on your dashboard: offer acceptance rate, trip completion rate, customer rating, and active KYC compliance status—with no hidden penalties.',
  },
];

const CATEGORY_TABS: Array<{ id: FaqCategory; label: string }> = [
  { id: 'all', label: 'All Questions' },
  { id: 'customer', label: 'For Customers' },
  { id: 'driver', label: 'For Drivers' },
];

export function FaqAccordion({ defaultCategory = 'all' }: { defaultCategory?: FaqCategory }) {
  const [category, setCategory] = useState<FaqCategory>(defaultCategory);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <section
      id="faqs"
      className="bg-white py-20 sm:py-28 px-5 sm:px-8 border-t border-[#14243A]/10"
    >
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-2.5">
          <div className="flex items-center justify-center gap-3">
            <span className="h-px w-8 bg-[#C5A46D]" aria-hidden="true" />
            <span
              style={{ fontFamily: 'var(--font-manrope)' }}
              className="text-xs font-medium tracking-[0.16em] text-[#C5A46D] uppercase"
            >
              Help & Answers
            </span>
            <span className="h-px w-8 bg-[#C5A46D]" aria-hidden="true" />
          </div>
          <h2
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-3xl sm:text-4xl font-medium text-[#14243A]"
          >
            Frequently Asked Questions
          </h2>
          <p
            style={{ fontFamily: 'var(--font-manrope)' }}
            className="text-sm text-[#68778A] max-w-2xl mx-auto"
          >
            Clear answers for car owners and verified chauffeur partners across Hyderabad.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter FAQ by role"
            className="flex flex-wrap items-center gap-1.5"
          >
            {CATEGORY_TABS.map((t) => {
              const active = category === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategory(t.id);
                    setOpenId(null);
                  }}
                  className={`h-9 px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#14243A] text-white'
                      : 'text-[#68778A] hover:text-[#14243A] hover:bg-[#F6F4EF]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-[#68778A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search questions..."
              aria-label="Search frequently asked questions"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#14243A]/15 text-xs text-[#14243A] bg-[#F6F4EF]/40 focus:bg-white focus:outline-none focus:border-[#12A89D]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center border-t border-b border-[#14243A]/10 text-sm text-[#68778A]">
            No matching questions found. Try another keyword or switch tabs.
          </div>
        ) : (
          <div className="divide-y divide-[#14243A]/10 border-t border-b border-[#14243A]/10">
            {filtered.map((item) => {
              const isOpen = openId === item.id;
              const panelId = `faq-panel-${item.id}`;
              const triggerId = `faq-trigger-${item.id}`;
              return (
                <div key={item.id}>
                  <button
                    id={triggerId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <div className="space-y-1 min-w-0">
                      <span
                        style={{ fontFamily: 'var(--font-manrope)' }}
                        className={`inline-block text-[11px] font-medium uppercase tracking-[0.1em] ${
                          item.category === 'driver' ? 'text-[#0E8B82]' : 'text-[#8C6A30]'
                        }`}
                      >
                        {item.category === 'driver' ? 'Driver Partner' : 'Customer'}
                      </span>
                      <h3
                        style={{ fontFamily: 'var(--font-editorial)' }}
                        className="text-lg sm:text-xl font-medium text-[#14243A] group-hover:text-[#0E8B82] transition-colors"
                      >
                        {item.question}
                      </h3>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-[#C5A46D] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen ? (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className="pb-5 animate-panel-enter"
                    >
                      <p
                        style={{ fontFamily: 'var(--font-manrope)' }}
                        className="text-sm text-[#68778A] leading-relaxed max-w-3xl"
                      >
                        {item.answer}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
