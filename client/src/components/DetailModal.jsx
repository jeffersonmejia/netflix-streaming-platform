import React, { useEffect, useState } from 'react';
import { X, Calendar, Clock, Globe, Layers } from 'lucide-react';
import { apiRequest, formatNumber } from '../services/api';
import { TableSkeleton } from './Skeletons';

export function DetailModal({ selection, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!selection) return;
    let active = true;
    setLoading(true);
    setError(null);

    const endpoint =
      selection.type === 'movie'
        ? `/api/movies/${selection.id}`
        : `/api/tv-shows/${selection.id}`;

    apiRequest(endpoint)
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
  }, [selection]);

  if (!selection) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel glass-strong" onClick={(e) => e.stopPropagation()}>
        <div className="section-header" style={{ marginBottom: 16 }}>
          <div>
            <span className="badge-pill">
              {selection.type === 'movie' ? 'PELÍCULA' : 'SERIE'}
            </span>
            <h2 style={{ marginTop: 10 }}>{data?.title || selection.title}</h2>
            {data?.original_title && (
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Título original: {data.original_title}
              </p>
            )}
          </div>
          <button type="button" className="btn-pill" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        {loading && <TableSkeleton rows={4} />}
        {error && <div className="status-banner error">{error}</div>}

        {!loading && data && (
          <>
            <div className="media-meta" style={{ marginBottom: 22 }}>
              <span className="badge-pill">
                <Calendar size={13} />
                {data.release_date ? String(data.release_date).slice(0, 10) : 'Sin fecha'}
              </span>
              {data.runtime && (
                <span className="badge-pill">
                  <Clock size={13} />
                  {data.runtime} min
                </span>
              )}
              <span className="badge-pill">
                <Globe size={13} />
                {data.available_globally ? 'Disponible globalmente' : 'Regional'}
              </span>
              {data.locale && <span className="badge-pill">Idioma: {data.locale}</span>}
            </div>

            {selection.type === 'tv_show' && (
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Layers size={16} />
                  Temporadas activas ({data.seasons?.length || 0})
                </h3>
                {data.seasons?.length ? (
                  <div className="table-wrap">
                    <table className="glass-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Título</th>
                          <th>Estreno</th>
                          <th>Duración</th>
                          <th>Horas vistas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.seasons.map((s) => (
                          <tr key={s.id}>
                            <td>{s.season_number ?? '—'}</td>
                            <td>{s.title}</td>
                            <td>{s.release_date ? String(s.release_date).slice(0, 10) : '—'}</td>
                            <td>{s.runtime ? `${s.runtime} min` : '—'}</td>
                            <td>{formatNumber(s.total_hours_viewed)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p style={{ color: 'var(--text-secondary)' }}>Sin temporadas activas registradas.</p>
                )}
              </div>
            )}

            {selection.type === 'movie' && data.view_summaries?.length > 0 && (
              <div>
                <h3 style={{ marginBottom: 12 }}>Historial en View Summary</h3>
                <div className="table-wrap">
                  <table className="glass-table">
                    <thead>
                      <tr>
                        <th>Periodo</th>
                        <th>Inicio</th>
                        <th>Horas vistas</th>
                        <th>Views</th>
                        <th>Semanas Top 10</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.view_summaries.map((v) => (
                        <tr key={v.id}>
                          <td>{v.duration}</td>
                          <td>{String(v.start_date).slice(0, 10)}</td>
                          <td>{formatNumber(v.hours_viewed)}</td>
                          <td>{formatNumber(v.views)}</td>
                          <td>{v.cumulative_weeks_in_top10 ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
