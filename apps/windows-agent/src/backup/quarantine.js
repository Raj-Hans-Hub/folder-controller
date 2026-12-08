import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

export function getQuarantineRoot() {
  return path.join(env.PATHS.APP_DATA_DIR, 'quarantine');
}

export function getFolderQuarantineDir(folderId) {
  return path.join(getQuarantineRoot(), folderId);
}

// Cross-drive-safe move (copy + delete on EXDEV)
async function safeMove(sourcePath, targetPath) {
  try {
    await fs.rename(sourcePath, targetPath);
    return { moved: true, copied: false };
  } catch (error) {
    if (error.code === 'EXDEV') {
      logger.info('Cross-drive move detected, using copy+delete', {
        sourcePath,
        targetPath
      });
      const stats = await fs.stat(sourcePath);
      if (stats.isDirectory()) {
        await fs.cp(sourcePath, targetPath, { recursive: true });
        await fs.rm(sourcePath, { recursive: true, force: true });
      } else {
        await fs.copyFile(sourcePath, targetPath);
        await fs.unlink(sourcePath);
      }
      return { moved: true, copied: true };
    }
    throw error;
  }
}

export async function writeQuarantineMetadata({
  folderId,
  quarantinedFileName,
  originalRelativePath,
  sizeBytes,
  isDirectory
}) {
  const dir = getFolderQuarantineDir(folderId);
  const metaPath = path.join(dir, `${quarantinedFileName}.meta.json`);
  const meta = {
    originalRelativePath,
    originalName: path.basename(originalRelativePath),
    sizeBytes,
    isDirectory: !!isDirectory,
    quarantinedAt: new Date().toISOString(),
    folderId
  };
  await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  logger.info('Quarantine metadata written', { metaPath });
  return meta;
}

export async function readQuarantineMetadata({ folderId, quarantinedFileName }) {
  const dir = getFolderQuarantineDir(folderId);
  const metaPath = path.join(dir, `${quarantinedFileName}.meta.json`);
  try {
    const raw = await fs.readFile(metaPath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function listQuarantinedItems({ folderId }) {
  const dir = getFolderQuarantineDir(folderId);
  if (!fsSync.existsSync(dir)) return [];

  const entries = await fs.readdir(dir);
  const items = [];

  for (const name of entries) {
    if (name.endsWith('.meta.json')) continue;

    const fullPath = path.join(dir, name);
    const stats = await fs.stat(fullPath).catch(() => null);
    if (!stats) continue;

    const meta = await readQuarantineMetadata({ folderId, quarantinedFileName: name });

    const match = name.match(/^(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)__(.+)$/);

    let quarantinedAt = null;
    if (match) {
      const parts = match[1].match(
        /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/
      );
      if (parts) {
        quarantinedAt = new Date(
          `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}.${parts[7]}Z`
        );
      }
    }

    items.push({
      quarantinedFileName: name,
      originalName: meta?.originalName || (match ? match[2] : name),
      originalRelativePath: meta?.originalRelativePath || null,
      sizeBytes: stats.size,
      isDirectory: stats.isDirectory(),
      quarantinedAt:
        (meta?.quarantinedAt && new Date(meta.quarantinedAt)) ||
        quarantinedAt ||
        stats.mtime,
      hasMetadata: !!meta
    });
  }

  items.sort((a, b) => new Date(b.quarantinedAt) - new Date(a.quarantinedAt));

  return items;
}

export async function restoreQuarantinedItem({
  folderId,
  folderPath,
  quarantinedFileName
}) {
  const dir = getFolderQuarantineDir(folderId);
  const sourcePath = path.join(dir, quarantinedFileName);

  if (!fsSync.existsSync(sourcePath)) {
    throw new Error('Quarantined file not found');
  }

  const meta = await readQuarantineMetadata({ folderId, quarantinedFileName });
  if (!meta || !meta.originalRelativePath) {
    throw new Error(
      'Cannot restore: metadata with original path is missing. This file was quarantined before metadata tracking was added.'
    );
  }

  const cleanRel = meta.originalRelativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleanRel.split('/').some((seg) => seg === '..')) {
    throw new Error('Invalid original path in metadata');
  }

  const targetPath = path.join(folderPath, cleanRel);

  await fs.mkdir(path.dirname(targetPath), { recursive: true });

  if (fsSync.existsSync(targetPath)) {
    // Auto-rename with timestamp on conflict
    const ext = path.extname(targetPath);
    const base = path.basename(targetPath, ext);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const newName = `${base} (restored ${stamp})${ext}`;
    const newTarget = path.join(path.dirname(targetPath), newName);

    // ⭐ Use safeMove (cross-drive safe)
    await safeMove(sourcePath, newTarget);

    logger.info('Quarantine restored (renamed due to conflict)', {
      sourcePath,
      targetPath: newTarget
    });
    await removeMetadataSafe(folderId, quarantinedFileName);
    return {
      restored: true,
      renamed: true,
      originalRelativePath: meta.originalRelativePath,
      restoredRelativePath: path.relative(folderPath, newTarget)
    };
  }

  // ⭐ Use safeMove (cross-drive safe)
  await safeMove(sourcePath, targetPath);

  logger.info('Quarantine restored', { sourcePath, targetPath });

  await removeMetadataSafe(folderId, quarantinedFileName);

  return {
    restored: true,
    renamed: false,
    originalRelativePath: meta.originalRelativePath,
    restoredRelativePath: path.relative(folderPath, targetPath)
  };
}

export async function purgeQuarantinedItem({ folderId, quarantinedFileName }) {
  const dir = getFolderQuarantineDir(folderId);
  const filePath = path.join(dir, quarantinedFileName);
  if (fsSync.existsSync(filePath)) {
    await fs.rm(filePath, { recursive: true, force: true });
    logger.info('Quarantined item purged', { filePath });
  }
  await removeMetadataSafe(folderId, quarantinedFileName);
  return { purged: true };
}

async function removeMetadataSafe(folderId, quarantinedFileName) {
  const dir = getFolderQuarantineDir(folderId);
  const metaPath = path.join(dir, `${quarantinedFileName}.meta.json`);
  try {
    if (fsSync.existsSync(metaPath)) {
      await fs.unlink(metaPath);
    }
  } catch (err) {
    logger.warn('Failed to remove quarantine metadata', {
      metaPath,
      error: err.message
    });
  }
}