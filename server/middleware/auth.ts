import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    return parsed.projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    phoneNumber: string | null;
    claims?: {
      role?: string;
      workspaces?: string[];
      permissions?: string[];
    };
  };
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Missing Bearer authentication token.',
      },
    });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Empty Bearer authentication token.',
      },
    });
    return;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(503).json({
      error: {
        code: 'FIREBASE_NOT_CONFIGURED',
        message: 'Firebase project configuration is missing on the server.',
      },
    });
    return;
  }

  try {
    const decoded: DecodedIdToken = await adminAuth.verifyIdToken(token);
    const rawWorkspaces = Array.isArray(decoded.workspaces)
      ? decoded.workspaces.filter((w): w is string => typeof w === 'string')
      : undefined;
    const rawPermissions = Array.isArray(decoded.permissions)
      ? decoded.permissions.filter((p): p is string => typeof p === 'string')
      : undefined;
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      emailVerified: Boolean(decoded.email_verified),
      phoneNumber: decoded.phone_number ?? null,
      claims: {
        role: typeof decoded.role === 'string' ? decoded.role : undefined,
        workspaces: rawWorkspaces,
        permissions: rawPermissions,
      },
    };
    next();
  } catch {
    res.status(401).json({
      error: {
        code: 'INVALID_TOKEN',
        message: 'Authentication token is invalid or expired.',
      },
    });
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKET_ENTRIES = 2000;

export function pruneRateBuckets(nowMs = Date.now()): number {
  for (const [key, bucket] of rateBuckets.entries()) {
    if (nowMs > bucket.resetAt) {
      rateBuckets.delete(key);
    }
  }
  if (rateBuckets.size > MAX_RATE_BUCKET_ENTRIES) {
    const overflow = rateBuckets.size - MAX_RATE_BUCKET_ENTRIES;
    let removed = 0;
    for (const key of rateBuckets.keys()) {
      rateBuckets.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
  return rateBuckets.size;
}

export function getRateBucketCountForTests(): number {
  return rateBuckets.size;
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    if (rateBuckets.size > MAX_RATE_BUCKET_ENTRIES) {
      pruneRateBuckets(now);
    }
    const existing = rateBuckets.get(key);

    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please wait a moment and try again.',
        },
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
