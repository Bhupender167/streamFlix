let activeCount = 0;
let installed = false;
const listeners = new Set();

const notify = () => {
  for (const listener of listeners) {
    try {
      listener(activeCount);
    } catch {
      // Ignore subscriber UI errors
    }
  }
};

const isTrackableUrl = (rawUrl) => {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (/^(data|blob|about|chrome-extension|moz-extension):/i.test(url)) {
    return false;
  }
  return true;
};

/**
 * Increment active internet request count and return an idempotent completion callback.
 */
export const beginNetworkRequest = () => {
  let finished = false;
  activeCount += 1;
  notify();

  return () => {
    if (finished) return;
    finished = true;
    activeCount = Math.max(0, activeCount - 1);
    notify();
  };
};

export const getActiveRequestCount = () => activeCount;

export const subscribeNetworkActivity = (listener) => {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  listener(activeCount);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Wrap browser fetch and XMLHttpRequest once so every HTTP/API call is reflected globally.
 */
export const installNetworkTracker = () => {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  if (typeof window.fetch === 'function') {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url =
        typeof input === 'string'
          ? input
          : typeof URL !== 'undefined' && input instanceof URL
          ? input.href
          : input?.url || '';
      if (!isTrackableUrl(url)) {
        return nativeFetch(input, init);
      }
      const finish = beginNetworkRequest();
      try {
        return await nativeFetch(input, init);
      } finally {
        finish();
      }
    };
  }

  if (typeof XMLHttpRequest !== 'undefined') {
    const nativeOpen = XMLHttpRequest.prototype.open;
    const nativeSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__sfTrackUrl = String(url || '');
      return nativeOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.send = function (...args) {
      if (!isTrackableUrl(this.__sfTrackUrl)) {
        return nativeSend.apply(this, args);
      }
      const finish = beginNetworkRequest();
      this.addEventListener('loadend', finish, { once: true });
      this.addEventListener('error', finish, { once: true });
      this.addEventListener('abort', finish, { once: true });
      try {
        return nativeSend.apply(this, args);
      } catch (err) {
        finish();
        throw err;
      }
    };
  }
};

installNetworkTracker();
