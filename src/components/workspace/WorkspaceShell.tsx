import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { PortalWorkspaceId } from '../../types/domain';
import { Button } from '../ui/Primitives';

export interface WorkspaceNavItem<T extends string = string> {
  id: T;
  label: string;
  group?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const WORKSPACE_LABELS: Record<Exclude<PortalWorkspaceId, 'onboarding'>, string> = {
  customer: 'Customer',
  driver: 'Driver',
  operations: 'Operations',
  owner: 'Owner',
  admin: 'Admin',
  developer: 'Developer',
};

interface WorkspaceShellProps<T extends string> {
  workspace: Exclude<PortalWorkspaceId, 'onboarding'>;
  workspaceSubtitle: string;
  navItems: WorkspaceNavItem<T>[];
  activeId: T;
  onSelectNav: (id: T) => void;
  pageTitle: string;
  breadcrumbs?: string[];
  userEmail?: string | null;
  userRoleLabel?: string;
  authorizedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[];
  onSwitchWorkspace: (target: PortalWorkspaceId) => void;
  onSignOut: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  headerActions?: React.ReactNode;
  bottomNav?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceShell<T extends string>({
  workspace,
  workspaceSubtitle,
  navItems,
  activeId,
  onSelectNav,
  pageTitle,
  breadcrumbs,
  userEmail,
  userRoleLabel,
  authorizedWorkspaces,
  onSwitchWorkspace,
  onSignOut,
  onRefresh,
  refreshing = false,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  headerActions,
  bottomNav,
  children,
}: WorkspaceShellProps<T>) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen && !mobileSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, mobileSearchOpen]);

  // Preserve declaration order of nav groups
  const groupedNav = React.useMemo(() => {
    const groups: { name: string | null; items: WorkspaceNavItem<T>[] }[] = [];
    for (const item of navItems) {
      const gName = item.group ?? null;
      const existing = groups.find((g) => g.name === gName);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ name: gName, items: [item] });
      }
    }
    return groups;
  }, [navItems]);

  const handleSelect = (id: T) => {
    onSelectNav(id);
    setDrawerOpen(false);
  };

  const SidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="min-h-0 flex-1 flex flex-col">
        <div className="px-5 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#12A89D]/20 border border-[#12A89D]/40 text-[#5EEAD4] text-xs font-extrabold tracking-tight shrink-0">
              DM
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight font-display text-white whitespace-nowrap truncate">
                DriveMithra
              </p>
              <p className="text-[11px] text-slate-300/90 whitespace-nowrap truncate">
                {workspaceSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groupedNav.map((group, idx) => (
            <div key={group.name ?? `group_${idx}`} className="space-y-1">
              {group.name ? (
                <p className="px-3 text-[11px] font-medium text-slate-400 mb-1.5">
                  {group.name}
                </p>
              ) : null}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 h-10 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#12A89D] text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 ? (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          active ? 'text-white' : 'text-[#5EEAD4]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
        {authorizedWorkspaces.length > 1 ? (
          <div className="space-y-1.5">
            <label
              htmlFor={`ws-switch-${workspace}`}
              className="block text-[11px] font-medium text-slate-400"
            >
              Switch workspace
            </label>
            <select
              id={`ws-switch-${workspace}`}
              value={workspace}
              onChange={(e) => onSwitchWorkspace(e.target.value as PortalWorkspaceId)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#1D324F] border border-white/15 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-[#12A89D] cursor-pointer"
            >
              {authorizedWorkspaces.map((ws) => (
                <option key={ws} value={ws} className="bg-[#14243A] text-white">
                  {WORKSPACE_LABELS[ws]} Portal
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">{userEmail || 'Signed in'}</p>
            {userRoleLabel ? (
              <p className="text-[11px] text-slate-400 truncate">{userRoleLabel}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#172B43] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#14243A] text-white z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0C1726]/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#14243A] text-white flex flex-col h-full shadow-2xl z-10">
            {SidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#68778A] hover:text-[#14243A] hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {breadcrumbs && breadcrumbs.length > 0 ? (
                <div className="hidden sm:flex items-center gap-1 text-xs text-[#68778A] mb-0.5">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={`${crumb}_${idx}`}>
                      {idx > 0 ? <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" /> : null}
                      <span className="truncate">{crumb}</span>
                    </React.Fragment>
                  ))}
                </div>
              ) : null}
              <h1 className="text-base sm:text-lg font-bold text-[#14243A] font-display truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onSearchChange ? (
              <>
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  aria-label="Toggle search bar"
                  aria-expanded={mobileSearchOpen}
                  className="md:hidden p-2 rounded-lg text-[#68778A] hover:text-[#14243A] hover:bg-slate-100 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
                <div className="hidden md:flex items-center relative w-56 xl:w-64">
                  <Search className="w-4 h-4 text-[#68778A] absolute left-3 pointer-events-none" />
                  <input
                    type="search"
                    value={searchValue ?? ''}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F5F7FA] border border-slate-200 text-xs text-[#172B43] placeholder:text-[#68778A] focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
                  />
                </div>
              </>
            ) : null}

            {onRefresh ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh workspace data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            ) : null}

            {headerActions}
          </div>
        </header>

        {onSearchChange && mobileSearchOpen ? (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#68778A] absolute left-3 pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={searchValue ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full h-9 pl-9 pr-9 rounded-lg bg-[#F5F7FA] border border-slate-200 text-xs text-[#172B43] placeholder:text-[#68778A] focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
              />
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Close search bar"
                className="absolute right-2 p-1 text-[#68778A] hover:text-[#14243A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        <main className={`flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto ${bottomNav ? 'pb-24 lg:pb-8' : ''}`}>
          {children}
        </main>
      </div>
      {bottomNav}
    </div>
  );
}
