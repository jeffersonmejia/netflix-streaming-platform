import React from 'react';
import { Flame, Play, TrendingUp } from 'lucide-react';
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
          <Flame size={13} />
          #1 EN TENDENCIA • {hero.duration === 'WEEKLY' ? 'SEMANAL' : 'SEMESTRAL'}
        </span>

        <h1 className="hero-title">{hero.title}</h1>

        <p className="hero-subtitle">
          {hero.season_title
            ? `${hero.season_title} • Serie líder en horas vistas dentro del ranking global de view_summary.`
            : 'Película destacada #1 en reproducciones globales del catálogo oficial de NetflixDB.'}
        </p>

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
            <small>Semanas Top 10</small>
            <strong>{hero.cumulative_weeks_in_top10 ?? '—'}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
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
            Ver detalle completo
          </button>
          <button type="button" className="btn-pill" onClick={onExploreStats}>
            <TrendingUp size={15} />
            Explorar Top 10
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
