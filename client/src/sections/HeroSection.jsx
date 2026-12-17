import React from 'react';
import { Play, TrendingUp } from 'lucide-react';
import { formatNumber } from '../services/api';
import { HeroSkeleton } from '../components/Skeletons';
import { ArtworkImage } from '../components/ArtworkImage';

export function HeroSection({ hero, loading, onOpenDetail, onExploreStats }) {
  if (loading) return <HeroSkeleton />;
  if (!hero) return null;

  const mediaType = hero.content_type === 'movie' ? 'movie' : 'tv_show';

  return (
    <section className="hero-card glass-strong">
      <div className="hero-content">
        <span className="badge-pill badge-admin">
          #1 {hero.duration === 'WEEKLY' ? 'esta semana' : 'del semestre'}
        </span>

        <h1 className="hero-title">{hero.title}</h1>

        {(hero.season_title || hero.original_title) && (
          <p className="hero-subtitle">
            {hero.season_title || hero.original_title}
          </p>
        )}

        <div className="hero-metrics">
          <div className="hero-metric">
            <small>Horas vistas</small>
            <strong>{formatNumber(hero.hours_viewed)}</strong>
          </div>
          <div className="hero-metric">
            <small>Reproducciones</small>
            <strong>{formatNumber(hero.views)}</strong>
          </div>
          <div className="hero-metric">
            <small>Semanas en Top 10</small>
            <strong>{hero.cumulative_weeks_in_top10 ?? '—'}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn-pill btn-primary"
            onClick={() =>
              onOpenDetail({
                type: mediaType,
                id: hero.entity_id,
                title: hero.title,
                releaseDate: hero.release_date,
              })
            }
          >
            <Play size={15} />
            Ver detalle
          </button>
          <button type="button" className="btn-pill" onClick={onExploreStats}>
            <TrendingUp size={15} />
            Top 10
          </button>
        </div>
      </div>

      <div
        className="hero-poster-wrap"
        style={{ cursor: 'pointer' }}
        onClick={() =>
          onOpenDetail({
            type: mediaType,
            id: hero.entity_id,
            title: hero.title,
            releaseDate: hero.release_date,
          })
        }
      >
        <ArtworkImage
          title={hero.title}
          type={mediaType}
          releaseDate={hero.release_date}
          alt={hero.title}
        />
      </div>
    </section>
  );
}
