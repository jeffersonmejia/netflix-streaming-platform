const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { auth } = require('express-oauth2-jwt-bearer');
const { UnauthorizedError, BadRequestError } = require('../errors/AppError');

class AuthService {
  constructor({ env, claimsAdapter, eventBus, roleRepository }) {
    this.env = env;
    this.claimsAdapter = claimsAdapter;
    this.eventBus = eventBus;
    this.roleRepository = roleRepository;
    this.revokedTokens = new Map();
    this.auth0Verifier = null;
  }

  isAuth0Configured() {
    const { domain, clientId } = this.env.auth0;
    return Boolean(
      domain &&
        !domain.includes('your-tenant') &&
        clientId &&
        !clientId.includes('populated-after')
    );
  }

  isAuth0JwksConfigured() {
    const { issuerBaseUrl, audience } = this.env.auth0;
    return Boolean(issuerBaseUrl && audience && !issuerBaseUrl.includes('your-tenant'));
  }

  getAuth0JwksMiddleware() {
    if (!this.isAuth0JwksConfigured()) return null;
    if (!this.auth0Verifier) {
      this.auth0Verifier = auth({
        audience: this.env.auth0.audience,
        issuerBaseURL: this.env.auth0.issuerBaseUrl,
        tokenSigningAlg: 'RS256',
      });
    }
    return this.auth0Verifier;
  }

  hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  revokeToken(token, expSeconds = null) {
    if (!token) return false;
    const key = this.hashToken(token);
    const expiresAt = expSeconds ? expSeconds * 1000 : Date.now() + 24 * 60 * 60 * 1000;
    this.revokedTokens.set(key, expiresAt);
    return true;
  }

  isTokenRevoked(token) {
    const key = this.hashToken(token);
    const expiresAt = this.revokedTokens.get(key);
    if (!expiresAt) return false;
    if (Date.now() > expiresAt) {
      this.revokedTokens.delete(key);
      return false;
    }
    return true;
  }

  decodeStructure(token) {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Token JWT ausente o inválido.', 'MALFORMED_TOKEN');
    }
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedError('Estructura JWT inválida (debe contener 3 segmentos).', 'MALFORMED_TOKEN');
    }
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return { header, payload };
    } catch {
      throw new UnauthorizedError('No se pudo decodificar el JWT.', 'MALFORMED_TOKEN');
    }
  }

  issueLocalToken({ role = 'viewer', email, name, sub, expiresIn }) {
    const normalizedRole = role === 'admin' ? 'admin' : 'viewer';
    const permissions =
      normalizedRole === 'admin'
        ? ['read:catalog', 'write:catalog', 'read:audit']
        : ['read:catalog'];
    const jti = crypto.randomUUID();

    const payload = {
      sub: sub || `local|${normalizedRole}-${Date.now()}`,
      email: email || `${normalizedRole}@netflix-platform.local`,
      name: name || (normalizedRole === 'admin' ? 'Streaming Admin' : 'Streaming Viewer'),
      role: normalizedRole,
      permissions,
      jti,
    };

    const token = jwt.sign(payload, this.env.jwt.secret, {
      algorithm: 'HS256',
      issuer: this.env.jwt.issuer,
      audience: this.env.jwt.audience,
      expiresIn: expiresIn || this.env.jwt.expiresIn,
    });

    return {
      token,
      jti,
      decoded: this.decodeStructure(token),
    };
  }

  verifyLocalToken(token) {
    if (this.isTokenRevoked(token)) {
      throw new UnauthorizedError('El token ha sido revocado tras cerrar sesión.', 'TOKEN_REVOKED');
    }
    try {
      return jwt.verify(token, this.env.jwt.secret, {
        algorithms: ['HS256'],
        issuer: this.env.jwt.issuer,
        audience: this.env.jwt.audience,
      });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new UnauthorizedError('El token JWT ha caducado.', 'TOKEN_EXPIRED');
      }
      throw new UnauthorizedError('Firma o claims del token JWT inválidos.', 'INVALID_TOKEN');
    }
  }

  buildAuth0AuthorizeUrl(state) {
    if (!this.isAuth0Configured()) {
      throw new BadRequestError('Auth0 no está configurado en el archivo .env.');
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.env.auth0.clientId,
      redirect_uri: this.env.auth0.callbackUrl,
      scope: 'openid profile email read:catalog write:catalog read:audit read:nodes write:nodes',
      audience: this.env.auth0.audience,
      state,
    });
    return `https://${this.env.auth0.domain}/authorize?${params.toString()}`;
  }

  async exchangeAuth0Code(code) {
    const res = await fetch(`https://${this.env.auth0.domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: this.env.auth0.clientId,
        client_secret: this.env.auth0.clientSecret,
        code,
        redirect_uri: this.env.auth0.callbackUrl,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new UnauthorizedError(data.error_description || 'Error al intercambiar código en Auth0.');
    }
    return data;
  }

  async fetchAuth0UserInfo(accessToken) {
    const res = await fetch(`https://${this.env.auth0.domain}/userinfo`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new UnauthorizedError('No se pudo obtener el perfil de usuario en Auth0.');
    }
    return res.json();
  }

  async requestAuth0PasswordRealmToken({ username, password }) {
    if (!this.isAuth0Configured()) {
      throw new BadRequestError('Auth0 no está configurado en el archivo .env.');
    }
    const res = await fetch(`https://${this.env.auth0.domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'http://auth0.com/oauth/grant-type/password-realm',
        username,
        password,
        audience: this.env.auth0.audience,
        scope: 'openid profile email read:catalog write:catalog read:audit read:nodes write:nodes',
        client_id: this.env.auth0.clientId,
        client_secret: this.env.auth0.clientSecret,
        realm: 'Username-Password-Authentication',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new UnauthorizedError(data.error_description || 'Credenciales Auth0 inválidas.', 'AUTH0_LOGIN_FAILED');
    }
    return data;
  }

  buildAuth0LogoutUrl() {
    const params = new URLSearchParams({
      client_id: this.env.auth0.clientId || '',
      returnTo: this.env.appBaseUrl,
    });
    return `https://${this.env.auth0.domain}/v2/logout?${params.toString()}`;
  }

  getProviderStatus() {
    return {
      auth0: this.isAuth0Configured(),
      auth0Jwks: this.isAuth0JwksConfigured(),
      google: Boolean(this.env.google.clientId && !this.env.google.clientId.includes('your-google')),
      github: Boolean(this.env.github.clientId && !this.env.github.clientId.includes('your-github')),
      localJwt: true,
    };
  }
}

module.exports = { AuthService };
