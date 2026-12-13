# Security Summary

A full pre-production security review of **Sarathi — Personal Driver Platform** was completed across server routes, authentication middleware, payment integration, client exports, Firebase security rules, and runtime dependencies.

## Key Risks Identified & Remediated

1. **Client-Supplied Payment Order Total & Pricing Override Tampering (`server/routes/api.ts`, `server/services/pricingEngine.ts`, `src/services/firestore.ts`)**
   - **Risk**: `POST /api/payments/razorpay/create-order` previously accepted an optional `overrideTotalInr` value and unbounded `ruleOverride` reductions from authenticated callers, allowing a caller to request a ₹1 payment order and receive a valid signed order attestation.
   - **Fix**: Removed `overrideTotalInr` from the HTTP route schema and client request payload so order totals are calculated strictly on the server from trip category, billable hours, and time window. Added `sanitizeRuleOverride` minimum fare and GST floors so client rule overrides cannot zero out base fares, hourly rates, or taxes.

2. **Spreadsheet Formula Injection & Filename Sanitization (`src/services/firestore.ts`)**
   - **Risk**: Admin and payout CSV exports wrapped fields in quotes without neutralizing leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`). Receipt filenames interpolated booking references without stripping unsafe characters.
   - **Fix**: Added `sanitizeCsvCell` across all CSV export generators (`downloadPayoutsCsv`, `downloadBookingsReportCsv`, `downloadRevenueReportCsv`, `downloadDriverPerformanceCsv`) and sanitized receipt download filenames while retaining strict HTML escaping in `downloadBookingReceiptHtml`.

3. **Rate Limiter Memory Bounding & Admin Config Consistency (`server/middleware/auth.ts`, `server/routes/api.ts`)**
   - **Risk**: In-memory IP rate-limit buckets could grow unbounded under distributed traffic bursts, and refund authorization checked a single hardcoded admin email rather than reading `BOOTSTRAP_ADMIN_EMAIL`.
   - **Fix**: Added bounded pruning (`pruneRateBuckets`) when active keys exceed threshold capacity, and aligned admin refund verification with `process.env.BOOTSTRAP_ADMIN_EMAIL` (defaulting to the platform admin address).

4. **Production HTTP Security Headers & Cloud Run Lifecycle (`server.ts`)**
   - **Risk**: Express advertised `X-Powered-By`, lacked nosniff / permissions headers, and had no graceful connection drain on `SIGTERM`/`SIGINT`.
   - **Fix**: Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (allowing `geolocation=(self)` for live trip GPS), production `Strict-Transport-Security`, no-cache headers for service-worker/manifest/HTML files, and graceful shutdown handlers.

5. **Database, Storage & Dependency Checks (`firestore.rules`, `storage.rules`, `bun audit`)**
   - **Verification**: Audited `firestore.rules` (default-deny net, PII split subcollections, active-trip-only driver GPS access, payment/earning/refund consistency checks) and `storage.rules` (5 MB max, image/PDF MIME allowlist, verified owner/admin checks). Ran `npm run lint:rules` (0 errors) and `bun audit` across 515 packages (0 known vulnerabilities).

---

## PoC Verification

All remediations were verified with automated tests in `tests/phase8.test.ts` and `tests/phase1.test.ts`–`tests/phase7.test.ts`:

- **Payment & Pricing Tampering Verification**: Calling `calculateFareEstimate` and `sanitizeRuleOverride` with forged `{ baseFareInr: 0, hourlyRateInr: 0, gstPercent: 0 }` clamps values to minimum server floors and returns a valid non-zero INR fare (`> ₹200` with GST > 0). Inspecting `server/routes/api.ts` confirms `overrideTotalInr` is absent from the public HTTP payment route.
- **Export Escaping Verification**: `sanitizeCsvCell('=CMD()')` escapes spreadsheet formulas cleanly; `downloadBookingReceiptHtml` HTML-escapes every booking and payment field and strips non-alphanumeric characters from the filename.
- **Server & Rules Verification**: `npm run lint:rules` validates `firestore.rules` cleanly with ESLint security plugin; `server.ts` enforces security headers without breaking iframe embedding (`X-Frame-Options` omitted intentionally) and handles `SIGTERM`/`SIGINT`.
