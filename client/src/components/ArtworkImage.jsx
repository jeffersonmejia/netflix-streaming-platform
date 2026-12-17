import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';

const artworkClientCache = new Map();

const FALLBACK_GRADIENTS = [
  'linear-gradient(145deg, #ff5f6d, #ffc371)',
  'linear-gradient(145deg, #4facfe, #00f2fe)',
  'linear-gradient(145deg, #a18cd1, #fbc2eb)',
  'linear-gradient(145deg, #667eea, #764ba2)',
  'linear-gradient(145deg, #ff758c, #ff7eb3)',
  'linear-gradient(145deg, #43e97b, #38f9d7)',
];

function getGradientForTitle(title = '') {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) % FALLBACK_GRADIENTS.length;
  }
  return FALLBACK_GRADIENTS[Math.abs(hash)];
}

/**
 * ArtworkImage — Resolves real associated poster photography via `/api/media/artwork`
 * and displays a smooth iOS 27 Liquid Glass skeleton shimmer until the image is
 * fetched AND fully decoded by the browser.
 */
export function ArtworkImage({ title, type = 'movie', releaseDate = '', alt, className = '' }) {
  const year = releaseDate ? String(releaseDate).slice(0, 4) : '';
  const cacheKey = `${type}:${title}:${year}`;

  const [imageUrl, setImageUrl] = useState(() =>
    artworkClientCache.has(cacheKey) ? artworkClientCache.get(cacheKey) : undefined
  );
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    setImgLoaded(false);
    setImgError(false);

    if (artworkClientCache.has(cacheKey)) {
      setImageUrl(artworkClientCache.get(cacheKey));
      return () => {
        active = false;
      };
    }

    setImageUrl(undefined);
    const params = new URLSearchParams({ title: title || '', type, year });
    apiRequest(`/api/media/artwork?${params.toString()}`)
      .then((res) => {
        const url = res?.imageUrl || null;
        artworkClientCache.set(cacheKey, url);
        if (active) setImageUrl(url);
      })
      .catch(() => {
        artworkClientCache.set(cacheKey, null);
        if (active) setImageUrl(null);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, title, type, year]);

  const isFetchingUrl = imageUrl === undefined;
  const showSkeleton = isFetchingUrl || (Boolean(imageUrl) && !imgLoaded && !imgError);

  return (
    <div className={`artwork-frame ${className}`}>
      {showSkeleton && (
        <div
          className="skeleton"
          style={{ position: 'absolute', inset: 0, zIndex: 2 }}
          aria-hidden="true"
        />
      )}

      {imageUrl && !imgError ? (
        <img
          src={imageUrl}
          alt={alt || title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`artwork-img ${imgLoaded ? 'loaded' : ''}`}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
        />
      ) : (
        !isFetchingUrl && (
          <div
            className="artwork-fallback"
            style={{ background: getGradientForTitle(title) }}
          >
            <span style={{ fontSize: '0.72rem', opacity: 0.85, textTransform: 'uppercase' }}>
              {type === 'movie' ? 'Película' : 'Serie'}
            </span>
            <span style={{ fontSize: '1.05rem', lineHeight: 1.2, marginTop: 4 }}>
              {title}
            </span>
          </div>
        )
      )}
    </div>
  );
}
