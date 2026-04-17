import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

let client: Redis | null = null;
let subscriber: Redis | null = null;

function buildClient(): Redis {
  const r = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy: (times) => Math.min(times * 200, 2000),
  });
  r.on('error', (err) => logger.error({ err }, 'Redis error'));
  return r;
}

export function getRedis(): Redis {
  if (!client) client = buildClient();
  return client;
}

export function getRedisSubscriber(): Redis {
  if (!subscriber) subscriber = buildClient();
  return subscriber;
}

export async function pingRedis(): Promise<{ ok: boolean; pong: string }> {
  const pong = await getRedis().ping();
  logger.info({ pong }, '✅ Redis Cloud reachable');
  return { ok: true, pong };
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
  if (subscriber) {
    await subscriber.quit();
    subscriber = null;
  }
}
