import axios from 'axios';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import { Impit } from 'impit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HUBS_INDEX_PATH = path.join(__dirname, 'raretoonsHubs.json');

const SITE = (process.env.RARETOONS_SITE_URL || 'https://www.rareanimes.foo').replace(/\/+$/, '');
const ARGON_REFERER = 'https://argon.razorshell.space/';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let chromeClient = null;
try {
  chromeClient = new Impit({ browser: 'chrome', timeout: 8500 });
} catch {
  chromeClient = null;
}

const chromeFetch = async (url, options = {}) => {
  if (chromeClient) {
    const cleanHeaders = { ...(options.headers || {}) };
    delete cleanHeaders['User-Agent'];
    return chromeClient.fetch(url, { ...options, headers: cleanHeaders });
  }
  return fetch(url, {
    ...options,
    signal: options.signal || AbortSignal.timeout(8500),
  });
};

let STATIC_HUBS = [];
try {
  if (fs.existsSync(HUBS_INDEX_PATH)) {
    STATIC_HUBS = JSON.parse(fs.readFileSync(HUBS_INDEX_PATH, 'utf8'));
  }
} catch {
  STATIC_HUBS = [];
}

const TOKEN_KEY = crypto
  .createHash('sha256')
  .update(process.env.JWT_SECRET || 'streamflix_hls_token_secret_2026')
  .digest();

const HLS_TTL_MS = 25 * 60 * 1000;
const SEARCH_TTL_MS = 30 * 60 * 1000;
const HUB_TTL_MS = 15 * 60 * 1000;
const META_TTL_MS = 6 * 60 * 60 * 1000;

const searchCache = new Map();
const hubCache = new Map();
const hlsCache = new Map();
const anilistMetaCache = new Map();

const SYMBOLS = ['`', '%', '-', '+', '*', '$', '!', '_', '^', '='];

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'vs', 'no', 'part', 'movie',
  'season', 'episode', 'episodes', 'hindi', 'dubbed', 'subbed',
  'download', 'watch', 'online', 'full', 'hd', 'tv', 'crunchyroll',
]);

const KNOWN_LANGS = [
  'Hindi Sub', 'Hindi', 'Tamil', 'Telugu', 'Bengali',
  'Malayalam', 'Urdu', 'English', 'Japanese', 'Anime Times',
];

const LANG_PRIORITY = {
  Hindi: 0,
  Tamil: 1,
  Telugu: 2,
  Bengali: 3,
  Malayalam: 4,
  Urdu: 5,
  English: 6,
  Japanese: 7,
  'Hindi Sub': 8,
  'Anime Times': 9,
};

const CONTENT_TYPES = {
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.mp4': 'video/mp4',
  '.m4s': 'video/mp4',
  '.vtt': 'text/vtt',
  '.key': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

const pruneMap = (map, maxSize = 600) => {
  if (map.size <= maxSize) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (v.expiresAt <= now) map.delete(k);
  }
  while (map.size > maxSize) {
    const first = map.keys().next().value;
    map.delete(first);
  }
};

export const sealHlsTarget = (url, ttlMs = 6 * 60 * 60 * 1000) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TOKEN_KEY, iv);
  const payload = JSON.stringify({ url, exp: Date.now() + ttlMs });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
};

