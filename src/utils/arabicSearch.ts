import type { ReelItem } from '../types/reel';

export function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // remove tashkeel & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesReelSearch(reel: ReelItem, rawQuery: string): boolean {
  const q = normalizeArabic(rawQuery);
  if (!q) return true;

  const haystack = normalizeArabic(
    [
      reel.title,
      reel.caption,
      reel.creatorName,
      reel.creatorHandle,
      reel.categoryLabel,
      reel.soundName,
      ...(reel.tags || []),
      ...(reel.memeLines || []),
    ].join(' ')
  );

  const tokens = q.split(' ').filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

export function formatCount(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(value);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatRelativeArabic(timestamp: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `منذ ${diffHr} س`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'أمس';
  if (diffDays < 30) return `منذ ${diffDays} ي`;
  return `منذ ${Math.floor(diffDays / 30)} ش`;
}
