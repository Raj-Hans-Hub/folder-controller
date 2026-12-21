import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// App data directory: %PROGRAMDATA%\FolderController on Windows
const APP_DATA_DIR =
  process.platform === 'win32'
    ? path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'FolderController')
    : path.join(os.homedir(), '.folder-controller');

// Ensure directory exists
if (!fs.existsSync(APP_DATA_DIR)) {
  fs.mkdirSync(APP_DATA_DIR, { recursive: true });
}

const CONFIG_PATH = path.join(APP_DATA_DIR, 'config.json');
const CREDENTIALS_PATH = path.join(APP_DATA_DIR, 'credentials.json');
const LOG_DIR = path.join(APP_DATA_DIR, 'logs');

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// Default config
const DEFAULT_CONFIG = {
  cloudUrl: 'https://folder-controller-api.onrender.com',
  logLevel: 'info',
  backupRoot: null
};

// Load or create config
let config = { ...DEFAULT_CONFIG };

if (fs.existsSync(CONFIG_PATH)) {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
    config = { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch (error) {
    console.error('Failed to load config.json, using defaults:', error.message);
  }
} else {
  // First run — create default config
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
  console.log(`Created default config at ${CONFIG_PATH}`);
}

export const env = {
  ...config,
  PATHS: {
    APP_DATA_DIR,
    CONFIG_PATH,
    CREDENTIALS_PATH,
    LOG_DIR
  }
};