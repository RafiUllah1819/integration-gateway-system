import { Queue } from 'bullmq';
import { getBullMQConnection } from '../connections';
import { QUEUE_JOB_PROCESSING } from '../../config/constants';

export interface JobProcessingPayload {
  jobId: string;
}

export const jobProcessingQueue = new Queue<JobProcessingPayload>(QUEUE_JOB_PROCESSING, {
  connection: getBullMQConnection(),
  defaultJobOptions: {
    attempts: 1,            // failures are intentional simulation — no auto-retry
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 100 },
  },
});

export async function enqueueJobProcessing(jobId: string): Promise<void> {
  await jobProcessingQueue.add('process', { jobId }, { jobId });
}
