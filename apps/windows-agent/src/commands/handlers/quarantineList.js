import { listQuarantinedItems } from '../../backup/quarantine.js';
import { logger } from '../../logging/logger.js';

export async function handleQuarantineList({ args }) {
  const { folderId } = args || {};
  if (!folderId) throw new Error('folderId required');

  logger.info('quarantine.list command', { folderId });

  const items = await listQuarantinedItems({ folderId });

  return {
    folderId,
    count: items.length,
    items
  };
}