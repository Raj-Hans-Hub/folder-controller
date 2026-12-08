import argon2 from 'argon2';
import logger from '../config/logger.js';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4
};

export async function hashPassword(plainPassword) {
  if (!plainPassword || typeof plainPassword !== 'string') {
    throw new Error('Password must be a non-empty string');
  }

  try {
    return await argon2.hash(plainPassword, ARGON2_OPTIONS);
  } catch (error) {
    logger.error('Password hashing failed', { error: error.message });
    throw new Error('Failed to hash password');
  }
}

export async function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) return false;

  try {
    return await argon2.verify(storedHash, plainPassword);
  } catch (error) {
    logger.error('Password verification failed', { error: error.message });
    return false;
  }
}

export function getPasswordStrengthIssues(password) {
  const issues = [];

  if (password.length < 12) issues.push('Password must be at least 12 characters');
  if (!/[A-Z]/.test(password)) issues.push('Must contain uppercase letter');
  if (!/[a-z]/.test(password)) issues.push('Must contain lowercase letter');
  if (!/[0-9]/.test(password)) issues.push('Must contain a number');
  if (!/[^A-Za-z0-9]/.test(password)) issues.push('Must contain a special character');
  if (password.length > 128) issues.push('Password too long (max 128)');

  return issues;
}