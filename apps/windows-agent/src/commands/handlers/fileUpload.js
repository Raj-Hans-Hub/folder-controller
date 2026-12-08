import path from 'node:path';
import { resolveSafePath, validateNewName } from '../../filesystem/pathGuard.js';
import { saveUploadedFile, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileUpload({ args, monitoringManager }) {
  const {
    folderId,
    parentRelativePath = '',
    fileName,
    base64Content,
    overwrite = false
  } = args || {};

  if (!folderId || !fileName || !base64Content) {
    throw new Error('folderId, fileName, and base64Content required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const safeName = validateNewName(fileName);
  const parentPath = parentRelativePath
    ? resolveSafePath(watcher.folderPath, parentRelativePath)
    : watcher.folderPath;

  let finalName = safeName;
  let targetPath = path.join(parentPath, finalName);

  if (!overwrite && (await fileExists(targetPath))) {
    const ext = path.extname(safeName);
    const base = path.basename(safeName, ext);
    let attempt = 1;
    while (await fileExists(targetPath)) {
      finalName = `${base} (${attempt})${ext}`;
      targetPath = path.join(parentPath, finalName);
      attempt++;
      if (attempt > 100) throw new Error('Too many name conflicts');
    }
  }

  logger.info('file.upload command', {
    folderId,
    fileName: finalName,
    sizeBytes: Math.floor((base64Content.length * 3) / 4)
  });

  const result = await saveUploadedFile({
    filePath: targetPath,
    base64Content
  });

  return {
    folderId,
    relativePath: path.relative(watcher.folderPath, targetPath),
    name: finalName,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt
  };
}