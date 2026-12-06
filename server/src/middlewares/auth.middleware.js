import { User } from '../models/User.model.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/token.js';

export function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(
      new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.')
    );
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(
      new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.')
    );
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      role: payload.role,
    };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(
        new AppError(401, 'TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn.')
      );
    }
    return next(
      new AppError(401, 'UNAUTHORIZED', 'Token xác thực không hợp lệ.')
    );
  }
}

// Lightweight DB status check to immediately block locked accounts even before JWT expires (EC-QTA-07)
export async function requireActiveAccount(req, _res, next) {
  try {
    const user = await User.findById(req.user.id, {
      status: 1,
      lockReason: 1,
      role: 1,
    }).lean();

    if (!user) {
      return next(
        new AppError(401, 'UNAUTHORIZED', 'Tài khoản không còn tồn tại.')
      );
    }

    if (user.status === 'locked') {
      return next(
        new AppError(
          403,
          'ACCOUNT_LOCKED',
          'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ quản trị viên.',
          { lockReason: user.lockReason || null }
        )
      );
    }

    req.user.role = user.role;
    return next();
  } catch (err) {
    return next(err);
  }
}
