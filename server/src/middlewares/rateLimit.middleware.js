import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/response.js';
import { verifyAccessToken } from '../utils/token.js';

/**
 * Resolve rate-limit bucket key strictly by authenticated account (userId) when available,
 * verifying Bearer JWT even when mounted ahead of route-level requireAuth.
 * Falls back to client IP only for unauthenticated/public requests.
 */
export function resolveAccountRateLimitKey(req) {
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }

  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        if (payload?.sub) {
          return `user:${payload.sub}`;
        }
      } catch {
        // Invalid/expired token falls back to IP bucket so unauthenticated flood is still bounded
      }
    }
  }

  return `ip:${req.ip || 'unknown'}`;
}

// Brute-force protection: max 5 failed login attempts per 30s per (IP, email) (FR-G02)
export function createLoginRateLimiter({ windowMs = 30 * 1000, max = 5 } = {}) {
  const defaultRetrySeconds = Math.max(1, Math.ceil(windowMs / 1000));
  return rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : 'unknown';
      return `${req.ip || 'unknown'}:${email}`;
    },
    handler: (req, res) => {
      const resetMs = req.rateLimit?.resetTime
        ? req.rateLimit.resetTime.getTime() - Date.now()
        : windowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.min(defaultRetrySeconds, Math.ceil(resetMs / 1000))
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return sendError(
        res,
        429,
        'LOGIN_RATE_LIMITED',
        `Bạn đã nhập sai mật khẩu quá ${max} lần. Vui lòng thử lại sau ${retryAfterSeconds} giây.`,
        { retryAfterSeconds }
      );
    },
  });
}

// Layer 1 Rate Limit: 60 req/min per account for standard CRUD endpoints
export function createGeneralRateLimiter({ windowMs = 60 * 1000, max = 60 } = {}) {
  const retryAfterSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: resolveAccountRateLimitKey,
    handler: (_req, res) => {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return sendError(
        res,
        429,
        'RATE_LIMIT_EXCEEDED',
        'Tài khoản của bạn đang thao tác quá nhanh. Vui lòng thử lại sau vài giây.',
        { retryAfterSeconds }
      );
    },
  });
}

// Layer 1 Rate Limit: 10 req/min per account for AI-backed endpoints (SPEC.md §4.3)
export function createAiRateLimiter({ windowMs = 60 * 1000, max = 10 } = {}) {
  const retryAfterSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: resolveAccountRateLimitKey,
    handler: (_req, res) => {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return sendError(
        res,
        429,
        'RATE_LIMIT_EXCEEDED',
        'Tài khoản của bạn đang gửi yêu cầu AI quá nhanh. Vui lòng chờ vài giây rồi thử lại.',
        { retryAfterSeconds }
      );
    },
  });
}

export const generalRateLimiter = createGeneralRateLimiter();
export const aiRateLimiter = createAiRateLimiter();
