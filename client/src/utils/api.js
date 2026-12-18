import axios from 'axios';
import { buildCacheKey, cachedFetch } from './cache';

export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export const getPosterUrl = (path, size = 'w500') => {
  if (!path) return 'https://via.placeholder.com/500x750/1f1f1f/666666?text=No+Poster';
  if (path.startsWith('http')) return path;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
};

export const getBackdropUrl = (path, size = 'original') => {
  if (!path) return 'https://via.placeholder.com/1280x720/1a1a1a/555555?text=StreamFlix';
  if (path.startsWith('http')) return path;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
};

const rawApiOrigin = (import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

export const API_ORIGIN = rawApiOrigin;

export const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const normalizedPath = url.startsWith('/') ? url : `/${url}`;
  return API_ORIGIN ? `${API_ORIGIN}${normalizedPath}` : normalizedPath;
};

const api = axios.create({
  baseURL: API_ORIGIN ? `${API_ORIGIN}/api` : '/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('streamflix_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onBlockedHandler = null;
export const setBlockedCallback = (cb) => {
  onBlockedHandler = cb;
};

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    if (status === 403 && code === 'USER_BLOCKED' && onBlockedHandler) {
      onBlockedHandler(error.response.data.reason || error.response.data.message);
    }
    return Promise.reject(error);
  }
);

const getCachePolicy = (url, config = {}) => {
  if (config?.cache === false) return null;
  const cleanUrl = String(url || '');
  if (/^\/(tmdb|anilist)\//i.test(cleanUrl)) {
    return { ttlMs: 15 * 60 * 1000, persist: true };
  }
  if (/^\/stream\/servers\b/i.test(cleanUrl)) {
    return { ttlMs: 5 * 60 * 1000, persist: false };
  }
  return null;
};

const rawGet = api.get.bind(api);
api.get = async (url, config = {}) => {
  const policy = getCachePolicy(url, config);
  if (!policy) {
    return rawGet(url, config);
  }

  const cacheKey = buildCacheKey(`api:${url}`, config?.params || {});
  const data = await cachedFetch(
    cacheKey,
    async () => {
      const response = await rawGet(url, config);
      return response.data;
    },
    {
      ttlMs: policy.ttlMs,
      persist: policy.persist,
      shouldCache: (payload) => {
        if (!payload || payload.fallback === true || payload.source === 'fallback') return false;
        if (Array.isArray(payload.servers) && payload.servers.length === 0) return false;
        return true;
      },
    }
  );
  return { data, status: 200, cached: true };
};

export default api;
