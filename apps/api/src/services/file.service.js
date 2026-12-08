import path from 'node:path';
import FileMetadata from '../models/FileMetadata.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import { ApiError } from '../utils/ApiError.js';
import { logAgentAction } from './activityLog.service.js';
import logger from '../config/logger.js';

const MIME_MAP = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.jsx': 'text/javascript',
  '.ts': 'text/typescript',
  '.tsx': 'text/typescript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.csv': 'text/csv',
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.zip': 'application/zip'
};

function guessMimeType(name) {
  const ext = path.extname(name).toLowerCase();
  return MIME_MAP[ext] || null;
}

// ─────────────────────────── BATCH UPSERT (from agent) ───────────────────────────

export async function processAgentFileEvents({ device, events }) {
  if (!Array.isArray(events) || events.length === 0) return { processed: 0 };

  const folderIds = new Set(events.map((e) => e.folderId));

  // Validate all folders belong to this owner + device
  const folders = await MonitoredFolder.find({
    _id: { $in: Array.from(folderIds) },
    ownerId: device.ownerId,
    deviceId: device._id
  });

  const folderMap = new Map(folders.map((f) => [f._id.toString(), f]));
  const touchedFolderIds = new Set();

  let processed = 0;

  for (const evt of events) {
    const folder = folderMap.get(evt.folderId);
    if (!folder) {
      logger.warn('Event for unknown folder', { folderId: evt.folderId });
      continue;
    }

    const relPath = evt.relativePath;
    const name = path.basename(relPath);
    const extension = path.extname(name).toLowerCase() || null;
    const isFolder =
      evt.eventType === 'folder-created' || evt.eventType === 'folder-deleted';
    const type = isFolder ? 'folder' : 'file';

    // ── Handle Deletion ──
    if (evt.eventType === 'deleted' || evt.eventType === 'folder-deleted') {
      const existing = await FileMetadata.findOne({
        ownerId: device.ownerId,
        folderId: folder._id,
        relativePath: relPath
      });

      await FileMetadata.updateOne(
        { ownerId: device.ownerId, folderId: folder._id, relativePath: relPath },
        { $set: { status: 'deleted', deletedAt: new Date() } }
      );

      // ⭐ Log deletion (only if file was previously tracked — avoid noise)
      if (existing) {
        await logAgentAction({
          ownerId: device.ownerId,
          deviceId: device._id,
          action: isFolder ? 'folder.delete' : 'file.delete',
          resourceType: type,
          resourceId: existing._id,
          resourceName: name,
          metadata: {
            relativePath: relPath,
            folderId: folder._id.toString(),
            folderLabel: folder.label,
            sizeBytes: existing.sizeBytes || 0
          },
          result: 'success'
        });
      }
    } else {
      // ── Handle Create/Modify ──
      const existing = await FileMetadata.findOne({
        ownerId: device.ownerId,
        folderId: folder._id,
        relativePath: relPath
      });

      const isNew = !existing;

      await FileMetadata.updateOne(
        { ownerId: device.ownerId, folderId: folder._id, relativePath: relPath },
        {
          $set: {
            deviceId: device._id,
            name,
            type,
            extension,
            mimeType: isFolder ? null : guessMimeType(name),
            sizeBytes: evt.sizeBytes || 0,
            contentHash: evt.contentHash || null,
            modifiedAtFs: evt.timestamp ? new Date(evt.timestamp) : new Date(),
            status: 'active',
            deletedAt: null
          },
          $setOnInsert: {
            ownerId: device.ownerId,
            folderId: folder._id,
            relativePath: relPath
          }
        },
        { upsert: true }
      );

      // ⭐ Log creation/modification
      let actionType;
      if (evt.eventType === 'folder-created') actionType = 'folder.create';
      else if (evt.eventType === 'created') actionType = 'file.create';
      else if (evt.eventType === 'modified') actionType = 'file.modify';
      else actionType = 'file.change';

      // Skip logging if this is from initial scan (many events at once)
      // Heuristic: Skip if very old timestamp (older than 5 min ago) AND is a new file
      // This prevents initial scan noise
      const eventTime = evt.timestamp ? new Date(evt.timestamp) : new Date();
      const isRecent = Date.now() - eventTime.getTime() < 5 * 60 * 1000;
      const isInitialScanEvent = isNew && !isRecent;

      if (!isInitialScanEvent) {
        await logAgentAction({
          ownerId: device.ownerId,
          deviceId: device._id,
          action: actionType,
          resourceType: type,
          resourceId: existing?._id || null,
          resourceName: name,
          metadata: {
            relativePath: relPath,
            folderId: folder._id.toString(),
            folderLabel: folder.label,
            sizeBytes: evt.sizeBytes || 0,
            contentHash: evt.contentHash || null,
            isNew
          },
          result: 'success'
        });
      }
    }

    touchedFolderIds.add(folder._id.toString());
    processed++;
  }

  // Update folder stats
  for (const folderId of touchedFolderIds) {
    await refreshFolderStats({ ownerId: device.ownerId, folderId });
  }

  logger.info('Agent file events processed', {
    deviceId: device._id.toString(),
    count: processed,
    foldersTouched: touchedFolderIds.size
  });

  return { processed };
}

