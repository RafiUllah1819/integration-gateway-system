import { db } from '../../lib/db';
import type { WebhookDelivery, WebhookDeliveryStatus, WebhookDeliveryWithPartner } from '../../types/db';
import type { WebhookPayload } from './webhooks.types';

const DELIVERY_COLS = `
  id,
  job_id              AS "jobId",
  partner_id          AS "partnerId",
  event_type          AS "eventType",
  payload,
  status,
  attempt_count       AS "attemptCount",
  next_attempt_at     AS "nextAttemptAt",
  last_attempt_at     AS "lastAttemptAt",
  last_status_code    AS "lastStatusCode",
  last_response_body  AS "lastResponseBody",
  created_at          AS "createdAt",
  updated_at          AS "updatedAt"
`;

export interface CreateWebhookDeliveryInput {
  id: string;
  jobId: string;
  partnerId: string;
  eventType: string;
  payload: WebhookPayload;
}

export async function createWebhookDelivery(
  input: CreateWebhookDeliveryInput,
): Promise<WebhookDelivery> {
  const { rows } = await db.query<WebhookDelivery>(
    `INSERT INTO webhook_deliveries
       (id, job_id, partner_id, event_type, payload, next_attempt_at, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW(), NOW(), NOW())
     RETURNING ${DELIVERY_COLS}`,
    [input.id, input.jobId, input.partnerId, input.eventType, JSON.stringify(input.payload)],
  );
  return rows[0];
}

export async function findWebhookDeliveryById(
  id: string,
): Promise<WebhookDeliveryWithPartner | null> {
  const { rows } = await db.query<WebhookDeliveryWithPartner>(`
    SELECT
      wd.id, wd.job_id AS "jobId", wd.partner_id AS "partnerId",
      wd.event_type AS "eventType", wd.payload, wd.status,
      wd.attempt_count AS "attemptCount",
      wd.next_attempt_at AS "nextAttemptAt",
      wd.last_attempt_at AS "lastAttemptAt",
      wd.last_status_code AS "lastStatusCode",
      wd.last_response_body AS "lastResponseBody",
      wd.created_at AS "createdAt", wd.updated_at AS "updatedAt",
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
      ) AS partner
    FROM webhook_deliveries wd
    JOIN partners p ON p.id = wd.partner_id
    WHERE wd.id = $1
  `, [id]);
  return rows[0] ?? null;
}

export async function updateWebhookDelivery(
  id: string,
  data: {
    status?: WebhookDeliveryStatus;
    attemptCount?: number;
    nextAttemptAt?: Date | null;
    lastAttemptAt?: Date;
    lastStatusCode?: number | null;
    lastResponseBody?: string | null;
  },
): Promise<WebhookDelivery> {
  const sets: string[] = ['updated_at = NOW()'];
  const params: unknown[] = [id];
  let i = 2;

  if (data.status !== undefined)           { sets.push(`status = $${i++}`);              params.push(data.status); }
  if (data.attemptCount !== undefined)     { sets.push(`attempt_count = $${i++}`);       params.push(data.attemptCount); }
  if (data.nextAttemptAt !== undefined)    { sets.push(`next_attempt_at = $${i++}`);     params.push(data.nextAttemptAt); }
  if (data.lastAttemptAt !== undefined)    { sets.push(`last_attempt_at = $${i++}`);     params.push(data.lastAttemptAt); }
  if (data.lastStatusCode !== undefined)   { sets.push(`last_status_code = $${i++}`);    params.push(data.lastStatusCode); }
  if (data.lastResponseBody !== undefined) { sets.push(`last_response_body = $${i++}`);  params.push(data.lastResponseBody); }

  const { rows } = await db.query<WebhookDelivery>(
    `UPDATE webhook_deliveries SET ${sets.join(', ')} WHERE id = $1 RETURNING ${DELIVERY_COLS}`,
    params,
  );
  return rows[0];
}

export async function listWebhookDeliveriesForJob(jobId: string): Promise<WebhookDelivery[]> {
  const { rows } = await db.query<WebhookDelivery>(
    `SELECT ${DELIVERY_COLS} FROM webhook_deliveries WHERE job_id = $1 ORDER BY created_at DESC`,
    [jobId],
  );
  return rows;
}
