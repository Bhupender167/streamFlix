import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FiltersEngine, Request } from '@ghostery/adblocker';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_PATH = path.join(__dirname, '..', 'data', 'brave-engine.bin');

let braveEngine = null;
let loadError = null;
let loadMs = 0;

export const getBraveEngine = () => {
  if (braveEngine || loadError) return braveEngine;
  try {
    const t0 = performance.now();
    const raw = fs.readFileSync(ENGINE_PATH);
    braveEngine = FiltersEngine.deserialize(new Uint8Array(raw));
    loadMs = Number((performance.now() - t0).toFixed(1));
  } catch (err) {
    loadError = err?.message || 'Unable to deserialize brave-engine.bin';
    console.warn('[BraveShields] Engine not loaded:', loadError);
  }
  return braveEngine;
};

export const getBraveEngineStatus = () => {
  const engine = getBraveEngine();
  return {
    loaded: Boolean(engine),
    engine: 'brave-adblock-lists + @ghostery/adblocker',
    lists: ['brave-main-list', 'easylist', 'easyprivacy', 'coin-miners', 'brave-unbreak'],
    loadMs,
    error: loadError,
  };
};

export const checkRequestWithBrave = (url, sourceUrl, type = 'other') => {
  const engine = getBraveEngine();
  if (!engine || !url) return { match: false };
  try {
    const req = Request.fromRawDetails({
      url: String(url),
      sourceUrl: String(sourceUrl || 'https://streamflix-six-orpin.vercel.app/'),
      type,
    });
    const res = engine.match(req);
    return {
      match: Boolean(res?.match),
      filter: res?.filter?.toString?.() || null,
    };
  } catch {
    return { match: false };
  }
};

export const stripHtmlWithBraveEngine = (rawHtml, pageUrl) => {
  let html = String(rawHtml || '');
  const engine = getBraveEngine();
  if (!engine) return html;

  let parsedPage;
  try {
    parsedPage = new URL(pageUrl);
  } catch {
    return html;
  }

  // Strip external <script src="...">, <iframe src="...">, and ad/tracker <link href="..."> matched by Brave rules
  html = html.replace(/<script\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>\s*<\/script>/gi, (tag, _q, src) => {
    try {
      const abs = new URL(src, parsedPage.origin).href;
      if (checkRequestWithBrave(abs, parsedPage.href, 'script').match) return '';
    } catch {
      // ignore malformed URLs
    }
    return tag;
  });

  html = html.replace(/<iframe\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>\s*<\/iframe>/gi, (tag, _q, src) => {
    try {
      const abs = new URL(src, parsedPage.origin).href;
      if (checkRequestWithBrave(abs, parsedPage.href, 'sub_frame').match) return '';
    } catch {
      // ignore malformed URLs
    }
    return tag;
  });

  html = html.replace(/<link\b[^>]*\bhref=(["'])([^"']+)\1[^>]*>/gi, (tag, _q, href) => {
    try {
      const abs = new URL(href, parsedPage.origin).href;
      if (checkRequestWithBrave(abs, parsedPage.href, 'other').match) return '';
    } catch {
      // ignore malformed URLs
    }
    return tag;
  });

  // Inject Brave domain-specific cosmetic CSS rules + safe window.open popup guard
  let cosmeticCss = '';
  try {
    const cosmetics = engine.getCosmeticsFilters({
      url: parsedPage.href,
      hostname: parsedPage.hostname,
      domain: parsedPage.hostname.split('.').slice(-2).join('.'),
    });
    if (cosmetics?.styles) {
      cosmeticCss = `<style id="sf-brave-cosmetics">${cosmetics.styles}</style>`;
    }
  } catch {
    // ignore cosmetic lookup errors
  }

  const popupGuard = `<script>(function(){try{window.open=function(){return null;};}catch(e){}})();</script>`;
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${cosmeticCss}\n${popupGuard}\n</head>`);
  } else {
    html = `${cosmeticCss}\n${popupGuard}\n${html}`;
  }

  return html;
};
