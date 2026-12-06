// StreamFlix Shields — Brave Filter Lists + @ghostery/adblocker Client Engine
import { FiltersEngine, Request } from '@ghostery/adblocker';

export const DEFAULT_SHIELD_CONFIG = {
  enabled: true,
  blockAdsTrackers: true,
  blockPopups: true,
  strictSandbox: false,
  cosmeticFiltering: true,
  customBlockedDomains: [],
};

// Curated EasyList / EasyPrivacy / Peter Lowe style host lists (ads, popunders, trackers)
const AD_HOSTS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'tpc.googlesyndication.com',
  'adnxs.com',
  'adsrvr.org',
  'adroll.com',
  'criteo.com',
  'criteo.net',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'bidswitch.net',
  'smartadserver.com',
  'taboola.com',
  'outbrain.com',
  'mgid.com',
  'revcontent.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'propellerclick.com',
  'onclickalgo.com',
  'onclkds.com',
  'acscdn.com',
  'adsterra.com',
  'highperformanceformat.com',
  'profitablecpmrate.com',
  'profitabledisplaynetwork.com',
  'exoclick.com',
  'exosrv.com',
  'juicyads.com',
  'trafficjunky.net',
  'hilltopads.net',
  'clickadu.com',
  'monetag.com',
  'admaven.com',
  'a-ads.com',
  'tsyndicate.com',
  'realsrv.com',
  'magsrv.com',
  'adskeeper.co.uk',
  'adsco.re',
  'adspyglass.com',
  'bebi.com',
  'bidvertiser.com',
  'buysellads.com',
  'carbonads.com',
  'clicksor.com',
  'epom.com',
  'infolinks.com',
  'mediavine.com',
  'sharethrough.com',
  'spotxchange.com',
  'teads.tv',
  'undertone.com',
  'yieldmo.com',
  'zedo.com',
  '2mdn.net',
  'amazon-adsystem.com',
  'advertising.com',
  'adtech.de',
  'appnexus.com',
  'contextweb.com',
  'lijit.com',
  'media.net',
  'sovrn.com',
  'triplelift.com',
  'turn.com',
];

const TRACKER_HOSTS = [
  'google-analytics.com',
  'googletagmanager.com',
  'analytics.google.com',
  'ssl.google-analytics.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'clarity.ms',
  'mc.yandex.ru',
  'metrika.yandex.ru',
  'histats.com',
  'statcounter.com',
  'scorecardresearch.com',
  'quantserve.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'bat.bing.com',
  'analytics.twitter.com',
  'ads-twitter.com',
  'analytics.tiktok.com',
  'newrelic.com',
  'nr-data.net',
  'fullstory.com',
  'mouseflow.com',
  'crazyegg.com',
  'heapanalytics.com',
  'kissmetrics.com',
  'omtrdc.net',
  'demdex.net',
  'krxd.net',
  'bluekai.com',
  'rlcdn.com',
  'tapad.com',
  'crwdcntrl.net',
  'exelator.com',
  'addthis.com',
  'sharethis.com',
];

const URL_PATTERN_RULES = [
  { re: /\/pagead\//i, category: 'ad' },
  { re: /\/popunder|popads|clickunder/i, category: 'popup' },
  { re: /\/vast(\.xml|\?)|\/vmap(\.xml|\?)/i, category: 'ad' },
  { re: /[?&](ad_type|adunit|ad_url|vast_url|popunder)=/i, category: 'ad' },
  { re: /\/banner[-_]?ads?\//i, category: 'ad' },
  { re: /\/ads?(?:sense|server|track|pixel|tag)?\.(?:js|php)(\?|$)/i, category: 'ad' },
  { re: /\/gtag\/js|\/gtm\.js|\/fbevents\.js/i, category: 'tracker' },
];

// Core application / catalog / media hosts that must never be blocked
const SAFE_ALLOWLIST = [
  'localhost',
  '127.0.0.1',
  'api.tmdb.org',
  'api.themoviedb.org',
  'image.tmdb.org',
  'graphql.anilist.co',
  's4.anilist.co',
  'youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
];

const COSMETIC_CSS = `
  .adsbygoogle,
  ins.adsbygoogle,
  [id^="google_ads_iframe"],
  [id^="div-gpt-ad"],
  .ad-banner,
  .ad-overlay,
  .popunder-overlay,
  .sponsored-ad,
  [data-ad-slot],
  [data-ad-client] {
    display: none !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
`;

let activeConfig = { ...DEFAULT_SHIELD_CONFIG };
let installed = false;
let observer = null;
let styleEl = null;
let braveEngine = null;
let braveEngineLoading = false;
let braveEngineStatus = {
  loaded: false,
  label: 'Initializing Brave Filter Lists...',
  lists: ['brave-main-list', 'easylist', 'easyprivacy', 'coin-miners', 'brave-unbreak'],
};

const stats = {
  totalBlocked: 0,
  adsBlocked: 0,
  trackersBlocked: 0,
  popupsBlocked: 0,
  cosmeticHidden: 0,
  recent: [],
  hostCounts: {},
};

const listeners = new Set();

const notifyListeners = () => {
  const snapshot = getShieldStats();
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber errors
    }
  });
};

