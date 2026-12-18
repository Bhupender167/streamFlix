import express from 'express';
import axios from 'axios';
import crypto from 'crypto';
import {
  getBraveEngineStatus,
  checkRequestWithBrave,
  stripHtmlWithBraveEngine,
} from '../utils/braveShields.js';

const router = express.Router();

const EMBED_TTL_MS = 12 * 60 * 60 * 1000;
const TOKEN_KEY = crypto
  .createHash('sha256')
  .update(process.env.JWT_SECRET || 'streamflix_embed_token_secret_2026')
  .digest();

const OLLY_ORIGIN = 'https://ollyembed.pages.dev';
const VIDSRC_ORIGIN = 'https://vidsrc.mov';

const rewriteVidsrcEmbedHtml = (rawHtml) => {
  let html = String(rawHtml || '');
  html = html.replace(/<script\b[^>]*data-cfasync=(["'])false\1[^>]*>[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<!--\s*Histats\.com[\s\S]*?Histats\.com\s*END\s*-->/gi, '');
  html = html.replace(/<!--\s*Histats\.com[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<script\b[^>]*>_Hasync[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<noscript>[\s\S]*?histats\.com[\s\S]*?<\/noscript>/gi, '');
  html = html.replace(
    /<iframe([^>]*)allowfullscreen([^>]*)>/gi,
    '<iframe$1allowfullscreen allow="autoplay *; fullscreen *; encrypted-media *; picture-in-picture *"$2>'
  );
  return html;
};

const rewriteBackupEmbedHtml = (rawHtml, routePath) => {
  let html = String(rawHtml || '');
  html = html.replace(
    /<span\s+class="overlay-brand"[^>]*>(?:(?!<span\b)[\s\S]|<span\b[^>]*>[\s\S]*?<\/span>)*<\/span>/gi,
    ''
  );
  html = html.replace(/OLLYEMBED\s+LOADED/gi, 'STREAM LOADED');
  html = html.replace(/Olly<span>\s*Embed\s*<\/span>/gi, 'StreamFlix');
  html = html.replace(/Olly\s*Embed(?!\.pages\.dev)/gi, 'StreamFlix');
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>StreamFlix Player</title>');
  html = html.replace(/(href|src)=(["'])\/(?!\/)([^"']*)\2/gi, `$1=$2${OLLY_ORIGIN}/$3$2`);
  html = html.replace(
    /allow=(["'])autoplay;\s*encrypted-media\1/gi,
    'allow=$1autoplay *; fullscreen *; encrypted-media *; picture-in-picture *$1'
  );

  const injection = `<style id="sf-embed-clean">
.overlay-brand,.overlay-brand *,.loader-text,#playerHomeBtn,.navbar,footer,.footer{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important;}
body{background:#000!important;}
</style>
<script>
(function(){try{var p=${JSON.stringify(routePath)};if(p&&!window.location.hash){window.location.hash='#'+p;}document.addEventListener('DOMContentLoaded',function(){if(document.body)document.body.classList.add('is-embedded');});}catch(e){}})();
</script>`;

  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${injection}\n</head>`);
  } else {
    html = `${injection}\n${html}`;
  }
  return html;
};

const feedClient = axios.create({
  baseURL: 'https://vidsrc.mov/vapi',
  timeout: 8000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Accept: 'application/json',
  },
});

const sealEmbedUrl = (url) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TOKEN_KEY, iv);
  const payload = JSON.stringify({ url, exp: Date.now() + EMBED_TTL_MS });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
};

const unsealEmbedUrl = (token) => {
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
    if (!parsed?.url || !/^https:\/\//i.test(parsed.url)) return null;
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed.url;
  } catch {
    return null;
  }
};

const POPUP_BLOCKING_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-presentation';

const getSandboxPolicyForUrl = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase();
    // Players with explicit window.open/sandbox blockers cannot run under iframe sandbox
    if (
      host === 'embed.vidrift.net' ||
      host.endsWith('.vidrift.net') ||
      host === 'playdrive.vip' ||
      host.endsWith('.playdrive.vip')
    ) {
      return null;
    }
    return POPUP_BLOCKING_SANDBOX;
  } catch {
    return null;
  }
};

const registerEmbed = (url, meta = {}) => {
  const token = sealEmbedUrl(url);
  const sandboxPolicy =
    meta.sandboxPolicy !== undefined ? meta.sandboxPolicy : getSandboxPolicyForUrl(url);
  return {
    id: token.slice(0, 16),
    label: meta.label || 'Server 1',
    audio: meta.audio || '',
    kind: 'embed',
    supportsSubtitles: Boolean(meta.supportsSubtitles),
    sandboxPolicy,
    embedPath: `/api/stream/embed/${token}`,
  };
};

const checkAnimeEmbedAvailable = async (url, referer = 'https://megaplay.buzz/') => {
  try {
    const resp = await axios.get(url, {
      timeout: 5000,
      maxRedirects: 3,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
        Referer: referer,
      },
      validateStatus: (s) => s >= 200 && s < 400,
    });
    const body = typeof resp.data === 'string' ? resp.data : '';
    if (body.includes('<title>Error') || body.includes("We can't find the file")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const checkGenericUrlReachable = async (url) => {
  try {
    const resp = await axios.get(url, {
      timeout: 5000,
      maxRedirects: 3,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
      },
      validateStatus: (s) => s >= 200 && s < 400,
    });
    return resp.status >= 200 && resp.status < 400;
  } catch {
    return false;
  }
};

const EXPLICIT_MEDIA_EMBEDS = [
  {
    mediaType: 'tv',
    id: '70523', // Dark
    season: 1,
    episode: 1,
    url: 'https://playdrive.vip/e/AQBXzAAAAGq6Hw/s-01/ep-01',
    audio: 'HD',
    supportsSubtitles: false,
  },
  {
    mediaType: 'movie',
    id: '1400940', // Clayface
    url: 'https://playdrive.vip/e/AQIUY1AAAFsqWw',
    audio: 'EN / HI',
    supportsSubtitles: false,
  },
];

const getExplicitEmbedCandidates = (mediaType, cleanId, season, episode) =>
  EXPLICIT_MEDIA_EMBEDS.filter((entry) => {
    if (entry.mediaType !== mediaType || entry.id !== cleanId) return false;
    if (mediaType === 'tv') {
      if (entry.season != null && entry.season !== season) return false;
      if (entry.episode != null && entry.episode !== episode) return false;
    }
    return true;
  }).map(({ url, audio, supportsSubtitles }) => ({
    url,
    audio,
    supportsSubtitles: Boolean(supportsSubtitles),
  }));

// GET /api/stream/servers?mediaType=movie|tv|anime&id=...&season=1&episode=1&lang=all&subInfo=...
// Returns anonymous server labels (Server 1, Server 2...) and encrypted opaque /api/stream/embed/:token paths
// so neither embed player names nor external endpoints are exposed to the client.
router.get('/servers', async (req, res) => {
  try {
    const mediaType =
      req.query.mediaType === 'tv'
        ? 'tv'
        : req.query.mediaType === 'anime'
        ? 'anime'
        : 'movie';
    const cleanId = String(req.query.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const season = Math.max(1, Number(req.query.season) || 1);
    const episode = Math.max(1, Number(req.query.episode) || 1);
    const lang = String(req.query.lang || 'all').toLowerCase();
    const subInfo = String(req.query.subInfo || '').trim();

    if (!cleanId) {
      return res.status(400).json({ message: 'Valid media id is required.', servers: [] });
    }

    const candidates = [];

    if (mediaType === 'movie' || mediaType === 'tv') {
      const explicitCandidates = getExplicitEmbedCandidates(mediaType, cleanId, season, episode);
      const mediaPath =
        mediaType === 'tv' ? `tv/${cleanId}/${season}/${episode}` : `movie/${cleanId}`;
      const primaryBase = `https://vidsrc.mov/embed/${mediaPath}`;
      const primaryUrl = subInfo
        ? `${primaryBase}?sub.info=${encodeURIComponent(subInfo)}`
        : primaryBase;
      const cinesrcUrl =
        mediaType === 'tv'
          ? `https://cinesrc.st/embed/tv/${cleanId}?s=${season}&e=${episode}`
          : `https://cinesrc.st/embed/movie/${cleanId}`;

      candidates.push(
        ...explicitCandidates,
        {
          url: primaryUrl,
          audio: 'HD',
          supportsSubtitles: true,
        },
        {
          url: `https://embed.vidrift.net/embed/${mediaPath}?fs=parent&autonext=0`,
          audio: 'HD',
          supportsSubtitles: false,
        },
        {
          url: cinesrcUrl,
          audio: 'HD',
          supportsSubtitles: false,
        },
        {
          url: `https://vidbolt.pro/${mediaPath}`,
          audio: 'HD',
          supportsSubtitles: false,
        },
        {
          url: `https://ollyembed.pages.dev/${mediaPath}`,
          audio: 'HD',
          supportsSubtitles: false,
        }
      );
    } else {
      // Anime: default to aniembed.se, followed by vidrift anilist embed and optional backup mirrors
      const aniembedLang =
        lang === 'dub' || lang === 'en'
          ? '?lang=dub'
          : lang === 'sub' || lang === 'ja'
          ? '?lang=sub'
          : '';
      candidates.push(
        {
          url: `https://aniembed.se/e/${cleanId}/${episode}${aniembedLang}`,
          audio: lang === 'dub' || lang === 'en' ? 'Dub' : lang === 'sub' || lang === 'ja' ? 'Sub' : 'Auto',
        },
        {
          url: `https://embed.vidrift.net/embed/anilist/${cleanId}/${episode}?fs=parent&autonext=0`,
          audio: 'HD',
        },
        {
          url: `https://vidbolt.pro/anime/${cleanId}/${episode}`,
          audio: 'HD',
        }
      );

      const customLuffyBase = (process.env.LUFFYTV_EMBED_URL || '').trim().replace(/\/+$/, '');
      const backupChecks = [];

      if (customLuffyBase) {
        if (lang === 'all' || lang === 'hin' || lang === 'hi' || lang === 'hindi') {
          const u = `${customLuffyBase}/embed/megaplay/ani/${cleanId}/${episode}/hin`;
          backupChecks.push({ url: u, audio: 'Hindi', check: () => checkGenericUrlReachable(u) });
        }
        if (lang === 'all' || lang === 'sub' || lang === 'ja') {
          const u = `${customLuffyBase}/embed/megaplay/ani/${cleanId}/${episode}/sub`;
          backupChecks.push({ url: u, audio: 'Sub', check: () => checkGenericUrlReachable(u) });
        }
        if (lang === 'all' || lang === 'dub' || lang === 'en') {
          const u = `${customLuffyBase}/embed/megaplay/ani/${cleanId}/${episode}/dub`;
          backupChecks.push({ url: u, audio: 'Dub', check: () => checkGenericUrlReachable(u) });
        }
      } else {
        if (lang === 'all' || lang === 'sub' || lang === 'ja') {
          const subUrl = `https://megaplay.buzz/stream/ani/${cleanId}/${episode}/sub`;
          backupChecks.push({
            url: subUrl,
            audio: 'Sub',
            check: () => checkAnimeEmbedAvailable(subUrl),
          });
        }
        if (lang === 'all' || lang === 'dub' || lang === 'en') {
          const dubUrl = `https://megaplay.buzz/stream/ani/${cleanId}/${episode}/dub`;
          backupChecks.push({
            url: dubUrl,
            audio: 'Dub',
            check: () => checkAnimeEmbedAvailable(dubUrl),
          });
        }
      }

      const checkedBackups = await Promise.all(
        backupChecks.map(async (item) => ((await item.check()) ? item : null))
      );

      for (const item of checkedBackups) {
        if (item) candidates.push(item);
      }
    }

    const servers = candidates.map((c, idx) =>
      registerEmbed(c.url, {
        label: `Server ${idx + 1}`,
        audio: c.audio,
        supportsSubtitles: c.supportsSubtitles,
      })
    );

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'origin');
    res.json({ servers });
  } catch (error) {
    console.error('[Stream] Failed to resolve servers:', error.message);
    res.status(500).json({ message: 'Unable to load playback servers.', servers: [] });
  }
});

// GET /api/stream/embed/:token
// Unseals opaque encrypted token server-side and serves clean embed or redirects
router.get('/embed/:token', async (req, res) => {
  const targetUrl = unsealEmbedUrl(req.params.token);
  if (!targetUrl) {
    return res
      .status(404)
      .send('<!doctype html><html><body style="background:#000;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">Stream session expired. Please refresh the player.</body></html>');
  }

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'origin');

  try {
    const parsed = new URL(targetUrl);
    if (parsed.origin === OLLY_ORIGIN || parsed.origin === VIDSRC_ORIGIN) {
      const resp = await axios.get(targetUrl, {
        timeout: 8000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        responseType: 'text',
      });
      if (
        resp.status >= 200 &&
        resp.status < 300 &&
        typeof resp.data === 'string' &&
        resp.data.toLowerCase().includes('<html')
      ) {
        const rewritten =
          parsed.origin === OLLY_ORIGIN
            ? rewriteBackupEmbedHtml(resp.data, `${parsed.pathname}${parsed.search}`)
            : rewriteVidsrcEmbedHtml(resp.data);
        const cleanHtml = stripHtmlWithBraveEngine(rewritten, targetUrl);
        res.removeHeader('X-Frame-Options');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(cleanHtml);
      }
    }
  } catch {
    // Fall through to redirect if upstream HTML fetch fails
  }

  return res.redirect(302, targetUrl);
});

// GET /api/stream/shields/status
router.get('/shields/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'origin');
  res.json(getBraveEngineStatus());
});

// GET /api/stream/shields/check?url=...&sourceUrl=...&type=script
router.get('/shields/check', (req, res) => {
  const target = String(req.query.url || '').trim();
  if (!target) {
    return res.status(400).json({ message: 'url query param is required.' });
  }
  const sourceUrl = String(req.query.sourceUrl || '').trim();
  const type = String(req.query.type || 'other').trim();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'origin');
  res.json(checkRequestWithBrave(target, sourceUrl, type));
});

// GET /api/stream/movies/new?page=1
router.get('/movies/new', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/movie/new/${page}` : '/movie/new';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest movies feed.', items: [] });
  }
});

// GET /api/stream/movies/add?page=1
router.get('/movies/add', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/movie/add/${page}` : '/movie/add';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch added movies feed.', items: [] });
  }
});

// GET /api/stream/tv/new?page=1
router.get('/tv/new', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/tv/new/${page}` : '/tv/new';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest TV shows feed.', items: [] });
  }
});

// GET /api/stream/tv/add?page=1
router.get('/tv/add', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/tv/add/${page}` : '/tv/add';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch added TV shows feed.', items: [] });
  }
});

// GET /api/stream/episodes/latest
router.get('/episodes/latest', async (req, res) => {
  try {
    const { data } = await feedClient.get('/episode/latest');
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest episodes feed.', items: [] });
  }
});

export default router;
