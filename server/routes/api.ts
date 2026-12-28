import express from 'express';
import { z } from 'zod';
import {
  createRateLimiter,
  getRateBucketCountForTests,
  requireFirebaseAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  computePickupEtaEstimate,
  searchHyderabadLocations,
  validatePickupWithinServiceAreas,
} from '../services/locationService.ts';
import { matchEligibleDrivers } from '../services/matchingEngine.ts';
import {
  calculateFareEstimate,
  DEFAULT_HYDERABAD_PRICING_RULES,
} from '../services/pricingEngine.ts';
import {
  evaluateDriverBookingEligibility,
  validateBookingTransition,
} from '../services/stateMachine.ts';
import {
  calculateTripCompletionFare,
  createTripShareToken,
  generateTripOtpChallenge,
  verifyTripOtpChallenge,
  verifyTripShareToken,
} from '../services/tripSafetyService.ts';
import {
  createRazorpayOrderOnGateway,
  createRazorpayRefundOnGateway,
  getRazorpayConfigStatus,
  registerWebhookEventIfNew,
  verifyAndConfirmRazorpayPayment,
  verifyRazorpayWebhookSignature,
} from '../services/paymentService.ts';

export const apiRouter = express.Router();

const estimateLimiter = createRateLimiter(60, 60_000);
const transitionLimiter = createRateLimiter(30, 60_000);

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'drivemithra-platform-api',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    market: {
      country: 'India',
      initialCity: 'Hyderabad',
      state: 'Telangana',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    },
    integrations: {
      firebaseConfigured: true,
      googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    },
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/ready', (_req, res) => {
  res.json({
    ready: true,
    service: 'drivemithra-platform-api',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/config/launch-market', (_req, res) => {
  res.json({
    city: 'Hyderabad',
    state: 'Telangana',
    country: 'India',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    defaultZones: [
      'Banjara Hills',
      'Jubilee Hills',
      'HITEC City',
      'Gachibowli',
      'Madhapur',
      'Kondapur',
      'Secunderabad',
      'Begumpet',
      'Shamshabad Airport',
    ],
    pricingRules: Object.values(DEFAULT_HYDERABAD_PRICING_RULES),
  });
});

apiRouter.get('/locations/search', estimateLimiter, (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  const results = searchHyderabadLocations(query);
  res.json({ results });
});

apiRouter.get('/auth/session', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    authenticated: true,
    user: req.authUser,
  });
});

const estimateSchema = z.object({
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  durationHours: z.number().min(1).max(24),
  pickupHour24: z.number().int().min(0).max(23).optional(),
  ruleOverride: z
    .object({
      baseFareInr: z.number().min(0).max(50000).optional(),
      hourlyRateInr: z.number().min(0).max(10000).optional(),
      includedHours: z.number().int().min(1).max(24).optional(),
      nightSurchargeInr: z.number().min(0).max(5000).optional(),
      platformFeePercent: z.number().min(0).max(40).optional(),
      commissionPercent: z.number().min(0).max(50).optional(),
      gstPercent: z.number().min(0).max(28).optional(),
      cancellationFeeInr: z.number().min(0).max(2000).optional(),
    })
    .optional(),
});

apiRouter.post('/pricing/estimate', estimateLimiter, (req, res) => {
  const parsed = estimateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid pricing estimate parameters.',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  const estimate = calculateFareEstimate(parsed.data);
  res.json({ estimate });
});

