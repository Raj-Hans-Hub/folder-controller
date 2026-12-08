import { asyncHandler } from '../utils/asyncHandler.js';
import * as dashboardService from '../services/dashboard.service.js';

export const getOverview = asyncHandler(async (req, res) => {
  const data = await dashboardService.getOverview({
    userId: req.user._id.toString()
  });
  res.json({ success: true, data });
});