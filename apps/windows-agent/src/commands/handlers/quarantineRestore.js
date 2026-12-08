import { restoreQuarantinedItem } from '../../backup/quarantine.js';
import { logger } from '../../logging/logger.js';

export async function handleQuarantineRestore({ args, monitoringManager }) {
  const { folderId, quarantinedFileName } = args || {};
  if (!folderId || !quarantinedFileName) {
    throw new Error('folderId and quarantinedFileName required');
  }

  const watcher = monitoringManager.watchers.get(folderId);
  if (!watcher) throw new Error('Folder not being monitored');

  logger.info('quarantine.restore command', { folderId, quarantinedFileName });

  const result = await restoreQuarantinedItem({
    folderId,
    folderPath: watcher.folderPath,
    quarantinedFileName
  });

  return {
    folderId,
    quarantinedFileName,
    ...result
  };
}