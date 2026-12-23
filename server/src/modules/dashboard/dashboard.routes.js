import { Router } from 'express';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { getDashboardOverviewController } from './dashboard.controller.js';

export function createDashboardRouter() {
  const router = Router();
  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.get('/overview', getDashboardOverviewController);

  return router;
}