export const unsealHlsTarget = (token) => {
  try {
    const raw = Buffer.from(String(token || ''), 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', TOKEN_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    if (!parsed?.url || !/^https?:\/\//i.test(parsed.url)) return null;
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed.url;
  } catch {
    return null;
  }
};

const juicyDecode = (blob) => {
  const saltChars = blob.slice(-3).split('');
  const salt = Number(saltChars.map((c) => c.charCodeAt(0) - 100).join(''));
  const body = blob
    .slice(0, -3)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const decodedBytes = Buffer.from(body, 'base64').toString('latin1');
  let digits = '';
  for (const ch of decodedBytes) {
    const idx = SYMBOLS.indexOf(ch);
    digits += idx >= 0 ? String(idx) : '0';
  }
  let out = '';
  for (let i = 0; i + 4 <= digits.length; i += 4) {
    out += String.fromCharCode((Number(digits.slice(i, i + 4)) % 1000) - salt);
  }
  return out;
};

const stripTags = (str = '') =>
  String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tokenize = (text = '') => {
  const clean = stripTags(text)
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase();
  const tokens = new Set();
  for (const w of clean.match(/[a-z0-9]+/g) || []) {
    if (w.length > 1 && !STOP_WORDS.has(w)) {
      tokens.add(w);
    }
  }
  return tokens;
};

const extractSeasonNumber = (title = '') => {
  const m =
    title.match(/\bseason\s*0*(\d{1,2})\b/i) ||
    title.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i) ||
    title.match(/\bs0*(\d{1,2})\b/i);
  return m ? Number(m[1]) : null;
};

const normalizeLangLabel = (raw = '') => {
  const cleaned = stripTags(raw).replace(/\s*(?:uncut|censored|dub)\s*$/i, '').trim();
  if (!cleaned || /^(default|watchmultiquality|watchmultquality)$/i.test(cleaned)) {
    return 'Hindi';
  }
  if (/^hindi\s*sub$/i.test(cleaned)) return 'Hindi Sub';
  const found = KNOWN_LANGS.find((l) => l.toLowerCase() === cleaned.toLowerCase());
  return found || cleaned;
};

const matchesLanguageFilter = (langLabel, filterCode) => {
  const code = String(filterCode || 'all').toLowerCase();
  if (!code || code === 'all') return true;
  const l = langLabel.toLowerCase();
  if (code === 'hi' || code === 'hin' || code === 'hindi') return l === 'hindi' || l === 'hindi sub';
  if (code === 'ta' || code === 'tam' || code === 'tamil') return l === 'tamil';
  if (code === 'te' || code === 'tel' || code === 'telugu') return l === 'telugu';
  if (code === 'bn' || code === 'ben' || code === 'bengali') return l === 'bengali';
  if (code === 'ml' || code === 'mal' || code === 'malayalam') return l === 'malayalam';
  if (code === 'en' || code === 'eng' || code === 'dub') return l === 'english';
  if (code === 'ja' || code === 'jpn' || code === 'sub') return l === 'japanese' || l === 'hindi sub';
  return l.includes(code);
};

const fetchAniListMeta = async (anilistId) => {
  const id = Number(anilistId);
  if (!id) return null;
  const cached = anilistMetaCache.get(id);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const { data } = await axios.post(
      'https://graphql.anilist.co',
      {
        query: 'query ($id: Int) { Media(id: $id, type: ANIME) { id format title { english romaji } } }',
        variables: { id },
      },
      { timeout: 6000 }
    );
    const media = data?.data?.Media;
    if (!media) return null;
    const meta = {
      english: media.title?.english || '',
      romaji: media.title?.romaji || '',
      format: media.format || 'TV',
    };
    pruneMap(anilistMetaCache, 400);
    anilistMetaCache.set(id, { data: meta, expiresAt: Date.now() + META_TTL_MS });
    return meta;
  } catch {
    return null;
  }
};

