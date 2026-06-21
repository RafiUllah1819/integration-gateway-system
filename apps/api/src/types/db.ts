// Const objects that mirror Prisma's enum access pattern (JobStatus.PENDING etc.)
// while also serving as TypeScript union types in type positions.

export const JobStatus = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type JobStatus = typeof JobStatus[keyof typeof JobStatus];

export const WebhookDeliveryStatus = {
  PENDING: 'PENDING',
  DELIVERED: 'DELIVERED',
  FAILED: 'FAILED',
  EXHAUSTED: 'EXHAUSTED',
} as const;

export type WebhookDeliveryStatus = typeof WebhookDeliveryStatus[keyof typeof WebhookDeliveryStatus];

export interface Partner {
  id: string;
  name: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
  webhookUrl: string | null;
  webhookSecret: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Job {
  id: string;
  partnerId: string;
  idempotencyKey: string;
  status: JobStatus;
  metadata: Record<string, unknown>;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface JobAttachment {
  id: string;
  jobId: string;
  storagePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface Report {
  id: string;
  jobId: string;
  storagePath: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface DownloadToken {
  id: string;
  reportId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface WebhookDelivery {
  id: string;
  jobId: string;
  partnerId: string;
  eventType: string;
  payload: Record<string, unknown>;
  status: WebhookDeliveryStatus;
  attemptCount: number;
  nextAttemptAt: Date | null;
  lastAttemptAt: Date | null;
  lastStatusCode: number | null;
  lastResponseBody: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobWithRelations extends Job {
  attachments: JobAttachment[];
  report: Pick<Report, 'id' | 'storagePath' | 'sizeBytes' | 'createdAt'> | null;
}

export interface JobWithPartner extends Job {
  partner: Partner;
  attachments: JobAttachment[];
}

export interface WebhookDeliveryWithPartner extends WebhookDelivery {
  partner: Partner;
}
