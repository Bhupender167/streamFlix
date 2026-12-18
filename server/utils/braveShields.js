import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FiltersEngine, Request } from '@ghostery/adblocker';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const ENGINE_BIN_PATH = path.join(__dirname, '..', 'data', 'brave-engine.bin');
const FILTERS_GZ_PATH = path.join(__dirname, '..', 'data', 'brave-filters.txt.gz');

let nativeEngine = null;
let fallbackEngine = null;
let initialized = false;
let loadError = null;
let loadMs = 0;

const initBraveEngine = () => {
  if (initialized) return;
  initialized = true;
  const t0 = performance.now();

  // 1. Prefer native brave/adblock-rust (adblock-rs) addon whenever compiled
  try {
    const adblockRs = require('adblock-rs');
    if (adblockRs?.FilterSet && adblockRs?.Engine && fs.existsSync(FILTERS_GZ_PATH)) {
      const filterText = zlib.gunzipSync(fs.readFileSync(FILTERS_GZ_PATH)).toString('utf8');
      const filterSet = new adblockRs.FilterSet(false);
      filterSet.addFilters(filterText);
      nativeEngine = new adblockRs.Engine(filterSet);
      loadMs = Number((performance.now() - t0).toFixed(1));
      return;
    }
  } catch {
    // Native addon unavailable when host lacks Rust/Cargo; use prebuilt engine snapshot
  }

  // 2. Zero-native-dependency fallback powered by the exact same Brave filter snapshot
  try {
    const raw = fs.readFileSync(ENGINE_BIN_PATH);
    fallbackEngine = FiltersEngine.deserialize(new Uint8Array(raw));
    loadMs = Number((performance.now() - t0).toFixed(1));
  } catch (err) {
    loadError = err?.message || 'Unable to load Brave adblock engine';
    console.warn('[BraveShields] Engine not loaded:', loadError);
  }
};

export const getBraveEngine = () => {
  initBraveEngine();
  return nativeEngine || fallbackEngine;
};

export const getBraveEngineStatus = () => {
  initBraveEngine();
  return {
    loaded: Boolean(nativeEngine || fallbackEngine),
    nativeRust: Boolean(nativeEngine),
    engine: nativeEngine
      ? 'adblock-rs (brave/adblock-rust native)'
      : 'brave-adblock-lists + @ghostery/adblocker',
    lists: ['brave-main-list', 'easylist', 'easyprivacy', 'coin-miners', 'brave-unbreak'],
    loadMs,
    error: loadError,
  };
};

const EXTRA_AD_HOSTS = [
  'cohunefocused.cfd',
  'remrevote.com',
  'createlouisville.org',
  'tagivi.com',
  'hafisquilts.click',
  'histats.com',
  'stats.vidbolt.pro',
  'stats.vidbolt.xyz',
  'popads.net',
  'popcash.net',
  'monetag.com',
  'admaven.com',
  'propellerads.com',
  'propellerclick.com',
  'onclickalgo.com',
  'onclkds.com',
  'acscdn.com',
  'adsterra.com',
  'exoclick.com',
  'clickadu.com',
  'tsyndicate.com',
];

const EXTRA_AD_URL_PATTERNS = [
  /\/embed\/[0-9a-f]{24,}\.js(?:\?|$)/i,
  /\/player\/p-k4hMGBCC\.js(?:\?|$)/i,
  /\/assets\/(?:adcheck|sbx|disable-devtool)\.js(?:\?|$)/i,
  /\/adcheck\.js(?:\?|$)/i,
  /\/disable-devtool\.js(?:\?|$)/i,
  /\/popunder|popads|clickunder/i,
  /\/vast(?:\.xml|\?)|\/vmap(?:\.xml|\?)/i,
];

