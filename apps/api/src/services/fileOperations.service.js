import path from 'node:path';
import FileMetadata from '../models/FileMetadata.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import PCDevice from '../models/PCDevice.js';
import { sendAgentCommand } from './folder.service.js';
import * as syncQueueService from './syncQueue.service.js';
import { logUserAction } from './activityLog.service.js';
import { ApiError } from '../utils/ApiError.js';
import logger from '../config/logger.js';

// ─────────────────────────── CONTEXT ───────────────────────────

async function getFileContext({ userId, fileId }) {
  const file = await FileMetadata.findOne({ _id: fileId, ownerId: userId, status: 'active' });
  if (!file) throw ApiError.notFound('FILE_NOT_FOUND', 'File not found');

  const folder = await MonitoredFolder.findOne({
    _id: file.folderId,
    ownerId: userId,
    status: 'active'
  });
  if (!folder) {
    throw ApiError.notFound(
      'FOLDER_NOT_ACTIVE',
      'The folder containing this file is not actively monitored'
    );
  }

  const device = await PCDevice.findOne({ _id: file.deviceId, ownerId: userId });
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');

  return { file, folder, device };
}

async function refreshFolderStats({ ownerId, folderId }) {
  const [count, totalSize, folderCount] = await Promise.all([
    FileMetadata.countDocuments({ ownerId, folderId, status: 'active', type: 'file' }),
    FileMetadata.aggregate([
      { $match: { ownerId, folderId, status: 'active', type: 'file' } },
      { $group: { _id: null, total: { $sum: '$sizeBytes' } } }
    ]),
    FileMetadata.countDocuments({ ownerId, folderId, status: 'active', type: 'folder' })
  ]);

  await MonitoredFolder.updateOne(
    { _id: folderId },
    {
      $set: {
        'stats.fileCount': count,
        'stats.folderCount': folderCount,
        'stats.totalSizeBytes': totalSize[0]?.total || 0,
        'stats.lastScanAt': new Date()
      }
    }
  );
}

// ─────────────────────────── QUEUE HELPER ───────────────────────────

async function queueOrSend({ io, userId, device, folderId, commandType, args, timeoutMs = 30000 }) {
  if (device.status !== 'online') {
    const job = await syncQueueService.enqueueJob({
      ownerId: userId,
      deviceId: device._id,
      folderId,
      type: commandType,
      payload: args
    });

    logger.info('Operation queued (agent offline)', {
      jobId: job._id.toString(),
      type: commandType,
      deviceId: device._id.toString()
    });

    return {
      queued: true,
      jobId: job._id.toString(),
      message: 'PC is offline. Action queued and will complete when PC reconnects.'
    };
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType,
    args,
    timeoutMs
  });

  return { queued: false, ...result };
}

// ─────────────────────────── ACTIVITY LOG HELPER ───────────────────────────

function makeLogContext(req) {
  if (!req) return {};
  return { req };
}

// ─────────────────────────── RENAME ───────────────────────────

