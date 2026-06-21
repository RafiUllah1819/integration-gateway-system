import { Queue } from 'bullmq';
import { getBullMQConnection } from '../connections';
import { QUEUE_WEBHOOK_DELIVERY, WEBHOOK_MAX_ATTEMPTS, WEBHOOK_BACKOFF_BASE_MS } from '../../config/constants';

export interface WebhookDeliveryPayload {
  webhookDeliveryId: string;
}

export const webhookDeliveryQueue = new Queue<WebhookDeliveryPayload>(QUEUE_WEBHOOK_DELIVERY, {
  connection: getBullMQConnection(),
  defaultJobOptions: {
    attempts: WEBHOOK_MAX_ATTEMPTS,
    backoff: {
      type: 'exponential',
      delay: WEBHOOK_BACKOFF_BASE_MS,
    },
    removeOnComplete: true,
    removeOnFail: false, // retain for inspection
  },
});

export async function enqueueWebhookDelivery(webhookDeliveryId: string): Promise<void> {
  await webhookDeliveryQueue.add('deliver', { webhookDeliveryId });
}
