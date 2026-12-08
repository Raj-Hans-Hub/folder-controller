import { asyncHandler } from '../utils/asyncHandler.js';
import * as ops from '../services/fileOperations.service.js';

export const renameFile = asyncHandler(async (req, res) => {
  const result = await ops.renameFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId,
    newName: req.body.newName
  });
  res.status(200).json({ success: true, data: result });
});

export const deleteFile = asyncHandler(async (req, res) => {
  const result = await ops.deleteFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

export const createFileItem = asyncHandler(async (req, res) => {
  const result = await ops.createFileItem({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    folderId: req.body.folderId,
    parentRelativePath: req.body.parentRelativePath || '',
    name: req.body.name,
    type: req.body.type || 'file',
    content: req.body.content || ''
  });
  res.status(201).json({ success: true, data: result });
});

export const copyFileItem = asyncHandler(async (req, res) => {
  const result = await ops.copyFileItem({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId,
    destFolderId: req.body.destFolderId,
    destRelativePath: req.body.destRelativePath || '',
    newName: req.body.newName
  });
  res.status(200).json({ success: true, data: result });
});

export const moveFileItem = asyncHandler(async (req, res) => {
  const result = await ops.moveFileItem({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId,
    destFolderId: req.body.destFolderId,
    destRelativePath: req.body.destRelativePath || '',
    newName: req.body.newName
  });
  res.status(200).json({ success: true, data: result });
});


export const readFile = asyncHandler(async (req, res) => {
  const result = await ops.readFileContent({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

export const writeFile = asyncHandler(async (req, res) => {
  const result = await ops.writeFileContent({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId,
    content: req.body.content
  });
  res.status(200).json({ success: true, data: result });
});

export const uploadFile = asyncHandler(async (req, res) => {
  const result = await ops.uploadFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    folderId: req.body.folderId,
    parentRelativePath: req.body.parentRelativePath || '',
    fileName: req.body.fileName,
    base64Content: req.body.base64Content,
    overwrite: req.body.overwrite || false
  });
  res.status(201).json({ success: true, data: result });
});

export const downloadFile = asyncHandler(async (req, res) => {
  const result = await ops.downloadFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });

  const buffer = Buffer.from(result.base64Content, 'base64');

  // Sanitize filename for header
  const safeName = result.fileName.replace(/[^\w.\-() ]/g, '_');

  res.setHeader('Content-Type', result.mimeType || 'application/octet-stream');
  res.setHeader('Content-Length', buffer.length);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(result.fileName)}`
  );
  res.setHeader('Cache-Control', 'no-store');

  res.send(buffer);
});

export const streamFile = asyncHandler(async (req, res) => {
  const offset = parseInt(req.query.offset || '0', 10);
  const length = req.query.length ? parseInt(req.query.length, 10) : null;

  const result = await ops.streamFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId,
    offset,
    length
  });

  const buffer = Buffer.from(result.base64Content, 'base64');

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Accept-Ranges', 'bytes');
  if (offset > 0 || length !== null) {
    res.setHeader(
      'Content-Range',
      `bytes ${offset}-${offset + buffer.length - 1}/${result.totalSize}`
    );
    res.status(206); // Partial Content
  }
  res.setHeader('Cache-Control', 'private, max-age=60');

  res.send(buffer);
});


export const lockFile = asyncHandler(async (req, res) => {
  const result = await ops.lockFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

export const unlockFile = asyncHandler(async (req, res) => {
  const result = await ops.unlockFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

export const hideFile = asyncHandler(async (req, res) => {
  const result = await ops.hideFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

export const unhideFile = asyncHandler(async (req, res) => {
  const result = await ops.unhideFile({
    userId: req.user._id.toString(),
    io: req.app.get('io'),
    fileId: req.params.fileId
  });
  res.status(200).json({ success: true, data: result });
});

