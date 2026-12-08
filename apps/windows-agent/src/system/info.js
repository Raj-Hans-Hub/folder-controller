import os from 'node:os';

export function getSystemInfo() {
  return {
    name: getOSName(),
    version: os.release(),
    arch: os.arch(),
    hostname: os.hostname(),
    platform: os.platform(),
    cpuModel: os.cpus()[0]?.model || 'Unknown',
    totalMemoryMB: Math.round(os.totalmem() / 1024 / 1024),
    uptimeSeconds: Math.round(os.uptime())
  };
}

function getOSName() {
  const platform = os.platform();
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform;
}

export function getDeviceName() {
  return os.hostname();
}