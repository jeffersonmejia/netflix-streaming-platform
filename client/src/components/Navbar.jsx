import React, { useState } from 'react';
import {
  Film,
  Tv,
  BarChart3,
  Shield,
  Home,
  Search,
  SlidersHorizontal,
  LogOut,
  UserCheck,
} from 'lucide-react';

const TABS = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'movies', label: 'Películas', icon: Film },
  { id: 'series', label: 'Series', icon: Tv },
  { id: 'stats', label: 'Estadísticas', icon: BarChart3 },
  { id: 'admin', label: 'Administración', icon: Shield },
];

export function Navbar({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  user,
  onLogout,
  glassLevel,
  onGlassLevelChange,
}) {
  const [showGlass, setShowGlass] = useState(false);

  return (
    <header className="navbar-wrap">
      <nav className="navbar-pill glass-strong">
        <div className="brand-mark" onClick={() => onTabChange('home')}>
          <span className="brand-dot">N</span>
          <span>NetflixDB</span>
        </div>

        <div className="nav-tabs" role="tablist">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`nav-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => onTabChange(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="search-pill">
          <Search size={15} color="rgba(235,235,245,0.6)" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por título..."
            aria-label="Buscar por título"
          />
        </div>

        <div className="nav-actions">
          <button
            type="button"
            className="btn-pill"
            onClick={() => setShowGlass((s) => !s)}
            title="Ajustar Liquid Glass (iOS 27)"
          >
            <SlidersHorizontal size={15} />
            <span>Glass</span>
          </button>

          {showGlass && (
            <div className="glass-popover glass-strong">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: '0.88rem' }}>Liquid Glass</strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {glassLevel < 35 ? 'Ultraclear' : glassLevel < 70 ? 'Balanced' : 'Tinted'} ({glassLevel}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={glassLevel}
                onChange={(e) => onGlassLevelChange(Number(e.target.value))}
                className="glass-slider"
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                <span>Ultraclear</span>
                <span>Tinted</span>
              </div>
            </div>
          )}

          {user && (
            <span className={`badge-pill ${user.role === 'admin' ? 'badge-admin' : 'badge-viewer'}`}>
              <UserCheck size={13} />
              {user.role.toUpperCase()}
            </span>
          )}

          <button type="button" className="btn-pill" onClick={onLogout}>
            <LogOut size={15} />
            <span>Salir</span>
          </button>
        </div>
      </nav>
    </header>
  );
}
