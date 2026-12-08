import path from 'node:path';
import { resolveSafePath, validateNewName } from '../../filesystem/pathGuard.js';
import { moveFile, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileMove({ args, monitoringManager }) {
  const { folderId, sourceRelativePath, destFolderId, destRelativePath, newName } = args || {};

  if (!folderId || !sourceRelativePath || !destFolderId) {
    throw new Error('folderId, sourceRelativePath, and destFolderId required');
  }

  const sourceWatcher = monitoringManager.watchers.get(folderId);
  const destWatcher = monitoringManager.watchers.get(destFolderId);
  if (!sourceWatcher) throw new Error('Source folder not monitored');
  if (!destWatcher) throw new Error('Destination folder not monitored');

  if (folderId === destFolderId && sourceRelativePath === destRelativePath) {
    throw new Error('Source and destination are the same');
  }

  const sourcePath = resolveSafePath(sourceWatcher.folderPath, sourceRelativePath);
  if (!(await fileExists(sourcePath))) throw new Error('Source not found');

  const destDir = destRelativePath
    ? resolveSafePath(destWatcher.folderPath, destRelativePath)
    : destWatcher.folderPath;

  const finalName = newName ? validateNewName(newName) : path.basename(sourcePath);
  const targetPath = path.join(destDir, finalName);

  if (await fileExists(targetPath)) throw new Error('Destination already exists');

  logger.info('file.move command', { folderId, sourceRelativePath, destFolderId });

  const result = await moveFile({ sourcePath, targetPath });

  return {
    sourceFolderId: folderId,
    destFolderId,
    destRelativePath: path.relative(destWatcher.folderPath, targetPath),
    isDirectory: result.isDirectory
  };
}