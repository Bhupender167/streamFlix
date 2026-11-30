import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Info, Plus, Check, Volume2, VolumeX, Star } from 'lucide-react';
import { getBackdropUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';

export default function HeroBillboard({ hero }) {
  const navigate = useNavigate();
  const { isInMyList, toggleMyList } = useAuth();
  const { openInfo } = useInfoModal();
  const [playTrailer, setPlayTrailer] = useState(false);
  const [muted, setMuted] = useState(true);

  if (!hero) {
    return (
      <div className="relative h-[75vh] md:h-[86vh] w-full bg-zinc-900 animate-pulse" />
    );
  }

  const inList = isInMyList(hero.id, hero.mediaType);

  const handlePlay = () => {
    if (hero.mediaType === 'tv') {
      navigate(`/watch/tv/${hero.id}/1/1`);
    } else {
      navigate(`/watch/movie/${hero.id}`);
    }
  };

  return (
    <div className="relative min-h-[500px] h-[72vh] sm:h-[80vh] md:h-[88vh] w-full overflow-hidden">
      {/* Backdrop or Trailer */}
      {playTrailer && hero.trailerKey ? (
        <div className="absolute inset-0 bg-black overflow-hidden">
          <iframe
            className="w-full h-full scale-125 pointer-events-none"
            src={`https://www.youtube.com/embed/${hero.trailerKey}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${hero.trailerKey}&modestbranding=1&rel=0`}
            title={hero.title}
            allow="autoplay; encrypted-media"
          />
        </div>
      ) : (
        <img
          src={getBackdropUrl(hero.backdropPath, 'original')}
          alt={hero.title}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      {/* Cinematic Vignette Gradients */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/70 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/25 to-black/45" />

      {/* Content */}
      <div className="relative z-10 max-w-[1600px] mx-auto h-full px-4 sm:px-6 md:px-10 flex flex-col justify-end pb-14 sm:pb-20 md:pb-24 pt-20">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 mb-2.5 sm:mb-3">
            <span className="px-2 py-0.5 bg-[#E50914] text-white text-[10px] sm:text-[11px] font-extrabold uppercase tracking-widest rounded-sm">
              Featured {hero.mediaType === 'tv' ? 'Series' : 'Movie'}
            </span>
            {hero.voteAverage > 0 && (
              <span className="flex items-center gap-1 text-xs font-semibold text-amber-400 bg-black/60 px-2 py-0.5 rounded">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                {hero.voteAverage} TMDB
              </span>
            )}
            {hero.releaseDate && (
              <span className="text-xs text-zinc-300 font-medium">
                {hero.releaseDate.slice(0, 4)}
              </span>
            )}
            {hero.numberOfSeasons && (
              <span className="text-xs text-zinc-300 font-medium">
                {hero.numberOfSeasons} Seasons
              </span>
            )}
          </div>

          <h1 className="font-display text-4xl sm:text-6xl md:text-7xl text-white leading-[0.95] drop-shadow-xl mb-3 sm:mb-4">
            {hero.title}
          </h1>

          {hero.tagline && (
            <p className="hidden sm:block text-sm text-zinc-200 font-medium italic mb-2 drop-shadow">
              "{hero.tagline}"
            </p>
          )}

          <p className="text-xs sm:text-sm md:text-base text-zinc-200 line-clamp-2 sm:line-clamp-3 leading-relaxed mb-5 sm:mb-6 drop-shadow">
            {hero.overview}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              onClick={handlePlay}
              className="inline-flex items-center gap-2 px-5 sm:px-7 py-2.5 sm:py-3 rounded bg-white hover:bg-zinc-200 text-black font-bold text-xs sm:text-sm md:text-base transition shadow-lg cursor-pointer"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-black" />
              Play Now
            </button>

            <button
              onClick={() => openInfo(hero.mediaType, hero.id)}
              className="inline-flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded bg-zinc-600/75 hover:bg-zinc-600 text-white font-semibold text-xs sm:text-sm md:text-base backdrop-blur-md transition cursor-pointer"
            >
              <Info className="w-4 h-4 sm:w-5 sm:h-5" />
              More Info
            </button>

            <button
              onClick={() => toggleMyList(hero)}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded bg-black/60 hover:bg-black/80 border border-white/30 text-white font-medium text-xs sm:text-sm transition cursor-pointer"
            >
              {inList ? <Check className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" /> : <Plus className="w-4 h-4 sm:w-5 sm:h-5" />}
              {inList ? 'In My List' : 'My List'}
            </button>

            {hero.trailerKey && (
              <button
                onClick={() => setPlayTrailer((prev) => !prev)}
                className="hidden sm:inline-flex items-center gap-2 px-4 py-3 rounded bg-black/60 hover:bg-black/80 border border-white/30 text-zinc-200 text-sm transition cursor-pointer"
              >
                {playTrailer ? 'Show Poster' : 'Preview Trailer'}
              </button>
            )}

            {playTrailer && (
              <button
                onClick={() => setMuted((prev) => !prev)}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/50 bg-black/50 flex items-center justify-center hover:border-white cursor-pointer"
                title={muted ? 'Unmute trailer' : 'Mute trailer'}
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
