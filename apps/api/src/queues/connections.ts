import { ConnectionOptions } from 'bullmq';
import { env } from '../config/env';

// BullMQ requires a plain connection options object, not an IORedis instance,
// when creating separate connections per queue/worker.
export function getBullMQConnection(): ConnectionOptions {
  const url = new URL(env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port) || 6379,
    password: url.password || undefined,
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
}
