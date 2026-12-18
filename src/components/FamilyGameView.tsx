import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Coins,
  Copy,
  Crown,
  Gamepad2,
  Globe,
  Lock,
  LogIn,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Wifi,
} from 'lucide-react';
import type { LeaderboardPlayer } from '../utils/cloudSync';
import {
  buildFamilyRound,
  FAMILY_ZONES,
  type FamilyRoundData,
  type FamilyZoneId,
} from '../data/familyGameData';
import {
  playCoin,
  playErrorBuzz,
  playPop,
  playRewardSparkle,
  playWhoosh,
  unlockAudio,
} from '../utils/soundEngine';

interface FamilyGameViewProps {
  points: number;
  watchedCount: number;
  unlockedZones: string[];
  familyPlayers: string[];
  muted: boolean;
  initialRoomCode?: string | null;
  onUnlockZone: (zoneId: FamilyZoneId, cost: number) => void;
  onUpdateFamilyPlayers: (names: string[]) => void;
  onEarnPoints: (amount: number, label?: string) => void;
  onNotify: (message: string) => void;
  onGoToFeed: () => void;
  isSignedIn: boolean;
  currentUid?: string | null;
  leaderboard: LeaderboardPlayer[];
  onRefreshLeaderboard: () => void;
  onSignIn: () => void;
}

type GameMode = 'local' | 'online';

interface OnlinePlayerState {
  id: string;
  name: string;
  color: string;
  score: number;
  answered: boolean;
  lastCorrect: boolean | null;
  lastDelta: number;
  connected: boolean;
}

interface OnlineRoomState {
  code: string;
  hostId: string;
  zoneId: FamilyZoneId;
  status: 'lobby' | 'playing' | 'reveal' | 'finished';
  seed: number;
  roundIndex: number;
  totalRounds: number;
  roundStartedAt: number;
  round: FamilyRoundData | null;
  players: OnlinePlayerState[];
  zoneTitle: string;
}

const LOCAL_COLORS = ['#FF2E5B', '#FACC15', '#38BDF8', '#10B981'];

function getPersistentPlayerId(): string {
  const key = 'laffa_party_player_id';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const created = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return `p_${Date.now().toString(36)}`;
  }
}

