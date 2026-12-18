import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Spinner from './Spinner';

/**
 * Full-screen launch splash using the StreamFlix logo and single spinner until initial auth settles.
 */
export default function SplashScreen() {
  const { loading: authLoading } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => setMinElapsed(true), 1150);
    return () => clearTimeout(minTimer);
  }, []);

  useEffect(() => {
    if (!minElapsed || authLoading) return undefined;
    setFading(true);
    const hideTimer = setTimeout(() => setDone(true), 420);
    return () => clearTimeout(hideTimer);
  }, [minElapsed, authLoading]);

  if (done) return null;

  return (
    <div
      role="status"
      aria-label="Loading StreamFlix"
      className={`fixed inset-0 z-[10000] bg-[#070a12] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-400 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="w-24 h-24 sm:w-28 sm:h-28 mb-5 rounded-3xl overflow-hidden border border-cyan-400/40 bg-[#0b101b] shadow-2xl shadow-cyan-500/20">
          <img
            src="/logo.webp"
            alt="StreamFlix Logo"
            className="w-full h-full object-cover"
          />
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Stream<span className="text-cyan-400">Flix</span>
        </h1>
        <p className="text-xs uppercase tracking-[0.28em] text-slate-400 mt-1.5 mb-6">
          Cinema &amp; Series Hub
        </p>

        <Spinner />
      </div>
    </div>
  );
}
