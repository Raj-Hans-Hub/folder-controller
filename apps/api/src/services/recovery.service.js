import MonitoredFolder from '../models/MonitoredFolder.js';
import PCDevice from '../models/PCDevice.js';
import FileMetadata from '../models/FileMetadata.js';
import { sendAgentCommand } from './folder.service.js';
import { ApiError } from '../utils/ApiError.js';
import logger from '../config/logger.js';

async function getFolderContext({ userId, folderId }) {
  const folder = await MonitoredFolder.findOne({ _id: folderId, ownerId: userId });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const device = await PCDevice.findOne({ _id: folder.deviceId, ownerId: userId });
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'PC agent is offline. Please start the Folder Controller Agent.'
    );
  }

  return { folder, device };
}

export async function listQuarantined({ userId, io, folderId }) {
  const { folder, device } = await getFolderContext({ userId, folderId });

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'quarantine.list',
    args: { folderId: folder._id.toString() },
    timeoutMs: 30000
  });

  logger.info('Quarantine listed', {
    userId,
    folderId,
    count: result.count
  });

  return {
    folderId,
    count: result.count,
    items: result.items
  };
}

export async function restoreQuarantined({ userId, io, folderId, quarantinedFileName }) {
  const { folder, device } = await getFolderContext({ userId, folderId });

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'quarantine.restore',
    args: { folderId: folder._id.toString(), quarantinedFileName },
    timeoutMs: 30000
  });

  // Create/update FileMetadata for restored file
  try {
    await FileMetadata.updateOne(
      {
        ownerId: userId,
        folderId: folder._id,
        relativePath: result.restoredRelativePath
      },
      {
        $set: {
          deviceId: folder.deviceId,
          name: result.restoredRelativePath.split(/[\\/]/).pop(),
          type: result.isDirectory ? 'folder' : 'file',
          extension:
            '.' +
            (result.restoredRelativePath.split('.').pop() || '').toLowerCase(),
          status: 'active',
          deletedAt: null
        },
        $setOnInsert: {
          ownerId: userId,
          folderId: folder._id,
          relativePath: result.restoredRelativePath,
          sizeBytes: 0
        }
      },
      { upsert: true }
    );
  } catch (err) {
    logger.warn('Failed to upsert metadata after restore', { error: err.message });
  }

  logger.info('Quarantine restored', {
    userId,
    folderId,
    quarantinedFileName,
    restoredRelativePath: result.restoredRelativePath
  });

  return result;
}