import { Router } from 'express';
import {
  changePasswordSchema,
  deleteAccountSchema,
} from '@cv-ai/shared/schemas/auth.schema.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  changePasswordController,
  deleteAccountController,
  getDataSummaryController,
  getMeController,
  purgePrivacyDataController,
} from './user.controller.js';

export function createUserRouter() {
  const router = Router();

  router.use(requireAuth, requireActiveAccount);

  router.get('/me', getMeController);
  router.get('/me/data-summary', requireRole('candidate'), getDataSummaryController);
  router.patch(
    '/me/password',
    validate(changePasswordSchema),
    changePasswordController
  );
  router.delete(
    '/me/privacy-data',
    requireRole('candidate'),
    validate(deleteAccountSchema),
    purgePrivacyDataController
  );
  router.delete(
    '/me',
    requireRole('candidate'),
    validate(deleteAccountSchema),
    deleteAccountController
  );

  return router;
}