const searchSiteCandidates = async (queryText) => {
  const q = String(queryText || '').trim();
  if (q.length < 2) return [];

  const cached = searchCache.get(q.toLowerCase());
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  try {
    const resp = await chromeFetch(`${SITE}/?s=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
    });
    if (!resp.ok) {
      console.warn('[AnimeHLS] search status:', resp.status);
      return [];
    }
    const html = await resp.text();
    const matches = [
      ...html.matchAll(
        /<h[23][^>]*class="[^"]*entry-title[^"]*"[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>(.*?)<\/a>/gs
      ),
    ];
    const results = matches
      .map((m) => ({
        url: m[1],
        title: stripTags(m[2]),
      }))
      .filter((item) => item.url && item.title && !/official-android-app/i.test(item.url));

    pruneMap(searchCache, 300);
    searchCache.set(q.toLowerCase(), { data: results, expiresAt: Date.now() + SEARCH_TTL_MS });
    return results;
  } catch (err) {
    console.warn('[AnimeHLS] search error:', err.message);
    return [];
  }
};

const scoreHubCandidates = (pool, queryTokens, wantMovie, targetSeason) => {
  let best = null;
  let bestScore = -1;

  for (const cand of pool) {
    const candTitle = cand.title || cand.t || '';
    const candUrl = cand.url || cand.u || '';
    if (!candTitle || !candUrl) continue;

    const isMovieHub = /\bmovie\b/i.test(candTitle) && !/\bepisodes?\b/i.test(candTitle);
    if (wantMovie !== isMovieHub) continue;

    const candTokens = tokenize(candTitle);
    if (candTokens.size === 0) continue;

    let shared = 0;
    for (const w of queryTokens) {
      if (candTokens.has(w)) shared += 1;
    }
    const overlap = shared / Math.max(1, Math.min(queryTokens.size, candTokens.size));
    if (overlap < 0.6) continue;

    let score = overlap * 100;
    // Prefer exact token coverage on shorter titles (e.g. "Naruto" vs "Naruto Shippuden")
    if (candTokens.size === queryTokens.size && shared === queryTokens.size) {
      score += 20;
    }
    const candSeason = extractSeasonNumber(candTitle);
    if (!wantMovie && targetSeason) {
      if (candSeason === targetSeason) score += 35;
      else if (candSeason && candSeason !== targetSeason) score -= 40;
    }
    if (!/subbed/i.test(candTitle)) score += 5;

    if (score > bestScore) {
      bestScore = score;
      best = { title: candTitle, url: candUrl };
    }
  }

  return bestScore >= 60 ? best : null;
};

const findBestHub = async ({ titles, wantMovie, targetSeason }) => {
  const queryTokens = new Set();
  titles.forEach((t) => tokenize(t).forEach((w) => queryTokens.add(w)));
  if (queryTokens.size === 0) return null;

  // 1. Instant local index lookup (avoids extra search round-trip for known shows)
  if (STATIC_HUBS.length > 0) {
    const staticHit = scoreHubCandidates(STATIC_HUBS, queryTokens, wantMovie, targetSeason);
    if (staticHit) return staticHit;
  }

  // 2. Live site search fallback for newer releases
  const uniqueQueries = [];
  for (const t of titles) {
    const clean = stripTags(t)
      .replace(/\bseason\s*\d+\b/gi, '')
      .replace(/\b\d+(?:st|nd|rd|th)\s+season\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length >= 3 && !uniqueQueries.includes(clean)) uniqueQueries.push(clean);
    if (clean.includes(':')) {
      const pre = clean.split(':')[0].trim();
      const post = clean.split(':').slice(1).join(':').trim();
      if (pre.length >= 3 && !uniqueQueries.includes(pre)) uniqueQueries.push(pre);
      if (post.length >= 5 && !uniqueQueries.includes(post)) uniqueQueries.push(post);
    }
  }

  const pool = [];
  for (const q of uniqueQueries.slice(0, 2)) {
    const found = await searchSiteCandidates(q);
    pool.push(...found);
    if (pool.length >= 6) break;
  }

  if (pool.length === 0) return null;
  return scoreHubCandidates(pool, queryTokens, wantMovie, targetSeason);
};

const parseHubZippers = async (hubUrl, episodeNum, isMovie) => {
  const cached = hubCache.get(hubUrl);
  let html = cached && cached.expiresAt > Date.now() ? cached.html : null;

  if (!html) {
    const resp = await chromeFetch(hubUrl, {
      headers: { 'User-Agent': UA, Referer: `${SITE}/` },
    });
    if (!resp.ok) {
      console.warn('[AnimeHLS] hub status:', resp.status);
      return [];
    }
    html = await resp.text();
    pruneMap(hubCache, 150);
    hubCache.set(hubUrl, { html, expiresAt: Date.now() + HUB_TTL_MS });
  }

  const epAnchors = [...html.matchAll(/Episode\s*0*(\d{1,4})\b/gi)].map((m) => ({
    pos: m.index,
    ep: Number(m[1]),
  }));

  const h4Anchors = [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/gis)].map((m) => {
    const txt = stripTags(m[1]);
    const lang = KNOWN_LANGS.find((l) => new RegExp(`\\b${l}\\b`, 'i').test(txt));
    return { pos: m.index, lang: lang || null, text: txt };
  });

  const langSpans = [
    ...html.matchAll(
      /<span[^>]*>\s*(Hindi\s*Sub|Hindi|Tamil|Telugu|Bengali|Malayalam|Urdu|English|Japanese|Anime\s*Times)\s*<\/span>/gis
    ),
  ].map((m) => ({ pos: m.index, lang: normalizeLangLabel(m[1]) }));

  const links = [
    ...html.matchAll(
      /<a[^>]+href="(https?:\/\/[^"]+\/zipper\/\?url=[^"]+)"[^>]*>\s*([^<]+?)\s*<\/a>/gis
    ),
  ];

  const rows = [];

  for (const m of links) {
    const pos = m.index;
    const zipperUrl = m[1].replace(/&amp;/g, '&');
    const btnText = stripTags(m[2]).toLowerCase();
    if (!/watchmult[i]?quality/.test(btnText)) continue;

    let ep = 1;
    if (!isMovie && epAnchors.length > 0) {
      let matchedEp = 0;
      for (const a of epAnchors) {
        if (a.pos < pos) matchedEp = a.ep;
        else break;
      }
      if (!matchedEp || matchedEp !== episodeNum) continue;
      ep = matchedEp;
    }

    let lang = 'Hindi';
    if (isMovie && h4Anchors.length > 0) {
      for (const h of h4Anchors) {
        if (h.pos <= pos && h.lang) lang = h.lang;
      }
    } else if (langSpans.length > 0) {
      for (const s of langSpans) {
        if (s.pos < pos && pos - s.pos < 1200) lang = s.lang;
      }
    }

    rows.push({ episode: ep, lang, zipperUrl });
  }

  const seen = new Set();
  return rows
    .filter((r) => {
      const k = `${r.lang}:${r.zipperUrl}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => (LANG_PRIORITY[a.lang] ?? 50) - (LANG_PRIORITY[b.lang] ?? 50));
};

const walkZipperToMaster = async (zipperUrl) => {
  const cached = hlsCache.get(zipperUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.masterUrl;
  }

  let prev = `${SITE}/`;
  let current = zipperUrl;
  let cookie = '';
  let embedUrl = null;

  for (let hop = 0; hop < 5; hop += 1) {
    const resp = await chromeFetch(current, {
      headers: {
        'User-Agent': UA,
        Referer: prev,
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
    const setCookies = resp.headers.getSetCookie?.() || [];
    if (setCookies.length) {
      cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    }
    const html = await resp.text();
    const emb = html.match(/<iframe[^>]+src="([^"]*argon\.razorshell\.space[^"]*)"/i);
    if (emb) {
      embedUrl = emb[1];
      break;
    }
    const nextHop = html.match(/data-href="([^"]+)"/i);
    if (!nextHop) break;
    prev = current;
    current = nextHop[1].replace(/&amp;/g, '&');
    if (current.startsWith('/')) {
      const origin = new URL(prev).origin;
      current = `${origin}${current}`;
    }
  }

  if (!embedUrl) {
    console.warn('[AnimeHLS] walk returned no player embed');
    return null;
  }

  const embedResp = await chromeFetch(embedUrl, {
    headers: { 'User-Agent': UA, Referer: current },
  });
  if (!embedResp.ok) {
    console.warn('[AnimeHLS] player embed status:', embedResp.status);
    return null;
  }
  const embedHtml = await embedResp.text();
  const blobMatch = embedHtml.match(
    /_juicycodes\(\s*((?:"[A-Za-z0-9+/=_-]+"\s*\+\s*)+"[A-Za-z0-9+/=_-]+")\s*\)/
  );
  if (!blobMatch) return null;

  const blob = [...blobMatch[1].matchAll(/"([A-Za-z0-9+/=_-]*)"/g)].map((m) => m[1]).join('');
  const decoded = juicyDecode(blob);
  const masterMatch = decoded.match(/"file":"(https:[^"]+\.m3u8)"/);
  if (!masterMatch) return null;

  const masterUrl = masterMatch[1].replace(/\\\//g, '/');

  const checkResp = await chromeFetch(masterUrl, {
    headers: { 'User-Agent': UA, Referer: ARGON_REFERER },
  });
  if (!checkResp.ok) {
    console.warn('[AnimeHLS] master verify status:', checkResp.status);
    return null;
  }
  const checkBody = await checkResp.text();
  if (!checkBody.includes('#EXTM3U')) return null;

  pruneMap(hlsCache, 300);
  hlsCache.set(zipperUrl, { masterUrl, expiresAt: Date.now() + HLS_TTL_MS });
  return masterUrl;
};

export const resolveRaretoonsStreams = async ({ anilistId, episode = 1, lang = 'all', title = '' }) => {
  try {
    const addonBase = (process.env.RARETOONS_ADDON_URL || '').trim().replace(/\/+$/, '');
    const meta = await fetchAniListMeta(anilistId);
    const candidateTitles = [title, meta?.english, meta?.romaji].filter(Boolean);
    if (candidateTitles.length === 0) return [];

    const wantMovie = meta?.format === 'MOVIE';
    let targetSeason = 1;
    for (const t of candidateTitles) {
      const s = extractSeasonNumber(t);
      if (s) {
        targetSeason = s;
        break;
      }
    }

    if (addonBase) {
      try {
        const params = new URLSearchParams({
          source: 'raretoons',
          title: candidateTitles[0],
          episode: String(Number(episode) || 1),
        });
        if (!wantMovie) params.set('season', String(targetSeason));
        const addonResp = await fetch(`${addonBase}/find?${params.toString()}`, {
          signal: AbortSignal.timeout(9000),
          headers: { Accept: 'application/json' },
        });
        if (addonResp.ok) {
          const addonData = await addonResp.json();
          const hlsItems = (addonData?.results || [])
            .filter((r) => r?.url && r?.kind === 'hls' && matchesLanguageFilter(r.lang || 'Hindi', lang));
          const byAddonLang = new Map();
          for (const item of hlsItems) {
            const label = normalizeLangLabel(item.lang || 'Hindi');
            if (!byAddonLang.has(label) && byAddonLang.size < 4) {
              byAddonLang.set(label, { lang: label, masterUrl: item.url });
            }
          }
          if (byAddonLang.size > 0) return [...byAddonLang.values()];
        }
      } catch {
        // fallback to direct resolver
      }
    }

    const hub = await findBestHub({ titles: candidateTitles, wantMovie, targetSeason });
    if (!hub) return [];

    const rows = await parseHubZippers(hub.url, Number(episode) || 1, wantMovie);
    const filtered = rows.filter((r) => matchesLanguageFilter(r.lang, lang));
    if (filtered.length === 0) return [];

    const byLang = new Map();
    for (const r of filtered) {
      if (!byLang.has(r.lang) && byLang.size < 4) {
        byLang.set(r.lang, r);
      }
    }

    const resolved = await Promise.all(
      [...byLang.values()].map(async (item) => {
        try {
          const masterUrl = await walkZipperToMaster(item.zipperUrl);
          if (!masterUrl) return null;
          return {
            lang: item.lang,
            masterUrl,
          };
        } catch {
          return null;
        }
      })
    );

    return resolved.filter(Boolean);
  } catch (error) {
    console.warn('[AnimeHLS] Resolve skipped:', error.message);
    return [];
  }
};

export const rewriteRaretoonsPlaylist = (playlistText, baseUrl) => {
  const lines = String(playlistText || '').split(/\r?\n/);
  const out = [];
  let pendingRange = null;
  let lastEnd = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXT-X-BYTERANGE')) {
      const m = line.match(/#EXT-X-BYTERANGE:(\d+)(?:@(\d+))?/);
      if (m) {
        const len = Number(m[1]);
        const start = m[2] !== undefined ? Number(m[2]) : lastEnd;
        pendingRange = `${start}-${start + len - 1}`;
        lastEnd = start + len;
      }
      continue;
    }

    if (/^#(?:EXT-X-KEY|EXT-X-MAP|EXT-X-MEDIA|EXT-X-I-FRAME)/i.test(line)) {
      out.push(
        line.replace(/URI="([^"]+)"/g, (_, uri) => {
          try {
            const abs = new URL(uri, baseUrl).href;
            const ext = line.startsWith('#EXT-X-KEY') ? 'key' : 'bin';
            return `URI="/api/stream/hls-seg/${sealHlsTarget(abs)}.${ext}"`;
          } catch {
            return `URI="${uri}"`;
          }
        })
      );
      continue;
    }

    if (line.startsWith('#')) {
      out.push(line);
      continue;
    }

    try {
      const abs = new URL(line, baseUrl).href;
      const isManifest = /\.m3u8(\?|$)/i.test(abs) || abs.includes('/stream/variant/');
      const ext = isManifest ? 'm3u8' : 'ts';
      let segUrl = `/api/stream/hls-seg/${sealHlsTarget(abs)}.${ext}`;
      if (pendingRange && !isManifest) {
        segUrl += `?rt=${pendingRange}`;
        pendingRange = null;
      }
      out.push(segUrl);
    } catch {
      out.push(line);
    }
  }

  return `${out.join('\n')}\n`;
};

