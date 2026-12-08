import { asyncHandler } from '../utils/asyncHandler.js';
import * as activityService from '../services/activityLog.service.js';

export const listActivities = asyncHandler(async (req, res) => {
  const result = await activityService.listActivities({
    userId: req.user._id.toString(),
    source: req.query.source || null,
    action: req.query.action || null,
    resourceType: req.query.resourceType || null,
    deviceId: req.query.deviceId || null,
    from: req.query.from || null,
    to: req.query.to || null,
    limit: parseInt(req.query.limit || '100', 10),
    skip: parseInt(req.query.skip || '0', 10)
  });

  res.status(200).json({ success: true, data: result });
});

export const getStats = asyncHandler(async (req, res) => {
  const stats = await activityService.getActivityStats({
    userId: req.user._id.toString(),
    days: parseInt(req.query.days || '7', 10)
  });
  res.status(200).json({ success: true, data: stats });
});