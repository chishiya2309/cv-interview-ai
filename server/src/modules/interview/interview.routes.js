import { Router } from 'express';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { aiRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import { env } from '../../config/env.js';
import {
  endInterviewController,
  getActiveInterviewController,
  getInterviewScorecardController,
  getInterviewSessionController,
  listWorkspaceInterviewsController,
  startInterviewController,
  submitInterviewTurnController,
} from './interview.controller.js';

const maybeAiRateLimit =
  env.NODE_ENV === 'test' ? (_req, _res, next) => next() : aiRateLimiter;

export function createInterviewRouter() {
  const router = Router();
  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.get('/active', getActiveInterviewController);
  router.post('/', maybeAiRateLimit, startInterviewController);
  router.get('/:sessionId', getInterviewSessionController);
  router.post('/:sessionId/turns', maybeAiRateLimit, submitInterviewTurnController);
  router.post('/:sessionId/end', maybeAiRateLimit, endInterviewController);
  router.get('/:sessionId/scorecard', getInterviewScorecardController);

  return router;
}

export function createWorkspaceInterviewRouter() {
  const router = Router({ mergeParams: true });
  router.use(requireAuth, requireActiveAccount, requireRole('candidate'));

  router.get('/', listWorkspaceInterviewsController);

  return router;
}
