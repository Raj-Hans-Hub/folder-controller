import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import logger from '../config/logger.js';
import { registerAgentSocket } from './agentSocket.js';

export function createWebSocketServer(httpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true
    },
    pingInterval: 25000,
    pingTimeout: 20000,
    maxHttpBufferSize: 10 * 1024 * 1024
  });

  // Client namespace (browser real-time updates) — for future
  const clientNs = io.of('/client');
  clientNs.on('connection', (socket) => {
    logger.debug('Client socket connected', { socketId: socket.id });
    // Future: authenticate via JWT, join user room
  });

  // Agent namespace
  registerAgentSocket(io);

  logger.info('WebSocket server initialized (namespaces: /client, /agent)');

  return io;
}