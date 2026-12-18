import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { ReelItem } from '../types/reel';
import {
  playCoin,
  playErrorBuzz,
  playPluck,
  playPop,
  playRewardSparkle,
  playTick,
  playWhoosh,
  setAmbientRain,
  unlockAudio,
} from '../utils/soundEngine';

export const PLAYABLE_SCENES = new Set([
  'subway_dodge',
  'gravity_crush',
  'bubble_pop',
  'reaction_quiz',
  'bouncing_ring',
]);

interface ReelCanvasProps {
  reel: ReelItem;
  isActive: boolean;
  isPaused: boolean;
  muted: boolean;
  speed: number;
  onProgress: (ratio: number) => void;
  onLoopComplete?: () => void;
  onEarnPoints: (amount: number) => void;
}

interface FloatingReward {
  id: number;
  text: string;
  x: number;
  y: number;
}

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const ReelCanvas: React.FC<ReelCanvasProps> = ({
  reel,
  isActive,
  isPaused,
  muted,
  speed,
  onProgress,
  onLoopComplete,
  onEarnPoints,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const onProgressRef = useRef(onProgress);
  const onLoopRef = useRef(onLoopComplete);
  const onEarnRef = useRef(onEarnPoints);
  const mutedRef = useRef(muted);
  const speedRef = useRef(speed);
  const pausedRef = useRef(isPaused);
  const activeRef = useRef(isActive);

  onProgressRef.current = onProgress;
  onLoopRef.current = onLoopComplete;
  onEarnRef.current = onEarnPoints;
  mutedRef.current = muted;
  speedRef.current = speed;
  pausedRef.current = isPaused;
  activeRef.current = isActive;

  // Floating +points rewards inside the game reel
  const [rewards, setRewards] = useState<FloatingReward[]>([]);
  const spawnReward = useCallback((amount: number, xPct = 50, yPct = 42) => {
    const id = Date.now() + Math.random();
    onEarnRef.current(amount);
    setRewards((prev) => [...prev.slice(-4), { id, text: `+${amount} نقطة`, x: xPct, y: yPct }]);
    window.setTimeout(() => {
      setRewards((prev) => prev.filter((r) => r.id !== id));
    }, 900);
  }, []);

  // Interactive game state refs & HUD counters
  const [quizScore, setQuizScore] = useState(0);
  const [quizRound, setQuizRound] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<'none' | 'good' | 'bad'>('none');
  const [quizOddIndex, setQuizOddIndex] = useState(() => (reel.seed * 7) % 9);

  const [poppedCount, setPoppedCount] = useState(0);
  const [runnerCoins, setRunnerCoins] = useState(0);
  const [runnerOver, setRunnerOver] = useState(false);
  const runnerStateRef = useRef({
    lane: 0, // -1, 0, 1
    targetLane: 0,
    score: 0,
    crashed: false,
    items: [] as { lane: number; p: number; kind: 'coin' | 'barrier'; hit: boolean }[],
    spawnTimer: 0,
  });

  const paddleXRef = useRef(0.5);
  const [crushScore, setCrushScore] = useState(0);
  const ringBoostRef = useRef<(() => void) | null>(null);

  const bubblesRef = useRef<
    { x: number; y: number; r: number; vx: number; vy: number; hue: number; popAt: number }[]
  >([]);

  const resetRunner = useCallback(() => {
    runnerStateRef.current = {
      lane: 0,
      targetLane: 0,
      score: 0,
      crashed: false,
      items: [],
      spawnTimer: 0.4,
    };
    setRunnerCoins(0);
    setRunnerOver(false);
    playWhoosh(mutedRef.current);
  }, []);

  const moveRunnerLane = useCallback((dir: -1 | 1) => {
    unlockAudio();
    const rs = runnerStateRef.current;
    if (rs.crashed) {
      resetRunner();
      return;
    }
    const next = Math.max(-1, Math.min(1, rs.targetLane + dir));
    if (next !== rs.targetLane) {
      rs.targetLane = next;
      playWhoosh(mutedRef.current);
    }
  }, [resetRunner]);

  // Keyboard arrow control for active Subway runner or Gravity paddle
  useEffect(() => {
    if (!isActive) return;
    if (reel.sceneType !== 'subway_dodge' && reel.sceneType !== 'gravity_crush') return;
    const onKey = (e: KeyboardEvent) => {
      if (reel.sceneType === 'subway_dodge') {
        if (e.key === 'ArrowLeft' || e.key === 'a') moveRunnerLane(-1);
        else if (e.key === 'ArrowRight' || e.key === 'd') moveRunnerLane(1);
      } else if (reel.sceneType === 'gravity_crush') {
        if (e.key === 'ArrowLeft' || e.key === 'a') paddleXRef.current = Math.max(0.14, paddleXRef.current - 0.1);
        else if (e.key === 'ArrowRight' || e.key === 'd') paddleXRef.current = Math.min(0.86, paddleXRef.current + 0.1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isActive, reel.sceneType, moveRunnerLane]);

  // Ambient rain noise when rain_window reel is active & unmuted
  useEffect(() => {
    if (reel.sceneType !== 'rain_window') return;
    setAmbientRain(isActive && !isPaused, muted);
    return () => setAmbientRain(false, true);
  }, [reel.sceneType, isActive, isPaused, muted]);

  useEffect(() => {
    if (reel.sceneType !== 'bubble_pop') return;
    const rng = seededRand(reel.seed);
    bubblesRef.current = Array.from({ length: 14 }, () => ({
      x: 0.14 + rng() * 0.72,
      y: 0.15 + rng() * 0.65,
      r: 22 + rng() * 26,
      vx: (rng() - 0.5) * 0.12,
      vy: -(0.045 + rng() * 0.08),
      hue: rng() > 0.5 ? 340 : 195,
      popAt: 0,
    }));
  }, [reel.sceneType, reel.seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth || 360;
      const h = parent.clientHeight || 640;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const rng = seededRand(reel.seed);
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastLoop = 0;

    // Scene-specific physics state
    let ball = { x: 0, y: -30, vx: 138, vy: 45, r: 12, hits: 0, ringR: 135 };
    ringBoostRef.current = () => {
      ball.vx *= 1.16;
      ball.vy = -Math.max(240, Math.abs(ball.vy) * 1.2);
      ball.r = Math.min(ball.ringR * 0.58, ball.r + 3);
      ball.hits += 1;
      playPluck(ball.hits, mutedRef.current, 0.1);
      if (ball.hits % 5 === 0) {
        playRewardSparkle(mutedRef.current);
        spawnReward(8, 50, 30);
      }
    };

    const marbles = [
      { name: 'الأحمر', color: '#FF2E5B', prog: 0, lane: 0, speed: 0.085 + rng() * 0.025, wob: rng() * 6 },
      { name: 'الأصفر', color: '#FACC15', prog: 0, lane: 1, speed: 0.084 + rng() * 0.025, wob: rng() * 6 },
      { name: 'الأخضر', color: '#10B981', prog: 0, lane: 2, speed: 0.086 + rng() * 0.025, wob: rng() * 6 },
      { name: 'الأزرق', color: '#38BDF8', prog: 0, lane: 3, speed: 0.083 + rng() * 0.025, wob: rng() * 6 },
    ];
    let dvd = { x: 90, y: 160, vx: 128, vy: 152, colorIdx: 0, edges: 0 };
    const dvdColors = ['#F59E0B', '#38BDF8', '#FF2E5B', '#10B981', '#FAFAFA'];
    const raindrops = Array.from({ length: 65 }, () => ({
      x: rng(),
      y: rng(),
      l: 12 + rng() * 34,
      s: 0.14 + rng() * 0.36,
      r: 1 + rng() * 2.2,
    }));
    const crushBalls: { x: number; y: number; vx: number; vy: number }[] = [
      { x: 0.5, y: 0.58, vx: 0.36, vy: -0.62 },
      { x: 0.42, y: 0.56, vx: -0.34, vy: -0.68 },
    ];
    const crushBlocks = Array.from({ length: 12 }, (_, i) => ({
      col: i % 4,
      row: Math.floor(i / 4),
      hp: 3 + Math.floor(rng() * 5),
      maxHp: 8,
    }));
    let lastSliceIdx = -1;
    let lastDominoIdx = -1;

    // Reset subway state when initializing
    if (reel.sceneType === 'subway_dodge') {
      runnerStateRef.current.items = [
        { lane: 0, p: 0.18, kind: 'coin', hit: false },
        { lane: 1, p: 0.46, kind: 'barrier', hit: false },
        { lane: -1, p: 0.65, kind: 'coin', hit: false },
      ];
    }

    const draw = (now: number) => {
      const dtRaw = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const w = canvas.clientWidth || 360;
      const h = canvas.clientHeight || 640;
      const running = activeRef.current && !pausedRef.current;

      if (running) {
        const dt = dtRaw * speedRef.current;
        elapsed += dt;
        const duration = Math.max(8, reel.durationSec);
        const currentLoop = Math.floor(elapsed / duration);
        progressRef.current = (elapsed % duration) / duration;
        onProgressRef.current(progressRef.current);

        if (currentLoop > lastLoop && !PLAYABLE_SCENES.has(reel.sceneType)) {
          lastLoop = currentLoop;
          onLoopRef.current?.();
        }
      }

      const [c1, c2, c3] = reel.palette;

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, c3);
      bgGrad.addColorStop(1, '#09090B');
      ctx.fillStyle = bgGrad;
      if (reel.coverImage) {
        ctx.fillStyle = 'rgba(9, 9, 11, 0.56)';
        ctx.clearRect(0, 0, w, h);
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillRect(0, 0, w, h);
      }

      const cx = w / 2;
      const cy = h * 0.45;
      const t = elapsed;

      switch (reel.sceneType) {
        case 'bouncing_ring': {
          const ringR = Math.min(w, h) * 0.36;
          ball.ringR = ringR;
          if (running) {
            const dt = dtRaw * speedRef.current;
            ball.vy += 420 * dt;
            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;
            const dist = Math.hypot(ball.x, ball.y);
            if (dist + ball.r >= ringR) {
              const nx = ball.x / (dist || 1);
              const ny = ball.y / (dist || 1);
              ball.x = nx * (ringR - ball.r - 1);
              ball.y = ny * (ringR - ball.r - 1);
              const dot = ball.vx * nx + ball.vy * ny;
              ball.vx = Math.max(-520, Math.min(520, (ball.vx - 2 * dot * nx) * 1.015));
              ball.vy = Math.max(-520, Math.min(520, (ball.vy - 2 * dot * ny) * 1.015));
              ball.r = Math.min(ringR * 0.58, ball.r + 2.2);
              ball.hits += 1;
              if (activeRef.current) playPluck(ball.hits, mutedRef.current, 0.085);
              if (ball.r >= ringR * 0.58) {
                ball.r = 12;
                ball.hits = 0;
              }
            }
          }

          const glow = ctx.createRadialGradient(cx, cy, ringR * 0.72, cx, cy, ringR * 1.18);
          glow.addColorStop(0, 'transparent');
          glow.addColorStop(0.6, `${c1}26`);
          glow.addColorStop(1, 'transparent');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR * 1.18, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = ball.hits % 2 === 0 ? c1 : c2;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            ringR + 11,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * (ball.r / (ringR * 0.58))
          );
          ctx.stroke();

          const bg = ctx.createRadialGradient(
            cx + ball.x - ball.r * 0.3,
            cy + ball.y - ball.r * 0.3,
            2,
            cx + ball.x,
            cy + ball.y,
            ball.r
          );
          bg.addColorStop(0, '#FFFFFF');
          bg.addColorStop(0.55, c1);
          bg.addColorStop(1, c2);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(cx + ball.x, cy + ball.y, ball.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = '700 24px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${ball.hits}`, cx, cy - ringR - 24);
          ctx.fillStyle = 'rgba(255,255,255,0.68)';
          ctx.font = '600 12px "IBM Plex Sans Arabic", sans-serif';
          ctx.fillText('اضغط داخل الحلقة لتسريع الكرة وكسب النقاط', cx, cy - ringR - 48);
          break;
        }

        case 'marble_race': {
          const trackTop = h * 0.14;
          const trackBot = h * 0.72;
          const trackH = trackBot - trackTop;

          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            for (let s = 0; s <= 32; s++) {
              const p = s / 32;
              const y = trackTop + p * trackH;
              const x = cx + Math.sin(p * Math.PI * 3 + i * 0.25) * (w * 0.27) + (i - 1.5) * 28;
              if (s === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          ctx.strokeStyle = '#FAFAFA';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(w * 0.15, trackBot);
          ctx.lineTo(w * 0.85, trackBot);
          ctx.stroke();
          ctx.setLineDash([]);

          marbles.forEach((m, i) => {
            if (running) {
              const burst = Math.sin(t * 2.4 + m.wob) * 0.028;
              m.prog = Math.min(1, m.prog + (m.speed + burst) * dtRaw * speedRef.current);
              if (m.prog >= 1) {
                m.prog = 0;
                if (activeRef.current) playPluck(i + 2, mutedRef.current, 0.07);
              }
            }
            const y = trackTop + m.prog * trackH;
            const x = cx + Math.sin(m.prog * Math.PI * 3 + i * 0.25) * (w * 0.27) + (i - 1.5) * 28;

            ctx.fillStyle = `${m.color}40`;
            ctx.beginPath();
            ctx.arc(x, y, 21, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(x, y, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.beginPath();
            ctx.arc(x - 4, y - 4, 4, 0, Math.PI * 2);
            ctx.fill();
          });

          const leader = [...marbles].sort((a, b) => b.prog - a.prog)[0];
          ctx.fillStyle = 'rgba(9,9,11,0.72)';
          ctx.beginPath();
          ctx.roundRect(cx - 78, h * 0.09, 156, 36, 10);
          ctx.fill();
          ctx.fillStyle = leader.color;
          ctx.beginPath();
          ctx.arc(cx + 50, h * 0.09 + 18, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FAFAFA';
          ctx.font = '700 14px "IBM Plex Sans Arabic", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`المتصدر: ${leader.name}`, cx - 8, h * 0.09 + 23);
          break;
        }

        case 'meme_bounce': {
          const lines = reel.memeLines || ['تعفن دماغي أصيل', 'آخر ريلز وأنام...'];
          const lineIdx = Math.floor(t * 0.45) % lines.length;
          const beat = Math.abs(Math.sin(t * 4.5));

          for (let i = 0; i < 4; i++) {
            const rr = (t * 110 + i * 95) % (Math.max(w, h) * 0.65);
            ctx.strokeStyle = `${i % 2 === 0 ? c1 : c2}${Math.max(10, Math.floor((1 - rr / 460) * 55))
              .toString(16)
              .padStart(2, '0')}`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.stroke();
          }

          const markers = ['😂', '💀', '🔥', '⏰'];
          markers.forEach((mk, idx) => {
            const ang = t * 1.1 + idx * (Math.PI / 2);
            const mx = cx + Math.cos(ang) * (w * 0.34);
            const my = cy + Math.sin(ang * 1.2) * (h * 0.21);
            ctx.font = `${28 + beat * 8}px serif`;
            ctx.textAlign = 'center';
            ctx.fillText(mk, mx, my);
          });

          const scale = 1 + beat * 0.06;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(Math.sin(t * 3.1) * 0.03);
          ctx.scale(scale, scale);

          ctx.fillStyle = c1;
          ctx.beginPath();
          ctx.roundRect(-w * 0.4, -58, w * 0.8, 116, 20);
          ctx.fill();

          ctx.fillStyle = '#09090B';
          ctx.font = '800 22px "Cairo", "IBM Plex Sans Arabic", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lines[lineIdx], 0, 0, w * 0.72);
          ctx.restore();

          if (running && Math.floor(t * 2) !== Math.floor((t - dtRaw * speedRef.current) * 2)) {
            if (activeRef.current) playTick(mutedRef.current, 165 + lineIdx * 28);
          }
          break;
        }

        case 'block_slice': {
          const sliceCycle = (t * 0.85) % 1;
          const blockIdx = Math.floor(t * 0.85);
          if (running && blockIdx !== lastSliceIdx) {
            lastSliceIdx = blockIdx;
            if (activeRef.current) playPop(mutedRef.current, 320 + (blockIdx % 5) * 45);
          }

          const stackColors = ['#E07A5F', '#F4F1DE', '#64748B', '#FF2E5B', '#F2CC8F'];
          const bw = Math.min(180, w * 0.48);
          const bh = 38;
          const startY = cy + 68;

          for (let i = 0; i < 4; i++) {
            const col = stackColors[(blockIdx + i) % stackColors.length];
            const y = startY - i * (bh + 6);
            ctx.fillStyle = col;
            if (i === 3) {
              const split = Math.pow(sliceCycle, 1.4) * 90;
              ctx.save();
              ctx.translate(cx - split * 0.75, y - split * 0.18);
              ctx.rotate(-split * 0.006);
              ctx.fillRect(-bw / 2, -bh / 2, bw / 2 - 2, bh);
              ctx.restore();
              ctx.save();
              ctx.translate(cx + split * 0.75, y + split * 0.25);
              ctx.rotate(split * 0.007);
              ctx.fillRect(2, -bh / 2, bw / 2 - 2, bh);
              ctx.restore();
            } else {
              ctx.beginPath();
              ctx.roundRect(cx - bw / 2, y - bh / 2, bw, bh, 8);
              ctx.fill();
            }
          }

          const bladeY = startY - 3 * (bh + 6) - 45 + sliceCycle * 92;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3;
          ctx.shadowColor = c1;
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.moveTo(cx - bw * 0.75, bladeY);
          ctx.lineTo(cx + bw * 0.75, bladeY);
          ctx.stroke();
          ctx.shadowBlur = 0;
          break;
        }

        case 'subway_dodge': {
          const rs = runnerStateRef.current;
          const horizon = h * 0.2;
          const roadBotW = w * 0.94;
          const roadTopW = w * 0.22;

          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.moveTo(cx - roadTopW / 2, horizon);
          ctx.lineTo(cx + roadTopW / 2, horizon);
          ctx.lineTo(cx + roadBotW / 2, h);
          ctx.lineTo(cx - roadBotW / 2, h);
          ctx.closePath();
          ctx.fill();

          const laneOffsets = [-0.5, -0.166, 0.166, 0.5];
          ctx.strokeStyle = 'rgba(56,189,248,0.48)';
          ctx.lineWidth = 2;
          laneOffsets.forEach((lo) => {
            ctx.beginPath();
            ctx.moveTo(cx + lo * roadTopW, horizon);
            ctx.lineTo(cx + lo * roadBotW, h);
            ctx.stroke();
          });

          for (let i = 0; i < 12; i++) {
            const p = (t * 1.45 + i / 12) % 1;
            const y = horizon + Math.pow(p, 2.2) * (h - horizon);
            const lw = roadTopW + Math.pow(p, 2.2) * (roadBotW - roadTopW);
            ctx.strokeStyle = `rgba(255,255,255,${0.12 + p * 0.26})`;
            ctx.lineWidth = 1 + p * 3;
            ctx.beginPath();
            ctx.moveTo(cx - lw / 2, y);
            ctx.lineTo(cx + lw / 2, y);
            ctx.stroke();
          }

          if (running && !rs.crashed) {
            const dt = dtRaw * speedRef.current;
            rs.lane += (rs.targetLane - rs.lane) * Math.min(1, dt * 14);
            rs.spawnTimer -= dt;
            if (rs.spawnTimer <= 0) {
              const randLane = Math.floor(Math.random() * 3) - 1;
              const isBarrier = Math.random() > 0.55;
              rs.items.push({ lane: randLane, p: 0, kind: isBarrier ? 'barrier' : 'coin', hit: false });
              rs.spawnTimer = 0.55 + Math.random() * 0.35;
            }

            rs.items.forEach((item) => {
              item.p += dt * 0.78;
              if (!item.hit && item.p > 0.78 && item.p < 0.94 && Math.abs(item.lane - rs.lane) < 0.42) {
                item.hit = true;
                if (item.kind === 'coin') {
                  rs.score += 1;
                  setRunnerCoins(rs.score);
                  playCoin(mutedRef.current);
                  spawnReward(5, 50, 52);
                } else {
                  rs.crashed = true;
                  setRunnerOver(true);
                  playErrorBuzz(mutedRef.current);
                }
              }
            });
            rs.items = rs.items.filter((item) => item.p < 1.15 && !(item.hit && item.kind === 'coin'));
          }

          // Render coins & red barriers
          rs.items.forEach((item) => {
            const p = item.p;
            const y = horizon + Math.pow(p, 2.15) * (h * 0.74 - horizon);
            const spread = roadTopW + Math.pow(p, 2.15) * (roadBotW - roadTopW);
            const x = cx + item.lane * (spread * 0.33);
            if (item.kind === 'coin') {
              const rad = 5 + p * 15;
              ctx.fillStyle = '#FACC15';
              ctx.beginPath();
              ctx.arc(x, y, rad, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FEF08A';
              ctx.lineWidth = 2;
              ctx.stroke();
            } else {
              const bw = 20 + p * 54;
              const bh = 10 + p * 26;
              ctx.fillStyle = '#EF4444';
              ctx.beginPath();
              ctx.roundRect(x - bw / 2, y - bh, bw, bh, 6);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(x - bw / 2 + 4, y - bh + 4, bw - 8, 4);
            }
          });

          // Player avatar
          const runnerX = cx + rs.lane * (w * 0.25);
          const runnerY = h * 0.68 - Math.abs(Math.sin(t * 7)) * 8;
          ctx.fillStyle = '#FF2E5B';
          ctx.beginPath();
          ctx.roundRect(runnerX - 18, runnerY - 34, 36, 44, 12);
          ctx.fill();
          ctx.fillStyle = '#FAFAFA';
          ctx.beginPath();
          ctx.arc(runnerX, runnerY - 46, 13, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'domino_spiral': {
          const total = 44;
          const activeIdx = Math.floor((t * 6.5) % (total + 12));
          if (running && activeIdx < total && activeIdx !== lastDominoIdx) {
            lastDominoIdx = activeIdx;
            if (activeRef.current) playTick(mutedRef.current, 260 + activeIdx * 8);
          }

          for (let i = 0; i < total; i++) {
            const p = i / total;
            const ang = p * Math.PI * 4.5 + t * 0.15;
            const rad = 28 + p * Math.min(w, h) * 0.35;
            const x = cx + Math.cos(ang) * rad;
            const y = cy + Math.sin(ang) * rad;
            const fallProgress = Math.max(0, Math.min(1, (activeIdx - i) * 0.45));

            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(ang + Math.PI / 2 + fallProgress * 0.85);
            ctx.fillStyle = i % 5 === 0 ? c2 : '#FAFAFA';
            ctx.globalAlpha = 0.4 + (1 - fallProgress * 0.4) * 0.6;
            ctx.beginPath();
            ctx.roundRect(-5, -14, 10, 28, 3);
            ctx.fill();
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'dvd_corner': {
          const bw = 96;
          const bh = 46;
          const minY = h * 0.1;
          const maxY = h * 0.72 - bh;
          const minX = 16;
          const maxX = w - 16 - bw;

          if (running) {
            const dt = dtRaw * speedRef.current;
            dvd.x += dvd.vx * dt;
            dvd.y += dvd.vy * dt;
            let hit = false;
            if (dvd.x <= minX || dvd.x >= maxX) {
              dvd.vx *= -1;
              dvd.x = Math.max(minX, Math.min(maxX, dvd.x));
              hit = true;
            }
            if (dvd.y <= minY || dvd.y >= maxY) {
              dvd.vy *= -1;
              dvd.y = Math.max(minY, Math.min(maxY, dvd.y));
              hit = true;
            }
            if (hit) {
              dvd.colorIdx = (dvd.colorIdx + 1) % dvdColors.length;
              dvd.edges += 1;
              if (activeRef.current) playPluck(dvd.edges, mutedRef.current, 0.07);
            }
          }

          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.strokeRect(minX, minY, maxX - minX + bw, maxY - minY + bh);

          const col = dvdColors[dvd.colorIdx];
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(dvd.x, dvd.y, bw, bh, 12);
          ctx.fill();
          ctx.fillStyle = '#09090B';
          ctx.font = '800 18px "Cairo", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('لَفَّة', dvd.x + bw / 2, dvd.y + bh / 2);

          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.font = '600 13px "IBM Plex Sans Arabic", sans-serif';
          ctx.fillText(`ضربات الحواف: ${dvd.edges}`, cx, minY - 14);
          break;
        }

        case 'rain_window': {
          raindrops.forEach((d) => {
            if (running) {
              d.y += d.s * dtRaw * speedRef.current;
              if (d.y > 1) {
                d.y = -0.05;
                d.x = Math.random();
              }
            }
            const x = d.x * w;
            const y = d.y * h;
            ctx.strokeStyle = 'rgba(255,255,255,0.42)';
            ctx.lineWidth = d.r * 0.7;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + d.l);
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,244,214,0.68)';
            ctx.beginPath();
            ctx.arc(x, y + d.l, d.r, 0, Math.PI * 2);
            ctx.fill();
          });
          break;
        }

        case 'vortex_hypno': {
          const rings = 18;
          for (let i = rings; i >= 1; i--) {
            const p = (i / rings + t * 0.48) % 1;
            const r = Math.pow(p, 1.9) * Math.max(w, h) * 0.62;
            ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
            ctx.globalAlpha = Math.min(1, p * 1.4);
            ctx.lineWidth = 2 + p * 11;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * 0.9 + i * 0.28);
            ctx.strokeRect(-r, -r, r * 2, r * 2);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'gravity_crush': {
          const pad = 28;
          const bw = (w - pad * 2 - 24) / 4;
          const bh = 42;
          const topY = h * 0.14;
          const paddleY = h * 0.68;
          const paddleW = 92;
          const paddleX = Math.max(
            paddleW / 2 + 12,
            Math.min(w - paddleW / 2 - 12, paddleXRef.current * w)
          );

          const aliveCount = crushBlocks.filter((b) => b.hp > 0).length;
          if (aliveCount === 0) {
            crushBlocks.forEach((b) => {
              b.hp = 4 + Math.floor(Math.random() * 5);
            });
            playRewardSparkle(mutedRef.current);
            spawnReward(25, 50, 35);
          }

          crushBlocks.forEach((b) => {
            if (b.hp <= 0) return;
            const bx = pad + b.col * (bw + 8);
            const by = topY + b.row * (bh + 8);
            const ratio = b.hp / b.maxHp;
            ctx.fillStyle = ratio > 0.5 ? c1 : c2;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 10);
            ctx.fill();
            ctx.fillStyle = '#09090B';
            ctx.font = '700 16px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(b.hp), bx + bw / 2, by + bh / 2);
          });

          // Draw player paddle
          ctx.fillStyle = '#FAFAFA';
          ctx.beginPath();
          ctx.roundRect(paddleX - paddleW / 2, paddleY, paddleW, 12, 6);
          ctx.fill();

          crushBalls.forEach((bl) => {
            if (running) {
              const dt = dtRaw * speedRef.current;
              bl.x += bl.vx * dt;
              bl.y += bl.vy * dt;
              if (bl.x < 0.04 || bl.x > 0.96) bl.vx *= -1;
              if (bl.y < 0.09) bl.vy = Math.abs(bl.vy);

              const px = bl.x * w;
              const py = bl.y * h;

              // Paddle bounce
              if (py >= paddleY - 8 && py <= paddleY + 14 && px >= paddleX - paddleW / 2 - 10 && px <= paddleX + paddleW / 2 + 10) {
                bl.vy = -Math.abs(bl.vy);
                const offset = (px - paddleX) / (paddleW / 2);
                bl.vx = offset * 0.55;
                playPluck(4, mutedRef.current, 0.06);
              }
              if (bl.y > 0.76) {
                bl.y = 0.58;
                bl.vy = -Math.abs(bl.vy);
              }

              for (const b of crushBlocks) {
                if (b.hp <= 0) continue;
                const bx = pad + b.col * (bw + 8);
                const by = topY + b.row * (bh + 8);
                if (px > bx - 8 && px < bx + bw + 8 && py > by - 8 && py < by + bh + 8) {
                  b.hp -= 1;
                  bl.vy *= -1;
                  if (activeRef.current) playPop(mutedRef.current, 360 + b.hp * 24);
                  if (b.hp === 0) {
                    setCrushScore((s) => s + 1);
                    playCoin(mutedRef.current);
                    spawnReward(10, (bx / w) * 100, (by / h) * 100);
                  }
                  break;
                }
              }
            }
            ctx.fillStyle = '#FAFAFA';
            ctx.beginPath();
            ctx.arc(bl.x * w, bl.y * h, 8, 0, Math.PI * 2);
            ctx.fill();
          });
          break;
        }

        case 'pendulum_wave': {
          const count = 12;
          const topY = h * 0.12;
          for (let i = 0; i < count; i++) {
            const len = 135 + i * 24;
            const freq = 1.4 + i * 0.16;
            const ang = Math.sin(t * freq) * 0.62;
            const bx = cx + Math.sin(ang) * len;
            const by = topY + Math.cos(ang) * len;
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx, topY);
            ctx.lineTo(bx, by);
            ctx.stroke();
            ctx.fillStyle = i % 2 === 0 ? c1 : c2;
            ctx.beginPath();
            ctx.arc(bx, by, 10, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'hydraulic_press': {
          const pressDown = (Math.sin(t * 1.4 - Math.PI / 2) + 1) / 2;
          const baseH = 26;
          const colors = ['#FF2E5B', '#F59E0B', '#FACC15', '#10B981', '#38BDF8', '#FAFAFA'];
          const floorY = h * 0.7;
          const squash = 1 - pressDown * 0.72;
          const widthBoost = 1 + pressDown * 0.42;

          colors.forEach((col, i) => {
            const lh = baseH * squash;
            const lw = Math.min(w * 0.56, 200) * widthBoost;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.roundRect(cx - lw / 2, floorY - (i + 1) * lh, lw, lh - 2, 6);
            ctx.fill();
          });

          const stackTop = floorY - colors.length * baseH * squash;
          ctx.fillStyle = '#3F3F46';
          ctx.fillRect(cx - 22, 0, 44, stackTop - 22);
          ctx.fillStyle = '#A1A1AA';
          ctx.beginPath();
          ctx.roundRect(cx - w * 0.34, stackTop - 26, w * 0.68, 26, 6);
          ctx.fill();
          break;
        }

        case 'kinetic_sand': {
          const rows = 9;
          for (let r = 0; r < rows; r++) {
            const yBase = h * 0.16 + r * (h * 0.068);
            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let x = 0; x <= w; x += 12) {
              const y = yBase + Math.sin(x * 0.018 + t * (1.2 + r * 0.15) + r) * (20 + r * 2);
              ctx.lineTo(x, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fillStyle = r % 2 === 0 ? c1 : c2;
            ctx.globalAlpha = 0.25 + r * 0.08;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'spiral_orbit': {
          const pts = 90;
          ctx.strokeStyle = `${c1}88`;
          ctx.lineWidth = 1.4;
          for (let i = 0; i < pts; i++) {
            const a1 = i * 0.18 + t * 0.7;
            const a2 = i * 0.39 - t * 0.45;
            const x1 = cx + Math.cos(a1) * (w * 0.32);
            const y1 = cy + Math.sin(a1) * (w * 0.32);
            const x2 = cx + Math.cos(a2) * (w * 0.17);
            const y2 = cy + Math.sin(a2) * (w * 0.17);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
          ctx.fillStyle = '#FAFAFA';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(t * 1.4) * (w * 0.32), cy + Math.sin(t * 1.4) * (w * 0.32), 7, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'bubble_pop': {
          const list = bubblesRef.current;
          list.forEach((b) => {
            if (running && b.popAt === 0) {
              b.x += b.vx * dtRaw * speedRef.current;
              b.y += b.vy * dtRaw * speedRef.current;
              if (b.x < 0.1 || b.x > 0.9) b.vx *= -1;
              if (b.y < 0.08) b.y = 0.76;
            }
            if (b.popAt > 0 && now - b.popAt > 900) {
              b.popAt = 0;
              b.y = 0.76;
              b.x = 0.15 + Math.random() * 0.7;
            }
            if (b.popAt > 0) return;

            const x = b.x * w;
            const y = b.y * h;
            const grad = ctx.createRadialGradient(x - b.r * 0.3, y - b.r * 0.3, 3, x, y, b.r);
            grad.addColorStop(0, 'rgba(255,255,255,0.65)');
            grad.addColorStop(0.65, `hsla(${b.hue}, 85%, 65%, 0.28)`);
            grad.addColorStop(1, `hsla(${b.hue}, 90%, 70%, 0.65)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, b.r, 0, Math.PI * 2);
            ctx.fill();
          });
          break;
        }

        case 'laser_grid': {
          const horizon = h * 0.36;
          ctx.strokeStyle = c1;
          ctx.lineWidth = 2;
          for (let i = -8; i <= 8; i++) {
            ctx.beginPath();
            ctx.moveTo(cx, horizon);
            ctx.lineTo(cx + i * 58, h);
            ctx.stroke();
          }
          for (let i = 0; i < 12; i++) {
            const p = (t * 1.15 + i / 12) % 1;
            const y = horizon + Math.pow(p, 2.1) * (h - horizon);
            ctx.strokeStyle = `rgba(249,115,22,${0.2 + p * 0.7})`;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }
          const sunGrad = ctx.createLinearGradient(0, horizon - 110, 0, horizon);
          sunGrad.addColorStop(0, c2);
          sunGrad.addColorStop(1, c1);
          ctx.fillStyle = sunGrad;
          ctx.beginPath();
          ctx.arc(cx, horizon - 20, 72, Math.PI, 0);
          ctx.fill();
          break;
        }

        default: {
          const pulse = (Math.sin(t * 2) + 1) / 2;
          ctx.fillStyle = `${c1}14`;
          ctx.beginPath();
          ctx.arc(cx, cy, 120 + pulse * 40, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reel, spawnReward]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (reel.sceneType !== 'gravity_crush') return;
    const rect = e.currentTarget.getBoundingClientRect();
    paddleXRef.current = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
  };

  const handleCanvasInteract = (e: React.MouseEvent<HTMLCanvasElement>) => {
    unlockAudio();
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;

    if (reel.sceneType === 'bubble_pop') {
      e.stopPropagation();
      const now = performance.now();
      for (const b of bubblesRef.current) {
        if (b.popAt > 0) continue;
        const dist = Math.hypot((rx - b.x) * rect.width, (ry - b.y) * rect.height);
        if (dist <= b.r + 18) {
          b.popAt = now;
          setPoppedCount((c) => c + 1);
          playPop(muted, 480 + (b.hue % 200));
          spawnReward(5, b.x * 100, b.y * 100);
          return;
        }
      }
    } else if (reel.sceneType === 'bouncing_ring') {
      e.stopPropagation();
      ringBoostRef.current?.();
    } else if (reel.sceneType === 'subway_dodge') {
      e.stopPropagation();
      moveRunnerLane(rx < 0.5 ? -1 : 1);
    } else if (reel.sceneType === 'gravity_crush') {
      e.stopPropagation();
      paddleXRef.current = Math.max(0.08, Math.min(0.92, rx));
    }
  };

  const handleQuizTap = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    unlockAudio();
    if (idx === quizOddIndex) {
      playCoin(muted);
      setQuizScore((s) => s + 1);
      setQuizRound((r) => r + 1);
      setQuizOddIndex((prev) => (prev + 1 + Math.floor(Math.random() * 8)) % 9);
      setQuizFeedback('good');
      spawnReward(10, 50, 32);
    } else {
      playErrorBuzz(muted);
      setQuizFeedback('bad');
    }
    setTimeout(() => setQuizFeedback('none'), 350);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#09090B]">
      {reel.coverImage && (
        <img
          src={reel.coverImage}
          alt={reel.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
      )}

      <canvas
        ref={canvasRef}
        onClick={handleCanvasInteract}
        onPointerMove={handlePointerMove}
        className="relative z-10 h-full w-full block touch-pan-y"
      />

      {/* Floating +Points Feedback */}
      {rewards.map((r) => (
        <div
          key={r.id}
          className="animate-toast-in pointer-events-none absolute z-40 -translate-x-1/2 rounded-full bg-[#FF2E5B] px-2.5 py-1 text-xs font-extrabold text-white shadow-lg font-mono-num"
          style={{ left: `${r.x}%`, top: `${r.y}%` }}
        >
          {r.text}
        </div>
      ))}

      {/* Playable Bubble Pop HUD */}
      {reel.sceneType === 'bubble_pop' && (
        <div className="pointer-events-none absolute top-16 inset-x-0 z-20 flex justify-center">
          <div className="rounded-xl bg-black/60 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md font-mono-num">
            الفقاعات: {poppedCount} · اضغط لتكسب +5
          </div>
        </div>
      )}

      {/* Playable Gravity Crush HUD */}
      {reel.sceneType === 'gravity_crush' && (
        <div className="pointer-events-none absolute top-16 inset-x-0 z-20 flex justify-center">
          <div className="rounded-xl bg-black/60 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md">
            حرّك المضرب لكسر المكعبات ·{' '}
            <span className="font-mono-num text-[#FACC15]">{crushScore}</span>
          </div>
        </div>
      )}

      {/* Playable Subway Runner HUD & Touch Lane Controls */}
      {reel.sceneType === 'subway_dodge' && (
        <>
          <div className="pointer-events-none absolute top-16 inset-x-0 z-20 flex justify-center">
            <div className="rounded-xl bg-black/60 px-4 py-1.5 text-xs font-bold text-white backdrop-blur-md font-mono-num">
              العملات: {runnerCoins} · اضغط يمين أو يسار
            </div>
          </div>

          {runnerOver ? (
            <div
              className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/60 backdrop-blur-[2px]"
              onClick={(e) => {
                e.stopPropagation();
                resetRunner();
              }}
            >
              <p className="font-display text-2xl font-extrabold text-white">اصطدمت!</p>
              <p className="mt-1 text-sm text-white/80 font-mono-num">جمعت {runnerCoins} عملة</p>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  resetRunner();
                }}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#FF2E5B] px-5 text-sm font-bold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                العب مرة ثانية
              </button>
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-x-0 bottom-44 z-20 flex items-center justify-between px-4 sm:bottom-36">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  moveRunnerLane(-1);
                }}
                className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-90"
                aria-label="يسار"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  moveRunnerLane(1);
                }}
                className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-90"
                aria-label="يمين"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Playable Reaction Quiz Grid */}
      {reel.sceneType === 'reaction_quiz' && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center px-8 pb-20"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="font-display mb-2 text-center text-xl font-bold text-white drop-shadow">
            {reel.quizPrompt || 'المس المربع المختلف!'}
          </p>
          <p className="mb-5 text-sm font-semibold text-white/80 font-mono-num">
            النقاط: {quizScore} · الجولة {quizRound + 1} (+10 لكل إجابة)
          </p>
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 9 }, (_, i) => {
              const isOdd = i === quizOddIndex;
              const delta = Math.max(8, 28 - quizRound * 2);
              const hue = (reel.seed + quizRound * 47) % 360;
              return (
                <button
                  key={i}
                  onClick={(e) => handleQuizTap(i, e)}
                  className={`h-20 w-20 rounded-2xl border border-white/15 transition active:scale-90 sm:h-24 sm:w-24 ${
                    quizFeedback === 'good' && isOdd ? 'ring-2 ring-white' : ''
                  }`}
                  style={{
                    backgroundColor: `hsl(${hue}, 74%, ${isOdd ? 46 + delta : 46}%)`,
                  }}
                  aria-label={isOdd ? 'المربع المختلف' : 'مربع'}
                />
              );
            })}
          </div>
          {quizFeedback === 'bad' && (
            <p className="mt-4 text-sm font-bold text-[#FF5D80]">خطأ! ركّز وجرّب مرة ثانية</p>
          )}
        </div>
      )}
    </div>
  );
};
