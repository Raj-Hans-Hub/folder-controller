import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import OTPVerification from '../models/OTPVerification.js';
import UserSession from '../models/UserSession.js';
import { env } from '../config/env.js';
import logger from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { generateOTP, hashOTP, generateSalt, verifyOTPHash } from '../security/otp.js';
import { sendOTPEmail } from '../integrations/email/client.js';
import {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken
} from '../security/jwt.js';
import * as sessionService from './session.service.js';
import { logUserAction } from './activityLog.service.js';

// ─────────────────────────── SIGNUP ───────────────────────────

export async function initiateSignup({ name, email, phoneE164, password }) {
  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    throw ApiError.conflict('EMAIL_IN_USE', 'This email is already registered');
  }

  const existingPhone = await User.findOne({ phoneE164 });
  if (existingPhone) {
    throw ApiError.conflict('PHONE_IN_USE', 'This phone number is already registered');
  }

  const pendingOtp = await OTPVerification.findOne({
    identifier: email,
    purpose: 'signup',
    expiresAt: { $gt: new Date() }
  });

  if (pendingOtp) {
    const elapsed = Date.now() - pendingOtp.createdAt.getTime();
    const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;

    if (elapsed < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
      throw ApiError.tooManyRequests(
        'OTP_COOLDOWN',
        `Please wait ${waitSec} seconds before requesting a new code`
      );
    }

    await OTPVerification.deleteOne({ _id: pendingOtp._id });
  }

  const passwordHash = await hashPassword(password);
  const otp = generateOTP(6);
  const salt = generateSalt();
  const otpHash = hashOTP(otp, salt);

  await OTPVerification.create({
    identifier: email,
    channel: 'email',
    purpose: 'signup',
    otpHash,
    salt,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    expiresAt: new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000)
  });

  await sendOTPEmail({ to: email, name, otp, purpose: 'signup' });

  const verificationToken = jwt.sign(
    {
      purpose: 'signup_verify',
      name,
      email,
      phoneE164,
      passwordHash
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );

  logger.info('Signup initiated', { email });

  return {
    verificationToken,
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
    message: 'Verification code sent to your email'
  };
}