const matchDriversSchema = z.object({
  city: z.string().trim().min(2).max(64).default('Hyderabad'),
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  durationHours: z.number().min(1).max(24),
  pickupHour24: z.number().int().min(0).max(23).optional(),
  pickupAddress: z.string().trim().min(4).max(300),
  pickupCoords: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  vehicleTransmission: z.enum(['manual', 'automatic']),
  excludeDriverIds: z.array(z.string().min(1).max(128)).max(50).optional(),
  preferredDriverId: z.string().min(1).max(128).optional(),
  ruleOverride: z
    .object({
      baseFareInr: z.number().min(0).max(50000).optional(),
      hourlyRateInr: z.number().min(0).max(10000).optional(),
      includedHours: z.number().int().min(1).max(24).optional(),
      nightSurchargeInr: z.number().min(0).max(5000).optional(),
      platformFeePercent: z.number().min(0).max(40).optional(),
      commissionPercent: z.number().min(0).max(50).optional(),
      gstPercent: z.number().min(0).max(28).optional(),
      cancellationFeeInr: z.number().min(0).max(2000).optional(),
    })
    .optional(),
  serviceAreas: z
    .array(
      z.object({
        areaId: z.string().min(1),
        city: z.string().min(2),
        zoneName: z.string().min(2),
        centerLat: z.number(),
        centerLng: z.number(),
        radiusKm: z.number(),
        active: z.boolean(),
      }),
    )
    .max(30)
    .optional(),
  candidates: z
    .array(
      z.object({
        driverId: z.string().min(1).max(128),
        fullName: z.string().min(1).max(100),
        experienceYears: z.number().min(0).max(60),
        averageRating: z.number().min(0).max(5),
        totalTrips: z.number().min(0),
        serviceAreas: z.array(z.string()),
        transmissionCapabilities: z.array(z.enum(['manual', 'automatic'])),
        verificationStatus: z.enum(['pending', 'under_review', 'verified', 'rejected', 'suspended']),
        availabilityStatus: z.enum(['offline', 'online', 'busy', 'suspended']),
        city: z.string(),
      }),
    )
    .max(100),
});

apiRouter.post(
  '/bookings/match-drivers',
  transitionLimiter,
  requireFirebaseAuth,
  (req: AuthenticatedRequest, res) => {
    const parsed = matchDriversSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid booking dispatch matching payload.',
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
      return;
    }

    const data = parsed.data;
    const areaCheck = validatePickupWithinServiceAreas(
      data.pickupAddress,
      data.pickupCoords,
      data.serviceAreas,
    );

    const estimate = calculateFareEstimate({
      bookingType: data.bookingType,
      durationHours: data.durationHours,
      pickupHour24: data.pickupHour24,
      ruleOverride: data.ruleOverride,
    });

    if (!areaCheck.supported) {
      res.status(422).json({
        error: {
          code: 'OUTSIDE_SERVICE_AREA',
          message: areaCheck.reason || 'Pickup location is outside active service zones.',
        },
        areaCheck,
        estimate,
      });
      return;
    }

    const matchedDrivers = matchEligibleDrivers({
      city: data.city,
      pickupZone: areaCheck.matchedZone,
      pickupCoords: areaCheck.coordinates,
      vehicleTransmission: data.vehicleTransmission,
      candidates: data.candidates,
      excludeDriverIds: data.excludeDriverIds,
      preferredDriverId: data.preferredDriverId,
      maxResults: 5,
    });

    const now = Date.now();
    const requestTtlMs = data.bookingType === 'scheduled' ? 15 * 60_000 : 120_000;
    const matchingTtlMs = data.bookingType === 'scheduled' ? 30 * 60_000 : 5 * 60_000;

    res.json({
      uid: req.authUser?.uid,
      areaCheck,
      estimate,
      matchedDrivers,
      requestExpiresAtMs: now + requestTtlMs,
      matchingExpiresAtMs: now + matchingTtlMs,
    });
  },
);

const cancelPreviewSchema = z.object({
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  bookingStatus: z.string(),
  cancellationFeeInr: z.number().min(0).max(5000).optional(),
});

apiRouter.post(
  '/bookings/cancellation-preview',
  estimateLimiter,
  requireFirebaseAuth,
  (req, res) => {
    const parsed = cancelPreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid cancellation preview payload.' },
      });
      return;
    }

    const rule = DEFAULT_HYDERABAD_PRICING_RULES[parsed.data.bookingType];
    const configuredFee = parsed.data.cancellationFeeInr ?? rule.cancellationFeeInr;
    const isPostAccept =
      parsed.data.bookingStatus === 'accepted' || parsed.data.bookingStatus === 'driver_arriving';

    res.json({
      cancellationFeeInr: isPostAccept ? configuredFee : 0,
      policyNote: isPostAccept
        ? `A ₹${configuredFee} dispatch fee applies because a verified driver has already accepted this booking.`
        : 'Free cancellation applies while your booking is awaiting driver acceptance.',
    });
  },
);