export async function renameFile({ userId, io, fileId, newName, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  const oldRelativePath = file.relativePath;
  const oldName = file.name;

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.rename',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        newName
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.rename.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: newName,
        metadata: {
          oldName,
          newName,
          oldRelativePath,
          queued: true,
          jobId: result.jobId
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    // Update metadata optimistically
    const dirPart = oldRelativePath.includes('\\')
      ? oldRelativePath.substring(0, oldRelativePath.lastIndexOf('\\') + 1)
      : '';
    const newRel = dirPart + newName;

    await FileMetadata.updateOne(
      { _id: file._id },
      {
        $set: {
          relativePath: newRel,
          name: newName,
          extension: path.extname(newName).toLowerCase() || null
        }
      }
    );

    await refreshFolderStats({ ownerId: userId, folderId: folder._id });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.rename',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: newName,
      metadata: {
        oldName,
        newName,
        oldRelativePath,
        newRelativePath: newRel
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File renamed via cloud', { userId, fileId, newRel });

    return {
      fileId: file._id.toString(),
      queued: false,
      oldRelativePath,
      relativePath: newRel,
      name: newName
    };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.rename',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: oldName,
      metadata: { oldName, newName, oldRelativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── DELETE ───────────────────────────

export async function deleteFile({ userId, io, fileId, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.delete',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.delete.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: {
          relativePath: file.relativePath,
          sizeBytes: file.sizeBytes,
          queued: true,
          jobId: result.jobId
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne(
      { _id: file._id },
      { $set: { status: 'deleted', deletedAt: new Date() } }
    );

    await refreshFolderStats({ ownerId: userId, folderId: folder._id });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.delete',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: {
        relativePath: file.relativePath,
        sizeBytes: file.sizeBytes,
        quarantined: result.quarantined
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File deleted via cloud', { userId, fileId });

    return {
      fileId: file._id.toString(),
      queued: false,
      deleted: true,
      quarantined: result.quarantined
    };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.delete',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── CREATE ───────────────────────────

export async function createFileItem({
  userId,
  io,
  folderId,
  parentRelativePath,
  name,
  type,
  content,
  req = null
}) {
  const folder = await MonitoredFolder.findOne({
    _id: folderId,
    ownerId: userId,
    status: 'active'
  });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const device = await PCDevice.findOne({ _id: folder.deviceId, ownerId: userId });
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.create',
      args: { folderId, parentRelativePath, name, type, content }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.create.queued',
        resourceType: type,
        resourceName: name,
        metadata: {
          parentRelativePath,
          folderId: folder._id.toString(),
          queued: true,
          jobId: result.jobId
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: type === 'folder' ? 'folder.create' : 'file.create',
      resourceType: type,
      resourceName: name,
      metadata: {
        parentRelativePath,
        folderId: folder._id.toString(),
        relativePath: result.relativePath,
        sizeBytes: result.sizeBytes || 0
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File created via cloud', { userId, folderId, name, type });
    return { queued: false, ...result };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: type === 'folder' ? 'folder.create' : 'file.create',
      resourceType: type,
      resourceName: name,
      metadata: { parentRelativePath, folderId: folder._id.toString() },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── COPY ───────────────────────────

export async function copyFileItem({
  userId,
  io,
  fileId,
  destFolderId,
  destRelativePath,
  newName,
  req = null
}) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  const destFolder = await MonitoredFolder.findOne({
    _id: destFolderId,
    ownerId: userId,
    status: 'active'
  });
  if (!destFolder)
    throw ApiError.notFound('DEST_FOLDER_NOT_FOUND', 'Destination folder not found');

  if (destFolder.deviceId.toString() !== folder.deviceId.toString()) {
    throw ApiError.badRequest(
      'CROSS_DEVICE_NOT_SUPPORTED',
      'Copy between different PCs is not yet supported'
    );
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.copy',
      args: {
        folderId: folder._id.toString(),
        sourceRelativePath: file.relativePath,
        destFolderId: destFolder._id.toString(),
        destRelativePath: destRelativePath || '',
        newName: newName || null
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.copy.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: {
          sourceRelativePath: file.relativePath,
          destFolderId: destFolder._id.toString(),
          destRelativePath,
          queued: true
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.copy',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: {
        sourceRelativePath: file.relativePath,
        destFolderId: destFolder._id.toString(),
        destRelativePath: result.destRelativePath
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File copied via cloud', { userId, fileId, destFolderId });
    return { queued: false, ...result };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.copy',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { sourceRelativePath: file.relativePath, destFolderId },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── MOVE ───────────────────────────

export async function moveFileItem({
  userId,
  io,
  fileId,
  destFolderId,
  destRelativePath,
  newName,
  req = null
}) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  const destFolder = await MonitoredFolder.findOne({
    _id: destFolderId,
    ownerId: userId,
    status: 'active'
  });
  if (!destFolder)
    throw ApiError.notFound('DEST_FOLDER_NOT_FOUND', 'Destination folder not found');

  if (destFolder.deviceId.toString() !== folder.deviceId.toString()) {
    throw ApiError.badRequest(
      'CROSS_DEVICE_NOT_SUPPORTED',
      'Move between different PCs is not yet supported'
    );
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.move',
      args: {
        folderId: folder._id.toString(),
        sourceRelativePath: file.relativePath,
        destFolderId: destFolder._id.toString(),
        destRelativePath: destRelativePath || '',
        newName: newName || null
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.move.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: {
          sourceRelativePath: file.relativePath,
          destFolderId: destFolder._id.toString(),
          destRelativePath,
          queued: true
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne(
      { _id: file._id },
      {
        $set: {
          folderId: destFolder._id,
          relativePath: result.destRelativePath
        }
      }
    );

    await refreshFolderStats({ ownerId: userId, folderId: folder._id });
    await refreshFolderStats({ ownerId: userId, folderId: destFolder._id });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.move',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: {
        sourceRelativePath: file.relativePath,
        destFolderId: destFolder._id.toString(),
        destRelativePath: result.destRelativePath
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File moved via cloud', { userId, fileId, destFolderId });
    return { queued: false, ...result };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.move',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { sourceRelativePath: file.relativePath, destFolderId },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── READ (NOT QUEUED) ───────────────────────────

export async function readFileContent({ userId, io, fileId }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.type === 'folder') {
    throw ApiError.badRequest('IS_FOLDER', 'Cannot preview a folder');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'Cannot preview a locked file');
  }

  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'PC agent is offline. Cannot preview file until PC reconnects.'
    );
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'file.read',
    args: {
      folderId: folder._id.toString(),
      relativePath: file.relativePath
    }
  });

  logger.info('File read via cloud', { userId, fileId, sizeBytes: result.sizeBytes });

  return {
    fileId: file._id.toString(),
    name: file.name,
    relativePath: file.relativePath,
    content: result.content,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt
  };
}

// ─────────────────────────── WRITE (EDIT) ───────────────────────────

export async function writeFileContent({ userId, io, fileId, content, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.type === 'folder') {
    throw ApiError.badRequest('IS_FOLDER', 'Cannot edit a folder');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'Cannot edit a locked file');
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.write',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        content
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.write.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: { relativePath: file.relativePath, queued: true },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne(
      { _id: file._id },
      {
        $set: {
          sizeBytes: result.sizeBytes,
          modifiedAtFs: new Date(result.modifiedAt)
        }
      }
    );

    await refreshFolderStats({ ownerId: userId, folderId: folder._id });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.modify',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: {
        relativePath: file.relativePath,
        sizeBytes: result.sizeBytes
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File written via cloud', { userId, fileId, sizeBytes: result.sizeBytes });

    return {
      fileId: file._id.toString(),
      queued: false,
      sizeBytes: result.sizeBytes,
      modifiedAt: result.modifiedAt
    };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.modify',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── UPLOAD ───────────────────────────

export async function uploadFile({
  userId,
  io,
  folderId,
  parentRelativePath,
  fileName,
  base64Content,
  overwrite,
  req = null
}) {
  const folder = await MonitoredFolder.findOne({
    _id: folderId,
    ownerId: userId,
    status: 'active'
  });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found or not active');

  const device = await PCDevice.findOne({ _id: folder.deviceId, ownerId: userId });
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.upload',
      args: {
        folderId: folder._id.toString(),
        parentRelativePath: parentRelativePath || '',
        fileName,
        base64Content,
        overwrite: !!overwrite
      },
      timeoutMs: 60000
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.upload.queued',
        resourceType: 'file',
        resourceName: fileName,
        metadata: {
          parentRelativePath,
          folderId: folder._id.toString(),
          sizeBytes: Math.floor((base64Content.length * 3) / 4),
          queued: true
        },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        queued: true,
        jobId: result.jobId,
        message: 'PC is offline. File upload queued and will complete when PC reconnects.'
      };
    }

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.upload',
      resourceType: 'file',
      resourceName: result.name,
      metadata: {
        parentRelativePath,
        folderId: folder._id.toString(),
        relativePath: result.relativePath,
        sizeBytes: result.sizeBytes
      },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File uploaded via cloud', {
      userId,
      folderId,
      name: result.name,
      sizeBytes: result.sizeBytes
    });

    return {
      queued: false,
      folderId,
      relativePath: result.relativePath,
      name: result.name,
      sizeBytes: result.sizeBytes,
      modifiedAt: result.modifiedAt
    };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.upload',
      resourceType: 'file',
      resourceName: fileName,
      metadata: { parentRelativePath, folderId: folder._id.toString() },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── DOWNLOAD / STREAM (NOT QUEUED) ───────────────────────────

export async function downloadFile({ userId, io, fileId }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.type === 'folder') {
    throw ApiError.badRequest('IS_FOLDER', 'Cannot download a folder directly.');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'The file is currently locked');
  }

  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'PC agent is offline. Cannot download until PC reconnects.'
    );
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'file.download',
    args: {
      folderId: folder._id.toString(),
      relativePath: file.relativePath
    },
    timeoutMs: 60000
  });

  logger.info('File downloaded via cloud', { userId, fileId, sizeBytes: result.sizeBytes });

  return {
    fileName: result.fileName,
    mimeType: file.mimeType || 'application/octet-stream',
    sizeBytes: result.sizeBytes,
    base64Content: result.base64Content
  };
}

export async function streamFile({ userId, io, fileId, offset = 0, length = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.type === 'folder') {
    throw ApiError.badRequest('IS_FOLDER', 'Cannot stream a folder');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'Cannot stream a locked file');
  }

  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'PC is offline. Media playback requires the PC to be online.'
    );
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'file.stream',
    args: {
      folderId: folder._id.toString(),
      relativePath: file.relativePath,
      offset,
      length
    },
    timeoutMs: 120000
  });

  logger.info('Media streamed via cloud', {
    userId,
    fileId,
    sizeBytes: result.totalSize
  });

  return {
    fileName: result.fileName,
    mimeType: file.mimeType || 'application/octet-stream',
    totalSize: result.totalSize,
    offset: result.offset,
    length: result.length,
    base64Content: result.base64Content
  };
}

