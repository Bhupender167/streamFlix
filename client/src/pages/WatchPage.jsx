import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Info,
  Plus,
  Check,
  SkipBack,
  SkipForward,
  Subtitles,
  Tv,
  Film,
  ChevronDown,
  Play,
  MonitorPlay,
  Globe,
  Server,
  RefreshCw,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import api, { resolveMediaUrl, getBackdropUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';
import { useShields } from '../context/ShieldContext';

const EMBED_BRIDGE_PREFIX = ['vid', 'rift', ':'].join(''); // Upstream postMessage event prefix

const ANIME_AUDIO_MODES = [
  { code: 'all', label: 'All' },
  { code: 'sub', label: 'Sub (Japanese)' },
  { code: 'dub', label: 'Dub (English)' },
];

export default function WatchPage() {
  const { mediaType, id, season = '1', episode = '1' } = useParams();
  const navigate = useNavigate();
  const { recordWatch, isInMyList, toggleMyList } = useAuth();
  const { openInfo, finishPlayTransition } = useInfoModal();
  const { config: shieldConfig } = useShields();

  useEffect(() => {
    finishPlayTransition();
  }, [finishPlayTransition, mediaType, id, season, episode]);

  const safeType =
    mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : 'movie';
  const currentSeason = Number(season) || 1;
  const currentEpisode = Number(episode) || 1;

  const [details, setDetails] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(currentSeason);

  const [playerMode, setPlayerMode] = useState('embed'); // 'embed' | 'trailer'
  const [servers, setServers] = useState([]);
  const [selectedServerIdx, setSelectedServerIdx] = useState(0);
  const [animeAudio, setAnimeAudio] = useState('all');
  const [fetchingServers, setFetchingServers] = useState(true);

  const [showSubInput, setShowSubInput] = useState(false);
  const [subtitleDraft, setSubtitleDraft] = useState('');
  const [subtitleUrl, setSubtitleUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [playerLoading, setPlayerLoading] = useState(true);
  const [showForceReveal, setShowForceReveal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const playerWrapRef = useRef(null);
  const iframeRef = useRef(null);
  const episodesRef = useRef([]);
  episodesRef.current = episodes;

  const postToEmbed = useCallback((payload) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(payload, '*');
    } catch {
      // Ignore cross-origin postMessage errors before iframe readiness
    }
  }, []);

  useEffect(() => {
    const syncFs = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const fsActive = Boolean(fsEl);
      setIsFullscreen(fsActive);
      postToEmbed({ type: `${EMBED_BRIDGE_PREFIX}fullscreen-state`, on: fsActive });
      if (!fsActive) {
        try {
          window.screen?.orientation?.unlock?.();
        } catch {
          // Ignore unsupported orientation unlock
        }
      }
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // Ignore on unmount
      }
    };
  }, [postToEmbed]);

  const toggleFullscreen = useCallback(async (forceState) => {
    const el = playerWrapRef.current;
    if (!el) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const shouldEnter = typeof forceState === 'boolean' ? forceState : !fsEl;
    try {
      if (!shouldEnter && fsEl) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        try {
          window.screen?.orientation?.unlock?.();
        } catch {
          // Ignore
        }
      } else if (shouldEnter && fsEl !== el) {
        if (fsEl && document.exitFullscreen) await document.exitFullscreen();
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        try {
          if (window.innerWidth < 1024 && window.screen?.orientation?.lock) {
            await window.screen.orientation.lock('landscape');
          }
        } catch {
          // Ignore orientation lock denial on desktop/iOS
        }
      }
    } catch {
      // Ignore fullscreen rejection by browser policy
    }
  }, []);

  const activeServer = servers[selectedServerIdx] || servers[0] || null;
  const activeEmbedSrc = activeServer?.embedPath
    ? resolveMediaUrl(activeServer.embedPath)
    : '';
  const activeSandboxAttr =
    shieldConfig?.enabled && shieldConfig?.blockPopups && activeServer?.sandboxPolicy
      ? activeServer.sandboxPolicy
      : undefined;

  const loadServers = useCallback(
    async (audioMode = animeAudio, customSub = subtitleUrl) => {
      setFetchingServers(true);
      try {
        const { data } = await api.get('/stream/servers', {
          params: {
            mediaType: safeType,
            id,
            season: currentSeason,
            episode: currentEpisode,
            lang: safeType === 'anime' ? audioMode : 'all',
            subInfo: customSub || undefined,
          },
        });
        const list = data.servers || [];
        setServers(list);
        setSelectedServerIdx((prev) => (prev < list.length ? prev : 0));
      } catch {
        setServers([]);
      } finally {
        setFetchingServers(false);
      }
    },
    [safeType, id, currentSeason, currentEpisode, animeAudio, subtitleUrl]
  );

  useEffect(() => {
    loadServers(animeAudio, subtitleUrl);
  }, [loadServers]);

  useEffect(() => {
    setPlayerLoading(true);
    setShowForceReveal(false);
    const hintTimer = setTimeout(() => setShowForceReveal(true), 4000);
    const maxTimer = setTimeout(() => setPlayerLoading(false), 12000);
    return () => {
      clearTimeout(hintTimer);
      clearTimeout(maxTimer);
    };
  }, [activeEmbedSrc, playerMode]);

  // Load title details only when show/movie ID changes (never reload page on episode switch)
  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setEpisodes([]);
    setLoading(true);

    const loadDetails = async () => {
      try {
        const { data } =
          safeType === 'anime'
            ? await api.get(`/anilist/details/${id}`)
            : await api.get(`/tmdb/details/${safeType}/${id}`);
        if (cancelled) return;
        setDetails(data);
        if (safeType === 'anime') {
          setEpisodes(data.episodes || []);
        }
      } catch (err) {
        console.error('Watch details load failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDetails();
    return () => {
      cancelled = true;
    };
  }, [safeType, id]);

  useEffect(() => {
    setSelectedSeason(currentSeason);
  }, [currentSeason]);

  // Load TV episodes only when show ID or selected season changes
  useEffect(() => {
    if (safeType !== 'tv') return;
    let cancelled = false;
    api
      .get(`/tmdb/tv/${id}/season/${selectedSeason}`)
      .then(({ data }) => {
        if (!cancelled) setEpisodes(data.episodes || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [safeType, id, selectedSeason]);

  // Quietly record watch history whenever episode changes without resetting UI/details
  useEffect(() => {
    if (!details || String(details.id) !== String(id)) return;
    const found = episodesRef.current.find((e) => e.episodeNumber === currentEpisode);
    const epTitle =
      safeType === 'anime'
        ? found?.name || `Episode ${currentEpisode}`
        : safeType === 'tv'
        ? found?.name || ''
        : '';

    recordWatch({
      tmdbId: Number(id),
      mediaType: safeType,
      title: details.title,
      posterPath: details.posterPath,
      backdropPath: details.backdropPath,
      voteAverage: details.voteAverage,
      releaseDate: details.releaseDate,
      genres: (details.genres || [])
        .map((g) => (typeof g === 'string' ? g : g?.name))
        .filter(Boolean),
      season: currentSeason,
      episode: currentEpisode,
      episodeTitle: epTitle,
      progressPercent: safeType === 'tv' || safeType === 'anime' ? 35 : 25,
      durationWatchedSeconds: 120,
      logEvent: true,
    }).catch(() => {});
  }, [details?.id, safeType, id, currentSeason, currentEpisode]);

  const inList = details ? isInMyList(details.id, safeType) : false;

  const goEpisode = useCallback(
    async (s, e) => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl && fsEl !== playerWrapRef.current) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch {
          // Ignore exitFullscreen error
        }
        try {
          window.screen?.orientation?.unlock?.();
        } catch {
          // Ignore orientation unlock error
        }
      }
      if (safeType === 'anime') {
        navigate(`/watch/anime/${id}/${e}`);
      } else {
        navigate(`/watch/tv/${id}/${s}/${e}`);
      }
    },
    [safeType, id, navigate]
  );

  // Sync fullscreen & next-episode messages with compatible embeds (?fs=parent)
  useEffect(() => {
    const onMessage = (ev) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) return;
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === `${EMBED_BRIDGE_PREFIX}fullscreen`) {
        toggleFullscreen(Boolean(d.on));
      } else if (d.type === `${EMBED_BRIDGE_PREFIX}nextup-play`) {
        if (safeType === 'tv') {
          const nextInSeason = episodesRef.current.find(
            (ep) => ep.episodeNumber === currentEpisode + 1
          );
          if (nextInSeason) {
            goEpisode(currentSeason, nextInSeason.episodeNumber);
          } else {
            const hasNextSeason = details?.seasons?.some(
              (s) => s.seasonNumber === currentSeason + 1
            );
            if (hasNextSeason) goEpisode(currentSeason + 1, 1);
          }
        } else if (safeType === 'anime') {
          goEpisode(1, currentEpisode + 1);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [toggleFullscreen, safeType, currentSeason, currentEpisode, details?.seasons, goEpisode]);

  const applySubtitle = (e) => {
    e.preventDefault();
    const cleaned = subtitleDraft.trim();
    setSubtitleUrl(cleaned);
    setShowSubInput(false);
    loadServers(animeAudio, cleaned);
  };

  const currentEpObj = episodes.find((e) => e.episodeNumber === currentEpisode);
  const maxEpInSeason = episodes.length || 1;

  return (
    <div className="min-h-screen bg-[#070a12] text-white flex flex-col pt-16">
      {/* Top Player Control Bar */}
      <div className="px-4 md:px-8 py-3.5 bg-[#0d1322] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-medium transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-white ${
                  safeType === 'anime' ? 'bg-purple-600' : 'bg-gradient-to-r from-indigo-500 to-cyan-500'
                }`}
              >
                {safeType === 'tv' || safeType === 'anime' ? (
                  <Tv className="w-3 h-3" />
                ) : (
                  <Film className="w-3 h-3" />
                )}
                {safeType === 'anime'
                  ? `Anime • Ep ${currentEpisode}`
                  : safeType === 'tv'
                  ? `S${currentSeason} : E${currentEpisode}`
                  : 'Movie'}
              </span>
              <h1 className="text-sm sm:text-base font-bold truncate">
                {details?.title || 'Loading title...'}
              </h1>
            </div>
            {currentEpObj && (
              <p className="text-xs text-zinc-400 truncate mt-0.5">{currentEpObj.name}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Anonymous Server / Trailer Switcher */}
          <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/15 rounded px-2.5 py-1.5">
            <MonitorPlay className="w-3.5 h-3.5 text-zinc-400" />
            <select
              value={playerMode === 'trailer' ? 'trailer' : String(selectedServerIdx)}
              onChange={(e) => {
                if (e.target.value === 'trailer') {
                  setPlayerMode('trailer');
                } else {
                  setPlayerMode('embed');
                  setSelectedServerIdx(Number(e.target.value) || 0);
                }
              }}
              className="bg-transparent text-xs text-zinc-200 outline-none cursor-pointer"
              title="Select Server"
            >
              {servers.length === 0 ? (
                <option value="0" className="bg-zinc-900">
                  Server 1
                </option>
              ) : (
                servers.map((srv, idx) => (
                  <option key={srv.id} value={String(idx)} className="bg-zinc-900">
                    {srv.label}
                    {safeType === 'anime' && srv.audio ? ` (${srv.audio})` : ''}
                  </option>
                ))
              )}
              {details?.videos?.[0]?.key && (
                <option value="trailer" className="bg-zinc-900">
                  Official Trailer
                </option>
              )}
            </select>
          </div>

          {safeType === 'anime' && (
            <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/15 rounded px-2.5 py-1.5">
              <Globe className="w-3.5 h-3.5 text-zinc-400" />
              <select
                value={animeAudio}
                onChange={(e) => {
                  setAnimeAudio(e.target.value);
                  setSelectedServerIdx(0);
                  setPlayerMode('embed');
                }}
                className="bg-transparent text-xs text-zinc-200 outline-none cursor-pointer"
                title="Anime Audio"
              >
                {ANIME_AUDIO_MODES.map((m) => (
                  <option key={m.code} value={m.code} className="bg-zinc-900">
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {playerMode === 'embed' && activeServer?.supportsSubtitles && (
            <button
              onClick={() => setShowSubInput((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition cursor-pointer ${
                subtitleUrl
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-white'
                  : 'bg-zinc-800 hover:bg-zinc-700 border-white/10 text-zinc-200'
              }`}
              title="Load custom subtitle JSON"
            >
              <Subtitles className="w-3.5 h-3.5" />
              CC
            </button>
          )}

          {(safeType === 'tv' || safeType === 'anime') && (
            <div className="flex items-center gap-1.5">
              <button
                disabled={currentEpisode <= 1}
                onClick={() => goEpisode(currentSeason, currentEpisode - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-medium transition cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                onClick={() => {
                  if (currentEpisode < maxEpInSeason) {
                    goEpisode(currentSeason, currentEpisode + 1);
                  } else if (
                    safeType === 'tv' &&
                    details?.seasons?.some((s) => s.seasonNumber === currentSeason + 1)
                  ) {
                    goEpisode(currentSeason + 1, 1);
                  }
                }}
                disabled={safeType === 'anime' && currentEpisode >= maxEpInSeason}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold transition cursor-pointer"
              >
                Next Ep
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {details && (
            <>
              <button
                onClick={() => toggleMyList(details)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-xs font-medium cursor-pointer"
              >
                {inList ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5" />}
                {inList ? 'Saved' : 'My List'}
              </button>
              <button
                onClick={() => openInfo(safeType, id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-xs font-medium cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
                Info Panel
              </button>
            </>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-xs font-medium cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Player'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Exit Full' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Optional Custom Subtitle JSON Bar */}
      {showSubInput && (
        <form
          onSubmit={applySubtitle}
          className="px-4 md:px-8 py-3 bg-[#0d1322] border-b border-white/10 flex flex-wrap items-center gap-2.5"
        >
          <span className="text-xs text-slate-400 font-medium">Custom Subtitles JSON URL:</span>
          <input
            type="url"
            value={subtitleDraft}
            onChange={(e) => setSubtitleDraft(e.target.value)}
            placeholder="https://example.com/subtitles.json"
            className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-[#070a12] border border-white/15 focus:border-cyan-400 text-xs text-white outline-none"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-xs font-semibold text-white cursor-pointer"
          >
            Apply
          </button>
          {subtitleUrl && (
            <button
              type="button"
              onClick={() => {
                setSubtitleDraft('');
                setSubtitleUrl('');
                setShowSubInput(false);
                loadServers(animeAudio, '');
              }}
              className="px-3 py-1.5 rounded bg-zinc-800 text-xs text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>
      )}

      {/* Main Cinema Player */}
      <div className="w-full bg-black flex justify-center">
        <div
          ref={playerWrapRef}
          className={
            isFullscreen
              ? 'w-screen h-screen bg-black relative overflow-hidden'
              : 'w-full max-w-[1440px] aspect-video bg-black relative overflow-hidden'
          }
        >
          {playerMode === 'trailer' && details?.videos?.[0]?.key ? (
            <iframe
              key={`yt-${details.videos[0].key}`}
              src={`https://www.youtube.com/embed/${details.videos[0].key}?autoplay=1&rel=0`}
              title={`${details.title} Trailer`}
              className="w-full h-full border-0"
              onLoad={() => setTimeout(() => setPlayerLoading(false), 250)}
              allowFullScreen
              allow="autoplay *; fullscreen *; encrypted-media *; picture-in-picture *; accelerometer *; gyroscope *"
            />
          ) : activeEmbedSrc ? (
            <iframe
              key={`embed-${activeSandboxAttr ? 'sbx' : 'open'}`}
              ref={iframeRef}
              src={activeEmbedSrc}
              sandbox={activeSandboxAttr}
              title={details?.title || 'StreamFlix Player'}
              className="w-full h-full border-0"
              onLoad={() => {
                setTimeout(() => setPlayerLoading(false), 350);
                const fsActive = Boolean(
                  document.fullscreenElement || document.webkitFullscreenElement
                );
                postToEmbed({ type: `${EMBED_BRIDGE_PREFIX}fullscreen-state`, on: fsActive });
                if (safeType === 'tv') {
                  const nextEp = episodesRef.current.find(
                    (ep) => ep.episodeNumber === currentEpisode + 1
                  );
                  const nextSeasonExists = details?.seasons?.some(
                    (s) => s.seasonNumber === currentSeason + 1
                  );
                  const next = nextEp
                    ? {
                        season: currentSeason,
                        episode: nextEp.episodeNumber,
                        name: nextEp.name || null,
                        still: nextEp.stillPath ? getBackdropUrl(nextEp.stillPath, 'w780') : null,
                      }
                    : nextSeasonExists
                    ? { season: currentSeason + 1, episode: 1, name: null, still: null }
                    : null;
                  postToEmbed({ type: `${EMBED_BRIDGE_PREFIX}nextup-info`, next });
                }
              }}
              allowFullScreen
              allow="autoplay *; fullscreen *; encrypted-media *; picture-in-picture *; accelerometer *; gyroscope *"
              referrerPolicy="origin"
            />
          ) : null}

          {/* Cinematic Stream Loader Overlay */}
          <div
            className={`absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0a0a0a] transition-opacity duration-500 ${
              fetchingServers || playerLoading
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            {details?.backdropPath && (
              <img
                src={getBackdropUrl(details.backdropPath, 'w1280')}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-25 blur-md scale-105"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/80" />

            <div className="relative z-10 flex flex-col items-center text-center px-4 sm:px-6 max-w-md">
              <div className="relative w-14 h-14 sm:w-24 sm:h-24 mb-2.5 sm:mb-6 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-cyan-500/25 blur-xl animate-pulse" />
                <div className="absolute inset-0 rounded-full border-[2.5px] sm:border-[3px] border-white/10" />
                <div className="absolute inset-0 rounded-full border-[2.5px] sm:border-[3px] border-transparent border-t-cyan-400 border-r-indigo-400/80 animate-spin" />
                <div
                  className="absolute inset-1.5 sm:inset-2.5 rounded-full border-[2px] sm:border-[2.5px] border-transparent border-b-white/80 border-l-white/40 animate-spin"
                  style={{ animationDirection: 'reverse', animationDuration: '1.1s' }}
                />
                <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-lg shadow-cyan-500/40 flex items-center justify-center">
                  <Play className="w-3 h-3 sm:w-4 sm:h-4 fill-white text-white ml-0.5" />
                </div>
              </div>

              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-cyan-400 mb-1">
                {playerMode === 'trailer' ? 'Loading Trailer' : 'Preparing Stream'}
              </p>
              <h3 className="text-sm sm:text-xl font-bold text-white truncate max-w-[260px] sm:max-w-full">
                {details?.title || 'StreamFlix Cinema'}
              </h3>
              {(safeType === 'tv' || safeType === 'anime') && (
                <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 line-clamp-1">
                  {safeType === 'anime'
                    ? `Episode ${currentEpisode}`
                    : `Season ${currentSeason} • Episode ${currentEpisode}`}
                  {currentEpObj?.name ? ` — ${currentEpObj.name}` : ''}
                </p>
              )}

              <div className="w-40 sm:w-56 h-1 bg-white/10 rounded-full overflow-hidden mt-3 sm:mt-5">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-sky-300 animate-cinema-shimmer" />
              </div>

              <p className="hidden sm:block text-xs text-zinc-400 mt-3">
                Connecting to {activeServer?.label || 'Server 1'}...
              </p>

              {showForceReveal && !fetchingServers && (
                <button
                  type="button"
                  onClick={() => setPlayerLoading(false)}
                  className="mt-2.5 sm:mt-4 px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] sm:text-xs text-zinc-200 transition cursor-pointer"
                >
                  Show Player
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Anonymous Server Switcher Panel */}
      <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 pt-6 space-y-6">
        <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-cyan-400" />
                Streaming Servers
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Switch servers if playback is slow or unavailable.
              </p>
            </div>

            <button
              onClick={() => loadServers(animeAudio, subtitleUrl)}
              disabled={fetchingServers}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-xs font-semibold text-white transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fetchingServers ? 'animate-spin' : ''}`} />
              {fetchingServers ? 'Refreshing...' : 'Refresh Servers'}
            </button>
          </div>

          {safeType === 'anime' && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {ANIME_AUDIO_MODES.map((m) => (
                <button
                  key={m.code}
                  onClick={() => {
                    setAnimeAudio(m.code);
                    setSelectedServerIdx(0);
                    setPlayerMode('embed');
                  }}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    animeAudio === m.code
                      ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            {servers.map((srv, idx) => {
              const isSelected = playerMode === 'embed' && selectedServerIdx === idx;
              return (
                <button
                  key={srv.id}
                  onClick={() => {
                    setSelectedServerIdx(idx);
                    setPlayerMode('embed');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-sm shadow-cyan-500/20'
                      : 'bg-[#070a12]/80 border-white/10 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span>{srv.label}</span>
                  {srv.audio && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-white/10 text-slate-200">
                      {srv.audio}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Info & Episode Selector Below Player */}
      <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#0d1322] border border-white/10 rounded-2xl p-5">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white">
              {details?.title || 'Now Playing'}
              {safeType === 'tv' && ` — Season ${currentSeason}, Episode ${currentEpisode}`}
              {safeType === 'anime' && ` — Episode ${currentEpisode}`}
            </h2>
            {details && (
              <p className="text-sm text-slate-300 max-w-3xl line-clamp-2">{details.overview}</p>
            )}
          </div>
          {details && (
            <button
              onClick={() => openInfo(safeType, id)}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-xs font-bold transition cursor-pointer"
            >
              <Info className="w-4 h-4" />
              View Cast, Trailers &amp; Similar
            </button>
          )}
        </div>

        {/* TV / Anime Episodes Quick Selector */}
        {((safeType === 'tv' && details?.seasons?.length > 0) ||
          (safeType === 'anime' && episodes.length > 0)) && (
          <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-lg font-bold text-white">
                {safeType === 'anime' ? `Episodes (${episodes.length})` : 'Seasons & Episodes'}
              </h2>
              {safeType === 'tv' && details?.seasons?.length > 0 && (
                <div className="relative">
                  <select
                    value={selectedSeason}
                    onChange={(e) => setSelectedSeason(Number(e.target.value))}
                    className="appearance-none bg-[#070a12] border border-white/20 text-white text-sm font-semibold px-4 py-2 pr-9 rounded-xl cursor-pointer outline-none focus:border-cyan-400"
                  >
                    {details.seasons.map((s) => (
                      <option key={s.id} value={s.seasonNumber}>
                        {s.name} ({s.episodeCount} eps)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}
            </div>

            {loading && episodes.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 bg-slate-800 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[520px] overflow-y-auto pr-1">
                {episodes.map((ep) => {
                  const isCurrent =
                    (safeType === 'anime' || selectedSeason === currentSeason) &&
                    ep.episodeNumber === currentEpisode;
                  return (
                    <button
                      key={ep.id}
                      onClick={() => goEpisode(selectedSeason, ep.episodeNumber)}
                      className={`text-left flex items-center gap-3 p-2.5 rounded-xl border transition cursor-pointer ${
                        isCurrent
                          ? 'bg-cyan-500/15 border-cyan-400'
                          : 'bg-[#070a12]/70 border-white/5 hover:border-white/25'
                      }`}
                    >
                      <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-slate-800 shrink-0">
                        <img
                          src={
                            ep.stillPath
                              ? getBackdropUrl(ep.stillPath, 'w300')
                              : getBackdropUrl(details.backdropPath, 'w300')
                          }
                          alt={ep.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                          <Play className="w-4 h-4 fill-white text-white" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-cyan-400">
                          Episode {ep.episodeNumber} {isCurrent ? '• Playing' : ''}
                        </p>
                        <p className="text-xs font-semibold text-white truncate">{ep.name}</p>
                        <p className="text-[11px] text-slate-400 line-clamp-1">{ep.overview}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