export const getShieldStats = () => ({
  totalBlocked: stats.totalBlocked,
  adsBlocked: stats.adsBlocked,
  trackersBlocked: stats.trackersBlocked,
  popupsBlocked: stats.popupsBlocked,
  cosmeticHidden: stats.cosmeticHidden,
  engineLoaded: braveEngineStatus.loaded,
  engineLabel: braveEngineStatus.label,
  engineLists: braveEngineStatus.lists,
  recent: [...stats.recent],
  topHosts: Object.entries(stats.hostCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([host, count]) => ({ host, count })),
});

export const subscribeShieldStats = (cb) => {
  listeners.add(cb);
  cb(getShieldStats());
  return () => listeners.delete(cb);
};

export const resetShieldStats = () => {
  stats.totalBlocked = 0;
  stats.adsBlocked = 0;
  stats.trackersBlocked = 0;
  stats.popupsBlocked = 0;
  stats.cosmeticHidden = 0;
  stats.recent = [];
  stats.hostCounts = {};
  notifyListeners();
};

const recordBlocked = (rawUrl, category = 'ad', method = 'network') => {
  let host = 'unknown';
  try {
    host = new URL(rawUrl, window.location.origin).hostname || 'unknown';
  } catch {
    host = String(rawUrl || 'unknown').slice(0, 48);
  }

  stats.totalBlocked += 1;
  if (category === 'popup') stats.popupsBlocked += 1;
  else if (category === 'tracker') stats.trackersBlocked += 1;
  else if (category === 'cosmetic') stats.cosmeticHidden += 1;
  else stats.adsBlocked += 1;

  stats.hostCounts[host] = (stats.hostCounts[host] || 0) + 1;
  stats.recent.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    host,
    category,
    method,
    url: String(rawUrl || '').slice(0, 140),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  });
  if (stats.recent.length > 20) stats.recent.length = 20;
  notifyListeners();
};

const matchesHost = (hostname, domain) =>
  hostname === domain || hostname.endsWith(`.${domain}`);

export const matchAdRule = (rawUrl, resourceType = 'other') => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) return null;

  let parsed;
  try {
    parsed = new URL(rawUrl, window.location.origin);
  } catch {
    return null;
  }

  // Never block same-origin API/app/shield-engine requests
  if (
    parsed.origin === window.location.origin ||
    parsed.pathname.startsWith('/api/') ||
    parsed.pathname.startsWith('/shields/')
  ) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (SAFE_ALLOWLIST.some((safe) => matchesHost(host, safe))) {
    return null;
  }

  for (const custom of activeConfig.customBlockedDomains || []) {
    const clean = String(custom || '').trim().toLowerCase();
    if (clean && matchesHost(host, clean)) {
      return { category: 'ad', rule: `custom:${clean}` };
    }
  }

  if (braveEngine) {
    try {
      const matchRes = braveEngine.match(
        Request.fromRawDetails({
          url: parsed.href,
          sourceUrl: window.location.href,
          type: resourceType,
        })
      );
      if (matchRes?.match) {
        const isPopup = /popunder|popads|clickunder/i.test(parsed.href);
        const isTracker =
          TRACKER_HOSTS.some((d) => matchesHost(host, d)) ||
          /analytics|telemetry|beacon|pixel|gtm|gtag|segment|mixpanel|hotjar/i.test(parsed.href);
        return {
          category: isPopup ? 'popup' : isTracker ? 'tracker' : 'ad',
          rule: matchRes.filter?.toString?.() || host,
        };
      }
      if (matchRes?.exception) {
        return null;
      }
    } catch {
      // fall through to core lists
    }
  }

  if (AD_HOSTS.some((d) => matchesHost(host, d))) {
    return { category: 'ad', rule: host };
  }

  if (TRACKER_HOSTS.some((d) => matchesHost(host, d))) {
    return { category: 'tracker', rule: host };
  }

  const full = parsed.href;
  for (const { re, category } of URL_PATTERN_RULES) {
    if (re.test(full)) {
      return { category, rule: re.source };
    }
  }

  return null;
};

