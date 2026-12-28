import React, { useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Car,
  CheckCircle2,
  Clock,
  FileCheck2,
  Flag,
  Heart,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  DriverAvailabilityStatus,
  DriverCircleLabel,
  ReviewRecord,
  TransmissionType,
} from '../../types/domain';
import { computeDriverRatingSummary } from '../../../server/services/reportingService';
import { Button } from '../ui/Primitives';

export interface DriverCardData {
  driverId: string;
  fullName: string;
  experienceYears: number;
  averageRating: number;
  totalTrips: number;
  serviceAreas: string[];
  transmissionCapabilities: TransmissionType[];
  languages?: string[];
  availabilityStatus: DriverAvailabilityStatus;
  circleLabel?: DriverCircleLabel;
  circleNotes?: string;
  isFavorite: boolean;
  inCircle: boolean;
}

interface DriverProfileCardProps {
  driver: DriverCardData;
  reviews: ReviewRecord[];
  onRequestDriver: (driverId: string, fullName: string) => void;
  onToggleFavorite: (driver: DriverCardData) => void;
  onOpenCircleModal: (driver: DriverCardData) => void;
  onRemove?: () => void;
  removeLabel?: string;
  onInspectDriver: (driver: DriverCardData, initialStarFilter?: number | 'all') => void;
  onReportReview: (review: ReviewRecord) => void;
  compact?: boolean;
}

type CardViewMode = 'overview' | 'trust' | 'ratings';

