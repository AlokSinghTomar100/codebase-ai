import Redis from 'ioredis';
import { env } from './env';

// Single ioredis instance. Used by the rate limiter (INCR/EXPIRE) and the
// notification service (PUBLISH).
export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: false,
  enableReadyCheck: true,
  maxRetriesPerRequest: 3,
});

redis.on('error', (err) => {
  console.error('[redis] error', err);
});
