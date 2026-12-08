import { asyncHandler } from '../utils/asyncHandler.js';
import * as fileService from '../services/file.service.js';

export const listFiles = asyncHandler(async (req, res) => {
  const result = await fileService.listFiles({
    userId: req.user._id.toString(),
    folderId: req.query.folderId,
    parentPath: req.query.parentPath || '',
    search: req.query.search,
    type: req.query.type || 'all',
    includeDeleted: req.query.includeDeleted || false,
    limit: req.query.limit || 100,
    skip: req.query.skip || 0
  });
  res.status(200).json({ success: true, data: result });
});