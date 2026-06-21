import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { JobStatus } from '../../types/db';
import { isUniqueViolation } from '../../lib/db';
import { ApiError } from '../../middleware/errorHandler';
import { logger } from '../../lib/logger';
import { resolveStoragePath, ensureDir } from '../../lib/storage';
import { issueDownloadToken } from '../../lib/download-token';
import * as repo from './jobs.repository';
import * as reportsRepo from '../reports/reports.repository';
import * as webhooksRepo from '../webhooks/webhooks.repository';
import { enqueueJobProcessing } from '../../queues/job-processing/job-processing.queue';
import { enqueueWebhookDelivery } from '../../queues/webhook-delivery/webhook-delivery.queue';
import type { WebhookPayload } from '../webhooks/webhooks.types';
import {
  SubmitJobResponse,
  PaginatedJobs,
  JobDetail,
  ListJobsQuery,
  AttachmentResponse,
} from './jobs.types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Silently removes temp files left by multer. Uses allSettled so a missing
// file (e.g. already cleaned up) doesn't mask a real error.
async function deleteTempFiles(files: Express.Multer.File[]): Promise<void> {
  await Promise.allSettled(files.map((f) => fs.unlink(f.path)));
}

// Moves every multer temp file to its permanent location under uploads/.
// Returns the list of absolute destination paths so callers can roll back on
// partial failure.
async function moveFilesToPermanentStorage(
  files: Express.Multer.File[],
  partnerId: string,
  jobId: string,
): Promise<{ storagePath: string; absPath: string; originalName: string; mimeType: string; sizeBytes: number }[]> {
  const destDir = resolveStoragePath('uploads', partnerId, jobId);
  await ensureDir(destDir);

  const moved: { storagePath: string; absPath: string; originalName: string; mimeType: string; sizeBytes: number }[] = [];

  for (const file of files) {
    const absPath = resolveStoragePath('uploads', partnerId, jobId, file.filename);
    // Use forward slashes in the stored path for cross-platform portability
    const storagePath = `${partnerId}/${jobId}/${file.filename}`;

    await fs.rename(file.path, absPath);
    moved.push({
      storagePath,
      absPath,
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    });
  }

  return moved;
}

// ---------------------------------------------------------------------------
// submitJob
// ---------------------------------------------------------------------------

export async function submitJob(
  partnerId: string,
  idempotencyKey: string,
  metadata: Record<string, unknown>,
  files: Express.Multer.File[],
): Promise<SubmitJobResponse> {
  // Fast path: existing job — idempotency replay
  const existing = await repo.findJobByIdempotencyKey(partnerId, idempotencyKey);
  if (existing) {
    await deleteTempFiles(files);
    logger.info('Idempotent job submission', { jobId: existing.id, partnerId });
    return {
      jobId: existing.id,
      status: existing.status,
      createdAt: existing.createdAt.toISOString(),
      idempotent: true,
    };
  }

  // Pre-generate the job ID so we know the final file paths before the DB write.
  // This lets us store accurate storage paths in the attachment rows from day one.
  const jobId = uuidv4();

  // Move files out of tmp before writing to DB. If the move fails we have no
  // DB rows to roll back — throw and let the client retry.
  let movedFiles: Awaited<ReturnType<typeof moveFilesToPermanentStorage>>;
  try {
    movedFiles = await moveFilesToPermanentStorage(files, partnerId, jobId);
  } catch (moveErr) {
    logger.error('File move to permanent storage failed', { jobId, error: moveErr });
    await deleteTempFiles(files);
    throw new ApiError(500, 'Failed to store uploaded files', 'STORAGE_ERROR');
  }

  const attachments = movedFiles.map(({ storagePath, originalName, mimeType, sizeBytes }) => ({
    storagePath,
    originalName,
    mimeType,
    sizeBytes,
  }));

  let job: Awaited<ReturnType<typeof repo.createJob>>;
  try {
    job = await repo.createJob({ id: jobId, partnerId, idempotencyKey, metadata }, attachments);
  } catch (dbErr) {
    // Roll back moved files — they are now orphaned with no DB record
    await Promise.allSettled(movedFiles.map(({ absPath }) => fs.unlink(absPath)));

    // Concurrent duplicate: two requests with the same key both passed the
    // initial lookup. The second one hits the unique constraint (Prisma P2002).
    // Recover by reading the winner's row and returning it as an idempotent reply.
    if (isUniqueViolation(dbErr)) {
      const winner = await repo.findJobByIdempotencyKey(partnerId, idempotencyKey);
      if (winner) {
        logger.info('Concurrent idempotency collision resolved', { jobId: winner.id, partnerId });
        return {
          jobId: winner.id,
          status: winner.status,
          createdAt: winner.createdAt.toISOString(),
          idempotent: true,
        };
      }
    }

    throw dbErr;
  }

  // Enqueue for async processing. A queue failure does NOT abort the job —
  // the row exists in DB and an operator can re-enqueue from the admin panel.
  try {
    await enqueueJobProcessing(job.id);
  } catch (queueErr) {
    logger.error('Failed to enqueue job — requires manual intervention', {
      jobId: job.id,
      error: queueErr,
    });
  }

  logger.info('Job accepted', { jobId: job.id, partnerId, fileCount: files.length });

  return {
    jobId: job.id,
    status: job.status,
    createdAt: job.createdAt.toISOString(),
    idempotent: false,
  };
}

