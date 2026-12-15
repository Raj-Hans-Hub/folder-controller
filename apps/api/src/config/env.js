import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().transform(Number).pipe(z.number().int().positive()),
  API_BASE_URL: z.string().url(),

  MONGODB_URI: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  OTP_EXPIRY_MINUTES: z.string().transform(Number).pipe(z.number().int().positive()),
  OTP_MAX_ATTEMPTS: z.string().transform(Number).pipe(z.number().int().positive()),
  OTP_RESEND_COOLDOWN_SECONDS: z.string().transform(Number).pipe(z.number().int().positive()),

  SMTP_HOST: z.string(),
  SMTP_PORT: z.string().transform(Number).pipe(z.number().int().positive()),
  SMTP_USER: z.string(),
  SMTP_PASS: z.string(),
  SMTP_FROM: z.string(),
  SENDGRID_API_KEY: z.string().optional(),   // ya required

  WHATSAPP_PROVIDER: z.enum(['twilio', 'meta']).default('twilio'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),

  CORS_ORIGIN: z.string(),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),

  
  // Redis (optional — falls back to memory store)
  REDIS_URL: z.string().optional(),
  // ─── Google Gemini ───
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
GEMINI_MODEL: z.string().default('gemini-4-hydrogen')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;