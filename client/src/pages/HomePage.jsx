import { useEffect, useState } from 'react';
import api from '../utils/api';
import { isDirectTMDBPreferred, tryDirectTMDBHome } from '../utils/tmdbDirect';
import { useAuth } from '../context/AuthContext';
import HeroBillboard from '../components/HeroBillboard';
import CarouselRow from '../components/CarouselRow';

export default function HomePage() {
  const { watchHistory, user, activeProfile } = useAuth();
  const [catalog, setCatalog] = useState({ hero: null, rows: [] });
  const [animeRows, setAnimeRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadHome = async () => {
      try {
        const animePromise = api
          .get('/anilist/home')
          .then((res) => res.data)
          .catch(() => null);

        let data = null;
        if (isDirectTMDBPreferred()) {
          try {
            data = await tryDirectTMDBHome();
          } catch {
            // fall through
          }
        }

        if (!data) {
          const res = await api.get('/tmdb/home');
          data = res.data;
          if (data?.source === 'fallback') {
            try {
              const direct = await tryDirectTMDBHome();
              if (direct?.rows?.length) data = direct;
            } catch {
              // keep fallback
            }
          }
        }

        const animeData = await animePromise;
        if (!cancelled && data) {
          setCatalog(data);
        }
        if (!cancelled && animeData) {
          const rows = [];
          if (animeData.trending?.length) {
            rows.push({ id: 'anime-trending', title: 'Trending Anime', items: animeData.trending });
          }
          if (animeData.popular?.length) {
            rows.push({ id: 'anime-popular', title: 'Popular Anime Series', items: animeData.popular });
          }
          setAnimeRows(rows);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Unable to load movies & series.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadHome();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#141414] pb-16">
      <HeroBillboard hero={catalog.hero} />

      <div className="-mt-12 md:-mt-20 relative z-20 space-y-2">
        {catalog.source === 'fallback' && (
          <div className="mx-4 md:mx-10 mb-4 px-4 py-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>
              <strong>Offline / Fallback Catalog Active:</strong> Your current network could not reach the catalog server. Showing curated titles — playback and all app features remain active.
            </span>
          </div>
        )}

        {error && (
          <div className="mx-4 md:mx-10 mb-6 p-4 rounded-lg bg-[#E50914]/15 border border-[#E50914]/50 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Continue Watching from MongoDB */}
        {watchHistory.length > 0 && (
          <CarouselRow
            title={`Continue Watching for ${activeProfile?.name || user?.name?.split(' ')[0] || 'You'}`}
            items={watchHistory}
            isHistory
          />
        )}

        {/* My List Row if saved items exist */}
        {user?.myList?.length > 0 && (
          <CarouselRow title="My List" items={user.myList} />
        )}

        {loading ? (
          [1, 2, 3].map((row) => (
            <div key={row} className="px-4 md:px-10 mb-8">
              <div className="h-6 w-52 bg-zinc-800 rounded mb-3 animate-pulse" />
              <div className="flex gap-3 overflow-hidden">
                {[1, 2, 3, 4, 5, 6, 7].map((card) => (
                  <div
                    key={card}
                    className="shrink-0 w-40 md:w-48 aspect-[2/3] bg-zinc-800/70 rounded-md animate-pulse"
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <>
            {catalog.rows.slice(0, 3).map((row) => (
              <CarouselRow
                key={row.id}
                title={row.title}
                items={row.items}
                variant={row.variant || 'default'}
              />
            ))}
            {animeRows.map((row) => (
              <CarouselRow key={row.id} title={row.title} items={row.items} />
            ))}
            {catalog.rows.slice(3).map((row) => (
              <CarouselRow
                key={row.id}
                title={row.title}
                items={row.items}
                variant={row.variant || 'default'}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
