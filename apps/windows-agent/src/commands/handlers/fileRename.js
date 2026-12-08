import path from 'node:path';
import { resolveSafePath, validateNewName } from '../../filesystem/pathGuard.js';
import { renameFile, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileRename({ args, monitoringManager }) {
  const { folderId, relativePath, newName } = args || {};

  if (!folderId || !relativePath || !newName) {
    throw new Error('folderId, relativePath, and newName required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) {
    throw new Error('Folder not being monitored');
  }

  const safeName = validateNewName(newName);
  const sourcePath = resolveSafePath(watcher.folderPath, relativePath);
  const targetPath = path.join(path.dirname(sourcePath), safeName);

  if (!(await fileExists(sourcePath))) {
    throw new Error('File not found');
  }

  logger.info('file.rename command', { folderId, relativePath, newName });

  const result = await renameFile({ sourcePath, targetPath });

  return {
    folderId,
    oldRelativePath: relativePath,
    newRelativePath: path.relative(watcher.folderPath, targetPath),
    newName: safeName,
    isDirectory: result.isDirectory
  };
}