// Mirrors the API response shapes exactly — keep in sync with apps/api/src/modules/*/types.ts

export type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

// ── Partners ─────────────────────────────────────────────────────────────────

export interface Partner {
  id: string;
  name: string;
  apiKeyPrefix: string;
  webhookUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

// Raw API key is returned only once, at creation
export interface CreatePartnerResponse extends Partner {
  apiKey: string;
}

export interface CreatePartnerInput {
  name: string;
  webhookUrl?: string;
}

export interface UpdatePartnerInput {
  webhookUrl?: string | null;
  isActive?: boolean;
}

// ── Jobs ─────────────────────────────────────────────────────────────────────

export interface Attachment {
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
  partnerName?: string; // present in /internal/jobs responses
  createdAt: string;
  completedAt: string | null;
}

export interface JobDetail extends JobSummary {
  metadata: Record<string, unknown>;
  attachments: Attachment[];
  report: ReportSummary | null;
  errorMessage: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedJobs {
  data: JobSummary[];
  pagination: Pagination;
}
