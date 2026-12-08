import path from 'node:path';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { readFileAsBase64 } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileDownload({ args, monitoringManager }) {
  const { folderId, relativePath } = args || {};

  if (!folderId || !relativePath) {
    throw new Error('folderId and relativePath required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const sourcePath = resolveSafePath(watcher.folderPath, relativePath);

  logger.info('file.download command', { folderId, relativePath });

  const result = await readFileAsBase64({ filePath: sourcePath });

  return {
    folderId,
    relativePath,
    fileName: path.basename(sourcePath),
    base64Content: result.base64Content,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt
  };
}