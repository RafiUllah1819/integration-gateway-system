import { Response } from 'express';
import { ApiError } from '../../middleware/errorHandler';
import { issueDownloadToken, hashToken } from '../../lib/download-token';
import { generateJobReport } from '../../lib/pdf-generator';
import { writeFile, createReadStream } from '../../lib/storage';
import * as repo from './reports.repository';
import { findJobWithPartner } from '../jobs/jobs.repository';

export interface BuildReportResult {
  downloadUrl: string;
  expiresAt: Date;
  // Returned so the caller avoids a second DB fetch for webhook payload building
  partnerId: string;
  metadata: Record<string, unknown>;
}

export async function buildAndStoreReport(jobId: string): Promise<BuildReportResult> {
  const job = await findJobWithPartner(jobId);
  if (!job) throw new Error(`Job ${jobId} not found during report generation`);

  const pdfBuffer = await generateJobReport({
    jobId: job.id,
    partnerId: job.partnerId,
    partnerName: job.partner.name,
    metadata: job.metadata as Record<string, unknown>,
    attachments: job.attachments.map((a) => ({
      originalName: a.originalName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
    processedAt: new Date(),
  });

  const relativePath = `${job.partnerId}/${job.id}.pdf`;
  await writeFile('reports', relativePath, pdfBuffer);

  const report = await repo.createReport({
    jobId: job.id,
    storagePath: relativePath,
    sizeBytes: pdfBuffer.length,
  });

  // Issue an initial download token for the webhook payload.
  // GET /v1/jobs/:id issues a fresh token on every call so partners always
  // have a valid URL regardless of whether this first token has expired.
  const { raw, hash, expiresAt } = issueDownloadToken();
  await repo.createDownloadToken({ reportId: report.id, tokenHash: hash, expiresAt });

  return {
    downloadUrl: `/v1/reports/dl/${raw}`,
    expiresAt,
    partnerId: job.partnerId,
    metadata: job.metadata as Record<string, unknown>,
  };
}

export async function streamReport(rawToken: string, res: Response): Promise<void> {
  const hash = hashToken(rawToken);

  const token = await repo.findValidToken(hash);
  if (!token) throw new ApiError(410, 'Download link has expired or already been used', 'TOKEN_INVALID');

  // Mark used before streaming — prevents a second concurrent request from
  // consuming the same token before the stream finishes.
  await repo.markTokenUsed(token.id);

  const stream = createReadStream('reports', token.report.storagePath);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="report-${token.report.jobId}.pdf"`);
  res.setHeader('Content-Length', token.report.sizeBytes);

  stream.pipe(res);
}
