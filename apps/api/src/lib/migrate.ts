import { db } from './db';
import { logger } from './logger';

// All statements use IF NOT EXISTS so this runs safely on every server start.
const SCHEMA = `
  CREATE EXTENSION IF NOT EXISTS "pgcrypto";

  DO $$ BEGIN
    CREATE TYPE job_status AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
  EXCEPTION WHEN duplicate_object THEN null;
  END $$;

  DO $$ BEGIN
    CREATE TYPE webhook_delivery_status AS ENUM ('PENDING', 'DELIVERED', 'FAILED', 'EXHAUSTED');
  EXCEPTION WHEN duplicate_object THEN null;
  END $$;

  CREATE TABLE IF NOT EXISTS partners (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    api_key_hash    VARCHAR(255) NOT NULL UNIQUE,
    api_key_prefix  VARCHAR(16)  NOT NULL,
    webhook_url     VARCHAR(2048),
    webhook_secret  VARCHAR(512) NOT NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS partners_api_key_prefix_idx ON partners (api_key_prefix);

  CREATE TABLE IF NOT EXISTS jobs (
    id               UUID         PRIMARY KEY,
    partner_id       UUID         NOT NULL REFERENCES partners(id),
    idempotency_key  VARCHAR(255) NOT NULL,
    status           job_status   NOT NULL DEFAULT 'PENDING',
    metadata         JSONB        NOT NULL DEFAULT '{}',
    error_message    TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    completed_at     TIMESTAMPTZ,
    UNIQUE (partner_id, idempotency_key)
  );

  CREATE INDEX IF NOT EXISTS jobs_partner_id_idx      ON jobs (partner_id);
  CREATE INDEX IF NOT EXISTS jobs_status_idx          ON jobs (status);
  CREATE INDEX IF NOT EXISTS jobs_created_at_idx      ON jobs (created_at DESC);
  CREATE INDEX IF NOT EXISTS jobs_partner_status_idx  ON jobs (partner_id, status);

  CREATE TABLE IF NOT EXISTS job_attachments (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id        UUID         NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    storage_path  VARCHAR(1024) NOT NULL,
    original_name VARCHAR(512)  NOT NULL,
    mime_type     VARCHAR(127)  NOT NULL,
    size_bytes    INTEGER       NOT NULL,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS job_attachments_job_id_idx ON job_attachments (job_id);

  CREATE TABLE IF NOT EXISTS reports (
    id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id        UUID          NOT NULL UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
    storage_path  VARCHAR(1024) NOT NULL,
    size_bytes    INTEGER       NOT NULL,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS download_tokens (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id   UUID        NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS download_tokens_token_hash_idx ON download_tokens (token_hash);
  CREATE INDEX IF NOT EXISTS download_tokens_expires_at_idx ON download_tokens (expires_at);

  CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id                  UUID                    PRIMARY KEY,
    job_id              UUID                    NOT NULL REFERENCES jobs(id),
    partner_id          UUID                    NOT NULL REFERENCES partners(id),
    event_type          VARCHAR(64)             NOT NULL,
    payload             JSONB                   NOT NULL DEFAULT '{}',
    status              webhook_delivery_status NOT NULL DEFAULT 'PENDING',
    attempt_count       INTEGER                 NOT NULL DEFAULT 0,
    next_attempt_at     TIMESTAMPTZ,
    last_attempt_at     TIMESTAMPTZ,
    last_status_code    INTEGER,
    last_response_body  TEXT,
    created_at          TIMESTAMPTZ             NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ             NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS webhook_deliveries_job_id_idx             ON webhook_deliveries (job_id);
  CREATE INDEX IF NOT EXISTS webhook_deliveries_partner_id_idx         ON webhook_deliveries (partner_id);
  CREATE INDEX IF NOT EXISTS webhook_deliveries_status_next_attempt_idx ON webhook_deliveries (status, next_attempt_at);
`;

export async function runMigrations(): Promise<void> {
  logger.info('Running database migrations...');
  await db.query(SCHEMA);
  logger.info('Database migrations complete');
}
