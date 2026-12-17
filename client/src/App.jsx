import React, { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { AuthGate } from './components/AuthGate';
import { DetailModal } from './components/DetailModal';
import { HeroSection } from './sections/HeroSection';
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
  const [glassLevel, setGlassLevel] = useState(45);

  // Sync Liquid Glass slider (0 = ultraclear, 100 = tinted) to CSS custom properties
  useEffect(() => {
    const root = document.documentElement;
    const ratio = glassLevel / 100;
    const bgAlpha = (0.04 + ratio * 0.24).toFixed(3);
    const bgStrong = (0.08 + ratio * 0.3).toFixed(3);
    const blurPx = Math.round(16 + ratio * 18);
    const borderAlpha = (0.12 + ratio * 0.14).toFixed(3);

    root.style.setProperty('--glass-bg-alpha', bgAlpha);
    root.style.setProperty('--glass-bg-strong', bgStrong);
    root.style.setProperty('--glass-blur', `${blurPx}px`);
    root.style.setProperty('--glass-border', `rgba(255, 255, 255, ${borderAlpha})`);
  }, [glassLevel]);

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
        glassLevel={glassLevel}
        onGlassLevelChange={setGlassLevel}
      />

      {activeTab === 'home' && (
        <>
          <HeroSection
            hero={homeData?.hero}
            loading={homeLoading}
            onOpenDetail={setSelection}
            onExploreStats={() => setActiveTab('stats')}
          />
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

      {activeTab === 'admin' && (
        <AdminSection
          user={user}
          onDataMutated={() => setRefreshKey((k) => k + 1)}
        />
      )}

      <DetailModal selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
