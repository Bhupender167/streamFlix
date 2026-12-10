import { Play } from 'lucide-react';
import { useInfoModal } from '../context/InfoModalContext';
import { getBackdropUrl } from '../utils/api';

/**
 * Full-screen transition loader shown from the moment Play is clicked in the Info Panel
 * until the lazy WatchPage route mounts and renders the video player.
 */
export default function PlayNavigationLoader() {
  const { playTransition } = useInfoModal();

  if (!playTransition) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Opening video player"
      className="fixed inset-0 z-[9995] bg-[#070a12] flex flex-col items-center justify-center overflow-hidden"
    >
      {playTransition.backdropPath && (
        <img
          src={getBackdropUrl(playTransition.backdropPath, 'w1280')}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-20 blur-md scale-105"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#070a12] via-[#070a12]/80 to-[#070a12]/90" />

      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-md">
        <div className="relative w-20 h-20 sm:w-24 sm:h-24 mb-5 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-cyan-500/25 blur-xl animate-pulse" />
          <div className="absolute inset-0 rounded-full border-[3px] border-white/10" />
          <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-cyan-400 border-r-indigo-400/80 animate-spin" />
          <div
            className="absolute inset-2.5 rounded-full border-[2.5px] border-transparent border-b-white/80 border-l-white/40 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '1.1s' }}
          />
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-lg shadow-cyan-500/40 flex items-center justify-center">
            <Play className="w-4 h-4 fill-white text-white ml-0.5" />
          </div>
        </div>

        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-cyan-400 mb-1.5">
          Opening Video Player
        </p>
        <h3 className="font-display text-lg sm:text-2xl font-bold text-white line-clamp-2">
          {playTransition.title}
        </h3>
        {playTransition.subtitle && (
          <p className="text-xs sm:text-sm text-slate-300 mt-1">{playTransition.subtitle}</p>
        )}
      </div>
    </div>
  );
}
