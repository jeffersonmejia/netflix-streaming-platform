import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Layers, Globe } from 'lucide-react';
import { apiRequest, formatNumber } from '../services/api';
import { GridSkeleton } from '../components/Skeletons';
import { ArtworkImage } from '../components/ArtworkImage';
import { useReveal } from '../hooks/useReveal';

export function CatalogSection({ type, title, searchQuery, onOpenDetail, refreshKey }) {
  const reveal = useReveal();
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, type]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const endpoint = type === 'movie' ? '/api/movies' : '/api/tv-shows';
    const params = new URLSearchParams({
      page: String(page),
      limit: '12',
    });
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    apiRequest(`${endpoint}?${params.toString()}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, page, searchQuery, refreshKey]);

  return (
    <section ref={reveal.ref} className={`section-box glass-surface ${reveal.className}`}>
      <div className="section-header">
        <div>
          <h2>{title}</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            {formatNumber(data.pagination?.total || 0)} títulos activos disponibles
            {searchQuery ? ` para "${searchQuery}"` : ''}
          </p>
        </div>
      </div>

      {error && <div className="status-banner error">{error}</div>}

      {loading ? (
        <GridSkeleton count={8} />
      ) : (
        <>
          <div className="catalog-grid">
            {data.items.map((item) => (
              <article
                key={item.id}
                className="media-card glass-surface"
                onClick={() =>
                  onOpenDetail({
                    type,
                    id: item.id,
                    title: item.title,
                    releaseDate: item.release_date,
                  })
                }
              >
                <div className="media-poster-box">
                  <span className="badge-pill badge-glass-dark media-poster-badge">
                    {type === 'movie' ? 'PELÍCULA' : 'SERIE'}
                    {item.locale ? ` • ${item.locale.toUpperCase()}` : ''}
                  </span>
                  <ArtworkImage
                    title={item.title}
                    type={type}
                    releaseDate={item.release_date}
                    alt={item.title}
                  />
                </div>

                <div className="media-card-body">
                  <h3>{item.title}</h3>
                  {item.original_title && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {item.original_title}
                    </div>
                  )}

                  <div className="media-meta">
                    {type === 'movie' && item.runtime && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> {item.runtime}m
                      </span>
                    )}
                    {type === 'tv_show' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Layers size={12} /> {item.active_seasons_count || 0} temp.
                      </span>
                    )}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Globe size={12} /> {item.available_globally ? 'Global' : 'Regional'}
                    </span>
                    {Number(item.total_hours_viewed) > 0 && (
                      <span>{formatNumber(item.total_hours_viewed)} h</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="pagination-bar">
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Página {data.pagination.page} de {data.pagination.totalPages}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-pill"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} /> Anterior
              </button>
              <button
                type="button"
                className="btn-pill"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
