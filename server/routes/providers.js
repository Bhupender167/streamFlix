import express from 'express';
import axios from 'axios';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { fetchTMDB } from '../utils/tmdbClient.js';

const router = express.Router();
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.join(__dirname, '..', 'cb-providers', 'manifest.json');

const EXTRA_PROVIDER_LANGS = {
  animesalt: ['ja', 'en', 'hi'],
  animeworld: ['hi', 'ta', 'te', 'en', 'ja'],
  desiflix: ['hi', 'en'],
  castle: ['hi', 'en'],
  hdhub4u: ['hi', 'en'],
  vegamovies: ['hi', 'en'],
  '4khdhub': ['hi', 'en'],
  moviesmod: ['hi', 'en'],
  moviebox: ['hi', 'en'],
  netmirror: ['hi', 'en'],
};

const loadManifest = () => {
  try {
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return (parsed.providers || [])
      .filter((p) => p.enabled && p.id !== 'torrentio')
      .map((p) => {
        const mergedLangs = Array.from(
          new Set([...(p.contentLanguage || ['en']), ...(EXTRA_PROVIDER_LANGS[p.id] || [])])
        );
        return { ...p, contentLanguage: mergedLangs };
      });
  } catch (err) {
    console.error('[Providers] Failed to load manifest.json:', err.message);
    return [];
  }
};

const PROVIDERS = loadManifest();
const moduleCache = new Map();
const extractionCache = new Map();
const streamRegistry = new Map();
const subRegistry = new Map();

const EXTRACTION_TTL_MS = 5 * 60 * 1000;
const STREAM_TTL_MS = 4 * 60 * 60 * 1000;

const LANG_METADATA = {
  all: { code: 'all', label: 'All Languages' },
  en: { code: 'en', label: 'English' },
  hi: { code: 'hi', label: 'Hindi' },
  ja: { code: 'ja', label: 'Japanese' },
  ta: { code: 'ta', label: 'Tamil' },
  te: { code: 'te', label: 'Telugu' },
  ml: { code: 'ml', label: 'Malayalam' },
  kn: { code: 'kn', label: 'Kannada' },
  bn: { code: 'bn', label: 'Bengali' },
  mr: { code: 'mr', label: 'Marathi' },
  pa: { code: 'pa', label: 'Punjabi' },
  fr: { code: 'fr', label: 'French' },
};

const LANG_PATTERNS = [
  { code: 'hi', label: 'Hindi', re: /\b(?:hindi|hin|hi)\b|🇮🇳/i },
  { code: 'en', label: 'English', re: /\b(?:english|eng)\b|🇬🇧|🇺🇸/i },
  { code: 'ja', label: 'Japanese', re: /\b(?:japanese|jap|jpn|subbed|sub)\b|🇯🇵/i },
  { code: 'ta', label: 'Tamil', re: /\b(?:tamil|tam)\b/i },
  { code: 'te', label: 'Telugu', re: /\b(?:telugu|tel)\b/i },
  { code: 'ml', label: 'Malayalam', re: /\b(?:malayalam|mal)\b/i },
  { code: 'kn', label: 'Kannada', re: /\b(?:kannada|kan)\b/i },
  { code: 'bn', label: 'Bengali', re: /\b(?:bengali|ben)\b/i },
  { code: 'mr', label: 'Marathi', re: /\b(?:marathi|mar)\b/i },
  { code: 'pa', label: 'Punjabi', re: /\b(?:punjabi|pun)\b/i },
  { code: 'fr', label: 'French', re: /\b(?:french|vf|vostfr|fre)\b|🇫🇷/i },
];

const getProviderModule = (providerMeta) => {
  if (moduleCache.has(providerMeta.id)) {
    return moduleCache.get(providerMeta.id);
  }
  const fullPath = path.join(__dirname, '..', 'cb-providers', providerMeta.filename);
  const mod = require(fullPath);
  moduleCache.set(providerMeta.id, mod);
  return mod;
};

const detectLanguages = (stream, providerMeta) => {
  const haystack = `${stream.name || ''} ${stream.title || ''} ${stream.language || ''}`;
  const codes = [];
  const labels = [];

  for (const p of LANG_PATTERNS) {
    if (p.re.test(haystack)) {
      codes.push(p.code);
      labels.push(p.label);
    }
  }

  if (/\b(?:dual\s*audio|multi\s*audio)\b/i.test(haystack)) {
    for (const c of providerMeta.contentLanguage || []) {
      if (!codes.includes(c)) {
        codes.push(c);
        labels.push(LANG_METADATA[c]?.label || c.toUpperCase());
      }
    }
  }

  if (codes.length === 0) {
    const fallbackCodes = providerMeta.contentLanguage?.length ? [providerMeta.contentLanguage[0]] : ['en'];
    for (const c of fallbackCodes) {
      codes.push(c);
      labels.push(LANG_METADATA[c]?.label || c.toUpperCase());
    }
  }

  return {
    langCodes: codes,
    languageLabel: labels.join(' / '),
  };
};

