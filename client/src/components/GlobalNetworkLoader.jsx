import { useEffect, useRef, useState } from 'react';
import { subscribeNetworkActivity } from '../utils/networkActivity';

/**
 * Global non-blocking loader shown whenever any internet/API request is in flight.
 */
export default function GlobalNetworkLoader() {
  const [activeCount, setActiveCount] = useState(0);
  const [visible, setVisible] = useState(false);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    const unsubscribe = subscribeNetworkActivity((count) => {
      setActiveCount(count);
      if (count > 0) {
        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        setVisible(true);
      } else if (!hideTimerRef.current) {
        hideTimerRef.current = setTimeout(() => {
          hideTimerRef.current = null;
          setVisible(false);
        }, 150);
      }
    });

    return () => {
      unsubscribe();
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, []);

  if (!visible) return null;

  return (
    <div role="status" aria-live="polite" aria-label="Loading network request" className="pointer-events-none">
      {/* Top glowing progress bar */}
      <div className="fixed top-0 inset-x-0 h-[3px] z-[9999] overflow-hidden bg-indigo-500/15">
        <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-sky-400 shadow-[0_0_14px_rgba(34,211,238,0.85)] animate-network-slide" />
      </div>

      {/* Compact Midnight Aurora spinner pill */}
      <div className="fixed bottom-5 right-5 z-[9998] flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#0b101b]/90 backdrop-blur-xl border border-cyan-400/30 shadow-2xl shadow-black/60">
        <span className="w-4 h-4 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 animate-spin shrink-0" />
        <span className="text-xs font-medium tracking-wide text-slate-100">
          {activeCount > 1 ? `Loading (${activeCount})...` : 'Loading...'}
        </span>
      </div>
    </div>
  );
}
