import path from 'node:path';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { quarantineFile, fileExists } from '../../filesystem/operations.js';
import { getQuarantineRoot } from '../../backup/quarantine.js';
import { logger } from '../../logging/logger.js';

export async function handleFileDelete({ args, monitoringManager }) {
  const { folderId, relativePath } = args || {};
  if (!folderId || !relativePath) {
    throw new Error('folderId and relativePath required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const sourcePath = resolveSafePath(watcher.folderPath, relativePath);

  if (!(await fileExists(sourcePath))) {
    throw new Error('File not found');
  }

  logger.info('file.delete command', { folderId, relativePath });

  const result = await quarantineFile({
    sourcePath,
    quarantineRoot: getQuarantineRoot(),
    folderId,
    folderPath: watcher.folderPath,
    originalRelativePath: relativePath
  });

  return {
    folderId,
    relativePath,
    quarantined: result.quarantined,
    quarantinePath: result.quarantinePath,
    quarantinedFileName: result.quarantinedFileName,
    sizeBytes: result.sizeBytes,
    isDirectory: result.isDirectory,
    quarantinedAt: result.quarantinedAt
  };
}