const applyCosmeticStyles = () => {
  if (typeof document === 'undefined') return;
  const shouldEnable = activeConfig.enabled && activeConfig.cosmeticFiltering;

  if (shouldEnable) {
    let extraCosmetic = '';
    if (braveEngine) {
      try {
        const hostname = window.location.hostname || '';
        const domain = hostname.split('.').slice(-2).join('.');
        const res = braveEngine.getCosmeticsFilters({
          url: window.location.href,
          hostname,
          domain,
        });
        if (res?.styles) extraCosmetic = `\n${res.styles}`;
      } catch {
        // ignore cosmetic errors
      }
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'streamflix-cosmetic-shield';
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = `${COSMETIC_CSS}${extraCosmetic}`;
  } else if (!shouldEnable && styleEl) {
    styleEl.remove();
    styleEl = null;
  }
};

const loadBraveEngine = async (fetchFn) => {
  if (braveEngine || braveEngineLoading || typeof window === 'undefined') return;
  braveEngineLoading = true;
  try {
    const res = await fetchFn('/shields/brave-engine.bin', { cache: 'force-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    braveEngine = FiltersEngine.deserialize(new Uint8Array(buf));
    braveEngineStatus = {
      loaded: true,
      label: 'Brave Lists + @ghostery/adblocker',
      lists: ['brave-main-list', 'easylist', 'easyprivacy', 'coin-miners', 'brave-unbreak'],
    };
    applyCosmeticStyles();
    notifyListeners();
  } catch {
    braveEngineStatus = {
      loaded: false,
      label: 'Fallback Core Rules',
      lists: [],
    };
    notifyListeners();
  } finally {
    braveEngineLoading = false;
  }
};

const shouldFilterNetwork = () => activeConfig.enabled && activeConfig.blockAdsTrackers;

export const updateShieldConfig = (nextConfig) => {
  activeConfig = { ...DEFAULT_SHIELD_CONFIG, ...nextConfig };
  applyCosmeticStyles();
};

export const getIframeSandboxAttr = (config = activeConfig) => {
  if (!config?.enabled || !config?.strictSandbox) return undefined;
  // Optional strict mode: omits allow-popups so aggressive embeds cannot open popup tabs,
  // though some video hosts reject sandboxed iframes.
  return 'allow-scripts allow-same-origin allow-forms allow-presentation';
};

export const installAdBlockEngine = (initialConfig = DEFAULT_SHIELD_CONFIG) => {
  updateShieldConfig(initialConfig);
  if (installed || typeof window === 'undefined') return;
  installed = true;

  // 1. Network fetch interceptor & async Brave engine bootstrap
  const nativeFetch = window.fetch.bind(window);
  loadBraveEngine(nativeFetch);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (shouldFilterNetwork()) {
      const hit = matchAdRule(url, 'fetch');
      if (hit) {
        recordBlocked(url, hit.category, 'fetch');
        return new Response('', { status: 204, statusText: 'Blocked by StreamFlix Shields' });
      }
    }
    return nativeFetch(input, init);
  };

  // 2. XMLHttpRequest interceptor
  const nativeXhrOpen = XMLHttpRequest.prototype.open;
  const nativeXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__sfBlocked = false;
    if (shouldFilterNetwork()) {
      const hit = matchAdRule(String(url || ''), 'xhr');
      if (hit) {
        this.__sfBlocked = true;
        this.__sfBlockedUrl = String(url || '');
        this.__sfBlockedCat = hit.category;
      }
    }
    return nativeXhrOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__sfBlocked) {
      recordBlocked(this.__sfBlockedUrl, this.__sfBlockedCat, 'xhr');
      return;
    }
    return nativeXhrSend.apply(this, args);
  };

  // 3. Beacon interceptor
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const nativeBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      if (shouldFilterNetwork()) {
        const hit = matchAdRule(String(url || ''), 'ping');
        if (hit) {
          recordBlocked(String(url || ''), hit.category, 'beacon');
          return true;
        }
      }
      return nativeBeacon(url, data);
    };
  }

  // 4. Popup & tab-under window.open guard
  const nativeOpen = window.open.bind(window);
  window.open = (url, target, features) => {
    if (activeConfig.enabled && activeConfig.blockPopups) {
      recordBlocked(String(url || 'about:blank'), 'popup', 'window.open');
      return null;
    }
    return nativeOpen(url, target, features);
  };

  // 5. Link click-hijack guard
  document.addEventListener(
    'click',
    (e) => {
      if (!activeConfig.enabled || !activeConfig.blockPopups) return;
      const anchor = e.target?.closest?.('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      const hit = matchAdRule(href, 'document');
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        recordBlocked(href, 'popup', 'link');
      }
    },
    true
  );

  // 6. DOM script/iframe/pixel MutationObserver
  if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver((mutations) => {
      if (!activeConfig.enabled) return;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          const tag = node.tagName;
          if (shouldFilterNetwork() && (tag === 'SCRIPT' || tag === 'IFRAME' || tag === 'IMG')) {
            const src = node.getAttribute?.('src') || '';
            const resType = tag === 'SCRIPT' ? 'script' : tag === 'IFRAME' ? 'sub_frame' : 'image';
            const hit = matchAdRule(src, resType);
            if (hit) {
              recordBlocked(src, hit.category, tag.toLowerCase());
              node.remove();
              continue;
            }
          }
          if (activeConfig.cosmeticFiltering && node.matches?.('.adsbygoogle, [id^="google_ads_iframe"], .popunder-overlay')) {
            node.style.display = 'none';
            recordBlocked(window.location.hostname, 'cosmetic', 'dom');
          }
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  applyCosmeticStyles();
};
