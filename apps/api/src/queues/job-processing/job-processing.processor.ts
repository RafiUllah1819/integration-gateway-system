import { v4 as uuidv4 } from 'uuid';
import { Job as BullJob } from 'bullmq';
import { JobStatus } from '../../types/db';
import { logger } from '../../lib/logger';
import {
  PROCESSING_DELAY_MIN_MS,
  PROCESSING_DELAY_MAX_MS,
  PROCESSING_FAILURE_RATE,
  WEBHOOK_EVENT,
} from '../../config/constants';
import { updateJobStatus, findJobWithPartner } from '../../modules/jobs/jobs.repository';
import { buildAndStoreReport } from '../../modules/reports/reports.service';
import { buildWebhookPayload, createDelivery } from '../../modules/webhooks/webhooks.service';
import { enqueueWebhookDelivery } from '../webhook-delivery/webhook-delivery.queue';
import { JobProcessingPayload } from './job-processing.queue';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function simulatedDelay(): Promise<void> {
  const ms =
    PROCESSING_DELAY_MIN_MS +
    Math.random() * (PROCESSING_DELAY_MAX_MS - PROCESSING_DELAY_MIN_MS);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function dispatchWebhook(
  event: (typeof WEBHOOK_EVENT)[keyof typeof WEBHOOK_EVENT],
  jobId: string,
  partnerId: string,
  metadata: Record<string, unknown>,
  reportUrl?: string,
  reportExpiresAt?: string,
  error?: string,
): Promise<void> {
  // Pre-generate the delivery ID so it can be embedded in the payload's `id`
  // field before the DB row exists. Without this the stored payload always
  // contains `id: ""`.
  const deliveryId = uuidv4();

  const payload = buildWebhookPayload({
    deliveryId,
    event,
    jobId,
    partnerId,
    metadata,
    reportUrl,
    reportExpiresAt,
    error,
  });

  await createDelivery(deliveryId, jobId, partnerId, event, payload);
  await enqueueWebhookDelivery(deliveryId);
}

// ---------------------------------------------------------------------------
// processJob — main processor function passed to the BullMQ Worker
// ---------------------------------------------------------------------------

export async function processJob(bullJob: BullJob<JobProcessingPayload>): Promise<void> {
  const { jobId } = bullJob.data;
  logger.info('Job processing started', { jobId, attempt: bullJob.attemptsMade + 1 });

  await updateJobStatus(jobId, JobStatus.PROCESSING);

  // Simulated processing delay: 2–10 seconds
  await simulatedDelay();

  // Simulated failure: 10% of jobs fail after the delay but before any
  // side-effecting work. Throwing here lets BullMQ catch the error and fire
  // the `failed` event, which calls handleJobFailure below.
  if (Math.random() < PROCESSING_FAILURE_RATE) {
    throw new Error('Simulated processing failure');
  }

  // Generate PDF and persist report + initial download token.
  // Returns partnerId and metadata directly so we don't need a second
  // findJobWithPartner query to build the webhook payload.
  const { downloadUrl, expiresAt, partnerId, metadata } = await buildAndStoreReport(jobId);

  await updateJobStatus(jobId, JobStatus.COMPLETED, { completedAt: new Date() });

  await dispatchWebhook(
    WEBHOOK_EVENT.JOB_COMPLETED,
    jobId,
    partnerId,
    metadata,
    downloadUrl,
    expiresAt.toISOString(),
  );

  logger.info('Job processing complete', { jobId });
}

// ---------------------------------------------------------------------------
// handleJobFailure — called by the worker's `failed` event handler
// ---------------------------------------------------------------------------

export async function handleJobFailure(
  bullJob: BullJob<JobProcessingPayload>,
  err: Error,
): Promise<void> {
  const { jobId } = bullJob.data;
  logger.error('Job processing failed permanently', {
    jobId,
    attempt: bullJob.attemptsMade,
    error: err.message,
  });

  await updateJobStatus(jobId, JobStatus.FAILED, { errorMessage: err.message });

  // Fetch job to get partnerId + metadata for the webhook payload.
  // This is the only query needed here since buildAndStoreReport was never
  // reached (failure is thrown before any report work).
  const job = await findJobWithPartner(jobId);
  if (!job) {
    logger.error('Job row missing during failure handling — webhook not sent', { jobId });
    return;
  }

  await dispatchWebhook(
    WEBHOOK_EVENT.JOB_FAILED,
    jobId,
    job.partnerId,
    job.metadata as Record<string, unknown>,
    undefined,
    undefined,
    err.message,
  );

  logger.info('Failure webhook queued', { jobId });
}
