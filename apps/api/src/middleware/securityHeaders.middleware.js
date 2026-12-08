import helmet from 'helmet';
import { env } from '../config/env.js';
import logger from '../config/logger.js';

export function applySecurityHeaders(app) {
  const isProduction = env.NODE_ENV === 'production';

  // ─────────────────────────────────────────────
  // Helmet — comprehensive security headers
  // ─────────────────────────────────────────────
  app.use(
    helmet({
      // Content Security Policy
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"], // Allow inline styles (React)
          imgSrc: ["'self'", 'data:', 'https:'], // Data URIs for base64 images
          connectSrc: ["'self'", env.CORS_ORIGIN],
          fontSrc: ["'self'", 'https:', 'data:'],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
          workerSrc: ["'self'", 'blob:'],
          childSrc: ["'self'", 'blob:'],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          upgradeInsecureRequests: isProduction ? [] : null
        }
      },

      // Strict-Transport-Security (HSTS)
      // Only in production — dev uses HTTP
      strictTransportSecurity: isProduction
        ? {
            maxAge: 31536000, // 1 year
            includeSubDomains: true,
            preload: true
          }
        : false,

      // X-Frame-Options — clickjacking
      frameguard: { action: 'deny' },

      // X-Content-Type-Options — MIME sniffing
      noSniff: true,

      // Referrer-Policy
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },

      // X-XSS-Protection (legacy, but harmless)
      xssFilter: true,

      // X-DNS-Prefetch-Control
      dnsPrefetchControl: { allow: false },

      // X-Download-Options (IE8)
      ieNoOpen: true,

      // X-Permitted-Cross-Domain-Policies
      permittedCrossDomainPolicies: { permittedPolicies: 'none' },

      // Cross-Origin-Embedder-Policy
      crossOriginEmbedderPolicy: false, // Disabled — breaks some integrations

      // Cross-Origin-Opener-Policy
      crossOriginOpenerPolicy: { policy: 'same-origin' },

      // Cross-Origin-Resource-Policy
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // Required for public share links
    })
  );

  // ─────────────────────────────────────────────
  // Additional custom headers
  // ─────────────────────────────────────────────
  app.use((req, res, next) => {
    // Permissions-Policy — disable sensitive browser features
    res.setHeader(
      'Permissions-Policy',
      [
        'camera=()',
        'microphone=()',
        'geolocation=()',
        'payment=()',
        'usb=()',
        'magnetometer=()',
        'gyroscope=()',
        'accelerometer=()'
      ].join(', ')
    );

    // X-Powered-By removal (helmet does this, but double-check)
    res.removeHeader('X-Powered-By');

    next();
  });

  logger.info('Security headers configured', {
    environment: env.NODE_ENV,
    hsts: isProduction
  });
}