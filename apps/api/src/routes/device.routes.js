import { Router } from 'express';
import * as deviceController from '../controllers/device.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { renameDeviceSchema } from '../validators/device.validator.js';

const router = Router();

router.use(requireAuth); // All device routes require auth

router.post('/register-token', deviceController.createToken);
router.get('/', deviceController.listDevices);
router.get('/:deviceId', deviceController.getDevice);
router.patch(
  '/:deviceId',
  validate(renameDeviceSchema, 'body'),
  deviceController.renameDevice
);
router.delete('/:deviceId', deviceController.deleteDevice);

export default router;