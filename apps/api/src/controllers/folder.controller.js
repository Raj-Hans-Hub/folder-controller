import { asyncHandler } from '../utils/asyncHandler.js';
import * as folderService from '../services/folder.service.js';
import MonitoredFolder from '../models/MonitoredFolder.js';
import { ApiError } from '../utils/ApiError.js';

export const addFolder = asyncHandler(async (req, res) => {
  const io = req.app.get('io');
  const folder = await folderService.addFolder({
    userId: req.user._id.toString(),
    io,
    deviceId: req.body.deviceId,
    path: req.body.path,
    label: req.body.label
  });
  res.status(201).json({ success: true, data: { folder } });
});

export const listFolders = asyncHandler(async (req, res) => {
  const folders = await folderService.listFolders({
    userId: req.user._id.toString(),
    deviceId: req.query.deviceId
  });
  res.status(200).json({ success: true, data: { folders } });
});

export const getFolder = asyncHandler(async (req, res) => {
  const folder = await MonitoredFolder.findOne({
    _id: req.params.folderId,
    ownerId: req.user._id
  });
  if (!folder) throw ApiError.notFound('FOLDER_NOT_FOUND', 'Folder not found');
  res.status(200).json({ success: true, data: { folder: folder.toSafeJSON() } });
});

export const updateFolder = asyncHandler(async (req, res) => {
  const folder = await folderService.updateFolder({
    userId: req.user._id.toString(),
    folderId: req.params.folderId,
    updates: req.body
  });
  res.status(200).json({ success: true, data: { folder } });
});

export const removeFolder = asyncHandler(async (req, res) => {
  const io = req.app.get('io');
  const folder = await folderService.removeFolder({
    userId: req.user._id.toString(),
    io,
    folderId: req.params.folderId
  });
  res.status(200).json({ success: true, data: { folder } });
});