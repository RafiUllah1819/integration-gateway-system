import { db } from '../../lib/db';
import type { Partner } from '../../types/db';

const COLS = `
  id, name,
  api_key_hash    AS "apiKeyHash",
  api_key_prefix  AS "apiKeyPrefix",
  webhook_url     AS "webhookUrl",
  webhook_secret  AS "webhookSecret",
  is_active       AS "isActive",
  created_at      AS "createdAt",
  updated_at      AS "updatedAt"
`;

export async function findPartnerByPrefix(prefix: string): Promise<Partner | null> {
  const { rows } = await db.query<Partner>(
    `SELECT ${COLS} FROM partners WHERE api_key_prefix = $1 AND is_active = true LIMIT 1`,
    [prefix],
  );
  return rows[0] ?? null;
}

export async function findPartnerById(id: string): Promise<Partner | null> {
  const { rows } = await db.query<Partner>(
    `SELECT ${COLS} FROM partners WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listPartners(): Promise<Partner[]> {
  const { rows } = await db.query<Partner>(
    `SELECT ${COLS} FROM partners ORDER BY created_at DESC`,
  );
  return rows;
}

export interface CreatePartnerInput {
  name: string;
  apiKeyHash: string;
  apiKeyPrefix: string;
  webhookUrl?: string;
  webhookSecret: string;
}

export async function createPartner(input: CreatePartnerInput): Promise<Partner> {
  const { rows } = await db.query<Partner>(
    `INSERT INTO partners (name, api_key_hash, api_key_prefix, webhook_url, webhook_secret, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
     RETURNING ${COLS}`,
    [input.name, input.apiKeyHash, input.apiKeyPrefix, input.webhookUrl ?? null, input.webhookSecret],
  );
  return rows[0];
}

export interface UpdatePartnerInput {
  webhookUrl?: string | null;
  isActive?: boolean;
}

export async function updatePartner(id: string, input: UpdatePartnerInput): Promise<Partner> {
  const sets: string[] = ['updated_at = NOW()'];
  const params: unknown[] = [id];
  let i = 2;

  if (input.webhookUrl !== undefined) { sets.push(`webhook_url = $${i++}`); params.push(input.webhookUrl); }
  if (input.isActive !== undefined)   { sets.push(`is_active = $${i++}`);   params.push(input.isActive); }

  const { rows } = await db.query<Partner>(
    `UPDATE partners SET ${sets.join(', ')} WHERE id = $1 RETURNING ${COLS}`,
    params,
  );
  return rows[0];
}
