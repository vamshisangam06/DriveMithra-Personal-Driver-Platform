import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { pruneRateBuckets } from '../server/middleware/auth';
import {
  calculateFareEstimate,
  DEFAULT_HYDERABAD_PRICING_RULES,
  sanitizeRuleOverride,
} from '../server/services/pricingEngine';

const ROOT = process.cwd();

describe('Phase 8 — PWA Readiness, SEO Metadata, Cloud Run Hardening & Security Audit', () => {
  it('provides valid branded PNG and SVG app icons for PWA and iOS Safari', () => {
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const requiredPngs = [
      'public/pwa-192x192.png',
      'public/pwa-512x512.png',
      'public/pwa-maskable-512x512.png',
      'public/apple-touch-icon.png',
    ];

    for (const relPath of requiredPngs) {
      const fullPath = path.resolve(ROOT, relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(500);
      expect(buf.subarray(0, 8).equals(pngSignature)).toBe(true);
    }

    const svgPath = path.resolve(ROOT, 'public/icon.svg');
    expect(fs.existsSync(svgPath)).toBe(true);
    const svg = fs.readFileSync(svgPath, 'utf8');
    expect(svg).toContain('<svg');
    expect(svg).toContain('#0B1F3A');
  });

  it('configures VitePWA manifest, separate any/maskable icons, and Workbox API exclusion', () => {
    const viteCfg = fs.readFileSync(path.resolve(ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('VitePWA(');
    expect(viteCfg).toContain("short_name: 'DriveMithra'");
    expect(viteCfg).toContain("display: 'standalone'");
    expect(viteCfg).toContain("purpose: 'any'");
    expect(viteCfg).toContain("purpose: 'maskable'");
    expect(viteCfg).toContain('navigateFallbackDenylist');
    expect(viteCfg).toContain('/^\\/api\\//');
  });

  it('includes iOS meta tags, OpenGraph tags, and valid WebApplication JSON-LD in index.html', () => {
    const html = fs.readFileSync(path.resolve(ROOT, 'index.html'), 'utf8');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('apple-mobile-web-app-capable');
    expect(html).toContain('apple-touch-icon.png');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('name="twitter:card"');

    const jsonLdMatch = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    );
    expect(jsonLdMatch).not.toBeNull();
    const parsed = JSON.parse(jsonLdMatch![1]) as {
      '@type': string;
      name: string;
      areaServed?: { name?: string };
    };
    expect(parsed['@type']).toBe('WebApplication');
    expect(parsed.name).toContain('DriveMithra');
    expect(parsed.areaServed?.name).toBe('Hyderabad');
  });

  it('enforces minimum pricing floors when ruleOverride contains tampered zero/negative values', () => {
    const defaultHourly = DEFAULT_HYDERABAD_PRICING_RULES.hourly;
    const sanitized = sanitizeRuleOverride('hourly', {
      baseFareInr: 0,
      hourlyRateInr: 1,
      gstPercent: 0,
      platformFeePercent: -5,
    });

    expect(sanitized.baseFareInr).toBeGreaterThanOrEqual(Math.round(defaultHourly.baseFareInr * 0.5));
    expect(sanitized.hourlyRateInr).toBeGreaterThanOrEqual(
      Math.round(defaultHourly.hourlyRateInr * 0.5),
    );
    expect(sanitized.gstPercent).toBeGreaterThanOrEqual(defaultHourly.gstPercent);
    expect(sanitized.platformFeePercent).toBe(0);

    const est = calculateFareEstimate({
      bookingType: 'hourly',
      durationHours: 3,
      ruleOverride: { baseFareInr: 0, hourlyRateInr: 0, gstPercent: 0 },
    });
    expect(est.totalEstimatedFareInr).toBeGreaterThan(200);
    expect(est.gstInr).toBeGreaterThan(0);
  });

  it('removes client overrideTotalInr tampering from Razorpay create-order API route', () => {
    const apiSource = fs.readFileSync(path.resolve(ROOT, 'server/routes/api.ts'), 'utf8');
    expect(apiSource).not.toContain('overrideTotalInr');
    expect(apiSource).toContain("apiRouter.get('/ready'");
    expect(apiSource).toContain('BOOTSTRAP_ADMIN_EMAIL');
  });

  it('neutralizes CSV spreadsheet formula injection and escapes receipt HTML downloads', () => {
    const firestoreSrc = fs.readFileSync(path.resolve(ROOT, 'src/services/firestore.ts'), 'utf8');
    expect(firestoreSrc).toContain('export function sanitizeCsvCell');
    expect(firestoreSrc).toContain('/^[=+\\-@\\t\\r]/');
    expect(firestoreSrc).toContain('escapeHtml(booking.pickupAddress)');
    expect(firestoreSrc).toContain('booking.bookingReference.replace(/[^A-Za-z0-9_-]/g');
  });

  it('configures production HTTP security headers without breaking iframe previews and supports Cloud Run shutdown', () => {
    const serverSrc = fs.readFileSync(path.resolve(ROOT, 'server.ts'), 'utf8');
    expect(serverSrc).toContain("app.disable('x-powered-by')");
    expect(serverSrc).toContain('X-Content-Type-Options');
    expect(serverSrc).toContain('Permissions-Policy');
    expect(serverSrc).not.toContain('X-Frame-Options');
    expect(serverSrc).toContain('SIGTERM');
    expect(serverSrc).toContain('SIGINT');
    expect(typeof pruneRateBuckets()).toBe('number');
  });

  it('keeps geolocation permission and Sarathi name in metadata.json', () => {
    const meta = JSON.parse(fs.readFileSync(path.resolve(ROOT, 'metadata.json'), 'utf8')) as {
      name: string;
      requestFramePermissions: string[];
    };
    expect(meta.name).toBe('Sarathi — Personal Driver Platform');
    expect(meta.requestFramePermissions).toContain('geolocation');
  });
});