// ---------------------------------------------------------------------------
// listJobs
// ---------------------------------------------------------------------------

export async function listJobs(partnerId: string, query: ListJobsQuery): Promise<PaginatedJobs> {
  const { jobs, total } = await repo.listJobsForPartner({
    partnerId,
    status: query.status,
    page: query.page,
    limit: query.limit,
  });

  return {
    data: jobs.map((j) => ({
      jobId: j.id,
      status: j.status,
      createdAt: j.createdAt.toISOString(),
      completedAt: j.completedAt?.toISOString() ?? null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

// ---------------------------------------------------------------------------
// getJobDetail
// ---------------------------------------------------------------------------

export async function getJobDetail(jobId: string, partnerId: string): Promise<JobDetail> {
  const job = await repo.findJobByIdForPartner(jobId, partnerId);
  if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');

  const attachments: AttachmentResponse[] = job.attachments.map((a) => ({
    id: a.id,
    originalName: a.originalName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
  }));

  // Issue a fresh download token on every call. We cannot reconstruct the raw
  // token from the stored hash, so we always generate a new one. Old tokens
  // expire naturally; a periodic cleanup job removes them from the DB.
  let reportSummary = null;
  if (job.report && job.status === JobStatus.COMPLETED) {
    const { raw, hash, expiresAt } = issueDownloadToken();
    await reportsRepo.createDownloadToken({ reportId: job.report.id, tokenHash: hash, expiresAt });
    reportSummary = {
      downloadUrl: `/v1/reports/dl/${raw}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  return {
    jobId: job.id,
    status: job.status,
    metadata: job.metadata as Record<string, unknown>,
    attachments,
    report: reportSummary,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
  };
}

// ---------------------------------------------------------------------------
// retriggerWebhook
// ---------------------------------------------------------------------------

export async function retriggerWebhook(jobId: string, partnerId: string): Promise<void> {
  const job = await repo.findJobByIdForPartner(jobId, partnerId);
  if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');
  if (job.status !== JobStatus.COMPLETED) {
    throw new ApiError(
      409,
      'Webhook re-trigger is only available for completed jobs',
      'JOB_NOT_COMPLETED',
    );
  }

  const deliveries = await webhooksRepo.listWebhookDeliveriesForJob(jobId);
  if (deliveries.length === 0) {
    throw new ApiError(404, 'No webhook delivery history found for this job', 'NO_DELIVERY');
  }

  const latest = deliveries[0];
  const newId = uuidv4();

  await webhooksRepo.createWebhookDelivery({
    id: newId,
    jobId,
    partnerId,
    eventType: latest.eventType,
    payload: latest.payload as unknown as WebhookPayload,
  });

  await enqueueWebhookDelivery(newId);
  logger.info('Webhook re-triggered', { jobId, newDeliveryId: newId });
}
