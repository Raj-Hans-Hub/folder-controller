import crypto from 'node:crypto';
import FileShare from '../models/FileShare.js';
import FileMetadata from '../models/FileMetadata.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import PCDevice from '../models/PCDevice.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { sendAgentCommand } from './folder.service.js';
import { ApiError } from '../utils/ApiError.js';
import logger from '../config/logger.js';

const TOKEN_BYTES = 32; // 64 hex chars

function generateToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('hex');
}

// ───────────────────────── CREATE SHARE ─────────────────────────

export async function createShare({
  userId,
  fileId,
  expiresInHours = null,  // null = never expires
  password = null,
  permissions = { read: true, download: true }
}) {
  const file = await FileMetadata.findOne({
    _id: fileId,
    ownerId: userId,
    status: 'active'
  });

  if (!file) {
    throw ApiError.notFound('FILE_NOT_FOUND', 'File not found');
  }

  if (file.isLocked) {
    throw ApiError.conflict(
      'FILE_LOCKED',
      'Cannot share a locked file. Unlock it first.'
    );
  }

  const folder = await MonitoredFolder.findOne({
    _id: file.folderId,
    ownerId: userId
  });

  if (!folder) {
    throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');
  }

  const token = generateToken();
  const passwordHash = password ? await hashPassword(password) : null;
  const expiresAt = expiresInHours
    ? new Date(Date.now() + expiresInHours * 60 * 60 * 1000)
    : null;

  const share = await FileShare.create({
    ownerId: userId,
    fileId: file._id,
    folderId: folder._id,
    token,
    permissions,
    expiresAt,
    passwordHash
  });

  logger.info('File shared', {
    shareId: share._id.toString(),
    fileId: fileId,
    hasPassword: !!passwordHash,
    expiresAt
  });

  return {
    share: await FileShare.findById(share._id).select('+passwordHash').then(s => s.toSafeJSON()),
    shareUrl: `/s/${token}`,
    fileName: file.name
  };
}

// ───────────────────────── LIST MY SHARES ─────────────────────────

export async function listShares({ userId }) {
  const shares = await FileShare.find({
    ownerId: userId,
    revokedAt: null
  })
    .sort({ createdAt: -1 })
    .lean();

  // Attach file info
  const fileIds = shares.map((s) => s.fileId);
  const files = await FileMetadata.find({ _id: { $in: fileIds } }).lean();
  const fileMap = new Map(files.map((f) => [f._id.toString(), f]));

  return shares.map((s) => {
    const file = fileMap.get(s.fileId.toString());
    const now = new Date();
    const expired = s.expiresAt && s.expiresAt < now;

    return {
      id: s._id.toString(),
      fileId: s.fileId.toString(),
      fileName: file?.name || 'Deleted file',
      fileSize: file?.sizeBytes || 0,
      token: s.token,
      shareUrl: `/s/${s.token}`,
      permissions: s.permissions,
      hasPassword: !!s.passwordHash,
      expiresAt: s.expiresAt,
      expired,
      accessCount: s.accessCount,
      lastAccessedAt: s.lastAccessedAt,
      createdAt: s.createdAt
    };
  });
}

// ───────────────────────── REVOKE SHARE ─────────────────────────

export async function revokeShare({ userId, shareId }) {
  const share = await FileShare.findOne({ _id: shareId, ownerId: userId });
  if (!share) {
    throw ApiError.notFound('SHARE_NOT_FOUND', 'Share not found');
  }

  share.revokedAt = new Date();
  await share.save();

  logger.info('Share revoked', { shareId, userId });

  return { revoked: true };
}

// ───────────────────────── PUBLIC ACCESS ─────────────────────────

export async function getPublicShare({ token, password = null }) {
  const share = await FileShare.findOne({ token }).select('+passwordHash');

  if (!share) {
    throw ApiError.notFound('SHARE_NOT_FOUND', 'Share link not found');
  }

  if (!share.isValid()) {
    throw ApiError.notFound(
      'SHARE_EXPIRED',
      share.revokedAt ? 'This share has been revoked' : 'This share link has expired'
    );
  }

  // Password check
  if (share.passwordHash) {
    if (!password) {
      throw ApiError.unauthorized('PASSWORD_REQUIRED', 'This share is password-protected');
    }
    const isValid = await verifyPassword(password, share.passwordHash);
    if (!isValid) {
      throw ApiError.unauthorized('INVALID_PASSWORD', 'Incorrect password');
    }
  }

  // Get file info
  const file = await FileMetadata.findById(share.fileId);
  if (!file || file.status !== 'active') {
    throw ApiError.notFound('FILE_NOT_FOUND', 'The shared file no longer exists');
  }

  // Track access
  await FileShare.updateOne(
    { _id: share._id },
    { $inc: { accessCount: 1 }, $set: { lastAccessedAt: new Date() } }
  );

  return {
    fileName: file.name,
    fileSize: file.sizeBytes,
    mimeType: file.mimeType,
    extension: file.extension,
    hasPassword: !!share.passwordHash,
    permissions: share.permissions,
    expiresAt: share.expiresAt
  };
}

// ───────────────────────── PUBLIC DOWNLOAD ─────────────────────────