const transitionSchema = z.object({
  from: z.enum([
    'requested',
    'matching',
    'accepted',
    'driver_arriving',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'expired',
    'rejected',
    'payment_pending',
    'payment_completed',
    'payment_failed',
    'refund_pending',
    'refunded',
  ]),
  to: z.enum([
    'requested',
    'matching',
    'accepted',
    'driver_arriving',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'expired',
    'rejected',
    'payment_pending',
    'payment_completed',
    'payment_failed',
    'refund_pending',
    'refunded',
  ]),
  actorRole: z.enum(['customer', 'driver', 'admin', 'super_admin']),
  otpVerified: z.boolean().optional(),
  driverAssigned: z.boolean().optional(),
  driverVerified: z.boolean().optional(),
});

const driverEligibilitySchema = z.object({
  verificationStatus: z.enum(['pending', 'under_review', 'verified', 'rejected', 'suspended']),
  availabilityStatus: z.enum(['offline', 'online', 'busy', 'suspended']),
});

apiRouter.post(
  '/drivers/eligibility',
  transitionLimiter,
  requireFirebaseAuth,
  (req: AuthenticatedRequest, res) => {
    const parsed = driverEligibilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid driver status payload.',
        },
      });
      return;
    }

    const result = evaluateDriverBookingEligibility(
      parsed.data.verificationStatus,
      parsed.data.availabilityStatus,
    );
    res.json({
      ...result,
      uid: req.authUser?.uid,
    });
  },
);

apiRouter.post(
  '/bookings/validate-transition',
  transitionLimiter,
  requireFirebaseAuth,
  (req: AuthenticatedRequest, res) => {
    const parsed = transitionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid transition payload.',
        },
      });
      return;
    }

    const result = validateBookingTransition(parsed.data);
    res.json({
      ...result,
      verifiedActorUid: req.authUser?.uid,
    });
  },
);

const tripEtaSchema = z.object({
  driverLat: z.number().min(-90).max(90),
  driverLng: z.number().min(-180).max(180),
  targetLat: z.number().min(-90).max(90),
  targetLng: z.number().min(-180).max(180),
});

apiRouter.post('/trips/eta', estimateLimiter, requireFirebaseAuth, (req, res) => {
  const parsed = tripEtaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid GPS coordinates for ETA calculation.' },
    });
    return;
  }
  const eta = computePickupEtaEstimate(
    parsed.data.driverLat,
    parsed.data.driverLng,
    parsed.data.targetLat,
    parsed.data.targetLng,
  );
  res.json(eta);
});

const otpRateLimiter = createRateLimiter(20, 60_000);

const generateOtpSchema = z.object({
  bookingId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
});

apiRouter.post('/trips/otp/generate', otpRateLimiter, requireFirebaseAuth, (req, res) => {
  const parsed = generateOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Valid bookingId is required for OTP generation.' },
    });
    return;
  }

  const challenge = generateTripOtpChallenge(parsed.data.bookingId);
  res.json(challenge);
});

const verifyOtpSchema = z.object({
  bookingId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  enteredOtp: z.string().trim().min(1).max(10),
  pickupOtpHash: z.string().trim().min(32).max(128),
  otpSalt: z.string().trim().min(16).max(128),
  otpExpiresAtMs: z.number().finite(),
  otpChallengeSignature: z.string().trim().min(32).max(128),
  otpAttempts: z.number().int().min(0).max(20).default(0),
  otpVerified: z.boolean().default(false),
});

apiRouter.post('/trips/otp/verify', otpRateLimiter, requireFirebaseAuth, (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid OTP verification payload.' },
    });
    return;
  }

  const result = verifyTripOtpChallenge(parsed.data);
  if (!result.verified) {
    res.status(422).json(result);
    return;
  }

  res.json(result);
});

