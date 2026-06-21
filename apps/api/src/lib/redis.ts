import Redis from 'ioredis';
import { env } from '../config/env';

// maxRetriesPerRequest: null is required by BullMQ
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

// Separate connection for blocking operations (BullMQ workers)
export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}
