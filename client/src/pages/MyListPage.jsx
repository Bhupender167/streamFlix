import { useState } from 'react';
import { Bookmark, Film } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MediaCard from '../components/MediaCard';

export default function MyListPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');

  const items = (user?.myList || []).filter((item) =>
    filter === 'all' ? true : item.mediaType === filter
  );

  return (
    <div className="min-h-screen bg-[#070a12] pt-24 pb-16 px-4 md:px-10 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 mb-1">
            <Bookmark className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-widest">Personal Collection</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-white">My List</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-white/10 rounded-xl bg-white/[0.02]">
          <Film className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-white mb-1">Your list is empty</h2>
          <p className="text-sm text-zinc-400 mb-5">
            Click the + button on any movie or TV series to save it for later.
          </p>
          <Link
            to="/"
            className="inline-block px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-sm font-semibold transition"
          >
            Browse Titles
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {items.map((item) => (
            <MediaCard key={`${item.mediaType}-${item.tmdbId}`} item={item} fluid />
          ))}
        </div>
      )}
    </div>
  );
}
