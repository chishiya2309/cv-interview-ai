import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@cv-ai/shared/schemas/common.schema.js';
import {
  cloneWorkspaceSchema,
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from '@cv-ai/shared/schemas/workspace.schema.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  cloneWorkspaceController,
  createWorkspaceController,
  deleteWorkspaceController,
  getWorkspaceDetailController,
  listWorkspacesController,
  updateWorkspaceController,
} from './workspace.controller.js';

const workspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export function createWorkspaceRouter() {
  const router = Router();

  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.get('/', listWorkspacesController);
  router.post('/', validate(createWorkspaceSchema), createWorkspaceController);
  router.get(
    '/:workspaceId',
    validate(workspaceParamsSchema, 'params'),
    getWorkspaceDetailController
  );
  router.patch(
    '/:workspaceId',
    validate(workspaceParamsSchema, 'params'),
    validate(updateWorkspaceSchema),
    updateWorkspaceController
  );
  router.post(
    '/:workspaceId/clone',
    validate(workspaceParamsSchema, 'params'),
    validate(cloneWorkspaceSchema),
    cloneWorkspaceController
  );
  router.delete(
    '/:workspaceId',
    validate(workspaceParamsSchema, 'params'),
    deleteWorkspaceController
  );

  return router;
}
