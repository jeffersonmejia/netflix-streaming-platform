import React from 'react';
import { Shield, KeyRound, Mail, Fingerprint, Clock, Globe } from 'lucide-react';
import { useReveal } from '../hooks/useReveal';

function formatProvider(tokenType = '') {
  if (tokenType.includes('auth0')) return 'Auth0 (OIDC / RS256)';
  if (tokenType.includes('google')) return 'Google OAuth 2.0';
  if (tokenType.includes('github')) return 'GitHub OAuth 2.0';
  return 'JWT (HS256)';
}

function formatExpiration(exp) {
  if (!exp) return 'Sesión activa';
  const date = new Date(exp * 1000);
  if (Number.isNaN(date.getTime())) return 'Sesión activa';
  return date.toLocaleString('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getInitials(name = '', email = '') {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileSection({ user }) {
  const reveal = useReveal();
  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];

  return (
    <section ref={reveal.ref} className={`section-box glass-surface ${reveal.className}`}>
      <div className="section-header" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {user.picture ? (
            <img
              src={user.picture}
              alt={user.name || 'Perfil'}
              referrerPolicy="no-referrer"
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                objectFit: 'cover',
                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.14)',
              }}
            />
          ) : (
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: isAdmin
                  ? 'linear-gradient(145deg, #ff3b30, #e50914)'
                  : 'linear-gradient(145deg, #007aff, #5ac8fa)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 800,
                fontSize: '1.15rem',
                letterSpacing: '-0.02em',
                boxShadow: '0 10px 24px rgba(15, 23, 42, 0.14)',
              }}
            >
              {getInitials(user.name, user.email)}
            </div>
          )}

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{user.name || 'Usuario'}</h2>
              <span className={`badge-pill ${isAdmin ? 'badge-admin' : 'badge-viewer'}`}>
                <Shield size={12} />
                {isAdmin ? 'Admin' : 'Viewer'}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 4,
                color: 'var(--text-secondary)',
                fontSize: '0.88rem',
              }}
            >
              <Mail size={13} />
              <span>{user.email || 'Sin correo asociado'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="kpi-grid" style={{ marginBottom: permissions.length ? 18 : 0 }}>
        <div className="kpi-card glass-surface" style={{ padding: 16 }}>
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={13} /> Proveedor
          </div>
          <div style={{ fontWeight: 700, fontSize: '0.96rem', marginTop: 6 }}>
            {formatProvider(user.tokenType)}
          </div>
        </div>

        <div className="kpi-card glass-surface" style={{ padding: 16 }}>
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Fingerprint size={13} /> Subject (sub)
          </div>
          <div
            style={{
              fontWeight: 600,
              fontSize: '0.84rem',
              marginTop: 6,
              color: 'var(--text-primary)',
              wordBreak: 'break-all',
            }}
          >
            {user.sub}
          </div>
        </div>

        <div className="kpi-card glass-surface" style={{ padding: 16 }}>
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Globe size={13} /> Emisor (iss)
          </div>
          <div
            style={{
              fontWeight: 600,
              fontSize: '0.84rem',
              marginTop: 6,
              wordBreak: 'break-all',
            }}
          >
            {user.issuer || 'Sesión OAuth'}
          </div>
        </div>

        <div className="kpi-card glass-surface" style={{ padding: 16 }}>
          <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={13} /> Expiración
          </div>
          <div style={{ fontWeight: 700, fontSize: '0.92rem', marginTop: 6 }}>
            {formatExpiration(user.exp)}
          </div>
        </div>
      </div>

      {permissions.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            Permisos:
          </span>
          {permissions.map((perm) => (
            <span key={perm} className="badge-pill" style={{ fontSize: '0.72rem' }}>
              {perm}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
