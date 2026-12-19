import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Play,
  Plus,
  Check,
  ThumbsUp,
  Star,
  Clock,
  Calendar,
  Film,
  Tv,
  ChevronDown,
} from 'lucide-react';
import api, { getBackdropUrl, getPosterUrl } from '../utils/api';
import {
  isDirectTMDBPreferred,
  tryDirectTMDBDetails,
  tryDirectTMDBSeason,
} from '../utils/tmdbDirect';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';
import Spinner from './Spinner';

export default function InfoModal() {
  const { modalTarget, closeInfo, openInfo, playTransition, startPlayTransition } = useInfoModal();
  const { isInMyList, toggleMyList, isLiked, toggleLike, watchHistory } = useAuth();
  const navigate = useNavigate();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [episodes, setEpisodes] = useState([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [activeTrailerKey, setActiveTrailerKey] = useState(null);

  useEffect(() => {
    if (!modalTarget) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeInfo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalTarget, closeInfo]);

  useEffect(() => {
    if (!modalTarget) {
      setDetails(null);
      setActiveTrailerKey(null);
      return;
    }

    let cancelled = false;
    const loadDetails = async () => {
      setLoading(true);
      setActiveTrailerKey(null);
      setEpisodes([]);
      try {
        let data = null;
        if (modalTarget.mediaType === 'anime') {
          const res = await api.get(`/anilist/details/${modalTarget.id}`);
          data = res.data;
        } else {
          if (isDirectTMDBPreferred()) {
            try {
              data = await tryDirectTMDBDetails(modalTarget.mediaType, modalTarget.id);
            } catch {
              // fall through
            }
          }
          if (!data) {
            const res = await api.get(`/tmdb/details/${modalTarget.mediaType}/${modalTarget.id}`);
            data = res.data;
            if (data?.fallback) {
              try {
                data = await tryDirectTMDBDetails(modalTarget.mediaType, modalTarget.id);
              } catch {
                // keep fallback
              }
            }
          }
        }
        if (!cancelled) {
          setDetails(data);
          if (data.mediaType === 'anime') {
            setEpisodes(data.episodes || []);
          } else if (data.mediaType === 'tv' && data.seasons?.length > 0) {
            const existingHistory = watchHistory.find(
              (h) => Number(h.tmdbId) === Number(data.id) && h.mediaType === 'tv'
            );
            const initialSeason = existingHistory?.season || data.seasons[0].seasonNumber || 1;
            setSelectedSeason(initialSeason);
          }
        }
      } catch (err) {
        console.error('Failed to load info panel:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadDetails();

    return () => {
      cancelled = true;
    };
  }, [modalTarget]);

  useEffect(() => {
    if (!details || details.mediaType !== 'tv') return;
    let cancelled = false;
    const loadSeason = async () => {
      setLoadingEpisodes(true);
      try {
        let data = null;
        if (isDirectTMDBPreferred()) {
          try {
            data = await tryDirectTMDBSeason(details.id, selectedSeason);
          } catch {
            // fall through
          }
        }
        if (!data) {
          const res = await api.get(`/tmdb/tv/${details.id}/season/${selectedSeason}`);
          data = res.data;
          if (data?.fallback) {
            try {
              data = await tryDirectTMDBSeason(details.id, selectedSeason);
            } catch {
              // keep fallback
            }
          }
        }
        if (!cancelled) {
          setEpisodes(data.episodes || []);
        }
      } catch (err) {
        console.error('Failed to load episodes:', err);
      } finally {
        if (!cancelled) setLoadingEpisodes(false);
      }
    };
    loadSeason();
    return () => {
      cancelled = true;
    };
  }, [details?.id, details?.mediaType, selectedSeason]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeInfo();
    };
    if (modalTarget) {
      window.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [modalTarget, closeInfo]);

  if (!modalTarget) return null;

  const historyMatch = details
    ? watchHistory.find(
        (h) => Number(h.tmdbId) === Number(details.id) && h.mediaType === details.mediaType
      )
    : null;

  const inList = details ? isInMyList(details.id, details.mediaType) : false;
  const liked = details ? isLiked(details.id, details.mediaType) : false;

  const navigateToWatch = (targetPath, subtitle = '') => {
    if (!details || playTransition) return;
    startPlayTransition({
      targetPath,
      title: details.title,
      subtitle,
      backdropPath: details.backdropPath || details.posterPath,
    });
    closeInfo();
    navigate(targetPath);
  };

  const handlePlayMain = () => {
    if (!details) return;
    if (details.mediaType === 'anime') {
      const ep = historyMatch?.episode || 1;
      navigateToWatch(`/watch/anime/${details.id}/${ep}`, `Episode ${ep}`);
    } else if (details.mediaType === 'tv') {
      const s = historyMatch?.season || selectedSeason || 1;
      const e = historyMatch?.episode || 1;
      navigateToWatch(`/watch/tv/${details.id}/${s}/${e}`, `Season ${s} • Episode ${e}`);
    } else {
      navigateToWatch(`/watch/movie/${details.id}`);
    }
  };

  const handlePlayEpisode = (seasonNum, epNum) => {
    if (!details) return;
    if (details.mediaType === 'anime') {
      navigateToWatch(`/watch/anime/${details.id}/${epNum}`, `Episode ${epNum}`);
    } else {
      navigateToWatch(`/watch/tv/${details.id}/${seasonNum}/${epNum}`, `Season ${seasonNum} • Episode ${epNum}`);
    }
  };

  const matchPercent = details?.voteAverage ? Math.min(99, Math.round(details.voteAverage * 10 + 8)) : 92;

  return (
    <div
      onClick={closeInfo}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto flex justify-center items-start p-0 sm:py-8 sm:px-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={details?.title || 'Title Details'}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl min-h-screen sm:min-h-0 bg-[#0d1322] rounded-none sm:rounded-2xl overflow-hidden shadow-2xl border-0 sm:border sm:border-white/10"
      >
        <button
          onClick={closeInfo}
          aria-label="Close Info Panel"
          className="fixed sm:absolute top-3 right-3 sm:top-4 sm:right-4 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#070a12]/90 hover:bg-white hover:text-black text-white flex items-center justify-center border border-white/20 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {loading || !details ? (
          <Spinner className="py-28" />
        ) : (
          <>
            {/* Hero Banner or Trailer Player */}
            <div className="relative h-64 sm:h-96 w-full bg-black">
              {activeTrailerKey ? (
                <iframe
                  className="w-full h-full"
                  src={`https://www.youtube.com/embed/${activeTrailerKey}?autoplay=1&rel=0`}
                  title="Trailer"
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                />
              ) : (
                <>
                  <img
                    src={getBackdropUrl(details.backdropPath || details.posterPath, 'original')}
                    alt={details.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d1322] via-[#0d1322]/45 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6">
                    <div className="flex items-center gap-2 mb-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white rounded-full ${
                          details.mediaType === 'anime' ? 'bg-purple-600' : 'bg-gradient-to-r from-indigo-500 to-cyan-500'
                        }`}
                      >
                        {details.mediaType === 'tv' || details.mediaType === 'anime' ? (
                          <Tv className="w-3 h-3" />
                        ) : (
                          <Film className="w-3 h-3" />
                        )}
                        {details.mediaType === 'anime'
                          ? 'Anime'
                          : details.mediaType === 'tv'
                          ? 'TV Series'
                          : 'Movie'}
                      </span>
                      {details.status && (
                        <span className="px-2 py-0.5 text-[10px] sm:text-[11px] font-medium bg-black/70 text-zinc-300 rounded border border-white/15">
                          {details.status}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-2xl sm:text-4xl font-bold text-white drop-shadow-lg mb-3 sm:mb-4 line-clamp-2">
                      {details.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <button
                        onClick={handlePlayMain}
                        disabled={Boolean(playTransition)}
                        className="inline-flex items-center gap-2 px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 disabled:opacity-75 text-white font-bold text-xs sm:text-sm transition shadow-lg shadow-indigo-500/25 cursor-pointer"
                      >
                        {playTransition ? (
                          <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                        ) : (
                          <Play className="w-4 h-4 fill-white" />
                        )}
                        {playTransition
                          ? 'Opening Player...'
                          : historyMatch
                          ? details.mediaType === 'anime'
                            ? `Resume Ep ${historyMatch.episode}`
                            : details.mediaType === 'tv'
                            ? `Resume S${historyMatch.season}:E${historyMatch.episode}`
                            : 'Resume Movie'
                          : 'Watch Now'}
                      </button>

                      <button
                        onClick={() => toggleMyList(details)}
                        className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-medium transition cursor-pointer"
                      >
                        {inList ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" /> Saved
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4" /> Save
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => toggleLike(details)}
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition cursor-pointer ${
                          liked
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-400'
                            : 'bg-slate-900/80 border-white/30 text-white hover:border-white'
                        }`}
                        title={liked ? 'Remove Like' : 'I like this'}
                      >
                        <ThumbsUp className={`w-4 h-4 ${liked ? 'fill-cyan-400' : ''}`} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
              {/* Two-column metadata + overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-emerald-400 font-bold">{matchPercent}% Match</span>
                    {details.releaseDate && (
                      <span className="flex items-center gap-1 text-zinc-300">
                        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                        {details.releaseDate.slice(0, 4)}
                      </span>
                    )}
                    <span className="px-2 py-0.5 text-xs border border-zinc-500 text-zinc-200 rounded-sm">
                      {details.maturityRating || 'PG-13'}
                    </span>
                    {details.runtime && (
                      <span className="flex items-center gap-1 text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        {details.runtime}m
                      </span>
                    )}
                    {details.numberOfSeasons && (
                      <span className="text-zinc-300 font-medium">
                        {details.numberOfSeasons} Season{details.numberOfSeasons > 1 ? 's' : ''} &bull;{' '}
                        {details.numberOfEpisodes} Episodes
                      </span>
                    )}
                    {details.voteAverage > 0 && (
                      <span className="flex items-center gap-1 text-amber-400 font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        {details.voteAverage} ({details.voteCount?.toLocaleString()})
                      </span>
                    )}
                  </div>

                  {details.tagline && (
                    <p className="text-sm text-zinc-400 italic">"{details.tagline}"</p>
                  )}

                  <p className="text-sm md:text-[15px] text-zinc-200 leading-relaxed">
                    {details.overview || 'No synopsis available for this title.'}
                  </p>
                </div>

                <div className="space-y-2.5 text-xs sm:text-sm bg-white/[0.03] border border-white/10 rounded-lg p-4">
                  {details.genres?.length > 0 && (
                    <div>
                      <span className="text-zinc-400">Genres: </span>
                      <span className="text-zinc-100">
                        {details.genres.map((g) => g.name).join(', ')}
                      </span>
                    </div>
                  )}
                  {details.creators?.length > 0 && (
                    <div>
                      <span className="text-zinc-400">Created by: </span>
                      <span className="text-zinc-100">{details.creators.join(', ')}</span>
                    </div>
                  )}
                  {details.crew?.length > 0 && (
                    <div>
                      <span className="text-zinc-400">Key Crew: </span>
                      <span className="text-zinc-100">
                        {details.crew
                          .slice(0, 3)
                          .map((c) => `${c.name} (${c.job})`)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                  {details.spokenLanguages?.length > 0 && (
                    <div>
                      <span className="text-zinc-400">Audio: </span>
                      <span className="text-zinc-100">{details.spokenLanguages.slice(0, 3).join(', ')}</span>
                    </div>
                  )}
                  {details.productionCompanies?.length > 0 && (
                    <div>
                      <span className="text-zinc-400">Studios: </span>
                      <span className="text-zinc-100">{details.productionCompanies.join(', ')}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Cast Strip */}
              {details.cast?.length > 0 && (
                <div>
                  <h3 className="text-base font-bold text-white mb-3">Cast</h3>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                    {details.cast.map((person) => (
                      <div
                        key={person.id}
                        className="shrink-0 w-24 text-center bg-white/[0.03] border border-white/5 rounded-lg p-2"
                      >
                        <img
                          src={
                            person.profilePath
                              ? getPosterUrl(person.profilePath, 'w185')
                              : 'https://via.placeholder.com/185x278/27272a/71717a?text=Cast'
                          }
                          alt={person.name}
                          className="w-16 h-16 mx-auto rounded-full object-cover mb-2 border border-white/10"
                        />
                        <p className="text-xs font-semibold text-white truncate">{person.name}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{person.character}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TV Series / Anime Episodes Section */}
              {((details.mediaType === 'tv' && details.seasons?.length > 0) ||
                (details.mediaType === 'anime' && episodes.length > 0)) && (
                <div>
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <h3 className="text-lg font-bold text-white">
                      Episodes {details.mediaType === 'anime' ? `(${episodes.length})` : ''}
                    </h3>
                    {details.mediaType === 'tv' && details.seasons?.length > 0 && (
                      <div className="relative">
                        <select
                          value={selectedSeason}
                          onChange={(e) => setSelectedSeason(Number(e.target.value))}
                          className="appearance-none bg-[#111827] border border-white/20 text-white text-sm font-semibold px-4 py-2 pr-9 rounded-xl cursor-pointer outline-none focus:border-cyan-400"
                        >
                          {details.seasons.map((s) => (
                            <option key={s.id} value={s.seasonNumber}>
                              {s.name} ({s.episodeCount} eps)
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-zinc-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    )}
                  </div>

                  {loadingEpisodes ? (
                    <Spinner className="py-12" />
                  ) : (
                    <div className="max-h-[420px] overflow-y-auto divide-y divide-white/10 border border-white/10 rounded-lg bg-black/25">
                      {episodes.map((ep) => (
                        <div
                          key={ep.id}
                          onClick={() => handlePlayEpisode(selectedSeason, ep.episodeNumber)}
                          className="group flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 hover:bg-white/[0.06] transition cursor-pointer"
                        >
                          <div className="text-lg font-bold text-zinc-400 w-7 shrink-0 text-center">
                            {ep.episodeNumber}
                          </div>

                          <div className="relative w-full sm:w-40 aspect-video rounded overflow-hidden bg-zinc-800 shrink-0">
                            <img
                              src={
                                ep.stillPath
                                  ? getBackdropUrl(ep.stillPath, 'w300')
                                  : getBackdropUrl(details.backdropPath, 'w300')
                              }
                              alt={ep.name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                              <div className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center">
                                <Play className="w-5 h-5 fill-black ml-0.5" />
                              </div>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <h4 className="text-sm font-bold text-white truncate">
                                {ep.name}
                              </h4>
                              <span className="text-xs text-zinc-400 shrink-0">
                                {ep.runtime ? `${ep.runtime}m` : ''}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                              {ep.overview}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Trailers & Videos */}
              {details.videos?.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-bold text-white">Trailers & More</h3>
                    {activeTrailerKey && (
                      <button
                        onClick={() => setActiveTrailerKey(null)}
                        className="text-xs text-cyan-400 hover:underline cursor-pointer"
                      >
                        Close Trailer Player
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {details.videos.slice(0, 6).map((vid) => (
                      <button
                        key={vid.id}
                        onClick={() => setActiveTrailerKey(vid.key)}
                        className={`text-left group relative rounded-xl overflow-hidden border transition cursor-pointer ${
                          activeTrailerKey === vid.key
                            ? 'border-cyan-400'
                            : 'border-white/10 hover:border-white/40'
                        }`}
                      >
                        <div className="relative aspect-video bg-zinc-900">
                          <img
                            src={`https://img.youtube.com/vi/${vid.key}/hqdefault.jpg`}
                            alt={vid.name}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/45 group-hover:bg-black/25 transition flex items-center justify-center">
                            <div className="w-10 h-10 rounded-full bg-black/75 border border-white/60 flex items-center justify-center">
                              <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                            </div>
                          </div>
                        </div>
                        <div className="p-2.5 bg-zinc-900/90">
                          <p className="text-xs font-semibold text-white truncate">{vid.name}</p>
                          <p className="text-[11px] text-zinc-400">{vid.type}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* More Like This */}
              {details.similar?.length > 0 && (
                <div>
                  <h3 className="text-lg font-bold text-white mb-3">More Like This</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {details.similar.slice(0, 8).map((sim) => (
                      <div
                        key={`${sim.mediaType}-${sim.id}`}
                        onClick={() => openInfo(sim.mediaType, sim.id)}
                        className="group bg-[#111827] rounded-xl overflow-hidden border border-white/10 hover:border-cyan-400/50 transition cursor-pointer"
                      >
                        <div className="relative aspect-video bg-zinc-800">
                          <img
                            src={getBackdropUrl(sim.backdropPath || sim.posterPath, 'w500')}
                            alt={sim.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-black/75 rounded text-amber-400">
                            ★ {sim.voteAverage}
                          </div>
                        </div>
                        <div className="p-2.5">
                          <p className="text-xs font-bold text-white truncate mb-1">{sim.title}</p>
                          <p className="text-[11px] text-zinc-400 line-clamp-2">{sim.overview}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
