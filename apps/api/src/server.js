// ⭐ Connect Redis BEFORE importing app
// (because rate limiters initialize when app.js is imported)
import { getRedisClient, disconnectRedis } from './config/redis.js';
import logger from './config/logger.js';

// Step 1: Initialize Redis first
const redis = getRedisClient();
if (redis) {
  try {
    await redis.connect();
    // Wait a moment for 'connect' event to fire
    await new Promise((resolve) => setTimeout(resolve, 500));
    logger.info('Redis ready for rate limiters');
  } catch (err) {
    logger.warn('Redis connection failed, rate limiters will use memory store', {
      error: err.message
    });
  }
}

// Step 2: NOW import app (rate limiters will use Redis)
const { default: app } = await import('./app.js');
const { default: http } = await import('node:http');
const { env } = await import('./config/env.js');
const { connectDB, disconnectDB } = await import('./config/database.js');
const { createWebSocketServer } = await import('./sockets/webSocketServer.js');

async function start() {
  try {
    await connectDB();

    const PORT = env.PORT;
    const httpServer = http.createServer(app);
    const io = createWebSocketServer(httpServer);
    app.set('io', io);

    httpServer.listen(PORT, () => {
      logger.info('═══════════════════════════════════════════════════════');
      logger.info('🚀 Folder Controller API Started');
      logger.info('═══════════════════════════════════════════════════════');
      logger.info(`📡 Environment: ${env.NODE_ENV}`);
      logger.info(`🌐 HTTP:        http://localhost:${PORT}`);
      logger.info(`❤️  Health:      http://localhost:${PORT}/api/v1/health`);
      logger.info(`🔌 WebSocket:   ws://localhost:${PORT}/agent`);
      logger.info('═══════════════════════════════════════════════════════');
    });

    const shutdown = async (signal) => {
      logger.warn(`${signal} received. Shutting down gracefully...`);

      io.close();
      httpServer.close(async () => {
        await disconnectRedis();
        await disconnectDB();
        logger.info('✅ Server closed. Bye!');
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    logger.error('❌ Failed to start server', { error: error.message });
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection', { reason: String(reason) });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { error: err.message, stack: err.stack });
  process.exit(1);
});

start();