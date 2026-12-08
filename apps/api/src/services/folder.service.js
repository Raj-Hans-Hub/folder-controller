import MonitoredFolder from '../models/MonitoredFolder.js';
import PCDevice from '../models/PCDevice.js';
import { ApiError } from '../utils/ApiError.js';
import { normalizedPath } from '../validators/folder.validator.js';
import logger from '../config/logger.js';

// Sends a command to agent via its socket. Returns a Promise that resolves
// with the command result, or rejects on timeout / error.
// `io` is the Socket.IO server instance.
export function sendAgentCommand({ io, deviceId, commandType, args, timeoutMs = 15000 }) {
  return new Promise((resolve, reject) => {
    const agentNs = io.of('/agent');
    const rooms = agentNs.adapter.rooms;

    let targetSocket = null;
    for (const [roomName, roomSet] of rooms.entries()) {
      if (roomName === `device:${deviceId.toString()}`) {
        for (const socketId of roomSet) {
          const sock = agentNs.sockets.get(socketId);
          if (sock) {
            targetSocket = sock;
            break;
          }
        }
        break;
      }
    }

    if (!targetSocket) {
      // ⭐ Agent offline — return offline error instead of throwing
      // Caller should decide: queue or fail
      const err = new Error('AGENT_OFFLINE');
      err.code = 'AGENT_OFFLINE';
      return reject(err);
    }

    const commandId = `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      targetSocket.off('agent:command:result', onResult);
      reject(new Error('AGENT_TIMEOUT'));
    }, timeoutMs);

    function onResult(payload) {
      if (!payload || payload.commandId !== commandId) return;
      if (done) return;
      done = true;
      clearTimeout(timer);
      targetSocket.off('agent:command:result', onResult);

      if (payload.status === 'success') {
        resolve(payload.data || {});
      } else {
        const err = new Error(payload.error?.message || 'Agent command failed');
        err.code = 'COMMAND_FAILED';
        reject(err);
      }
    }

    targetSocket.on('agent:command:result', onResult);

    targetSocket.emit('agent:command', {
      commandId,
      commandType,
      args
    });

    logger.info('Agent command dispatched', { deviceId: deviceId.toString(), commandType, commandId });
  });
}
export async function addFolder({ userId, io, deviceId, path, label }) {
  const device = await PCDevice.findOne({ _id: deviceId, ownerId: userId });
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');

  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'PC agent is offline. Please start the Folder Controller Agent.'
    );
  }

  const normPath = normalizedPath(path);

  const existing = await MonitoredFolder.findOne({
    ownerId: userId,
    deviceId,
    normalizedPath: normPath
  });

  let folder;
  if (existing) {
    logger.info('Folder re-add (existing record)', {
      folderId: existing._id.toString(),
      currentStatus: existing.status
    });
    folder = await MonitoredFolder.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          label,
          path,
          status: 'pending',
          statusMessage: null
        }
      },
      { new: true }
    );
  } else {
    folder = await MonitoredFolder.create({
      ownerId: userId,
      deviceId,
      label,
      path,
      normalizedPath: normPath,
      status: 'pending'
    });
  }

  // Send folder.add command to agent (idempotent — agent will restart if already watching)
  try {
    const result = await sendAgentCommand({
      io,
      deviceId,
      commandType: 'folder.add',
      args: {
        folderId: folder._id.toString(),
        path: folder.path,
        exclusions: folder.exclusions,
        recursive: folder.monitoringRules.recursive
      }
    });

    const updated = await MonitoredFolder.findByIdAndUpdate(
      folder._id,
      {
        $set: {
          status: 'active',
          statusMessage: null,
          stats: {
            fileCount: result.fileCount || 0,
            folderCount: result.folderCount || 0,
            totalSizeBytes: result.totalSizeBytes || 0,
            lastScanAt: new Date()
          }
        }
      },
      { new: true }
    );

    logger.info('Folder added and monitoring started', {
      folderId: folder._id.toString(),
      deviceId,
      fileCount: result.fileCount || 0
    });

    return updated.toSafeJSON();
  } catch (error) {
    await MonitoredFolder.findByIdAndUpdate(folder._id, {
      $set: {
        status: 'error',
        statusMessage: error.message || 'Failed to start monitoring'
      }
    });
    throw error;
  }
}
export async function removeFolder({ userId, io, folderId }) {
  const folder = await MonitoredFolder.findOne({ _id: folderId, ownerId: userId });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  if (folder.status === 'active') {
    try {
      await sendAgentCommand({
        io,
        deviceId: folder.deviceId,
        commandType: 'folder.remove',
        args: { folderId: folder._id.toString() }
      });
    } catch (error) {
      // Even if agent command fails, mark as removed on our side
      logger.warn('folder.remove command failed', { error: error.message });
    }
  }

  folder.status = 'removed';
  folder.statusMessage = null;
  await folder.save();

  return folder.toSafeJSON();
}

export async function listFolders({ userId, deviceId }) {
  const query = { ownerId: userId };
  if (deviceId) query.deviceId = deviceId;
  query.status = { $ne: 'removed' };

  const folders = await MonitoredFolder.find(query).sort({ createdAt: -1 });
  return folders.map((f) => f.toSafeJSON());
}

export async function updateFolder({ userId, folderId, updates }) {
  const folder = await MonitoredFolder.findOne({ _id: folderId, ownerId: userId });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  if (updates.label) folder.label = updates.label;
  if (updates.exclusions) folder.exclusions = updates.exclusions;

  await folder.save();
  return folder.toSafeJSON();
}