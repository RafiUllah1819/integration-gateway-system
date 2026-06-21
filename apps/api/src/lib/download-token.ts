import crypto from 'crypto';
import { env } from '../config/env';

export interface IssuedToken {
  raw: string;   // sent to client once, never stored
  hash: string;  // SHA-256 hex, stored in DB
  expiresAt: Date;
}

export function issueDownloadToken(): IssuedToken {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = hashToken(raw);
  const expiresAt = new Date(Date.now() + env.DOWNLOAD_TOKEN_TTL_SECONDS * 1000);
  return { raw, hash, expiresAt };
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