export async function verifySignup({ verificationToken, emailOtp }) {
  let payload;
  try {
    payload = jwt.verify(verificationToken, env.JWT_ACCESS_SECRET);
  } catch (error) {
    throw ApiError.unauthorized(
      'INVALID_TOKEN',
      'Verification token is invalid or expired'
    );
  }

  if (payload.purpose !== 'signup_verify') {
    throw ApiError.unauthorized('INVALID_TOKEN', 'Invalid token purpose');
  }

  const { name, email, phoneE164, passwordHash } = payload;

  const otpRecord = await OTPVerification.findOne({
    identifier: email,
    purpose: 'signup'
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    throw ApiError.badRequest(
      'OTP_NOT_FOUND',
      'No pending verification found. Please signup again.'
    );
  }

  if (otpRecord.expiresAt < new Date()) {
    await OTPVerification.deleteOne({ _id: otpRecord._id });
    throw ApiError.badRequest(
      'OTP_EXPIRED',
      'Verification code has expired. Please request a new one.'
    );
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    await OTPVerification.deleteOne({ _id: otpRecord._id });
    throw ApiError.tooManyRequests(
      'OTP_MAX_ATTEMPTS',
      'Too many incorrect attempts. Please signup again.'
    );
  }

  const isValid = verifyOTPHash(emailOtp, otpRecord.salt, otpRecord.otpHash);

  if (!isValid) {
    await OTPVerification.updateOne(
      { _id: otpRecord._id },
      { $inc: { attempts: 1 } }
    );
    const remaining = otpRecord.maxAttempts - otpRecord.attempts - 1;
    throw ApiError.badRequest(
      'OTP_INVALID',
      `Incorrect code. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`
    );
  }

  let user;
  try {
    user = await User.create({
      name,
      email,
      phoneE164,
      passwordHash,
      emailVerified: true,
      phoneVerified: false,
      status: 'active'
    });
  } catch (error) {
    if (error.code === 11000) {
      throw ApiError.conflict('EMAIL_IN_USE', 'This email is already registered');
    }
    throw error;
  }

  await OTPVerification.deleteOne({ _id: otpRecord._id });

  // ⭐ Log account creation
  await logUserAction({
    ownerId: user._id.toString(),
    action: 'auth.signup',
    resourceType: 'user',
    resourceId: user._id,
    resourceName: user.email,
    metadata: { email: user.email, name: user.name },
    result: 'success'
  });

  logger.info('User created via signup', { userId: user._id.toString(), email });

  return {
    user: user.toSafeJSON(),
    message: 'Account created successfully'
  };
}

// ─────────────────────────── LOGIN ───────────────────────────

export async function login({ email, password, ip, userAgent }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    await hashPassword('dummy-to-equalize-timing-12345');
    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.status === 'suspended' || user.status === 'deleted') {
    throw ApiError.forbidden('ACCOUNT_DISABLED', 'This account is not active');
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    // ⭐ Log failed login attempt
    await logUserAction({
      ownerId: user._id.toString(),
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user._id,
      resourceName: user.email,
      metadata: { success: false, reason: 'invalid_password' },
      result: 'failure',
      errorMessage: 'Invalid credentials',
      req: { ip, headers: { 'user-agent': userAgent } }
    });

    throw ApiError.unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const accessToken = signAccessToken({
    userId: user._id.toString(),
    email: user.email
  });
  const refreshToken = generateRefreshToken();

  const session = await sessionService.createSession({
    userId: user._id,
    refreshToken,
    deviceInfo: {
      ip: ip || null,
      userAgent: userAgent || null
    }
  });

  await User.updateOne(
    { _id: user._id },
    { $set: { lastLoginAt: new Date() } }
  );

  // ⭐ Log successful login
  await logUserAction({
    ownerId: user._id.toString(),
    action: 'auth.login',
    resourceType: 'user',
    resourceId: user._id,
    resourceName: user.email,
    metadata: { success: true, sessionId: session._id.toString() },
    result: 'success',
    req: { ip, headers: { 'user-agent': userAgent } }
  });

  logger.info('User logged in', {
    userId: user._id.toString(),
    email: user.email,
    sessionId: session._id.toString()
  });

  return {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN
  };
}

// ─────────────────────────── REFRESH ───────────────────────────

export async function refresh({ refreshToken, ip, userAgent }) {
  if (!refreshToken) {
    throw ApiError.unauthorized('NO_REFRESH_TOKEN', 'Refresh token is missing');
  }

  const session = await sessionService.findSessionByRefreshToken(refreshToken);

  if (!session) {
    const compromised = await UserSession.findOne({
      refreshTokenHash: hashRefreshToken(refreshToken)
    });

    if (compromised) {
      logger.warn('Refresh token reuse detected — revoking all sessions', {
        userId: compromised.userId.toString()
      });
      await sessionService.revokeAllUserSessions(compromised.userId);
      throw ApiError.unauthorized(
        'TOKEN_REUSE_DETECTED',
        'Session invalidated for security. Please login again.'
      );
    }

    throw ApiError.unauthorized('INVALID_REFRESH_TOKEN', 'Session expired or invalid');
  }

  const user = await User.findById(session.userId);
  if (!user || user.status !== 'active') {
    await sessionService.revokeSession(session._id);
    throw ApiError.unauthorized('USER_NOT_ACTIVE', 'Account is not active');
  }

  const newRefreshToken = generateRefreshToken();
  await sessionService.rotateSession({
    oldSession: session,
    newRefreshToken,
    deviceInfo: { ip: ip || null, userAgent: userAgent || null }
  });

  const accessToken = signAccessToken({
    userId: user._id.toString(),
    email: user.email
  });

  logger.info('Session refreshed', {
    userId: user._id.toString(),
    oldSessionId: session._id.toString()
  });

  return {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken: newRefreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN
  };
}

// ─────────────────────────── LOGOUT ───────────────────────────

export async function logout({ sessionId, userId = null }) {
  if (sessionId) {
    await sessionService.revokeSession(sessionId);
    logger.info('Session revoked on logout', { sessionId });

    // ⭐ Log logout
    if (userId) {
      await logUserAction({
        ownerId: userId,
        action: 'auth.logout',
        resourceType: 'session',
        metadata: { sessionId },
        result: 'success'
      });
    }
  }
  return { message: 'Logged out successfully' };
}

// ─────────────────────────── SESSIONS ───────────────────────────

export async function listSessions({ userId, currentSessionId }) {
  const sessions = await sessionService.listUserSessions(userId);
  return sessions.map((s) => ({
    id: s._id.toString(),
    deviceInfo: s.deviceInfo,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    lastUsedAt: s.lastUsedAt,
    isCurrent: s._id.toString() === currentSessionId
  }));
}

export async function revokeSession({ userId, sessionId }) {
  const session = await UserSession.findOne({ _id: sessionId, userId });
  if (!session) {
    throw ApiError.notFound('SESSION_NOT_FOUND', 'Session not found');
  }
  await sessionService.revokeSession(session._id);

  // ⭐ Log session revocation
  await logUserAction({
    ownerId: userId,
    action: 'auth.session.revoke',
    resourceType: 'session',
    resourceId: session._id,
    metadata: { sessionId },
    result: 'success'
  });

  return { message: 'Session revoked' };
}


// ─────────────────────────── RESEND SIGNUP OTP ───────────────────────────

export async function resendSignupOTP({ verificationToken }) {
  let payload;
  try {
    payload = jwt.verify(verificationToken, env.JWT_ACCESS_SECRET);
  } catch (error) {
    throw ApiError.unauthorized('INVALID_TOKEN', 'Verification token is invalid or expired');
  }

  if (payload.purpose !== 'signup_verify') {
    throw ApiError.unauthorized('INVALID_TOKEN', 'Invalid token purpose');
  }

  const { name, email } = payload;

  // Check pending OTP + cooldown
  const pendingOtp = await OTPVerification.findOne({
    identifier: email,
    purpose: 'signup',
    expiresAt: { $gt: new Date() }
  });

  if (pendingOtp) {
    const elapsed = Date.now() - pendingOtp.createdAt.getTime();
    const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsed < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
      throw ApiError.tooManyRequests(
        'OTP_COOLDOWN',
        `Please wait ${waitSec} seconds before requesting a new code`
      );
    }
    await OTPVerification.deleteOne({ _id: pendingOtp._id });
  }

  // Generate new OTP
  const otp = generateOTP(6);
  const salt = generateSalt();
  const otpHash = hashOTP(otp, salt);

  await OTPVerification.create({
    identifier: email,
    channel: 'email',
    purpose: 'signup',
    otpHash,
    salt,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    expiresAt: new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000)
  });

  await sendOTPEmail({ to: email, name, otp, purpose: 'signup' });

  logger.info('Signup OTP resent', { email });

  return {
    message: 'New verification code sent to your email',
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60
  };
}


