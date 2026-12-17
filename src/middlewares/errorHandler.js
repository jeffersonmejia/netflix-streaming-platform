function createErrorHandler({ pgErrorAdapter, eventBus }) {
  return (err, req, res, _next) => {
    const adapted = pgErrorAdapter.adapt(err);
    const statusCode = adapted.statusCode || 500;
    const isServerError = statusCode >= 500;

    eventBus.emit({
      level: isServerError ? 'error' : 'warn',
      operation: isServerError ? 'UNHANDLED_SERVER_ERROR' : 'APPLICATION_ERROR',
      requestId: req.requestId || 'unknown',
      result: 'error',
      httpStatus: statusCode,
      method: req.method,
      path: req.originalUrl,
      userSub: req.authContext?.sub || null,
      role: req.authContext?.role || null,
      message: `${adapted.code}: ${adapted.message}`,
    });

    // Strict security rule: never expose stack traces, tokens, passwords, or connection strings
    const payload = {
      error: adapted.code || 'INTERNAL_SERVER_ERROR',
      message: isServerError
        ? 'Error interno del servidor. Consulta el requestId en observabilidad.'
        : adapted.message,
      statusCode,
      requestId: req.requestId || null,
    };

    if (!isServerError && adapted.details) {
      payload.details = adapted.details;
    }

    res.status(statusCode).json(payload);
  };
}

module.exports = { createErrorHandler };
