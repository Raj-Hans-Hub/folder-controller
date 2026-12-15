import sgMail from '@sendgrid/mail';
import { env } from '../../config/env.js';
import logger from '../../config/logger.js';
import { otpEmailTemplate } from './templates.js';

let initialized = false;

function initSendGrid() {
  if (initialized) return;
  if (!env.SENDGRID_API_KEY) {
    throw new Error('SENDGRID_API_KEY is not set');
  }
  sgMail.setApiKey(env.SENDGRID_API_KEY);
  initialized = true;
}

export async function sendOTPEmail({ to, name, otp, purpose }) {
  const { html, text } = otpEmailTemplate({
    name,
    otp,
    purpose,
    expiryMinutes: env.OTP_EXPIRY_MINUTES
  });

  try {
    initSendGrid();

    logger.info('Sending OTP email via SendGrid API', { to });

    const msg = {
      to,
      from: env.SMTP_FROM,
      subject: `Your Folder Controller verification code: ${otp}`,
      text,
      html
    };

    await sgMail.send(msg);

    logger.info('OTP email sent via SendGrid API', { to });
    return { success: true };
  } catch (error) {
    logger.error('Failed to send OTP email', {
      to,
      error: error.message,
      response: error.response?.body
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
    initSendGrid();
    logger.info('SendGrid API client initialized');
    return true;
  } catch (error) {
    logger.error('SendGrid API client failed', { error: error.message });
    return false;
  }
}