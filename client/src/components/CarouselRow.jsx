import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MediaCard from './MediaCard';

export default function CarouselRow({ title, items = [], variant = 'default', isHistory = false }) {
  const rowRef = useRef(null);

  if (!items || items.length === 0) return null;

  const scroll = (direction) => {
    if (!rowRef.current) return;
    const { scrollLeft, clientWidth } = rowRef.current;
    const offset = direction === 'left' ? -clientWidth * 0.8 : clientWidth * 0.8;
    rowRef.current.scrollTo({ left: scrollLeft + offset, behavior: 'smooth' });
  };

  return (
    <section className="relative group/row mb-8 md:mb-10 px-4 md:px-10">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <span className="w-1 h-5 rounded-full bg-gradient-to-b from-indigo-400 to-cyan-400" />
          {title}
          <span className="text-xs font-medium text-cyan-400 opacity-0 group-hover/row:opacity-100 transition-opacity">
            Explore &rsaquo;
          </span>
        </h2>
      </div>

      <div className="relative">
        <button
          onClick={() => scroll('left')}
          aria-label="Scroll left"
          className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 items-center justify-center bg-[#090d16]/90 hover:bg-indigo-600/90 border border-white/15 text-white opacity-0 group-hover/row:opacity-100 transition-all rounded-full shadow-lg cursor-pointer backdrop-blur-md"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div
          ref={rowRef}
          className="flex items-stretch gap-3 md:gap-4 overflow-x-auto no-scrollbar scroll-smooth py-2"
        >
          {items.map((item, idx) => (
            <MediaCard
              key={`${item.mediaType || 'm'}-${item.tmdbId || item.id}-${idx}`}
              item={item}
              rank={variant === 'top10' ? idx + 1 : null}
              historyItem={isHistory ? item : null}
            />
          ))}
        </div>

        <button
          onClick={() => scroll('right')}
          aria-label="Scroll right"
          className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 items-center justify-center bg-[#090d16]/90 hover:bg-indigo-600/90 border border-white/15 text-white opacity-0 group-hover/row:opacity-100 transition-all rounded-full shadow-lg cursor-pointer backdrop-blur-md"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </section>
  );
}
