import { v4 as uuidv4 } from 'uuid';
import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../../middleware/errorHandler';
import { JobStatus } from '../../types/db';
import { ListJobsQuerySchema } from './jobs.types';
import { listAllJobs, findJobByIdAdmin } from './jobs.repository';
import {
  listWebhookDeliveriesForJob,
  createWebhookDelivery,
} from '../webhooks/webhooks.repository';
import { enqueueWebhookDelivery } from '../../queues/webhook-delivery/webhook-delivery.queue';
import type { WebhookPayload } from '../webhooks/webhooks.types';

export async function listJobsAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = ListJobsQuerySchema.parse(req.query);
    const { jobs, total } = await listAllJobs({
      status: query.status,
      page: query.page,
      limit: query.limit,
    });

    res.json({
      data: jobs.map((j) => ({
        jobId: j.id,
        status: j.status,
        partnerName: j.partnerName,
        createdAt: j.createdAt.toISOString(),
        completedAt: j.completedAt?.toISOString() ?? null,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getJobAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const job = await findJobByIdAdmin(req.params.id);
    if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');

    res.json({
      jobId: job.id,
      status: job.status,
      partnerName: job.partnerName,
      metadata: job.metadata,
      attachments: job.attachments.map((a) => ({
        id: a.id,
        originalName: a.originalName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
      report: null,
      errorMessage: job.errorMessage,
      createdAt: job.createdAt.toISOString(),
      completedAt: job.completedAt?.toISOString() ?? null,
    });
  } catch (err) {
    next(err);
  }
}

export async function retriggerWebhookAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const job = await findJobByIdAdmin(req.params.id);
    if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');
    if (job.status !== JobStatus.COMPLETED) {
      throw new ApiError(
        409,
        'Webhook re-trigger is only available for completed jobs',
        'JOB_NOT_COMPLETED',
      );
    }

    const deliveries = await listWebhookDeliveriesForJob(job.id);
    if (deliveries.length === 0) {
      throw new ApiError(404, 'No webhook delivery history found for this job', 'NO_DELIVERY');
    }

    const latest = deliveries[0];
    const newId = uuidv4();

    await createWebhookDelivery({
      id: newId,
      jobId: job.id,
      partnerId: job.partnerId,
      eventType: latest.eventType,
      payload: latest.payload as unknown as WebhookPayload,
    });

    await enqueueWebhookDelivery(newId);
    res.status(202).json({ message: 'Webhook delivery queued', deliveryId: newId });
  } catch (err) {
    next(err);
  }
}