const completeSummarySchema = z.object({
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  estimatedDurationHours: z.number().min(1).max(24),
  startedAtMs: z.number().finite(),
  completedAtMs: z.number().finite(),
  pickupHour24: z.number().int().min(0).max(23).optional(),
  ruleOverride: z
    .object({
      baseFareInr: z.number().min(0).max(50000).optional(),
      hourlyRateInr: z.number().min(0).max(10000).optional(),
      includedHours: z.number().int().min(1).max(24).optional(),
      nightSurchargeInr: z.number().min(0).max(5000).optional(),
      platformFeePercent: z.number().min(0).max(40).optional(),
      commissionPercent: z.number().min(0).max(50).optional(),
      gstPercent: z.number().min(0).max(28).optional(),
      cancellationFeeInr: z.number().min(0).max(2000).optional(),
    })
    .optional(),
});

apiRouter.post('/trips/complete-summary', transitionLimiter, requireFirebaseAuth, (req, res) => {
  const parsed = completeSummarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid trip completion fare payload.' },
    });
    return;
  }

  const summary = calculateTripCompletionFare(parsed.data);
  res.json(summary);
});

const shareTokenSchema = z.object({
  bookingId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  bookingReference: z.string().trim().min(4).max(32),
  city: z.string().trim().min(2).max(64).default('Hyderabad'),
  vehicleSummary: z.string().trim().min(2).max(120),
  driverName: z.string().trim().min(1).max(100),
  pickupAddress: z.string().trim().min(4).max(300),
  destinationAddress: z.string().trim().max(300).optional(),
  bookingStatus: z.string().trim().min(2).max(40),
  etaMinutes: z.number().min(0).max(600).optional(),
  sharedByName: z.string().trim().max(100).optional(),
});

apiRouter.post('/trips/share-token', estimateLimiter, requireFirebaseAuth, (req, res) => {
  const parsed = shareTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid trip sharing payload.' },
    });
    return;
  }

  const { token, payload } = createTripShareToken(parsed.data);
  res.json({ token, payload });
});

apiRouter.get('/trips/share-verify', estimateLimiter, (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!token) {
    res.status(400).json({ valid: false, reason: 'Missing trip share token.' });
    return;
  }

  const verified = verifyTripShareToken(token);
  if (!verified.valid) {
    res.status(400).json(verified);
    return;
  }
  res.json(verified);
});

apiRouter.get('/payments/razorpay/status', estimateLimiter, requireFirebaseAuth, (_req, res) => {
  res.json(getRazorpayConfigStatus());
});

const pricingOverrideSchema = z
  .object({
    baseFareInr: z.number().min(0).max(50000).optional(),
    hourlyRateInr: z.number().min(0).max(10000).optional(),
    includedHours: z.number().int().min(1).max(24).optional(),
    nightSurchargeInr: z.number().min(0).max(5000).optional(),
    platformFeePercent: z.number().min(0).max(40).optional(),
    commissionPercent: z.number().min(0).max(50).optional(),
    gstPercent: z.number().min(0).max(28).optional(),
    cancellationFeeInr: z.number().min(0).max(2000).optional(),
  })
  .optional();

const createOrderSchema = z.object({
  bookingId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  bookingReference: z.string().trim().min(4).max(32),
  driverId: z.string().trim().max(128).default(''),
  bookingType: z.enum(['hourly', 'one_way', 'round_trip', 'half_day', 'full_day', 'scheduled']),
  billableHours: z.number().min(1).max(24),
  pickupHour24: z.number().int().min(0).max(23).optional(),
  ruleOverride: pricingOverrideSchema,
});

