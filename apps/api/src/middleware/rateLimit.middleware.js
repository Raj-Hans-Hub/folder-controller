import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { getRedisClient, isRedisAvailable } from '../config/redis.js';
import logger from '../config/logger.js';

// ─────────────────────────── HELPER ───────────────────────────

function createLimiter({ windowMs, max, message, keyGenerator, prefix = 'rl' }) {
  const redis = getRedisClient();

  const config = {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message
      }
    },
    skip: (req) => req.path === '/health' || req.path === '/',
    ...(keyGenerator ? { keyGenerator } : {})
  };

  if (redis && isRedisAvailable()) {
    try {
      config.store = new RedisStore({
        sendCommand: (...args) => redis.call(...args),
        prefix: `${prefix}:`
      });
      logger.info(`Rate limiter using Redis store: ${prefix}`);
    } catch (error) {
      logger.warn(`Redis store failed, falling back to memory`, {
        prefix,
        error: error.message
      });
    }
  } else {
    logger.info(`Rate limiter using memory store: ${prefix}`);
  }

  return rateLimit(config);
}

// ─────────────────────────── AUTH LIMITERS ───────────────────────────

export const signupLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: 'Too many signup attempts. Try again in an hour.',
  prefix: 'rl:signup'
});

export const verifyOtpLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many verification attempts. Try again later.',
  prefix: 'rl:verify-otp'
});

export const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Try again later.',
  prefix: 'rl:login'
});

export const refreshLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many refresh attempts. Try again later.',
  prefix: 'rl:refresh'
});

// ─────────────────────────── GENERAL LIMITER ───────────────────────────

export const generalLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10000000,
  message: 'Too many requests. Please slow down.',
  prefix: 'rl:general'
});

// ─────────────────────────── PER-USER LIMITERS ───────────────────────────

const byUserOrIp = (req) => {
  if (req.user?._id) return `user:${req.user._id}`;
  return `ip:${req.ip}`;
};

export const authUserLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 1000,
  message: 'Too many requests. Please slow down.',
  keyGenerator: byUserOrIp,
  prefix: 'rl:auth-user'
});

export const uploadLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: 'Too many uploads. Try again later.',
  keyGenerator: byUserOrIp,
  prefix: 'rl:upload'
});

export const shareCreateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 50,
  message: 'Too many share links created. Try again later.',
  keyGenerator: byUserOrIp,
  prefix: 'rl:share-create'
});

export const aiChatLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: 'Too many AI requests. Try again later.',
  keyGenerator: byUserOrIp,
  prefix: 'rl:ai-chat'
});

// ─────────────────────────── PUBLIC LIMITERS ───────────────────────────

export const publicShareLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: 'Too many requests to share links. Try again later.',
  prefix: 'rl:public-share'
});