import chokidar from 'chokidar';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { logger } from '../logging/logger.js';
import { scanFolder } from '../sync/initialScan.js';

export class FolderWatcher {
  constructor({ folderId, path: folderPath, recursive, exclusions, onEvent }) {
    this.folderId = folderId;
    this.folderPath = folderPath;
    this.recursive = recursive;
    this.exclusions = exclusions || { paths: [], extensions: [] };
    this.onEvent = onEvent;
    this.watcher = null;
    this.pendingEvents = new Map();
  }

  isExcluded(filePath, isDirectory) {
    if (!isDirectory) {
      const ext = path.extname(filePath).toLowerCase();
      if (this.exclusions.extensions.includes(ext)) return true;
    }
    const rel = path.relative(this.folderPath, filePath);
    for (const ex of this.exclusions.paths) {
      if (rel === ex || rel.startsWith(ex + path.sep)) return true;
    }
    return false;
  }

  async start() {
    logger.info('Starting watcher', { folderId: this.folderId, path: this.folderPath });

    this.watcher = chokidar.watch(this.folderPath, {
      persistent: true,
      ignoreInitial: false,
      depth: this.recursive ? undefined : 0,
      awaitWriteFinish: {
        stabilityThreshold: 1500,
        pollInterval: 200
      },
      ignored: (filePath, stats) => {
        if (stats?.isDirectory()) return this.isExcluded(filePath, true);
        return this.isExcluded(filePath, false);
      }
    });

    return new Promise((resolve, reject) => {
      let firstScanDone = false;

      this.watcher.on('ready', async () => {
        firstScanDone = true;
        logger.info('Chokidar ready — running initial scan sync', {
          folderId: this.folderId
        });

        try {
          const stats = await scanFolder({
            folderId: this.folderId,
            folderPath: this.folderPath,
            recursive: this.recursive,
            exclusions: this.exclusions,
            onEvent: (event) => this.onEvent(event)
          });

          logger.info('Initial scan sync complete', {
            folderId: this.folderId,
            fileCount: stats.fileCount,
            folderCount: stats.folderCount,
            emitted: stats.emitted
          });

          resolve({
            fileCount: stats.fileCount,
            folderCount: stats.folderCount,
            totalSizeBytes: stats.totalSizeBytes
          });
        } catch (error) {
          logger.error('Initial scan failed', {
            folderId: this.folderId,
            error: error.message
          });
          resolve({ fileCount: 0, folderCount: 0, totalSizeBytes: 0 });
        }
      });

      this.watcher.on('add', (p, stats) => {
        if (!firstScanDone) return;
        this.emitDebounced(p, 'created', stats);
      });

      this.watcher.on('addDir', (p) => {
        if (!firstScanDone) return;
        this.emitDebounced(p, 'folder-created');
      });

      this.watcher.on('change', (p, stats) => {
        if (!firstScanDone) return;
        this.emitDebounced(p, 'modified', stats);
      });

      this.watcher.on('unlink', (p) => {
        if (!firstScanDone) return;
        this.emitDebounced(p, 'deleted');
      });

      this.watcher.on('unlinkDir', (p) => {
        if (!firstScanDone) return;
        this.emitDebounced(p, 'folder-deleted');
      });

      this.watcher.on('error', (error) => {
        logger.error('Watcher error', { folderId: this.folderId, error: error.message });
        reject(error);
      });
    });
  }

  emitDebounced(filePath, eventType, stats) {
    const key = `${filePath}:${eventType}`;
    if (this.pendingEvents.has(key)) {
      clearTimeout(this.pendingEvents.get(key));
    }

    const timer = setTimeout(async () => {
      this.pendingEvents.delete(key);

      try {
        let size = stats?.size || null;
        let contentHash = null;

        if (eventType === 'modified' || eventType === 'created') {
          try {
            const fileStats = fs.statSync(filePath);
            size = fileStats.size;
            if (size < 2 * 1024 * 1024) {
              contentHash = await hashFile(filePath);
            }
          } catch {}
        }

        this.onEvent({
          folderId: this.folderId,
          eventType,
          absolutePath: filePath,
          relativePath: path.relative(this.folderPath, filePath),
          sizeBytes: size,
          contentHash,
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        logger.error('Error emitting event', { error: err.message });
      }
    }, 800);

    this.pendingEvents.set(key, timer);
  }

  async stop() {
    if (!this.watcher) return;
    logger.info('Stopping watcher', { folderId: this.folderId });
    for (const timer of this.pendingEvents.values()) clearTimeout(timer);
    this.pendingEvents.clear();
    await this.watcher.close();
    this.watcher = null;
  }

  getStatus() {
    return {
      folderId: this.folderId,
      path: this.folderPath,
      running: !!this.watcher
    };
  }
}

async function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}