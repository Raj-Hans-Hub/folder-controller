import * as deviceService from '../services/device.service.js';
import logger from '../config/logger.js';

export async function authenticateAgentSocket(socket, payload) {
  try {
    const { deviceId, deviceSecret, registrationToken } = payload || {};

    // Case 1: First-time registration
    if (registrationToken) {
      const result = await deviceService.registerDevice({
        registrationToken,
        deviceName: payload.deviceName || 'Unnamed PC',
        deviceFingerprint: payload.deviceFingerprint,
        agentVersion: payload.agentVersion,
        osInfo: payload.osInfo
      });

      return {
        deviceId: result.deviceId,
        ownerId: null, // Will fetch device to get owner
        needsSecret: false,
        deviceSecret: result.deviceSecret,
        device: result.device
      };
    }

    // Case 2: Reconnect with existing credentials
    if (deviceId && deviceSecret) {
      const device = await deviceService.authenticateDevice({
        deviceId,
        deviceSecret
      });

      return {
        deviceId: device._id.toString(),
        ownerId: device.ownerId.toString(),
        needsSecret: false,
        device: device.toSafeJSON()
      };
    }

    return { error: 'Missing credentials' };
  } catch (error) {
    logger.warn('Agent socket auth failed', { error: error.message });
    return { error: error.message };
  }
}