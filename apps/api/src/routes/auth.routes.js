import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  signupLimiter,
  verifyOtpLimiter,
  loginLimiter,
  authUserLimiter
} from '../middleware/rateLimit.middleware.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  signupSchema,
  signupVerifySchema,
  loginSchema,
  resendSignupOTPSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} from '../validators/auth.validator.js';

const router = Router();

// Signup
router.post('/signup', signupLimiter, validate(signupSchema, 'body'), authController.signup);
router.post(
  '/signup/verify',
  verifyOtpLimiter,
  validate(signupVerifySchema, 'body'),
  authController.signupVerify
);
router.post(
  '/signup/resend',
  verifyOtpLimiter,
  validate(resendSignupOTPSchema, 'body'),
  authController.resendSignupOTP
);

// Login
router.post('/login', loginLimiter, validate(loginSchema, 'body'), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

// Sessions
router.get('/sessions', requireAuth, authController.listSessions);
router.delete('/sessions/:sessionId', requireAuth, authController.revokeSession);

// Password — Change (authenticated)
router.post(
  '/password/change',
  requireAuth,
  authUserLimiter,
  validate(changePasswordSchema, 'body'),
  authController.changePassword
);

// Password — Forgot / Reset (public)
router.post(
  '/password/forgot',
  verifyOtpLimiter,
  validate(forgotPasswordSchema, 'body'),
  authController.forgotPassword
);

router.post(
  '/password/reset',
  verifyOtpLimiter,
  validate(resetPasswordSchema, 'body'),
  authController.resetPassword
);

export default router;