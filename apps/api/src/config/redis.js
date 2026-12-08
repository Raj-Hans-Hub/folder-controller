import Redis from 'ioredis';
import { env } from './env.js';
import logger from './logger.js';

let redisClient = null;
let isConnected = false;

export function getRedisClient() {
  if (!env.REDIS_URL) {
    return null; // No Redis configured — use memory fallback
  }

  if (redisClient) return redisClient;

  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
      retryStrategy: (times) => {
        if (times > 3) {
          logger.error('Redis: max reconnect attempts reached');
          return null;
        }
        return Math.min(times * 100, 2000);
      },
      lazyConnect: true
    });

    redisClient.on('connect', () => {
      isConnected = true;
      logger.info('Redis connected');
    });

    redisClient.on('error', (err) => {
      if (isConnected) {
        logger.error('Redis error', { error: err.message });
      }
      isConnected = false;
    });

    redisClient.on('close', () => {
      isConnected = false;
    });

    redisClient.connect().catch((err) => {
      logger.warn('Redis initial connect failed', { error: err.message });
    });

    return redisClient;
  } catch (error) {
    logger.error('Redis client creation failed', { error: error.message });
    return null;
  }
}

export function isRedisAvailable() {
  return isConnected && redisClient;
}

export async function disconnectRedis() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    isConnected = false;
    logger.info('Redis disconnected');
  }
}