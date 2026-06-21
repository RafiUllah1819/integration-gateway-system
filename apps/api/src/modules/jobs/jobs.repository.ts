import { db } from '../../lib/db';
import type { Job, JobStatus, JobWithRelations, JobWithPartner } from '../../types/db';

const JOB_COLS = `
  id,
  partner_id      AS "partnerId",
  idempotency_key AS "idempotencyKey",
  status,
  metadata,
  error_message   AS "errorMessage",
  created_at      AS "createdAt",
  updated_at      AS "updatedAt",
  completed_at    AS "completedAt"
`;

const ATTACHMENT_AGG = `
  COALESCE(
    (SELECT json_agg(json_build_object(
      'id',           a.id,
      'jobId',        a.job_id,
      'storagePath',  a.storage_path,
      'originalName', a.original_name,
      'mimeType',     a.mime_type,
      'sizeBytes',    a.size_bytes,
      'createdAt',    a.created_at
    )) FROM job_attachments a WHERE a.job_id = j.id),
    '[]'::json
  ) AS attachments
`;

const REPORT_SUB = `
  (SELECT json_build_object(
    'id',          r.id,
    'jobId',       r.job_id,
    'storagePath', r.storage_path,
    'sizeBytes',   r.size_bytes,
    'createdAt',   r.created_at
  ) FROM reports r WHERE r.job_id = j.id) AS report
`;

export async function findJobByIdForPartner(
  jobId: string,
  partnerId: string,
): Promise<JobWithRelations | null> {
  const { rows } = await db.query<JobWithRelations>(`
    SELECT
      j.id, j.partner_id AS "partnerId", j.idempotency_key AS "idempotencyKey",
      j.status, j.metadata, j.error_message AS "errorMessage",
      j.created_at AS "createdAt", j.updated_at AS "updatedAt", j.completed_at AS "completedAt",
      ${ATTACHMENT_AGG},
      ${REPORT_SUB}
    FROM jobs j
    WHERE j.id = $1 AND j.partner_id = $2
  `, [jobId, partnerId]);

  return rows[0] ?? null;
}

export async function findJobByIdempotencyKey(
  partnerId: string,
  idempotencyKey: string,
): Promise<Job | null> {
  const { rows } = await db.query<Job>(
    `SELECT ${JOB_COLS} FROM jobs WHERE partner_id = $1 AND idempotency_key = $2 LIMIT 1`,
    [partnerId, idempotencyKey],
  );
  return rows[0] ?? null;
}

export interface ListJobsInput {
  partnerId: string;
  status?: JobStatus;
  page: number;
  limit: number;
}

export async function listJobsForPartner(
  input: ListJobsInput,
): Promise<{ jobs: Job[]; total: number }> {
  const conditions = ['partner_id = $1'];
  const baseParams: unknown[] = [input.partnerId];
  let paramIdx = 2;

  if (input.status) {
    conditions.push(`status = $${paramIdx++}`);
    baseParams.push(input.status);
  }

  const where = conditions.join(' AND ');
  const offset = (input.page - 1) * input.limit;

  const [jobsResult, countResult] = await Promise.all([
    db.query<Job>(
      `SELECT ${JOB_COLS} FROM jobs WHERE ${where} ORDER BY created_at DESC
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      [...baseParams, input.limit, offset],
    ),
    db.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM jobs WHERE ${where}`,
      baseParams,
    ),
  ]);

  return {
    jobs: jobsResult.rows,
    total: parseInt(countResult.rows[0].count, 10),
  };
}

export interface CreateJobInput {
  id: string;
  partnerId: string;
  idempotencyKey: string;
  metadata: Record<string, unknown>;
}

export interface AttachmentInput {
  storagePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export async function createJob(
  input: CreateJobInput,
  attachments: AttachmentInput[],
): Promise<Job> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const { rows: [job] } = await client.query<Job>(`
      INSERT INTO jobs (id, partner_id, idempotency_key, status, metadata, created_at, updated_at)
      VALUES ($1, $2, $3, 'PENDING', $4, NOW(), NOW())
      RETURNING ${JOB_COLS}
    `, [input.id, input.partnerId, input.idempotencyKey, JSON.stringify(input.metadata)]);

