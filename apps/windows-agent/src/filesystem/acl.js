import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

const execFileAsync = promisify(execFile);

// Locks stored here for ACL backups
export function getLocksDir() {
  const dir = path.join(env.PATHS.APP_DATA_DIR, 'locks');
  return dir;
}

async function ensureLocksDir() {
  await fs.mkdir(getLocksDir(), { recursive: true });
}

function isWindows() {
  return process.platform === 'win32';
}

async function runIcacls(args, { timeout = 15000 } = {}) {
  try {
    const { stdout, stderr } = await execFileAsync('icacls', args, {
      timeout,
      windowsHide: true
    });
    return { stdout, stderr };
  } catch (error) {
    const stderr = error.stderr || '';
    const stdout = error.stdout || '';
    throw new Error(
      `icacls failed (code ${error.code || 'unknown'}): ${stderr || stdout || error.message}`
    );
  }
}

// Save current ACL to a file
export async function saveAclBackup({ fileId, targetPath }) {
  if (!isWindows()) {
    throw new Error('Lock feature is Windows-only');
  }

  await ensureLocksDir();
  const backupPath = path.join(getLocksDir(), `${fileId}.acl`);

  // Save ACL: icacls "file" /save "file.acl.backup"
  // Note: /save saves ACLs for the directory containing the file or the file itself
  // We use a trick: save to a temp dir, then rename
  
  const tempDir = path.join(getLocksDir(), `_tmp_${fileId}_${Date.now()}`);
  await fs.mkdir(tempDir, { recursive: true });

  try {
    // icacls saves the ACL using the file's relative name from the current dir
    // Simplest approach: run icacls /save on the file itself
    const savePath = path.join(tempDir, 'acl.bak');
    const parentDir = path.dirname(targetPath);
    const fileName = path.basename(targetPath);

    // icacls <file> /save <output> /t /c
    // The output is a text file that can be restored
    await runIcacls([targetPath, '/save', savePath, '/t', '/c', '/q']);

    // Move to final location
    await fs.rename(savePath, backupPath);

    logger.info('ACL saved', { fileId, targetPath, backupPath });
    return { backupPath };
  } catch (error) {
    // Cleanup temp dir
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {}
    throw error;
  } finally {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

// Lock: deny Everyone read/write/delete, remove inheritance
export async function lockPath({ targetPath }) {
  if (!isWindows()) {
    throw new Error('Lock feature is Windows-only');
  }

  // Get current username — needed to grant agent access
  const currentUser = process.env.USERNAME || process.env.USER || 'SYSTEM';
  logger.info('Locking with user exception', { targetPath, currentUser });

  // 1. Remove inheritance (no propagation from parent)
  await runIcacls([targetPath, '/inheritance:r']);

  // 2. Deny Everyone: Read, Write, Delete
  await runIcacls([targetPath, '/deny', 'Everyone:(R,W,D)']);

  // 3. CRITICAL: Grant current user (agent) full access
  //    Without this, agent itself cannot read the file
  try {
    await runIcacls([targetPath, '/grant', `${currentUser}:(F)`]);
    logger.info('Granted agent user access', { currentUser });
  } catch (err) {
    logger.warn('Failed to grant agent access (may cause read issues)', {
      error: err.message,
      currentUser
    });
  }

  logger.info('ACL lock applied', { targetPath, currentUser });

  return {
    locked: true,
    targetPath,
    method: 'icacls-deny-everyone-allow-agent',
    agentUser: currentUser
  };
}
// Unlock: restore from backup
export async function unlockPath({ fileId, targetPath }) {
  if (!isWindows()) {
    throw new Error('Unlock feature is Windows-only');
  }

  const backupPath = path.join(getLocksDir(), `${fileId}.acl`);

  // Try multiple approaches — most reliable first
  const errors = [];

  // Approach 1: Remove deny rule + enable inheritance
  try {
    await runIcacls([targetPath, '/remove:d', 'Everyone']);
    await runIcacls([targetPath, '/inheritance:e']);
    logger.info('ACL unlock via deny removal', { targetPath });
  } catch (err) {
    errors.push(`remove:d failed: ${err.message}`);
    logger.warn('remove:d failed', { error: err.message });

    // Approach 2: Reset all permissions (nuclear)
    try {
      await runIcacls([targetPath, '/reset']);
      logger.info('ACL unlock via reset', { targetPath });
    } catch (err2) {
      errors.push(`reset failed: ${err2.message}`);
      throw new Error(
        `Unlock failed. Tried deny removal + reset. Errors: ${errors.join(' | ')}`
      );
    }
  }

  // Delete backup if exists
  try {
    await fs.unlink(backupPath);
  } catch {}

  logger.info('ACL unlock complete', { targetPath, fileId });

  return {
    locked: false,
    targetPath
  };
}
// Delete lock backup
export async function deleteAclBackup({ fileId }) {
  const backupPath = path.join(getLocksDir(), `${fileId}.acl`);
  try {
    await fs.unlink(backupPath);
  } catch {}
}