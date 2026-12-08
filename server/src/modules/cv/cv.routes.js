import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@cv-ai/shared/schemas/common.schema.js';
import {
  analyzeCvRequestSchema,
  updateCvDraftSchema,
} from '@cv-ai/shared/schemas/cv.schema.js';
import { env } from '../../config/env.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { aiRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import { handleOptionalCvPdfUpload } from '../../middlewares/upload.middleware.js';
import {
  analyzeCvController,
  compareCvsController,
  deleteCvController,
  getCvDetailController,
  parseCvController,
  updateCvDraftController,
} from './cv.controller.js';

const workspaceParamsSchema = z.object({ workspaceId: objectIdSchema });
const cvParamsSchema = z.object({ cvId: objectIdSchema });
const compareQuerySchema = z.object({
  baseId: objectIdSchema,
  targetId: objectIdSchema,
});

const maybeAiLimiter =
  env.NODE_ENV === 'test' ? (_req, _res, next) => next() : aiRateLimiter;

export function createWorkspaceCvRouter() {
  const router = Router({ mergeParams: true });
  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.post(
    '/parse',
    maybeAiLimiter,
    validate(workspaceParamsSchema, 'params'),
    handleOptionalCvPdfUpload,
    parseCvController
  );

  router.get(
    '/compare',
    validate(workspaceParamsSchema, 'params'),
    validate(compareQuerySchema, 'query'),
    compareCvsController
  );

  return router;
}

export function createCvRouter() {
  const router = Router();
  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.get('/:cvId', validate(cvParamsSchema, 'params'), getCvDetailController);
  router.patch(
    '/:cvId/draft',
    validate(cvParamsSchema, 'params'),
    validate(updateCvDraftSchema),
    updateCvDraftController
  );
  router.post(
    '/:cvId/analyze',
    maybeAiLimiter,
    validate(cvParamsSchema, 'params'),
    validate(analyzeCvRequestSchema),
    analyzeCvController
  );
  router.delete('/:cvId', validate(cvParamsSchema, 'params'), deleteCvController);

  return router;
}
