import axios from 'axios';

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

export const getStreamEmbedUrl = (mediaType, playerId, season = 1, episode = 1, subtitleInfoUrl = '') => {
  if (mediaType === 'anime') {
    return `https://animeembed.com/embed/ani/${playerId}/${episode || 1}`;
  }

  const safeType = mediaType === 'tv' ? 'tv' : 'movie';
  const baseUrl =
    safeType === 'tv'
      ? `https://vidsrc.mov/embed/tv/${playerId}/${season}/${episode}`
      : `https://vidsrc.mov/embed/movie/${playerId}`;

  if (subtitleInfoUrl && subtitleInfoUrl.trim()) {
    return `${baseUrl}?sub.info=${encodeURIComponent(subtitleInfoUrl.trim())}`;
  }
  return baseUrl;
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

export default api;
