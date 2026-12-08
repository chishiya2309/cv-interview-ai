import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/response.js';

// Brute-force protection: max 5 failed login attempts per 15 min per (IP, email) (FR-G02)
export function createLoginRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : 'unknown';
      return `${req.ip}:${email}`;
    },
    handler: (_req, res) => {
      const retryAfterSeconds = 15 * 60;
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return sendError(
        res,
        429,
        'LOGIN_RATE_LIMITED',
        'Bạn đã nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau 15 phút.',
        { retryAfterSeconds }
      );
    },
  });
}

// Layer 1 Rate Limit: 60 req/min for standard CRUD endpoints
export const generalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (_req, res) => {
    res.setHeader('Retry-After', '60');
    return sendError(
      res,
      429,
      'RATE_LIMIT_EXCEEDED',
      'Bạn thao tác quá nhanh. Vui lòng thử lại sau vài giây.'
    );
  },
});

// Layer 1 Rate Limit: 10 req/min for AI-backed endpoints (SPEC.md §4.3)
export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (_req, res) => {
    res.setHeader('Retry-After', '60');
    return sendError(
      res,
      429,
      'RATE_LIMIT_EXCEEDED',
      'Bạn đang gửi yêu cầu AI quá nhanh. Vui lòng chờ vài giây rồi thử lại.'
    );
  },
});
