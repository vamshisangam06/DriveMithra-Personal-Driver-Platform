import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('drivemithra_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [navQuery, setNavQuery] = useState('');
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileNavSearchInputRef = useRef<HTMLInputElement | null>(null);
  const wsSwitchRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem('drivemithra_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore storage quota errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    setNavQuery('');
  }, [workspace]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.matchMedia('(min-width: 1024px)').matches) {
          if (sidebarCollapsed) {
            setSidebarCollapsed(false);
            window.setTimeout(() => navSearchInputRef.current?.focus(), 60);
          } else {
            navSearchInputRef.current?.focus();
          }
        } else {
          setDrawerOpen(true);
          window.setTimeout(() => mobileNavSearchInputRef.current?.focus(), 60);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (window.matchMedia('(min-width: 1024px)').matches) {
          e.preventDefault();
          setSidebarCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [sidebarCollapsed]);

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

  // Preserve declaration order of nav groups and filter by navQuery
  const groupedNav = useMemo(() => {
    const query = navQuery.trim().toLowerCase();
    const groups: { name: string | null; items: WorkspaceNavItem<T>[] }[] = [];
    for (const item of navItems) {
      if (query) {
        const labelMatch = item.label.toLowerCase().includes(query);
        const groupMatch = (item.group ?? '').toLowerCase().includes(query);
        if (!labelMatch && !groupMatch) continue;
      }
      const gName = item.group ?? null;
      const existing = groups.find((g) => g.name === gName);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ name: gName, items: [item] });
      }
    }
    return groups;
  }, [navItems, navQuery]);

  const handleSelect = (id: T) => {
    onSelectNav(id);
    setDrawerOpen(false);
  };

  const renderSidebar = (collapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full justify-between">
      <div className="min-h-0 flex-1 flex flex-col">
        <div
          className={`h-16 flex items-center border-b border-white/10 shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
            <span
              style={{ fontFamily: 'var(--font-editorial)' }}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#C5A46D]/15 border border-[#C5A46D]/45 text-[#E8D2A4] text-sm font-semibold tracking-tight shrink-0"
              title={collapsed ? `DriveMithra · ${workspaceSubtitle}` : undefined}
            >
              DM
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p
                  style={{ fontFamily: 'var(--font-editorial)' }}
                  className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap truncate leading-tight"
                >
                  DriveMithra
                </p>
                <p className="text-[11px] text-[#C5A46D]/90 whitespace-nowrap truncate tracking-[0.02em]">
                  {workspaceSubtitle}
                </p>
              </div>
            ) : null}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          ) : !collapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              aria-pressed={sidebarCollapsed}
              title="Collapse sidebar (⌘B)"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* Expand and quick-search controls shown cleanly when collapsed on desktop */}
        {!isMobileDrawer && collapsed ? (
          <div className="px-2 pt-3 pb-1 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              aria-pressed={sidebarCollapsed}
              title="Expand sidebar (⌘B)"
              className="w-10 h-9 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarCollapsed(false);
                window.setTimeout(() => navSearchInputRef.current?.focus(), 60);
              }}
              aria-label="Expand sidebar and search pages"
              title="Find a page (⌘K)"
              className="w-10 h-9 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        {/* Sidebar Navigation Search */}
        {!collapsed ? (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={isMobileDrawer ? mobileNavSearchInputRef : navSearchInputRef}
                type="search"
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    if (navQuery) {
                      setNavQuery('');
                    } else {
                      e.currentTarget.blur();
                    }
                  }
                }}
                placeholder="Find a page..."
                aria-label="Find a page in navigation"
                className="w-full h-8 pl-8 pr-11 rounded-lg bg-[#1D324F] border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
              />
              {navQuery ? (
                <button
                  type="button"
                  onClick={() => setNavQuery('')}
                  aria-label="Clear navigation search"
                  className="absolute right-2 p-0.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="hidden lg:inline-flex absolute right-2 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 border border-white/15 rounded bg-white/5 pointer-events-none"
                >
                  ⌘K
                </kbd>
              )}
            </div>
          </div>
        ) : null}

        <nav
          aria-label={`${workspaceSubtitle} navigation`}
          className={`flex-1 overflow-y-auto py-3 space-y-4 ${collapsed ? 'px-2' : 'px-3'}`}
        >
          {groupedNav.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="text-xs text-slate-400">No matching pages</p>
              {navQuery ? (
                <button
                  type="button"
                  onClick={() => setNavQuery('')}
                  className="mt-2 text-xs text-[#5EEAD4] hover:underline cursor-pointer"
                >
                  Clear filter
                </button>
              ) : null}
            </div>
          ) : (
            groupedNav.map((group, idx) => (
              <div
                key={group.name ?? `group_${idx}`}
                className={`space-y-1 ${collapsed && idx > 0 ? 'border-t border-white/10 pt-3' : ''}`}
              >
                {!collapsed && group.name ? (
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
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center h-10 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 cursor-pointer relative focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C5A46D] ${
                        collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                      } ${
                        active
                          ? 'bg-[#12A89D] text-white shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      <span className={`flex items-center min-w-0 ${collapsed ? '' : 'gap-2.5'}`}>
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 ? (
                        collapsed ? (
                          <span
                            className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-[#5EEAD4]"
                            aria-label={`${item.badge} pending`}
                          />
                        ) : (
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              active ? 'text-white' : 'text-[#5EEAD4]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </nav>
      </div>

      <div className={`border-t border-white/10 space-y-3 shrink-0 ${collapsed ? 'p-2' : 'p-4'}`}>
        {authorizedWorkspaces.length > 1 ? (
          collapsed ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setSidebarCollapsed(false);
                  window.setTimeout(() => wsSwitchRef.current?.focus(), 60);
                }}
                aria-label="Switch workspace"
                title="Switch workspace"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor={`ws-switch-${workspace}-${isMobileDrawer ? 'm' : 'd'}`}
                className="block text-[11px] font-medium text-slate-400"
              >
                Switch workspace
              </label>
              <select
                ref={isMobileDrawer ? undefined : wsSwitchRef}
                id={`ws-switch-${workspace}-${isMobileDrawer ? 'm' : 'd'}`}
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
          )
        ) : null}

        <div
          className={`flex items-center gap-2 pt-1 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed ? (
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">{userEmail || 'Signed in'}</p>
              {userRoleLabel ? (
                <p className="text-[11px] text-slate-400 truncate">{userRoleLabel}</p>
              ) : null}
            </div>
          ) : null}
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
    <div className="min-h-screen bg-[#F6F4EF] text-[#172B43] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-[#14243A] text-white z-30 border-r border-white/8 transition-[width] duration-200 ease-in-out ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        {renderSidebar(sidebarCollapsed, false)}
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
            {renderSidebar(false, true)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ease-in-out ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-md border-b border-[#14243A]/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#68778A] hover:text-[#14243A] hover:bg-[#F6F2E9] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              {breadcrumbs && breadcrumbs.length > 0 ? (
                <div className="hidden sm:flex items-center gap-1 text-[11px] text-[#68778A] mb-0.5">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={`${crumb}_${idx}`}>
                      {idx > 0 ? <ChevronRight className="w-3 h-3 text-[#C5A46D] shrink-0" /> : null}
                      <span className="truncate">{crumb}</span>
                    </React.Fragment>
                  ))}
                </div>
              ) : null}
              <h1
                style={{ fontFamily: 'var(--font-editorial)' }}
                className="text-lg sm:text-[21px] font-semibold text-[#14243A] truncate leading-tight"
              >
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
                    className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F6F4EF] border border-[#14243A]/12 text-xs text-[#172B43] placeholder:text-[#68778A] focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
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
                className="w-full h-9 pl-9 pr-9 rounded-lg bg-[#F6F4EF] border border-[#14243A]/12 text-xs text-[#172B43] placeholder:text-[#68778A] focus:outline-none focus:ring-2 focus:ring-[#12A89D]"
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
          <div key={`${workspace}_${activeId}`} className="animate-panel-enter">
            {children}
          </div>
        </main>
      </div>
      {bottomNav}
    </div>
  );
}
