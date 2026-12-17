import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { AuthGate } from './components/AuthGate';
import { DetailModal } from './components/DetailModal';
import { HeroSection } from './sections/HeroSection';
import { ProfileSection } from './sections/ProfileSection';
import { StatsSection } from './sections/StatsSection';
import { CatalogSection } from './sections/CatalogSection';
import { AdminSection } from './sections/AdminSection';
import { apiRequest, setStoredToken } from './services/api';

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [providers, setProviders] = useState({});
  const [authError, setAuthError] = useState(null);

  const [activeTab, setActiveTab] = useState('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [duration, setDuration] = useState('WEEKLY');
  const [homeData, setHomeData] = useState(null);
  const [homeLoading, setHomeLoading] = useState(false);
  const [selection, setSelection] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Bootstrap authentication state
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('authError')) {
      setAuthError(params.get('authError'));
    }

    apiRequest('/auth/status')
      .then((res) => {
        setProviders(res.providers || {});
        if (res.authenticated && res.user) {
          setUser(res.user);
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  // Load Home & Stats whenever authenticated or duration changes
  useEffect(() => {
    if (!user) return;
    let active = true;
    setHomeLoading(true);
    apiRequest(`/api/catalog/home?duration=${duration}`)
      .then((res) => {
        if (active) setHomeData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHomeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, duration, refreshKey]);

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setHomeData(null);
  }

  if (authLoading) {
    return (
      <div className="app-shell">
        <div className="hero-card glass-surface skeleton" style={{ height: 280 }} />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        providers={providers}
        authError={authError}
        onAuthenticated={(u) => {
          setUser(u);
          setAuthError(null);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim() && activeTab === 'home') setActiveTab('movies');
        }}
        user={user}
        onLogout={handleLogout}
      />

      {activeTab === 'home' && (
        <>
          <HeroSection
            hero={homeData?.hero}
            loading={homeLoading}
            onOpenDetail={setSelection}
            onExploreStats={() => setActiveTab('stats')}
          />
          <ProfileSection user={user} />
          <StatsSection
            duration={duration}
            onDurationChange={setDuration}
            summary={homeData?.summary}
            topList={homeData?.topOverall}
            loading={homeLoading}
            onOpenDetail={setSelection}
          />
          <CatalogSection
            type="movie"
            title="Películas destacadas"
            searchQuery={searchQuery}
            onOpenDetail={setSelection}
            refreshKey={refreshKey}
          />
        </>
      )}

      {activeTab === 'movies' && (
        <CatalogSection
          type="movie"
          title="Catálogo de Películas"
          searchQuery={searchQuery}
          onOpenDetail={setSelection}
          refreshKey={refreshKey}
        />
      )}

      {activeTab === 'series' && (
        <CatalogSection
          type="tv_show"
          title="Catálogo de Series"
          searchQuery={searchQuery}
          onOpenDetail={setSelection}
          refreshKey={refreshKey}
        />
      )}

      {activeTab === 'stats' && (
        <StatsSection
          duration={duration}
          onDurationChange={setDuration}
          summary={homeData?.summary}
          topList={homeData?.topOverall}
          loading={homeLoading}
          onOpenDetail={setSelection}
        />
      )}

      {activeTab === 'admin' &&
        (user.role === 'admin' ? (
          <AdminSection
            user={user}
            onDataMutated={() => setRefreshKey((k) => k + 1)}
          />
        ) : (
          <section
            className="section-box glass-strong"
            style={{ textAlign: 'center', padding: '56px 28px', maxWidth: 560, margin: '24px auto' }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 18,
                margin: '0 auto 18px',
                background: 'rgba(229, 9, 20, 0.1)',
                color: '#c70010',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Lock size={24} />
            </div>
            <h2 style={{ margin: '0 0 8px', letterSpacing: '-0.03em' }}>Acceso restringido</h2>
            <p style={{ margin: '0 0 24px', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              No tienes permisos para acceder a esta sección.
            </p>
            <button type="button" className="btn-pill btn-primary" onClick={() => setActiveTab('home')}>
              Volver al inicio
            </button>
          </section>
        ))}

      <DetailModal selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
