import mongoose from 'mongoose';
import PCDevice from '../models/PCDevice.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import FileMetadata from '../models/FileMetadata.js';
import SyncJob from '../models/SyncJob.js';
import FileShare from '../models/FileShare.js';
import logger from '../config/logger.js';

export async function getOverview({ userId }) {
  const ownerObjectId = new mongoose.Types.ObjectId(userId);

  const [
    devices,
    folders,
    fileStats,
    syncJobs,
    shares,
    lockedHidden,
    recentFiles,
    recentDeleted
  ] = await Promise.all([
    // Devices
    PCDevice.find({ ownerId: ownerObjectId }).lean(),

    // Folders
    MonitoredFolder.find({ ownerId: ownerObjectId, status: { $ne: 'removed' } }).lean(),

    // File stats
    FileMetadata.aggregate([
      { $match: { ownerId: ownerObjectId, status: 'active' } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          totalSize: { $sum: '$sizeBytes' }
        }
      }
    ]),

    // Sync jobs
    SyncJob.countDocuments({
      ownerId: ownerObjectId,
      status: { $in: ['pending', 'processing', 'failed'] }
    }),

    // Shares
    FileShare.countDocuments({
      ownerId: ownerObjectId,
      revokedAt: null,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    }),

    // Locked/hidden counts
    FileMetadata.aggregate([
      { $match: { ownerId: ownerObjectId, status: 'active' } },
      {
        $group: {
          _id: null,
          locked: { $sum: { $cond: ['$isLocked', 1, 0] } },
          hidden: { $sum: { $cond: ['$isHidden', 1, 0] } }
        }
      }
    ]),

    // Recent modified files
    FileMetadata.find({
      ownerId: ownerObjectId,
      status: 'active',
      modifiedAtFs: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
    })
      .sort({ modifiedAtFs: -1 })
      .limit(10)
      .lean(),

    // Recently deleted (quarantine)
    FileMetadata.find({
      ownerId: ownerObjectId,
      status: 'deleted',
      deletedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
    })
      .sort({ deletedAt: -1 })
      .limit(10)
      .lean()
  ]);

  const stats = fileStats[0] || { total: 0, totalSize: 0 };
  const lockStats = lockedHidden[0] || { locked: 0, hidden: 0 };

  const onlineDevices = devices.filter((d) => d.status === 'online').length;
  const activeFolders = folders.filter((f) => f.status === 'active').length;

  return {
    pcs: {
      total: devices.length,
      online: onlineDevices,
      offline: devices.length - onlineDevices,
      list: devices.slice(0, 5).map((d) => ({
        id: d._id.toString(),
        name: d.deviceName,
        status: d.status,
        lastSeenAt: d.lastSeenAt
      }))
    },
    folders: {
      total: folders.length,
      active: activeFolders,
      paused: folders.filter((f) => f.status === 'paused').length,
      error: folders.filter((f) => f.status === 'error').length
    },
    files: {
      total: stats.total,
      totalSizeBytes: stats.totalSize || 0
    },
    syncQueue: {
      pendingCount: syncJobs
    },
    shares: {
      activeCount: shares
    },
    security: {
      lockedFiles: lockStats.locked || 0,
      hiddenFiles: lockStats.hidden || 0
    },
    recentFiles: recentFiles.map((f) => ({
      id: f._id.toString(),
      name: f.name,
      relativePath: f.relativePath,
      type: f.type,
      sizeBytes: f.sizeBytes,
      isLocked: f.isLocked,
      modifiedAtFs: f.modifiedAtFs
    })),
    recentDeleted: recentDeleted.map((f) => ({
      id: f._id.toString(),
      name: f.name,
      relativePath: f.relativePath,
      type: f.type,
      sizeBytes: f.sizeBytes,
      deletedAt: f.deletedAt
    }))
  };
}