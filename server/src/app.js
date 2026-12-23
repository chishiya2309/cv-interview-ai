import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requestIdMiddleware } from './middlewares/requestId.middleware.js';
import { sanitizeMiddleware } from './middlewares/sanitize.middleware.js';
import { generalRateLimiter } from './middlewares/rateLimit.middleware.js';
import {
  errorMiddleware,
  notFoundMiddleware,
} from './middlewares/error.middleware.js';
import { sendSuccess } from './utils/response.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createUserRouter } from './modules/user/user.routes.js';
import { createReferenceRouter } from './modules/reference/reference.routes.js';
import { createWorkspaceRouter } from './modules/workspace/workspace.routes.js';
import {
  createCvRouter,
  createWorkspaceCvRouter,
} from './modules/cv/cv.routes.js';
import {
  createInterviewRouter,
  createWorkspaceInterviewRouter,
} from './modules/interview/interview.routes.js';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeMiddleware);

  if (env.NODE_ENV !== 'test') {
    app.use('/api/v1', generalRateLimiter);
  }

  app.get('/api/v1/health', (_req, res) => {
    return sendSuccess(res, 200, {
      status: 'ok',
      service: 'cv-interview-ai-server',
      version: '1.0.0',
    });
  });

  app.use('/api/v1/auth', createAuthRouter());
  app.use('/api/v1/users', createUserRouter());
  app.use('/api/v1', createReferenceRouter());
  app.use('/api/v1/workspaces', createWorkspaceRouter());
  app.use('/api/v1/workspaces/:workspaceId/cvs', createWorkspaceCvRouter());
  app.use(
    '/api/v1/workspaces/:workspaceId/interviews',
    createWorkspaceInterviewRouter()
  );
  app.use('/api/v1/cvs', createCvRouter());
  app.use('/api/v1/interviews', createInterviewRouter());
  app.use('/api/v1/dashboard', createDashboardRouter());
  app.use('/api/v1/admin', createAdminRouter());

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
