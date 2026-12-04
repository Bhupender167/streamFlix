import { useEffect, useState, useCallback } from 'react';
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
  AlertCircle,
} from 'lucide-react';
import api, { getStreamEmbedUrl, getBackdropUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useInfoModal } from '../context/InfoModalContext';
import DirectVideoPlayer from '../components/DirectVideoPlayer';

const LANGUAGES = [
  { code: 'all', label: 'All Languages' },
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'kn', label: 'Kannada' },
  { code: 'fr', label: 'French' },
];

export default function WatchPage() {
  const { mediaType, id, season = '1', episode = '1' } = useParams();
  const navigate = useNavigate();
  const { recordWatch, isInMyList, toggleMyList } = useAuth();
  const { openInfo } = useInfoModal();

  const safeType =
    mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : 'movie';
  const currentSeason = Number(season) || 1;
  const currentEpisode = Number(episode) || 1;

  const [details, setDetails] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(currentSeason);

  // Player & Multi-Server / Multi-Language state
  const [playerMode, setPlayerMode] = useState('embed'); // 'embed' | 'direct' | 'trailer'
  const [selectedLang, setSelectedLang] = useState('all');
  const [providersList, setProvidersList] = useState([]);
  const [selectedProviderId, setSelectedProviderId] = useState('all');
  const [directStreams, setDirectStreams] = useState([]);
  const [failedStreamIds, setFailedStreamIds] = useState([]);
  const [activeDirectStream, setActiveDirectStream] = useState(null);
  const [fetchingServers, setFetchingServers] = useState(false);
  const [directError, setDirectError] = useState('');

  const [showSubInput, setShowSubInput] = useState(false);
  const [subtitleDraft, setSubtitleDraft] = useState('');
  const [subtitleUrl, setSubtitleUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [playerLoading, setPlayerLoading] = useState(true);
  const [showForceReveal, setShowForceReveal] = useState(false);

  const playerSrc = getStreamEmbedUrl(safeType, id, currentSeason, currentEpisode, subtitleUrl);

  useEffect(() => {
    api
      .get('/providers')
      .then(({ data }) => setProvidersList(data.providers || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPlayerLoading(true);
    setShowForceReveal(false);
    const hintTimer = setTimeout(() => setShowForceReveal(true), 4500);
    const maxTimer = setTimeout(() => setPlayerLoading(false), 18000);
    return () => {
      clearTimeout(hintTimer);
      clearTimeout(maxTimer);
    };
  }, [playerSrc, playerMode, activeDirectStream?.streamId]);

  // Load details and record watch history to MongoDB
  useEffect(() => {
    let cancelled = false;
    setSelectedSeason(currentSeason);
    setDirectStreams([]);
    setFailedStreamIds([]);
    setActiveDirectStream(null);
    setDirectError('');

    const initWatch = async () => {
      setLoading(true);
      try {
        const { data } =
          safeType === 'anime'
            ? await api.get(`/anilist/details/${id}`)
            : await api.get(`/tmdb/details/${safeType}/${id}`);
        if (cancelled) return;
        setDetails(data);

        let epTitle = '';
        if (safeType === 'anime') {
          const eps = data.episodes || [];
          setEpisodes(eps);
          const found = eps.find((e) => e.episodeNumber === currentEpisode);
          epTitle = found?.name || `Episode ${currentEpisode}`;
        } else if (safeType === 'tv') {
          try {
            const seasonRes = await api.get(`/tmdb/tv/${id}/season/${currentSeason}`);
            if (!cancelled) {
              const eps = seasonRes.data.episodes || [];
              setEpisodes(eps);
              const found = eps.find((e) => e.episodeNumber === currentEpisode);
              epTitle = found?.name || '';
            }
          } catch {
            // ignore
          }
        }

        await recordWatch({
          tmdbId: Number(id),
          mediaType: safeType,
          title: data.title,
          posterPath: data.posterPath,
          backdropPath: data.backdropPath,
          voteAverage: data.voteAverage,
          releaseDate: data.releaseDate,
          genres: (data.genres || [])
            .map((g) => (typeof g === 'string' ? g : g?.name))
            .filter(Boolean),
          season: currentSeason,
          episode: currentEpisode,
          episodeTitle: epTitle,
          progressPercent: safeType === 'tv' || safeType === 'anime' ? 35 : 25,
          durationWatchedSeconds: 120,
          logEvent: true,
        });
      } catch (err) {
        console.error('Watch init failed:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    initWatch();
    return () => {
      cancelled = true;
    };
  }, [safeType, id, currentSeason, currentEpisode]);

  // Load TV episodes when user switches season dropdown inside player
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

  const loadProviderStreams = useCallback(
    async (langCode = selectedLang, provId = selectedProviderId, autoPlayFirst = true) => {
      setFetchingServers(true);
      setDirectError('');
      try {
        const { data } = await api.get('/providers/streams', {
          params: {
            mediaType: safeType,
            id,
            season: currentSeason,
            episode: currentEpisode,
            lang: langCode,
            providerId: provId,
            title: details?.title || '',
          },
        });
        const list = data.streams || [];
        setDirectStreams(list);
        setFailedStreamIds([]);
        if (autoPlayFirst && list.length > 0) {
          // Prefer HLS (.m3u8) or MP4 first as browsers play them best
          const preferred =
            list.find((s) => s.format === 'm3u8') ||
            list.find((s) => s.format === 'mp4') ||
            list[0];
          setActiveDirectStream(preferred);
          setPlayerMode('direct');
        } else if (list.length === 0) {
          setActiveDirectStream(null);
          setDirectError(
            'No available streams found for this language/server. Try "All Languages" or switch back to Default Server.'
          );
        }
      } catch {
        setDirectError('Failed to query servers. Try Default Server or another language.');
      } finally {
        setFetchingServers(false);
      }
    },
    [safeType, id, currentSeason, currentEpisode, selectedLang, selectedProviderId, details?.title]
  );

  // Auto-fetch when user is in direct mode and changes language, provider, or episode
  useEffect(() => {
    if (playerMode === 'direct' && details) {
      loadProviderStreams(selectedLang, selectedProviderId, true);
    }
  }, [playerMode, selectedLang, selectedProviderId, details?.id, currentSeason, currentEpisode]);

  const inList = details ? isInMyList(details.id, safeType) : false;

  const goEpisode = (s, e) => {
    if (safeType === 'anime') {
      navigate(`/watch/anime/${id}/${e}`);
    } else {
      navigate(`/watch/tv/${id}/${s}/${e}`);
    }
  };

  const applySubtitle = (e) => {
    e.preventDefault();
    setSubtitleUrl(subtitleDraft.trim());
    setShowSubInput(false);
  };

  const handleLanguageSelect = (langCode) => {
    setSelectedLang(langCode);
    setPlayerMode('direct');
  };

  const matchingProviders = providersList.filter((p) => {
    const typeOk =
      safeType === 'anime'
        ? p.supportedTypes.includes('anime') ||
          ['toonstream', 'puretoons', 'anikage', 'topcartoons'].includes(p.id)
        : p.supportedTypes.includes(safeType);
    const langOk =
      selectedLang === 'all' || (p.contentLanguage || []).includes(selectedLang);
    return typeOk && langOk;
  });

  const visibleStreams = directStreams.filter(
    (s) => !failedStreamIds.includes(s.streamId)
  );

  const handleDirectPlaybackError = (msg) => {
    setPlayerLoading(false);
    const failedId = activeDirectStream?.streamId;
    if (failedId) {
      const nextFailed = [...failedStreamIds, failedId];
      setFailedStreamIds(nextFailed);
      const nextAvailable = directStreams.find((s) => !nextFailed.includes(s.streamId));
      if (nextAvailable) {
        setActiveDirectStream(nextAvailable);
        setDirectError('');
        return;
      }
    }
    setActiveDirectStream(null);
    setDirectError(msg || 'No working stream links available. Switch to Default Server.');
  };

  const currentEpObj = episodes.find((e) => e.episodeNumber === currentEpisode);
  const maxEpInSeason = episodes.length || 1;

  return (
    <div className="min-h-screen bg-[#0c0c0c] text-white flex flex-col">
      {/* Top Player Control Bar */}
      <div className="px-4 md:px-8 py-3.5 bg-[#141414] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs sm:text-sm font-medium transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded text-white ${
                  safeType === 'anime' ? 'bg-purple-600' : 'bg-[#E50914]'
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
          {/* Player Source Switcher */}
          <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/15 rounded px-2.5 py-1.5">
            <MonitorPlay className="w-3.5 h-3.5 text-zinc-400" />
            <select
              value={playerMode}
              onChange={(e) => setPlayerMode(e.target.value)}
              className="bg-transparent text-xs text-zinc-200 outline-none cursor-pointer"
              title="Player Mode"
            >
              <option value="embed" className="bg-zinc-900">
                Default Server
              </option>
              <option value="direct" className="bg-zinc-900">
                Multi-Lang Servers
              </option>
              {details?.videos?.[0]?.key && (
                <option value="trailer" className="bg-zinc-900">
                  Official Trailer
                </option>
              )}
            </select>
          </div>

          {/* Language Variety Selector */}
          <div className="flex items-center gap-1.5 bg-zinc-900 border border-white/15 rounded px-2.5 py-1.5">
            <Globe className="w-3.5 h-3.5 text-zinc-400" />
            <select
              value={selectedLang}
              onChange={(e) => handleLanguageSelect(e.target.value)}
              className="bg-transparent text-xs text-zinc-200 outline-none cursor-pointer"
              title="Audio / Stream Language"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-zinc-900">
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {playerMode === 'embed' && (
            <button
              onClick={() => setShowSubInput((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition cursor-pointer ${
                subtitleUrl
                  ? 'bg-[#E50914]/20 border-[#E50914]/60 text-white'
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
        </div>
      </div>

      {/* Optional Custom Subtitle JSON Bar */}
      {showSubInput && (
        <form
          onSubmit={applySubtitle}
          className="px-4 md:px-8 py-3 bg-[#191919] border-b border-white/10 flex flex-wrap items-center gap-2.5"
        >
          <span className="text-xs text-zinc-400 font-medium">Custom Subtitles JSON URL:</span>
          <input
            type="url"
            value={subtitleDraft}
            onChange={(e) => setSubtitleDraft(e.target.value)}
            placeholder="https://example.com/subtitles.json"
            className="flex-1 min-w-[220px] px-3 py-1.5 rounded bg-zinc-900 border border-white/15 focus:border-[#E50914] text-xs text-white outline-none"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded bg-[#E50914] hover:bg-[#f6121d] text-xs font-semibold text-white cursor-pointer"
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
        <div className="w-full max-w-[1440px] aspect-video bg-black relative overflow-hidden">
          {playerMode === 'trailer' && details?.videos?.[0]?.key ? (
            <iframe
              key={`yt-${details.videos[0].key}`}
              src={`https://www.youtube.com/embed/${details.videos[0].key}?autoplay=1&rel=0`}
              title={`${details.title} Trailer`}
              className="w-full h-full border-0"
              onLoad={() => setTimeout(() => setPlayerLoading(false), 250)}
              allowFullScreen
              allow="autoplay; fullscreen; encrypted-media"
            />
          ) : playerMode === 'direct' ? (
            activeDirectStream ? (
              <DirectVideoPlayer
                stream={activeDirectStream}
                onReady={() => setPlayerLoading(false)}
                onError={handleDirectPlaybackError}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#0c0c0c]">
                {fetchingServers ? null : (
                  <>
                    <AlertCircle className="w-10 h-10 text-zinc-500 mb-3" />
                    <p className="text-sm font-semibold text-white mb-1">
                      {directError || 'Select a server or language below to start streaming.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 mt-3">
                      <button
                        onClick={() => setSelectedLang('all')}
                        className="px-4 py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white cursor-pointer"
                      >
                        Try All Languages
                      </button>
                      <button
                        onClick={() => setPlayerMode('embed')}
                        className="px-4 py-2 rounded bg-[#E50914] hover:bg-[#f6121d] text-xs font-bold text-white cursor-pointer"
                      >
                        Switch to Default Server
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          ) : (
            <iframe
              key={playerSrc}
              src={playerSrc}
              title={details?.title || 'StreamFlix Player'}
              className="w-full h-full border-0"
              onLoad={() => setTimeout(() => setPlayerLoading(false), 350)}
              allowFullScreen
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              referrerPolicy="origin"
            />
          )}

          {/* Cinematic Stream Loader Overlay */}
          <div
            className={`absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0a0a0a] transition-opacity duration-500 ${
              (playerMode === 'direct' && fetchingServers) ||
              (playerMode !== 'direct' && playerLoading) ||
              (playerMode === 'direct' && activeDirectStream && playerLoading)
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
                <div className="absolute inset-0 rounded-full bg-[#E50914]/25 blur-xl animate-pulse" />
                <div className="absolute inset-0 rounded-full border-[2.5px] sm:border-[3px] border-white/10" />
                <div className="absolute inset-0 rounded-full border-[2.5px] sm:border-[3px] border-transparent border-t-[#E50914] border-r-[#E50914]/70 animate-spin" />
                <div
                  className="absolute inset-1.5 sm:inset-2.5 rounded-full border-[2px] sm:border-[2.5px] border-transparent border-b-white/80 border-l-white/40 animate-spin"
                  style={{ animationDirection: 'reverse', animationDuration: '1.1s' }}
                />
                <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-[#E50914] shadow-lg shadow-[#E50914]/50 flex items-center justify-center">
                  <Play className="w-3 h-3 sm:w-4 sm:h-4 fill-white text-white ml-0.5" />
                </div>
              </div>

              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-[#ff4d56] mb-1">
                {playerMode === 'trailer'
                  ? 'Loading Trailer'
                  : playerMode === 'direct'
                  ? fetchingServers
                    ? 'Scanning Multi-Language Servers'
                    : 'Buffering Stream'
                  : 'Preparing Stream'}
              </p>
              <h3 className="text-sm sm:text-xl font-bold text-white truncate max-w-[260px] sm:max-w-full">
                {details?.title || 'StreamFlix Cinema'}
              </h3>
              {(safeType === 'tv' || safeType === 'anime') && (
                <p className="text-[11px] sm:text-xs text-zinc-300 mt-0.5 line-clamp-1">
                  {safeType === 'anime'
                    ? `Episode ${currentEpisode}`
                    : `Season ${currentSeason} • Episode ${currentEpisode}`}
                  {currentEpObj?.name ? ` — ${currentEpObj.name}` : ''}
                </p>
              )}

              <div className="w-40 sm:w-56 h-1 bg-white/10 rounded-full overflow-hidden mt-3 sm:mt-5">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#b20710] via-[#E50914] to-[#ff6b72] animate-cinema-shimmer" />
              </div>

              <p className="hidden sm:block text-xs text-zinc-400 mt-3">
                {playerMode === 'direct'
                  ? 'Extracting direct multi-audio streams...'
                  : 'Connecting to HD stream server...'}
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

      {/* Multi-Language & Multi-Server Panel */}
      <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 pt-6 space-y-6">
        <div className="bg-[#161616] border border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-[#E50914]" />
                Languages &amp; Streaming Servers
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Switch audio languages or choose another server stream if one is slow.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedProviderId}
                onChange={(e) => {
                  setSelectedProviderId(e.target.value);
                  setPlayerMode('direct');
                }}
                className="bg-zinc-900 border border-white/15 text-xs text-white px-3 py-2 rounded-lg outline-none focus:border-[#E50914] cursor-pointer"
              >
                <option value="all">All Matching Servers ({matchingProviders.length})</option>
                {matchingProviders.map((p, idx) => (
                  <option key={p.id} value={p.id}>
                    Server {idx + 1} ({(p.contentLanguage || []).join(', ').toUpperCase()})
                  </option>
                ))}
              </select>

              <button
                onClick={() => {
                  setPlayerMode('direct');
                  loadProviderStreams(selectedLang, selectedProviderId, true);
                }}
                disabled={fetchingServers}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E50914] hover:bg-[#f6121d] disabled:opacity-60 text-xs font-semibold text-white transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingServers ? 'animate-spin' : ''}`} />
                {fetchingServers ? 'Finding Streams...' : 'Scan Servers'}
              </button>

              {playerMode !== 'embed' && (
                <button
                  onClick={() => setPlayerMode('embed')}
                  className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition cursor-pointer"
                >
                  Use Default Server
                </button>
              )}
            </div>
          </div>

          {/* Language Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                onClick={() => handleLanguageSelect(l.code)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  selectedLang === l.code && playerMode === 'direct'
                    ? 'bg-[#E50914] text-white'
                    : 'bg-zinc-800/90 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Extracted Stream Options */}
          {directError && playerMode === 'direct' && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {directError}
            </div>
          )}

          {visibleStreams.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleStreams.map((stream, idx) => {
                const isSelected =
                  playerMode === 'direct' && activeDirectStream?.streamId === stream.streamId;
                return (
                  <button
                    key={stream.streamId}
                    onClick={() => {
                      setDirectError('');
                      setActiveDirectStream(stream);
                      setPlayerMode('direct');
                    }}
                    className={`text-left p-3 rounded-lg border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#E50914]/15 border-[#E50914]'
                        : 'bg-zinc-900/75 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-white truncate">
                        {stream.serverName || `Server ${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-white/10 text-zinc-200">
                          {stream.quality}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-emerald-500/15 text-emerald-300">
                          {stream.language}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {stream.title}
                      {stream.size ? ` • ${stream.size}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Info & Episode Selector Below Player */}
      <div className="max-w-[1440px] w-full mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#161616] border border-white/10 rounded-xl p-5">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white">
              {details?.title || 'Now Playing'}
              {safeType === 'tv' && ` — Season ${currentSeason}, Episode ${currentEpisode}`}
              {safeType === 'anime' && ` — Episode ${currentEpisode}`}
            </h2>
            {details && (
              <p className="text-sm text-zinc-300 max-w-3xl line-clamp-2">{details.overview}</p>
            )}
          </div>
          {details && (
            <button
              onClick={() => openInfo(safeType, id)}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded bg-[#E50914] hover:bg-[#f6121d] text-white text-xs font-bold transition cursor-pointer"
            >
              <Info className="w-4 h-4" />
              View Cast, Trailers &amp; Similar
            </button>
          )}
        </div>

        {/* TV / Anime Episodes Quick Selector */}
        {((safeType === 'tv' && details?.seasons?.length > 0) ||
          (safeType === 'anime' && episodes.length > 0)) && (
          <div className="bg-[#161616] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-lg font-bold text-white">
                {safeType === 'anime' ? `Episodes (${episodes.length})` : 'Seasons & Episodes'}
              </h2>
              {safeType === 'tv' && details?.seasons?.length > 0 && (
                <div className="relative">
                  <select
                    value={selectedSeason}
                    onChange={(e) => setSelectedSeason(Number(e.target.value))}
                    className="appearance-none bg-[#242424] border border-white/20 text-white text-sm font-semibold px-4 py-2 pr-9 rounded cursor-pointer outline-none focus:border-[#E50914]"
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

            {loading && episodes.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 bg-zinc-800 rounded-lg animate-pulse" />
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
                      className={`text-left flex items-center gap-3 p-2.5 rounded-lg border transition cursor-pointer ${
                        isCurrent
                          ? 'bg-[#E50914]/15 border-[#E50914]'
                          : 'bg-zinc-900/70 border-white/5 hover:border-white/25'
                      }`}
                    >
                      <div className="relative w-28 aspect-video rounded overflow-hidden bg-zinc-800 shrink-0">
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
                        <p className="text-[11px] font-bold text-[#ff5a62]">
                          Episode {ep.episodeNumber} {isCurrent ? '• Playing' : ''}
                        </p>
                        <p className="text-xs font-semibold text-white truncate">{ep.name}</p>
                        <p className="text-[11px] text-zinc-400 line-clamp-1">{ep.overview}</p>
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
