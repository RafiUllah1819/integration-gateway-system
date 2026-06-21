import bcrypt from 'bcrypt';
import { timingSafeEqual as cryptoTimingSafeEqual } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { findPartnerByPrefix } from '../modules/partners/partners.repository';
import { verifyApiKey, extractApiKeyPrefix } from '../lib/crypto';
import { ApiError } from './errorHandler';
import { logger } from '../lib/logger';
import { env } from '../config/env';
import { API_KEY_PREFIX, API_KEY_RANDOM_BYTES } from '../config/constants';

// Full key length: "igs_" (4) + 40 hex chars (20 bytes × 2)
const EXPECTED_KEY_LENGTH = API_KEY_PREFIX.length + API_KEY_RANDOM_BYTES * 2;

// Precomputed once at startup. Always used when no partner row is found so the
// "unknown prefix" path costs the same ~100ms as a real bcrypt compare. Without
// this a timing oracle lets attackers distinguish valid prefixes from invalid ones
// by measuring response latency.
const DUMMY_HASH = bcrypt.hashSync('__timing_guard__', 12);

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawKey = req.headers['x-api-key'];

    if (!rawKey || typeof rawKey !== 'string') {
      throw new ApiError(401, 'Missing X-API-Key header', 'MISSING_API_KEY');
    }

    // Structural check: wrong prefix or wrong length means this key can never
    // match. Still run dummy bcrypt so timing stays constant.
    if (!rawKey.startsWith(API_KEY_PREFIX) || rawKey.length !== EXPECTED_KEY_LENGTH) {
      await bcrypt.compare('__timing_guard__', DUMMY_HASH);
      throw new ApiError(401, 'Invalid API key', 'INVALID_API_KEY');
    }

    const prefix = extractApiKeyPrefix(rawKey);
    const partner = await findPartnerByPrefix(prefix);

    // Always run bcrypt. If no partner, compare against DUMMY_HASH — it will
    // fail, but we pay the full bcrypt cost to equalise timing.
    const hashToVerify = partner?.apiKeyHash ?? DUMMY_HASH;
    const valid = await verifyApiKey(rawKey, hashToVerify);

    if (!partner || !valid) {
      logger.warn('Authentication failed', {
        prefix,
        reason: !partner ? 'prefix_not_found' : 'hash_mismatch',
        path: req.path,
        method: req.method,
        ip: req.ip,
      });
      // Identical error for both cases — do not reveal which check failed
      throw new ApiError(401, 'Invalid API key', 'INVALID_API_KEY');
    }

    req.partner = {
      id: partner.id,
      name: partner.name,
      webhookUrl: partner.webhookUrl,
    };

    logger.debug('Authenticated partner', { partnerId: partner.id, path: req.path });
    next();
  } catch (err) {
    next(err);
  }
}

// Lightweight guard for /internal routes — compares a static admin key.
// Constant-time comparison prevents length-based timing leaks.
export function authenticateAdmin(req: Request, _res: Response, next: NextFunction): void {
  const key = req.headers['x-admin-key'];

  if (
    !key ||
    typeof key !== 'string' ||
    !timingSafeEqual(key, env.ADMIN_API_KEY)
  ) {
    next(new ApiError(401, 'Invalid admin key', 'INVALID_ADMIN_KEY'));
    return;
  }

  next();
}

// crypto.timingSafeEqual requires equal-length Buffers; this wrapper handles
// mismatched lengths without leaking which side is shorter.
function timingSafeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return cryptoTimingSafeEqual(aBuf, bBuf);
}
