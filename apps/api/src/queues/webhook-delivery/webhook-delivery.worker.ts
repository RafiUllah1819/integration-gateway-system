import { Worker } from 'bullmq';
import { getBullMQConnection } from '../connections';
import { QUEUE_WEBHOOK_DELIVERY, WEBHOOK_DELIVERY_CONCURRENCY, WEBHOOK_MAX_ATTEMPTS } from '../../config/constants';
import { logger } from '../../lib/logger';
import { deliverWebhook, handleDeliveryExhausted } from './webhook-delivery.processor';
import { WebhookDeliveryPayload } from './webhook-delivery.queue';

export function startWebhookDeliveryWorker(): Worker<WebhookDeliveryPayload> {
  const worker = new Worker<WebhookDeliveryPayload>(QUEUE_WEBHOOK_DELIVERY, deliverWebhook, {
    connection: getBullMQConnection(),
    concurrency: WEBHOOK_DELIVERY_CONCURRENCY,
  });

  worker.on('active', (job) => {
    logger.debug('Webhook delivery worker picked up job', {
      webhookDeliveryId: job.data.webhookDeliveryId,
      attempt: job.attemptsMade + 1,
    });
  });

  worker.on('completed', (job) => {
    logger.info('Webhook delivery completed', {
      webhookDeliveryId: job.data.webhookDeliveryId,
    });
  });

  // `failed` fires on every failed attempt (not only the last), so we must
  // check whether all attempts are used up before calling handleDeliveryExhausted.
  worker.on('failed', async (job, err) => {
    if (!job) {
      logger.error('Webhook failed event with no job data', { error: err.message });
      return;
    }

    const allAttemptsUsed = job.attemptsMade >= WEBHOOK_MAX_ATTEMPTS;

    if (allAttemptsUsed) {
      await handleDeliveryExhausted(job, err).catch((handlerErr: Error) =>
        logger.error('Error inside exhausted handler', {
          webhookDeliveryId: job.data.webhookDeliveryId,
          error: handlerErr.message,
        }),
      );
    } else {
      logger.warn('Webhook delivery attempt failed — will retry', {
        webhookDeliveryId: job.data.webhookDeliveryId,
        attempt: job.attemptsMade,
        remainingAttempts: WEBHOOK_MAX_ATTEMPTS - job.attemptsMade,
        error: err.message,
      });
    }
  });

  // Fires when a job was active but the worker process died.
  // With at-least-once semantics BullMQ will requeue it; log for alerting.
  worker.on('stalled', (bullJobId) => {
    logger.warn('Webhook delivery job stalled — will be requeued', { bullJobId });
  });

  worker.on('error', (err) => {
    logger.error('Webhook delivery worker error', { error: err.message, stack: err.stack });
  });

  logger.info('Webhook delivery worker started', {
    concurrency: WEBHOOK_DELIVERY_CONCURRENCY,
    maxAttempts: WEBHOOK_MAX_ATTEMPTS,
  });

  return worker;
}
