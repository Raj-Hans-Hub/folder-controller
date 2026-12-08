import { validateFolderPath } from '../../filesystem/pathGuard.js';
import { logger } from '../../logging/logger.js';

export async function handleFolderAdd({ args, monitoringManager }) {
  const { folderId, path, recursive, exclusions } = args || {};

  if (!folderId || !path) {
    throw new Error('folderId and path required');
  }

  logger.info('folder.add command', { folderId, path });

  // Validate path
  const { resolvedPath } = validateFolderPath(path);

  // Start monitoring (idempotent — restarts if already watched)
  const stats = await monitoringManager.addFolder({
    folderId,
    path: resolvedPath,
    recursive: recursive !== false,
    exclusions
  });

  return {
    folderId,
    path: resolvedPath,
    fileCount: stats.fileCount || 0,
    folderCount: stats.folderCount || 0,
    totalSizeBytes: stats.totalSizeBytes || 0
  };
}