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
  getMeController,
} from './user.controller.js';

export function createUserRouter() {
  const router = Router();

  router.use(requireAuth, requireActiveAccount);

  router.get('/me', getMeController);
  router.patch(
    '/me/password',
    validate(changePasswordSchema),
    changePasswordController
  );
  router.delete(
    '/me',
    requireRole('candidate'),
    validate(deleteAccountSchema),
    deleteAccountController
  );

  return router;
}
