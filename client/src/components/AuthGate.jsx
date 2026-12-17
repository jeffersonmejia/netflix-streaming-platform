import React, { useState } from 'react';
import { ShieldCheck, Eye, KeyRound, AlertCircle, ArrowRight } from 'lucide-react';
import { apiRequest, setStoredToken } from '../services/api';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.29A7.22 7.22 0 0 1 4.92 12c0-.8.14-1.57.38-2.29V6.62H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.38l4-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.62l4 3.09c.94-2.84 3.58-4.96 6.7-4.96Z" />
    </svg>
  );
}

function GitHubLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.8 1.18 1.83 1.18 3.08 0 4.41-2.7 5.39-5.27 5.67.41.36.79 1.07.79 2.15v3.19c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function Auth0Logo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="#EB5424" aria-hidden="true">
      <path d="M21.98 7.45 19.62 0H4.38L2.02 7.45a10.42 10.42 0 0 0 3.74 11.6L12 24l6.24-4.95a10.42 10.42 0 0 0 3.74-11.6ZM12 15.8l-3.78 2.75 1.44-4.44-3.78-2.75h4.68L12 6.92l1.44 4.44h4.68l-3.78 2.75 1.44 4.44L12 15.8Z" />
    </svg>
  );
}

export function AuthGate({ providers, onAuthenticated, authError }) {
  const [loadingAction, setLoadingAction] = useState(null);
  const [error, setError] = useState(authError || null);

  function handleFederatedClick(providerKey, href, label) {
    if (providers?.[providerKey]) {
      window.location.href = href;
      return;
    }
    setError(
      `${label} no tiene credenciales reales cargadas en .env todavía. Pega tus variables ${providerKey.toUpperCase()}_* en el archivo .env de la raíz y reinicia el servidor.`
    );
  }

  async function handleJwtLogin(role) {
    setLoadingAction(role);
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
      setLoadingAction(null);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '32px 20px',
      }}
    >
      <div
        className="glass-strong"
        style={{
          maxWidth: 460,
          width: '100%',
          borderRadius: 36,
          padding: '40px 34px 34px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 18,
            margin: '0 auto 18px',
            background: 'linear-gradient(145deg, #ff3b30, #e50914)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 900,
            fontSize: '1.65rem',
            letterSpacing: '-0.04em',
            boxShadow: '0 16px 34px rgba(229, 9, 20, 0.3)',
          }}
        >
          N
        </div>

        <h1
          style={{
            margin: '0 0 8px',
            fontSize: '1.85rem',
            fontWeight: 800,
            letterSpacing: '-0.04em',
            color: 'var(--text-primary)',
          }}
        >
          Iniciar sesión en NetflixDB
        </h1>
        <p
          style={{
            margin: '0 0 26px',
            fontSize: '0.94rem',
            lineHeight: 1.5,
            color: 'var(--text-secondary)',
          }}
        >
          Autenticación federada OAuth 2.0 / OIDC con control de acceso por roles (RBAC).
        </p>

        {error && (
          <div
            className="status-banner error"
            style={{
              textAlign: 'left',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              fontSize: '0.84rem',
            }}
          >
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Federated Identity Providers */}
        <div style={{ display: 'grid', gap: 10, marginBottom: 22 }}>
          <button
            type="button"
            className="btn-pill"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '13px 18px',
              fontSize: '0.92rem',
            }}
            onClick={() => handleFederatedClick('auth0', '/auth/auth0', 'Auth0 OIDC')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
              <Auth0Logo />
              Continuar con Auth0 (OIDC)
            </span>
            <span className="badge-pill" style={{ fontSize: '0.68rem' }}>
              {providers?.auth0 ? 'Activo' : 'Pendiente .env'}
            </span>
          </button>

          <button
            type="button"
            className="btn-pill"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '13px 18px',
              fontSize: '0.92rem',
            }}
            onClick={() => handleFederatedClick('google', '/auth/google', 'Google OAuth 2.0')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
              <GoogleLogo />
              Continuar con Google
            </span>
            <span className="badge-pill" style={{ fontSize: '0.68rem' }}>
              {providers?.google ? 'Activo' : 'Pendiente .env'}
            </span>
          </button>

          <button
            type="button"
            className="btn-pill"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '13px 18px',
              fontSize: '0.92rem',
            }}
            onClick={() => handleFederatedClick('github', '/auth/github', 'GitHub OAuth 2.0')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
              <GitHubLogo />
              Continuar con GitHub
            </span>
            <span className="badge-pill" style={{ fontSize: '0.68rem' }}>
              {providers?.github ? 'Activo' : 'Pendiente .env'}
            </span>
          </button>
        </div>

        {/* Subtle divider */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            margin: '18px 0',
            color: 'var(--text-muted)',
            fontSize: '0.76rem',
            fontWeight: 600,
          }}
        >
          <span style={{ flex: 1, height: 1, background: 'var(--divider-hairline)' }} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <KeyRound size={12} /> ACCESO RÁPIDO JWT (RBAC)
          </span>
          <span style={{ flex: 1, height: 1, background: 'var(--divider-hairline)' }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            className="btn-pill btn-primary"
            style={{ justifyContent: 'center', padding: '12px 14px' }}
            disabled={Boolean(loadingAction)}
            onClick={() => handleJwtLogin('admin')}
          >
            <ShieldCheck size={15} />
            {loadingAction === 'admin' ? 'Entrando...' : 'Admin'}
            <ArrowRight size={14} />
          </button>
          <button
            type="button"
            className="btn-pill"
            style={{ justifyContent: 'center', padding: '12px 14px' }}
            disabled={Boolean(loadingAction)}
            onClick={() => handleJwtLogin('viewer')}
          >
            <Eye size={15} />
            {loadingAction === 'viewer' ? 'Entrando...' : 'Viewer'}
          </button>
        </div>
      </div>
    </div>
  );
}
