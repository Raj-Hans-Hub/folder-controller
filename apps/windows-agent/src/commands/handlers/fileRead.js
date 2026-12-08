import path from 'node:path';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { readFileContent, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileRead({ args, monitoringManager }) {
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

  logger.info('file.read command', { folderId, relativePath });

  const result = await readFileContent({
    filePath: sourcePath,
    fileName: path.basename(sourcePath)
  });

  return {
    folderId,
    relativePath,
    content: result.content,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt
  };
}