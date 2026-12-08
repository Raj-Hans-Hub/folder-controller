import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../security/jwt.js';
import User from '../models/User.js';
import logger from '../config/logger.js';

export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized('NO_TOKEN', 'Authentication required');
    }

    const token = authHeader.substring(7);

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('TOKEN_EXPIRED', 'Access token expired');
      }
      throw ApiError.unauthorized('INVALID_TOKEN', 'Invalid access token');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw ApiError.unauthorized('USER_NOT_FOUND', 'User no longer exists');
    }

    if (user.status !== 'active') {
      throw ApiError.forbidden('ACCOUNT_DISABLED', 'Account is not active');
    }

    req.user = user;
    req.tenant = { userId: user._id.toString() };

    next();
  } catch (error) {
    if (error.isOperational) {
      return next(error);
    }
    logger.error('Auth middleware error', { error: error.message });
    next(ApiError.unauthorized('AUTH_FAILED', 'Authentication failed'));
  }
};