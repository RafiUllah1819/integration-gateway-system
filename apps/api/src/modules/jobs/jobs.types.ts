import { z } from 'zod';
import { JobStatus } from '../../types/db';

export const SubmitJobMetadataSchema = z.record(z.unknown()).refine(
  (val) => JSON.stringify(val).length <= 65_536,
  { message: 'Metadata must not exceed 64 KB when serialised' },
);

export const ListJobsQuerySchema = z.object({
  status: z.nativeEnum(JobStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListJobsQuery = z.infer<typeof ListJobsQuerySchema>;

export interface AttachmentResponse {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ReportSummary {
  downloadUrl: string;
  expiresAt: string;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  createdAt: string;
  completedAt: string | null;
}

export interface JobDetail extends JobSummary {
  metadata: Record<string, unknown>;
  attachments: AttachmentResponse[];
  report: ReportSummary | null;
  errorMessage: string | null;
}

export interface SubmitJobResponse {
  jobId: string;
  status: JobStatus;
  createdAt: string;
  idempotent: boolean;
}

export interface PaginatedJobs {
  data: JobSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
