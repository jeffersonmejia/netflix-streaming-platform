import React from 'react';
import { Trophy, Clock, Eye, Film } from 'lucide-react';
import { formatNumber } from '../services/api';
import { KpiSkeleton, TableSkeleton } from '../components/Skeletons';
import { ArtworkImage } from '../components/ArtworkImage';
import { useReveal } from '../hooks/useReveal';

export function StatsSection({
  duration,
  onDurationChange,
  summary,
  topList,
  loading,
  onOpenDetail,
}) {
  const reveal = useReveal();

  return (
    <section ref={reveal.ref} className={`section-box glass-surface ${reveal.className}`}>
      <div className="section-header">
        <div>
          <h2>Estadísticas y Top 10 Global</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Métricas consolidadas desde <code>view_summary</code> por periodo oficial.
          </p>
        </div>

        <div className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${duration === 'WEEKLY' ? 'active' : ''}`}
            onClick={() => onDurationChange('WEEKLY')}
          >
            WEEKLY
          </button>
          <button
            type="button"
            className={`nav-tab ${duration === 'SEMI_ANNUALLY' ? 'active' : ''}`}
            onClick={() => onDurationChange('SEMI_ANNUALLY')}
          >
            SEMI_ANNUALLY
          </button>
        </div>
      </div>

      {loading ? (
        <>
          <KpiSkeleton />
          <TableSkeleton rows={6} />
        </>
      ) : (
        <>
          {summary && (
            <div className="kpi-grid">
              <div className="kpi-card glass-surface">
                <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} /> Horas vistas ({duration})
                </div>
                <div className="kpi-value">{formatNumber(summary.total_hours_viewed)}</div>
              </div>
              <div className="kpi-card glass-surface">
                <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Eye size={14} /> Reproducciones totales
                </div>
                <div className="kpi-value">{formatNumber(summary.total_views)}</div>
              </div>
              <div className="kpi-card glass-surface">
                <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Film size={14} /> Películas / Series activas
                </div>
                <div className="kpi-value">
                  {formatNumber(summary.total_movies)} / {formatNumber(summary.total_tv_shows)}
                </div>
              </div>
              <div className="kpi-card glass-surface">
                <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Trophy size={14} /> Máx. semanas en Top 10
                </div>
                <div className="kpi-value">{summary.max_weeks_in_top10}</div>
              </div>
            </div>
          )}

          <div className="table-wrap">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Título</th>
                  <th>Tipo</th>
                  <th>Horas vistas</th>
                  <th>Views</th>
                  <th>Semanas Top 10</th>
                </tr>
              </thead>
              <tbody>
                {(topList || []).map((item, idx) => {
                  const mediaType = item.content_type === 'movie' ? 'movie' : 'tv_show';
                  return (
                    <tr
                      key={`${item.summary_id}-${idx}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        onOpenDetail({
                          type: mediaType,
                          id: item.entity_id,
                          title: item.title,
                          releaseDate: item.release_date,
                        })
                      }
                    >
                      <td>
                        <strong>#{idx + 1}</strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div className="artwork-thumb">
                            <ArtworkImage
                              title={item.title}
                              type={mediaType}
                              releaseDate={item.release_date}
                              alt={item.title}
                            />
                          </div>
                          <div>
                            <strong>{item.title}</strong>
                            {item.season_title && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                {item.season_title}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="badge-pill">
                          {item.content_type === 'movie' ? 'Película' : 'Serie'}
                        </span>
                      </td>
                      <td>{formatNumber(item.hours_viewed)}</td>
                      <td>{formatNumber(item.views)}</td>
                      <td>{item.cumulative_weeks_in_top10 ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
