import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@cv-ai/shared/schemas/common.schema.js';
import { User } from '../../models/User.model.js';
import { RefreshToken } from '../../models/RefreshToken.model.js';
import {
  requireActiveAccount,
  requireAuth,
} from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/response.js';

const userParamsSchema = z.object({ userId: objectIdSchema });
const updateStatusSchema = z.object({
  status: z.enum(['active', 'locked']),
  lockReason: z.string().trim().max(300).nullable().optional(),
});

export function createAdminRouter() {
  const router = Router();

  // Strict RBAC: candidate tokens are immediately rejected with 403 FORBIDDEN_ROLE
  router.use(requireAuth, requireActiveAccount, requireRole('admin'));

  router.get('/health', (req, res) => {
    return sendSuccess(res, 200, {
      status: 'ok',
      adminId: req.user.id,
      zeroPiiEnforced: true,
    });
  });

  // Immediate account lock/unlock + refresh token revocation (FR-A01, EC-QTA-07)
  router.patch(
    '/users/:userId/status',
    validate(userParamsSchema, 'params'),
    validate(updateStatusSchema),
    async (req, res, next) => {
      try {
        const { userId } = req.params;
        const { status, lockReason } = req.body;

        if (userId === req.user.id) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            'Không thể tự khóa tài khoản quản trị viên của chính mình.'
          );
        }

        const user = await User.findByIdAndUpdate(
          userId,
          {
            status,
            lockReason: status === 'locked' ? lockReason || null : null,
          },
          { new: true }
        );

        if (!user) {
          throw new AppError(
            404,
            'RESOURCE_NOT_FOUND',
            'Không tìm thấy tài khoản người dùng.'
          );
        }

        if (status === 'locked') {
          await RefreshToken.deleteMany({ userId });
        }

        return sendSuccess(res, 200, {
          id: user._id.toString(),
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          lockReason: user.lockReason,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
