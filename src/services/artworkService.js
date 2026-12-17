/**
 * ArtworkService — Fetches and caches real associated movie/TV show posters
 * from TVmaze and Wikipedia MediaWiki (pilicense=any) with concurrency control
 * and a strictly allowlisted same-origin image proxy cache.
 */
const ALLOWED_IMAGE_HOSTS = new Set(['upload.wikimedia.org', 'static.tvmaze.com']);

class ArtworkService {
  constructor() {
    this.cache = new Map();
    this.imageCache = new Map();
    this.inFlight = new Map();
    this.maxCacheSize = 1000;
    this.maxImageCacheSize = 200;
    this.activeUpstream = 0;
    this.maxConcurrentUpstream = 4;
    this.waitQueue = [];
  }

  async withConcurrencyLimit(fn) {
    if (this.activeUpstream >= this.maxConcurrentUpstream) {
      await new Promise((resolve) => this.waitQueue.push(resolve));
    }
    this.activeUpstream += 1;
    try {
      return await fn();
    } finally {
      this.activeUpstream -= 1;
      const next = this.waitQueue.shift();
      if (next) next();
    }
  }

  setCache(map, key, value, maxSize) {
    if (map.size >= maxSize) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
    map.set(key, value);
  }

  cleanTitle(rawTitle = '') {
    return String(rawTitle)
      .replace(/:\s*(Season|Temporada|Limited Series|Part|Volume|Vol\.?)\s*\d*.*$/i, '')
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .trim();
  }

  sanitizeImageUrl(url) {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.hostname === 'upload.wikimedia.org') {
        parsed.search = '';
      }
      return parsed.toString();
    } catch {
      return url;
    }
  }

  async fetchFromTvmaze(title) {
    return this.withConcurrencyLimit(async () => {
      try {
        const res = await fetch(
          `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!res.ok) return null;
        const data = await res.json();
        return this.sanitizeImageUrl(data?.image?.original || data?.image?.medium || null);
      } catch {
        return null;
      }
    });
  }

  async fetchFromWikipedia(query) {
    return this.withConcurrencyLimit(async () => {
      try {
        const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          query
        )}&gsrlimit=3&prop=pageimages&pilicense=any&piprop=thumbnail&pithumbsize=500&format=json`;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'NetflixStreamingPlatform/1.0 (https://github.com/jeffersonmejia/netflix-streaming-platform)' },
          signal: AbortSignal.timeout(5500),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {}).sort(
          (a, b) => (a.index || 99) - (b.index || 99)
        );
        for (const page of pages) {
          if (page?.thumbnail?.source) {
            return this.sanitizeImageUrl(page.thumbnail.source);
          }
        }
        return null;
      } catch {
        return null;
      }
    });
  }

  async resolveArtwork({ title, type = 'movie', year = '' }) {
    const cleaned = this.cleanTitle(title);
    if (!cleaned) return { imageUrl: null, source: 'none' };

    const cacheKey = `${type}:${cleaned.toLowerCase()}:${year}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    if (this.inFlight.has(cacheKey)) {
      return this.inFlight.get(cacheKey);
    }

    const promise = (async () => {
      let imageUrl = null;
      let source = 'fallback';

      if (type === 'tv_show' || type === 'series') {
        imageUrl = await this.fetchFromTvmaze(cleaned);
        if (imageUrl) {
          source = 'tvmaze';
        } else {
          imageUrl = await this.fetchFromWikipedia(`${cleaned} TV series`);
          if (imageUrl) source = 'wikipedia';
        }
      } else {
        const yearPart = year ? ` ${year}` : '';
        imageUrl = await this.fetchFromWikipedia(`${cleaned}${yearPart} film`);
        if (imageUrl) {
          source = 'wikipedia';
        } else {
          imageUrl = await this.fetchFromWikipedia(`${cleaned} film`);
          if (imageUrl) {
            source = 'wikipedia';
          } else {
            imageUrl = await this.fetchFromWikipedia(`${cleaned} Netflix`);
            if (imageUrl) {
              source = 'wikipedia';
            } else {
              imageUrl = await this.fetchFromTvmaze(cleaned);
              if (imageUrl) source = 'tvmaze';
            }
          }
        }
      }

      const result = {
        imageUrl: imageUrl ? `/api/media/image?url=${encodeURIComponent(imageUrl)}` : null,
        originalUrl: imageUrl,
        source,
      };
      this.setCache(this.cache, cacheKey, result, this.maxCacheSize);
      return result;
    })();

    this.inFlight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  async fetchProxiedImage(rawUrl) {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
      return null;
    }

    const normalizedUrl = parsed.toString();
    if (this.imageCache.has(normalizedUrl)) {
      return this.imageCache.get(normalizedUrl);
    }

    return this.withConcurrencyLimit(async () => {
      if (this.imageCache.has(normalizedUrl)) {
        return this.imageCache.get(normalizedUrl);
      }
      try {
        const res = await fetch(normalizedUrl, {
          headers: {
            'User-Agent': 'NetflixStreamingPlatform/1.0 (https://github.com/jeffersonmejia/netflix-streaming-platform)',
          },
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return null;
        const contentType = res.headers.get('content-type') || 'image/jpeg';
        const arrayBuf = await res.arrayBuffer();
        const entry = {
          contentType,
          buffer: Buffer.from(arrayBuf),
        };
        this.setCache(this.imageCache, normalizedUrl, entry, this.maxImageCacheSize);
        return entry;
      } catch {
        return null;
      }
    });
  }
}

module.exports = { ArtworkService };