export const FamilyGameView: React.FC<FamilyGameViewProps> = ({
  points,
  watchedCount,
  unlockedZones,
  familyPlayers,
  muted,
  initialRoomCode,
  onUnlockZone,
  onUpdateFamilyPlayers,
  onEarnPoints,
  onNotify,
  onGoToFeed,
  isSignedIn,
  currentUid,
  leaderboard,
  onRefreshLeaderboard,
  onSignIn,
}) => {
  const [mode, setMode] = useState<GameMode>(initialRoomCode ? 'online' : 'local');
  const [selectedZone, setSelectedZone] = useState<FamilyZoneId>('reflex');
  const unlockedSet = useMemo(() => new Set(['reflex', ...unlockedZones]), [unlockedZones]);

  // Memory phase state (shared helper for showing icons briefly then hiding them)
  const [memoryRevealed, setMemoryRevealed] = useState(false);

  // ---------------- LOCAL PASS-AND-PLAY STATE ----------------
  const [localPhase, setLocalPhase] = useState<'setup' | 'handoff' | 'playing' | 'reveal' | 'finished'>('setup');
  const [localScores, setLocalScores] = useState<number[]>([]);
  const [localSeed, setLocalSeed] = useState<number>(() => Date.now() % 99999);
  const [localRoundIdx, setLocalRoundIdx] = useState(0);
  const [localTurnIdx, setLocalTurnIdx] = useState(0);
  const [localRoundStart, setLocalRoundStart] = useState(0);
  const [localChoice, setLocalChoice] = useState<number | null>(null);
  const [localFeedback, setLocalFeedback] = useState<{ correct: boolean; delta: number } | null>(null);
  const [localRewarded, setLocalRewarded] = useState(false);
  const [newPlayerDraft, setNewPlayerDraft] = useState('');

  // ---------------- ONLINE WEBSOCKET STATE ----------------
  const playerIdRef = useRef<string>(getPersistentPlayerId());
  const wsRef = useRef<WebSocket | null>(null);
  const [onlineName, setOnlineName] = useState(() => familyPlayers[0] || 'أنا');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode || '');
  const [wsStatus, setWsStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [onlineChoice, setOnlineChoice] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const onlineRewardedSeedRef = useRef<number | null>(null);

  const currentZoneDef = useMemo(
    () => FAMILY_ZONES.find((z) => z.id === selectedZone) || FAMILY_ZONES[0],
    [selectedZone]
  );

  const localRoundData = useMemo(() => {
    if (localPhase === 'setup' || localPhase === 'finished') return null;
    return buildFamilyRound(selectedZone, localRoundIdx, localSeed + localTurnIdx * 13);
  }, [localPhase, selectedZone, localRoundIdx, localSeed, localTurnIdx]);

  // Memory blitz reveal timer (local & online)
  const activeRoundKey =
    mode === 'local'
      ? localPhase === 'playing' && localRoundData?.zoneId === 'memory_blitz'
        ? `l_${localSeed}_${localRoundIdx}_${localTurnIdx}`
        : ''
      : room?.status === 'playing' && room.round?.zoneId === 'memory_blitz'
      ? `o_${room.seed}_${room.roundIndex}`
      : '';

  useEffect(() => {
    if (!activeRoundKey) {
      setMemoryRevealed(false);
      return;
    }
    setMemoryRevealed(true);
    const t = window.setTimeout(() => setMemoryRevealed(false), 2300);
    return () => window.clearTimeout(t);
  }, [activeRoundKey]);

  // Reset local choice when online round changes
  useEffect(() => {
    setOnlineChoice(null);
  }, [room?.roundIndex, room?.seed, room?.status]);

  // Grant bonus account points once when an online game finishes
  useEffect(() => {
    if (room?.status === 'finished' && onlineRewardedSeedRef.current !== room.seed) {
      onlineRewardedSeedRef.current = room.seed;
      const isWinner = room.players[0]?.id === playerIdRef.current;
      const bonus = isWinner ? 35 : 20;
      onEarnPoints(bonus, isWinner ? 'فزت في تحدي الأونلاين!' : 'مشاركتك في تحدي الأونلاين');
      playRewardSparkle(muted);
    }
  }, [room?.status, room?.seed, room?.players, muted, onEarnPoints]);

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const connectAndSend = useCallback(
    (payload: Record<string, unknown>) => {
      setOnlineError(null);
      const sendNow = (sock: WebSocket) => {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify(payload));
        }
      };

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        sendNow(wsRef.current);
        return;
      }

      if (wsRef.current) {
        wsRef.current.close();
      }

      setWsStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/party`;
      const socket = new WebSocket(url);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsStatus('connected');
        sendNow(socket);
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'room:state' && msg.room) {
            setRoom(msg.room as OnlineRoomState);
            setOnlineError(null);
          } else if (msg.type === 'room:error') {
            setOnlineError(String(msg.message || 'تعذّر الاتصال بالغرفة'));
            playErrorBuzz(muted);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onerror = () => {
        setWsStatus('error');
        setOnlineError('تعذّر فتح الاتصال المباشر حالياً، حاول مرة ثانية');
      };

      socket.onclose = () => {
        if (wsRef.current === socket) {
          setWsStatus('idle');
        }
      };
    },
    [muted]
  );

  // Auto-join room from URL parameter if present
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (initialRoomCode && !autoJoinedRef.current) {
      autoJoinedRef.current = true;
      setMode('online');
      setJoinCodeInput(initialRoomCode);
    }
  }, [initialRoomCode]);

  const handleZoneClick = (zoneId: FamilyZoneId, cost: number) => {
    unlockAudio();
    if (unlockedSet.has(zoneId)) {
      setSelectedZone(zoneId);
      playPop(muted, 420);
      if (room && room.hostId === playerIdRef.current && room.status === 'lobby') {
        connectAndSend({ type: 'room:select_zone', zoneId });
      }
      return;
    }

    if (points >= cost) {
      onUnlockZone(zoneId, cost);
      setSelectedZone(zoneId);
      playRewardSparkle(muted);
      const z = FAMILY_ZONES.find((x) => x.id === zoneId);
      onNotify(`تم فتح "${z?.title || 'جزء جديد'}"!`);
      if (room && room.hostId === playerIdRef.current && room.status === 'lobby') {
        connectAndSend({ type: 'room:select_zone', zoneId });
      }
    } else {
      playErrorBuzz(muted);
      const needed = cost - points;
      const reelsNeeded = Math.max(1, Math.ceil(needed / 10));
      onNotify(`ينقصك ${needed} نقطة · احضر تقريباً ${reelsNeeded} ريل لفتحه`);
    }
  };

  // ---------------- LOCAL HANDLERS ----------------
  const startLocalGame = () => {
    unlockAudio();
    if (!unlockedSet.has(selectedZone)) return;
    setLocalSeed(Math.floor(Math.random() * 100000) + 1);
    setLocalScores(familyPlayers.map(() => 0));
    setLocalRoundIdx(0);
    setLocalTurnIdx(0);
    setLocalChoice(null);
    setLocalFeedback(null);
    setLocalRewarded(false);
    setLocalPhase('handoff');
    playWhoosh(muted);
  };

  const beginLocalTurn = () => {
    unlockAudio();
    setLocalChoice(null);
    setLocalFeedback(null);
    setLocalRoundStart(Date.now());
    setLocalPhase('playing');
    playPop(muted, 520);
  };

  const submitLocalAnswer = (choiceIdx: number) => {
    if (localPhase !== 'playing' || !localRoundData) return;
    if (localRoundData.zoneId === 'memory_blitz' && memoryRevealed) return;
    unlockAudio();

    setLocalChoice(choiceIdx);
    const isCorrect = choiceIdx === localRoundData.correctIndex;
    let delta = 0;
    if (isCorrect) {
      const elapsedSec = Math.max(0, (Date.now() - localRoundStart) / 1000);
      const speedBonus = Math.max(0, Math.round(10 - elapsedSec * 1.4));
      delta = 15 + speedBonus;
      playCoin(muted);
      setLocalScores((prev) =>
        prev.map((s, idx) => (idx === localTurnIdx ? s + delta : s))
      );
    } else {
      playErrorBuzz(muted);
    }
    setLocalFeedback({ correct: isCorrect, delta });
    setLocalPhase('reveal');
  };

  const nextLocalStep = () => {
    unlockAudio();
    const totalPlayers = familyPlayers.length;
    const totalRounds = currentZoneDef.rounds;
    if (localTurnIdx + 1 < totalPlayers) {
      setLocalTurnIdx((t) => t + 1);
      setLocalPhase('handoff');
      playWhoosh(muted);
    } else if (localRoundIdx + 1 < totalRounds) {
      setLocalRoundIdx((r) => r + 1);
      setLocalTurnIdx(0);
      setLocalPhase('handoff');
      playWhoosh(muted);
    } else {
      setLocalPhase('finished');
      playRewardSparkle(muted);
      if (!localRewarded) {
        setLocalRewarded(true);
        onEarnPoints(25, 'مكافأة تحدي العائلة');
      }
    }
  };

  const addLocalPlayer = () => {
    const clean = newPlayerDraft.trim();
    if (!clean || familyPlayers.length >= 4) return;
    onUpdateFamilyPlayers([...familyPlayers, clean]);
    setNewPlayerDraft('');
  };

  const removeLocalPlayer = (idx: number) => {
    if (familyPlayers.length <= 2) return;
    onUpdateFamilyPlayers(familyPlayers.filter((_, i) => i !== idx));
  };

  const renameLocalPlayer = (idx: number, val: string) => {
    const next = [...familyPlayers];
    next[idx] = val.slice(0, 14);
    onUpdateFamilyPlayers(next);
  };

  // ---------------- ONLINE HANDLERS ----------------
  const handleCreateRoom = () => {
    unlockAudio();
    const safeName = onlineName.trim() || 'أنا';
    connectAndSend({
      type: 'room:create',
      playerId: playerIdRef.current,
      name: safeName,
      zoneId: unlockedSet.has(selectedZone) ? selectedZone : 'reflex',
    });
  };

  const handleJoinRoom = () => {
    unlockAudio();
    const code = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      setOnlineError('أدخل رمز الغرفة بشكل صحيح (مثال: LF4829)');
      return;
    }
    const safeName = onlineName.trim() || 'لاعب';
    connectAndSend({
      type: 'room:join',
      playerId: playerIdRef.current,
      name: safeName,
      code,
    });
  };

  const handleLeaveRoom = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setRoom(null);
    setOnlineChoice(null);
    setOnlineError(null);
  };

  const handleCopyInvite = async (code: string) => {
    const base = window.location.origin.includes('ais-dev-')
      ? 'https://ais-pre-lnbljdsrrlfbvhfdzuortz-421425214324.europe-west2.run.app'
      : window.location.origin;
    const shareUrl = `${base}/?room=${code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(true);
      onNotify(`تم نسخ رابط الغرفة ${code}`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotify(`رمز الغرفة: ${code}`);
    }
  };

  const handleShareInvite = async (code: string) => {
    const base = window.location.origin.includes('ais-dev-')
      ? 'https://ais-pre-lnbljdsrrlfbvhfdzuortz-421425214324.europe-west2.run.app'
      : window.location.origin;
    const shareUrl = `${base}/?room=${code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'العب معي في لَفَّة',
          text: `ادخل غرفتي في تحدي العائلة برمز: ${code}`,
          url: shareUrl,
        });
        return;
      } catch {
        // fall through
      }
    }
    handleCopyInvite(code);
  };

  const submitOnlineAnswer = (choiceIdx: number) => {
    if (!room || room.status !== 'playing' || onlineChoice !== null) return;
    if (room.round?.zoneId === 'memory_blitz' && memoryRevealed) return;
    unlockAudio();
    setOnlineChoice(choiceIdx);
    playPop(muted, 500);
    connectAndSend({ type: 'room:answer', choiceIndex: choiceIdx });
  };

  // ---------------- SHARED QUESTION RENDERER ----------------
  const renderRoundBoard = (
    round: FamilyRoundData,
    chosenIdx: number | null,
    isReveal: boolean,
    onPick: (idx: number) => void
  ) => {
    if (round.zoneId === 'reflex') {
      const oddIdx = round.oddTileIndex ?? 0;
      const hue = round.baseHue ?? 210;
      const delta = round.lightDelta ?? 18;
      return (
        <div className="flex flex-col items-center">
          <p className="font-display mb-4 text-center text-lg font-extrabold text-white">
            {round.prompt}
          </p>
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 9 }, (_, i) => {
              const isOdd = i === oddIdx;
              const showRight = isReveal && (round.correctIndex === i || isOdd);
              const showWrong = chosenIdx === i && !isOdd;
              return (
                <button
                  key={i}
                  disabled={chosenIdx !== null || isReveal}
                  onClick={() => onPick(i)}
                  className={`h-20 w-20 rounded-2xl border-2 transition active:scale-90 sm:h-24 sm:w-24 ${
                    showRight
                      ? 'border-white ring-2 ring-emerald-400'
                      : showWrong
                      ? 'border-red-400 opacity-75'
                      : 'border-white/15'
                  }`}
                  style={{
                    backgroundColor: `hsl(${hue}, 74%, ${isOdd ? 46 + delta : 46}%)`,
                  }}
                  aria-label={isOdd ? 'المربع المختلف' : 'مربع'}
                />
              );
            })}
          </div>
        </div>
      );
    }

    if (round.zoneId === 'memory_blitz') {
      const grid = round.memoryGrid || [];
      return (
        <div className="flex flex-col items-center">
          <p className="font-display mb-1 text-center text-lg font-extrabold text-white">
            {memoryRevealed ? 'احفظ أماكن الرموز بسرعة!' : round.prompt}
          </p>
          <p className="mb-4 text-xs text-[#A1A1AA]">
            {memoryRevealed ? 'ستختفي خلال لحظات...' : 'اضغط على البطاقة التي كانت تحتوي الرمز'}
          </p>
          <div className="grid grid-cols-3 gap-3">
            {grid.map((symbol, i) => {
              const showFace = memoryRevealed || isReveal || chosenIdx === i;
              const isCorrect = isReveal && round.correctIndex === i;
              const isWrong = chosenIdx === i && isReveal && round.correctIndex !== i;
              return (
                <button
                  key={i}
                  disabled={memoryRevealed || chosenIdx !== null || isReveal}
                  onClick={() => onPick(i)}
                  className={`flex h-20 w-20 items-center justify-center rounded-2xl border text-3xl font-bold transition active:scale-95 sm:h-24 sm:w-24 ${
                    isCorrect
                      ? 'border-emerald-400 bg-emerald-500/20'
                      : isWrong
                      ? 'border-red-400 bg-red-500/20'
                      : 'border-white/15 bg-[#18181D] hover:border-white/35'
                  }`}
                >
                  {showFace ? symbol : <span className="font-mono-num text-lg text-[#A1A1AA]">{i + 1}</span>}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // emoji_trivia & math_rush
    return (
      <div className="flex w-full flex-col items-center">
        {round.clues && (
          <div className="mb-4 w-full rounded-2xl border border-white/10 bg-[#18181D] px-5 py-6 text-center">
            <p
              className={
                round.zoneId === 'math_rush'
                  ? 'font-mono-num text-3xl font-extrabold tracking-wide text-white sm:text-4xl'
                  : 'text-3xl leading-relaxed sm:text-4xl'
              }
            >
              {round.clues}
            </p>
          </div>
        )}
        <p className="font-display mb-4 text-center text-lg font-extrabold text-white">
          {round.prompt}
        </p>
        <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
          {round.options.map((opt, i) => {
            const isCorrect = isReveal && round.correctIndex === i;
            const isWrong = isReveal && chosenIdx === i && round.correctIndex !== i;
            const isPicked = !isReveal && chosenIdx === i;
            return (
              <button
                key={i}
                disabled={chosenIdx !== null || isReveal}
                onClick={() => onPick(i)}
                className={`min-h-[52px] rounded-xl border px-4 py-3 text-sm font-bold transition active:scale-[0.98] ${
                  isCorrect
                    ? 'border-emerald-400 bg-emerald-500/25 text-white'
                    : isWrong
                    ? 'border-red-400 bg-red-500/25 text-white'
                    : isPicked
                    ? 'border-[#FF2E5B] bg-[#FF2E5B]/20 text-white'
                    : 'border-[#27272E] bg-[#18181D] text-white hover:border-white/30'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const localLeaderboard = useMemo(
    () =>
      familyPlayers
        .map((name, idx) => ({
          name,
          score: localScores[idx] || 0,
          color: LOCAL_COLORS[idx % LOCAL_COLORS.length],
        }))
        .sort((a, b) => b.score - a.score),
    [familyPlayers, localScores]
  );

  const isInActiveMatch =
    (mode === 'local' && localPhase !== 'setup') ||
    (mode === 'online' && room !== null);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-4 sm:px-6 lg:pb-12 lg:pt-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#232329] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF2E5B]/15 text-[#FF2E5B]">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">العب مع عائلتك</h1>
            <p className="text-xs text-[#A1A1AA]">
              كل ما حضرت ريل أكثر تاخذ نقاط وتفتح أجزاء جديدة في اللعبة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-[#FACC15]/25 bg-[#FACC15]/10 px-3.5 py-2">
            <Coins className="h-4 w-4 text-[#FACC15]" />
            <span className="font-mono-num text-sm font-extrabold text-[#FACC15]">{points}</span>
            <span className="text-xs text-[#FDE047]">نقطة</span>
          </div>
          <button
            onClick={onGoToFeed}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#232329] bg-[#121215] px-3 text-xs font-bold text-white transition hover:border-white/25"
          >
            <span>اجمع نقاط</span>
            <ArrowRight className="h-3.5 w-3.5 rotate-180" />
          </button>
        </div>
      </div>

      {/* Real Users Leaderboard Strip */}
      {!isInActiveMatch && (
        <div className="mt-4 rounded-2xl border border-[#232329] bg-[#121215] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-sm font-extrabold text-white">
              <Trophy className="h-4 w-4 text-[#FACC15]" />
              <span>ترتيب اللاعبين الحقيقيين</span>
            </h2>
            {isSignedIn ? (
              <button
                onClick={onRefreshLeaderboard}
                className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#A1A1AA] hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                تحديث
              </button>
            ) : (
              <button
                onClick={onSignIn}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#09090B]"
              >
                <LogIn className="h-3 w-3" />
                سجّل بجوجل
              </button>
            )}
          </div>
          {isSignedIn && leaderboard.length > 0 ? (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {leaderboard.slice(0, 8).map((p, idx) => (
                <div
                  key={p.uid}
                  className={`flex min-w-[132px] shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 ${
                    p.uid === currentUid
                      ? 'border-[#FACC15]/50 bg-[#FACC15]/10'
                      : 'border-white/10 bg-[#18181D]'
                  }`}
                >
                  <span className="font-mono-num text-xs font-extrabold text-[#A1A1AA]">
                    #{idx + 1}
                  </span>
                  {p.photoURL ? (
                    <img
                      src={p.photoURL}
                      alt={p.displayName}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#38BDF8]/25 text-xs font-bold text-white">
                      {p.displayName.slice(0, 1)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{p.displayName}</p>
                    <p className="font-mono-num text-[11px] font-bold text-[#FACC15]">
                      {p.points} نقطة
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#A1A1AA]">
              {isSignedIn
                ? 'أنت أول المتصدرين! اجمع نقاطاً لتنافس أصحابك وعائلتك.'
                : 'سجّل الدخول بحساب جوجل لحفظ نقاطك والظهور مع اللاعبين الحقيقيين.'}
            </p>
          )}
        </div>
      )}

      {/* Quick Progress Summary */}
      {!isInActiveMatch && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232329] bg-[#121215] px-4 py-3 text-xs">
          <span className="text-[#A1A1AA]">
            الأجزاء المفتوحة:{' '}
            <strong className="font-mono-num text-white">
              {unlockedSet.size} / {FAMILY_ZONES.length}
            </strong>
            {' · '}شاهدت{' '}
            <strong className="font-mono-num text-white">{watchedCount}</strong> ريل
          </span>
          <span className="font-semibold text-[#38BDF8]">+10 نقطة لكل ريل جديد تشاهده</span>
        </div>
      )}

      {/* Mode Switcher */}
      {!isInActiveMatch && (
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            onClick={() => setMode('local')}
            className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border px-4 text-sm font-bold transition ${
              mode === 'local'
                ? 'border-[#FF2E5B] bg-[#FF2E5B]/15 text-white'
                : 'border-[#232329] bg-[#121215] text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>مع العائلة (نفس الجهاز)</span>
          </button>
          <button
            onClick={() => setMode('online')}
            className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border px-4 text-sm font-bold transition ${
              mode === 'online'
                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                : 'border-[#232329] bg-[#121215] text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>أونلاين (أصحابك وعائلتك)</span>
          </button>
        </div>
      )}

      {/* Unlockable Game Parts Grid */}
      {!isInActiveMatch && (
        <div className="mt-6">
          <h2 className="font-display mb-3 text-base font-bold text-white">أجزاء اللعبة</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {FAMILY_ZONES.map((zone) => {
              const unlocked = unlockedSet.has(zone.id);
              const isSelected = selectedZone === zone.id;
              const pct = zone.cost === 0 ? 100 : Math.min(100, Math.round((points / zone.cost) * 100));
              const canUnlock = !unlocked && points >= zone.cost;
              return (
                <button
                  key={zone.id}
                  onClick={() => handleZoneClick(zone.id, zone.cost)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-right transition active:scale-[0.99] ${
                    isSelected && unlocked
                      ? 'border-white/50 bg-[#18181D]'
                      : canUnlock
                      ? 'border-[#FACC15]/60 bg-[#18181D]'
                      : 'border-[#232329] bg-[#121215] hover:border-white/20'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-lg px-2 py-0.5 text-[11px] font-bold text-[#09090B]"
                        style={{ backgroundColor: zone.accent }}
                      >
                        {zone.badge}
                      </span>
                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                          <Unlock className="h-3.5 w-3.5" />
                          {isSelected ? 'مُختار' : 'مفتوح'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FACC15] font-mono-num">
                          <Lock className="h-3.5 w-3.5" />
                          {zone.cost} نقطة
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-3 text-lg font-extrabold text-white">
                      {zone.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                      {zone.subtitle}
                    </p>
                  </div>

                  {!unlocked && (
                    <div className="mt-4">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: zone.accent }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] font-bold text-[#FACC15]">
                        {canUnlock
                          ? `اضغط الآن لفتح الجزء مقابل ${zone.cost} نقطة!`
                          : `متبقي ${zone.cost - points} نقطة لفتحه (احضر ريلز أو العب)`}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- LOCAL SETUP ---------------- */}
      {mode === 'local' && localPhase === 'setup' && (
        <div className="mt-6 rounded-2xl border border-[#232329] bg-[#121215] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white">أسماء اللاعبين (2 إلى 4)</h2>
            <span className="font-mono-num text-xs text-[#A1A1AA]">{familyPlayers.length}/4</span>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {familyPlayers.map((name, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-xl bg-[#18181D] px-3 py-2">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full"
                  style={{ backgroundColor: LOCAL_COLORS[idx % LOCAL_COLORS.length] }}
                />
                <input
                  value={name}
                  onChange={(e) => renameLocalPlayer(idx, e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-white outline-none"
                  maxLength={14}
                  aria-label={`اسم اللاعب ${idx + 1}`}
                />
                {familyPlayers.length > 2 && (
                  <button
                    onClick={() => removeLocalPlayer(idx)}
                    className="text-[#A1A1AA] hover:text-[#FF5D80]"
                    aria-label="حذف اللاعب"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {familyPlayers.length < 4 && (
            <div className="mt-3 flex gap-2">
              <input
                value={newPlayerDraft}
                onChange={(e) => setNewPlayerDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addLocalPlayer()}
                placeholder="أضف اسماً من العائلة..."
                className="min-h-[42px] flex-1 rounded-xl border border-[#27272E] bg-[#09090B] px-3 text-sm text-white placeholder-[#71717A] outline-none focus:border-[#FF2E5B]"
                maxLength={14}
              />
              <button
                onClick={addLocalPlayer}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/20"
              >
                <Plus className="h-4 w-4" />
                إضافة
              </button>
            </div>
          )}

          <button
            onClick={startLocalGame}
            className="mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E5B] text-sm font-extrabold text-white transition hover:bg-[#FF4770] active:scale-[0.99]"
          >
            <Play className="h-4 w-4 fill-white" />
            <span>ابدأ «{currentZoneDef.title}»</span>
          </button>
        </div>
      )}

      {/* ---------------- LOCAL ACTIVE MATCH ---------------- */}
      {mode === 'local' && localPhase !== 'setup' && localPhase !== 'finished' && (
        <div className="mt-6 rounded-2xl border border-[#232329] bg-[#121215] p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-2 border-b border-[#232329] pb-3">
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: LOCAL_COLORS[localTurnIdx % LOCAL_COLORS.length] }}
              />
              <span className="font-display text-sm font-bold text-white">
                دور: {familyPlayers[localTurnIdx]}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#A1A1AA] font-mono-num">
              <span>
                الجولة {localRoundIdx + 1}/{currentZoneDef.rounds}
              </span>
              <button
                onClick={() => setLocalPhase('setup')}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-sans font-bold text-white hover:bg-white/20"
              >
                خروج
              </button>
            </div>
          </div>

          {localPhase === 'handoff' && (
            <div className="flex flex-col items-center py-8 text-center">
              <span
                className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-extrabold text-[#09090B]"
                style={{ backgroundColor: LOCAL_COLORS[localTurnIdx % LOCAL_COLORS.length] }}
              >
                {familyPlayers[localTurnIdx].slice(0, 1)}
              </span>
              <h3 className="font-display text-2xl font-extrabold text-white">
                سلّم الجهاز لـ «{familyPlayers[localTurnIdx]}»
              </h3>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {currentZoneDef.title} · أجب بسرعة لتحصل على نقاط إضافية
              </p>
              <button
                onClick={beginLocalTurn}
                className="mt-6 min-h-[48px] rounded-xl bg-[#FF2E5B] px-8 text-sm font-extrabold text-white hover:bg-[#FF4770]"
              >
                أنا جاهز — ابدأ!
              </button>
            </div>
          )}

          {(localPhase === 'playing' || localPhase === 'reveal') && localRoundData && (
            <div className="flex flex-col items-center">
              {renderRoundBoard(
                localRoundData,
                localChoice,
                localPhase === 'reveal',
                submitLocalAnswer
              )}

              {localPhase === 'reveal' && localFeedback && (
                <div className="mt-5 flex w-full flex-col items-center gap-3">
                  <p
                    className={`font-display text-lg font-extrabold ${
                      localFeedback.correct ? 'text-emerald-400' : 'text-[#FF5D80]'
                    }`}
                  >
                    {localFeedback.correct
                      ? `إجابة صحيحة! +${localFeedback.delta} نقطة`
                      : 'إجابة خاطئة! حظاً أوفر في الجولة القادمة'}
                  </p>
                  <button
                    onClick={nextLocalStep}
                    className="min-h-[46px] rounded-xl bg-white px-7 text-sm font-extrabold text-[#09090B] hover:bg-white/90"
                  >
                    {localTurnIdx + 1 < familyPlayers.length
                      ? `دور ${familyPlayers[localTurnIdx + 1]}`
                      : localRoundIdx + 1 < currentZoneDef.rounds
                      ? 'الجولة التالية'
                      : 'عرض النتائج'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------------- LOCAL WINNER PODIUM ---------------- */}
      {mode === 'local' && localPhase === 'finished' && (
        <div className="mt-6 rounded-2xl border border-[#FACC15]/40 bg-[#121215] p-6 text-center">
          <Trophy className="mx-auto h-12 w-12 text-[#FACC15]" />
          <h2 className="font-display mt-3 text-2xl font-extrabold text-white">
            الفائز: {localLeaderboard[0]?.name} 🎉
          </h2>
          <p className="mt-1 text-xs font-bold text-emerald-400">
            حصل حسابك على +25 نقطة مكافأة لإكمال تحدي العائلة!
          </p>
          <div className="mx-auto mt-5 max-w-sm space-y-2">
            {localLeaderboard.map((p, idx) => (
              <div
                key={p.name + idx}
                className="flex items-center justify-between rounded-xl bg-[#18181D] px-4 py-3"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-white">
                  {idx === 0 && <Crown className="h-4 w-4 text-[#FACC15]" />}
                  <span className="font-mono-num text-xs text-[#A1A1AA]">#{idx + 1}</span>
                  {p.name}
                </span>
                <span className="font-mono-num text-sm font-extrabold text-[#FACC15]">
                  {p.score}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              onClick={startLocalGame}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF2E5B] px-5 text-sm font-bold text-white"
            >
              <RotateCcw className="h-4 w-4" />
              العب مرة ثانية
            </button>
            <button
              onClick={() => setLocalPhase('setup')}
              className="min-h-[44px] rounded-xl bg-white/10 px-5 text-sm font-bold text-white"
            >
              تغيير الجزء
            </button>
          </div>
        </div>
      )}

      {/* ---------------- ONLINE CREATE / JOIN ---------------- */}
      {mode === 'online' && !room && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#232329] bg-[#121215] p-5">
            <h2 className="font-display text-lg font-extrabold text-white">إنشاء غرفة جديدة</h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              اعمل غرفة وشارك الرابط أو الرمز مع أصحابك وعائلتك للعب مباشرة!
            </p>
            <label className="mt-4 block text-xs font-semibold text-[#A1A1AA]">اسمك باللعبة</label>
            <input
              value={onlineName}
              onChange={(e) => setOnlineName(e.target.value)}
              maxLength={18}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#27272E] bg-[#09090B] px-3 text-sm text-white outline-none focus:border-[#38BDF8]"
              placeholder="اكتب اسمك..."
            />
            <button
              onClick={handleCreateRoom}
              disabled={wsStatus === 'connecting'}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#38BDF8] text-sm font-extrabold text-[#09090B] transition hover:bg-[#7DD3FC] disabled:opacity-60"
            >
              <Wifi className="h-4 w-4" />
              <span>إنشاء غرفة ({currentZoneDef.title})</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#232329] bg-[#121215] p-5">
            <h2 className="font-display text-lg font-extrabold text-white">انضم برمز الغرفة</h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              عندك رمز من صديق أو من العائلة؟ أدخله للانضمام فوراً.
            </p>
            <label className="mt-4 block text-xs font-semibold text-[#A1A1AA]">رمز الغرفة</label>
            <input
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              maxLength={8}
              dir="ltr"
              className="font-mono-num mt-1.5 min-h-[44px] w-full rounded-xl border border-[#27272E] bg-[#09090B] px-3 text-center text-lg font-extrabold tracking-widest text-white uppercase outline-none focus:border-[#FF2E5B]"
              placeholder="LF4829"
            />
            <button
              onClick={handleJoinRoom}
              disabled={wsStatus === 'connecting'}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E5B] text-sm font-extrabold text-white transition hover:bg-[#FF4770] disabled:opacity-60"
            >
              <span>انضمام للغرفة</span>
            </button>
          </div>

          {onlineError && (
            <div className="sm:col-span-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-xs font-bold text-red-200">
              {onlineError}
            </div>
          )}
        </div>
      )}

      {/* ---------------- ONLINE ROOM ACTIVE ---------------- */}
      {mode === 'online' && room && (
        <div className="mt-6 rounded-2xl border border-[#38BDF8]/40 bg-[#121215] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232329] pb-4">
            <div>
              <span className="text-[11px] font-bold text-[#38BDF8]">غرفة أونلاين مباشرة</span>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-mono-num text-2xl font-extrabold tracking-widest text-white">
                  {room.code}
                </span>
                <button
                  onClick={() => handleCopyInvite(room.code)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCode ? 'نُسخ' : 'نسخ الرابط'}
                </button>
                <button
                  onClick={() => handleShareInvite(room.code)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#38BDF8]/20 px-2.5 text-xs font-bold text-[#7DD3FC] hover:bg-[#38BDF8]/30"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  مشاركة
                </button>
              </div>
            </div>
            <button
              onClick={handleLeaveRoom}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              مغادرة
            </button>
          </div>

          {/* Connected Players Strip */}
          <div className="mt-4 flex flex-wrap gap-2">
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  p.connected ? 'border-white/15 bg-[#18181D] text-white' : 'border-white/5 bg-white/5 text-[#71717A]'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                <span>{p.name}</span>
                {p.id === room.hostId && <Crown className="h-3 w-3 text-[#FACC15]" />}
                <span className="font-mono-num text-[#FACC15]">{p.score}</span>
                {room.status === 'playing' && p.answered && (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </div>
            ))}
          </div>

          {/* Lobby */}
          {room.status === 'lobby' && (
            <div className="mt-6 text-center">
              <p className="font-display text-lg font-extrabold text-white">
                الجزء المختار: {room.zoneTitle}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {room.players.length < 2
                  ? 'شارك رمز الغرفة مع صديقك أو عائلتك — يمكنك البدء الآن أو انتظارهم!'
                  : `متصل الآن ${room.players.length} لاعبين وجاهزون للتحدي`}
              </p>
              {room.hostId === playerIdRef.current ? (
                <button
                  onClick={() => connectAndSend({ type: 'room:start' })}
                  className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#FF2E5B] px-8 text-sm font-extrabold text-white hover:bg-[#FF4770]"
                >
                  <Play className="h-4 w-4 fill-white" />
                  ابدأ الجولة للجميع!
                </button>
              ) : (
                <p className="mt-5 text-xs font-bold text-[#38BDF8]">
                  بانتظار صاحب الغرفة لبدء التحدي...
                </p>
              )}
            </div>
          )}

          {/* Playing / Reveal */}
          {(room.status === 'playing' || room.status === 'reveal') && room.round && (
            <div className="mt-6 flex flex-col items-center">
              <span className="mb-3 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white font-mono-num">
                الجولة {room.roundIndex + 1} / {room.totalRounds}
              </span>
              {renderRoundBoard(
                room.round,
                onlineChoice,
                room.status === 'reveal',
                submitOnlineAnswer
              )}
              {room.status === 'playing' && onlineChoice !== null && (
                <p className="mt-4 text-xs font-bold text-[#38BDF8]">
                  تم تسجيل إجابتك! بانتظار باقي اللاعبين...
                </p>
              )}
              {room.hostId === playerIdRef.current && room.status === 'playing' && (
                <button
                  onClick={() => connectAndSend({ type: 'room:next' })}
                  className="mt-3 text-xs font-semibold text-[#A1A1AA] underline hover:text-white"
                >
                  تخطي والانتقال للجولة التالية
                </button>
              )}
            </div>
          )}

          {/* Online Finished Podium */}
          {room.status === 'finished' && (
            <div className="mt-6 text-center">
              <Trophy className="mx-auto h-12 w-12 text-[#FACC15]" />
              <h3 className="font-display mt-2 text-2xl font-extrabold text-white">
                الفائز: {room.players[0]?.name} 🎉
              </h3>
              <p className="mt-1 text-xs font-bold text-emerald-400">
                تمت إضافة نقاط المكافأة إلى حسابك!
              </p>
              <div className="mx-auto mt-4 max-w-sm space-y-2">
                {room.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[#18181D] px-4 py-2.5"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold text-white">
                      {idx === 0 && <Crown className="h-4 w-4 text-[#FACC15]" />}
                      {p.name}
                    </span>
                    <span className="font-mono-num text-sm font-extrabold text-[#FACC15]">
                      {p.score}
                    </span>
                  </div>
                ))}
              </div>
              {room.hostId === playerIdRef.current && (
                <button
                  onClick={() => connectAndSend({ type: 'room:rematch' })}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF2E5B] px-6 text-sm font-bold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  جولة جديدة
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
