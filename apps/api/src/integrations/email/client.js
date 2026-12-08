import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import logger from '../../config/logger.js';
import { otpEmailTemplate } from './templates.js';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS
    }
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
    const info = await getTransporter().sendMail({
      from: env.SMTP_FROM,
      to,
      subject: `Your Folder Controller verification code: ${otp}`,
      text,
      html
    });

    logger.info('OTP email sent', {
      to,
      messageId: info.messageId
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error('Failed to send OTP email', {
      to,
      error: error.message
    });

    if (env.NODE_ENV === 'development') {
      logger.warn(`🔐 DEV MODE - OTP for ${to}: ${otp}`);
      return { success: false, error: error.message, devOtp: otp };
    }

    throw new Error('Failed to send verification email');
  }
}

export async function verifyEmailConnection() {
  try {
    await getTransporter().verify();
    logger.info('SMTP connection verified');
    return true;
  } catch (error) {
    logger.error('SMTP connection failed', { error: error.message });
    return false;
  }
}