    for (const a of attachments) {
      await client.query(
        `INSERT INTO job_attachments (job_id, storage_path, original_name, mime_type, size_bytes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [job.id, a.storagePath, a.originalName, a.mimeType, a.sizeBytes],
      );
    }

    await client.query('COMMIT');
    return job;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateJobStatus(
  jobId: string,
  status: JobStatus,
  extra?: { errorMessage?: string; completedAt?: Date },
): Promise<Job> {
  const sets = ['status = $2', 'updated_at = NOW()'];
  const params: unknown[] = [jobId, status];
  let i = 3;

  if (extra?.errorMessage !== undefined) { sets.push(`error_message = $${i++}`); params.push(extra.errorMessage); }
  if (extra?.completedAt !== undefined)  { sets.push(`completed_at = $${i++}`);  params.push(extra.completedAt); }

  const { rows } = await db.query<Job>(
    `UPDATE jobs SET ${sets.join(', ')} WHERE id = $1 RETURNING ${JOB_COLS}`,
    params,
  );
  return rows[0];
}

// ── Internal / admin queries ──────────────────────────────────────────────────

export interface JobAdminRow extends Job {
  partnerName: string;
}

export interface JobAdminDetail extends JobWithRelations {
  partnerName: string;
}

export async function listAllJobs(input: {
  status?: JobStatus;
  page: number;
  limit: number;
}): Promise<{ jobs: JobAdminRow[]; total: number }> {
  const conditions: string[] = [];
  const baseParams: unknown[] = [];
  let paramIdx = 1;

  if (input.status) {
    conditions.push(`j.status = $${paramIdx++}`);
    baseParams.push(input.status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (input.page - 1) * input.limit;

  const [jobsResult, countResult] = await Promise.all([
    db.query<JobAdminRow>(`
      SELECT
        j.id, j.partner_id AS "partnerId", j.idempotency_key AS "idempotencyKey",
        j.status, j.metadata, j.error_message AS "errorMessage",
        j.created_at AS "createdAt", j.updated_at AS "updatedAt", j.completed_at AS "completedAt",
        p.name AS "partnerName"
      FROM jobs j
      JOIN partners p ON p.id = j.partner_id
      ${where}
      ORDER BY j.created_at DESC
      LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
    `, [...baseParams, input.limit, offset]),
    db.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM jobs j ${where}`,
      baseParams,
    ),
  ]);

  return {
    jobs: jobsResult.rows,
    total: parseInt(countResult.rows[0].count, 10),
  };
}

export async function findJobByIdAdmin(jobId: string): Promise<JobAdminDetail | null> {
  const { rows } = await db.query<JobAdminDetail>(`
    SELECT
      j.id, j.partner_id AS "partnerId", j.idempotency_key AS "idempotencyKey",
      j.status, j.metadata, j.error_message AS "errorMessage",
      j.created_at AS "createdAt", j.updated_at AS "updatedAt", j.completed_at AS "completedAt",
      p.name AS "partnerName",
      ${ATTACHMENT_AGG},
      ${REPORT_SUB}
    FROM jobs j
    JOIN partners p ON p.id = j.partner_id
    WHERE j.id = $1
  `, [jobId]);
  return rows[0] ?? null;
}

export async function findJobWithPartner(jobId: string): Promise<JobWithPartner | null> {
  const { rows } = await db.query<JobWithPartner>(`
    SELECT
      j.id, j.partner_id AS "partnerId", j.idempotency_key AS "idempotencyKey",
      j.status, j.metadata, j.error_message AS "errorMessage",
      j.created_at AS "createdAt", j.updated_at AS "updatedAt", j.completed_at AS "completedAt",
      json_build_object(
        'id',            p.id,
        'name',          p.name,
        'apiKeyHash',    p.api_key_hash,
        'apiKeyPrefix',  p.api_key_prefix,
        'webhookUrl',    p.webhook_url,
        'webhookSecret', p.webhook_secret,
        'isActive',      p.is_active,
        'createdAt',     p.created_at,
        'updatedAt',     p.updated_at
      ) AS partner,
      ${ATTACHMENT_AGG}
    FROM jobs j
    JOIN partners p ON p.id = j.partner_id
    WHERE j.id = $1
  `, [jobId]);

  return rows[0] ?? null;
}
