import React from 'react';
import {
  Check,
  Disc,
  Flame,
  Gamepad2,
  Laugh,
  Play,
  Sparkles,
  Target,
  Waves,
  Zap,
} from 'lucide-react';
import type { ReelItem } from '../types/reel';
import { formatCount, formatDuration } from '../utils/arabicSearch';

interface ReelThumbProps {
  reel: ReelItem;
  watched?: boolean;
  onClick: () => void;
}

function SceneGlyph({ scene }: { scene: ReelItem['sceneType'] }) {
  const cls = 'h-8 w-8 text-white/90 drop-shadow';
  switch (scene) {
    case 'bouncing_ring':
    case 'spiral_orbit':
      return <Disc className={cls} />;
    case 'marble_race':
    case 'gravity_crush':
      return <Flame className={cls} />;
    case 'meme_bounce':
    case 'dvd_corner':
      return <Laugh className={cls} />;
    case 'subway_dodge':
    case 'laser_grid':
      return <Gamepad2 className={cls} />;
    case 'reaction_quiz':
    case 'bubble_pop':
      return <Target className={cls} />;
    case 'kinetic_sand':
    case 'pendulum_wave':
      return <Waves className={cls} />;
    case 'block_slice':
    case 'hydraulic_press':
      return <Zap className={cls} />;
    case 'video_blob':
    case 'video_url':
      return <Play className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

export const ReelThumb: React.FC<ReelThumbProps> = ({ reel, watched = false, onClick }) => {
  const [c1, c2, c3] = reel.palette;

  return (
    <button
      onClick={onClick}
      className="group relative aspect-[9/16] w-full overflow-hidden rounded-xl border border-white/10 bg-[#121215] text-right transition duration-200 hover:border-white/30 active:scale-[0.98]"
    >
      {reel.coverImage ? (
        <img
          src={reel.coverImage}
          alt={reel.title}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center p-4 transition duration-300 group-hover:scale-105"
          style={{
            background: `radial-gradient(circle at 30% 25%, ${c1}55, transparent 60%), radial-gradient(circle at 75% 75%, ${c2}44, transparent 58%), ${c3}`,
          }}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-black/35 backdrop-blur-sm">
            <SceneGlyph scene={reel.sceneType} />
          </div>
          {reel.memeLines && reel.memeLines[0] && (
            <p className="font-display mt-3 line-clamp-2 text-center text-xs font-bold text-white/95">
              {reel.memeLines[0]}
            </p>
          )}
        </div>
      )}

      {/* Contrast Scrim */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/55 to-transparent" />

      {/* Quiet Unboxed Top Info */}
      <div className="absolute inset-x-2.5 top-2 flex items-center justify-between text-[11px] font-medium text-white/90">
        <span className="font-mono-num drop-shadow">{formatDuration(reel.durationSec)}</span>
        {watched && (
          <span className="inline-flex items-center gap-1 text-white/85 drop-shadow">
            <Check className="h-3.5 w-3.5 text-[#10B981]" />
            شوهد
          </span>
        )}
      </div>

      {/* Bottom Title & Unboxed Meta */}
      <div className="absolute inset-x-2.5 bottom-2.5">
        <h4 className="line-clamp-2 text-xs font-bold leading-snug text-white drop-shadow">
          {reel.title}
        </h4>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-white/75">
          <span className="truncate">{reel.categoryLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num shrink-0">{formatCount(reel.initialLikes)}</span>
        </div>
      </div>
    </button>
  );
};
