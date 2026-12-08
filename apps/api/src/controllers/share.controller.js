import { asyncHandler } from '../utils/asyncHandler.js';
import * as shareService from '../services/share.service.js';

export const createShare = asyncHandler(async (req, res) => {
  const result = await shareService.createShare({
    userId: req.user._id.toString(),
    fileId: req.params.fileId,
    expiresInHours: req.body.expiresInHours ?? null,
    password: req.body.password || null,
    permissions: {
      read: req.body.permissions?.read !== false,
      download: req.body.permissions?.download !== false
    }
  });
  res.status(201).json({ success: true, data: result });
});

export const listShares = asyncHandler(async (req, res) => {
  const shares = await shareService.listShares({
    userId: req.user._id.toString()
  });
  res.status(200).json({ success: true, data: { shares } });
});

export const revokeShare = asyncHandler(async (req, res) => {
  const result = await shareService.revokeShare({
    userId: req.user._id.toString(),
    shareId: req.params.shareId
  });
  res.status(200).json({ success: true, data: result });
});

export const getPublicShare = asyncHandler(async (req, res) => {
  const result = await shareService.getPublicShare({
    token: req.params.token,
    password: req.query.password || req.body?.password || null
  });
  res.status(200).json({ success: true, data: result });
});

export const downloadPublicShare = asyncHandler(async (req, res) => {
  const result = await shareService.downloadPublicShare({
    token: req.params.token,
    password: req.query.password || req.body?.password || null,
    io: req.app.get('io')
  });

  const buffer = Buffer.from(result.base64Content, 'base64');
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


export const getPublicShareContent = asyncHandler(async (req, res) => {
  const result = await shareService.getPublicShareContent({
    token: req.params.token,
    password: req.query.password || req.body?.password || null,
    io: req.app.get('io')
  });
  res.status(200).json({ success: true, data: result });
});

export const streamPublicShare = asyncHandler(async (req, res) => {
  const result = await shareService.streamPublicShare({
    token: req.params.token,
    password: req.query.password || req.body?.password || null,
    io: req.app.get('io')
  });

  const buffer = Buffer.from(result.base64Content, 'base64');
  const safeName = result.fileName.replace(/[^\w.\-() ]/g, '_');

  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, max-age=60');

  res.send(buffer);
});