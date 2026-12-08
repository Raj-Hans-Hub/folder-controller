import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const FORBIDDEN_ROOTS = [
  'C:\\Windows',
  'C:\\Program Files',
  'C:\\Program Files (x86)',
  'C:\\ProgramData\\FolderController',
  'C:\\System Volume Information'
];

const FORBIDDEN_EXACT = ['C:\\', 'C:\\Windows\\System32', 'C:\\Users'];

function isWindows() {
  return process.platform === 'win32';
}

function normalize(p) {
  return path.resolve(p).toLowerCase();
}

export function validateFolderPath(inputPath) {
  if (!inputPath || typeof inputPath !== 'string') {
    throw new Error('Folder path is required');
  }
  if (inputPath.includes('\0')) {
    throw new Error('Invalid path characters');
  }

  if (!isWindows()) {
    const home = os.homedir();
    const normalized = normalize(inputPath);
    if (!normalized.startsWith(normalize(home))) {
      throw new Error(`Only folders under ${home} are allowed on this platform`);
    }
    if (!fs.existsSync(inputPath)) throw new Error('Folder does not exist');
    if (!fs.statSync(inputPath).isDirectory()) throw new Error('Path is not a folder');
    return { resolvedPath: path.resolve(inputPath) };
  }

  const resolved = path.resolve(inputPath);

  if (!fs.existsSync(resolved)) throw new Error('Folder does not exist');

  const stats = fs.statSync(resolved);
  if (!stats.isDirectory()) throw new Error('Path is not a folder');

  let realPath;
  try {
    realPath = fs.realpathSync(resolved);
  } catch {
    throw new Error('Cannot resolve real path');
  }

  const lower = realPath.toLowerCase();

  for (const forbidden of FORBIDDEN_EXACT) {
    if (lower === forbidden.toLowerCase()) {
      throw new Error(`Monitoring ${forbidden} is not allowed`);
    }
  }

  for (const forbidden of FORBIDDEN_ROOTS) {
    if (lower === forbidden.toLowerCase() || lower.startsWith(forbidden.toLowerCase() + '\\')) {
      throw new Error(`Monitoring ${forbidden} is not allowed`);
    }
  }

  return { resolvedPath: realPath };
}

// NEW: Resolve a relative path within a folder root, preventing escape.
export function resolveSafePath(folderRoot, relativePath) {
  if (!folderRoot) throw new Error('Folder root required');
  if (typeof relativePath !== 'string') throw new Error('Relative path required');

  // Normalize separators
  const cleaned = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');

  // Reject absolute paths, drive letters, UNC, parent traversal
  if (/^[a-zA-Z]:/.test(cleaned)) throw new Error('Absolute paths not allowed');
  if (cleaned.startsWith('//')) throw new Error('UNC paths not allowed');
  if (cleaned.split('/').some((seg) => seg === '..')) {
    throw new Error('Parent traversal not allowed');
  }
  if (cleaned.split('/').some((seg) => seg === '')) {
    // Allow at most one separator at end (folder path handled elsewhere)
  }

  const root = path.resolve(folderRoot);
  const target = path.resolve(root, cleaned);

  // Ensure target is within root
  const rootLower = root.toLowerCase();
  const targetLower = target.toLowerCase();
  if (
    targetLower !== rootLower &&
    !targetLower.startsWith(rootLower + path.sep.toLowerCase())
  ) {
    throw new Error('Path escapes folder root');
  }

  return target;
}

// Validate a new file/folder name (basename only, no separators)
export function validateNewName(name) {
  if (!name || typeof name !== 'string') throw new Error('Name required');
  if (name.length > 255) throw new Error('Name too long');
  if (name.includes('\0')) throw new Error('Invalid characters');
  if (/[\\/]/.test(name)) throw new Error('Name cannot contain path separators');
  if (name === '.' || name === '..') throw new Error('Invalid name');
  if (isWindows() && /[<>:"|?*]/.test(name)) {
    throw new Error('Name contains invalid characters');
  }
  return name.trim();
}