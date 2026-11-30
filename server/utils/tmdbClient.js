import axios from 'axios';

const cache = new Map();
const DEFAULT_TTL_MS = 10 * 60 * 1000;
let tmdbUnreachableUntil = 0;

const tmdbApi = axios.create({
  baseURL: process.env.TMDB_BASE_URL || 'https://api.tmdb.org/3',
  timeout: 8000,
});

export const isTMDBUnreachable = () => Date.now() < tmdbUnreachableUntil;

export const fetchTMDB = async (endpoint, params = {}, ttlMs = DEFAULT_TTL_MS) => {
  const apiKey = process.env.TMDB_API_KEY || '7250409e02af2183ea18864b625fb281';
  const queryParams = { api_key: apiKey, language: 'en-US', ...params };
  const cacheKey = `${endpoint}:${JSON.stringify(queryParams)}`;

  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  if (isTMDBUnreachable()) {
    throw new Error('TMDB temporarily unreachable (circuit open)');
  }

  try {
    const { data } = await tmdbApi.get(endpoint, { params: queryParams });

    if (cache.size > 400) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
    cache.set(cacheKey, { data, expiresAt: Date.now() + ttlMs });
    return data;
  } catch (error) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' || !error.response) {
      tmdbUnreachableUntil = Date.now() + 10 * 1000;
    }
    throw error;
  }
};

export const normalizeItem = (item, fallbackType = null) => {
  if (!item) return null;
  const mediaType = item.media_type || item.mediaType || fallbackType || (item.first_air_date ? 'tv' : 'movie');
  return {
    id: item.id,
    mediaType,
    title: item.title || item.name || item.original_title || item.original_name || 'Untitled',
    overview: item.overview || '',
    posterPath: item.poster_path || item.posterPath || '',
    backdropPath: item.backdrop_path || item.backdropPath || '',
    voteAverage:
      typeof (item.vote_average ?? item.voteAverage) === 'number'
        ? Number((item.vote_average ?? item.voteAverage).toFixed(1))
        : 0,
    voteCount: item.vote_count ?? item.voteCount ?? 0,
    releaseDate: item.release_date || item.first_air_date || item.releaseDate || '',
    popularity: item.popularity || 0,
    genreIds: item.genre_ids || item.genreIds || (item.genres ? item.genres.map((g) => g.id) : []),
    originalLanguage: item.original_language || item.originalLanguage || '',
    adult: Boolean(item.adult),
  };
};