// ─────────────────────────── CHANGE PASSWORD ───────────────────────────

export async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw ApiError.notFound('USER_NOT_FOUND', 'User not found');
  }

  if (user.status !== 'active') {
    throw ApiError.forbidden('ACCOUNT_DISABLED', 'Account is not active');
  }

  // Verify current password
  const isValid = await verifyPassword(currentPassword, user.passwordHash);
  if (!isValid) {
    throw ApiError.unauthorized(
      'INVALID_CURRENT_PASSWORD',
      'Current password is incorrect'
    );
  }

  // Check new password is different
  if (currentPassword === newPassword) {
    throw ApiError.badRequest(
      'SAME_PASSWORD',
      'New password must be different from current password'
    );
  }

  // Hash new password
  const newHash = await hashPassword(newPassword);

  user.passwordHash = newHash;
  await user.save();

  // Revoke all other sessions (except current)
  await sessionService.revokeAllUserSessions(userId);

  // Log activity
  await logUserAction({
    ownerId: userId,
    action: 'auth.password.change',
    resourceType: 'user',
    resourceId: user._id,
    resourceName: user.email,
    metadata: { email: user.email },
    result: 'success'
  });

  logger.info('Password changed', { userId });

  return {
    message: 'Password changed successfully. All other sessions have been logged out.'
  };
}


// ─────────────────────────── FORGOT PASSWORD ───────────────────────────

