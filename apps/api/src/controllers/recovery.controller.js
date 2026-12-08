import { asyncHandler } from '../utils/asyncHandler.js';
import * as recoveryService from '../services/recovery.service.js';

export const listQuarantined = asyncHandler(async (req, res) => {
  const result = await recoveryService.listQuarantined({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    folderId: req.params.folderId
  });
  res.status(200).json({ success: true, data: result });
});

export const restoreQuarantined = asyncHandler(async (req, res) => {
  const result = await recoveryService.restoreQuarantined({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    folderId: req.params.folderId,
    quarantinedFileName: req.body.quarantinedFileName
  });
  res.status(200).json({ success: true, data: result });
});