// ─────────────────────────── FOLDER STATS ───────────────────────────

async function refreshFolderStats({ ownerId, folderId }) {
  const [count, totalSize, folderCount] = await Promise.all([
    FileMetadata.countDocuments({
      ownerId,
      folderId,
      status: 'active',
      type: 'file'
    }),
    FileMetadata.aggregate([
      {
        $match: {
          ownerId,
          folderId,
          status: 'active',
          type: 'file'
        }
      },
      { $group: { _id: null, total: { $sum: '$sizeBytes' } } }
    ]),
    FileMetadata.countDocuments({
      ownerId,
      folderId,
      status: 'active',
      type: 'folder'
    })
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

// ─────────────────────────── LIST FILES ───────────────────────────

export async function listFiles({
  userId,
  folderId,
  parentPath = '',
  search,
  type,
  includeDeleted,
  limit,
  skip
}) {
  const folder = await MonitoredFolder.findOne({ _id: folderId, ownerId: userId });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const query = { ownerId: userId, folderId };
  if (!includeDeleted) query.status = 'active';
  if (type && type !== 'all') query.type = type;

  // Filter by parent path (direct children of current folder)
  if (parentPath) {
    const normalizedParent = parentPath.replace(/\\/g, '/').replace(/\/+$/, '');
    const escaped = escapeRegex(normalizedParent);
    const regex = new RegExp(`^${escaped}[\\\\/][^\\\\/]+$`, 'i');
    query.relativePath = { $regex: regex };
  } else {
    // Root level: relativePath has no separators
    query.relativePath = { $not: /[\\/]/ };
  }

  if (search) {
    // Search within current folder subtree
    const searchQuery = { ...query };
    delete searchQuery.relativePath;

    if (parentPath) {
      const normalizedParent = parentPath.replace(/\\/g, '/').replace(/\/+$/, '');
      const escaped = escapeRegex(normalizedParent);
      const subRegex = new RegExp(`^${escaped}[\\\\/]`, 'i');
      searchQuery.relativePath = { $regex: subRegex };
    }

    searchQuery.$or = [
      { name: { $regex: escapeRegex(search), $options: 'i' } },
      { relativePath: { $regex: escapeRegex(search), $options: 'i' } }
    ];

    const [items, total] = await Promise.all([
      FileMetadata.find(searchQuery)
        .sort({ type: -1, name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FileMetadata.countDocuments(searchQuery)
    ]);

    return {
      items: items.map(mapFileItem),
      total,
      limit,
      skip
    };
  }

  const [items, total] = await Promise.all([
    FileMetadata.find(query)
      .sort({ type: -1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FileMetadata.countDocuments(query)
  ]);

  return {
    items: items.map(mapFileItem),
    total,
    limit,
    skip
  };
}

function mapFileItem(item) {
  return {
    id: item._id.toString(),
    relativePath: item.relativePath,
    name: item.name,
    type: item.type,
    extension: item.extension,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    contentHash: item.contentHash,
    modifiedAtFs: item.modifiedAtFs,
    status: item.status,
    isLocked: item.isLocked || false,
    isHidden: item.isHidden || false
  };
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}