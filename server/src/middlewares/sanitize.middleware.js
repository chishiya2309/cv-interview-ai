import { sanitizeNoSqlPayload } from '../utils/sanitize.js';

export function sanitizeMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeNoSqlPayload(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeNoSqlPayload(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeNoSqlPayload(req.params);
  }
  next();
}
