import https from 'https';
import http from 'http';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { signWebhookPayload, decryptSecret } from '../../lib/crypto';
import {
  WEBHOOK_EVENT,
  WebhookEvent,
  WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_BACKOFF_BASE_MS,
  WEBHOOK_TIMEOUT_MS,
  WEBHOOK_RESPONSE_BODY_LIMIT,
} from '../../config/constants';
import * as repo from './webhooks.repository';
import { WebhookPayload } from './webhooks.types';

// ---------------------------------------------------------------------------
// Payload builder
// ---------------------------------------------------------------------------

interface BuildPayloadOptions {
  deliveryId: string;
  event: WebhookEvent;
  jobId: string;
  partnerId: string;
  metadata: Record<string, unknown>;
  reportUrl?: string;
  reportExpiresAt?: string;
  error?: string;
}

export function buildWebhookPayload(opts: BuildPayloadOptions): WebhookPayload {
  return {
    id: opts.deliveryId,
    event: opts.event,
    created_at: new Date().toISOString(),
    data: {
      job_id: opts.jobId,
      partner_id: opts.partnerId,
      status: opts.event === WEBHOOK_EVENT.JOB_COMPLETED ? 'completed' : 'failed',
      metadata: opts.metadata,
      ...(opts.reportUrl
        ? { report_url: opts.reportUrl, report_expires_at: opts.reportExpiresAt }
        : {}),
      ...(opts.error ? { error: opts.error } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Delivery creation
// ---------------------------------------------------------------------------

export async function createDelivery(
  deliveryId: string,
  jobId: string,
  partnerId: string,
  event: WebhookEvent,
  payload: WebhookPayload,
): Promise<void> {
  await repo.createWebhookDelivery({ id: deliveryId, jobId, partnerId, eventType: event, payload });
}

// ---------------------------------------------------------------------------
// Delivery attempt — called by the BullMQ processor on every try
// ---------------------------------------------------------------------------

export async function attemptDelivery(deliveryId: string, attemptsMade: number): Promise<void> {
  const delivery = await repo.findWebhookDeliveryById(deliveryId);
  if (!delivery) throw new Error(`WebhookDelivery ${deliveryId} not found`);

  // Idempotency guard: skip if a previous attempt already succeeded or if all
  // attempts are exhausted. Handles manual requeues and duplicate BullMQ fires.
  if (delivery.status === 'DELIVERED' || delivery.status === 'EXHAUSTED') {
    logger.info('Webhook delivery already in terminal state — skipping', {
      deliveryId,
      status: delivery.status,
    });
    return;
  }

  const { partner } = delivery;

  // Partners without a configured URL get an instant no-op success so the job
  // can complete cleanly without consuming all retry slots.
  if (!partner.webhookUrl) {
    logger.warn('Partner has no webhook URL — marking delivery as skipped', {
      deliveryId,
      partnerId: partner.id,
    });
    await repo.updateWebhookDelivery(deliveryId, {
      status: 'DELIVERED',
      attemptCount: attemptsMade + 1,
      lastAttemptAt: new Date(),
      lastResponseBody: 'No webhook URL configured',
    });
    return;
  }

  const rawSecret = decryptSecret(partner.webhookSecret, env.WEBHOOK_SECRET_ENCRYPTION_KEY);
  const rawBody = JSON.stringify(delivery.payload);
  const bodyBuffer = Buffer.from(rawBody, 'utf8');
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signWebhookPayload(rawSecret, timestamp, rawBody);

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Content-Length': String(bodyBuffer.length),
    'X-Signature': `sha256=${signature}`,
    'X-Timestamp': String(timestamp),
    'X-Delivery-Id': deliveryId,
    'X-Attempt': String(attemptsMade + 1),
  };

  logger.info('Sending webhook', {
    deliveryId,
    partnerId: partner.id,
    url: partner.webhookUrl,
    attempt: attemptsMade + 1,
    event: delivery.eventType,
  });

  const { statusCode, body: responseBody } = await postJson(
    partner.webhookUrl,
    bodyBuffer,
    requestHeaders,
  );

  const success = statusCode >= 200 && statusCode < 300;

  // nextAttemptAt gives ops visibility into when the next retry will fire.
  // BullMQ exponential formula: backoffDelay * 2^attemptsMade (0-indexed).
  const isLastAttempt = attemptsMade + 1 >= WEBHOOK_MAX_ATTEMPTS;
  const nextAttemptAt = success || isLastAttempt
    ? null
    : new Date(Date.now() + WEBHOOK_BACKOFF_BASE_MS * Math.pow(2, attemptsMade));

  await repo.updateWebhookDelivery(deliveryId, {
    status: success ? 'DELIVERED' : 'FAILED',
    attemptCount: attemptsMade + 1,
    lastAttemptAt: new Date(),
    lastStatusCode: statusCode,
    lastResponseBody: responseBody,
    nextAttemptAt,
  });

  if (success) {
    logger.info('Webhook delivered successfully', {
      deliveryId,
      partnerId: partner.id,
      statusCode,
      attempt: attemptsMade + 1,
    });
    return;
  }

  // Non-2xx — throw so BullMQ schedules the next retry (or marks permanently failed)
  logger.warn('Webhook delivery attempt failed', {
    deliveryId,
    partnerId: partner.id,
    statusCode,
    attempt: attemptsMade + 1,
    nextAttemptAt,
  });
  throw new Error(`Webhook returned HTTP ${statusCode}`);
}

// ---------------------------------------------------------------------------
// HTTP POST helper
// ---------------------------------------------------------------------------

function postJson(
  url: string,
  body: Buffer,
  headers: Record<string, string>,
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const lib = parsed.protocol === 'https:' ? https : http;

    const options: http.RequestOptions = {
      hostname: parsed.hostname,
      // Omit port when it matches the protocol default so Node picks the right one
      port: parsed.port ? Number(parsed.port) : undefined,
      // pathname alone drops query strings; use pathname + search for full path
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers,
    };

    const req = lib.request(options, (res) => {
      const chunks: Buffer[] = [];
      let bytesReceived = 0;

      res.on('data', (chunk: Buffer) => {
        // Cap storage to avoid accumulating large error pages into the DB.
        // The response is still consumed in full so the socket closes cleanly.
        const space = WEBHOOK_RESPONSE_BODY_LIMIT - bytesReceived;
        if (space > 0) {
          chunks.push(chunk.subarray(0, space));
        }
        bytesReceived += chunk.length;
      });

      res.on('end', () => {
        resolve({
          statusCode: res.statusCode ?? 0,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });

      res.on('error', reject);
    });

    // Destroy the socket if the server takes too long to respond.
    // The error event fires next, which calls reject.
    req.setTimeout(WEBHOOK_TIMEOUT_MS, () => {
      req.destroy(new Error(`Webhook timed out after ${WEBHOOK_TIMEOUT_MS}ms`));
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