// ─────────────────────────── LOCK / UNLOCK ───────────────────────────

export async function lockFile({ userId, io, fileId, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.type === 'folder') {
    throw ApiError.badRequest('IS_FOLDER', 'Locking folders is not yet supported');
  }

  if (file.isLocked) {
    throw ApiError.conflict('ALREADY_LOCKED', 'This file is already locked');
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.lock',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        fileId: file._id.toString()
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.lock.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: { relativePath: file.relativePath, queued: true },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne({ _id: file._id }, { $set: { isLocked: true } });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.lock',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath, method: result.method },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File locked', { userId, fileId });

    return { fileId: file._id.toString(), queued: false, locked: true, method: result.method };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.lock',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

export async function unlockFile({ userId, io, fileId, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (!file.isLocked) {
    throw ApiError.badRequest('NOT_LOCKED', 'This file is not locked');
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.unlock',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        fileId: file._id.toString()
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.unlock.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: { relativePath: file.relativePath, queued: true },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne({ _id: file._id }, { $set: { isLocked: false } });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.unlock',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File unlocked', { userId, fileId });

    return { fileId: file._id.toString(), queued: false, locked: false };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.unlock',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

// ─────────────────────────── HIDE / UNHIDE ───────────────────────────

export async function hideFile({ userId, io, fileId, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (file.isHidden) {
    throw ApiError.conflict('ALREADY_HIDDEN', 'This file is already hidden');
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.hide',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        fileId: file._id.toString()
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.hide.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: { relativePath: file.relativePath, queued: true },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne({ _id: file._id }, { $set: { isHidden: true } });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.hide',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File hidden', { userId, fileId });

    return { fileId: file._id.toString(), queued: false, hidden: true };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.hide',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

export async function unhideFile({ userId, io, fileId, req = null }) {
  const { file, folder, device } = await getFileContext({ userId, fileId });

  if (!file.isHidden) {
    throw ApiError.badRequest('NOT_HIDDEN', 'This file is not hidden');
  }

  try {
    const result = await queueOrSend({
      io,
      userId,
      device,
      folderId: folder._id,
      commandType: 'file.unhide',
      args: {
        folderId: folder._id.toString(),
        relativePath: file.relativePath,
        fileId: file._id.toString()
      }
    });

    if (result.queued) {
      await logUserAction({
        ownerId: userId,
        deviceId: device._id,
        action: 'file.unhide.queued',
        resourceType: 'file',
        resourceId: file._id,
        resourceName: file.name,
        metadata: { relativePath: file.relativePath, queued: true },
        result: 'success',
        ...makeLogContext(req)
      });

      return {
        fileId: file._id.toString(),
        queued: true,
        jobId: result.jobId,
        message: result.message
      };
    }

    await FileMetadata.updateOne({ _id: file._id }, { $set: { isHidden: false } });

    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.unhide',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'success',
      ...makeLogContext(req)
    });

    logger.info('File unhidden', { userId, fileId });

    return { fileId: file._id.toString(), queued: false, hidden: false };
  } catch (error) {
    await logUserAction({
      ownerId: userId,
      deviceId: device._id,
      action: 'file.unhide',
      resourceType: 'file',
      resourceId: file._id,
      resourceName: file.name,
      metadata: { relativePath: file.relativePath },
      result: 'failure',
      errorMessage: error.message,
      ...makeLogContext(req)
    });
    throw error;
  }
}

