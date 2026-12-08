import crypto from 'node:crypto';
import os from 'node:os';

// Generate a stable fingerprint for this machine.
// Combines hostname + platform + arch + MAC addresses.
// Not perfect (hostname can change), but good enough for deduplication.

export function getDeviceFingerprint() {
  const parts = [
    os.hostname(),
    os.platform(),
    os.arch(),
    // Get first non-internal MAC address
    getPrimaryMacAddress() || 'no-mac'
  ];

  const raw = parts.join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function getPrimaryMacAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
        return iface.mac;
      }
    }
  }
  return null;
}
