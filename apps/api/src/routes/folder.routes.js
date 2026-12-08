import { Router } from 'express';
import * as folderController from '../controllers/folder.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { addFolderSchema, updateFolderSchema } from '../validators/folder.validator.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(addFolderSchema, 'body'), folderController.addFolder);
router.get('/', folderController.listFolders);
router.get('/:folderId', folderController.getFolder);
router.patch(
  '/:folderId',
  validate(updateFolderSchema, 'body'),
  folderController.updateFolder
);
router.delete('/:folderId', folderController.removeFolder);

export default router;