const AVATAR_GRADIENTS = [
  'from-[#14243A] via-[#1D324F] to-[#12A89D]',
  'from-[#0E8B82] via-[#12A89D] to-[#0891B2]',
  'from-[#1E3A8A] via-[#12A89D] to-[#0284C7]',
  'from-[#065F46] via-[#059669] to-[#12A89D]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarGradient(driverId: string): string {
  let hash = 0;
  for (let i = 0; i < driverId.length; i += 1) {
    hash = (hash * 31 + driverId.charCodeAt(i)) % AVATAR_GRADIENTS.length;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export function VerifiedTrustBadge({
  onClick,
  compact = false,
}: {
  onClick?: () => void;
  compact?: boolean;
}) {
  const baseClass = `inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800 font-semibold whitespace-nowrap transition-all duration-200 ${
    compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
  } ${onClick ? 'hover:border-emerald-300 hover:shadow-xs active:scale-[0.98] cursor-pointer' : ''}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={baseClass}
        title="View background, police clearance, and licence verification details"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>Background Verified</span>
      </button>
    );
  }

  return (
    <span className={baseClass}>
      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
      <span>Background Verified</span>
    </span>
  );
}

export function DriverProfileCard({
  driver,
  reviews,
  onRequestDriver,
  onToggleFavorite,
  onOpenCircleModal,
  onRemove,
  removeLabel = 'Remove',
  onInspectDriver,
  onReportReview,
}: DriverProfileCardProps) {
  const [viewMode, setViewMode] = useState<CardViewMode>('overview');
  const [heartAnimating, setHeartAnimating] = useState(false);

  const summary = useMemo(
    () => computeDriverRatingSummary(reviews, driver.averageRating),
    [reviews, driver.averageRating],
  );

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reviews) {
      for (const tag of r.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [reviews]);

  const topBarClass =
    driver.availabilityStatus === 'online'
      ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500'
      : driver.availabilityStatus === 'busy'
        ? 'bg-gradient-to-r from-[#12A89D] via-indigo-500 to-sky-500'
        : 'bg-gradient-to-r from-slate-300 via-slate-400 to-slate-300';

  const availabilityConfig =
    driver.availabilityStatus === 'online'
      ? {
          label: 'Online Now',
          className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          Icon: CheckCircle2,
        }
      : driver.availabilityStatus === 'busy'
        ? {
            label: 'On Trip',
            className: 'bg-blue-50 text-[#12A89D] border-blue-200',
            Icon: Car,
          }
        : {
            label: 'Offline',
            className: 'bg-slate-100 text-slate-600 border-slate-200',
            Icon: Clock,
          };

  const AvailIcon = availabilityConfig.Icon;
  const maxStarCount = Math.max(
    1,
    summary.starsBreakdown[5],
    summary.starsBreakdown[4],
    summary.starsBreakdown[3],
    summary.starsBreakdown[2],
    summary.starsBreakdown[1],
  );

  const handleHeartClick = () => {
    setHeartAnimating(true);
    setTimeout(() => setHeartAnimating(false), 300);
    onToggleFavorite(driver);
  };

  return (
    <article className="group relative bg-white rounded-2xl border border-slate-200 overflow-hidden transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:border-teal-300 flex flex-col justify-between">
      {/* Top Color Ribbon */}
      <div className={`h-1.5 w-full ${topBarClass}`} aria-hidden="true" />

      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
        {/* Header Row: Avatar + Name + Availability */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${getAvatarGradient(driver.driverId)} text-white font-display font-bold text-sm flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-105`}
                >
                  {getInitials(driver.fullName)}
                </div>
                <span
                  title="DriveMithra Background & KYC Verified"
                  className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border border-emerald-200 flex items-center justify-center shadow-xs"
                >
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-base font-bold text-[#14243A] truncate font-display">
                    {driver.fullName}
                  </h3>
                  {driver.circleLabel ? (
                    <span className="text-[11px] font-semibold text-[#12A89D]">
                      · {driver.circleLabel}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {driver.experienceYears} yrs exp · {driver.totalTrips} trips ·{' '}
                  {driver.transmissionCapabilities.join(' / ')}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${availabilityConfig.className}`}
              >
                <AvailIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{availabilityConfig.label}</span>
              </span>
            </div>
          </div>

          {/* Trust & Rating Hero Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-gradient-to-r from-slate-50 via-amber-50/40 to-emerald-50/40 border border-slate-200/80">
            <VerifiedTrustBadge
              compact
              onClick={() => setViewMode((prev) => (prev === 'trust' ? 'overview' : 'trust'))}
            />

            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === 'ratings' ? 'overview' : 'ratings'))}
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white border border-amber-200/90 hover:border-amber-300 shadow-2xs transition-all duration-150 active:scale-[0.98] cursor-pointer"
              title="Click to toggle 5-star rating breakdown"
            >
              <span className="inline-flex items-center gap-1 text-sm font-bold font-mono tabular-nums text-amber-700">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" aria-hidden="true" />
                {summary.averageRating.toFixed(1)}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                ({summary.publishedCount} {summary.publishedCount === 1 ? 'review' : 'reviews'})
              </span>
            </button>
          </div>

          {/* Interactive Card Section Switcher */}
          <div
            role="tablist"
            aria-label={`${driver.fullName} profile sections`}
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {(
              [
                ['overview', 'Overview'],
                ['trust', 'Checks (3/3)'],
                ['ratings', `Ratings (${summary.publishedCount})`],
              ] as [CardViewMode, string][]
            ).map(([mode, label]) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#14243A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Animated Tab Panel Content */}
          {viewMode === 'overview' ? (
            <div key="overview" className="animate-card-reveal space-y-2.5 text-xs">
              <div className="flex items-start gap-2 text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-[#12A89D] mt-0.5 shrink-0" />
                <span>
                  <strong className="font-semibold text-slate-800">Zones:</strong>{' '}
                  {driver.serviceAreas.slice(0, 4).join(', ')}
                </span>
              </div>

              {driver.languages && driver.languages.length > 0 ? (
                <div className="flex items-start gap-2 text-slate-600">
                  <Users className="w-3.5 h-3.5 text-[#12A89D] mt-0.5 shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-800">Languages:</strong>{' '}
                    {driver.languages.join(', ')}
                  </span>
                </div>
              ) : null}

              {topTags.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="text-[11px] text-slate-500 font-medium">Top praise:</span>
                  {topTags.map(([tag, count]) => (
                    <span
                      key={tag}
                      className="text-[11px] font-medium text-[#14243A] bg-slate-100 px-2 py-0.5 rounded-md tabular-nums"
                    >
                      {tag} · {count}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Verified Hyderabad chauffeur · Available for hourly, airport & outstation car driving.
                </p>
              )}

              {driver.circleNotes ? (
                <p className="text-xs text-slate-700 bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2 italic">
                  “{driver.circleNotes}”
                </p>
              ) : null}
            </div>
          ) : null}

          {viewMode === 'trust' ? (
            <div key="trust" className="animate-card-reveal space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div>
                    <p className="font-semibold text-emerald-950">Police Clearance (PCC)</p>
                    <p className="text-[11px] text-emerald-800">
                      Background record screened & approved
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700">Verified</span>
              </div>

              <div className="p-2.5 rounded-xl bg-teal-50/60 border border-teal-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <div>
                    <p className="font-semibold text-[#14243A]">Aadhaar & PAN Identity</p>
                    <p className="text-[11px] text-slate-600">
                      Government ID & address KYC cleared
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-teal-700">Verified</span>
              </div>

              <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#12A89D] shrink-0" />
                  <div>
                    <p className="font-semibold text-[#14243A]">Driving Licence & Skills</p>
                    <p className="text-[11px] text-slate-600">
                      Cleared for {driver.transmissionCapabilities.join(' & ')} vehicles
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#12A89D]">Active</span>
              </div>
            </div>
          ) : null}

          {viewMode === 'ratings' ? (
            <div key="ratings" className="animate-card-reveal space-y-3 text-xs">
              <div className="space-y-1.5">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = summary.starsBreakdown[star];
                  const pct =
                    summary.publishedCount > 0
                      ? Math.round((count / summary.publishedCount) * 100)
                      : 0;
                  const barPct =
                    summary.publishedCount > 0 ? Math.round((count / maxStarCount) * 100) : 0;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => onInspectDriver(driver, star)}
                      className="w-full flex items-center gap-2 group/bar hover:bg-amber-50/60 rounded-lg px-1.5 py-0.5 transition-colors cursor-pointer"
                      title={`Filter ${star}-star reviews`}
                    >
                      <span className="w-7 text-left font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                        {star}★
                      </span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-bar-grow"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                        {count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>

              {reviews.length > 0 ? (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#14243A]">
                      {reviews[0].customerName} · {reviews[0].rating}★
                    </span>
                    {!reviews[0].reported ? (
                      <button
                        type="button"
                        onClick={() => onReportReview(reviews[0])}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-red-700 cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                        Report
                      </button>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-medium">Flagged</span>
                    )}
                  </div>
                  <p className="text-slate-700 line-clamp-2">“{reviews[0].comment}”</p>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No written customer reviews yet — default platform rating {summary.averageRating.toFixed(1)}★.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={driver.availabilityStatus === 'online' ? 'accent' : 'primary'}
            className="flex-1 min-w-[120px] transition-transform duration-150 active:scale-[0.98]"
            onClick={() => onRequestDriver(driver.driverId, driver.fullName)}
          >
            Request Driver
          </Button>

          <button
            type="button"
            onClick={handleHeartClick}
            aria-label={driver.isFavorite ? 'Remove from favourites' : 'Save to favourites'}
            className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
              driver.isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 transition-transform ${
                heartAnimating ? 'animate-heart-pop' : ''
              } ${driver.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}`}
            />
            <span>{driver.isFavorite ? 'Saved' : 'Favourite'}</span>
          </button>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => onOpenCircleModal(driver)}
          >
            {driver.inCircle ? (driver.circleLabel ? 'Edit Tag' : 'In Circle') : '+ Circle'}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => onInspectDriver(driver, 'all')}
          >
            <Award className="w-3.5 h-3.5 text-[#12A89D]" />
            Dossier
          </Button>

          {onRemove ? (
            <Button size="sm" variant="ghost" onClick={onRemove}>
              {removeLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
