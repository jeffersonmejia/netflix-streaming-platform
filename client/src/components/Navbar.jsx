import React from 'react';
import {
  Film,
  Tv,
  BarChart3,
  Shield,
  Home,
  Search,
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
}) {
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
