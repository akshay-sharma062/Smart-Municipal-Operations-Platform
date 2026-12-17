import Redis from 'ioredis';
import { env } from './env';

let redisClient: Redis | null = null;
let isMockRedis = false;

export async function initRedis(): Promise<Redis> {
  if (redisClient) return redisClient;

  if (env.useInMemoryRedis) {
    const RedisMock = (await import('ioredis-mock')).default;
    redisClient = new RedisMock() as unknown as Redis;
    isMockRedis = true;
    console.log('[Redis] Using in-memory Redis mock');
    return redisClient;
  }

  const client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    retryStrategy: (times) => (times > 2 ? null : Math.min(times * 200, 1000)),
  });

  try {
    await client.connect();
    await client.ping();
    redisClient = client;
    isMockRedis = false;
    console.log('[Redis] Connected to Redis:', env.redisUrl);
    return redisClient;
  } catch {
    await client.disconnect();
    if (env.nodeEnv !== 'production') {
      console.warn('[Redis] Local Redis unreachable, falling back to ioredis-mock...');
      const RedisMock = (await import('ioredis-mock')).default;
      redisClient = new RedisMock() as unknown as Redis;
      isMockRedis = true;
      return redisClient;
    }
    throw new Error('Failed to connect to Redis');
  }
}

export function getRedis(): Redis {
  if (!redisClient) {
    throw new Error('Redis has not been initialized. Call initRedis() first.');
  }
  return redisClient;
}

export function isUsingMockRedis(): boolean {
  return isMockRedis;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit().catch(() => undefined);
    redisClient = null;
  }
}

