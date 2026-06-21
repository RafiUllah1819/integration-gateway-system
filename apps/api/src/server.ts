import { createApp } from './app';
import { db } from './lib/db';
import { runMigrations } from './lib/migrate';
import { logger } from './lib/logger';
import { env } from './config/env';
import { startJobProcessingWorker } from './queues/job-processing/job-processing.worker';
import { startWebhookDeliveryWorker } from './queues/webhook-delivery/webhook-delivery.worker';

async function bootstrap(): Promise<void> {
  await runMigrations();
  logger.info('Database ready');

  const jobWorker = startJobProcessingWorker();
  const webhookWorker = startWebhookDeliveryWorker();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API server listening on port ${env.PORT}`, { env: env.NODE_ENV });
  });

  async function shutdown(signal: string): Promise<void> {
    logger.info(`Received ${signal}, shutting down gracefully`);
    server.close(async () => {
      await Promise.all([jobWorker.close(), webhookWorker.close()]);
      await db.end();
      logger.info('Shutdown complete');
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
