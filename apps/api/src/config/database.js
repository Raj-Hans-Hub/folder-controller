import mongoose from 'mongoose';
import dns from 'node:dns';
import { env } from './env.js';
import logger from './logger.js';
dns.setServers(['8.8.8.8', '1.1.1.1']);

let isConnected = false;

export async function connectDB() {
  if (isConnected) {
    logger.info('MongoDB already connected');
    return;
  }

  try {
    mongoose.set('strictQuery', true);

    const conn = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 2
    });

    isConnected = true;

    logger.info(`✅ MongoDB connected: ${conn.connection.host}`);
    logger.info(`📊 Database: ${conn.connection.name}`);

    mongoose.connection.on('connected', () => {
      logger.info('MongoDB event: connected');
    });

    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB event: error', { error: err.message });
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB event: disconnected');
      isConnected = false;
    });

    mongoose.connection.on('reconnected', () => {
      logger.info('MongoDB event: reconnected');
      isConnected = true;
    });

    return conn;
  } catch (error) {
    logger.error('❌ MongoDB connection failed', { error: error.message });
    throw error;
  }
}

export async function disconnectDB() {
  if (!isConnected) return;

  try {
    await mongoose.disconnect();
    isConnected = false;
    logger.info('MongoDB disconnected gracefully');
  } catch (error) {
    logger.error('Error during MongoDB disconnect', { error: error.message });
  }
}

export function getDBStatus() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return {
    status: states[mongoose.connection.readyState] || 'unknown',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
    isConnected
  };
}