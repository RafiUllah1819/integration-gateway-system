import { db } from '../../lib/db';
import type { Report, DownloadToken } from '../../types/db';

const REPORT_COLS = `
  id, job_id AS "jobId", storage_path AS "storagePath",
  size_bytes AS "sizeBytes", created_at AS "createdAt"
`;

const TOKEN_COLS = `
  id, report_id AS "reportId", token_hash AS "tokenHash",
  expires_at AS "expiresAt", used_at AS "usedAt", created_at AS "createdAt"
`;

export interface CreateReportInput {
  jobId: string;
  storagePath: string;
  sizeBytes: number;
}

export async function createReport(input: CreateReportInput): Promise<Report> {
  const { rows } = await db.query<Report>(
    `INSERT INTO reports (job_id, storage_path, size_bytes, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING ${REPORT_COLS}`,
    [input.jobId, input.storagePath, input.sizeBytes],
  );
  return rows[0];
}

export interface CreateDownloadTokenInput {
  reportId: string;
  tokenHash: string;
  expiresAt: Date;
}

export async function createDownloadToken(input: CreateDownloadTokenInput): Promise<DownloadToken> {
  const { rows } = await db.query<DownloadToken>(
    `INSERT INTO download_tokens (report_id, token_hash, expires_at, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING ${TOKEN_COLS}`,
    [input.reportId, input.tokenHash, input.expiresAt],
  );
  return rows[0];
}

type TokenWithReport = DownloadToken & { report: Report };

export async function findValidToken(tokenHash: string): Promise<TokenWithReport | null> {
  const { rows } = await db.query<TokenWithReport>(`
    SELECT
      dt.id, dt.report_id AS "reportId", dt.token_hash AS "tokenHash",
      dt.expires_at AS "expiresAt", dt.used_at AS "usedAt", dt.created_at AS "createdAt",
      json_build_object(
        'id',          r.id,
        'jobId',       r.job_id,
        'storagePath', r.storage_path,
        'sizeBytes',   r.size_bytes,
        'createdAt',   r.created_at
      ) AS report
    FROM download_tokens dt
    JOIN reports r ON r.id = dt.report_id
    WHERE dt.token_hash = $1 AND dt.used_at IS NULL AND dt.expires_at > NOW()
  `, [tokenHash]);
  return rows[0] ?? null;
}

export async function markTokenUsed(tokenId: string): Promise<void> {
  await db.query(`UPDATE download_tokens SET used_at = NOW() WHERE id = $1`, [tokenId]);
}

export async function deleteExpiredTokens(): Promise<number> {
  const { rowCount } = await db.query(`DELETE FROM download_tokens WHERE expires_at < NOW()`);
  return rowCount ?? 0;
}
