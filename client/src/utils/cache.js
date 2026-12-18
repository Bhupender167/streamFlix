const STORAGE_PREFIX = 'sf_cache_v1:';
const MAX_RAM_ENTRIES = 250;
const MAX_STORAGE_BYTES = 180 * 1024; // Avoid blowing 5MB localStorage quota with giant payloads

const ramStore = new Map();
const inflight = new Map();

const safeStorage = () => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage disabled (private mode / sandbox)
  }
  return null;
};

const pruneStorageCache = (storage, removeCount = 12) => {
  try {
    const entries = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || !k.startsWith(STORAGE_PREFIX)) continue;
      let expiresAt = 0;
      try {
        expiresAt = JSON.parse(storage.getItem(k) || '{}').expiresAt || 0;
      } catch {
        expiresAt = 0;
      }
      entries.push({ key: k, expiresAt });
    }
    entries.sort((a, b) => a.expiresAt - b.expiresAt);
    const now = Date.now();
    let removed = 0;
    for (const item of entries) {
      if (item.expiresAt <= now || removed < removeCount) {
        storage.removeItem(item.key);
        removed += 1;
      }
    }
  } catch {
    // Ignore storage cleanup errors
  }
};

export const buildCacheKey = (namespace, params = {}) => {
  const entries = Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.length ? `${namespace}:${JSON.stringify(entries)}` : String(namespace);
};

export const getCache = (key) => {
  const now = Date.now();

  // 1. Check L1 RAM cache
  const ramHit = ramStore.get(key);
  if (ramHit) {
    if (ramHit.expiresAt > now) {
      // Refresh LRU position
      ramStore.delete(key);
      ramStore.set(key, ramHit);
      return ramHit.value;
    }
    ramStore.delete(key);
  }

  // 2. Check L2 localStorage cache and warm RAM on hit
  const storage = safeStorage();
  if (!storage) return undefined;

  const storageKey = `${STORAGE_PREFIX}${key}`;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.expiresAt || parsed.expiresAt <= now) {
      storage.removeItem(storageKey);
      return undefined;
    }
    setRamEntry(key, parsed.value, parsed.expiresAt);
    return parsed.value;
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore
    }
    return undefined;
  }
};

const setRamEntry = (key, value, expiresAt) => {
  if (ramStore.has(key)) {
    ramStore.delete(key);
  } else if (ramStore.size >= MAX_RAM_ENTRIES) {
    const oldestKey = ramStore.keys().next().value;
    if (oldestKey !== undefined) ramStore.delete(oldestKey);
  }
  ramStore.set(key, { value, expiresAt });
};

export const setCache = (key, value, ttlMs = 15 * 60 * 1000, { persist = true } = {}) => {
  const expiresAt = Date.now() + Math.max(1000, ttlMs);
  setRamEntry(key, value, expiresAt);

  if (!persist) return;
  const storage = safeStorage();
  if (!storage) return;

  const storageKey = `${STORAGE_PREFIX}${key}`;
  try {
    const serialized = JSON.stringify({ value, expiresAt });
    if (serialized.length > MAX_STORAGE_BYTES) return;
    storage.setItem(storageKey, serialized);
  } catch {
    pruneStorageCache(storage);
    try {
      const serialized = JSON.stringify({ value, expiresAt });
      if (serialized.length <= MAX_STORAGE_BYTES) {
        storage.setItem(storageKey, serialized);
      }
    } catch {
      // Ignore persistent storage quota failure; RAM entry remains intact
    }
  }
};

export const clearAppCache = () => {
  ramStore.clear();
  const storage = safeStorage();
  if (!storage) return;
  try {
    const toRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) toRemove.push(k);
    }
    toRemove.forEach((k) => storage.removeItem(k));
  } catch {
    // Ignore
  }
};

export const cachedFetch = async (
  key,
  fetcher,
  { ttlMs = 15 * 60 * 1000, persist = true, shouldCache = (v) => v != null } = {}
) => {
  const cached = getCache(key);
  if (cached !== undefined) return cached;

  if (inflight.has(key)) {
    return inflight.get(key);
  }

  const pending = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      if (shouldCache(result)) {
        setCache(key, result, ttlMs, { persist });
      }
      return result;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, pending);
  return pending;
};
