import { Router } from 'express';
import * as recoveryController from '../controllers/recovery.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/:folderId', recoveryController.listQuarantined);
router.post('/:folderId/restore', recoveryController.restoreQuarantined);

export default router;