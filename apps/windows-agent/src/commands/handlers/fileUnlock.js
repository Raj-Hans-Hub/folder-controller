import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { fileExists } from '../../filesystem/operations.js';
import { unlockPath } from '../../filesystem/acl.js';
import { logger } from '../../logging/logger.js';

export async function handleFileUnlock({ args, monitoringManager }) {
  const { folderId, relativePath, fileId } = args || {};
  if (!folderId || !relativePath || !fileId) {
    throw new Error('folderId, relativePath, and fileId required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const targetPath = resolveSafePath(watcher.folderPath, relativePath);

  if (!(await fileExists(targetPath))) {
    throw new Error('File not found');
  }

  logger.info('file.unlock command', { folderId, relativePath });

  const result = await unlockPath({ fileId, targetPath });

  return {
    folderId,
    relativePath,
    fileId,
    locked: false
  };
}