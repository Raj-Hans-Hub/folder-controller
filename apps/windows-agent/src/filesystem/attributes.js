import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

const execFileAsync = promisify(execFile);

export function getAttributesDir() {
  return path.join(env.PATHS.APP_DATA_DIR, 'locks');
}

async function ensureDir() {
  await fs.mkdir(getAttributesDir(), { recursive: true });
}

function isWindows() {
  return process.platform === 'win32';
}

async function runAttrib(args, { timeout = 10000 } = {}) {
  try {
    const { stdout } = await execFileAsync('attrib', args, {
      timeout,
      windowsHide: true
    });
    return stdout;
  } catch (error) {
    throw new Error(`attrib failed: ${error.message}`);
  }
}

// Read current attributes
export async function getAttributes({ targetPath }) {
  if (!isWindows()) throw new Error('Windows-only feature');
  const output = await runAttrib([targetPath]);
  // Output format: "A    H    R    I    S    path"
  // Letters present = attribute set
  const line = output.split('\n').find((l) => l.trim());
  if (!line) return { hidden: false, system: false, readonly: false, archive: false };

  const prefix = line.substring(0, 22); // attribute columns
  return {
    hidden: prefix.includes('H'),
    system: prefix.includes('S'),
    readonly: prefix.includes('R'),
    archive: prefix.includes('A')
  };
}

async function saveAttributesBackup({ fileId, attributes }) {
  await ensureDir();
  const backupPath = path.join(getAttributesDir(), `${fileId}.attrib.json`);
  await fs.writeFile(backupPath, JSON.stringify(attributes, null, 2), 'utf-8');
  return backupPath;
}

async function loadAttributesBackup({ fileId }) {
  const backupPath = path.join(getAttributesDir(), `${fileId}.attrib.json`);
  try {
    const raw = await fs.readFile(backupPath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function hidePath({ fileId, targetPath }) {
  if (!isWindows()) throw new Error('Windows-only feature');

  // Save current state
  const current = await getAttributes({ targetPath });
  await saveAttributesBackup({ fileId, attributes: current });

  // Apply +H +S (hidden + system)
  await runAttrib(['+H', '+S', targetPath]);

  logger.info('File hidden', { targetPath, previousAttrs: current });

  return {
    hidden: true,
    targetPath,
    previousAttributes: current
  };
}

export async function unhidePath({ fileId, targetPath }) {
  if (!isWindows()) throw new Error('Windows-only feature');

  // Always remove H and S (simplest, most reliable)
  // Even if S was originally set, removing it is safe
  // (user can re-set via Windows if needed)
  await runAttrib(['-H', '-S', targetPath]);

  // Delete backup
  const backupPath = path.join(getAttributesDir(), `${fileId}.attrib.json`);
  try {
    await fs.unlink(backupPath);
  } catch {}

  logger.info('File unhidden', { targetPath });

  return {
    hidden: false,
    targetPath
  };
}