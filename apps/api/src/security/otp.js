import crypto from 'node:crypto';

export function generateOTP(length = 6) {
  const max = 10 ** length;
  const n = crypto.randomInt(0, max);
  return String(n).padStart(length, '0');
}

export function hashOTP(otp, salt) {
  return crypto
    .createHash('sha256')
    .update(otp + ':' + salt)
    .digest('hex');
}

export function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

export function verifyOTPHash(providedOTP, salt, storedHash) {
  if (!providedOTP || !salt || !storedHash) return false;

  const computedHash = hashOTP(providedOTP, salt);
  const a = Buffer.from(computedHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}