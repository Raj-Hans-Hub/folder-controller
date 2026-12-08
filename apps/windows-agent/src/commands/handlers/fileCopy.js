import path from 'node:path';
import { resolveSafePath, validateNewName } from '../../filesystem/pathGuard.js';
import { copyFile, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

function generateCopyName(name, attempt = 0) {
  if (attempt === 0) return name;
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  return `${base} (copy${attempt > 1 ? ` ${attempt}` : ''})${ext}`;
}

export async function handleFileCopy({ args, monitoringManager }) {
  const { folderId, sourceRelativePath, destFolderId, destRelativePath, newName } = args || {};

  if (!folderId || !sourceRelativePath || !destFolderId) {
    throw new Error('folderId, sourceRelativePath, and destFolderId required');
  }

  const sourceWatcher = monitoringManager.watchers.get(folderId);
  const destWatcher = monitoringManager.watchers.get(destFolderId);
  if (!sourceWatcher) throw new Error('Source folder not monitored');
  if (!destWatcher) throw new Error('Destination folder not monitored');

  const sourcePath = resolveSafePath(sourceWatcher.folderPath, sourceRelativePath);
  if (!(await fileExists(sourcePath))) throw new Error('Source not found');

  const destDir = destRelativePath
    ? resolveSafePath(destWatcher.folderPath, destRelativePath)
    : destWatcher.folderPath;

  let finalName;
  if (newName) {
    finalName = validateNewName(newName);
  } else {
    finalName = path.basename(sourcePath);
    let attempt = 1;
    while (await fileExists(path.join(destDir, finalName))) {
      finalName = generateCopyName(path.basename(sourcePath), attempt);
      attempt++;
      if (attempt > 100) throw new Error('Too many copies');
    }
  }

  const targetPath = path.join(destDir, finalName);

  logger.info('file.copy command', { folderId, sourceRelativePath, destFolderId });

  const result = await copyFile({ sourcePath, targetPath });

  return {
    sourceFolderId: folderId,
    destFolderId,
    destRelativePath: path.relative(destWatcher.folderPath, targetPath),
    isDirectory: result.isDirectory
  };
}