export const fetchAndRewriteHlsManifest = async (targetUrl) => {
  const resp = await chromeFetch(targetUrl, {
    headers: { 'User-Agent': UA, Referer: ARGON_REFERER },
  });
  if (!resp.ok) {
    throw new Error(`Upstream manifest ${resp.status}`);
  }
  const text = await resp.text();
  if (!text.includes('#EXTM3U')) {
    throw new Error('Invalid HLS manifest');
  }
  return rewriteRaretoonsPlaylist(text, targetUrl);
};

export const streamHlsChild = async (targetUrl, ext, rtQuery, req, res) => {
  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    if (ext === 'm3u8') {
      const rewritten = await fetchAndRewriteHlsManifest(targetUrl);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(rewritten);
    }

    let rangeHeader = req.headers.range || undefined;
    let forcedSlice = false;
    if (rtQuery) {
      const rm = String(rtQuery).match(/^(\d+)-(\d+)$/);
      if (rm) {
        rangeHeader = `bytes=${rm[1]}-${rm[2]}`;
        forcedSlice = true;
      }
    }

    const upstream = await chromeFetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Referer: ARGON_REFERER,
        ...(rangeHeader ? { Range: rangeHeader } : {}),
      },
    });

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(502).json({ message: 'Stream segment unavailable.' });
    }

    const upType = (upstream.headers.get('content-type') || '').toLowerCase();
    const contentType =
      !upType || upType.includes('text/html')
        ? CONTENT_TYPES[`.${ext}`] || 'application/octet-stream'
        : upType;

    res.status(forcedSlice ? 200 : upstream.status);
    res.setHeader('Content-Type', contentType);
    const cl = upstream.headers.get('content-length');
    const cr = upstream.headers.get('content-range');
    if (cl) res.setHeader('Content-Length', cl);
    if (!forcedSlice && cr) res.setHeader('Content-Range', cr);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');

    if (!upstream.body) return res.end();
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
    });
    return nodeStream.pipe(res);
  } catch {
    if (!controller.signal.aborted && !res.headersSent) {
      return res.status(502).json({ message: 'Stream segment error.' });
    }
  }
};
