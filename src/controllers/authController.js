const crypto = require('crypto');
const passport = require('passport');
const { extractBearerToken } = require('../middlewares/authMiddleware');
const { BadRequestError } = require('../errors/AppError');

class AuthController {
  constructor({ authService, claimsAdapter, eventBus, roleRepository }) {
    this.authService = authService;
    this.claimsAdapter = claimsAdapter;
    this.eventBus = eventBus;
    this.roleRepository = roleRepository;
  }

  status = async (req, res, next) => {
    try {
      const rawToken = extractBearerToken(req);
      let user = null;
      let authenticated = false;

      if (rawToken) {
        try {
          const payload = this.authService.verifyLocalToken(rawToken);
          user = await this.claimsAdapter.adapt({ payload, tokenType: 'local-jwt' });
          authenticated = true;
        } catch {
          // Non-local or invalid token handled by protected endpoints
        }
      } else if (req.isAuthenticated && req.isAuthenticated() && req.user) {
        user = await this.claimsAdapter.adapt({
          payload: req.user,
          tokenType: `session-${req.user.provider || 'oauth'}`,
        });
        authenticated = true;
      }

      res.json({
        authenticated,
        user,
        providers: this.authService.getProviderStatus(),
      });
    } catch (err) {
      next(err);
    }
  };

  auth0Login = (req, res, next) => {
    try {
      const state = crypto.randomBytes(16).toString('hex');
      req.session.auth0State = state;
      const url = this.authService.buildAuth0AuthorizeUrl(state);
      res.redirect(url);
    } catch (err) {
      next(err);
    }
  };

  auth0Callback = async (req, res) => {
    const { code, state, error, error_description: errorDesc } = req.query;
    if (error || !code || !state || state !== req.session.auth0State) {
      this.eventBus.emit({
        level: 'warn',
        operation: 'AUTH_LOGIN_REJECTED',
        requestId: req.requestId,
        result: 'rejected',
        httpStatus: 401,
        message: `Auth0 callback rechazado: ${errorDesc || error || 'estado inválido'}`,
      });
      return res.redirect(`/?authError=${encodeURIComponent(errorDesc || error || 'invalid_state')}`);
    }

    delete req.session.auth0State;
    try {
      const tokenSet = await this.authService.exchangeAuth0Code(code);
      const userInfo = await this.authService.fetchAuth0UserInfo(tokenSet.access_token);
      const decodedAccess = this.authService.decodeStructure(tokenSet.access_token);

      const mergedPayload = {
        ...userInfo,
        permissions: decodedAccess.payload.permissions || [],
        scope: decodedAccess.payload.scope || '',
        provider: 'auth0',
      };
      const normalized = await this.claimsAdapter.adapt({
        payload: mergedPayload,
        tokenType: 'session-auth0',
      });

      req.session.auth0AccessToken = tokenSet.access_token;
      req.login({ ...normalized, provider: 'auth0' }, (loginErr) => {
        if (loginErr) return res.redirect('/?authError=session_error');
        this.eventBus.emit({
          level: 'info',
          operation: 'AUTH_LOGIN_SUCCESS',
          requestId: req.requestId,
          result: 'success',
          httpStatus: 200,
          userSub: normalized.sub,
          role: normalized.role,
          message: `Inicio de sesión Auth0 OIDC exitoso (${normalized.role})`,
        });
        return res.redirect('/?login=auth0');
      });
    } catch (err) {
      return res.redirect(`/?authError=${encodeURIComponent(err.message)}`);
    }
  };

  auth0Token = async (req, res, next) => {
    try {
      const { role, username, password } = req.body || {};
      let resolvedEmail = username;
      let resolvedPassword = password;

      if (!resolvedEmail && role === 'admin') {
        resolvedEmail = this.authService.env.auth0.testAdminEmail;
        resolvedPassword = this.authService.env.auth0.testAdminPassword;
      } else if (!resolvedEmail && role === 'viewer') {
        resolvedEmail = this.authService.env.auth0.testViewerEmail;
        resolvedPassword = this.authService.env.auth0.testViewerPassword;
      }

      if (!resolvedEmail || !resolvedPassword) {
        throw new BadRequestError('Proporciona username/password o un rol de prueba configurado en .env.');
      }

      const tokenSet = await this.authService.requestAuth0PasswordRealmToken({
        username: resolvedEmail,
        password: resolvedPassword,
      });

      const decoded = this.authService.decodeStructure(tokenSet.access_token);
      const normalized = await this.claimsAdapter.adapt({
        payload: { ...decoded.payload, email: resolvedEmail },
        tokenType: 'auth0-jwks',
      });

      this.eventBus.emit({
        level: 'info',
        operation: 'AUTH_LOGIN_SUCCESS',
        requestId: req.requestId,
        result: 'success',
        httpStatus: 200,
        userSub: normalized.sub,
        role: normalized.role,
        message: `Token Auth0 emitido para ${resolvedEmail} (${normalized.role})`,
      });

      res.json({
        tokenType: tokenSet.token_type || 'Bearer',
        expiresIn: tokenSet.expires_in,
        accessToken: tokenSet.access_token,
        user: normalized,
      });
    } catch (err) {
      this.eventBus.emit({
        level: 'warn',
        operation: 'AUTH_LOGIN_REJECTED',
        requestId: req.requestId,
        result: 'rejected',
        httpStatus: err.statusCode || 401,
        message: `Auth0 token rechazado: ${err.message}`,
      });
      next(err);
    }
  };

