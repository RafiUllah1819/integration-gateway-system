import { Request, Response, NextFunction } from 'express';
import { ApiError } from './errorHandler';

// Validates presence and format of Idempotency-Key header.
// The uniqueness check happens in jobs.service when creating the job row,
// relying on the DB unique constraint to handle concurrent duplicates safely.
export function requireIdempotencyKey(req: Request, _res: Response, next: NextFunction): void {
  const key = req.headers['idempotency-key'];

  if (!key || typeof key !== 'string') {
    next(new ApiError(400, 'Missing Idempotency-Key header', 'MISSING_IDEMPOTENCY_KEY'));
    return;
  }

  // Basic format guard — UUIDv4 recommended but not enforced
  if (key.length > 255) {
    next(new ApiError(400, 'Idempotency-Key must be 255 characters or fewer', 'INVALID_IDEMPOTENCY_KEY'));
    return;
  }

  next();
}
