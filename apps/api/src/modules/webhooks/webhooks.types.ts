import { WebhookEvent } from '../../config/constants';

export interface WebhookPayload {
  id: string;           // webhook_delivery_id
  event: WebhookEvent;
  created_at: string;
  data: WebhookJobData;
}

export interface WebhookJobData {
  job_id: string;
  partner_id: string;
  status: string;
  metadata: Record<string, unknown>;
  // present only on job.completed
  report_url?: string;
  report_expires_at?: string;
  // present only on job.failed
  error?: string;
}
