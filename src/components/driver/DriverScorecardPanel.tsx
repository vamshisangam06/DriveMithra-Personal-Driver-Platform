import React, { useMemo } from 'react';
import { AlertTriangle, Award, CheckCircle2, FileWarning, ShieldCheck, Star } from 'lucide-react';
import type {
  BookingRecord,
  BookingRequestRecord,
  DriverDocumentRecord,
  DriverPrivateInfo,
  DriverProfile,
} from '../../types/domain';
import {
  DOC_TYPE_LABELS,
  computeDriverComplianceReport,
  computeDriverScorecard,
} from '../../utils/driverCompliance';
import { Button, Card, KpiCard, StatusLabel } from '../ui/Primitives';

interface DriverScorecardPanelProps {
  driver: DriverProfile | null;
  privateInfo?: DriverPrivateInfo | null;
  documents: DriverDocumentRecord[];
  requests: BookingRequestRecord[];
  bookings: BookingRecord[];
  onOpenDocuments?: () => void;
}

export function DriverScorecardPanel({
  driver,
  privateInfo,
  documents,
  requests,
  bookings,
  onOpenDocuments,
}: DriverScorecardPanelProps) {
  const compliance = useMemo(
    () => computeDriverComplianceReport(documents, driver, privateInfo),
    [documents, driver, privateInfo],
  );
  const scorecard = useMemo(
    () => computeDriverScorecard(driver, requests, bookings),
    [driver, requests, bookings],
  );

  const tierTone =
    scorecard.reliabilityTier === 'Elite'
      ? 'success'
      : scorecard.reliabilityTier === 'Reliable'
        ? 'info'
        : scorecard.reliabilityTier === 'Standard'
          ? 'neutral'
          : 'warning';

  const hasAlerts =
    compliance.expiredDocs.length > 0 ||
    compliance.expiringDocs.length > 0 ||
    compliance.missingRequired.length > 0 ||
    compliance.licenceExpiry.status === 'expired' ||
    compliance.licenceExpiry.status === 'expiring_soon';

  return (
    <Card className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#C5A46D]" aria-hidden="true" />
            <h3
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="text-lg font-medium text-[#14243A]"
            >
              Chauffeur Quality & Compliance
            </h3>
          </div>
          <p className="text-xs text-[#68778A] mt-0.5">
            Transparent dispatch metrics and KYC expiry monitoring (30-day alert window).
          </p>
        </div>
        <StatusLabel tone={tierTone} label={`${scorecard.reliabilityTier} Tier`} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Acceptance Rate"
          value={`${scorecard.acceptanceRate}%`}
          subtext={
            scorecard.totalOffers > 0
              ? `${scorecard.acceptedOffers}/${scorecard.totalOffers} offers accepted`
              : 'No responded offers yet'
          }
          tone={scorecard.acceptanceRate >= 85 ? 'success' : scorecard.acceptanceRate >= 65 ? 'default' : 'warning'}
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <KpiCard
          label="Completion Rate"
          value={`${scorecard.completionRate}%`}
          subtext={`${scorecard.completedTrips} completed · ${scorecard.cancelledTrips} cancelled`}
          tone={scorecard.completionRate >= 90 ? 'teal' : 'default'}
          icon={<ShieldCheck className="w-4 h-4" />}
        />
        <KpiCard
          label="Customer Rating"
          value={scorecard.rating.toFixed(1)}
          subtext="Out of 5.0 average"
          tone="gold"
          icon={<Star className="w-4 h-4" />}
        />
        <KpiCard
          label="Compliance Score"
          value={`${compliance.score}/100`}
          subtext={compliance.readyForDispatch ? 'Dispatch ready' : 'Action recommended'}
          tone={compliance.readyForDispatch ? 'success' : compliance.score < 60 ? 'danger' : 'warning'}
          icon={<FileWarning className="w-4 h-4" />}
        />
      </div>

      {hasAlerts ? (
        <div className="rounded-xl border border-[#C5A46D]/45 bg-[#F6F4EF] p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#14243A]">
              <AlertTriangle className="w-4 h-4 text-[#B57A16] shrink-0" aria-hidden="true" />
              <span>KYC & Expiry Alerts</span>
            </div>
            {onOpenDocuments ? (
              <Button size="sm" variant="secondary" onClick={onOpenDocuments}>
                Update Documents
              </Button>
            ) : null}
          </div>

          <ul className="space-y-1.5 text-xs text-[#172B43]">
            {compliance.expiredDocs.map((item) => (
              <li key={item.doc.documentId} className="text-[#D64C4C] font-medium">
                • {DOC_TYPE_LABELS[item.doc.documentType]} expired ({Math.abs(item.daysRemaining)}d ago). Re-upload immediately.
              </li>
            ))}
            {compliance.licenceExpiry.status === 'expired' &&
            compliance.expiredDocs.every((e) => e.doc.documentType !== 'driving_licence') ? (
              <li className="text-[#D64C4C] font-medium">
                • Driving Licence on file is expired. Dispatch eligibility is paused until renewed.
              </li>
            ) : null}
            {compliance.expiringDocs.map((item) => (
              <li key={item.doc.documentId} className="text-[#8C6A30]">
                • {DOC_TYPE_LABELS[item.doc.documentType]} expires in {item.daysRemaining} day(s) ({item.doc.expiryDate}).
              </li>
            ))}
            {compliance.licenceExpiry.status === 'expiring_soon' &&
            compliance.expiringDocs.every((e) => e.doc.documentType !== 'driving_licence') ? (
              <li className="text-[#8C6A30]">
                • Driving Licence expires in {compliance.licenceExpiry.daysRemaining} day(s). Please renew soon.
              </li>
            ) : null}
            {compliance.missingRequired.length > 0 ? (
              <li className="text-[#68778A]">
                • Missing required documents:{' '}
                <span className="font-medium text-[#172B43]">
                  {compliance.missingRequired.map((t) => DOC_TYPE_LABELS[t]).join(', ')}
                </span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-center gap-2 text-xs text-[#16865B]">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>All required KYC documents are on file and well within validity dates.</span>
        </div>
      )}
    </Card>
  );
}
