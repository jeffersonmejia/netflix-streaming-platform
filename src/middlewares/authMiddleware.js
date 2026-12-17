const { UnauthorizedError, ForbiddenError } = require('../errors/AppError');

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const [scheme, token] = header.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

function createAuthMiddleware({ authService, claimsAdapter, eventBus }) {
  async function requireAuth(req, res, next) {
    try {
      const rawToken = extractBearerToken(req);

      if (rawToken) {
        if (authService.isTokenRevoked(rawToken)) {
          throw new UnauthorizedError('El token ha sido revocado.', 'TOKEN_REVOKED');
        }

        const decoded = authService.decodeStructure(rawToken);
        const isAuth0Token =
          decoded.header.alg === 'RS256' ||
          (authService.env.auth0.issuerBaseUrl &&
            decoded.payload?.iss === authService.env.auth0.issuerBaseUrl);

        if (isAuth0Token) {
          const jwksCheck = authService.getAuth0JwksMiddleware();
          if (!jwksCheck) {
            throw new UnauthorizedError(
              'Verificador JWKS de Auth0 no configurado en el servidor.',
              'AUTH0_NOT_CONFIGURED'
            );
          }

          return jwksCheck(req, res, async (err) => {
            if (err) {
              const authErr = new UnauthorizedError(
                'Token Auth0 inválido, firma RS256 rechazada o expirado.',
                err.code || 'INVALID_AUTH0_TOKEN'
              );
              eventBus.emit({
                level: 'warn',
                operation: 'AUTH_ACCESS_DENIED',
                requestId: req.requestId,
                result: 'denied',
                httpStatus: 401,
                method: req.method,
                path: req.originalUrl,
                message: authErr.message,
              });
              return next(authErr);
            }

            try {
              req.authContext = await claimsAdapter.adapt({
                payload: (req.auth && req.auth.payload) || {},
                tokenType: 'auth0-jwks',
                rawToken,
              });
              return next();
            } catch (adaptErr) {
              return next(adaptErr);
            }
          });
        }

        const verifiedPayload = authService.verifyLocalToken(rawToken);
        req.authContext = await claimsAdapter.adapt({
          payload: verifiedPayload,
          tokenType: 'local-jwt',
          rawToken,
        });
        return next();
      }

      if (req.isAuthenticated && req.isAuthenticated() && req.user) {
        req.authContext = await claimsAdapter.adapt({
          payload: req.user,
          tokenType: `session-${req.user.provider || 'oauth'}`,
        });
        return next();
      }

      throw new UnauthorizedError(
        'Autenticación requerida. Inicia sesión o envía un Bearer JWT válido.',
        'MISSING_CREDENTIALS'
      );
    } catch (err) {
      eventBus.emit({
        level: 'warn',
        operation: 'AUTH_ACCESS_DENIED',
        requestId: req.requestId,
        result: 'denied',
        httpStatus: err.statusCode || 401,
        method: req.method,
        path: req.originalUrl,
        message: err.message,
      });
      return next(err);
    }
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.authContext) {
        return next(new UnauthorizedError('Sesión o token requerido.'));
      }
      if (!allowedRoles.includes(req.authContext.role)) {
        const err = new ForbiddenError(
          `Acceso denegado. Se requiere rol [${allowedRoles.join(', ')}]; tu rol actual es '${req.authContext.role}'.`,
          'INSUFFICIENT_ROLE'
        );
        eventBus.emit({
          level: 'warn',
          operation: 'AUTH_ACCESS_DENIED',
          requestId: req.requestId,
          result: 'forbidden',
          httpStatus: 403,
          method: req.method,
          path: req.originalUrl,
          userSub: req.authContext.sub,
          role: req.authContext.role,
          message: err.message,
        });
        return next(err);
      }
      return next();
    };
  }

  return {
    extractBearerToken,
    requireAuth,
    requireRole,
  };
}

module.exports = { createAuthMiddleware, extractBearerToken };
