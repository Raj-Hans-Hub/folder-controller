import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

const LOG_FILE = path.join(env.PATHS.LOG_DIR, 'agent.log');
const ERROR_LOG_FILE = path.join(env.PATHS.LOG_DIR, 'error.log');

// Rotate log if too large (>5 MB)
const MAX_LOG_SIZE = 5 * 1024 * 1024;
if (fs.existsSync(LOG_FILE)) {
  const stats = fs.statSync(LOG_FILE);
  if (stats.size > MAX_LOG_SIZE) {
    const rotated = LOG_FILE.replace('.log', `.${Date.now()}.log`);
    fs.renameSync(LOG_FILE, rotated);
  }
}

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = levels[env.logLevel] ?? 1;

function formatTimestamp() {
  return new Date().toISOString();
}

function writeToFile(file, line) {
  try {
    fs.appendFileSync(file, line + '\n', 'utf-8');
  } catch (err) {
    console.error('Failed to write log:', err.message);
  }
}

function log(level, message, meta) {
  if (levels[level] < currentLevel) return;

  const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
  const line = `[${formatTimestamp()}] [${level.toUpperCase()}] ${message}${metaStr}`;

  // Console output with colors
  const colors = {
    debug: '\x1b[36m',
    info: '\x1b[32m',
    warn: '\x1b[33m',
    error: '\x1b[31m'
  };
  console.log(`${colors[level]}${line}\x1b[0m`);

  // File output
  writeToFile(LOG_FILE, line);
  if (level === 'error') {
    writeToFile(ERROR_LOG_FILE, line);
  }
}

export const logger = {
  debug: (msg, meta) => log('debug', msg, meta),
  info: (msg, meta) => log('info', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  error: (msg, meta) => log('error', msg, meta)
};