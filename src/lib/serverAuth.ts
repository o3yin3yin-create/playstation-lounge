import crypto from 'crypto';
import { UserRole } from '../types';

/**
 * Server-only authentication helpers.
 *
 * Secrets come from the environment. Nothing in this file may contain a usable
 * credential or signing key, because the repository is public.
 */

const MIN_SECRET_LENGTH = 32;

/**
 * Resolve the HMAC key used to sign session cookies.
 *
 * 1. AUTH_SIGNING_SECRET (preferred, set it on Vercel).
 * 2. A key derived from SUPABASE_SERVICE_ROLE_KEY, so multi-instance deploys
 *    still validate each other's tokens without an extra variable.
 * 3. An ephemeral random key: everything still works, but every restart and
 *    every serverless instance signs its own tokens, so admins get logged out.
 */
function resolveSigningSecret(): { secret: string; source: 'env' | 'service-role' | 'ephemeral' } {
  const fromEnv = (process.env.AUTH_SIGNING_SECRET || '').trim();
  if (fromEnv.length >= MIN_SECRET_LENGTH) {
    return { secret: fromEnv, source: 'env' };
  }
  if (fromEnv.length > 0) {
    console.warn(
      `[auth] AUTH_SIGNING_SECRET is set but shorter than ${MIN_SECRET_LENGTH} characters; ignoring it.`
    );
  }

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (serviceRoleKey.length >= MIN_SECRET_LENGTH) {
    return {
      secret: crypto.createHmac('sha256', serviceRoleKey).update('clash-session-signing').digest('hex'),
      source: 'service-role',
    };
  }

  console.warn(
    '[auth] AUTH_SIGNING_SECRET is not set. Using an ephemeral signing key: sessions will not survive a restart. Set AUTH_SIGNING_SECRET on Vercel.'
  );
  return { secret: crypto.randomBytes(48).toString('hex'), source: 'ephemeral' };
}

const signing = resolveSigningSecret();
const SERVER_SECRET = signing.secret;

export const signingSecretSource = signing.source;

// ---------------------------------------------------------------------------
// Password hashing (scrypt, salted, never reversible)
// ---------------------------------------------------------------------------

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function isPasswordHash(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.startsWith('scrypt$') && value.split('$').length === 3;
}

export function verifyPasswordHash(password: string, storedHash: string | undefined | null): boolean {
  if (!password || !isPasswordHash(storedHash)) return false;
  const [, salt, expectedHex] = (storedHash as string).split('$');
  if (!salt || !expectedHex) return false;

  try {
    const candidate = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length !== candidate.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// In-memory rate limiting for login attempts
// ---------------------------------------------------------------------------

interface RateLimitRecord {
  attempts: number;
  firstAttempt: number;
  blockedUntil: number;
}

const rateLimitMap = new Map<string, RateLimitRecord>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60 * 1000; // 1 minute window
const BLOCK_DURATION_MS = 2 * 60 * 1000; // 2 minutes block after 5 failed attempts

export function checkRateLimit(ipOrIdentifier: string): {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const record = rateLimitMap.get(ipOrIdentifier);

  if (!record) {
    return { allowed: true, remainingAttempts: MAX_ATTEMPTS };
  }

  if (record.blockedUntil > now) {
    const retryAfter = Math.ceil((record.blockedUntil - now) / 1000);
    return { allowed: false, remainingAttempts: 0, retryAfterSeconds: retryAfter };
  }

  if (now - record.firstAttempt > WINDOW_MS) {
    rateLimitMap.delete(ipOrIdentifier);
    return { allowed: true, remainingAttempts: MAX_ATTEMPTS };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    record.blockedUntil = now + BLOCK_DURATION_MS;
    const retryAfter = Math.ceil(BLOCK_DURATION_MS / 1000);
    return { allowed: false, remainingAttempts: 0, retryAfterSeconds: retryAfter };
  }

  return { allowed: true, remainingAttempts: MAX_ATTEMPTS - record.attempts };
}

export function recordFailedAttempt(ipOrIdentifier: string): void {
  const now = Date.now();
  const record = rateLimitMap.get(ipOrIdentifier);

  if (!record || now - record.firstAttempt > WINDOW_MS) {
    rateLimitMap.set(ipOrIdentifier, {
      attempts: 1,
      firstAttempt: now,
      blockedUntil: 0,
    });
  } else {
    record.attempts += 1;
    if (record.attempts >= MAX_ATTEMPTS) {
      record.blockedUntil = now + BLOCK_DURATION_MS;
    }
  }
}

export function clearRateLimit(ipOrIdentifier: string): void {
  rateLimitMap.delete(ipOrIdentifier);
}

// ---------------------------------------------------------------------------
// Session tokens (HMAC signed, stateless)
// ---------------------------------------------------------------------------

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function createSessionToken(role: 'admin' | 'it'): string {
  const issuedAt = Date.now();
  const expiresAt = issuedAt + TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${role}:${issuedAt}:${expiresAt}:${nonce}`;

  const signature = crypto.createHmac('sha256', SERVER_SECRET).update(payload).digest('hex');

  return Buffer.from(`${payload}:${signature}`).toString('base64url');
}

export function verifySessionToken(token: string): { valid: boolean; role: 'admin' | 'it' | 'guest' } {
  if (!token || typeof token !== 'string') {
    return { valid: false, role: 'guest' };
  }

  try {
    const raw = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = raw.split(':');
    if (parts.length !== 5) {
      return { valid: false, role: 'guest' };
    }

    const [role, issuedAtStr, expiresAtStr, nonce, signature] = parts;
    if (role !== 'admin' && role !== 'it') {
      return { valid: false, role: 'guest' };
    }

    const expiresAt = parseInt(expiresAtStr, 10);
    if (isNaN(expiresAt) || Date.now() > expiresAt) {
      return { valid: false, role: 'guest' };
    }

    const payload = `${role}:${issuedAtStr}:${expiresAtStr}:${nonce}`;
    const expectedSignature = crypto.createHmac('sha256', SERVER_SECRET).update(payload).digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    const actualBuf = Buffer.from(signature, 'hex');

    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return { valid: false, role: 'guest' };
    }

    return { valid: true, role: role as 'admin' | 'it' };
  } catch {
    return { valid: false, role: 'guest' };
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

export function extractTokenFromRequest(req: Request): string | null {
  // 1. From Cookie header
  const cookieHeader = req.headers.get('cookie') || '';
  const cookies = cookieHeader.split(';').map((c) => c.trim());
  for (const c of cookies) {
    if (c.startsWith('clash_auth_token=')) {
      return decodeURIComponent(c.substring('clash_auth_token='.length));
    }
  }

  // 2. From Authorization header
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring('Bearer '.length).trim();
  }

  return null;
}

export function authenticateRequest(req: Request): { authenticated: boolean; role: UserRole } {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return { authenticated: false, role: 'guest' };
  }
  const verified = verifySessionToken(token);
  return { authenticated: verified.valid, role: verified.role };
}
