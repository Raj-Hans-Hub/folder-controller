import path from 'node:path';
import { resolveSafePath, validateNewName } from '../../filesystem/pathGuard.js';
import { createFile, createFolder } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileCreate({ args, monitoringManager }) {
  const { folderId, parentRelativePath = '', name, type = 'file', content = '' } = args || {};

  if (!folderId || !name) throw new Error('folderId and name required');

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const safeName = validateNewName(name);
  const parentPath = parentRelativePath
    ? resolveSafePath(watcher.folderPath, parentRelativePath)
    : watcher.folderPath;
  const targetPath = path.join(parentPath, safeName);

  logger.info('file.create command', { folderId, name, type });

  let result;
  if (type === 'folder') {
    result = await createFolder({ folderPath: targetPath });
  } else {
    result = await createFile({ filePath: targetPath, content });
  }

  return {
    folderId,
    relativePath: path.relative(watcher.folderPath, targetPath),
    name: safeName,
    type,
    sizeBytes: result.sizeBytes || 0
  };
}