  issueLocalToken = async (req, res, next) => {
    try {
      const { role = 'viewer', email, name, expiresIn } = req.body || {};
      const issued = this.authService.issueLocalToken({ role, email, name, expiresIn });
      const normalized = await this.claimsAdapter.adapt({
        payload: issued.decoded.payload,
        tokenType: 'local-jwt',
      });

      this.eventBus.emit({
        level: 'info',
        operation: 'AUTH_LOGIN_SUCCESS',
        requestId: req.requestId,
        result: 'success',
        httpStatus: 200,
        userSub: normalized.sub,
        role: normalized.role,
        message: `JWT local emitido (${normalized.role})`,
      });

      res.json({
        tokenType: 'Bearer',
        accessToken: issued.token,
        jti: issued.jti,
        user: normalized,
      });
    } catch (err) {
      next(err);
    }
  };

  googleLogin = passport.authenticate('google', {
    scope: ['openid', 'profile', 'email'],
    prompt: 'select_account',
  });

  googleCallback = [
    passport.authenticate('google', { failureRedirect: '/?authError=google_auth_failed' }),
    (req, res) => {
      this.eventBus.emit({
        level: 'info',
        operation: 'AUTH_LOGIN_SUCCESS',
        requestId: req.requestId,
        result: 'success',
        httpStatus: 200,
        userSub: req.user?.sub,
        role: req.user?.role || 'viewer',
        message: 'Inicio de sesión Google OIDC exitoso',
      });
      res.redirect('/?login=google');
    },
  ];

  githubLogin = passport.authenticate('github', { scope: ['read:user', 'user:email'] });

  githubCallback = [
    passport.authenticate('github', { failureRedirect: '/?authError=github_auth_failed' }),
    (req, res) => {
      this.eventBus.emit({
        level: 'info',
        operation: 'AUTH_LOGIN_SUCCESS',
        requestId: req.requestId,
        result: 'success',
        httpStatus: 200,
        userSub: req.user?.sub,
        role: req.user?.role || 'viewer',
        message: 'Inicio de sesión GitHub OAuth exitoso',
      });
      res.redirect('/?login=github');
    },
  ];

  logout = (req, res) => {
    const rawToken = extractBearerToken(req) || req.body?.token || null;
    let tokenRevoked = false;
    if (rawToken) {
      tokenRevoked = this.authService.revokeToken(rawToken);
    }
    if (req.session?.auth0AccessToken) {
      this.authService.revokeToken(req.session.auth0AccessToken);
      tokenRevoked = true;
    }

    const userSub = req.user?.sub || req.authContext?.sub || 'session-user';
    const provider = req.user?.provider || 'local';

    const done = () => {
      res.clearCookie('netflix_platform.sid');
      this.eventBus.emit({
        level: 'info',
        operation: 'AUTH_LOGOUT',
        requestId: req.requestId,
        result: 'success',
        httpStatus: 200,
        userSub,
        message: 'Sesión cerrada y token revocado',
      });

      if (req.method === 'GET' && req.query.federated === 'true' && provider === 'auth0') {
        return res.redirect(this.authService.buildAuth0LogoutUrl());
      }
      if (req.method === 'GET' && !req.headers.authorization) {
        return res.redirect('/?loggedOut=true');
      }
      return res.json({ loggedOut: true, tokenRevoked });
    };

    if (req.logout) {
      req.logout(() => {
        if (req.session) req.session.destroy(done);
        else done();
      });
    } else if (req.session) {
      req.session.destroy(done);
    } else {
      done();
    }
  };
}

module.exports = { AuthController };