const matchesExtraAdHost = (rawUrl) => {
  const clean = String(rawUrl || '');
  if (EXTRA_AD_URL_PATTERNS.some((re) => re.test(clean))) {
    return true;
  }
  try {
    const host = new URL(clean).hostname.toLowerCase();
    return EXTRA_AD_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
};

export const checkRequestWithBrave = (url, sourceUrl, type = 'other') => {
  initBraveEngine();
  if (!url) return { match: false };

  const cleanUrl = String(url);
  if (matchesExtraAdHost(cleanUrl)) {
    return { match: true, filter: 'streamflix-extra-popup-rules' };
  }
  const cleanSource = String(sourceUrl || 'https://streamflix-six-orpin.vercel.app/');

  if (nativeEngine) {
    try {
      const res = nativeEngine.check(cleanUrl, cleanSource, String(type || 'other'), true);
      if (typeof res === 'boolean') return { match: res, filter: null };
      return {
        match: Boolean(res?.matched),
        filter: res?.filter || null,
      };
    } catch {
      return { match: false };
    }
  }

  if (!fallbackEngine) return { match: false };
  try {
    const req = Request.fromRawDetails({
      url: cleanUrl,
      sourceUrl: cleanSource,
      type,
    });
    const res = fallbackEngine.match(req);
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
  initBraveEngine();
  if (!nativeEngine && !fallbackEngine) return html;

  let parsedPage;
  try {
    parsedPage = new URL(pageUrl);
  } catch {
    return html;
  }

  // Strip ad/tracker/miner scripts, subframes, and third-party ad links matched by Brave rules
  html = html.replace(/<script\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>\s*<\/script>/gi, (tag, _q, src) => {
    try {
      const abs = new URL(src, parsedPage.origin).href;
      if (checkRequestWithBrave(abs, parsedPage.href, 'script').match) return '';
    } catch {
      // ignore malformed URLs
    }
    return tag;
  });

  // Strip known inline/deferred ad tags (data-cfasync ad wrappers and Histats tracker)
  html = html.replace(/<script\b[^>]*data-cfasync=(["'])false\1[^>]*>[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<!--\s*Histats\.com[\s\S]*?Histats\.com\s*END\s*-->/gi, '');
  html = html.replace(/<!--\s*Histats\.com[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<noscript>[\s\S]*?histats\.com[\s\S]*?<\/noscript>/gi, '');
  html = html.replace(/<script\b[^>]*>\s*\(function\s*\(\)\s*\{\s*if\s*\(!window\.DisableDevtool\)[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<script\b[^>]*>[\s\S]*?This player can\\?'t run in a sandboxed iframe[\s\S]*?<\/script>/gi, '');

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

  // Inject Brave domain cosmetic hiding rules + popup blocker
  let cosmeticCss = '';
  try {
    if (nativeEngine) {
      const res = nativeEngine.urlCosmeticResources(parsedPage.href);
      if (res?.hide_selectors?.length) {
        cosmeticCss = `<style id="sf-brave-cosmetics">${res.hide_selectors.join(',')}{display:none!important;}</style>`;
      }
    } else if (fallbackEngine) {
      const cosmetics = fallbackEngine.getCosmeticsFilters({
        url: parsedPage.href,
        hostname: parsedPage.hostname,
        domain: parsedPage.hostname.split('.').slice(-2).join('.'),
      });
      if (cosmetics?.styles) {
        cosmeticCss = `<style id="sf-brave-cosmetics">${cosmetics.styles}</style>`;
      }
    }
  } catch {
    // ignore cosmetic lookup errors
  }

  const popupGuard = `<script>(function(){
try{var n=function(){return null;};Object.defineProperty(window,'open',{value:n,writable:false,configurable:false});}catch(e){try{window.open=function(){return null;};}catch(x){}}
try{window.blur=function(){};}catch(e){}
var adRe=/\\/[0-9a-f]{24,}\\.js|hafisquilts|createlouisville|tagivi|cohunefocused|remrevote|histats|adcheck|disable-devtool|popunder|popads|popcash|monetag|admaven|propeller|onclk|acscdn|adsterra|exoclick|clickadu|tsyndicate/i;
function isExt(u){try{var p=new URL(String(u||''),location.href);return /^https?:$/.test(p.protocol)&&p.origin!==location.origin;}catch(e){return false;}}
document.addEventListener('click',function(ev){
  var a=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;
  if(!a)return;
  var h=a.getAttribute('href')||'';
  var t=(a.getAttribute('target')||'').toLowerCase();
  if(t==='_blank'||adRe.test(h)||isExt(h)){ev.preventDefault();ev.stopPropagation();}
},true);
try{
  var oc=document.createElement.bind(document);
  document.createElement=function(tag,opts){
    var el=oc(tag,opts);
    var lt=String(tag||'').toLowerCase();
    if(lt==='a'){
      var oclk=el.click.bind(el);
      el.click=function(){
        var h=el.getAttribute('href')||el.href||'';
        var t=(el.getAttribute('target')||el.target||'').toLowerCase();
        if(t==='_blank'||adRe.test(h)||isExt(h))return;
        return oclk();
      };
    }
    return el;
  };
}catch(e){}
try{
  new MutationObserver(function(ms){
    for(var i=0;i<ms.length;i++){
      var ns=ms[i].addedNodes;
      for(var j=0;j<ns.length;j++){
        var node=ns[j];
        if(!node||node.nodeType!==1)continue;
        if(node.tagName==='SCRIPT'||node.tagName==='IFRAME'){
          var src=node.getAttribute&&node.getAttribute('src')||'';
          if(src&&adRe.test(src)){node.remove();}
        }
      }
    }
  }).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}
})();</script>`;
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${cosmeticCss}\n${popupGuard}\n</head>`);
  } else {
    html = `${cosmeticCss}\n${popupGuard}\n${html}`;
  }

  return html;
};
