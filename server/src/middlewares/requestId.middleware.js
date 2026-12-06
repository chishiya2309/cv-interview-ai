import crypto from 'node:crypto';

export function requestIdMiddleware(req, res, next) {
  const requestId = `req_${crypto.randomBytes(8).toString('hex')}`;
  req.requestId = requestId;
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
