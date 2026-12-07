import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import api from '../utils/api';
import { isDirectTMDBPreferred, tryDirectTMDBSearch } from '../utils/tmdbDirect';
import MediaCard from '../components/MediaCard';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  const [mediaFilter, setMediaFilter] = useState('all');
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [source, setSource] = useState('live');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setPage(1);
  }, [searchParams]);

  const fetchTMDBSearch = async (q, pageNum, type) => {
    let data = null;
    if (isDirectTMDBPreferred()) {
      try {
        data = await tryDirectTMDBSearch(q, pageNum, type);
      } catch {
        // fallback to backend
      }
    }
    if (!data) {
      const backendRes = await api.get('/tmdb/search', {
        params: { q, page: pageNum, type },
      });
      data = backendRes.data;
      if (data?.source === 'fallback') {
        try {
          data = await tryDirectTMDBSearch(q, pageNum, type);
        } catch {
          // keep fallback
        }
      }
    }
    return data;
  };

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setTotalResults(0);
      setTotalPages(1);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (page === 1) setLoading(true);
      else setLoadingMore(true);

      try {
        if (mediaFilter === 'anime') {
          // Anime searches exclusively via AniList (never TMDB)
          const { data } = await api.get('/anilist/search', { params: { q, page } });
          if (!cancelled && data) {
            setResults((prev) =>
              page === 1 ? data.results || [] : [...prev, ...(data.results || [])]
            );
            setTotalPages(data.totalPages || 1);
            setTotalResults(data.totalResults ?? (data.results || []).length);
            setSource('anilist');
          }
        } else if (mediaFilter === 'all') {
          // Search TMDB (non-anime) + AniList (anime) in parallel
          const [tmdbData, aniRes] = await Promise.all([
            fetchTMDBSearch(q, page, 'all'),
            api.get('/anilist/search', { params: { q, page } }).catch(() => ({ data: { results: [] } })),
          ]);

          const tmdbFiltered = (tmdbData?.results || []).filter(
            (item) => !(item.originalLanguage === 'ja' && item.genreIds?.includes(16))
          );
          const aniResults = aniRes?.data?.results || [];

          // Interleave AniList anime + TMDB movies/series cleanly
          const combined = [];
          const maxLen = Math.max(tmdbFiltered.length, aniResults.length);
          for (let i = 0; i < maxLen; i++) {
            if (tmdbFiltered[i]) combined.push(tmdbFiltered[i]);
            if (aniResults[i]) combined.push(aniResults[i]);
          }

          if (!cancelled) {
            setResults((prev) => (page === 1 ? combined : [...prev, ...combined]));
            setTotalPages(
              Math.max(tmdbData?.totalPages || 1, aniRes?.data?.totalPages || 1)
            );
            setTotalResults(
              (tmdbData?.totalResults || 0) + (aniRes?.data?.totalResults || aniResults.length)
            );
            setSource(tmdbData?.source || 'live');
          }
        } else {
          // Movie or TV Series via TMDB
          const data = await fetchTMDBSearch(q, page, mediaFilter);
          if (!cancelled && data) {
            setResults((prev) =>
              page === 1 ? data.results || [] : [...prev, ...(data.results || [])]
            );
            setTotalPages(data.totalPages || 1);
            setTotalResults(data.totalResults ?? (data.results || []).length);
            setSource(data.source || 'live');
          }
        }
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }, page === 1 ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, page, mediaFilter]);

  const handleInput = (val) => {
    setQuery(val);
    setPage(1);
    if (val.trim()) {
      setSearchParams({ q: val });
    } else {
      setSearchParams({});
    }
  };

  const handleFilterChange = (nextType) => {
    setMediaFilter(nextType);
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-[#070a12] pt-24 pb-16 px-4 md:px-10 max-w-[1600px] mx-auto">
      <div className="max-w-2xl mb-6">
        <h1 className="font-display text-2xl md:text-3xl font-bold text-white mb-4">Search Library</h1>
        <div className="relative">
          <SearchIcon className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleInput(e.target.value)}
            placeholder={
              mediaFilter === 'anime'
                ? 'Search anime on AniList (e.g. Naruto, Attack on Titan)...'
                : 'Search movies, TV series, or anime...'
            }
            autoFocus
            className="w-full pl-12 pr-11 py-3.5 rounded-xl bg-[#0d1322] border border-white/15 focus:border-cyan-400 text-white text-base outline-none transition shadow-inner"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => handleInput('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Type filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Titles' },
            { id: 'movie', label: 'Movies' },
            { id: 'tv', label: 'TV Series' },
            { id: 'anime', label: 'Anime' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleFilterChange(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                mediaFilter === tab.id
                  ? tab.id === 'anime'
                    ? 'bg-purple-600 text-white'
                    : 'bg-white text-black'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {query.trim() && !loading && (
          <p className="text-xs text-zinc-400">
            {totalResults.toLocaleString()} result{totalResults === 1 ? '' : 's'}
            {source === 'anilist' ? ' (AniList)' : ''}
            {source === 'fallback' ? ' (Offline Catalog)' : ''}
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="aspect-[2/3] bg-zinc-800/70 rounded-md animate-pulse" />
          ))}
        </div>
      ) : query.trim() && results.length === 0 ? (
        <div className="py-20 text-center text-zinc-400">
          <p className="text-lg font-medium text-white mb-1">
            No results found for &ldquo;{query}&rdquo;
          </p>
          <p className="text-sm">
            Try another title or switch between Movies, TV Series, and Anime tabs.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {results.map((item, idx) => (
              <MediaCard key={`${item.mediaType}-${item.id}-${idx}`} item={item} fluid />
            ))}
          </div>

          {page < totalPages && (
            <div className="mt-10 flex justify-center">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                className="px-8 py-3 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-sm font-semibold text-white transition cursor-pointer"
              >
                {loadingMore ? 'Loading more...' : 'Load More Results'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
