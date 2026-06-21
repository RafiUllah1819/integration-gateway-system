import { Pool } from 'pg';
import { env } from '../config/env';

export const db = new Pool({
  connectionString: env.DATABASE_URL,
  // Cloud providers (Neon, Supabase, RDS) require SSL; local Docker does not.
  ssl: env.DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// PostgreSQL error code 23505 = unique_violation (replaces Prisma's P2002)
export function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string }).code === '23505';
}
