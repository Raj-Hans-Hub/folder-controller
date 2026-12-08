import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { logger } from '../logging/logger.js';

const MAX_HASH_SIZE = 2 * 1024 * 1024; // 2 MB

async function hashFile(filePath, size) {
  if (size > MAX_HASH_SIZE) return null;
  try {
    return await new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = require('node:fs').createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  } catch {
    return null;
  }
}

async function walkDirectory({ rootPath, currentPath, recursive, exclusions, results }) {
  let entries;
  try {
    entries = await fs.readdir(currentPath, { withFileTypes: true });
  } catch (error) {
    logger.warn('Failed to read directory', { path: currentPath, error: error.message });
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(currentPath, entry.name);
    const relPath = path.relative(rootPath, fullPath);

    // Skip excluded
    if (isExcluded(relPath, entry.name, entry.isDirectory(), exclusions)) {
      continue;
    }

    try {
      if (entry.isSymbolicLink()) {
        // Skip symlinks — security
        continue;
      }

      if (entry.isDirectory()) {
        results.folders.push({ fullPath, relPath, name: entry.name });
        if (recursive) {
          await walkDirectory({
            rootPath,
            currentPath: fullPath,
            recursive,
            exclusions,
            results
          });
        }
      } else if (entry.isFile()) {
        const stats = await fs.stat(fullPath);
        const contentHash = await hashFile(fullPath, stats.size);
        results.files.push({
          fullPath,
          relPath,
          name: entry.name,
          sizeBytes: stats.size,
          modifiedAtFs: stats.mtime,
          contentHash
        });
      }
    } catch (error) {
      logger.warn('Failed to stat entry', { path: fullPath, error: error.message });
    }
  }
}

function isExcluded(relPath, name, isDirectory, exclusions) {
  if (!exclusions) return false;

  if (!isDirectory && exclusions.extensions?.length) {
    const ext = path.extname(name).toLowerCase();
    if (exclusions.extensions.includes(ext)) return true;
  }

  if (exclusions.paths?.length) {
    for (const ex of exclusions.paths) {
      if (relPath === ex || relPath.startsWith(ex + path.sep)) return true;
    }
  }

  return false;
}

export async function scanFolder({ folderId, folderPath, recursive, exclusions, onEvent, maxFiles = 10000 }) {
  logger.info('Starting initial scan', { folderId, path: folderPath });

  const results = { files: [], folders: [] };

  await walkDirectory({
    rootPath: folderPath,
    currentPath: folderPath,
    recursive: recursive !== false,
    exclusions,
    results
  });

  const totalFiles = results.files.length;
  const totalFolders = results.folders.length;

  logger.info('Initial scan walk complete', {
    folderId,
    totalFiles,
    totalFolders
  });

  // Emit folder events first (parents before children conceptually)
  let emitted = 0;
  const limit = Math.min(totalFiles + totalFolders, maxFiles);

  for (const folder of results.folders) {
    if (emitted >= limit) break;
    onEvent({
      folderId,
      eventType: 'folder-created',
      absolutePath: folder.fullPath,
      relativePath: folder.relPath,
      sizeBytes: 0,
      contentHash: null,
      timestamp: new Date().toISOString()
    });
    emitted++;
  }

  for (const file of results.files) {
    if (emitted >= limit) break;
    onEvent({
      folderId,
      eventType: 'created',
      absolutePath: file.fullPath,
      relativePath: file.relPath,
      sizeBytes: file.sizeBytes,
      contentHash: file.contentHash,
      timestamp: file.modifiedAtFs.toISOString()
    });
    emitted++;
  }

  if (totalFiles + totalFolders > maxFiles) {
    logger.warn('Initial scan limit reached', {
      folderId,
      scanned: totalFiles + totalFolders,
      emitted: limit,
      limit: maxFiles
    });
  }

  return {
    fileCount: totalFiles,
    folderCount: totalFolders,
    totalSizeBytes: results.files.reduce((sum, f) => sum + f.sizeBytes, 0),
    emitted
  };
}