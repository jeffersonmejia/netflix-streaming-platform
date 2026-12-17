import React, { useState } from 'react';
import { Lock, ShieldCheck, Eye, KeyRound, Sparkles } from 'lucide-react';
import { apiRequest, setStoredToken } from '../services/api';

export function AuthGate({ providers, onAuthenticated, authError }) {
  const [loadingRole, setLoadingRole] = useState(null);
  const [error, setError] = useState(authError || null);

  async function handleJwtLogin(role) {
    setLoadingRole(role);
    setError(null);
    try {
      const endpoint = providers?.auth0 ? '/auth/auth0/token' : '/auth/jwt/issue';
      let res;
      try {
        res = await apiRequest(endpoint, {
          method: 'POST',
          body: JSON.stringify({ role }),
        });
      } catch (err) {
        if (providers?.auth0) {
          res = await apiRequest('/auth/jwt/issue', {
            method: 'POST',
            body: JSON.stringify({ role }),
          });
        } else {
          throw err;
        }
      }
      setStoredToken(res.accessToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingRole(null);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
      }}
    >
      <div
        className="glass-strong"
        style={{
          maxWidth: 640,
          width: '100%',
          borderRadius: 34,
          padding: '40px 38px',
        }}
      >
        <span className="badge-pill badge-admin">
          <Sparkles size={13} />
          ESPE • Aplicaciones Distribuidas • iOS 27 Liquid Glass
        </span>
        <h1 className="hero-title" style={{ fontSize: '2.4rem' }}>
          Netflix Streaming Platform
        </h1>
        <p className="hero-subtitle">
          Catálogo distribuido con PostgreSQL, RBAC (Viewer / Admin), validación JWT, transacciones ACID y observabilidad en tiempo real con Grafana + Loki.
        </p>

        {error && <div className="status-banner error">{error}</div>}

        {(providers?.auth0 || providers?.google || providers?.github) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
            {providers?.auth0 && (
              <a href="/auth/auth0" className="btn-pill btn-primary" style={{ textDecoration: 'none' }}>
                <Lock size={15} />
                Iniciar sesión con Auth0 (OIDC)
              </a>
            )}
            {providers?.google && (
              <a href="/auth/google" className="btn-pill" style={{ textDecoration: 'none' }}>
                Continuar con Google
              </a>
            )}
            {providers?.github && (
              <a href="/auth/github" className="btn-pill" style={{ textDecoration: 'none' }}>
                Continuar con GitHub
              </a>
            )}
          </div>
        )}

        <div
          style={{
            padding: 20,
            borderRadius: 22,
            background: 'rgba(255, 255, 255, 0.56)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <KeyRound size={15} />
            <strong style={{ fontSize: '0.92rem' }}>Acceso con JWT firmado (RBAC)</strong>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="btn-pill btn-primary"
              disabled={Boolean(loadingRole)}
              onClick={() => handleJwtLogin('admin')}
            >
              <ShieldCheck size={15} />
              {loadingRole === 'admin' ? 'Autenticando...' : 'Entrar como Admin (CRUD + ACID)'}
            </button>
            <button
              type="button"
              className="btn-pill"
              disabled={Boolean(loadingRole)}
              onClick={() => handleJwtLogin('viewer')}
            >
              <Eye size={15} />
              {loadingRole === 'viewer' ? 'Autenticando...' : 'Entrar como Viewer (Solo lectura)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
