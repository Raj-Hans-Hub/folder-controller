import path from 'node:path';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { fileExists } from '../../filesystem/operations.js';
import { saveAclBackup, lockPath } from '../../filesystem/acl.js';
import { logger } from '../../logging/logger.js';

export async function handleFileLock({ args, monitoringManager }) {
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

  logger.info('file.lock command', { folderId, relativePath });

  // Save ACL first (for unlock)
  await saveAclBackup({ fileId, targetPath });

  // Apply lock
  const result = await lockPath({ targetPath });

  return {
    folderId,
    relativePath,
    fileId,
    locked: result.locked,
    method: result.method
  };
}