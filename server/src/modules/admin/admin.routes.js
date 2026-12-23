import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@cv-ai/shared/schemas/common.schema.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createSampleJdController,
  deleteSampleJdController,
  getConfigController,
  healthController,
  listSampleJdsController,
  listUsersController,
  observabilityController,
  updateGlobalQuotasController,
  updateGlobalRubricsController,
  updateSampleJdController,
  updateUserQuotaController,
  updateUserStatusController,
} from './admin.controller.js';

const userParamsSchema = z.object({ userId: objectIdSchema });
const sampleJdParamsSchema = z.object({ sampleJdId: objectIdSchema });

export function createAdminRouter() {
  const router = Router();

  // Strict RBAC: candidate tokens are immediately rejected with 403 FORBIDDEN_ROLE (NFR-03)
  router.use(requireAuth, requireActiveAccount, requireRole('admin'));

  router.get('/health', healthController);
  router.get('/observability', observabilityController);

  router.get('/users', listUsersController);
  router.patch(
    '/users/:userId/status',
    validate(userParamsSchema, 'params'),
    updateUserStatusController
  );
  router.patch(
    '/users/:userId/quota',
    validate(userParamsSchema, 'params'),
    updateUserQuotaController
  );

  router.get('/config', getConfigController);
  router.put('/config/quotas', updateGlobalQuotasController);
  router.put('/config/rubrics', updateGlobalRubricsController);

  router.get('/sample-jds', listSampleJdsController);
  router.post('/sample-jds', createSampleJdController);
  router.patch(
    '/sample-jds/:sampleJdId',
    validate(sampleJdParamsSchema, 'params'),
    updateSampleJdController
  );
  router.delete(
    '/sample-jds/:sampleJdId',
    validate(sampleJdParamsSchema, 'params'),
    deleteSampleJdController
  );

  return router;
}
