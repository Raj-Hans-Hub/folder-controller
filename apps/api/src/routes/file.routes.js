import { Router } from 'express';
import * as fileController from '../controllers/file.controller.js';
import * as fileOpsController from '../controllers/fileOperations.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  listFilesQuerySchema,
  renameFileSchema,
  createFileSchema,
  copyFileSchema,
  moveFileSchema,
  writeFileSchema,
  uploadFileSchema
} from '../validators/file.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listFilesQuerySchema, 'query'), fileController.listFiles);

router.post('/create', validate(createFileSchema, 'body'), fileOpsController.createFileItem);

router.post(
  '/upload',
  validate(uploadFileSchema, 'body'),
  fileOpsController.uploadFile
);

router.get('/:fileId/content', fileOpsController.readFile);
router.get('/:fileId/download', fileOpsController.downloadFile);
router.get('/:fileId/stream', fileOpsController.streamFile);

router.post(
  '/:fileId/content',
  validate(writeFileSchema, 'body'),
  fileOpsController.writeFile
);

router.post(
  '/:fileId/rename',
  validate(renameFileSchema, 'body'),
  fileOpsController.renameFile
);

router.delete('/:fileId', fileOpsController.deleteFile);

router.post(
  '/:fileId/copy',
  validate(copyFileSchema, 'body'),
  fileOpsController.copyFileItem
);

router.post(
  '/:fileId/move',
  validate(moveFileSchema, 'body'),
  fileOpsController.moveFileItem
);

// ── Lock / Unlock ──
router.post('/:fileId/lock', fileOpsController.lockFile);
router.post('/:fileId/unlock', fileOpsController.unlockFile);

// ── Hide / Unhide ──
router.post('/:fileId/hide', fileOpsController.hideFile);
router.post('/:fileId/unhide', fileOpsController.unhideFile);

export default router;