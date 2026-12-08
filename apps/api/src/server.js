import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/database.js';
import logger from './config/logger.js';
import { createWebSocketServer } from './sockets/webSocketServer.js';

async function start() {
  try {
    await connectDB();

    const PORT = env.PORT;

    const httpServer = http.createServer(app);

    const io = createWebSocketServer(httpServer);

    // Make io accessible via req.app.get('io')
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