# Security Specification — Sarathi Personal Driver Platform (Phase 1)

## 1. Core Data Invariants
1. **No Self-Promoted Admins**: A user creating `users/{uid}` may only set `role` to `'customer'` or `'driver'`. Assigning `'admin'` or `'super_admin'` is strictly rejected by `firestore.rules`.
2. **PII Isolation**: Phone numbers, email addresses, emergency contacts, and Aadhaar/Licence numbers are stored exclusively under `users/{uid}/private/*`, `drivers/{driverId}/private/*`, and `driver_documents/*`, accessible only to the owning user and verified admins.
3. **Immutable Ownership & Timestamps**: `uid`, `customerId`, `driverId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Driver Verification Integrity**: Drivers cannot self-verify (`verificationStatus == 'verified'`), alter `averageRating`, or inflate `totalTrips`. Only verified admins can transition verification status.
5. **Financial & State Integrity**: Customers and drivers cannot create/modify `payments`, `driver_earnings`, `commissions`, `payouts`, `pricing_rules`, `service_areas`, or `admin_audit_logs`, nor update terminal bookings (`completed`, `cancelled`, `expired`, `rejected`, `refunded`).
6. **Scoped List Queries**: Every `allow list` rule enforces `resource.data` ownership/visibility boundaries directly in the rule without trusting client query filters.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Role Escalation on Registration**: Customer sends `POST users/{uid}` with `{ role: "admin", ... }`.
2. **Role Escalation on Update**: Existing customer updates `users/{uid}` changing `{ role: "super_admin" }`.
3. **Ghost Field Injection**: Customer updates `customer_vehicles/{id}` adding `{ isVerified: true }` alongside `nickname`.
4. **Unverified Email Admin Spoof**: Caller sets email claim matching admin email but `email_verified: false`.
5. **Cross-Customer Vehicle Theft**: Customer A reads or deletes `customer_vehicles/{vehicleB}` owned by Customer B.
6. **Cross-Driver PII Snooping**: Driver A reads `drivers/{driverB}/private/info` or `driver_documents/{docB}`.
7. **Driver Self-Verification**: Driver updates `drivers/{uid}` with `{ verificationStatus: "verified" }`.
8. **Driver Earnings Tampering**: Driver creates or updates `driver_earnings/{id}` to increase `netEarnings`.
9. **Customer Payment Bypass**: Customer updates `bookings/{id}` setting `{ paymentStatus: "paid", finalFare: 1 }`.
10. **Terminal Booking Tampering**: Customer updates a `'completed'` booking back to `'requested'`.
11. **Oversized ID Poisoning**: Client writes to `/customer_vehicles/<1500-char-id>` to bypass size bounds.
12. **Blanket List Scraping**: Unprivileged customer lists `users` or `bookings` without `customerId == request.auth.uid`.
