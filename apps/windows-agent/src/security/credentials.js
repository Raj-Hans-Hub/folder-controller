import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

// Simple obfuscation using machine-specific key
// NOTE: This is NOT military-grade encryption. For production, use Windows DPAPI.
// Phase 12 will upgrade to proper Credential Manager.

function getMachineKey() {
  const hostname = os.hostname();
  const userInfo = os.userInfo();
  const seed = `${hostname}:${userInfo.username}:folder-controller-v1`;
  return crypto.createHash('sha256').update(seed).digest();
}

function encrypt(plaintext) {
  const key = getMachineKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    iv: iv.toString('hex'),
    data: encrypted,
    tag: authTag
  };
}

function decrypt(encrypted) {
  const key = getMachineKey();
  const iv = Buffer.from(encrypted.iv, 'hex');
  const tag = Buffer.from(encrypted.tag, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encrypted.data, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  return decrypted;
}

export function saveCredentials({ deviceId, deviceSecret }) {
  const encrypted = encrypt(JSON.stringify({ deviceId, deviceSecret }));
  fs.writeFileSync(env.PATHS.CREDENTIALS_PATH, JSON.stringify(encrypted, null, 2), {
    mode: 0o600
  });
  logger.info('Credentials saved', { deviceId });
}

export function loadCredentials() {
  if (!fs.existsSync(env.PATHS.CREDENTIALS_PATH)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(env.PATHS.CREDENTIALS_PATH, 'utf-8');
    const encrypted = JSON.parse(raw);
    const decrypted = decrypt(encrypted);
    const { deviceId, deviceSecret } = JSON.parse(decrypted);
    return { deviceId, deviceSecret };
  } catch (error) {
    logger.error('Failed to load credentials', { error: error.message });
    return null;
  }
}

export function clearCredentials() {
  if (fs.existsSync(env.PATHS.CREDENTIALS_PATH)) {
    fs.unlinkSync(env.PATHS.CREDENTIALS_PATH);
    logger.info('Credentials cleared');
  }
}

export function hasCredentials() {
  return fs.existsSync(env.PATHS.CREDENTIALS_PATH);
}