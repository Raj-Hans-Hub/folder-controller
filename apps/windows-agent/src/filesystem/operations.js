import fs from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../logging/logger.js';

// ─────────────────────────── CONSTANTS ───────────────────────────

export const MAX_TEXT_FILE_SIZE = 1024 * 1024; // 1 MB
export const MAX_UPLOAD_SIZE = 100 * 1024 * 1024; // 10 MB

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.json', '.js', '.jsx', '.ts', '.tsx',
  '.html', '.htm', '.css', '.scss', '.php', '.sql', '.xml',
  '.csv', '.log', '.env', '.yml', '.yaml', '.ini', '.conf',
  '.gitignore', '.sh', '.bat', '.py', '.rb', '.go', '.rs',
  '.java', '.c', '.cpp', '.h', '.hpp', '.swift', '.kt',
  '.vue', '.svelte'
]);

// ─────────────────────────── HELPERS ───────────────────────────

export async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function getStats(p) {
  return await fs.stat(p);
}

async function safeRename(sourcePath, targetPath) {
  try {
    await fs.rename(sourcePath, targetPath);
  } catch (error) {
    if (error.code === 'EXDEV') {
      logger.info('Cross-drive rename detected, using copy+delete', {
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
    } else {
      throw error;
    }
  }
}

// ─────────────────────────── FILE OPERATIONS ───────────────────────────

export async function renameFile({ sourcePath, targetPath }) {
  if (sourcePath === targetPath) {
    return { renamed: false, reason: 'same-path' };
  }
  if (!(await fileExists(sourcePath))) {
    throw new Error('Source does not exist');
  }
  if (await fileExists(targetPath)) {
    throw new Error('Target already exists');
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await safeRename(sourcePath, targetPath);
  logger.info('File renamed', { sourcePath, targetPath });
  const stats = await fs.stat(targetPath);
  return {
    renamed: true,
    sourcePath,
    targetPath,
    sizeBytes: stats.size,
    isDirectory: stats.isDirectory()
  };
}

export async function copyFile({ sourcePath, targetPath }) {
  if (!(await fileExists(sourcePath))) {
    throw new Error('Source does not exist');
  }
  if (await fileExists(targetPath)) {
    throw new Error('Target already exists');
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const stats = await fs.stat(sourcePath);
  if (stats.isDirectory()) {
    await fs.cp(sourcePath, targetPath, { recursive: true });
  } else {
    await fs.copyFile(sourcePath, targetPath);
  }
  logger.info('File copied', { sourcePath, targetPath, isDirectory: stats.isDirectory() });
  return { copied: true, sourcePath, targetPath, isDirectory: stats.isDirectory() };
}

export async function moveFile({ sourcePath, targetPath }) {
  return renameFile({ sourcePath, targetPath });
}

export async function createFile({ filePath, content = '' }) {
  if (await fileExists(filePath)) {
    throw new Error('File already exists');
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf-8');
  logger.info('File created', { filePath });
  const stats = await fs.stat(filePath);
  return { created: true, filePath, sizeBytes: stats.size };
}

export async function createFolder({ folderPath }) {
  if (await fileExists(folderPath)) {
    throw new Error('Folder already exists');
  }
  await fs.mkdir(folderPath, { recursive: true });
  logger.info('Folder created', { folderPath });
  return { created: true, folderPath };
}

export async function quarantineFile({
  sourcePath,
  quarantineRoot,
  folderId,
  folderPath,
  originalRelativePath
}) {
  if (!(await fileExists(sourcePath))) {
    throw new Error('Source does not exist');
  }

  const targetDir = path.join(quarantineRoot, folderId);
  await fs.mkdir(targetDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const baseName = path.basename(sourcePath);
  const targetName = `${timestamp}__${baseName}`;
  const targetPath = path.join(targetDir, targetName);

  let origRel = originalRelativePath;
  if (!origRel && folderPath) {
    origRel = path.relative(folderPath, sourcePath).replace(/\\/g, '/');
  }

  const stats = await fs.stat(sourcePath);

  await safeRename(sourcePath, targetPath);

  try {
    const metaPath = path.join(targetDir, `${targetName}.meta.json`);
    const meta = {
      originalRelativePath: origRel || baseName,
      originalName: baseName,
      sizeBytes: stats.size,
      isDirectory: stats.isDirectory(),
      quarantinedAt: new Date().toISOString(),
      folderId,
      sourcePath
    };
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
    logger.info('Quarantine metadata written', { metaPath });
  } catch (err) {
    logger.warn('Failed to write quarantine metadata', { error: err.message });
  }

  const finalStats = await fs.stat(targetPath).catch(() => stats);
  logger.info('File quarantined', { sourcePath, targetPath });

  return {
    quarantined: true,
    sourcePath,
    quarantinePath: targetPath,
    quarantinedFileName: targetName,
    sizeBytes: finalStats.size,
    isDirectory: finalStats.isDirectory(),
    quarantinedAt: new Date().toISOString(),
    originalRelativePath: origRel
  };
}

// ─────────────────────────── TEXT READ / WRITE ───────────────────────────

export function isTextFile(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;
  const base = path.basename(fileName).toLowerCase();
  if (
    ['.gitignore', '.env', '.gitattributes', '.editorconfig', 'dockerfile', 'makefile'].includes(
      base
    )
  ) {
    return true;
  }
  return false;
}

export async function readFileContent({ filePath, fileName }) {
  if (!isTextFile(fileName)) {
    throw new Error(
      `File type not supported for preview (${path.extname(fileName) || 'no extension'})`
    );
  }

  const stats = await fs.stat(filePath);
  if (stats.isDirectory()) {
    throw new Error('Cannot read a folder');
  }

  if (stats.size > MAX_TEXT_FILE_SIZE) {
    throw new Error(
      `File too large (${(stats.size / 1024 / 1024).toFixed(2)} MB). Max ${
        MAX_TEXT_FILE_SIZE / 1024 / 1024
      } MB for preview.`
    );
  }

  let content;
  try {
    content = await fs.readFile(filePath, 'utf-8');
  } catch (error) {
    throw new Error(`Failed to read file as text: ${error.message}`);
  }

  return {
    content,
    sizeBytes: stats.size,
    modifiedAt: stats.mtime.toISOString()
  };
}

export async function writeFileContent({ filePath, fileName, content }) {
  if (!isTextFile(fileName)) {
    throw new Error('File type not supported for editing');
  }
  if (typeof content !== 'string') {
    throw new Error('Content must be a string');
  }

  const size = Buffer.byteLength(content, 'utf-8');
  if (size > MAX_TEXT_FILE_SIZE) {
    throw new Error(
      `Content too large (${(size / 1024 / 1024).toFixed(2)} MB). Max ${
        MAX_TEXT_FILE_SIZE / 1024 / 1024
      } MB.`
    );
  }

  if (!(await fileExists(filePath))) {
    throw new Error('File does not exist');
  }

  let previousContent = null;
  try {
    previousContent = await fs.readFile(filePath, 'utf-8');
  } catch {}

  await fs.writeFile(filePath, content, 'utf-8');
  logger.info('File content written', { filePath, size });

  const stats = await fs.stat(filePath);
  return {
    sizeBytes: stats.size,
    modifiedAt: stats.mtime.toISOString(),
    previousSizeBytes:
      previousContent !== null ? Buffer.byteLength(previousContent, 'utf-8') : null
  };
}

// ─────────────────────────── UPLOAD ───────────────────────────

export async function saveUploadedFile({ filePath, base64Content }) {
  if (typeof base64Content !== 'string') {
    throw new Error('base64Content must be a string');
  }

  let buffer;
  try {
    buffer = Buffer.from(base64Content, 'base64');
  } catch {
    throw new Error('Invalid base64 content');
  }

  if (buffer.length > MAX_UPLOAD_SIZE) {
    throw new Error(
      `File too large (${(buffer.length / 1024 / 1024).toFixed(2)} MB). Max ${
        MAX_UPLOAD_SIZE / 1024 / 1024
      } MB per file.`
    );
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);

  logger.info('File uploaded', { filePath, sizeBytes: buffer.length });

  const stats = await fs.stat(filePath);
  return {
    filePath,
    sizeBytes: stats.size,
    modifiedAt: stats.mtime.toISOString()
  };
}

// ─────────────────────────── DOWNLOAD ───────────────────────────
// ─────────────────────────── DOWNLOAD ───────────────────────────

export const MAX_DOWNLOAD_SIZE = 50 * 1024 * 1024; // 50 MB

export async function readFileAsBase64({ filePath }) {
  if (!(await fileExists(filePath))) {
    throw new Error('File does not exist');
  }

  const stats = await fs.stat(filePath);
  if (stats.isDirectory()) {
    throw new Error('Cannot download a folder. Please select individual files.');
  }

  if (stats.size > MAX_DOWNLOAD_SIZE) {
    throw new Error(
      `File too large (${(stats.size / 1024 / 1024).toFixed(2)} MB). Max ${
        MAX_DOWNLOAD_SIZE / 1024 / 1024
      } MB for download.`
    );
  }

  const buffer = await fs.readFile(filePath);
  const base64 = buffer.toString('base64');

  logger.info('File read for download', { filePath, sizeBytes: buffer.length });

  return {
    base64Content: base64,
    sizeBytes: buffer.length,
    modifiedAt: stats.mtime.toISOString()
  };
}