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
        <h2 className="text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-2">
          {title}
          <span className="text-xs font-medium text-zinc-400 opacity-0 group-hover/row:opacity-100 transition-opacity">
            Explore all &rsaquo;
          </span>
        </h2>
      </div>

      <div className="relative">
        <button
          onClick={() => scroll('left')}
          aria-label="Scroll left"
          className="hidden md:flex absolute left-0 top-0 bottom-0 z-30 w-11 items-center justify-center bg-black/60 hover:bg-black/85 text-white opacity-0 group-hover/row:opacity-100 transition-opacity rounded-r cursor-pointer"
        >
          <ChevronLeft className="w-7 h-7" />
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
          className="hidden md:flex absolute right-0 top-0 bottom-0 z-30 w-11 items-center justify-center bg-black/60 hover:bg-black/85 text-white opacity-0 group-hover/row:opacity-100 transition-opacity rounded-l cursor-pointer"
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>
    </section>
  );
}