export async function forgotPassword({ email }) {
  // Check if user exists (don't reveal existence for security)
  const user = await User.findOne({ email });

  // Always return success — prevents email enumeration
  if (!user) {
    logger.info('Forgot password attempted for non-existent email', { email });
    return {
      message: 'If an account exists with this email, a reset code has been sent.'
    };
  }

  if (user.status !== 'active') {
    logger.info('Forgot password for inactive account', { email, status: user.status });
    return {
      message: 'If an account exists with this email, a reset code has been sent.'
    };
  }

  // Check pending OTP + cooldown
  const pendingOtp = await OTPVerification.findOne({
    identifier: email,
    purpose: 'password_reset',
    expiresAt: { $gt: new Date() }
  });

  if (pendingOtp) {
    const elapsed = Date.now() - pendingOtp.createdAt.getTime();
    const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsed < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
      throw ApiError.tooManyRequests(
        'OTP_COOLDOWN',
        `Please wait ${waitSec} seconds before requesting a new code`
      );
    }
    await OTPVerification.deleteOne({ _id: pendingOtp._id });
  }

  // Generate OTP
  const otp = generateOTP(6);
  const salt = generateSalt();
  const otpHash = hashOTP(otp, salt);

  await OTPVerification.create({
    identifier: email,
    channel: 'email',
    purpose: 'password_reset',
    otpHash,
    salt,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    expiresAt: new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000)
  });

  await sendOTPEmail({
    to: email,
    name: user.name,
    otp,
    purpose: 'password_reset'
  });

  // Log activity
  await logUserAction({
    ownerId: user._id.toString(),
    action: 'auth.password.forgot',
    resourceType: 'user',
    resourceId: user._id,
    resourceName: user.email,
    metadata: { email: user.email },
    result: 'success'
  });

  logger.info('Password reset OTP sent', { email });

  return {
    message: 'If an account exists with this email, a reset code has been sent.',
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60
  };
}

// ─────────────────────────── RESET PASSWORD ───────────────────────────

export async function resetPassword({ email, otp, newPassword }) {
  // Find OTP record
  const otpRecord = await OTPVerification.findOne({
    identifier: email,
    purpose: 'password_reset'
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    throw ApiError.badRequest(
      'OTP_NOT_FOUND',
      'No reset request found. Please request a new code.'
    );
  }

  if (otpRecord.expiresAt < new Date()) {
    await OTPVerification.deleteOne({ _id: otpRecord._id });
    throw ApiError.badRequest(
      'OTP_EXPIRED',
      'Reset code has expired. Please request a new one.'
    );
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    await OTPVerification.deleteOne({ _id: otpRecord._id });
    throw ApiError.tooManyRequests(
      'OTP_MAX_ATTEMPTS',
      'Too many incorrect attempts. Please request a new code.'
    );
  }

  // Verify OTP
  const isValid = verifyOTPHash(otp, otpRecord.salt, otpRecord.otpHash);

  if (!isValid) {
    await OTPVerification.updateOne(
      { _id: otpRecord._id },
      { $inc: { attempts: 1 } }
    );
    const remaining = otpRecord.maxAttempts - otpRecord.attempts - 1;
    throw ApiError.badRequest(
      'OTP_INVALID',
      `Incorrect code. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`
    );
  }

  // Find user
  const user = await User.findOne({ email });
  if (!user) {
    throw ApiError.notFound('USER_NOT_FOUND', 'Account not found');
  }

  if (user.status !== 'active') {
    throw ApiError.forbidden('ACCOUNT_DISABLED', 'Account is not active');
  }

  // Hash new password
  const newHash = await hashPassword(newPassword);
  user.passwordHash = newHash;
  await user.save();

  // Delete OTP record
  await OTPVerification.deleteOne({ _id: otpRecord._id });

  // Revoke all sessions (security: force re-login everywhere)
  await sessionService.revokeAllUserSessions(user._id);

  // Log activity
  await logUserAction({
    ownerId: user._id.toString(),
    action: 'auth.password.reset',
    resourceType: 'user',
    resourceId: user._id,
    resourceName: user.email,
    metadata: { email: user.email },
    result: 'success'
  });

  logger.info('Password reset successful', { userId: user._id.toString() });

  return {
    message: 'Password reset successfully. Please login with your new password.'
  };
}