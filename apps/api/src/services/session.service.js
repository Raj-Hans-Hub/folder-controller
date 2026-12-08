import UserSession from '../models/UserSession.js';
import { hashRefreshToken } from '../security/jwt.js';
import { env } from '../config/env.js';

function getExpiryDate() {
  const days = parseInt(env.JWT_REFRESH_EXPIRES_IN.replace('d', ''), 10) || 7;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export async function createSession({ userId, refreshToken, deviceInfo }) {
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const expiresAt = getExpiryDate();

  return await UserSession.create({
    userId,
    refreshTokenHash,
    deviceInfo: deviceInfo || {},
    expiresAt
  });
}

export async function findSessionByRefreshToken(refreshToken) {
  const refreshTokenHash = hashRefreshToken(refreshToken);
  return await UserSession.findOne({
    refreshTokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() }
  });
}

export async function rotateSession({ oldSession, newRefreshToken, deviceInfo }) {
  const now = new Date();
  await UserSession.updateOne(
    { _id: oldSession._id },
    { $set: { revokedAt: now } }
  );

  return await createSession({
    userId: oldSession.userId,
    refreshToken: newRefreshToken,
    deviceInfo: deviceInfo || oldSession.deviceInfo
  });
}

export async function revokeSession(sessionId) {
  return await UserSession.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function revokeAllUserSessions(userId, exceptSessionId = null) {
  const query = { userId, revokedAt: null };
  if (exceptSessionId) {
    query._id = { $ne: exceptSessionId };
  }
  return await UserSession.updateMany(query, { $set: { revokedAt: new Date() } });
}

export async function listUserSessions(userId) {
  return await UserSession.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() }
  })
    .sort({ createdAt: -1 })
    .lean();
}