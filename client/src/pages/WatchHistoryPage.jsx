import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { History, Play, Info, Trash2, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';
import { getBackdropUrl, getPosterUrl } from '../utils/api';

export default function WatchHistoryPage() {
  const { watchHistory, removeHistoryItem, clearWatchHistory } = useAuth();
  const { openInfo } = useInfoModal();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = watchHistory.filter((item) =>
    filter === 'all' ? true : item.mediaType === filter
  );

  const handleResume = (entry) => {
    if (entry.mediaType === 'anime') {
      navigate(`/watch/anime/${entry.tmdbId}/${entry.episode || 1}`);
    } else if (entry.mediaType === 'tv') {
      navigate(`/watch/tv/${entry.tmdbId}/${entry.season || 1}/${entry.episode || 1}`);
    } else {
      navigate(`/watch/movie/${entry.tmdbId}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#070a12] pt-24 pb-16 px-4 md:px-10 max-w-[1400px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 mb-1">
            <History className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-widest">Activity Log</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Watch History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Resume where you left off or review everything you have watched.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'movie', label: 'Movies' },
            { id: 'tv', label: 'TV Series' },
            { id: 'anime', label: 'Anime' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-black'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {watchHistory.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-2 ml-2">
                <button
                  onClick={async () => {
                    await clearWatchHistory();
                    setConfirmClear(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded bg-zinc-700 text-white text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="ml-2 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-800 hover:bg-red-950/70 border border-white/10 hover:border-red-500/40 text-xs text-zinc-300 hover:text-red-300 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear History
              </button>
            )
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-white/10 rounded-xl bg-white/[0.02]">
          <Clock className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-white mb-1">No watch history yet</h2>
          <p className="text-sm text-zinc-400 mb-5">
            Movies and series you watch will automatically appear here.
          </p>
          <Link
            to="/"
            className="inline-block px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-sm font-semibold transition"
          >
            Start Watching
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <div
              key={entry._id}
              className="group flex flex-col sm:flex-row items-stretch sm:items-center gap-4 bg-[#0d1322] hover:bg-[#131c31] border border-white/10 rounded-xl p-3.5 transition"
            >
              <div
                onClick={() => handleResume(entry)}
                className="relative w-full sm:w-48 aspect-video rounded-lg overflow-hidden bg-zinc-900 shrink-0 cursor-pointer"
              >
                <img
                  src={
                    entry.backdropPath
                      ? getBackdropUrl(entry.backdropPath, 'w500')
                      : getPosterUrl(entry.posterPath, 'w342')
                  }
                  alt={entry.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center">
                    <Play className="w-5 h-5 fill-black ml-0.5" />
                  </div>
                </div>
                <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-700">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                    style={{ width: `${entry.progressPercent || 20}%` }}
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full ${
                      entry.mediaType === 'anime'
                        ? 'bg-purple-500/20 text-purple-300'
                        : 'bg-cyan-500/20 text-cyan-300'
                    }`}
                  >
                    {entry.mediaType === 'anime'
                      ? 'Anime'
                      : entry.mediaType === 'tv'
                      ? 'TV Series'
                      : 'Movie'}
                  </span>
                  {entry.mediaType === 'anime' && (
                    <span className="text-xs font-semibold text-zinc-200 bg-white/10 px-2 py-0.5 rounded">
                      Episode {entry.episode}
                    </span>
                  )}
                  {entry.mediaType === 'tv' && (
                    <span className="text-xs font-semibold text-zinc-200 bg-white/10 px-2 py-0.5 rounded">
                      Season {entry.season} &bull; Episode {entry.episode}
                    </span>
                  )}
                  <span className="text-xs text-zinc-400">
                    {new Date(entry.watchedAt).toLocaleString()}
                  </span>
                </div>

                <h3
                  onClick={() => openInfo(entry.mediaType, entry.tmdbId)}
                  className="text-base sm:text-lg font-bold text-white hover:underline cursor-pointer truncate"
                >
                  {entry.title}
                </h3>

                {entry.episodeTitle && (
                  <p className="text-xs text-zinc-300 mt-0.5 truncate">
                    Episode: {entry.episodeTitle}
                  </p>
                )}

                <p className="text-xs text-zinc-400 mt-1">
                  Progress: {entry.progressPercent || 20}%
                  {entry.genres?.length ? ` • ${entry.genres.slice(0, 3).join(', ')}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleResume(entry)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-white hover:bg-zinc-200 text-black text-xs font-bold transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-black" />
                  Resume
                </button>
                <button
                  onClick={() => openInfo(entry.mediaType, entry.tmdbId)}
                  className="p-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-zinc-200 transition cursor-pointer"
                  title="Title Info Panel"
                >
                  <Info className="w-4 h-4" />
                </button>
                <button
                  onClick={() => removeHistoryItem(entry._id)}
                  className="p-2 rounded bg-zinc-800 hover:bg-red-950/70 border border-white/10 text-zinc-400 hover:text-red-400 transition cursor-pointer"
                  title="Remove from history"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
