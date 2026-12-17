const crypto = require('crypto');

function createRequestContextMiddleware(eventBus) {
  return (req, res, next) => {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 80)
        : crypto.randomUUID();

    const startTime = process.hrtime.bigint();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const isApiOrAuth = req.path.startsWith('/api') || req.path.startsWith('/auth');
    if (isApiOrAuth) {
      eventBus.emit({
        level: 'info',
        operation: 'HTTP_REQUEST_RECEIVED',
        requestId,
        result: 'received',
        method: req.method,
        path: req.originalUrl,
        message: `${req.method} ${req.originalUrl}`,
      });
    }

    res.on('finish', () => {
      if (!isApiOrAuth) return;
      const durationMs = Number((process.hrtime.bigint() - startTime) / BigInt(1_000_000));
      const status = res.statusCode;
      const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';

      eventBus.emit({
        level,
        operation: 'HTTP_REQUEST_COMPLETED',
        requestId,
        result: status < 400 ? 'success' : 'error',
        httpStatus: status,
        durationMs,
        method: req.method,
        path: req.originalUrl,
        userSub: req.authContext?.sub || null,
        role: req.authContext?.role || null,
        message: `${req.method} ${req.originalUrl} -> ${status} (${durationMs}ms)`,
      });
    });

    next();
  };
}

module.exports = { createRequestContextMiddleware };