apiRouter.post(
  '/payments/razorpay/create-order',
  transitionLimiter,
  requireFirebaseAuth,
  async (req: AuthenticatedRequest, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid Razorpay order payload.',
          issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      });
      return;
    }

    try {
      const result = await createRazorpayOrderOnGateway({
        bookingId: parsed.data.bookingId,
        bookingReference: parsed.data.bookingReference,
        driverId: parsed.data.driverId,
        bookingType: parsed.data.bookingType,
        billableHours: parsed.data.billableHours,
        pickupHour24: parsed.data.pickupHour24,
        ruleOverride: parsed.data.ruleOverride,
        customerId: req.authUser!.uid,
      });

      if (!result.configured) {
        res.status(503).json(result);
        return;
      }

      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: {
          code: 'GATEWAY_ERROR',
          message: err instanceof Error ? err.message : 'Unable to create Razorpay order.',
        },
      });
    }
  },
);

const verifyPaymentSchema = z.object({
  bookingId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  razorpayOrderId: z.string().trim().min(4).max(128),
  razorpayPaymentId: z.string().trim().min(4).max(128),
  razorpaySignature: z.string().trim().min(16).max(256),
  orderAttestation: z.string().trim().min(16).max(4096),
});

apiRouter.post(
  '/payments/razorpay/verify',
  transitionLimiter,
  requireFirebaseAuth,
  async (req: AuthenticatedRequest, res) => {
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid payment verification payload.' },
      });
      return;
    }

    try {
      const result = await verifyAndConfirmRazorpayPayment({
        ...parsed.data,
        customerId: req.authUser!.uid,
      });

      if (!result.verified) {
        res.status(422).json(result);
        return;
      }

      res.json(result);
    } catch (err) {
      res.status(502).json({
        verified: false,
        reason: err instanceof Error ? err.message : 'Gateway verification error.',
      });
    }
  },
);

apiRouter.post('/payments/razorpay/webhook', estimateLimiter, (req, res) => {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
  if (!webhookSecret) {
    res.status(503).json({
      received: false,
      code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      message: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
    });
    return;
  }

  const signatureHeader = String(req.headers['x-razorpay-signature'] ?? '');
  const rawBody =
    (req as express.Request & { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});

  if (!verifyRazorpayWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    res.status(401).json({
      received: false,
      code: 'INVALID_WEBHOOK_SIGNATURE',
      message: 'Webhook HMAC signature verification failed.',
    });
    return;
  }

  const eventName = String(req.body?.event ?? 'unknown');
  const paymentEntity = req.body?.payload?.payment?.entity ?? {};
  const refundEntity = req.body?.payload?.refund?.entity ?? {};
  const gatewayPaymentId = String(paymentEntity.id ?? refundEntity.payment_id ?? '');
  const gatewayOrderId = String(paymentEntity.order_id ?? '');
  const headerEventId = String(req.headers['x-razorpay-event-id'] ?? '');
  const dedupeKey = headerEventId || `${eventName}:${gatewayOrderId}:${gatewayPaymentId}`;

  const isNew = registerWebhookEventIfNew(dedupeKey);
  res.json({
    received: true,
    duplicate: !isNew,
    event: eventName,
    gatewayOrderId,
    gatewayPaymentId,
    status: String(paymentEntity.status ?? refundEntity.status ?? ''),
  });
});

const refundSchema = z.object({
  gatewayPaymentId: z.string().trim().min(4).max(128),
  amountInr: z.number().min(1).max(100000),
  reason: z.string().trim().min(3).max(300),
});

apiRouter.post(
  '/payments/razorpay/refund',
  transitionLimiter,
  requireFirebaseAuth,
  async (req: AuthenticatedRequest, res) => {
    const parsed = refundSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid refund request payload.' },
      });
      return;
    }

    if (
      !isSuperAdminRequest(req) &&
      (!hasApiWorkspaceAccess(req, 'admin') || !hasApiPermission(req, 'manage_finance'))
    ) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Verified admin access with manage_finance permission is required to execute gateway refunds.',
        },
      });
      return;
    }

    try {
      const result = await createRazorpayRefundOnGateway(parsed.data);
      if (!result.configured) {
        res.status(503).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: {
          code: 'GATEWAY_ERROR',
          message: err instanceof Error ? err.message : 'Unable to process Razorpay refund.',
        },
      });
    }
  },
);

