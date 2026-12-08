import { authenticateAgentSocket } from './auth.js';
import * as deviceService from '../services/device.service.js';
import * as syncQueueService from '../services/syncQueue.service.js';
import { processAgentFileEvents } from '../services/file.service.js';
import PCDevice from '../models/PCDevice.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import logger from '../config/logger.js';

export function registerAgentSocket(io) {
  const agentNs = io.of('/agent');

  agentNs.on('connection', (socket) => {
    logger.info('Agent socket connected (raw)', { socketId: socket.id });

    // ─────────────────────────────────────────────
    // HANDSHAKE
    // ─────────────────────────────────────────────
    socket.on('agent:handshake', async (payload, callback) => {
      try {
        const result = await authenticateAgentSocket(socket, payload);

        if (result.error) {
          socket.emit('agent:handshake:error', { message: result.error });
          socket.disconnect(true);
          return;
        }

        socket.data.deviceId = result.deviceId;

        const deviceDoc = await PCDevice.findById(result.deviceId);
        if (deviceDoc) {
          socket.data.ownerId = deviceDoc.ownerId.toString();
        }

        await deviceService.markDeviceOnline({
          deviceId: result.deviceId,
          socketId: socket.id
        });

        socket.join(`device:${result.deviceId}`);
        if (socket.data.ownerId) {
          socket.join(`user:${socket.data.ownerId}`);
        }

        const response = {
          success: true,
          deviceId: result.deviceId
        };

        if (result.deviceSecret) {
          response.deviceSecret = result.deviceSecret;
          response.message =
            'Save the deviceSecret securely. It will NOT be sent again.';
        }

        // Send active folders so agent can restore monitoring
        if (deviceDoc) {
          const activeFolders = await MonitoredFolder.find({
            deviceId: result.deviceId,
            ownerId: deviceDoc.ownerId,
            status: { $in: ['active', 'pending'] }
          }).lean();

          response.activeFolders = activeFolders.map((f) => ({
            folderId: f._id.toString(),
            path: f.path,
            recursive: f.monitoringRules?.recursive !== false,
            exclusions: f.exclusions || { paths: [], extensions: [] }
          }));

          logger.info('Sending active folders to agent', {
            deviceId: result.deviceId,
            count: activeFolders.length
          });
        }

        socket.emit('agent:handshake:ack', response);
        if (typeof callback === 'function') callback(response);

        logger.info('Agent handshake complete', {
          socketId: socket.id,
          deviceId: result.deviceId,
          activeFolders: response.activeFolders?.length || 0
        });

        // NOTE: Pending jobs are NOT processed here.
        // They will be processed when agent sends 'agent:folders:ready'
        // (after all watchers are restored). This prevents race conditions.
      } catch (error) {
        logger.error('Agent handshake error', { error: error.message });
        socket.emit('agent:handshake:error', { message: 'Handshake failed' });
        socket.disconnect(true);
      }
    });

    // ─────────────────────────────────────────────
    // HEARTBEAT
    // ─────────────────────────────────────────────
    socket.on('agent:heartbeat', async () => {
      if (!socket.data.deviceId) return;
      try {
        await deviceService.markDeviceOnline({
          deviceId: socket.data.deviceId,
          socketId: socket.id
        });
        socket.emit('agent:heartbeat:ack', { timestamp: Date.now() });
      } catch (error) {
        logger.error('Heartbeat error', { error: error.message });
      }
    });

    // ─────────────────────────────────────────────
    // FILE EVENTS (batch)
    // ─────────────────────────────────────────────
    socket.on('agent:file:events', async (payload) => {
      if (!socket.data.deviceId) {
        socket.emit('agent:file:events:error', { message: 'Not authenticated' });
        return;
      }

      try {
        const device = await PCDevice.findById(socket.data.deviceId);
        if (!device) throw new Error('Device not found');

        const result = await processAgentFileEvents({
          device,
          events: payload?.events || []
        });

        socket.emit('agent:file:events:ack', {
          batchId: payload?.batchId,
          processed: result.processed
        });
      } catch (error) {
        logger.error('File events processing error', { error: error.message });
        socket.emit('agent:file:events:error', {
          batchId: payload?.batchId,
          message: error.message
        });
      }
    });

    // ─────────────────────────────────────────────
    // FOLDER RESTORE STATUS (per folder)
    // ─────────────────────────────────────────────
    socket.on('agent:folder:restored', async (payload) => {
      if (!socket.data.deviceId) return;
      try {
        const { folderId, success, error } = payload || {};
        if (!folderId) return;

        await MonitoredFolder.updateOne(
          { _id: folderId, deviceId: socket.data.deviceId },
          {
            $set: {
              status: success ? 'active' : 'error',
              statusMessage: success ? null : error || 'Failed to restore monitoring'
            }
          }
        );

        logger.info('Agent folder restore reported', {
          deviceId: socket.data.deviceId,
          folderId,
          success
        });
      } catch (error) {
        logger.error('Folder restore report error', { error: error.message });
      }
    });

    // ─────────────────────────────────────────────
    // FOLDERS READY (after all watchers restored)
    // ⭐ This triggers pending sync queue processing
    // ─────────────────────────────────────────────
    socket.on('agent:folders:ready', async (payload) => {
      if (!socket.data.deviceId) return;

      logger.info('Agent folders ready — processing pending jobs', {
        deviceId: socket.data.deviceId,
        folderCount: payload?.folderCount || 0
      });

      try {
        const result = await syncQueueService.processPendingJobs({
          io,
          deviceId: socket.data.deviceId,
          userId: socket.data.ownerId
        });

        if (result.processed > 0 || result.failed > 0) {
          logger.info('Sync queue processed (after folders ready)', {
            deviceId: socket.data.deviceId,
            processed: result.processed,
            failed: result.failed
          });
        }
      } catch (err) {
        logger.error('Failed to process sync queue after folders ready', {
          deviceId: socket.data.deviceId,
          error: err.message
        });
      }
    });

    // ─────────────────────────────────────────────
    // DISCONNECT
    // ─────────────────────────────────────────────
    socket.on('disconnect', async (reason) => {
      logger.info('Agent socket disconnected', {
        socketId: socket.id,
        deviceId: socket.data.deviceId,
        reason
      });

      if (socket.data.deviceId) {
        await deviceService.markDeviceOffline({
          deviceId: socket.data.deviceId
        });
      }
    });
  });

  logger.info('Agent socket namespace registered at /agent');
}