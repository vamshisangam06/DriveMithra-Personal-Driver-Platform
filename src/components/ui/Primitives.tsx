import React, { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  ShieldAlert,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 active:scale-[0.985] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#12A89D] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#14243A] text-white hover:bg-[#1D324F]',
    secondary: 'bg-white text-[#172B43] border border-[#14243A]/15 hover:bg-[#F6F4EF]',
    accent: 'bg-[#12A89D] text-white hover:bg-[#0E8B82]',
    ghost: 'text-[#68778A] hover:text-[#172B43] hover:bg-slate-100',
    danger: 'bg-[#D64C4C] text-white hover:bg-[#B83B3B]',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3.5 text-xs',
    md: 'h-10 px-4 text-sm',
    lg: 'h-11 px-6 text-sm',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white border border-[#14243A]/10 rounded-xl p-5 shadow-[0_1px_2px_rgba(20,36,58,0.03)] ${className}`}>
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  tone = 'default',
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'teal' | 'gold' | 'success' | 'warning' | 'danger';
  icon?: React.ReactNode;
}) {
  const valueColors: Record<typeof tone, string> = {
    default: 'text-[#14243A]',
    teal: 'text-[#0E8B82]',
    gold: 'text-[#8C6A30]',
    success: 'text-[#16865B]',
    warning: 'text-[#B57A16]',
    danger: 'text-[#D64C4C]',
  };

  return (
    <div className="bg-white border border-[#14243A]/10 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2 transition-all duration-200 hover:border-[#C5A46D]/50 hover:shadow-[0_4px_14px_rgba(20,36,58,0.06)] animate-card-reveal">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[#68778A] truncate">{label}</p>
        {icon ? <span className="text-[#C5A46D] shrink-0">{icon}</span> : null}
      </div>
      <p className={`text-2xl font-bold tracking-tight tabular-nums font-display ${valueColors[tone]}`}>
        {value}
      </p>
      {subtext ? <p className="text-xs text-[#68778A] leading-snug">{subtext}</p> : null}
    </div>
  );
}

export function StatusLabel({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  label: string;
}) {
  const styles: Record<typeof tone, string> = {
    success: 'text-[#16865B]',
    warning: 'text-[#B57A16]',
    danger: 'text-[#D64C4C]',
    info: 'text-[#0E8B82]',
    neutral: 'text-[#68778A]',
  };
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? Clock
        : tone === 'danger'
          ? XCircle
          : Info;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles[tone]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/**
 * Explicitly distinguishes live GPS telemetry from stale or unavailable feeds
 * so operators never mistake an outdated coordinate for a live vehicle position.
 */
export function TelemetryFreshnessLabel({
  lastUpdatedMs,
  nowMs = Date.now(),
  staleThresholdMs = 90_000,
}: {
  lastUpdatedMs?: number | null;
  nowMs?: number;
  staleThresholdMs?: number;
}) {
  if (!lastUpdatedMs || !Number.isFinite(lastUpdatedMs)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#68778A] whitespace-nowrap">
        <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>GPS unavailable</span>
      </span>
    );
  }
  const ageMs = Math.max(0, nowMs - lastUpdatedMs);
  if (ageMs <= staleThresholdMs) {
    const secs = Math.max(1, Math.round(ageMs / 1000));
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16865B] tabular-nums whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Live · {secs}s ago</span>
      </span>
    );
  }
  const mins = Math.max(1, Math.round(ageMs / 60_000));
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B57A16] tabular-nums whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Stale · {mins}m ago</span>
    </span>
  );
}

export function PermissionGuard({
  allowed,
  workspaceName,
  onReturn,
  children,
}: {
  allowed: boolean;
  workspaceName: string;
  onReturn?: () => void;
  children: React.ReactNode;
}) {
  if (allowed) return <>{children}</>;
  return (
    <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center p-6">
      <Card className="max-w-md w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-[#C5A46D]/40 text-[#8C6A30] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-editorial)' }} className="text-xl font-medium text-[#14243A]">
            Workspace Access Restricted
          </h2>
          <p className="text-sm text-[#68778A] mt-1.5">
            Your verified account does not have permission to open the{' '}
            <span className="font-medium text-[#172B43]">{workspaceName}</span> workspace.
          </p>
        </div>
        {onReturn ? (
          <div className="pt-1">
            <Button onClick={onReturn}>Return to Authorized Portal</Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 rounded-lg bg-slate-200/70 animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6 border border-dashed border-[#14243A]/15 rounded-xl bg-[#F6F4EF]/70">
      <div className="w-11 h-11 rounded-lg bg-white border border-[#14243A]/10 flex items-center justify-center text-[#68778A] mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#172B43]">{title}</h3>
      <p className="text-sm text-[#68778A] mt-1 max-w-sm">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  let readable = message;
  try {
    const parsed = JSON.parse(message) as {
      error?: string;
      path?: string;
      operationType?: string;
    };
    if (parsed.error) {
      if (parsed.path) {
        readable = parsed.operationType
          ? `${parsed.error} (${parsed.operationType} on ${parsed.path})`
          : `${parsed.error} (${parsed.path})`;
      } else {
        readable = parsed.error;
      }
    }
  } catch {
    // plain message
  }

  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-[#D64C4C] mt-0.5 shrink-0" />
        <span>{readable}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="p-1 rounded-md hover:bg-red-100 text-red-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  size = 'md',
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  const maxW =
    size === 'xl' ? 'sm:max-w-3xl' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C1726]/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxW} bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto animate-panel-enter`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
          <h2 className="text-base font-semibold text-[#14243A] font-display">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#68778A] hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="text-sm text-[#68778A] leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-3 mt-6">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortValue?: (row: T) => string | number | null | undefined;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  pageSize = 10,
  emptyTitle = 'No records found',
  emptyDescription = 'Records matching your criteria will appear here.',
}: {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [sortKey, setSortKey] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('asc');
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    setPage(1);
  }, [rows.length, sortKey, sortDir]);

  const sortedRows = React.useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getter = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, sortDir]);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Info className="w-5 h-5" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  const effectivePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const visibleRows = sortedRows.slice(startIdx, startIdx + effectivePageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="border border-[#14243A]/10 rounded-xl bg-white overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#14243A]/10 bg-[#F6F4EF]/85">
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue);
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    aria-sort={
                      !sortable
                        ? undefined
                        : !isSorted
                          ? 'none'
                          : sortDir === 'asc'
                            ? 'ascending'
                            : 'descending'
                    }
                    className={`px-4 py-2.5 text-xs font-semibold text-[#68778A] whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-[#14243A] cursor-pointer ${
                          col.align === 'right' ? 'flex-row-reverse' : ''
                        } ${isSorted ? 'text-[#14243A]' : ''}`}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-[#12A89D]" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-[#12A89D]" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14243A]/6">
            {visibleRows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-[#F6F4EF]/60 transition-colors">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-sm text-[#172B43] ${
                      col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#14243A]/10 bg-[#F6F4EF]/60 text-xs text-[#68778A]">
          <span className="tabular-nums">
            Showing {startIdx + 1}–{Math.min(startIdx + effectivePageSize, sortedRows.length)} of{' '}
            {sortedRows.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-[#172B43] hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 tabular-nums font-medium text-[#14243A]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-[#172B43] hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
