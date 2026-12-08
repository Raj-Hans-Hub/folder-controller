import crypto from 'node:crypto';
import PCDevice from '../models/PCDevice.js';
import DeviceRegistrationToken from '../models/DeviceRegistrationToken.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { env } from '../config/env.js';
import logger from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';

const REGISTRATION_TOKEN_EXPIRY_MINUTES = 10;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ───────────────────────────── REGISTRATION TOKEN ─────────────────────────────

export async function createRegistrationToken({ userId }) {
  // Invalidate old unused tokens for this user
  await DeviceRegistrationToken.updateMany(
    { ownerId: userId, used: false },
    { $set: { expiresAt: new Date() } }
  );

  const plainToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(plainToken);
  const expiresAt = new Date(
    Date.now() + REGISTRATION_TOKEN_EXPIRY_MINUTES * 60 * 1000
  );

  await DeviceRegistrationToken.create({
    ownerId: userId,
    tokenHash,
    expiresAt
  });

  logger.info('Device registration token created', {
    userId,
    expiresAt
  });

  return {
    registrationToken: plainToken,
    expiresAt,
    expiresInMinutes: REGISTRATION_TOKEN_EXPIRY_MINUTES
  };
}

// ───────────────────────────── AGENT REGISTRATION ─────────────────────────────

export async function registerDevice({
  registrationToken,
  deviceName,
  deviceFingerprint,
  agentVersion,
  osInfo
}) {
  if (!registrationToken) {
    throw ApiError.unauthorized('MISSING_TOKEN', 'Registration token required');
  }

  const tokenHash = hashToken(registrationToken);
  const tokenDoc = await DeviceRegistrationToken.findOne({
    tokenHash,
    used: false,
    expiresAt: { $gt: new Date() }
  });

  if (!tokenDoc) {
    throw ApiError.unauthorized(
      'INVALID_TOKEN',
      'Registration token invalid, expired, or already used'
    );
  }

  // Check existing device by fingerprint (same user)
  const existingDevice = await PCDevice.findOne({
    ownerId: tokenDoc.ownerId,
    deviceFingerprint
  });

  if (existingDevice) {
    // Mark token used
    tokenDoc.used = true;
    tokenDoc.usedAt = new Date();
    tokenDoc.deviceId = existingDevice._id;
    await tokenDoc.save();

    throw ApiError.conflict(
      'DEVICE_ALREADY_REGISTERED',
      'This PC is already registered. Reconnect using your existing agent credentials.'
    );
  }

  // Generate device secret (returned ONCE to agent)
  const deviceSecret = crypto.randomBytes(48).toString('hex');
  const deviceSecretHash = await hashPassword(deviceSecret);

  // Create device record
  const device = await PCDevice.create({
    ownerId: tokenDoc.ownerId,
    deviceName: deviceName || 'Unnamed PC',
    deviceFingerprint,
    deviceSecretHash,
    agentVersion: agentVersion || '1.0.0',
    osInfo: osInfo || {},
    status: 'offline'
  });

  // Mark token used
  tokenDoc.used = true;
  tokenDoc.usedAt = new Date();
  tokenDoc.deviceId = device._id;
  await tokenDoc.save();

  logger.info('Device registered', {
    deviceId: device._id.toString(),
    ownerId: tokenDoc.ownerId.toString(),
    deviceName: device.deviceName
  });

  return {
    deviceId: device._id.toString(),
    deviceSecret,
    device: device.toSafeJSON()
  };
}

// ───────────────────────────── AGENT AUTH (for reconnect) ─────────────────────────────

export async function authenticateDevice({ deviceId, deviceSecret }) {
  if (!deviceId || !deviceSecret) {
    throw ApiError.unauthorized('MISSING_CREDENTIALS', 'Device ID and secret required');
  }

  const device = await PCDevice.findById(deviceId).select('+deviceSecretHash');

  if (!device) {
    throw ApiError.unauthorized('DEVICE_NOT_FOUND', 'Device not found');
  }

  if (device.status === 'disabled') {
    throw ApiError.forbidden('DEVICE_DISABLED', 'Device is disabled');
  }

  const isValid = await verifyPassword(deviceSecret, device.deviceSecretHash);
  if (!isValid) {
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Invalid device secret');
  }

  return device;
}

// ───────────────────────────── DEVICE MANAGEMENT ─────────────────────────────

export async function listDevices({ userId }) {
  const devices = await PCDevice.find({ ownerId: userId }).sort({ createdAt: -1 });
  return devices.map((d) => d.toSafeJSON());
}

export async function getDevice({ userId, deviceId }) {
  const device = await PCDevice.findOne({ _id: deviceId, ownerId: userId });
  if (!device) {
    throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  }
  return device.toSafeJSON();
}

export async function renameDevice({ userId, deviceId, newName }) {
  const device = await PCDevice.findOneAndUpdate(
    { _id: deviceId, ownerId: userId },
    { $set: { deviceName: newName } },
    { new: true }
  );

  if (!device) {
    throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  }

  return device.toSafeJSON();
}

export async function deleteDevice({ userId, deviceId }) {
  const device = await PCDevice.findOneAndDelete({
    _id: deviceId,
    ownerId: userId
  });

  if (!device) {
    throw ApiError.notFound('DEVICE_NOT_FOUND', 'Device not found');
  }

  logger.info('Device deleted', { userId, deviceId });
  return { message: 'Device deleted' };
}

// ───────────────────────────── ONLINE/OFFLINE ─────────────────────────────

export async function markDeviceOnline({ deviceId, socketId }) {
  await PCDevice.updateOne(
    { _id: deviceId },
    {
      $set: {
        status: 'online',
        socketId,
        lastSeenAt: new Date()
      }
    }
  );
}

export async function markDeviceOffline({ deviceId }) {
  await PCDevice.updateOne(
    { _id: deviceId },
    {
      $set: {
        status: 'offline',
        socketId: null,
        lastSeenAt: new Date()
      }
    }
  );
}