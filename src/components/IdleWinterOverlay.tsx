import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playRewardSparkle } from '../utils/soundEngine';

const IDLE_TIMEOUT_MS = 10000;
const FADE_OUT_MS = 680;

interface IdleSnowflake {
  id: number;
  left: string;
  size: number;
  dur: string;
  delay: string;
  drift: string;
  blur: boolean;
}

interface ThawBurst {
  id: number;
  x: number;
  y: number;
}

interface IdleWinterOverlayProps {
  /** Incremented externally when the user clicks "جرّب حركة الثلج" to preview immediately */
  previewTrigger?: number;
  muted?: boolean;
}

/**
 * Tiny pixel-styled winter climber sprite matching the chat screenshot's rope animation.
 */
function PixelClimber({
  jacketColor,
  hatColor,
  scarfColor,
  flip = false,
}: {
  jacketColor: string;
  hatColor: string;
  scarfColor: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 28 34"
      className={`h-8 w-7 drop-shadow-[0_3px_6px_rgba(12,42,64,0.45)] sm:h-10 sm:w-8 ${flip ? '-scale-x-100' : ''}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="12" y="0" width="4" height="5" fill="#E2F2FF" />
      <rect x="9" y="5" width="10" height="4" fill={hatColor} />
      <rect x="8" y="8" width="12" height="2" fill="#FFFFFF" />
      <rect x="16" y="3" width="3" height="3" fill="#FFFFFF" />
      <rect x="9" y="10" width="10" height="6" fill="#F8D2B5" />
      <rect x="11" y="12" width="2" height="2" fill="#1E293B" />
      <rect x="15" y="12" width="2" height="2" fill="#1E293B" />
      <rect x="8" y="16" width="12" height="3" fill={scarfColor} />
      <rect x="18" y="17" width="4" height="5" fill={scarfColor} />
      <rect x="4" y="19" width="5" height="8" fill="#5C4033" />
      <rect x="8" y="19" width="12" height="8" fill={jacketColor} />
      <rect x="16" y="14" width="4" height="5" fill={jacketColor} />
      <rect x="17" y="11" width="3" height="3" fill="#F8D2B5" />
      <rect x="9" y="27" width="4" height="4" fill="#334155" />
      <rect x="15" y="27" width="4" height="4" fill="#334155" />
      <rect x="8" y="31" width="5" height="3" fill="#1E1B18" />
      <rect x="15" y="31" width="5" height="3" fill="#1E1B18" />
    </svg>
  );
}

/**
 * Tiny pixel-styled winter sledder sliding across the frosty bottom snow ridge.
 */
function PixelSledder() {
  return (
    <svg
      viewBox="0 0 42 30"
      className="h-7 w-10 drop-shadow-[0_3px_5px_rgba(12,42,64,0.38)] sm:h-9 sm:w-12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="4" y="25" width="34" height="2" fill="#6E4427" />
      <rect x="36" y="22" width="3" height="3" fill="#6E4427" />
      <rect x="7" y="22" width="24" height="3" fill="#A06238" />
      <rect x="13" y="14" width="11" height="8" fill="#FF2E5B" />
      <rect x="15" y="8" width="8" height="6" fill="#F8D2B5" />
      <rect x="19" y="10" width="2" height="2" fill="#1E293B" />
      <rect x="14" y="5" width="9" height="3" fill="#0EA5E9" />
      <rect x="12" y="3" width="3" height="3" fill="#FFFFFF" />
      <rect x="6" y="13" width="8" height="3" fill="#FACC15" />
      <rect x="3" y="11" width="4" height="3" fill="#FACC15" />
    </svg>
  );
}

function FrostBranch({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={`pointer-events-none absolute h-24 w-24 text-white/85 sm:h-28 sm:w-28 ${className}`}
      fill="none"
    >
      <path d="M4 116 L84 36 M4 116 L76 116 M4 116 L4 44" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M28 92 L50 88 M48 72 L44 50 M26 116 L36 100 M52 116 L60 104 M4 84 L20 76 M4 62 L18 54" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.72" />
      <circle cx="84" cy="36" r="2.8" fill="#FFFFFF" className="animate-frost-twinkle" />
      <circle cx="76" cy="116" r="2" fill="#BAE6FD" className="animate-frost-twinkle" style={{ animationDelay: '0.8s' }} />
      <circle cx="4" cy="44" r="2" fill="#BAE6FD" className="animate-frost-twinkle" style={{ animationDelay: '0.4s' }} />
    </svg>
  );
}

export function IdleWinterOverlay({ previewTrigger = 0, muted = true }: IdleWinterOverlayProps) {
  const [phase, setPhase] = useState<'hidden' | 'active' | 'exiting'>('hidden');
  const [cycleKey, setCycleKey] = useState(0);
  const [thawBurst, setThawBurst] = useState<ThawBurst | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewGuardRef = useRef(0);
  const lastMotionRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const snowflakes = useMemo<IdleSnowflake[]>(
    () =>
      Array.from({ length: 30 }, (_, i) => ({
        id: i,
        left: `${(i * 3.7 + (i % 5) * 1.9) % 100}%`,
        size: 3 + (i % 3) * 2,
        dur: `${4 + (i % 5) * 0.85}s`,
        delay: `${(i % 7) * -0.7}s`,
        drift: `${i % 2 === 0 ? '' : '-'}${14 + (i % 4) * 11}px`,
        blur: i % 3 === 0,
      })),
    []
  );

  const scheduleIdle = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      if (phaseRef.current === 'hidden') {
        setCycleKey((k) => k + 1);
        setPhase('active');
      }
    }, IDLE_TIMEOUT_MS);
  }, []);

  const dismiss = useCallback(
    (x?: number, y?: number) => {
      if (phaseRef.current !== 'active') return;
      if (Date.now() < previewGuardRef.current) return;
      if (typeof x === 'number' && typeof y === 'number') {
        setThawBurst({ id: Date.now(), x, y });
        window.setTimeout(() => setThawBurst(null), 700);
        if (!mutedRef.current) playRewardSparkle(false);
      }
      setPhase('exiting');
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      exitTimerRef.current = setTimeout(() => {
        setPhase('hidden');
        scheduleIdle();
      }, FADE_OUT_MS);
    },
    [scheduleIdle]
  );

  useEffect(() => {
    const onUserActivity = (ev: Event) => {
      if (phaseRef.current === 'active') {
        if (ev instanceof PointerEvent) {
          dismiss(ev.clientX, ev.clientY);
        } else if (typeof TouchEvent !== 'undefined' && ev instanceof TouchEvent && ev.touches[0]) {
          dismiss(ev.touches[0].clientX, ev.touches[0].clientY);
        } else {
          dismiss();
        }
      } else {
        scheduleIdle();
      }
    };

    const onDeviceMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const prev = lastMotionRef.current;
      lastMotionRef.current = { x: acc.x, y: acc.y, z: acc.z };
      if (!prev) return;
      const delta = Math.abs(acc.x - prev.x) + Math.abs(acc.y - prev.y) + Math.abs(acc.z - prev.z);
      // Ignore tiny hand jitter; only reset or thaw when phone actually moves
      if (delta > 3.2) {
        if (phaseRef.current === 'active') {
          dismiss();
        } else {
          scheduleIdle();
        }
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'touchstart',
      'touchmove',
      'wheel',
      'scroll',
      'keydown',
    ];

    events.forEach((ev) => window.addEventListener(ev, onUserActivity, { passive: true }));
    window.addEventListener('devicemotion', onDeviceMotion, { passive: true });
    scheduleIdle();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, onUserActivity));
      window.removeEventListener('devicemotion', onDeviceMotion);
    };
  }, [dismiss, scheduleIdle]);

  useEffect(() => {
    if (previewTrigger > 0) {
      previewGuardRef.current = Date.now() + 950;
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      setCycleKey((k) => k + 1);
      setPhase('active');
    }
  }, [previewTrigger]);

  if (phase === 'hidden' && !thawBurst) return null;

  const isVisible = phase === 'active';

  return (
    <>
      {phase !== 'hidden' && (
        <div
          key={cycleKey}
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[55] overflow-hidden transition-opacity duration-[680ms] ease-out ${
            isVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Full-screen subtle cold frost vignette around edges */}
          <div
            className="animate-frost-creep absolute inset-0"
            style={{
              boxShadow:
                'inset 0 0 85px rgba(125, 211, 252, 0.38), inset 0 0 28px rgba(240, 249, 255, 0.42)',
            }}
          />

          {/* Top delicate frost corner crystals */}
          <FrostBranch className="left-0 top-0 -scale-y-100 opacity-55" />
          <FrostBranch className="right-0 top-0 -scale-x-100 -scale-y-100 opacity-55" />

          {/* Bottom frosted glass panel matching the chat screenshot */}
          <div className="absolute inset-x-2 bottom-2 h-48 overflow-hidden rounded-[28px] border border-sky-200/75 bg-sky-100/22 shadow-[0_-8px_36px_rgba(125,211,252,0.42),inset_0_0_28px_rgba(255,255,255,0.6)] backdrop-blur-[4px] sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:h-56 sm:w-[min(560px,92vw)] sm:-translate-x-1/2">
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(186, 230, 253, 0.25) 0%, rgba(224, 242, 254, 0.56) 62%, rgba(240, 249, 255, 0.85) 100%)',
              }}
            />

            {/* Corner frost crystals inside the frozen bottom frame */}
            <FrostBranch className="bottom-0 left-0 opacity-95" />
            <FrostBranch className="bottom-0 right-0 -scale-x-100 opacity-95" />

            {/* Falling snow inside the frosted box */}
            <div className="absolute inset-0 overflow-hidden">
              {snowflakes.map((f) => (
                <span
                  key={f.id}
                  className="animate-winter-snow absolute top-0 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)]"
                  style={
                    {
                      left: f.left,
                      width: f.size,
                      height: f.size,
                      filter: f.blur ? 'blur(0.7px)' : undefined,
                      '--dur': f.dur,
                      '--delay': f.delay,
                      '--drift': f.drift,
                    } as CSSProperties
                  }
                />
              ))}
            </div>

            {/* Diagonal climbing ropes */}
            <svg
              viewBox="0 0 600 220"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
            >
              <line x1="90" y1="0" x2="285" y2="210" stroke="#60A5FA" strokeWidth="1.8" strokeDasharray="4 3" strokeOpacity="0.88" />
              <line x1="505" y1="0" x2="315" y2="205" stroke="#38BDF8" strokeWidth="1.8" strokeDasharray="4 3" strokeOpacity="0.88" />
              <line x1="210" y1="10" x2="380" y2="215" stroke="#FFFFFF" strokeWidth="1.2" strokeOpacity="0.65" />
            </svg>

            {/* Pixel Climbers rappelling along the ropes */}
            <div className="animate-rope-left absolute bottom-14 left-[20%] sm:left-[24%]">
              <div className="animate-climber-bounce">
                <PixelClimber jacketColor="#D9483B" hatColor="#FACC15" scarfColor="#FFFFFF" />
              </div>
            </div>

            <div className="animate-rope-right absolute bottom-14 right-[20%] sm:right-[24%]">
              <div className="animate-climber-bounce" style={{ animationDelay: '0.45s' }}>
                <PixelClimber jacketColor="#0284C7" hatColor="#FF2E5B" scarfColor="#E0F2FE" flip />
              </div>
            </div>

            {/* Pixel Sledder sliding on bottom snow */}
            <div className="animate-sled-slide absolute bottom-9 left-[14%] sm:bottom-11 sm:left-[18%]">
              <PixelSledder />
            </div>

            {/* Soft snow hills */}
            <svg
              viewBox="0 0 1440 80"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 h-12 w-full sm:h-14"
            >
              <path
                d="M0 32 Q240 4 480 30 T960 22 Q1220 8 1440 28 L1440 80 L0 80 Z"
                fill="#E0F2FE"
                fillOpacity="0.8"
              />
              <path
                d="M0 48 Q340 22 680 46 T1440 40 L1440 80 L0 80 Z"
                fill="#F8FAFC"
                fillOpacity="0.92"
              />
            </svg>

            {/* Quiet Arabic hint to touch screen to melt frost */}
            <div className="absolute inset-x-0 top-2.5 flex justify-center">
              <span className="rounded-full bg-slate-900/45 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                تجمّدت الشاشة · المسها لإذابة الجليد
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Touch-to-thaw ice sparkle burst */}
      {thawBurst && (
        <div
          key={thawBurst.id}
          aria-hidden="true"
          className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2"
          style={{ left: thawBurst.x, top: thawBurst.y }}
        >
          <div className="animate-thaw-ring h-20 w-20 rounded-full border-2 border-sky-200/90 shadow-[0_0_24px_rgba(125,211,252,0.8)]" />
        </div>
      )}
    </>
  );
}
