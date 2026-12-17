/**
 * ArtworkService — Fetches and caches real associated movie/TV show posters
 * from TVmaze and Wikipedia MediaWiki (pilicense=any) with zero API keys required.
 */
class ArtworkService {
  constructor() {
    this.cache = new Map();
    this.maxCacheSize = 1000;
  }

  setCache(key, value) {
    if (this.cache.size >= this.maxCacheSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  cleanTitle(rawTitle = '') {
    return String(rawTitle)
      .replace(/:\s*(Season|Temporada|Limited Series|Part|Volume|Vol\.?)\s*\d*.*$/i, '')
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .trim();
  }

  async fetchFromTvmaze(title) {
    try {
      const res = await fetch(
        `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`,
        { signal: AbortSignal.timeout(4000) }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.image?.original || data?.image?.medium || null;
    } catch {
      return null;
    }
  }

  async fetchFromWikipedia(query) {
    try {
      const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        query
      )}&gsrlimit=3&prop=pageimages&pilicense=any&piprop=thumbnail&pithumbsize=640&format=json`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'NetflixStreamingPlatform/1.0 (ESPE Academic Project)' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}).sort(
        (a, b) => (a.index || 99) - (b.index || 99)
      );
      for (const page of pages) {
        if (page?.thumbnail?.source) {
          return page.thumbnail.source;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async resolveArtwork({ title, type = 'movie', year = '' }) {
    const cleaned = this.cleanTitle(title);
    if (!cleaned) return { imageUrl: null, source: 'none' };

    const cacheKey = `${type}:${cleaned.toLowerCase()}:${year}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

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
        imageUrl = await this.fetchFromWikipedia(`${cleaned} Netflix`);
        if (imageUrl) {
          source = 'wikipedia';
        } else {
          imageUrl = await this.fetchFromTvmaze(cleaned);
          if (imageUrl) source = 'tvmaze';
        }
      }
    }

    const result = { imageUrl, source };
    this.setCache(cacheKey, result);
    return result;
  }
}

module.exports = { ArtworkService };