const PROVIDER_BRAND_RE =
  /\b(?:4khdhub|hdhub4u|vegamovies|castle|netmirror|moviebox|moviesmod|desiflix|vidrock|dahmermovies(?:-tv)?|movix(?:\s*vf)?|einthusan|animesalt|animeworld|anizone|anizen|kurage|reanime|anikage|toonstream|puretoons|topcartoons|chole(?:\s*bhature)?|abyss\s*fast|cloud\s*player)\b/gi;

const sanitizeStreamTitle = (rawTitle, quality, languageLabel, size) => {
  const cleaned = String(rawTitle || '')
    .replace(/\n+/g, ' • ')
    .replace(PROVIDER_BRAND_RE, '')
    .replace(/\[\s*\]/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s*[•|/-]\s*(?=[•|/-]|$)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[•|\-/\s]+|[•|\-/\s]+$/g, '')
    .trim();

  if (cleaned) return cleaned;
  return [quality || 'HD', languageLabel || 'Multi', size || ''].filter(Boolean).join(' • ');
};

const registerStream = (stream, providerMeta, serverIndex = 1) => {
  const streamId = crypto.randomUUID();
  const headers =
    stream.headers ||
    stream.behaviorHints?.proxyHeaders?.request || {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
    };

  const urlStr = String(stream.url || '');
  const format =
    stream.type === 'm3u8' || /\.m3u8(\?|$)/i.test(urlStr)
      ? 'm3u8'
      : /\.mkv(\?|$)/i.test(urlStr)
      ? 'mkv'
      : 'mp4';

  streamRegistry.set(streamId, {
    url: urlStr,
    headers,
    format,
    createdAt: Date.now(),
  });

  if (streamRegistry.size > 1500) {
    const cutoff = Date.now() - STREAM_TTL_MS;
    for (const [k, v] of streamRegistry.entries()) {
      if (v.createdAt < cutoff) streamRegistry.delete(k);
    }
  }

  const subtitles = [];
  if (Array.isArray(stream.subtitles)) {
    for (const sub of stream.subtitles) {
      if (sub?.url && /^https?:\/\//i.test(sub.url)) {
        const subId = crypto.randomUUID();
        subRegistry.set(subId, { url: sub.url, headers, createdAt: Date.now() });
        subtitles.push({
          label: sub.lang || sub.label || 'Subtitles',
          url: `/api/providers/sub/${subId}`,
        });
      }
    }
  }

  const { langCodes, languageLabel } = detectLanguages(stream, providerMeta);
  const cleanTitle = sanitizeStreamTitle(
    stream.title || stream.name,
    stream.quality,
    languageLabel,
    stream.size
  );

  return {
    streamId,
    playUrl: `/api/providers/play/${streamId}`,
    serverName: `Server ${serverIndex}`,
    title: cleanTitle,
    quality: stream.quality || 'HD',
    size: stream.size || '',
    language: languageLabel,
    langCodes,
    format,
    subtitles,
  };
};

const resolveTmdbTarget = async (mediaType, id, title = '') => {
  if (mediaType === 'movie' || mediaType === 'tv') {
    return { tmdbId: String(id), type: mediaType };
  }
  if (!title.trim()) {
    return { tmdbId: String(id), type: 'tv' };
  }
  try {
    const data = await fetchTMDB('/search/multi', { query: title.trim(), include_adult: false });
    const match = (data.results || []).find(
      (r) => r.media_type === 'tv' || r.media_type === 'movie'
    );
    if (match?.id) {
      return { tmdbId: String(match.id), type: match.media_type };
    }
  } catch {
    // ignore
  }
  return { tmdbId: String(id), type: 'tv' };
};