type ApiPrivilegedWorkspace = 'operations' | 'owner' | 'admin' | 'developer';

function parseEmailAllowlist(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase();
    if (email) out.add(email);
  }
  return out;
}

function getBootstrapAdminEmail(): string {
  return (process.env.BOOTSTRAP_ADMIN_EMAIL || 'tharurs990@gmail.com')
    .trim()
    .toLowerCase();
}

function isSuperAdminRequest(req: AuthenticatedRequest): boolean {
  const email = req.authUser?.email?.toLowerCase() ?? '';
  return Boolean(email && email === getBootstrapAdminEmail() && req.authUser?.emailVerified === true);
}

function hasApiWorkspaceAccess(
  req: AuthenticatedRequest,
  workspace: ApiPrivilegedWorkspace,
): boolean {
  if (isSuperAdminRequest(req)) return true;
  if (!req.authUser?.emailVerified) return false;

  const claimWorkspaces = req.authUser.claims?.workspaces;
  if (Array.isArray(claimWorkspaces) && claimWorkspaces.includes(workspace)) {
    return true;
  }

  const email = req.authUser.email?.toLowerCase() ?? '';
  if (!email) return false;
  const envMap: Record<ApiPrivilegedWorkspace, string | undefined> = {
    operations: process.env.STAFF_OPERATIONS_EMAILS,
    owner: process.env.STAFF_OWNER_EMAILS,
    admin: process.env.STAFF_ADMIN_EMAILS,
    developer: process.env.STAFF_DEVELOPER_EMAILS,
  };
  return parseEmailAllowlist(envMap[workspace]).has(email);
}

function hasApiPermission(
  req: AuthenticatedRequest,
  permission: string,
): boolean {
  if (isSuperAdminRequest(req)) return true;
  const claimPerms = req.authUser?.claims?.permissions;
  if (Array.isArray(claimPerms)) {
    return claimPerms.includes(permission);
  }
  // When using env-configured email allowlists without custom permission claims, fall back to workspace gate.
  return true;
}

function isVerifiedAdminRequest(req: AuthenticatedRequest): boolean {
  if (isSuperAdminRequest(req)) return true;
  const hasWorkspace =
    hasApiWorkspaceAccess(req, 'developer') || hasApiWorkspaceAccess(req, 'admin');
  return hasWorkspace && hasApiPermission(req, 'view_diagnostics');
}

apiRouter.get(
  '/system/diagnostics',
  estimateLimiter,
  requireFirebaseAuth,
  (req: AuthenticatedRequest, res) => {
    if (!isVerifiedAdminRequest(req)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Verified admin or developer access is required for system diagnostics.',
        },
      });
      return;
    }

    const mem = process.memoryUsage();
    const rzpStatus = getRazorpayConfigStatus();
    const mapsServerKeyPresent = Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
    const mapsClientKeyPresent = Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
    const webhookSecretConfigured = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim());
    const tripShareSecretConfigured = Boolean(process.env.TRIP_SHARE_SECRET?.trim());

    res.json({
      service: 'drivemithra-platform-api',
      environment: process.env.NODE_ENV || 'development',
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      memory: {
        rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
        heapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
      },
      rateLimiter: {
        activeBuckets: getRateBucketCountForTests(),
        maxBuckets: 2000,
      },
      integrations: {
        firebaseAuthVerified: true,
        firestoreConfigured: true,
        googleMapsServerConfigured: mapsServerKeyPresent,
        googleMapsClientConfigured: mapsClientKeyPresent,
        razorpayConfigured: rzpStatus.configured,
        razorpayMode: rzpStatus.mode,
        razorpayWebhookSecretConfigured: webhookSecretConfigured,
        tripShareSigningConfigured: tripShareSecretConfigured,
      },
      security: {
        secretExposureProtection: 'masked_booleans_only',
        adminAuthMode: 'unified_rbac_token_verified',
        webhookHmacEnforced: webhookSecretConfigured,
      },
      timestamp: new Date().toISOString(),
    });
  },
);
