import fs from 'fs/promises';
import { Request, Response, NextFunction } from 'express';
import * as service from './jobs.service';
import { ListJobsQuerySchema, SubmitJobMetadataSchema } from './jobs.types';
import { ApiError } from '../../middleware/errorHandler';
import { env } from '../../config/env';

export async function submitJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  const files = req.files as Express.Multer.File[];

  try {
    // --- metadata validation ---------------------------------------------------

    // Step 1: JSON.parse — client sent malformed JSON
    let rawMetadata: unknown;
    try {
      rawMetadata = JSON.parse(req.body.metadata ?? '{}');
    } catch {
      // Clean up uploaded temp files before rejecting
      await cleanupFiles(files);
      throw new ApiError(422, 'metadata must be valid JSON', 'INVALID_METADATA');
    }

    // Step 2: Zod schema — propagates ZodError → errorHandler returns 422 with field details
    const metadata = SubmitJobMetadataSchema.parse(rawMetadata);

    // --- file validation -------------------------------------------------------

    if (!files || files.length === 0) {
      throw new ApiError(400, 'At least one file is required', 'NO_FILES');
    }

    // Multer enforces per-file size; check the aggregate limit here
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > env.MAX_TOTAL_SIZE_BYTES) {
      await cleanupFiles(files);
      throw new ApiError(
        413,
        `Total upload size ${totalBytes} bytes exceeds the ${env.MAX_TOTAL_SIZE_BYTES}-byte limit`,
        'PAYLOAD_TOO_LARGE',
      );
    }

    // --- dispatch --------------------------------------------------------------

    const idempotencyKey = req.headers['idempotency-key'] as string;
    const result = await service.submitJob(req.partner.id, idempotencyKey, metadata, files);

    res.status(result.idempotent ? 200 : 202).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listJobs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = ListJobsQuerySchema.parse(req.query);
    const result = await service.listJobs(req.partner.id, query);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const job = await service.getJobDetail(req.params.id, req.partner.id);
    res.json(job);
  } catch (err) {
    next(err);
  }
}

export async function retriggerWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await service.retriggerWebhook(req.params.id, req.partner.id);
    res.status(202).json({ message: 'Webhook delivery queued' });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Best-effort cleanup of multer temp files when validation fails before the
// service layer can take ownership of them.
async function cleanupFiles(files: Express.Multer.File[] | undefined): Promise<void> {
  if (!files?.length) return;
  await Promise.allSettled(files.map((f) => fs.unlink(f.path)));
}
