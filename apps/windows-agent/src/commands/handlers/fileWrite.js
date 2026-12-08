import path from 'node:path';
import { resolveSafePath } from '../../filesystem/pathGuard.js';
import { writeFileContent, fileExists } from '../../filesystem/operations.js';
import { logger } from '../../logging/logger.js';

export async function handleFileWrite({ args, monitoringManager }) {
  const { folderId, relativePath, content } = args || {};
  if (!folderId || !relativePath) {
    throw new Error('folderId and relativePath required');
  }
  if (typeof content !== 'string') {
    throw new Error('content must be a string');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  const sourcePath = resolveSafePath(watcher.folderPath, relativePath);
  if (!(await fileExists(sourcePath))) {
    throw new Error('File not found');
  }

  logger.info('file.write command', {
    folderId,
    relativePath,
    contentLength: content.length
  });

  const result = await writeFileContent({
    filePath: sourcePath,
    fileName: path.basename(sourcePath),
    content
  });

  return {
    folderId,
    relativePath,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt
  };
}