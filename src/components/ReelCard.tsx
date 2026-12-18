import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  EyeOff,
  Gauge,
  Heart,
  Link2,
  MessageCircle,
  MoreVertical,
  Music2,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ReelItem } from '../types/reel';
import { formatCount } from '../utils/arabicSearch';
import { playLikeSound, unlockAudio } from '../utils/soundEngine';
import { loadVideoBlob } from '../utils/storage';
import { PLAYABLE_SCENES, ReelCanvas } from './ReelCanvas';

interface ReelCardProps {
  reel: ReelItem;
  isActive: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isFollowed: boolean;
  commentCount: number;
  muted: boolean;
  speed: number;
  autoScroll: boolean;
  isSearchReplay?: boolean;
  onToggleLike: (id: string) => void;
  onToggleSave: (id: string) => void;
  onToggleFollow: (handle: string) => void;
  onOpenComments: (reel: ReelItem) => void;
  onShare: (reel: ReelItem) => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onHideReel: (id: string) => void;
  onEarnPoints: (amount: number) => void;
  onAutoNext?: () => void;
}

export const ReelCard: React.FC<ReelCardProps> = ({
  reel,
  isActive,
  isLiked,
  isSaved,
  isFollowed,
  commentCount,
  muted,
  speed,
  autoScroll,
  isSearchReplay = false,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onOpenComments,
  onShare,
  onToggleMute,
  onCycleSpeed,
  onHideReel,
  onEarnPoints,
  onAutoNext,
}) => {
  const [isHoldingPause, setIsHoldingPause] = useState(false);
  const [progress, setProgress] = useState(0);
  const [heartBurst, setHeartBurst] = useState<{ x: number; y: number; key: number } | null>(null);
  const [soundPulse, setSoundPulse] = useState<{ muted: boolean; key: number } | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [expandedCaption, setExpandedCaption] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didLongPressRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isRealVideo = reel.sceneType === 'video_url' || reel.sceneType === 'video_blob';
  const videoSrc = reel.sceneType === 'video_blob' ? blobUrl : reel.videoUrl || null;

  // Load real video blob from IndexedDB if user uploaded one
  useEffect(() => {
    if (reel.sceneType !== 'video_blob' || !reel.blobKey) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    loadVideoBlob(reel.blobKey).then((blob) => {
      if (cancelled || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setBlobUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [reel.sceneType, reel.blobKey]);

  // Reset error/ready state if reel changes
  useEffect(() => {
    setVideoError(false);
    setVideoReady(false);
    setProgress(0);
  }, [reel.id]);

  // Control real <video> element playback
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    v.playbackRate = speed;
    if (isActive && !isHoldingPause) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isActive, isHoldingPause, muted, speed, blobUrl, videoSrc]);

  // Cleanup when leaving active slot
  useEffect(() => {
    if (!isActive) {
      setIsHoldingPause(false);
      setShowMoreMenu(false);
      setExpandedCaption(false);
    }
  }, [isActive]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const flashSoundPulse = (nextMuted: boolean) => {
    const key = Date.now();
    setSoundPulse({ muted: nextMuted, key });
    window.setTimeout(() => {
      setSoundPulse((prev) => (prev && prev.key === key ? null : prev));
    }, 650);
  };

  const handlePointerDown = () => {
    if (PLAYABLE_SCENES.has(reel.sceneType)) return;
    didLongPressRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      setIsHoldingPause(true);
    }, 260);
  };

  const handlePointerEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (isHoldingPause) {
      setIsHoldingPause(false);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (showMoreMenu) {
      setShowMoreMenu(false);
      return;
    }
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    unlockAudio();
    if (PLAYABLE_SCENES.has(reel.sceneType)) return;

    const now = Date.now();
    const isDouble = now - lastTapRef.current < 260;
    lastTapRef.current = now;

    if (isDouble) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      setHeartBurst({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        key: now,
      });
      if (!isLiked) onToggleLike(reel.id);
      playLikeSound(muted);
      window.setTimeout(() => {
        setHeartBurst((prev) => (prev && prev.key === now ? null : prev));
      }, 780);
    } else {
      // Single tap toggles mute/unmute with crisp speaker pulse (Instagram Reels behavior)
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = setTimeout(() => {
        const nextMuted = !muted;
        onToggleMute();
        flashSoundPulse(nextMuted);
      }, 240);
    }
  };

  const likeCount = reel.initialLikes + (isLiked ? 1 : 0);
  const shareCount = reel.initialShares;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black select-none">
      {/* Media Layer */}
      <div
        className="relative h-full w-full cursor-pointer"
        onClick={handleStageClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {isRealVideo && videoSrc && !videoError ? (
          <>
            {reel.coverImage && !videoReady && (
              <img
                src={reel.coverImage}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            )}
            <video
              ref={videoRef}
              src={videoSrc}
              poster={reel.coverImage}
              preload="metadata"
              playsInline
              loop={!autoScroll}
              muted={muted}
              onLoadedData={() => setVideoReady(true)}
              onCanPlay={() => setVideoReady(true)}
              onError={() => setVideoError(true)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration > 0) setProgress(v.currentTime / v.duration);
              }}
              onEnded={() => {
                if (autoScroll && onAutoNext) onAutoNext();
              }}
              className="h-full w-full object-cover"
            />
          </>
        ) : (
          <ReelCanvas
            reel={reel}
            isActive={isActive}
            isPaused={isHoldingPause}
            muted={muted}
            speed={speed}
            onProgress={setProgress}
            onLoopComplete={autoScroll ? onAutoNext : undefined}
            onEarnPoints={onEarnPoints}
          />
        )}

        {/* Double-Tap Heart Burst */}
        {heartBurst && (
          <div
            key={heartBurst.key}
            className="animate-heart-burst pointer-events-none absolute z-30"
            style={{ left: heartBurst.x, top: heartBurst.y }}
          >
            <Heart className="h-24 w-24 fill-white text-white drop-shadow-[0_6px_28px_rgba(255,46,91,0.75)]" />
          </div>
        )}

        {/* Brief Instagram Centered Speaker Pulse on Single Tap */}
        {soundPulse && (
          <div
            key={soundPulse.key}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 backdrop-blur-md transition-opacity">
              {soundPulse.muted ? (
                <VolumeX className="h-7 w-7 text-white" />
              ) : (
                <Volume2 className="h-7 w-7 text-white" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Measured Gradient Scrims for Legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-64 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-20 bg-gradient-to-b from-black/55 to-transparent"
      />

      {/* Quiet Replay Context Indicator (only when opened via Search) */}
      {isSearchReplay && (
        <div className="pointer-events-none absolute right-4 top-16 z-30 rounded-full bg-black/50 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
          إعادة مشاهدة من البحث
        </div>
      )}

      {/* Left-Side Authentic Instagram Action Rail (RTL Native Layout) */}
      <div
        className="absolute bottom-[78px] left-2.5 z-30 flex flex-col items-center gap-4 sm:bottom-6 sm:left-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Like */}
        <button
          onClick={() => {
            unlockAudio();
            if (!isLiked) playLikeSound(muted);
            onToggleLike(reel.id);
          }}
          className="flex min-w-[44px] flex-col items-center gap-1 text-white transition active:scale-90"
          aria-label={isLiked ? 'إلغاء الإعجاب' : 'إعجاب'}
        >
          <Heart
            className={`h-[29px] w-[29px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition ${
              isLiked ? 'scale-110 fill-[#FF2E5B] text-[#FF2E5B]' : 'stroke-[1.9] text-white'
            }`}
          />
          <span className="font-mono-num text-[11.5px] font-semibold drop-shadow">
            {formatCount(likeCount)}
          </span>
        </button>

        {/* Comments */}
        <button
          onClick={() => onOpenComments(reel)}
          className="flex min-w-[44px] flex-col items-center gap-1 text-white transition active:scale-90"
          aria-label="التعليقات"
        >
          <MessageCircle className="h-[28px] w-[28px] stroke-[1.9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" />
          <span className="font-mono-num text-[11.5px] font-semibold drop-shadow">
            {formatCount(commentCount)}
          </span>
        </button>

        {/* Share (Paper Plane) */}
        <button
          onClick={() => onShare(reel)}
          className="flex min-w-[44px] flex-col items-center gap-1 text-white transition active:scale-90"
          aria-label="إرسال ومشاركة"
        >
          <Send className="h-[26px] w-[26px] -rotate-12 stroke-[1.9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" />
          <span className="font-mono-num text-[11.5px] font-semibold drop-shadow">
            {formatCount(shareCount)}
          </span>
        </button>

        {/* More Menu (⋮) */}
        <div className="relative">
          <button
            onClick={() => setShowMoreMenu((m) => !m)}
            className="flex h-9 w-9 items-center justify-center text-white transition hover:opacity-80 active:scale-90"
            aria-label="المزيد من الخيارات"
          >
            <MoreVertical className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" />
          </button>

          {showMoreMenu && (
            <div className="animate-sheet-up absolute bottom-10 left-0 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#1A1A1F]/95 py-1.5 shadow-2xl backdrop-blur-xl">
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleSave(reel.id);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-medium text-white transition hover:bg-white/10"
              >
                <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-white text-white' : 'text-white/75'}`} />
                <span>{isSaved ? 'إزالة من المحفوظات' : 'حفظ الريلز'}</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  unlockAudio();
                  const nextMuted = !muted;
                  onToggleMute();
                  flashSoundPulse(nextMuted);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-medium text-white transition hover:bg-white/10"
              >
                {muted ? <Volume2 className="h-4 w-4 text-white/75" /> : <VolumeX className="h-4 w-4 text-white/75" />}
                <span>{muted ? 'تشغيل الصوت' : 'كتم الصوت'}</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onCycleSpeed();
                }}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-right text-xs font-medium text-white transition hover:bg-white/10"
              >
                <span className="flex items-center gap-2.5">
                  <Gauge className="h-4 w-4 text-white/75" />
                  <span>سرعة التشغيل</span>
                </span>
                <span className="font-mono-num text-[11px] text-white/60">{speed}x</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onShare(reel);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-medium text-white transition hover:bg-white/10"
              >
                <Link2 className="h-4 w-4 text-white/75" />
                <span>نسخ الرابط</span>
              </button>
              <div className="my-1 border-t border-white/10" />
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onHideReel(reel.id);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-medium text-[#FF5D80] transition hover:bg-white/10"
              >
                <EyeOff className="h-4 w-4" />
                <span>غير مهتم · إخفاء</span>
              </button>
            </div>
          )}
        </div>

        {/* Instagram Rounded-Square Audio Cover Thumbnail */}
        <button
          onClick={() => {
            unlockAudio();
            const nextMuted = !muted;
            onToggleMute();
            flashSoundPulse(nextMuted);
          }}
          className="relative h-8 w-8 overflow-hidden rounded-md border-[1.5px] border-white/85 shadow-md transition active:scale-90"
          aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {reel.coverImage ? (
            <img
              src={reel.coverImage}
              alt=""
              className={`h-full w-full object-cover ${isActive && !isHoldingPause ? 'animate-disc-spin' : ''}`}
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center"
              style={{ backgroundColor: reel.creatorAvatarColor }}
            >
              <Music2 className="h-4 w-4 text-white" />
            </div>
          )}
          {muted && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <VolumeX className="h-3.5 w-3.5 text-white" />
            </div>
          )}
        </button>
      </div>

      {/* Bottom-Right Authentic Instagram Creator & Caption Overlay (RTL) */}
      <div
        className="absolute bottom-[78px] left-16 right-3.5 z-30 flex flex-col gap-2 text-right sm:bottom-6 sm:left-16 sm:right-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Creator Row: Avatar + Handle + Verified + Outlined Follow Button */}
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/70 text-xs font-bold text-white shadow"
            style={{ backgroundColor: reel.creatorAvatarColor }}
          >
            {reel.creatorName.slice(0, 1)}
          </div>

          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate text-[13.5px] font-bold text-white drop-shadow" dir="ltr">
              {reel.creatorHandle.replace(/^@/, '')}
            </span>
            {reel.verified && (
              <BadgeCheck className="h-[15px] w-[15px] shrink-0 fill-[#0095F6] text-white" />
            )}
          </div>

          <button
            onClick={() => onToggleFollow(reel.creatorHandle)}
            className={`mr-1 rounded-lg border px-2.5 py-[3px] text-[12px] font-semibold transition whitespace-nowrap shrink-0 backdrop-blur-[2px] ${
              isFollowed
                ? 'border-white/40 bg-black/25 text-white/90'
                : 'border-white/80 bg-transparent text-white hover:bg-white/15'
            }`}
          >
            {isFollowed ? 'متابَع' : 'متابعة'}
          </button>
        </div>

        {/* Expandable Caption */}
        <button
          onClick={() => setExpandedCaption((x) => !x)}
          className={`text-right text-[13px] leading-[1.45] text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] ${
            expandedCaption ? '' : 'line-clamp-2'
          }`}
        >
          {reel.caption}
        </button>

        {/* Audio Line */}
        <div className="flex items-center gap-1.5 text-[12px] font-medium text-white/90 drop-shadow">
          <Music2 className="h-3.5 w-3.5 shrink-0 text-white" />
          <span className="truncate">{reel.soundName}</span>
          {!isRealVideo && (
            <span className="mr-1 rounded bg-black/45 px-1.5 py-0.5 text-[10px] text-white/75">
              تفاعلي
            </span>
          )}
        </div>
      </div>

      {/* Hairline Instagram White Progress Bar */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-16 z-30 h-[2px] bg-white/20 sm:bottom-0"
      >
        <div
          className="h-full bg-white/90 transition-[width] duration-100"
          style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        />
      </div>
    </div>
  );
};
