import { Router } from 'express';
import { loginSchema, registerSchema } from '@cv-ai/shared/schemas/auth.schema.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { createLoginRateLimiter } from '../../middlewares/rateLimit.middleware.js';
import {
  loginController,
  logoutController,
  refreshController,
  registerController,
} from './auth.controller.js';

export function createAuthRouter() {
  const router = Router();
  const loginLimiter = createLoginRateLimiter();

  router.post('/register', validate(registerSchema), registerController);
  router.post('/login', loginLimiter, validate(loginSchema), loginController);
  router.post('/refresh', refreshController);
  router.post('/logout', logoutController);

  return router;
}
