import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { authenticateAdmin } from './middleware/authenticate';
import { jobsRouter } from './modules/jobs/jobs.router';
import { reportsRouter } from './modules/reports/reports.router';
import { partnersRouter } from './modules/partners/partners.router';
import { listJobsAdmin, getJobAdmin, retriggerWebhookAdmin } from './modules/jobs/jobs.internal.controller';

export function createApp(): express.Application {
  const app = express();

  // Security headers
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));

  // Body parsing (multipart is handled per-route by multer)
  app.use(express.json({ limit: '64kb' }));

  // Health check — no auth required
  app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

  // Partner-facing API
  app.use('/v1/jobs', jobsRouter);
  app.use('/v1/reports', reportsRouter);

  // Internal dashboard API — admin key protected
  app.use('/internal/partners', authenticateAdmin, partnersRouter);
  app.get('/internal/jobs', authenticateAdmin, listJobsAdmin);
  app.get('/internal/jobs/:id', authenticateAdmin, getJobAdmin);
  app.post('/internal/jobs/:id/retry-webhook', authenticateAdmin, retriggerWebhookAdmin);

  // Catch-all 404
  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  // Centralised error handling — must be last
  app.use(errorHandler);

  return app;
}
