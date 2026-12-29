import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyGpsFreshness, extractTimestampMs } from '../src/services/trackingMetrics';

const ROOT = process.cwd();

describe('DriveMithra 2.0 — Telemetry Freshness & Diagnostics Security', () => {
  it('distinguishes awaiting, live, delayed, and stale GPS states honestly', () => {
    const now = 1_750_000_000_000;

    const awaiting = classifyGpsFreshness(now - 5_000, now, false);
    expect(awaiting.state).toBe('awaiting');
    expect(awaiting.ageSeconds).toBeNull();
    expect(awaiting.label).toBe('Awaiting GPS');

    const liveJustNow = classifyGpsFreshness(now - 1_500, now, true);
    expect(liveJustNow.state).toBe('live');
    expect(liveJustNow.label).toBe('Live · just now');

    const liveSeconds = classifyGpsFreshness(now - 12_000, now, true);
    expect(liveSeconds.state).toBe('live');
    expect(liveSeconds.ageSeconds).toBe(12);
    expect(liveSeconds.label).toBe('Live · 12s ago');

    const delayed = classifyGpsFreshness(now - 35_000, now, true);
    expect(delayed.state).toBe('delayed');
    expect(delayed.ageSeconds).toBe(35);
    expect(delayed.label).toBe('Updated 35s ago');

    const stale = classifyGpsFreshness(now - 185_000, now, true);
    expect(stale.state).toBe('stale');
    expect(stale.ageSeconds).toBe(185);
    expect(stale.label).toBe('Last seen 3m ago');
  });

  it('normalizes Firestore-like, Date, ISO string, and numeric timestamps safely', () => {
    const expected = 1_750_000_000_000;
    expect(extractTimestampMs(expected)).toBe(expected);
    expect(extractTimestampMs(new Date(expected))).toBe(expected);
    expect(extractTimestampMs(new Date(expected).toISOString())).toBe(expected);
    expect(extractTimestampMs({ toMillis: () => expected })).toBe(expected);
    expect(extractTimestampMs({ seconds: 1_750_000_000, nanoseconds: 0 })).toBe(expected);
    expect(extractTimestampMs(null)).toBeNull();
    expect(extractTimestampMs(0)).toBeNull();
    expect(extractTimestampMs('not-a-timestamp')).toBeNull();
  });

  it('protects /system/diagnostics with verified admin auth and masked boolean readiness only', () => {
    const apiSource = fs.readFileSync(path.resolve(ROOT, 'server/routes/api.ts'), 'utf8');
    const routeIdx = apiSource.indexOf("'/system/diagnostics'");
    expect(routeIdx).toBeGreaterThan(-1);

    const routeSlice = apiSource.slice(routeIdx);
    expect(routeSlice).toContain('requireFirebaseAuth');
    expect(routeSlice).toContain('isVerifiedAdminRequest(req)');
    expect(routeSlice).toContain("code: 'FORBIDDEN'");
    expect(routeSlice).toContain("secretExposureProtection: 'masked_booleans_only'");

    // Confirm raw env values are coerced to booleans and never returned directly in JSON.
    const jsonIdx = routeSlice.indexOf('res.json(');
    expect(jsonIdx).toBeGreaterThan(-1);
    const jsonBlock = routeSlice.slice(jsonIdx);
    expect(jsonBlock).not.toContain('process.env.GOOGLE_MAPS_API_KEY');
    expect(jsonBlock).not.toContain('process.env.VITE_GOOGLE_MAPS_API_KEY');
    expect(jsonBlock).not.toContain('process.env.RAZORPAY_WEBHOOK_SECRET');
    expect(jsonBlock).not.toContain('process.env.RAZORPAY_KEY_SECRET');
    expect(jsonBlock).not.toContain('process.env.TRIP_SHARE_SECRET');
  });

  it('exposes all 8 required tabs in BookingDetailModal and integrates it in Admin & Operations', () => {
    const modalSource = fs.readFileSync(
      path.resolve(ROOT, 'src/components/admin/BookingDetailModal.tsx'),
      'utf8',
    );
    for (const tab of [
      "'overview'",
      "'customer'",
      "'driver'",
      "'route'",
      "'payment'",
      "'refunds'",
      "'support'",
      "'history'",
    ]) {
      expect(modalSource).toContain(`id: ${tab}`);
    }

    for (const portalFile of [
      'src/pages/CustomerDashboard.tsx',
      'src/pages/DriverDashboard.tsx',
      'src/pages/OperationsPortal.tsx',
      'src/pages/OwnerPortal.tsx',
      'src/pages/AdminDashboard.tsx',
      'src/pages/DeveloperPortal.tsx',
    ]) {
      const source = fs.readFileSync(path.resolve(ROOT, portalFile), 'utf8');
      expect(source).toContain('<WorkspaceShell');
      expect(source).toContain('searchValue=');
    }

    const customerSource = fs.readFileSync(
      path.resolve(ROOT, 'src/pages/CustomerDashboard.tsx'),
      'utf8',
    );
    const driverSource = fs.readFileSync(
      path.resolve(ROOT, 'src/pages/DriverDashboard.tsx'),
      'utf8',
    );
    expect(customerSource).not.toContain('#1D4ED8');
    expect(driverSource).not.toContain('#1D4ED8');
    expect(customerSource).toContain('bottomNav={mobileBottomNav}');
    expect(driverSource).toContain('bottomNav={mobileBottomNav}');

    const adminSource = fs.readFileSync(path.resolve(ROOT, 'src/pages/AdminDashboard.tsx'), 'utf8');
    expect(adminSource).toContain('<BookingDetailModal');

    const opsSource = fs.readFileSync(path.resolve(ROOT, 'src/pages/OperationsPortal.tsx'), 'utf8');
    expect(opsSource).toContain('<BookingDetailModal');
    expect(opsSource).toContain('<PermissionGuard');
  });

  it('uses unified DriveMithra 2.0 palette tokens with zero legacy hex colors in src/', () => {
    const legacyTokens = ['#0B1F3A', '#0D9488', '#0F766E', '#132D52', '#1D4ED8'];
    const collectFiles = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const results: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) results.push(...collectFiles(full));
        else if (/\.(ts|tsx|css)$/.test(entry.name)) results.push(full);
      }
      return results;
    };
    const offenders: string[] = [];
    for (const file of collectFiles(path.resolve(ROOT, 'src'))) {
      const text = fs.readFileSync(file, 'utf8').toUpperCase();
      for (const token of legacyTokens) {
        if (text.includes(token)) {
          offenders.push(`${path.relative(ROOT, file)}:${token}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('enforces keyboard Escape dismissal, aria-sort, and mobile search across shared primitives', () => {
    const primitives = fs.readFileSync(
      path.resolve(ROOT, 'src/components/ui/Primitives.tsx'),
      'utf8',
    );
    expect(primitives).toContain("e.key === 'Escape'");
    expect(primitives).toContain('e.target === e.currentTarget');
    expect(primitives).toContain('aria-sort=');

    const shell = fs.readFileSync(
      path.resolve(ROOT, 'src/components/workspace/WorkspaceShell.tsx'),
      'utf8',
    );
    expect(shell).toContain("e.key === 'Escape'");
    expect(shell).toContain('aria-label="Toggle search bar"');
    expect(shell).toContain('PanelLeftClose');
    expect(shell).toContain('PanelLeftOpen');
    expect(shell).toContain('aria-pressed={sidebarCollapsed}');
    expect(shell).toContain('Find a page...');
    expect(shell).toContain('No matching pages');
    expect(shell).toContain("aria-current={active ? 'page' : undefined}");
    expect(shell).toContain('lg:w-[72px]');
  });

  it('enforces single Super Admin & restricted Staff RBAC without trusting profile.role', async () => {
    const { resolveAccessRights } = await import('../src/utils/rbac');

    // Spoofed user-editable profile role MUST NEVER grant privileged workspaces
    const spoofed = resolveAccessRights({
      isSuperAdmin: false,
      staffAccess: null,
      registeredRole: 'super_admin',
    });
    expect(spoofed.hasPrivilegedAccess).toBe(false);
    expect(spoofed.allowedWorkspaces).toEqual([]);
    expect(spoofed.permissions).toEqual([]);

    // Single Super Admin gets full access across all portals
    const superAdmin = resolveAccessRights({
      isSuperAdmin: true,
      staffAccess: null,
      registeredRole: null,
    });
    expect(superAdmin.hasPrivilegedAccess).toBe(true);
    expect(superAdmin.allowedWorkspaces).toContain('operations');
    expect(superAdmin.allowedWorkspaces).toContain('owner');
    expect(superAdmin.allowedWorkspaces).toContain('admin');
    expect(superAdmin.allowedWorkspaces).toContain('developer');

    // Restricted Operations staff sees ONLY operations workspace & assigned actions
    const opsStaff = resolveAccessRights({
      isSuperAdmin: false,
      staffAccess: {
        uid: 'staff_1',
        role: 'staff',
        active: true,
        allowedWorkspaces: ['operations'],
        permissions: ['ops_dispatch', 'ops_support'],
      },
      registeredRole: 'customer',
    });
    expect(opsStaff.hasPrivilegedAccess).toBe(true);
    expect(opsStaff.allowedWorkspaces).toEqual(['operations', 'customer']);
    expect(opsStaff.permissions).toEqual(['ops_dispatch', 'ops_support']);

    // Suspended staff immediately loses privileged access
    const suspended = resolveAccessRights({
      isSuperAdmin: false,
      staffAccess: {
        uid: 'staff_2',
        role: 'staff',
        active: false,
        allowedWorkspaces: ['admin', 'operations'],
        permissions: ['verify_drivers'],
      },
      registeredRole: 'customer',
    });
    expect(suspended.hasPrivilegedAccess).toBe(false);
    expect(suspended.allowedWorkspaces).toEqual(['customer']);

    // Source-level guarantee that AuthContext never trusts profile.role for admin rights
    const authCtx = fs.readFileSync(path.resolve(ROOT, 'src/context/AuthContext.tsx'), 'utf8');
    expect(authCtx).not.toContain("profile?.role === 'admin'");
    expect(authCtx).not.toContain("profile?.role === 'super_admin'");
    expect(authCtx).toContain('resolveAccessRights');

    // Action-level permission guards inside Operations and Admin portals
    const opsSrc = fs.readFileSync(path.resolve(ROOT, 'src/pages/OperationsPortal.tsx'), 'utf8');
    expect(opsSrc).toContain("hasPermission('ops_dispatch')");
    expect(opsSrc).toContain("hasPermission('ops_support')");
    expect(opsSrc).toContain("hasPermission('ops_safety')");

    const adminSrc = fs.readFileSync(path.resolve(ROOT, 'src/pages/AdminDashboard.tsx'), 'utf8');
    expect(adminSrc).toContain("hasPermission('verify_drivers')");
    expect(adminSrc).toContain("hasPermission('manage_pricing')");
    expect(adminSrc).toContain("hasPermission('manage_finance')");
    expect(adminSrc).toContain("hasPermission('manage_campaigns')");
    expect(adminSrc).toContain("hasPermission('manage_settings')");

    // Persisted sidebar collapse state and graceful Developer diagnostics loading
    const shellSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/components/workspace/WorkspaceShell.tsx'),
      'utf8',
    );
    expect(shellSrc).toContain('drivemithra_sidebar_collapsed');

    const devSrc = fs.readFileSync(path.resolve(ROOT, 'src/pages/DeveloperPortal.tsx'), 'utf8');
    expect(devSrc).toContain('Promise.allSettled');
    expect(devSrc).toContain('adminGetCollectionCount');
    expect(devSrc).not.toContain('adminListUsers(');
    expect(devSrc).not.toContain('adminListDrivers(');
    expect(devSrc).not.toContain('adminListBookings(');
    expect(devSrc).not.toContain('adminListPayments(');
    expect(devSrc).toContain("dataScope: 'aggregate_counts_only'");
    expect(devSrc).toContain('extractTimestampMs(l.createdAt)');

    // Operations Portal and BookingDetailModal must never fabricate live GPS freshness when driver sharing is stale
    expect(opsSrc).toContain('extractTimestampMs(liveDriverLoc?.updatedAt)');
    expect(opsSrc).not.toContain('nowMs - 5_000');

    const modalSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/components/admin/BookingDetailModal.tsx'),
      'utf8',
    );
    expect(modalSrc).toContain('extractTimestampMs(driverLocation?.updatedAt)');
    expect(modalSrc).not.toContain('nowMs - 5_000');

    // Admin Dashboard must guard audit log listing behind view_diagnostics permission
    expect(adminSrc).toContain('canViewDiagnostics ? adminListAuditLogs()');
    expect(adminSrc).toContain('downloadRevenueReportCsv(payments.filter((p) => ids.has(p.bookingId)))');

    // API must enforce granular action permissions on refunds and diagnostics
    const apiSrc = fs.readFileSync(path.resolve(ROOT, 'server/routes/api.ts'), 'utf8');
    expect(apiSrc).toContain("hasApiPermission(req, 'manage_finance')");
    expect(apiSrc).toContain("hasApiPermission(req, 'view_diagnostics')");

    // WorkspaceShell Cmd/Ctrl+K search and Cmd/Ctrl+B collapsible rail shortcuts
    expect(shellSrc).toContain("e.key.toLowerCase() === 'k'");
    expect(shellSrc).toContain("e.key.toLowerCase() === 'b'");
    expect(shellSrc).toContain('aria-label="Expand sidebar and search pages"');
    expect(shellSrc).toContain('ArrowLeftRight');
  });

  it('integrates the DriveMithra luxury landing page with the CustomerDashboard booking draft handoff', () => {
    const landingSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/components/portal/LuxuryLandingPage.tsx'),
      'utf8',
    );
    expect(landingSrc).toContain("export const PENDING_BOOKING_DRAFT_KEY = 'drivemithra_pending_booking_draft'");
    expect(landingSrc).toContain('Your Journey. Your Driver. Your Way.');
    expect(landingSrc).toContain('Plan Your Journey');
    expect(landingSrc).toContain('The Right Driver for Every Occasion.');
    expect(landingSrc).toContain('Your Skills. Your Journey. Your Opportunity.');

    // Verify landing page uses real backend BookingCategory values
    expect(landingSrc).toContain("bookingType: 'one_way'");
    expect(landingSrc).toContain("bookingType: 'full_day'");
    expect(landingSrc).toContain("bookingType: 'round_trip'");
    expect(landingSrc).toContain("bookingType: 'hourly'");

    const welcomeSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/pages/WelcomeAuthPage.tsx'),
      'utf8',
    );
    expect(welcomeSrc).toContain('<LuxuryLandingHeader');
    expect(welcomeSrc).toContain('<LuxuryLandingHero');
    expect(welcomeSrc).toContain('<LuxuryLandingEditorial');

    const customerSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/pages/CustomerDashboard.tsx'),
      'utf8',
    );
    expect(customerSrc).toContain('PENDING_BOOKING_DRAFT_KEY');
    expect(customerSrc).toContain("window.sessionStorage.removeItem(PENDING_BOOKING_DRAFT_KEY)");
    expect(customerSrc).toContain("setTab('home')");
    expect(customerSrc).toContain("setActiveNav('home')");
  });

  it('eliminates legacy admin-role fallbacks across RBAC helper, Firestore rules, and Express API', async () => {
    const { resolveAccessRights } = await import('../src/utils/rbac');

    // Legacy /admins/{uid} record with role: 'admin' and NO explicit workspaces/permissions MUST fail closed
    const legacyAdmin = resolveAccessRights({
      isSuperAdmin: false,
      staffAccess: {
        uid: 'legacy_1',
        role: 'admin',
        active: true,
      },
      registeredRole: 'customer',
    });
    expect(legacyAdmin.hasPrivilegedAccess).toBe(false);
    expect(legacyAdmin.allowedWorkspaces).toEqual(['customer']);
    expect(legacyAdmin.permissions).toEqual([]);

    // Staff record with missing active flag MUST fail closed
    const missingActive = resolveAccessRights({
      isSuperAdmin: false,
      staffAccess: {
        uid: 'legacy_2',
        role: 'staff',
        allowedWorkspaces: ['operations'],
        permissions: ['ops_dispatch'],
      },
      registeredRole: 'customer',
    });
    expect(missingActive.hasPrivilegedAccess).toBe(false);
    expect(missingActive.allowedWorkspaces).toEqual(['customer']);

    const rulesSrc = fs.readFileSync(path.resolve(ROOT, 'firestore.rules'), 'utf8');
    expect(rulesSrc).not.toContain("!('permissions' in get(/databases/$(database)/documents/admins/$(request.auth.uid)).data)");
    expect(rulesSrc).not.toContain("!('active' in get(/databases/$(database)/documents/admins/$(request.auth.uid)).data)");

    const apiSrc = fs.readFileSync(path.resolve(ROOT, 'server/routes/api.ts'), 'utf8');
    expect(apiSrc).not.toContain('STAFF_OPERATIONS_EMAILS');
    expect(apiSrc).not.toContain('STAFF_ADMIN_EMAILS');
    expect(apiSrc).not.toContain('parseEmailAllowlist');
  });

  it('integrates Hyderabad autocomplete, Zone Explorer, Fare Estimator, SEO, and dedicated legal/contact pages', () => {
    const landingSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/components/portal/LuxuryLandingPage.tsx'),
      'utf8',
    );
    expect(landingSrc).toContain('LuxuryLocationAutocomplete');
    expect(landingSrc).toContain('LuxuryHyderabadZoneExplorer');
    expect(landingSrc).toContain('LuxuryFareEstimator');
    expect(landingSrc).toContain('fetchPriority');
    expect(landingSrc).toContain("loading={priority ? 'eager' : 'lazy'}");

    const toolsSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/components/portal/LuxuryMobilityTools.tsx'),
      'utf8',
    );
    expect(toolsSrc).toContain('/api/locations/search');
    expect(toolsSrc).toContain('calculateFareEstimate');
    expect(toolsSrc).toContain('HYDERABAD_ZONE_DETAILS');

    const legalSrc = fs.readFileSync(
      path.resolve(ROOT, 'src/pages/LegalAndContactPages.tsx'),
      'utf8',
    );
    expect(legalSrc).toContain('Privacy Policy');
    expect(legalSrc).toContain('Terms & Conditions');
    expect(legalSrc).toContain('Cancellation & Refund Policy');
    expect(legalSrc).toContain('Contact DriveMithra');

    const indexSrc = fs.readFileSync(path.resolve(ROOT, 'index.html'), 'utf8');
    expect(indexSrc).toContain('FAQPage');
    expect(indexSrc).toContain('name="robots"');
  });
});
