import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  WEBHOOK_SECRET_ENCRYPTION_KEY: z.string().min(32),
  ADMIN_API_KEY: z.string().min(32),

  STORAGE_PATH: z.string().default('./storage'),
  MAX_FILE_SIZE_BYTES: z.coerce.number().default(10 * 1024 * 1024),
  MAX_TOTAL_SIZE_BYTES: z.coerce.number().default(50 * 1024 * 1024),
  MAX_FILES_PER_JOB: z.coerce.number().default(10),

  DOWNLOAD_TOKEN_TTL_SECONDS: z.coerce.number().default(3600),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error('[env] Invalid environment variables:');
  console.error(result.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = result.data;
export type Env = typeof env;
