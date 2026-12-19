import { useNavigate } from 'react-router-dom';
import { Play, Plus, Check, ThumbsUp, Info, Star } from 'lucide-react';
import { getPosterUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';

export default function MediaCard({ item, rank = null, historyItem = null, fluid = false }) {
  const navigate = useNavigate();
  const { isInMyList, toggleMyList, isLiked, toggleLike } = useAuth();
  const { openInfo } = useInfoModal();

  const tmdbId = item.tmdbId || item.id;
  const mediaType = item.mediaType || 'movie';
  const inList = isInMyList(tmdbId, mediaType);
  const liked = isLiked(tmdbId, mediaType);

  const handlePlay = (e) => {
    e.stopPropagation();
    if (mediaType === 'anime') {
      const ep = historyItem?.episode || 1;
      navigate(`/watch/anime/${tmdbId}/${ep}`);
    } else if (mediaType === 'tv') {
      const s = historyItem?.season || 1;
      const ep = historyItem?.episode || 1;
      navigate(`/watch/tv/${tmdbId}/${s}/${ep}`);
    } else {
      navigate(`/watch/movie/${tmdbId}`);
    }
  };

  const handleInfo = (e) => {
    e.stopPropagation();
    openInfo(mediaType, tmdbId);
  };

  const handleList = async (e) => {
    e.stopPropagation();
    await toggleMyList({ ...item, id: tmdbId, mediaType });
  };

  const handleLike = async (e) => {
    e.stopPropagation();
    await toggleLike({ ...item, id: tmdbId, mediaType });
  };

  if (rank !== null) {
    return (
      <div
        onClick={handleInfo}
        className="group relative flex items-end shrink-0 cursor-pointer select-none pr-2"
      >
        <span className="top10-number text-[128px] md:text-[152px] font-bold -mr-5 z-0 transition-transform duration-300 group-hover:scale-105">
          {rank}
        </span>
        <div className="relative z-10 w-32 sm:w-36 md:w-40 aspect-[2/3] rounded-xl overflow-hidden bg-[#0d1322] shadow-lg border border-white/10 group-hover:border-cyan-400/50 transition-all duration-300 group-hover:scale-105">
          <img
            src={getPosterUrl(item.posterPath || item.backdropPath, 'w342')}
            alt={item.title}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-2.5 flex flex-col justify-end">
            <p className="text-xs font-bold line-clamp-2 mb-2">{item.title}</p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handlePlay}
                className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 cursor-pointer"
                title="Play"
              >
                <Play className="w-3.5 h-3.5 fill-black ml-0.5" />
              </button>
              <button
                onClick={handleInfo}
                className="w-7 h-7 rounded-full border border-white/60 text-white flex items-center justify-center hover:border-white cursor-pointer"
                title="More Info"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={handleInfo}
      className={`group relative rounded-xl overflow-hidden bg-[#0d1322] border border-white/10 hover:border-cyan-400/50 shadow-lg hover:shadow-cyan-500/10 transition-all duration-300 md:hover:-translate-y-1 md:hover:z-20 cursor-pointer ${
        fluid ? 'w-full' : 'shrink-0 w-[138px] sm:w-44 md:w-48'
      }`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden">
        <img
          src={getPosterUrl(item.posterPath || item.backdropPath, 'w342')}
          alt={item.title}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Top badges */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none">
          <span
            className={`px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded border ${
              mediaType === 'anime'
                ? 'bg-purple-600/85 text-white border-purple-400/30'
                : 'bg-black/75 text-zinc-200 border-white/10'
            }`}
          >
            {mediaType === 'anime' ? 'Anime' : mediaType === 'tv' ? 'Series' : 'Movie'}
          </span>
          {item.voteAverage > 0 && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-black/75 text-amber-400 border border-white/10">
              <Star className="w-2.5 h-2.5 fill-amber-400" />
              {Number(item.voteAverage).toFixed(1)}
            </span>
          )}
        </div>

        {/* Continue watching progress bar */}
        {historyItem && (
          <div className="absolute bottom-0 inset-x-0 bg-black/80 pt-2">
            <div className="px-2 pb-1 flex items-center justify-between text-[11px] text-zinc-300">
              <span className="truncate font-medium">
                {mediaType === 'anime'
                  ? `Ep ${historyItem.episode}`
                  : mediaType === 'tv'
                  ? `S${historyItem.season}:E${historyItem.episode}`
                  : 'Resume'}
              </span>
              <span>{historyItem.progressPercent || 20}%</span>
            </div>
            <div className="w-full h-1 bg-slate-700">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                style={{ width: `${historyItem.progressPercent || 20}%` }}
              />
            </div>
          </div>
        )}

        {/* Hover Action Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-3">
          <h3 className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug mb-1">
            {item.title}
          </h3>
          {item.releaseDate && (
            <p className="text-[11px] text-zinc-300 mb-2.5">
              {item.releaseDate.slice(0, 4)}
            </p>
          )}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePlay}
              className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 transition cursor-pointer"
              title="Play now"
              aria-label={`Play ${item.title}`}
            >
              <Play className="w-4 h-4 fill-black ml-0.5" />
            </button>
            <button
              onClick={handleList}
              className="w-8 h-8 rounded-full bg-zinc-900/90 border border-white/50 text-white flex items-center justify-center hover:border-white transition cursor-pointer"
              title={inList ? 'Remove from My List' : 'Add to My List'}
              aria-label={inList ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
            >
              {inList ? <Check className="w-4 h-4 text-emerald-400" /> : <Plus className="w-4 h-4" />}
            </button>
            <button
              onClick={handleLike}
              className={`w-8 h-8 rounded-full bg-[#090d16]/90 border flex items-center justify-center transition cursor-pointer ${
                liked ? 'border-cyan-400 text-cyan-400' : 'border-white/40 text-white hover:border-white'
              }`}
              title={liked ? 'Liked' : 'Like'}
              aria-label={liked ? `Unlike ${item.title}` : `Like ${item.title}`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-cyan-400' : ''}`} />
            </button>
            <button
              onClick={handleInfo}
              className="ml-auto w-8 h-8 rounded-full bg-zinc-900/90 border border-white/50 text-white flex items-center justify-center hover:border-white transition cursor-pointer"
              title="More Info"
              aria-label={`More info about ${item.title}`}
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
