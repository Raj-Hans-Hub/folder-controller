import { asyncHandler } from '../utils/asyncHandler.js';
import * as authService from '../services/auth.service.js';
import { env } from '../config/env.js';

const REFRESH_COOKIE_NAME = 'fc_refresh';

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api/v1/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000
});

// ─────────────────────────────── SIGNUP ───────────────────────────────

export const signup = asyncHandler(async (req, res) => {
  const result = await authService.initiateSignup(req.body);
  res.status(201).json({ success: true, data: result });
});

export const signupVerify = asyncHandler(async (req, res) => {
  const result = await authService.verifySignup(req.body);
  res.status(201).json({ success: true, data: result });
});

export const resendSignupOTP = asyncHandler(async (req, res) => {
  const result = await authService.resendSignupOTP({
    verificationToken: req.body.verificationToken
  });
  res.status(200).json({ success: true, data: result });
});

// ─────────────────────────────── LOGIN ────────────────────────────────

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const result = await authService.login({
    email,
    password,
    ip: req.ip,
    userAgent: req.headers['user-agent']
  });

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions());

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      accessTokenExpiresIn: result.accessTokenExpiresIn,
      refreshTokenExpiresIn: result.refreshTokenExpiresIn
    }
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  const result = await authService.refresh({
    refreshToken,
    ip: req.ip,
    userAgent: req.headers['user-agent']
  });

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions());

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      accessTokenExpiresIn: result.accessTokenExpiresIn,
      refreshTokenExpiresIn: result.refreshTokenExpiresIn
    }
  });
});

export const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  let userId = null;

  if (refreshToken) {
    const sessionService = await import('../services/session.service.js');
    const session = await sessionService.findSessionByRefreshToken(refreshToken);
    if (session) {
      userId = session.userId.toString();
      await authService.logout({ sessionId: session._id, userId });
    }
  }

  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
  res.status(200).json({ success: true, data: { message: 'Logged out' } });
});

// ─────────────────────────────── SESSIONS ─────────────────────────────

export const listSessions = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  let currentSessionId = null;

  if (refreshToken) {
    const sessionService = await import('../services/session.service.js');
    const session = await sessionService.findSessionByRefreshToken(refreshToken);
    if (session) currentSessionId = session._id.toString();
  }

  const sessions = await authService.listSessions({
    userId: req.user._id.toString(),
    currentSessionId
  });

  res.status(200).json({ success: true, data: { sessions } });
});

export const revokeSession = asyncHandler(async (req, res) => {
  const result = await authService.revokeSession({
    userId: req.user._id.toString(),
    sessionId: req.params.sessionId
  });
  res.status(200).json({ success: true, data: result });
});

// ─────────────────────────────── PASSWORD ─────────────────────────────

export const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword({
    userId: req.user._id.toString(),
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword
  });
  res.status(200).json({ success: true, data: result });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword({
    email: req.body.email
  });
  res.status(200).json({ success: true, data: result });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword({
    email: req.body.email,
    otp: req.body.otp,
    newPassword: req.body.newPassword
  });
  res.status(200).json({ success: true, data: result });
});