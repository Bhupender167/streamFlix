import { useState, useRef, useEffect } from 'react';
import { Shield, ShieldOff, Lock, ShieldAlert, Ban, EyeOff, Plus, Trash2, RotateCcw, ChevronRight } from 'lucide-react';
import { useShields } from '../context/ShieldContext';

export default function ShieldBadge({ compact = false }) {
  const {
    config,
    stats,
    toggleMaster,
    updateSetting,
    addCustomDomain,
    removeCustomDomain,
    resetStats,
  } = useShields();

  const [open, setOpen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [domainInput, setDomainInput] = useState('');
  const wrapRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleAddDomain = (e) => {
    e.preventDefault();
    if (!domainInput.trim()) return;
    addCustomDomain(domainInput);
    setDomainInput('');
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={config.enabled ? 'StreamFlix Shields UP' : 'StreamFlix Shields DOWN'}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-2.5 py-1.5 text-xs'
        } ${
          config.enabled
            ? 'bg-orange-500/15 border-orange-500/45 text-orange-300 hover:bg-orange-500/25'
            : 'bg-zinc-800/90 border-white/15 text-zinc-400 hover:text-white'
        }`}
      >
        {config.enabled ? (
          <Shield className="w-3.5 h-3.5 text-orange-400 shrink-0" />
        ) : (
          <ShieldOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
        )}
        <span className="font-semibold hidden sm:inline">
          {config.enabled ? 'Shields UP' : 'Shields OFF'}
        </span>
        {stats.totalBlocked > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[10px] font-bold leading-4">
            {stats.totalBlocked}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2.5 w-[calc(100vw-24px)] sm:w-80 bg-[#16171d]/98 border border-white/15 rounded-xl shadow-2xl p-4 z-50 backdrop-blur-xl text-left">
          {/* Header & Master Switch */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  config.enabled ? 'bg-orange-500/20 text-orange-400' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {config.enabled ? <Shield className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
              </div>
              <div>
                <p className="text-sm font-bold text-white leading-tight">StreamFlix Shields</p>
                <p className="text-[11px] text-zinc-400">
                  {config.enabled ? 'UP — Ad & Popup Engine Active' : 'DOWN — Protection Paused'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMaster}
              aria-label="Toggle Shields"
              className={`w-11 h-6 rounded-full transition relative cursor-pointer ${
                config.enabled ? 'bg-orange-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                  config.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Big Counter */}
          <div className="py-3 flex items-center justify-between border-b border-white/10">
            <div>
              <p className="text-2xl font-extrabold text-white leading-none">{stats.totalBlocked}</p>
              <p className="text-[11px] text-zinc-400 mt-1">
                Trackers, ads &amp; popups blocked
              </p>
              <p className="text-[10px] text-orange-300/90 mt-1 font-medium">
                Engine: {stats.engineLabel || 'Loading Brave Filter Lists...'}
              </p>
            </div>
            {stats.totalBlocked > 0 && (
              <button
                type="button"
                onClick={resetStats}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] text-zinc-300 cursor-pointer"
                title="Reset counters"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          {/* Granular Controls */}
          <div className={`py-3 space-y-2.5 ${!config.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-xs text-zinc-200">
                <Ban className="w-3.5 h-3.5 text-orange-400" />
                Block Trackers &amp; Ad Scripts
              </span>
              <input
                type="checkbox"
                checked={config.blockAdsTrackers}
                onChange={(e) => updateSetting('blockAdsTrackers', e.target.checked)}
                className="accent-orange-500 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-xs text-zinc-200">
                <Lock className="w-3.5 h-3.5 text-orange-400" />
                Block Popups &amp; Redirects
              </span>
              <input
                type="checkbox"
                checked={config.blockPopups}
                onChange={(e) => updateSetting('blockPopups', e.target.checked)}
                className="accent-orange-500 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer" title="Some video players refuse playback when iframe sandbox is enabled">
              <span className="flex items-center gap-2 text-xs text-zinc-200">
                <ShieldAlert className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>
                  Strict Iframe Sandbox
                  <span className="block text-[10px] text-zinc-400">May trigger sandbox warning on some servers</span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={Boolean(config.strictSandbox)}
                onChange={(e) => updateSetting('strictSandbox', e.target.checked)}
                className="accent-orange-500 w-4 h-4 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-xs text-zinc-200">
                <EyeOff className="w-3.5 h-3.5 text-orange-400" />
                Cosmetic Element Hiding
              </span>
              <input
                type="checkbox"
                checked={config.cosmeticFiltering}
                onChange={(e) => updateSetting('cosmeticFiltering', e.target.checked)}
                className="accent-orange-500 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          {/* Custom Blocklist */}
          <form onSubmit={handleAddDomain} className="flex items-center gap-1.5 pt-2 border-t border-white/10">
            <input
              type="text"
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              placeholder="Block custom domain (e.g. ads.site)"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-zinc-900 border border-white/15 text-[11px] text-white outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              className="p-1.5 rounded bg-orange-500 hover:bg-orange-600 text-white cursor-pointer"
              title="Add to blocklist"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {(config.customBlockedDomains || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {config.customBlockedDomains.map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 text-[10px] text-zinc-200"
                >
                  {d}
                  <button
                    type="button"
                    onClick={() => removeCustomDomain(d)}
                    className="text-zinc-400 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Blocked Activity Toggle */}
          <div className="pt-2.5 mt-2.5 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowLog((prev) => !prev)}
              className="w-full flex items-center justify-between text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
            >
              <span>
                Blocked Activity ({stats.adsBlocked} ads • {stats.trackersBlocked} trackers • {stats.popupsBlocked} popups)
              </span>
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showLog ? 'rotate-90' : ''}`} />
            </button>

            {showLog && (
              <div className="mt-2 max-h-36 overflow-y-auto space-y-1 text-[10px]">
                {stats.recent.length === 0 ? (
                  <p className="text-zinc-500 py-1">No blocked requests recorded yet.</p>
                ) : (
                  stats.recent.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white/5"
                    >
                      <span className="text-zinc-200 truncate">{item.host}</span>
                      <span className="shrink-0 uppercase text-orange-400 font-bold">
                        {item.category}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
