import { RedisOptions } from 'ioredis';
import { envConfig } from './env.config';

const redisUrl = process.env.REDIS_URL;
const isTls = envConfig.redis.tls || (redisUrl && redisUrl.startsWith('rediss://')) || process.env.REDIS_TLS === 'true';

export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL || process.env.REDIS_HOST);
}

function parseRedisUrl(urlStr?: string): Partial<RedisOptions> {
  if (!urlStr) return {};
  try {
    const parsed = new URL(urlStr);
    const dbNum = parsed.pathname && parsed.pathname.length > 1 ? parseInt(parsed.pathname.slice(1), 10) : 0;
    return {
      host: parsed.hostname || envConfig.redis.host,
      port: parsed.port ? parseInt(parsed.port, 10) : 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      db: Number.isNaN(dbNum) ? 0 : dbNum,
    };
  } catch {
    return {};
  }
}

const urlOptions = parseRedisUrl(redisUrl);

export const redisConnectionOptions: RedisOptions = {
  host: urlOptions.host ?? envConfig.redis.host,
  port: urlOptions.port ?? envConfig.redis.port,
  username: urlOptions.username,
  password: urlOptions.password ?? envConfig.redis.password,
  db: urlOptions.db ?? envConfig.redis.db,
  ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  enableOfflineQueue: false,
  connectTimeout: 2000,
  retryStrategy(times: number) {
    const delay = Math.min(times * 100, 3000);
    return delay;
  },
  reconnectOnError(err: Error) {
    const targetError = 'READONLY';
    if (err.message.includes(targetError)) {
      return true; // Reconnect when cluster master changes
    }
    return false;
  },
};
