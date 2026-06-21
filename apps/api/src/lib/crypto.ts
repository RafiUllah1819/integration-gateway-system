import crypto from 'crypto';
import bcrypt from 'bcrypt';
import {
  API_KEY_PREFIX,
  API_KEY_RANDOM_BYTES,
  API_KEY_PREFIX_DISPLAY_LENGTH,
} from '../config/constants';

const BCRYPT_ROUNDS = 12;

export interface GeneratedApiKey {
  raw: string;       // returned to partner once, never stored
  hash: string;      // bcrypt hash stored in DB
  prefix: string;    // stored in DB for O(1) lookup
}

export async function generateApiKey(): Promise<GeneratedApiKey> {
  const randomPart = crypto.randomBytes(API_KEY_RANDOM_BYTES).toString('hex');
  const raw = `${API_KEY_PREFIX}${randomPart}`;
  const prefix = raw.slice(0, API_KEY_PREFIX.length + API_KEY_PREFIX_DISPLAY_LENGTH);
  const hash = await bcrypt.hash(raw, BCRYPT_ROUNDS);
  return { raw, hash, prefix };
}

export async function verifyApiKey(raw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(raw, hash);
}

export function extractApiKeyPrefix(raw: string): string {
  return raw.slice(0, API_KEY_PREFIX.length + API_KEY_PREFIX_DISPLAY_LENGTH);
}

// HMAC-SHA256 for webhook signing
// signed_content = `${timestamp}.${body}`
export function signWebhookPayload(secret: string, timestamp: number, rawBody: string): string {
  const content = `${timestamp}.${rawBody}`;
  return crypto.createHmac('sha256', secret).update(content).digest('hex');
}

export function generateWebhookSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

// AES-256-GCM encrypt/decrypt for webhook secrets stored in DB
export function encryptSecret(plaintext: string, keyHex: string): string {
  const key = Buffer.from(keyHex, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(ciphertext: string, keyHex: string): string {
  const [ivHex, tagHex, encryptedHex] = ciphertext.split(':');
  const key = Buffer.from(keyHex, 'hex');
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted).toString('utf8') + decipher.final('utf8');
}
