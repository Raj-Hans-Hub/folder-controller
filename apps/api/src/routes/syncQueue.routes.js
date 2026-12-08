import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import * as syncQueueService from '../services/syncQueue.service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const jobs = await syncQueueService.listJobs({
      userId: req.user._id.toString(),
      status: req.query.status,
      limit: parseInt(req.query.limit || '50', 10)
    });
    res.json({ success: true, data: { jobs } });
  })
);

router.delete(
  '/:jobId',
  asyncHandler(async (req, res) => {
    const result = await syncQueueService.cancelJob({
      userId: req.user._id.toString(),
      jobId: req.params.jobId
    });
    res.json({ success: true, data: result });
  })
);

export default router;