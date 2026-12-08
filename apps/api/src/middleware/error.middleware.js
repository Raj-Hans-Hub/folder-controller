import { env } from '../config/env.js';
import logger from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';

// 404 handler - place this AFTER all routes
export const notFoundHandler = (req, res, next) => {
  next(
    ApiError.notFound(
      'NOT_FOUND',
      `Route ${req.method} ${req.originalUrl} not found`
    )
  );
};

// Global error handler - MUST be last middleware
export const errorHandler = (err, req, res, next) => {
  // Default
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Something went wrong';
  let details = err.details || null;

  // Mongoose validation error
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message
    }));
  }

  // Mongoose duplicate key
  if (err.code === 11000 && err.keyValue) {
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    const field = Object.keys(err.keyValue)[0];
    message = `${field} already exists`;
    details = [{ path: field, message: 'Already in use' }];
  }

  // JWT errors (for later)
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Token expired';
  }

  // Log all errors
  if (statusCode >= 500) {
    logger.error('Server error', {
      method: req.method,
      url: req.originalUrl,
      message: err.message,
      stack: err.stack
    });
  } else {
    logger.warn('Client error', {
      method: req.method,
      url: req.originalUrl,
      statusCode,
      code,
      message
    });
  }

  // Response
  const response = {
    success: false,
    error: {
      code,
      message,
      ...(details && { details })
    }
  };

  if (env.NODE_ENV === 'development') {
    response.error.stack = err.stack;
  }

  res.status(statusCode).json(response);
};