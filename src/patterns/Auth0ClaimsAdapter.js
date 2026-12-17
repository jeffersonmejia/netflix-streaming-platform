/**
 * Adapter Pattern — Normalizes identity claims from Auth0 RS256 JWKS tokens,
 * Local HS256 JWTs, and OAuth 2.0/OIDC sessions (Google / GitHub) into a
 * uniform internal AuthContext (`viewer` | `admin`).
 */
class Auth0ClaimsAdapter {
  constructor(roleRepository) {
    this.roleRepository = roleRepository;
  }

  extractPermissions(payload = {}) {
    const scopePerms =
      typeof payload.scope === 'string' && payload.scope.trim()
        ? payload.scope.trim().split(/\s+/)
        : [];
    const rbacPerms = Array.isArray(payload.permissions) ? payload.permissions : [];
    return [...new Set([...rbacPerms, ...scopePerms])];
  }

  extractClaimRoles(payload = {}) {
    const roleCandidates = [
      payload.role,
      ...(Array.isArray(payload.roles) ? payload.roles : []),
      ...(Array.isArray(payload['https://netflix-platform.local/roles'])
        ? payload['https://netflix-platform.local/roles']
        : []),
    ].filter(Boolean);

    return roleCandidates.map((r) => String(r).toLowerCase());
  }

  async adapt({ payload, tokenType, rawToken = null }) {
    const permissions = this.extractPermissions(payload);
    const claimRoles = this.extractClaimRoles(payload);
    const sub = payload.sub || payload.id || 'anonymous';
    const email = payload.email || null;
    const name = payload.name || payload.nickname || email || sub;
    const picture = payload.picture || payload.photos?.[0]?.value || null;

    let role = null;

    if (
      claimRoles.some((r) => r.includes('admin')) ||
      permissions.includes('write:catalog') ||
      permissions.includes('write:nodes') ||
      permissions.includes('read:audit')
    ) {
      role = 'admin';
    } else if (
      claimRoles.some((r) => r.includes('viewer')) ||
      permissions.includes('read:catalog') ||
      permissions.includes('read:nodes')
    ) {
      role = 'viewer';
    }

    if (!role && this.roleRepository) {
      const dbRole = await this.roleRepository.findRoleBySubOrEmail(sub, email);
      if (dbRole) {
        role = dbRole;
      }
    }

    if (!role) {
      role = 'viewer';
    }

    const effectivePermissions =
      role === 'admin'
        ? [...new Set([...permissions, 'read:catalog', 'write:catalog', 'read:audit'])]
        : [...new Set([...permissions, 'read:catalog'])];

    return {
      tokenType,
      sub,
      email,
      name,
      picture,
      role,
      permissions: effectivePermissions,
      issuer: payload.iss || null,
      audience: payload.aud || null,
      exp: payload.exp || null,
      iat: payload.iat || null,
      jti: payload.jti || null,
      rawToken,
    };
  }
}

module.exports = { Auth0ClaimsAdapter };
