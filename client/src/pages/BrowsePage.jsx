import { useEffect, useState } from 'react';
import { Film, Tv, Flame, Sparkles } from 'lucide-react';
import api from '../utils/api';
import {
  isDirectTMDBPreferred,
  tryDirectTMDBBrowse,
  tryDirectTMDBGenres,
} from '../utils/tmdbDirect';
import MediaCard from '../components/MediaCard';
import Spinner from '../components/Spinner';

export default function BrowsePage({ type = 'movie' }) {
  const [items, setItems] = useState([]);
  const [genres, setGenres] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [selectedLang, setSelectedLang] = useState('all');
  const [sort, setSort] = useState(type === 'anime' ? 'POPULARITY_DESC' : 'popularity.desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const meta = {
    movie: { title: 'Movies', subtitle: 'Blockbusters, indie gems, and timeless cinema', icon: Film },
    tv: { title: 'TV Series', subtitle: 'Binge-worthy seasons and critically acclaimed shows', icon: Tv },
    anime: { title: 'Anime', subtitle: 'Top trending & classic anime powered by AniList', icon: Sparkles },
    new: { title: 'New & Popular', subtitle: 'Trending now and upcoming releases', icon: Flame },
  }[type];

  const Icon = meta.icon;

  useEffect(() => {
    setItems([]);
    setSelectedGenre('all');
    setSelectedLang('all');
    setSort(type === 'anime' ? 'POPULARITY_DESC' : 'popularity.desc');
    setPage(1);
  }, [type]);

  useEffect(() => {
    if (type === 'new') {
      setGenres([]);
      return;
    }
    let cancelled = false;
    const loadGenres = async () => {
      try {
        if (type === 'anime') {
          const { data } = await api.get('/anilist/genres');
          if (!cancelled) {
            setGenres((data.genres || []).map((name) => ({ id: name, name })));
          }
          return;
        }

        let data = null;
        if (isDirectTMDBPreferred()) {
          try {
            data = await tryDirectTMDBGenres();
          } catch {
            // fallback
          }
        }
        if (!data) {
          const res = await api.get('/tmdb/genres');
          data = res.data;
          if (data?.source === 'fallback') {
            try {
              data = await tryDirectTMDBGenres();
            } catch {
              // keep fallback
            }
          }
        }
        if (!cancelled && data) {
          setGenres(type === 'tv' ? data.tv || [] : data.movie || []);
        }
      } catch {
        // ignore
      }
    };
    loadGenres();
    return () => {
      cancelled = true;
    };
  }, [type]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (page === 1) setLoading(true);
      else setLoadingMore(true);

      try {
        let data = null;
        const safeSort =
          type === 'anime'
            ? (sort.includes('.') ? 'POPULARITY_DESC' : sort)
            : (sort.includes('_') ? 'popularity.desc' : sort);

        if (type === 'anime') {
          const res = await api.get('/anilist/browse', {
            params: { genre: selectedGenre, sort: safeSort, page },
          });
          data = res.data;
        } else {
          if (isDirectTMDBPreferred()) {
            try {
              data = await tryDirectTMDBBrowse(type, selectedGenre, safeSort, page, selectedLang);
            } catch {
              // fallback
            }
          }

          if (!data) {
            const res = await api.get(`/tmdb/browse/${type}`, {
              params: { genre: selectedGenre, sort: safeSort, page, lang: selectedLang },
            });
            data = res.data;
            if (data?.source === 'fallback') {
              try {
                data = await tryDirectTMDBBrowse(type, selectedGenre, safeSort, page, selectedLang);
              } catch {
                // keep fallback
              }
            }
          }
        }

        if (!cancelled && data) {
          setItems((prev) => (page === 1 ? data.results || [] : [...prev, ...(data.results || [])]));
          setTotalPages(data.totalPages || 1);
        }
      } catch (err) {
        console.error('Browse failed:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [type, selectedGenre, selectedLang, sort, page]);

  return (
    <div className="min-h-screen bg-[#070a12] pt-24 pb-16 px-4 md:px-10 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5 text-cyan-400 mb-1">
            <Icon className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-widest">Catalog</span>
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-white">{meta.title}</h1>
          <p className="text-sm text-slate-400 mt-1">{meta.subtitle}</p>
        </div>

        {type !== 'new' && (
          <div className="flex flex-wrap items-center gap-3">
            {type !== 'anime' && (
              <select
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value);
                  setPage(1);
                }}
                className="bg-[#0d1322] border border-white/15 text-white text-sm px-3.5 py-2 rounded-xl outline-none focus:border-cyan-400 cursor-pointer"
                title="Filter by original language"
              >
                <option value="all">All Languages</option>
                <option value="hi">Hindi / Bollywood</option>
                <option value="en">English</option>
                <option value="ta">Tamil</option>
                <option value="te">Telugu</option>
                <option value="ml">Malayalam</option>
                <option value="kn">Kannada</option>
                <option value="fr">French</option>
              </select>
            )}
            <label htmlFor="browse-sort" className="text-xs text-slate-400 font-medium">Sort by:</label>
            {type === 'anime' ? (
              <select
                id="browse-sort"
                aria-label="Sort titles"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="bg-[#0d1322] border border-white/15 text-white text-sm px-3.5 py-2 rounded-xl outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="POPULARITY_DESC">Most Popular</option>
                <option value="TRENDING_DESC">Trending Now</option>
                <option value="SCORE_DESC">Top Rated</option>
                <option value="START_DATE_DESC">Newest Releases</option>
              </select>
            ) : (
              <select
                id="browse-sort"
                aria-label="Sort titles"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="bg-[#0d1322] border border-white/15 text-white text-sm px-3.5 py-2 rounded-xl outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="popularity.desc">Most Popular</option>
                <option value="vote_average.desc">Top Rated</option>
                <option value={type === 'tv' ? 'first_air_date.desc' : 'primary_release_date.desc'}>
                  Newest Releases
                </option>
              </select>
            )}
          </div>
        )}
      </div>

      {/* Genre Chips */}
      {genres.length > 0 && (
        <div className="relative mb-6">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 pr-8">
          <button
            onClick={() => {
              setSelectedGenre('all');
              setPage(1);
            }}
            className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedGenre === 'all'
                ? 'bg-white text-black'
                : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            All Genres
          </button>
          {genres.map((g) => (
            <button
              key={g.id}
              onClick={() => {
                setSelectedGenre(String(g.id));
                setPage(1);
              }}
              className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedGenre === String(g.id)
                  ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-sm'
                  : 'bg-[#0d1322] border border-white/10 text-slate-300 hover:bg-[#131c31]'
              }`}
            >
              {g.name}
            </button>
          ))}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-4 w-10 bg-gradient-to-l from-[#070a12] to-transparent" />
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <Spinner className="py-24" />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {items.map((item, idx) => (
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
                {loadingMore ? 'Loading more...' : 'Load More Titles'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