const verifyStreamHasMedia = async (stream, providerMeta) => {
  const url = String(stream?.url || '');
  if (!/^https?:\/\//i.test(url)) return false;

  const headers =
    stream.headers ||
    stream.behaviorHints?.proxyHeaders?.request || {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
    };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await axios.get(url, {
      headers: { ...headers, Range: 'bytes=0-2047' },
      responseType: 'arraybuffer',
      timeout: 4000,
      maxRedirects: 5,
      signal: controller.signal,
      validateStatus: (s) => s >= 200 && s < 400,
    });

    const contentType = String(res.headers['content-type'] || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      return false;
    }

    const buf = Buffer.from(res.data || '');
    if (buf.length === 0) return false;

    const headText = buf.slice(0, 256).toString('utf8').trimStart();
    if (/^<!doctype\s+html|^<html/i.test(headText)) {
      return false;
    }

    const isM3u8 =
      stream.type === 'm3u8' ||
      /\.m3u8(\?|$)/i.test(url) ||
      contentType.includes('mpegurl');

    if (isM3u8) {
      return headText.includes('#EXTM3U');
    }

    // For direct video files, reject tiny error payloads when Content-Range/Length is small
    const contentRange = String(res.headers['content-range'] || '');
    const totalFromRange = contentRange.match(/\/(\d+)/);
    const totalBytes = totalFromRange
      ? Number(totalFromRange[1])
      : Number(res.headers['content-length'] || 0);

    if (totalBytes > 0 && totalBytes < 50000) {
      return false;
    }

    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

const runProviderWithTimeout = async (providerMeta, tmdbId, type, season, episode, timeoutMs = 9500) => {
  const cacheKey = `${providerMeta.id}:${type}:${tmdbId}:${season || ''}:${episode || ''}`;
  const cached = extractionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.streams;
  }

  const mod = getProviderModule(providerMeta);
  if (typeof mod?.getStreams !== 'function') return [];

  const timeoutPromise = new Promise((resolve) =>
    setTimeout(() => resolve([]), timeoutMs)
  );

  try {
    const raw = await Promise.race([
      mod.getStreams(
        String(tmdbId),
        type,
        type === 'tv' ? Number(season) || 1 : null,
        type === 'tv' ? Number(episode) || 1 : null
      ),
      timeoutPromise,
    ]);

    const candidates = (Array.isArray(raw) ? raw : []).filter(
      (s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
    );

    // Probe candidate URLs in parallel and keep ONLY links with verified playable media
    const checks = await Promise.all(
      candidates.slice(0, 12).map(async (s) => ((await verifyStreamHasMedia(s, providerMeta)) ? s : null))
    );
    const valid = checks.filter(Boolean);

    extractionCache.set(cacheKey, { streams: valid, expiresAt: Date.now() + EXTRACTION_TTL_MS });
    return valid;
  } catch (err) {
    console.warn(`[Providers] ${providerMeta.id} failed:`, err.message);
    return [];
  }
};

// GET /api/providers - List available servers & languages
router.get('/', (req, res) => {
  const langSet = new Set(['all']);
  PROVIDERS.forEach((p) => (p.contentLanguage || []).forEach((c) => langSet.add(c)));
  const languages = Array.from(langSet)
    .map((code) => LANG_METADATA[code] || { code, label: code.toUpperCase() });

  res.json({
    providers: PROVIDERS.map((p, idx) => ({
      id: p.id,
      name: `Server ${idx + 1}`,
      supportedTypes: p.supportedTypes,
      contentLanguage: p.contentLanguage || ['en'],
      formats: p.formats || ['mp4', 'm3u8'],
    })),
    languages,
  });
});

// GET /api/providers/streams
router.get('/streams', async (req, res) => {
  try {
    const {
      mediaType = 'movie',
      id,
      season = '1',
      episode = '1',
      lang = 'all',
      providerId = 'all',
      title = '',
    } = req.query;

    if (!id) {
      return res.status(400).json({ message: 'id is required.' });
    }

    const { tmdbId, type } = await resolveTmdbTarget(mediaType, id, title);

    let matchingProviders = PROVIDERS.filter((p) => {
      if (mediaType === 'anime') {
        return p.supportedTypes.includes('anime') || (p.supportedTypes.includes('tv') && (p.id === 'toonstream' || p.id === 'puretoons' || p.id === 'anikage' || p.id === 'topcartoons'));
      }
      return p.supportedTypes.includes(mediaType);
    });

    if (providerId && providerId !== 'all') {
      matchingProviders = matchingProviders.filter((p) => p.id === providerId);
    } else if (lang && lang !== 'all') {
      matchingProviders = matchingProviders.filter((p) =>
        (p.contentLanguage || []).includes(lang)
      );
    }

    // Cap parallel provider fan-out to top 8 matching providers so response stays fast
    const targetProviders = matchingProviders.slice(0, 8);

    const results = await Promise.all(
      targetProviders.map(async (p, idx) => {
        const rawStreams = await runProviderWithTimeout(
          p,
          tmdbId,
          mediaType === 'anime' ? type : mediaType,
          season,
          episode
        );
        return rawStreams.map((s) => registerStream(s, p, idx + 1));
      })
    );

    let allStreams = results.flat();
    if (lang && lang !== 'all') {
      allStreams = allStreams.filter((s) => s.langCodes.includes(lang));
    }

    // Re-number sequentially per unique server in the displayed result set (Server 1, Server 2, ...)
    const serverNumberMap = new Map();
    let nextServerNum = 1;
    allStreams = allStreams.map((s) => {
      if (!serverNumberMap.has(s.serverName)) {
        serverNumberMap.set(s.serverName, `Server ${nextServerNum++}`);
      }
      return {
        ...s,
        serverName: serverNumberMap.get(s.serverName),
      };
    });

    res.json({
      streams: allStreams,
    });
  } catch (error) {
    console.error('[Providers] Stream extraction error:', error.message);
    res.status(500).json({ message: 'Failed to load provider streams.', streams: [] });
  }
});

const rewriteM3u8 = (playlistText, baseUrl, streamId) => {
  return playlistText
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      // Rewrite URI="..." inside tags like #EXT-X-KEY or #EXT-X-MEDIA
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri) => {
          try {
            const abs = new URL(uri, baseUrl).href;
            return `URI="/api/providers/segment?sid=${encodeURIComponent(streamId)}&u=${encodeURIComponent(abs)}"`;
          } catch {
            return `URI="${uri}"`;
          }
        });
      }

      try {
        const abs = new URL(trimmed, baseUrl).href;
        return `/api/providers/segment?sid=${encodeURIComponent(streamId)}&u=${encodeURIComponent(abs)}`;
      } catch {
        return line;
      }
    })
    .join('\n');
};

