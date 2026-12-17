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
      <div className="hero-card glass-strong" style={{ maxWidth: 660, width: '100%', marginBottom: 0 }}>
        <span className="badge-pill">
          <Sparkles size={13} />
          ESPE • Aplicaciones Distribuidas • Liquid Glass
        </span>
        <h1 className="hero-title" style={{ fontSize: '2.35rem' }}>
          Netflix Streaming Platform
        </h1>
        <p className="hero-subtitle">
          Catálogo distribuido con PostgreSQL, RBAC (Viewer / Admin), validación JWT, transacciones ACID y observabilidad en tiempo real con Grafana + Loki.
        </p>

        {error && <div className="status-banner error">{error}</div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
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

        <div
          style={{
            padding: 18,
            borderRadius: 20,
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <KeyRound size={15} />
            <strong style={{ fontSize: '0.9rem' }}>Acceso rápido con JWT firmado (RBAC)</strong>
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
