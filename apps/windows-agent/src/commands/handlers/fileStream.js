import path from 'node:path';
import fs from 'node:fs/promises';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

const MAX_MEDIA_SIZE = 200 * 1024 * 1024; // 100 MB (larger than regular download)

export async function handleFileStream({ args, monitoringManager }) {
  const { folderId, relativePath, offset = 0, length = null } = args || {};

  if (!folderId || !relativePath) {
    throw new Error('folderId and relativePath required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const sourcePath = resolveSafePath(watcher.folderPath, relativePath);

  if (!(await fileExists(sourcePath))) {
    throw new Error('File not found');
  }

  const stats = await fs.stat(sourcePath);
  if (stats.isDirectory()) {
    throw new Error('Cannot stream a folder');
  }

  if (stats.size > MAX_MEDIA_SIZE) {
    throw new Error(
      `Media too large (${(stats.size / 1024 / 1024).toFixed(2)} MB). Max ${
        MAX_MEDIA_SIZE / 1024 / 1024
      } MB for streaming.`
    );
  }

  logger.info('file.stream command', {
    folderId,
    relativePath,
    offset,
    length,
    sizeBytes: stats.size
  });

  const fh = await fs.open(sourcePath, 'r');
  try {
    const actualLength =
      length === null || length === undefined
        ? Math.max(0, stats.size - offset)
        : Math.min(length, stats.size - offset);

    const buffer = Buffer.alloc(actualLength);
    if (actualLength > 0) {
      await fh.read(buffer, 0, actualLength, offset);
    }

    const base64 = buffer.toString('base64');

    return {
      folderId,
      relativePath,
      fileName: path.basename(sourcePath),
      totalSize: stats.size,
      offset,
      length: actualLength,
      base64Content: base64,
      mtime: stats.mtime.toISOString()
    };
  } finally {
    await fh.close();
  }
}