import { FolderWatcher } from './watcher.js';
import { logger } from '../logging/logger.js';

export class MonitoringManager {
  constructor({ onFileEvent }) {
    this.watchers = new Map(); // folderId -> FolderWatcher
    this.onFileEvent = onFileEvent;
  }

  async addFolder({ folderId, path, recursive, exclusions }) {
    // If already watching, stop existing watcher first (idempotent re-add)
    if (this.watchers.has(folderId)) {
      logger.info('Folder already watched, restarting watcher', { folderId, path });
      try {
        await this.watchers.get(folderId).stop();
      } catch (err) {
        logger.warn('Error stopping existing watcher', { error: err.message });
      }
      this.watchers.delete(folderId);
    }

    const watcher = new FolderWatcher({
      folderId,
      path,
      recursive: recursive !== false,
      exclusions,
      onEvent: (event) => {
        if (this.onFileEvent) this.onFileEvent(event);
      }
    });

    const stats = await watcher.start();
    this.watchers.set(folderId, watcher);

    logger.info('Watcher added', { folderId, path, fileCount: stats.fileCount });

    return stats;
  }

  async removeFolder({ folderId }) {
    const watcher = this.watchers.get(folderId);
    if (!watcher) {
      logger.info('Folder not watched, nothing to remove', { folderId });
      return { removed: false, reason: 'not-watched' };
    }
    try {
      await watcher.stop();
    } catch (err) {
      logger.warn('Error stopping watcher', { error: err.message });
    }
    this.watchers.delete(folderId);
    logger.info('Watcher removed', { folderId });
    return { removed: true };
  }

  async stopAll() {
    for (const watcher of this.watchers.values()) {
      try {
        await watcher.stop();
      } catch (err) {
        logger.warn('Error stopping watcher during shutdown', { error: err.message });
      }
    }
    this.watchers.clear();
    logger.info('All watchers stopped');
  }

  getWatchedFolderIds() {
    return Array.from(this.watchers.keys());
  }

  isWatching(folderId) {
    return this.watchers.has(folderId);
  }
}