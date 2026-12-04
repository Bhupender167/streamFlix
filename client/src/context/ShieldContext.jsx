import { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_SHIELD_CONFIG,
  installAdBlockEngine,
  updateShieldConfig,
  subscribeShieldStats,
  resetShieldStats,
  getIframeSandboxAttr,
  getShieldStats,
} from '../utils/adBlocker';

const STORAGE_KEY = 'streamflix_shields_config_v1';

const ShieldContext = createContext(null);

const loadStoredConfig = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SHIELD_CONFIG;
    return { ...DEFAULT_SHIELD_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SHIELD_CONFIG;
  }
};

export function ShieldProvider({ children }) {
  const [config, setConfig] = useState(loadStoredConfig);
  const [stats, setStats] = useState(getShieldStats);

  useEffect(() => {
    installAdBlockEngine(config);
    const unsub = subscribeShieldStats(setStats);
    return unsub;
  }, []);

  useEffect(() => {
    updateShieldConfig(config);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  const toggleMaster = () =>
    setConfig((prev) => ({ ...prev, enabled: !prev.enabled }));

  const updateSetting = (key, value) =>
    setConfig((prev) => ({ ...prev, [key]: value }));

  const addCustomDomain = (domain) => {
    const clean = String(domain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!clean) return;
    setConfig((prev) => ({
      ...prev,
      customBlockedDomains: Array.from(new Set([...(prev.customBlockedDomains || []), clean])),
    }));
  };

  const removeCustomDomain = (domain) => {
    setConfig((prev) => ({
      ...prev,
      customBlockedDomains: (prev.customBlockedDomains || []).filter((d) => d !== domain),
    }));
  };

  const sandboxAttr = getIframeSandboxAttr(config);

  return (
    <ShieldContext.Provider
      value={{
        config,
        stats,
        sandboxAttr,
        toggleMaster,
        updateSetting,
        addCustomDomain,
        removeCustomDomain,
        resetStats: resetShieldStats,
      }}
    >
      {children}
    </ShieldContext.Provider>
  );
}

export const useShields = () => {
  const ctx = useContext(ShieldContext);
  if (!ctx) throw new Error('useShields must be used inside ShieldProvider');
  return ctx;
};
