import { Router } from 'express';
import * as shareController from '../controllers/share.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { shareCreateLimiter, publicShareLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// Authenticated endpoints
router.post('/files/:fileId/share', requireAuth, shareCreateLimiter, shareController.createShare);
router.get('/shares', requireAuth, shareController.listShares);
router.delete('/shares/:shareId', requireAuth, shareController.revokeShare);

// Public endpoints (rate limited by IP)
router.get('/s/:token', publicShareLimiter, shareController.getPublicShare);
router.get('/s/:token/content', publicShareLimiter, shareController.getPublicShareContent);
router.get('/s/:token/download', publicShareLimiter, shareController.downloadPublicShare);
router.post('/s/:token/download', publicShareLimiter, shareController.downloadPublicShare);
router.get('/s/:token/stream', publicShareLimiter, shareController.streamPublicShare);
export default router;