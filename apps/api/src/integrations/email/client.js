import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import logger from '../../config/logger.js';
import { otpEmailTemplate } from './templates.js';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  // SendGrid configuration (or any SMTP)
  const isProduction = env.NODE_ENV === 'production';

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: parseInt(env.SMTP_PORT, 10),
    secure: parseInt(env.SMTP_PORT, 10) === 465, // true for 465, false for 587
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS
    },
    // Timeouts — important for Render
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    // TLS options
    tls: {
      rejectUnauthorized: false // Allow self-signed (some SMTP servers)
    },
    // Debug logging in dev
    debug: !isProduction,
    logger: !isProduction
  });

  return transporter;
}

export async function sendOTPEmail({ to, name, otp, purpose }) {
  const { html, text } = otpEmailTemplate({
    name,
    otp,
    purpose,
    expiryMinutes: env.OTP_EXPIRY_MINUTES
  });

  try {
    logger.info('Sending OTP email', {
      to,
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER
    });

    const info = await getTransporter().sendMail({
      from: env.SMTP_FROM,
      to,
      subject: `Your Folder Controller verification code: ${otp}`,
      text,
      html
    });

    logger.info('OTP email sent', {
      to,
      messageId: info.messageId,
      response: info.response
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    // Detailed error logging
    logger.error('Failed to send OTP email', {
      to,
      error: error.message,
      code: error.code,
      command: error.command,
      responseCode: error.responseCode,
      response: error.response,
      stack: error.stack
    });

    if (env.NODE_ENV === 'development') {
      logger.warn(`🔐 DEV MODE - OTP for ${to}: ${otp}`);
      return { success: false, error: error.message, devOtp: otp };
    }

    throw new Error(`Failed to send verification email: ${error.message}`);
  }
}

export async function verifyEmailConnection() {
  try {
    await getTransporter().verify();
    logger.info('SMTP connection verified successfully');
    return true;
  } catch (error) {
    logger.error('SMTP connection failed', {
      error: error.message,
      code: error.code,
      response: error.response
    });
    return false;
  }
}