export async function downloadPublicShare({ token, password = null, io }) {
  const share = await FileShare.findOne({ token }).select('+passwordHash');

  if (!share) {
    throw ApiError.notFound('SHARE_NOT_FOUND', 'Share link not found');
  }

  if (!share.isValid()) {
    throw ApiError.notFound(
      'SHARE_EXPIRED',
      share.revokedAt ? 'This share has been revoked' : 'This share link has expired'
    );
  }

  if (share.passwordHash) {
    if (!password) {
      throw ApiError.unauthorized('PASSWORD_REQUIRED', 'Password required');
    }
    const isValid = await verifyPassword(password, share.passwordHash);
    if (!isValid) {
      throw ApiError.unauthorized('INVALID_PASSWORD', 'Incorrect password');
    }
  }

  if (!share.permissions.download) {
    throw ApiError.forbidden('DOWNLOAD_NOT_ALLOWED', 'Download is not allowed for this share');
  }

  const file = await FileMetadata.findById(share.fileId);
  if (!file || file.status !== 'active') {
    throw ApiError.notFound('FILE_NOT_FOUND', 'File no longer exists');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'The shared file is currently locked');
  }

  const folder = await MonitoredFolder.findById(share.folderId);
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const device = await PCDevice.findById(file.deviceId);
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'The PC hosting this file is offline'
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

  // Increment access
  await FileShare.updateOne(
    { _id: share._id },
    { $inc: { accessCount: 1 }, $set: { lastAccessedAt: new Date() } }
  );

  return {
    fileName: result.fileName,
    mimeType: file.mimeType || 'application/octet-stream',
    sizeBytes: result.sizeBytes,
    base64Content: result.base64Content
  };
}


// ───────────────────────── PUBLIC SHARE — CONTENT PREVIEW ─────────────────────────

export async function getPublicShareContent({ token, password = null, io }) {
  const share = await FileShare.findOne({ token }).select('+passwordHash');

  if (!share) {
    throw ApiError.notFound('SHARE_NOT_FOUND', 'Share link not found');
  }

  if (!share.isValid()) {
    throw ApiError.notFound(
      'SHARE_EXPIRED',
      share.revokedAt ? 'This share has been revoked' : 'This share link has expired'
    );
  }

  // Password check
  if (share.passwordHash) {
    if (!password) {
      throw ApiError.unauthorized('PASSWORD_REQUIRED', 'This share is password-protected');
    }
    const isValid = await verifyPassword(password, share.passwordHash);
    if (!isValid) {
      throw ApiError.unauthorized('INVALID_PASSWORD', 'Incorrect password');
    }
  }

  // Read permission required
  if (!share.permissions?.read) {
    throw ApiError.forbidden('READ_NOT_ALLOWED', 'Viewing is not allowed for this share');
  }

  const file = await FileMetadata.findById(share.fileId);
  if (!file || file.status !== 'active') {
    throw ApiError.notFound('FILE_NOT_FOUND', 'The shared file no longer exists');
  }

  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'The shared file is currently locked');
  }

  const folder = await MonitoredFolder.findById(share.folderId);
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const device = await PCDevice.findById(file.deviceId);
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  if (device.status !== 'online') {
    throw ApiError.conflict(
      'AGENT_OFFLINE',
      'The PC hosting this file is offline. Try again when the PC is online.'
    );
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'file.read',
    args: {
      folderId: folder._id.toString(),
      relativePath: file.relativePath
    },
    timeoutMs: 30000
  });

  // Track access
  await FileShare.updateOne(
    { _id: share._id },
    { $inc: { accessCount: 1 }, $set: { lastAccessedAt: new Date() } }
  );

  return {
    fileName: file.name,
    fileSize: file.sizeBytes,
    mimeType: file.mimeType,
    extension: file.extension,
    content: result.content,
    modifiedAt: result.modifiedAt,
    permissions: share.permissions
  };
}

// ───────────────────────── PUBLIC SHARE — STREAM (for media) ─────────────────────────

export async function streamPublicShare({ token, password = null, io }) {
  const share = await FileShare.findOne({ token }).select('+passwordHash');

  if (!share) throw ApiError.notFound('SHARE_NOT_FOUND', 'Share link not found');
  if (!share.isValid()) {
    throw ApiError.notFound('SHARE_EXPIRED', 'This share link has expired or been revoked');
  }

  if (share.passwordHash) {
    if (!password) throw ApiError.unauthorized('PASSWORD_REQUIRED', 'Password required');
    const ok = await verifyPassword(password, share.passwordHash);
    if (!ok) throw ApiError.unauthorized('INVALID_PASSWORD', 'Incorrect password');
  }

  if (!share.permissions?.read) {
    throw ApiError.forbidden('READ_NOT_ALLOWED', 'Viewing is not allowed');
  }

  const file = await FileMetadata.findById(share.fileId);
  if (!file || file.status !== 'active') {
    throw ApiError.notFound('FILE_NOT_FOUND', 'File no longer exists');
  }
  if (file.isLocked) {
    throw ApiError.conflict('FILE_LOCKED', 'The shared file is locked');
  }

  const folder = await MonitoredFolder.findById(share.folderId);
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');

  const device = await PCDevice.findById(file.deviceId);
  if (!device) throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  if (device.status !== 'online') {
    throw ApiError.conflict('AGENT_OFFLINE', 'The PC hosting this file is offline');
  }

  const result = await sendAgentCommand({
    io,
    deviceId: device._id,
    commandType: 'file.stream',
    args: {
      folderId: folder._id.toString(),
      relativePath: file.relativePath,
      offset: 0,
      length: null
    },
    timeoutMs: 120000
  });

  await FileShare.updateOne(
    { _id: share._id },
    { $inc: { accessCount: 1 }, $set: { lastAccessedAt: new Date() } }
  );

  return {
    fileName: result.fileName,
    mimeType: file.mimeType || 'application/octet-stream',
    totalSize: result.totalSize,
    base64Content: result.base64Content
  };
}