const handleStreamProxy = async (targetUrl, headers, streamId, req, res) => {
  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const reqHeaders = { ...headers };
    if (req.headers.range) {
      reqHeaders.Range = req.headers.range;
    }

    const upstream = await axios.get(targetUrl, {
      headers: reqHeaders,
      responseType: 'stream',
      timeout: 20000,
      maxRedirects: 5,
      signal: controller.signal,
      validateStatus: (s) => s >= 200 && s < 400,
    });

    const contentType = String(upstream.headers['content-type'] || '').toLowerCase();
    const isPlaylist =
      contentType.includes('mpegurl') || /\.m3u8(\?|$)/i.test(targetUrl);

    if (isPlaylist) {
      const chunks = [];
      for await (const chunk of upstream.data) {
        chunks.push(chunk);
      }
      const text = Buffer.concat(chunks).toString('utf8');
      const finalUrl = upstream.request?.res?.responseUrl || targetUrl;
      const rewritten = rewriteM3u8(text, finalUrl, streamId);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-cache');
      return res.send(rewritten);
    }

    res.status(upstream.status);
    if (upstream.headers['content-type']) {
      res.setHeader('Content-Type', upstream.headers['content-type']);
    }
    if (upstream.headers['content-length']) {
      res.setHeader('Content-Length', upstream.headers['content-length']);
    }
    if (upstream.headers['content-range']) {
      res.setHeader('Content-Range', upstream.headers['content-range']);
    }
    if (upstream.headers['accept-ranges']) {
      res.setHeader('Accept-Ranges', upstream.headers['accept-ranges']);
    } else {
      res.setHeader('Accept-Ranges', 'bytes');
    }

    upstream.data.on('error', () => {
      if (!res.headersSent) res.status(502).end();
    });
    upstream.data.pipe(res);
  } catch (error) {
    if (!controller.signal.aborted && !res.headersSent) {
      res.status(502).json({ message: 'Upstream stream unavailable.' });
    }
  }
};

// GET /api/providers/play/:streamId
router.get('/play/:streamId', async (req, res) => {
  const entry = streamRegistry.get(req.params.streamId);
  if (!entry) {
    return res.status(404).json({ message: 'Stream session expired.' });
  }
  await handleStreamProxy(entry.url, entry.headers, req.params.streamId, req, res);
});

// GET /api/providers/segment?sid=...&u=...
router.get('/segment', async (req, res) => {
  const { sid, u } = req.query;
  const entry = streamRegistry.get(sid);
  if (!entry || !u) {
    return res.status(404).end();
  }
  await handleStreamProxy(String(u), entry.headers, sid, req, res);
});

// GET /api/providers/sub/:subId
router.get('/sub/:subId', async (req, res) => {
  const entry = subRegistry.get(req.params.subId);
  if (!entry) return res.status(404).end();
  try {
    const upstream = await axios.get(entry.url, {
      headers: entry.headers,
      responseType: 'text',
      timeout: 10000,
    });
    let text = String(upstream.data || '');
    if (!text.trimStart().startsWith('WEBVTT')) {
      text =
        'WEBVTT\n\n' +
        text
          .replace(/\r+/g, '')
          .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    }
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.send(text);
  } catch {
    res.status(502).end();
  }
});

export default router;
