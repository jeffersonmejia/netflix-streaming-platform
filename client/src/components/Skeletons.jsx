import React from 'react';

export function HeroSkeleton() {
  return (
    <div className="hero-card glass-surface">
      <div className="skeleton" style={{ width: 140, height: 26, borderRadius: 9999 }} />
      <div className="skeleton" style={{ width: '62%', height: 48, borderRadius: 16, marginTop: 18 }} />
      <div className="skeleton" style={{ width: '48%', height: 20, borderRadius: 12, marginTop: 14 }} />
      <div style={{ display: 'flex', gap: 14, marginTop: 24 }}>
        <div className="skeleton" style={{ width: 150, height: 64, borderRadius: 16 }} />
        <div className="skeleton" style={{ width: 150, height: 64, borderRadius: 16 }} />
        <div className="skeleton" style={{ width: 150, height: 64, borderRadius: 16 }} />
      </div>
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div className="kpi-grid">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="kpi-card glass-surface">
          <div className="skeleton" style={{ width: '55%', height: 14, borderRadius: 8 }} />
          <div className="skeleton" style={{ width: '75%', height: 34, borderRadius: 12, marginTop: 14 }} />
        </div>
      ))}
    </div>
  );
}

export function GridSkeleton({ count = 8 }) {
  return (
    <div className="catalog-grid">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="media-card glass-surface">
          <div className="skeleton" style={{ width: 88, height: 22, borderRadius: 9999 }} />
          <div className="skeleton" style={{ width: '84%', height: 22, borderRadius: 10, marginTop: 14 }} />
          <div className="skeleton" style={{ width: '60%', height: 16, borderRadius: 8, marginTop: 10 }} />
          <div className="skeleton" style={{ width: '100%', height: 18, borderRadius: 8, marginTop: 24 }} />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="skeleton" style={{ width: '100%', height: 46, borderRadius: 14 }} />
      ))}
    </div>
  );
}
