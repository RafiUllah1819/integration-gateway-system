import { Job as BullJob } from 'bullmq';
import { logger } from '../../lib/logger';
import { attemptDelivery } from '../../modules/webhooks/webhooks.service';
import { updateWebhookDelivery } from '../../modules/webhooks/webhooks.repository';
import { WebhookDeliveryPayload } from './webhook-delivery.queue';

export async function deliverWebhook(bullJob: BullJob<WebhookDeliveryPayload>): Promise<void> {
  const { webhookDeliveryId } = bullJob.data;

  logger.info('Webhook delivery attempt', {
    webhookDeliveryId,
    attempt: bullJob.attemptsMade + 1,
    maxAttempts: bullJob.opts.attempts,
  });

  // Pass attemptsMade so the service can compute nextAttemptAt and log
  // a human-readable attempt number without re-fetching the BullMQ job.
  await attemptDelivery(webhookDeliveryId, bullJob.attemptsMade);
}

export async function handleDeliveryExhausted(
  bullJob: BullJob<WebhookDeliveryPayload>,
  err: Error,
): Promise<void> {
  const { webhookDeliveryId } = bullJob.data;

  logger.error('Webhook delivery exhausted all attempts', {
    webhookDeliveryId,
    totalAttempts: bullJob.attemptsMade,
    finalError: err.message,
  });

  await updateWebhookDelivery(webhookDeliveryId, {
    status: 'EXHAUSTED',
    nextAttemptAt: null,
  });
}
