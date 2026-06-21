// Queue names
export const QUEUE_JOB_PROCESSING = 'job-processing';
export const QUEUE_WEBHOOK_DELIVERY = 'webhook-delivery';

// Worker concurrency
export const JOB_PROCESSING_CONCURRENCY = 5;
export const WEBHOOK_DELIVERY_CONCURRENCY = 10;

// Job processing simulation
export const PROCESSING_DELAY_MIN_MS = 2_000;
export const PROCESSING_DELAY_MAX_MS = 10_000;
export const PROCESSING_FAILURE_RATE = 0.1; // 10%

// Webhook retry (exponential backoff, base 1 minute)
// Schedule: immediate → 1 min → 2 min → 4 min → 8 min → 16 min
export const WEBHOOK_MAX_ATTEMPTS = 6;
export const WEBHOOK_BACKOFF_BASE_MS = 60_000;
export const WEBHOOK_TIMEOUT_MS = 10_000;
export const WEBHOOK_RESPONSE_BODY_LIMIT = 4_096; // bytes stored per attempt in DB

// API key format: "igs_" + 40 hex chars
export const API_KEY_PREFIX = 'igs_';
export const API_KEY_RANDOM_BYTES = 20;
export const API_KEY_PREFIX_DISPLAY_LENGTH = 8; // chars after "igs_" stored for lookup

// Rate limiting (per partner, sliding window)
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 100;

// Allowed upload MIME types
export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

// Webhook events
export const WEBHOOK_EVENT = {
  JOB_COMPLETED: 'job.completed',
  JOB_FAILED: 'job.failed',
} as const;

export type WebhookEvent = (typeof WEBHOOK_EVENT)[keyof typeof WEBHOOK_EVENT];
