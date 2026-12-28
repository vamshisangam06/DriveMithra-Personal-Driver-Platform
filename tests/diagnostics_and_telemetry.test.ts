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
  });
});
