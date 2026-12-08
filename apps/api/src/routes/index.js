import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import deviceRoutes from './device.routes.js';
import folderRoutes from './folder.routes.js';
import fileRoutes from './file.routes.js';
import recoveryRoutes from './recovery.routes.js';
import shareRoutes from './share.routes.js';
import syncQueueRoutes from './syncQueue.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import activityRoutes from './activity.routes.js';
const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/devices', deviceRoutes);
router.use('/folders', folderRoutes);
router.use('/files', fileRoutes);
router.use('/recovery', recoveryRoutes);
router.use('/', shareRoutes); // mixed auth + public routes
router.use('/sync', syncQueueRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/activity', activityRoutes);
export default router;