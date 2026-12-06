import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/response.js';
import { env } from '../config/env.js';

export function notFoundMiddleware(_req, _res, next) {
  next(
    new AppError(404, 'RESOURCE_NOT_FOUND', 'Đường dẫn API không tồn tại.')
  );
}

export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  // Mongoose duplicate key error (E11000)
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    if (field === 'email') {
      return sendError(
        res,
        409,
        'EMAIL_ALREADY_EXISTS',
        'Địa chỉ email này đã được đăng ký.'
      );
    }
    return sendError(
      res,
      409,
      'RESOURCE_CONFLICT',
      'Dữ liệu bị trùng lặp trong hệ thống.'
    );
  }

  // Mongoose CastError (invalid ObjectId)
  if (err?.name === 'CastError') {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Định dạng mã định danh không hợp lệ.'
    );
  }

  // Malformed JSON body
  if (err?.type === 'entity.parse.failed') {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Dữ liệu JSON gửi lên không đúng cú pháp.'
    );
  }

  if (env.NODE_ENV !== 'test') {
    console.error(`[ERROR] [${res.locals.requestId}]`, err);
  }

  // Never leak stack traces or internal errors to end users (NFR-05)
  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau.'
  );
}
