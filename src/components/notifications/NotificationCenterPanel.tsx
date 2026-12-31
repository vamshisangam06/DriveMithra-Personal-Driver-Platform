import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, ShieldAlert, CreditCard, CarFront, UserCheck } from 'lucide-react';
import type { NotificationCategory, NotificationRecord } from '../../types/domain';
import { classifyNotification, deduplicateNotifications } from '../../utils/notifications';
import { Button, Card } from '../ui/Primitives';

interface NotificationCenterPanelProps {
  notifications: NotificationRecord[];
  onMarkRead: (notificationId: string) => Promise<void> | void;
  onMarkAllRead: (unreadIds: string[]) => Promise<void> | void;
  pushAction?: React.ReactNode;
  maxItems?: number;
}

type FilterTab = 'all' | NotificationCategory;

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'trip', label: 'Trips' },
  { id: 'payment', label: 'Payments' },
  { id: 'safety', label: 'Safety' },
  { id: 'account', label: 'Account' },
];

function CategoryIcon({ category }: { category: NotificationCategory }) {
  if (category === 'safety') {
    return <ShieldAlert className="w-4 h-4 text-[#D64C4C] shrink-0" aria-hidden="true" />;
  }
  if (category === 'payment') {
    return <CreditCard className="w-4 h-4 text-[#8C6A30] shrink-0" aria-hidden="true" />;
  }
  if (category === 'account') {
    return <UserCheck className="w-4 h-4 text-[#14243A] shrink-0" aria-hidden="true" />;
  }
  return <CarFront className="w-4 h-4 text-[#12A89D] shrink-0" aria-hidden="true" />;
}

export function NotificationCenterPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  pushAction,
  maxItems = 25,
}: NotificationCenterPanelProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const deduped = useMemo(() => deduplicateNotifications(notifications), [notifications]);

  const enriched = useMemo(
    () => deduped.map((n) => ({ item: n, category: classifyNotification(n) })),
    [deduped],
  );

  const unreadIds = useMemo(
    () => deduped.filter((n) => !n.read).map((n) => n.notificationId),
    [deduped],
  );

  const filtered = useMemo(() => {
    const base =
      activeTab === 'all' ? enriched : enriched.filter((entry) => entry.category === activeTab);
    return base.slice(0, maxItems);
  }, [enriched, activeTab, maxItems]);

  async function handleMarkAll() {
    if (unreadIds.length === 0) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead(unreadIds);
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#C5A46D]" aria-hidden="true" />
          <h3
            style={{ fontFamily: 'var(--font-editorial)' }}
            className="text-lg font-medium text-[#14243A]"
          >
            Notification Center
          </h3>
          {unreadIds.length > 0 ? (
            <span className="text-xs font-semibold text-[#0E8B82] tabular-nums">
              {unreadIds.length} unread
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pushAction}
          {unreadIds.length > 0 ? (
            <Button size="sm" variant="secondary" disabled={markingAll} onClick={handleMarkAll}>
              <CheckCheck className="w-3.5 h-3.5" />
              {markingAll ? 'Updating...' : 'Mark All Read'}
            </Button>
          ) : null}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter notifications by category"
        className="flex flex-wrap items-center gap-1.5 border-b border-[#14243A]/10 pb-2.5"
      >
        {FILTER_TABS.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(t.id)}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#14243A] text-white'
                  : 'text-[#68778A] hover:text-[#14243A] hover:bg-[#F6F4EF]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-[#68778A] py-4 text-center">
          No {activeTab === 'all' ? '' : `${activeTab} `}notifications yet.
        </p>
      ) : (
        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {filtered.map(({ item, category }) => (
            <div
              key={item.notificationId}
              className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
                item.read
                  ? 'border-[#14243A]/10 bg-white'
                  : 'border-[#12A89D]/35 bg-[#F6F4EF]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5">
                  <CategoryIcon category={category} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#14243A] leading-snug">{item.title}</p>
                  <p className="text-xs text-[#68778A] mt-0.5 leading-relaxed">{item.body}</p>
                </div>
              </div>
              {!item.read ? (
                <button
                  type="button"
                  onClick={() => onMarkRead(item.notificationId)}
                  className="text-xs font-medium text-[#0E8B82] hover:underline shrink-0 cursor-pointer"
                >
                  Read
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
