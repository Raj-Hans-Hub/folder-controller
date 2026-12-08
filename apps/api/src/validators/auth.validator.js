import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password too long (max 128)')
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[0-9]/, 'Must contain a number')
  .regex(/[^A-Za-z0-9]/, 'Must contain a special character');

const phoneE164Schema = z
  .string()
  .regex(/^\+[1-9]\d{9,14}$/, 'Phone must be in E.164 format (e.g., +919876543210)');

export const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  phoneE164: phoneE164Schema,
  password: passwordSchema
});

export const signupVerifySchema = z.object({
  verificationToken: z.string().min(1),
  emailOtp: z.string().regex(/^\d{6}$/, 'Email OTP must be 6 digits')
});

export const resendSignupOTPSchema = z.object({
  verificationToken: z.string().min(1)
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address')
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: passwordSchema
});