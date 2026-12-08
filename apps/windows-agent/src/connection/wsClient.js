import { io } from 'socket.io-client';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { ReconnectStrategy } from './reconnect.js';
import { performHandshake } from './handshake.js';

const HEARTBEAT_INTERVAL = 30000; // 30 sec

export class AgentWebSocketClient {
  constructor({ onConnected, onDisconnected } = {}) {
    this.socket = null;
    this.reconnectStrategy = new ReconnectStrategy();
    this.heartbeatTimer = null;
    this.deviceId = null;
    this.isShuttingDown = false;
    this.onConnected = onConnected;
    this.onDisconnected = onDisconnected;
  }

  async connect() {
    const url = `${env.cloudUrl}/agent`;

    logger.info(`Connecting to ${url}`);

    this.socket = io(url, {
      transports: ['websocket'],
      reconnection: false, // we handle reconnection ourselves
      timeout: 10000
    });

    this.socket.on('connect', async () => {
      logger.info('Socket connected', { socketId: this.socket.id });

      try {
        const result = await performHandshake(this.socket);
        this.deviceId = result.deviceId;
        this.reconnectStrategy.reset();
        this.startHeartbeat();
        if (this.onConnected) this.onConnected(result);
        
      } catch (error) {
        logger.error('Handshake failed', { error: error.message });
        this.socket.disconnect();
        this.scheduleReconnect();
      }
    });

    this.socket.on('connect_error', (err) => {
      logger.error('Connection error', { error: err.message });
      this.scheduleReconnect();
    });

    this.socket.on('disconnect', (reason) => {
      logger.warn('Socket disconnected', { reason });
      this.stopHeartbeat();

      if (this.onDisconnected) this.onDisconnected(reason);

      if (!this.isShuttingDown) {
        this.scheduleReconnect();
      }
    });

    this.socket.on('agent:heartbeat:ack', (data) => {
      logger.debug('Heartbeat ack', data);
    });
  }

  scheduleReconnect() {
    if (this.isShuttingDown) return;

    const delay = this.reconnectStrategy.nextDelay();
    setTimeout(() => {
      if (!this.isShuttingDown) {
        logger.info('Attempting reconnect...');
        this.connect();
      }
    }, delay);
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket?.connected) {
        this.socket.emit('agent:heartbeat', { timestamp: Date.now() });
        logger.debug('Heartbeat sent');
      }
    }, HEARTBEAT_INTERVAL);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  async shutdown() {
    this.isShuttingDown = true;
    this.stopHeartbeat();

    if (this.socket) {
      this.socket.disconnect();
    }

    logger.info('WebSocket client shut down');
  }
}