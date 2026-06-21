import { Worker } from 'bullmq';
import { getBullMQConnection } from '../connections';
import { QUEUE_JOB_PROCESSING, JOB_PROCESSING_CONCURRENCY } from '../../config/constants';
import { logger } from '../../lib/logger';
import { processJob, handleJobFailure } from './job-processing.processor';
import { JobProcessingPayload } from './job-processing.queue';

export function startJobProcessingWorker(): Worker<JobProcessingPayload> {
  const worker = new Worker<JobProcessingPayload>(QUEUE_JOB_PROCESSING, processJob, {
    connection: getBullMQConnection(),
    concurrency: JOB_PROCESSING_CONCURRENCY,
  });

  worker.on('active', (job) => {
    logger.debug('Job worker picked up job', { jobId: job.data.jobId });
  });

  worker.on('completed', (job) => {
    logger.info('Job worker completed', { jobId: job.data.jobId });
  });

  // Fires after all retry attempts are exhausted (attempts: 1, so fires on first failure).
  worker.on('failed', async (job, err) => {
    if (!job) {
      logger.error('Worker failed event with no job data', { error: err.message });
      return;
    }
    await handleJobFailure(job, err).catch((handlerErr: Error) =>
      logger.error('Error inside failure handler', {
        jobId: job.data.jobId,
        error: handlerErr.message,
      }),
    );
  });

  // Fires when a job was in-flight but the worker process crashed or timed out.
  // With attempts: 1 the job moves straight to failed, triggering the failed
  // event above. Log here for observability.
  worker.on('stalled', (bullJobId) => {
    logger.warn('Job stalled — worker likely crashed mid-processing', { bullJobId });
  });

  worker.on('error', (err) => {
    logger.error('Job processing worker error', { error: err.message, stack: err.stack });
  });

  logger.info('Job processing worker started', { concurrency: JOB_PROCESSING_CONCURRENCY });
  return worker;
}
