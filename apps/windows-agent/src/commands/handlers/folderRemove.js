import { logger } from '../../logging/logger.js';

export async function handleFolderRemove({ args, monitoringManager }) {
  const { folderId } = args || {};
  if (!folderId) throw new Error('folderId required');

  logger.info('folder.remove command', { folderId });

  const result = await monitoringManager.removeFolder({ folderId });

  return { folderId, removed: result.removed };
}