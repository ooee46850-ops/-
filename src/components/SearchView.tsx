import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { CATEGORY_FILTERS } from '../data/reelsCatalog';
import type { ReelCategory, ReelItem } from '../types/reel';
import { matchesReelSearch } from '../utils/arabicSearch';
import { ReelThumb } from './ReelThumb';

interface SearchViewProps {
  allReels: ReelItem[];
  watchedIds: Set<string>;
  onSelectReel: (reel: ReelItem) => void;
}

const SUGGESTIONS = ['رخام', 'مطر', 'دومينو', 'ميمز', 'اختبار', 'تقطيع', 'فقاعات', 'كرة'];

export const SearchView: React.FC<SearchViewProps> = ({
  allReels,
  watchedIds,
  onSelectReel,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ReelCategory | 'all'>('all');

  const results = useMemo(() => {
    return allReels.filter((r) => {
      if (category !== 'all' && r.category !== category) return false;
      return matchesReelSearch(r, query);
    });
  }, [allReels, category, query]);

  const watchedInResults = useMemo(
    () => results.filter((r) => watchedIds.has(r.id)).length,
    [results, watchedIds]
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6 lg:pb-12 lg:pt-8">
      {/* Header */}
      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold text-white">البحث والأرشيف</h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          ابحث عن أي ريلز هنا — حتى الفيديوهات التي شاهدتها مسبقاً ستجدها وتقدر تعيد تشغيلها.
        </p>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#71717A]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث بالعنوان، الصانع، الصوت، أو الكلمات..."
          className="min-h-[48px] w-full rounded-2xl border border-[#232329] bg-[#121215] pr-12 pl-12 text-sm text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/10 hover:text-white"
            aria-label="مسح البحث"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Quick Suggestions */}
      {!query && (
        <div className="no-scrollbar mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs text-[#71717A]">رائج:</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              onClick={() => setQuery(term)}
              className="shrink-0 rounded-lg border border-[#232329] bg-[#121215] px-3 py-1.5 text-xs font-medium text-[#E4E4E7] transition hover:border-white/25 hover:text-white whitespace-nowrap"
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto border-b border-[#232329] pb-3">
        {CATEGORY_FILTERS.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`min-h-[36px] shrink-0 rounded-lg px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                active
                  ? 'bg-[#FAFAFA] text-[#09090B]'
                  : 'bg-[#121215] text-[#A1A1AA] hover:bg-[#1C1C22] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Results Summary (Unboxed metadata) */}
      <div className="mt-4 flex items-center justify-between text-xs text-[#A1A1AA]">
        <span>
          <span className="font-mono-num font-semibold text-white">{results.length}</span> نتيجة
          {watchedInResults > 0 && (
            <>
              <span aria-hidden="true" className="mx-2">·</span>
              <span>
                منها <span className="font-mono-num">{watchedInResults}</span> تمت مشاهدتها
              </span>
            </>
          )}
        </span>
      </div>

      {/* Results Grid */}
      {results.length === 0 ? (
        <div className="mt-14 rounded-2xl border border-[#232329] bg-[#121215] px-6 py-14 text-center">
          <p className="font-display text-lg font-bold text-white">لم نجد نتائج مطابقة</p>
          <p className="mt-1.5 text-sm text-[#A1A1AA]">جرّب كلمة أبسط أو اختر تصنيف «الكل».</p>
          <button
            onClick={() => {
              setQuery('');
              setCategory('all');
            }}
            className="mt-5 min-h-[42px] rounded-xl bg-white px-5 text-sm font-bold text-[#09090B] transition hover:bg-[#E4E4E7]"
          >
            عرض جميع الريلز
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {results.map((reel) => (
            <ReelThumb
              key={reel.id}
              reel={reel}
              watched={watchedIds.has(reel.id)}
              onClick={() => onSelectReel(reel)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
