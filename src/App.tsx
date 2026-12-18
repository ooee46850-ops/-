import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Coins,
  Gamepad2,
  MessageCircle,
  PlusSquare,
  Search,
  Send,
  User,
  WifiOff,
} from 'lucide-react';
import { CURATED_REELS } from './data/reelsCatalog';
import { AddReelView } from './components/AddReelView';
import { ChatView } from './components/ChatView';
import { CommentsSheet } from './components/CommentsSheet';
import { FamilyGameView } from './components/FamilyGameView';
import { IdleWinterOverlay } from './components/IdleWinterOverlay';
import { LibraryView } from './components/LibraryView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReelCard } from './components/ReelCard';
import { SearchView } from './components/SearchView';
import { ShareReelSheet } from './components/ShareReelSheet';
import { useChatSocket } from './hooks/useChatSocket';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type { SharedReelPreview } from './types/chat';
import type { ActiveTab, AppStorageState, ReelComment, ReelItem } from './types/reel';
import type { FamilyZoneId } from './data/familyGameData';
import { generateInfiniteBatch } from './utils/infiniteGenerator';
import { playCoin } from './utils/soundEngine';
import {
  buildUnseenFeed,
  deleteVideoBlob,
  loadAppState,
  saveAppState,
} from './utils/storage';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, signInWithGoogle, signOutAccount } from './firebase';
import {
  deleteCloudComment,
  fetchCloudReelComments,
  fetchPublicLeaderboard,
  loadCloudUserProfile,
  postCloudComment,
  saveCloudUserAndLeaderboard,
  type LeaderboardPlayer,
} from './utils/cloudSync';

const SPEEDS = [1, 1.5, 2];
const BATCH_SIZE = 12;

export default function App() {
  const isOnline = useOnlineStatus();
  const [state, setState] = useState<AppStorageState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [replayReel, setReplayReel] = useState<ReelItem | null>(null);
  const [commentsReel, setCommentsReel] = useState<ReelItem | null>(null);
  const [shareReel, setShareReel] = useState<ReelItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [winterPreview, setWinterPreview] = useState(0);
  const [likedCommentIds, setLikedCommentIds] = useState<string[]>([]);
  const [repliesByParent, setRepliesByParent] = useState<Record<string, ReelComment[]>>(() => {
    try {
      const raw = window.localStorage.getItem('laffa_comment_replies_v1');
      return raw ? (JSON.parse(raw) as Record<string, ReelComment[]>) : {};
    } catch {
      return {};
    }
  });
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPlayer[]>([]);
  const [cloudCommentsByReel, setCloudCommentsByReel] = useState<Record<string, ReelComment[]>>({});

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rewardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const genCursorRef = useRef<number>(state.nextGenIndex);
  const lastSyncedSigRef = useRef<string>('');
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Runtime cache of generated reels created during this session (never dropped mid-scroll)
  const [sessionGenerated, setSessionGenerated] = useState<ReelItem[]>(() => {
    const initial = loadAppState();
    const unseenBase = buildUnseenFeed([...initial.userReels, ...CURATED_REELS], initial.watchedIds);
    const need = Math.max(BATCH_SIZE, 16 - unseenBase.length);
    const { reels, nextIndex } = generateInfiniteBatch(initial.nextGenIndex, need);
    genCursorRef.current = nextIndex;
    return reels;
  });

  // Sync generated cursor on initial mount
  useEffect(() => {
    if (genCursorRef.current > state.nextGenIndex) {
      setState((prev) =>
        prev.nextGenIndex >= genCursorRef.current
          ? prev
          : { ...prev, nextGenIndex: genCursorRef.current }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Merge all searchable reels: user-uploaded + curated + archived watched generated + live generated batch
  const allReels = useMemo<ReelItem[]>(() => {
    const map = new Map<string, ReelItem>();
    for (const r of state.userReels) map.set(r.id, r);
    for (const r of CURATED_REELS) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    for (const r of state.archivedGeneratedReels) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    for (const r of sessionGenerated) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [state.userReels, state.archivedGeneratedReels, sessionGenerated]);

  /**
   * Session feed queue:
   * Strictly unique IDs, starting with unseen curated/user reels and seamlessly flowing
   * into infinite procedurally generated unique reels forever.
   */
  const [sessionQueueIds, setSessionQueueIds] = useState<string[]>(() => {
    const initial = loadAppState();
    const base = buildUnseenFeed([...initial.userReels, ...CURATED_REELS], initial.watchedIds).map(
      (r) => r.id
    );
    const seen = new Set(base);
    const genIds = sessionGenerated.map((r) => r.id).filter((id) => !seen.has(id));
    return [...base, ...genIds];
  });

  const reelsById = useMemo(() => new Map(allReels.map((r) => [r.id, r])), [allReels]);

  const feedReels = useMemo(() => {
    const seen = new Set<string>();
    const list: ReelItem[] = [];
    for (const id of sessionQueueIds) {
      if (seen.has(id)) continue;
      const item = reelsById.get(id);
      if (item) {
        seen.add(id);
        list.push(item);
      }
    }
    return list;
  }, [sessionQueueIds, reelsById]);

  const watchedSet = useMemo(() => new Set(state.watchedIds), [state.watchedIds]);
  const likedSet = useMemo(() => new Set(state.likedIds), [state.likedIds]);
  const savedSet = useMemo(() => new Set(state.savedIds), [state.savedIds]);
  const followedSet = useMemo(() => new Set(state.followedHandles), [state.followedHandles]);

  // Persist state to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Persist nested comment replies to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem('laffa_comment_replies_v1', JSON.stringify(repliesByParent));
    } catch {
      // ignore storage quota errors
    }
  }, [repliesByParent]);

  // Automatically append another batch of brand-new unique reels before reaching the end
  const appendMoreInfiniteReels = useCallback(() => {
    const { reels, nextIndex } = generateInfiniteBatch(genCursorRef.current, BATCH_SIZE);
    genCursorRef.current = nextIndex;
    setSessionGenerated((prev) => [...prev, ...reels]);
    setSessionQueueIds((prev) => {
      const existing = new Set(prev);
      const freshIds = reels.map((r) => r.id).filter((id) => !existing.has(id));
      return [...prev, ...freshIds];
    });
    setState((prev) => ({
      ...prev,
      nextGenIndex: Math.max(prev.nextGenIndex, nextIndex),
    }));
  }, []);

  useEffect(() => {
    if (activeTab !== 'feed' || replayReel) return;
    if (feedReels.length === 0 || activeIndex >= feedReels.length - 5) {
      appendMoreInfiniteReels();
    }
  }, [activeTab, replayReel, activeIndex, feedReels.length, appendMoreInfiniteReels]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2300);
  }, []);

  const chat = useChatSocket({
    authUid: authUser?.uid,
    authDisplayName: authUser?.displayName,
    authPhotoURL: authUser?.photoURL,
    isChatOpen: activeTab === 'chat' && !replayReel,
    onNotify: showToast,
  });

  const handleOpenSharedReel = useCallback(
    (shared: SharedReelPreview) => {
      const existing = allReels.find((r) => r.id === shared.id);
      if (existing) {
        setReplayReel(existing);
        return;
      }
      const reconstructed: ReelItem = {
        id: shared.id,
        title: shared.title,
        caption: shared.caption,
        creatorName: shared.creatorName,
        creatorHandle: shared.creatorHandle,
        creatorAvatarColor: shared.creatorAvatarColor,
        category: 'satisfying',
        categoryLabel: 'ريلز مشارك',
        tags: ['مشاركة'],
        soundName: `الصوت الأصلي · ${shared.creatorHandle}`,
        durationSec: shared.durationSec,
        sceneType: (shared.sceneType as ReelItem['sceneType']) || 'video_url',
        palette: [shared.creatorAvatarColor, '#38BDF8', '#09090B'],
        coverImage: shared.coverImage,
        videoUrl: shared.videoUrl,
        initialLikes: 0,
        initialShares: 0,
        seed: 777,
        comments: [],
        createdAt: Date.now(),
      };
      setReplayReel(reconstructed);
    },
    [allReels]
  );

  const handleEarnPoints = useCallback(
    (amount: number, label?: string) => {
      if (amount <= 0) return;
      setState((prev) => ({
        ...prev,
        points: prev.points + amount,
      }));
      if (label) {
        showToast(`${label} (+${amount} نقطة)`);
      }
    },
    [showToast]
  );

  const handleSpendPoints = useCallback((cost: number) => {
    if (cost <= 0) return;
    setState((prev) => ({
      ...prev,
      points: Math.max(0, prev.points - cost),
    }));
  }, []);

  const handleUnlockZone = useCallback((zoneId: FamilyZoneId, cost: number) => {
    setState((prev) => {
      if (prev.unlockedZones.includes(zoneId)) return prev;
      if (prev.points < cost) return prev;
      return {
        ...prev,
        points: prev.points - cost,
        unlockedZones: [...prev.unlockedZones, zoneId],
      };
    });
  }, []);

  const handleUpdateFamilyPlayers = useCallback((names: string[]) => {
    setState((prev) => ({
      ...prev,
      familyPlayers: names.slice(0, 4),
    }));
  }, []);

  const archiveIfGenerated = useCallback(
    (reelId: string, prev: AppStorageState): ReelItem[] => {
      if (!reelId.startsWith('gen_')) return prev.archivedGeneratedReels;
      if (prev.archivedGeneratedReels.some((r) => r.id === reelId)) {
        return prev.archivedGeneratedReels;
      }
      const found = reelsById.get(reelId);
      if (!found) return prev.archivedGeneratedReels;
      return [found, ...prev.archivedGeneratedReels].slice(0, 300);
    },
    [reelsById]
  );

  const markWatched = useCallback(
    (reelId: string) => {
      setState((prev) => {
        if (prev.watchedIds.includes(reelId)) return prev;
        return {
          ...prev,
          watchedIds: [...prev.watchedIds, reelId],
          watchHistory: [{ reelId, watchedAt: Date.now() }, ...prev.watchHistory].slice(0, 200),
          archivedGeneratedReels: archiveIfGenerated(reelId, prev),
        };
      });
    },
    [archiveIfGenerated]
  );

  // Automatically record active reel as watched after 1.2s of viewing (so it never repeats again!)
  // and award +10 points (+25 bonus every 5th reel!) after 3.5s of genuine viewing
  useEffect(() => {
    if (watchTimerRef.current) clearTimeout(watchTimerRef.current);
    if (rewardTimerRef.current) clearTimeout(rewardTimerRef.current);
    if (activeTab !== 'feed' || replayReel) return;
    const current = feedReels[activeIndex];
    if (!current) return;
    watchTimerRef.current = setTimeout(() => {
      markWatched(current.id);
    }, 1200);
    rewardTimerRef.current = setTimeout(() => {
      setState((prev) => {
        if (prev.rewardedReelIds.includes(current.id)) return prev;
        const nextRewarded = [current.id, ...prev.rewardedReelIds].slice(0, 500);
        const totalRewarded = nextRewarded.length;
        const isMilestone = totalRewarded % 5 === 0;
        const bonus = isMilestone ? 35 : 10;
        playCoin(prev.muted);
        showToast(
          isMilestone
            ? `ممتاز! شاهدت ${totalRewarded} ريلز · +${bonus} نقطة لفتح أجزاء اللعبة!`
            : `+${bonus} نقطة لمشاهدة الريلز`
        );
        return {
          ...prev,
          points: prev.points + bonus,
          rewardedReelIds: nextRewarded,
        };
      });
    }, 3200);
    return () => {
      if (watchTimerRef.current) clearTimeout(watchTimerRef.current);
      if (rewardTimerRef.current) clearTimeout(rewardTimerRef.current);
    };
  }, [activeTab, activeIndex, feedReels, markWatched, replayReel, showToast]);

  const handleFeedScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const h = el.clientHeight || 1;
    const idx = Math.round(el.scrollTop / h);
    if (idx !== activeIndex && idx >= 0 && idx < feedReels.length) {
      const prevReel = feedReels[activeIndex];
      if (prevReel) markWatched(prevReel.id);
      setActiveIndex(idx);
    }
  }, [activeIndex, feedReels, markWatched]);

  const scrollToIndex = useCallback(
    (nextIdx: number) => {
      const el = scrollerRef.current;
      if (!el) return;
      const clamped = Math.max(0, Math.min(feedReels.length - 1, nextIdx));
      el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    },
    [feedReels.length]
  );

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (commentsReel) setCommentsReel(null);
        else if (replayReel) setReplayReel(null);
        return;
      }

      if (activeTab === 'feed' && !replayReel && !commentsReel) {
        if (e.key === 'ArrowDown' || e.key === 'j') {
          e.preventDefault();
          scrollToIndex(activeIndex + 1);
        } else if (e.key === 'ArrowUp' || e.key === 'k') {
          e.preventDefault();
          scrollToIndex(activeIndex - 1);
        } else if (e.key.toLowerCase() === 'm') {
          setState((p) => ({ ...p, muted: !p.muted }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, activeIndex, replayReel, commentsReel, scrollToIndex]);

  const handleToggleLike = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        likedIds: prev.likedIds.includes(id)
          ? prev.likedIds.filter((x) => x !== id)
          : [...prev.likedIds, id],
        archivedGeneratedReels: archiveIfGenerated(id, prev),
      }));
    },
    [archiveIfGenerated]
  );

  const handleToggleSave = useCallback(
    (id: string) => {
      setState((prev) => {
        const exists = prev.savedIds.includes(id);
        showToast(exists ? 'تمت الإزالة من المحفوظات' : 'تم حفظ الريلز');
        return {
          ...prev,
          savedIds: exists ? prev.savedIds.filter((x) => x !== id) : [...prev.savedIds, id],
          archivedGeneratedReels: archiveIfGenerated(id, prev),
        };
      });
    },
    [showToast, archiveIfGenerated]
  );

  const handleToggleFollow = useCallback(
    (handle: string) => {
      setState((prev) => {
        const exists = prev.followedHandles.includes(handle);
        showToast(exists ? `تم إلغاء متابعة ${handle}` : `تتابع الآن ${handle}`);
        return {
          ...prev,
          followedHandles: exists
            ? prev.followedHandles.filter((x) => x !== handle)
            : [...prev.followedHandles, handle],
        };
      });
    },
    [showToast]
  );

  const handleCopyReelLink = useCallback(
    async (reel: ReelItem) => {
      const shareUrl = `${window.location.origin}/?reel=${encodeURIComponent(reel.id)}`;
      try {
        await navigator.clipboard.writeText(`${reel.title} — ${shareUrl}`);
        showToast('تم نسخ رابط الريلز');
      } catch {
        showToast('جاهز للمشاركة');
      }
    },
    [showToast]
  );

  const handleNativeShare = useCallback(
    async (reel: ReelItem) => {
      const shareUrl = `${window.location.origin}/?reel=${encodeURIComponent(reel.id)}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: reel.title, text: reel.caption, url: shareUrl });
          return;
        } catch {
          // fall through to copy
        }
      }
      handleCopyReelLink(reel);
    },
    [handleCopyReelLink]
  );

  const handleShare = useCallback((reel: ReelItem) => {
    setShareReel(reel);
  }, []);

  const handleHideReel = useCallback(
    (id: string) => {
      markWatched(id);
      if (replayReel?.id === id) {
        setReplayReel(null);
      } else {
        setSessionQueueIds((prev) => prev.filter((x) => x !== id));
        setActiveIndex((idx) => Math.max(0, Math.min(idx, Math.max(0, feedReels.length - 2))));
      }
      showToast('تم إخفاء الريلز ولن يظهر مجدداً بالخلاصة');
    },
    [markWatched, replayReel, feedReels.length, showToast]
  );

  const handleRefreshLeaderboard = useCallback(async () => {
    if (!authUser) return;
    try {
      const list = await fetchPublicLeaderboard(20);
      setLeaderboard(list);
    } catch {
      // keep existing leaderboard on transient failure
    }
  }, [authUser]);

  // Listen for Firebase Google Auth state & merge cloud profile seamlessly
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const profile = await loadCloudUserProfile(user);
          if (profile) {
            setState((prev) => ({
              ...prev,
              points: Math.max(prev.points, profile.points),
              unlockedZones: Array.from(new Set([...prev.unlockedZones, ...profile.unlockedZones])),
            }));
          }
          const lb = await fetchPublicLeaderboard(20);
          setLeaderboard(lb);
        } catch {
          // structured error already logged in cloudSync
        }
      } else {
        setLeaderboard([]);
      }
    });
    return unsub;
  }, []);

  // Debounced cloud sync of points, watched count & unlocked zones (quota-efficient)
  useEffect(() => {
    if (!authReady || !authUser) return;
    const sig = `${authUser.uid}:${state.points}:${state.watchedIds.length}:${state.unlockedZones.join(',')}`;
    if (sig === lastSyncedSigRef.current) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      try {
        await saveCloudUserAndLeaderboard(authUser, {
          points: state.points,
          watchedCount: state.watchedIds.length,
          unlockedZones: state.unlockedZones,
        });
        lastSyncedSigRef.current = sig;
      } catch {
        // ignore transient errors; retry on next state change
      }
    }, 2500);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [authReady, authUser, state.points, state.watchedIds.length, state.unlockedZones]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      showToast(`أهلاً ${user.displayName || 'بك'}! تم ربط حسابك ونقاطك`);
    } catch {
      showToast('لم يكتمل تسجيل الدخول');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutAccount();
      lastSyncedSigRef.current = '';
      showToast('تم تسجيل الخروج');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  // Load real user comments from Firestore when opening the comments drawer
  useEffect(() => {
    if (!commentsReel || !authUser) return;
    let active = true;
    fetchCloudReelComments(commentsReel.id)
      .then((list) => {
        if (!active) return;
        const withMine = list.map((c) => ({
          ...c,
          isMine: c.handle === `@${authUser.uid.slice(0, 6)}`,
        }));
        setCloudCommentsByReel((prev) => ({ ...prev, [commentsReel.id]: withMine }));
      })
      .catch(() => {
        // ignore error; local comments still visible
      });
    return () => {
      active = false;
    };
  }, [commentsReel, authUser]);

  const handleAddComment = useCallback(
    (reel: ReelItem, text: string, replyTo?: { commentId: string; handle: string }) => {
      const tempId = `cm_${Date.now()}`;
      const comment: ReelComment = {
        id: tempId,
        author: authUser?.displayName || 'أنت',
        handle: authUser ? `@${authUser.uid.slice(0, 6)}` : '@you',
        avatarColor: authUser ? '#38BDF8' : '#FF2E5B',
        text,
        createdAt: Date.now(),
        likes: 0,
        isMine: true,
      };

      // Nested reply under an existing comment
      if (replyTo) {
        setRepliesByParent((prev) => ({
          ...prev,
          [replyTo.commentId]: [...(prev[replyTo.commentId] || []), comment],
        }));
        return;
      }

      if (authUser) {
        setCloudCommentsByReel((prev) => ({
          ...prev,
          [reel.id]: [comment, ...(prev[reel.id] || [])],
        }));
        postCloudComment(authUser, reel.id, text)
          .then((realId) => {
            if (!realId) return;
            setCloudCommentsByReel((prev) => ({
              ...prev,
              [reel.id]: (prev[reel.id] || []).map((c) =>
                c.id === tempId ? { ...c, id: realId } : c
              ),
            }));
          })
          .catch(() => {
            showToast('تعذّر إرسال التعليق سحابياً');
          });
      } else {
        setState((prev) => ({
          ...prev,
          commentsByReel: {
            ...prev.commentsByReel,
            [reel.id]: [comment, ...(prev.commentsByReel[reel.id] || [])],
          },
          archivedGeneratedReels: archiveIfGenerated(reel.id, prev),
        }));
      }
    },
    [archiveIfGenerated, authUser, showToast]
  );

  const getCommentsFor = useCallback(
    (reel: ReelItem): ReelComment[] => {
      const likedSetLocal = new Set(likedCommentIds);
      const cloudList = cloudCommentsByReel[reel.id] || [];
      const localList = state.commentsByReel[reel.id] || [];
      const seen = new Set<string>();
      const merged: ReelComment[] = [];
      for (const c of [...cloudList, ...localList, ...reel.comments]) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        const isLikedNow = likedSetLocal.has(c.id);
        const baseReplies = c.replies || [];
        const userReplies = repliesByParent[c.id] || [];
        const replySeen = new Set<string>();
        const mergedReplies: ReelComment[] = [];
        for (const r of [...baseReplies, ...userReplies]) {
          if (replySeen.has(r.id)) continue;
          replySeen.add(r.id);
          mergedReplies.push(r);
        }
        merged.push({
          ...c,
          likedByMe: isLikedNow,
          likes: c.likes + (isLikedNow ? 1 : 0),
          replies: mergedReplies.length > 0 ? mergedReplies : undefined,
        });
      }
      return merged;
    },
    [cloudCommentsByReel, state.commentsByReel, likedCommentIds, repliesByParent]
  );

  const getTotalCommentCount = useCallback(
    (reel: ReelItem): number => {
      return getCommentsFor(reel).reduce((sum, c) => sum + 1 + (c.replies?.length || 0), 0);
    },
    [getCommentsFor]
  );

  const handleToggleCommentLike = useCallback((_reelId: string, commentId: string) => {
    setLikedCommentIds((prev) =>
      prev.includes(commentId) ? prev.filter((id) => id !== commentId) : [...prev, commentId]
    );
  }, []);

  const handleDeleteComment = useCallback(
    (reelId: string, commentId: string) => {
      setState((prev) => ({
        ...prev,
        commentsByReel: {
          ...prev.commentsByReel,
          [reelId]: (prev.commentsByReel[reelId] || []).filter((c) => c.id !== commentId),
        },
      }));
      setCloudCommentsByReel((prev) => ({
        ...prev,
        [reelId]: (prev[reelId] || []).filter((c) => c.id !== commentId),
      }));
      setRepliesByParent((prev) => {
        let changed = false;
        const next: Record<string, ReelComment[]> = {};
        for (const [parentId, list] of Object.entries(prev)) {
          const filtered = list.filter((r) => r.id !== commentId);
          if (filtered.length !== list.length) changed = true;
          if (filtered.length > 0) next[parentId] = filtered;
        }
        return changed ? next : prev;
      });
      if (authUser) {
        deleteCloudComment(commentId).catch(() => {
          // ignore
        });
      }
    },
    [authUser]
  );

  const handleAddReel = useCallback(
    (newReel: ReelItem) => {
      setState((prev) => ({
        ...prev,
        userReels: [newReel, ...prev.userReels],
      }));
      setSessionQueueIds((prev) => [newReel.id, ...prev.filter((id) => id !== newReel.id)]);
      setActiveIndex(0);
      setActiveTab('feed');
      requestAnimationFrame(() => {
        scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      });
      showToast('تم نشر الريلز وإضافته أعلى الخلاصة');
    },
    [showToast]
  );

  const handleDeleteUpload = useCallback(
    async (reelId: string) => {
      const target = state.userReels.find((r) => r.id === reelId);
      if (target?.blobKey) await deleteVideoBlob(target.blobKey);
      setState((prev) => ({
        ...prev,
        userReels: prev.userReels.filter((r) => r.id !== reelId),
        watchedIds: prev.watchedIds.filter((id) => id !== reelId),
        likedIds: prev.likedIds.filter((id) => id !== reelId),
        savedIds: prev.savedIds.filter((id) => id !== reelId),
      }));
      setSessionQueueIds((prev) => prev.filter((id) => id !== reelId));
      showToast('تم حذف الفيديو');
    },
    [state.userReels, showToast]
  );

  const handleResetWatched = useCallback(() => {
    const freshBase = buildUnseenFeed([...state.userReels, ...CURATED_REELS], []);
    const { reels, nextIndex } = generateInfiniteBatch(0, BATCH_SIZE);
    genCursorRef.current = nextIndex;
    setSessionGenerated(reels);
    setState((prev) => ({
      ...prev,
      watchedIds: [],
      watchHistory: [],
      nextGenIndex: nextIndex,
      archivedGeneratedReels: [],
    }));
    setSessionQueueIds([
      ...freshBase.map((r) => r.id),
      ...reels.map((r) => r.id),
    ]);
    setActiveIndex(0);
    setActiveTab('feed');
    showToast('تم تصفير سجل المشاهدة وإتاحة جميع الريلز مجدداً');
  }, [state.userReels, showToast]);

  // Open deep-linked reel, chat room, or family game room from shared URL if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedChat = params.get('chat');
    if (sharedChat) {
      setTimeout(() => {
        chat.joinRoomByCode(sharedChat.toUpperCase());
      }, 600);
      setActiveTab('chat');
      return;
    }
    const sharedRoom = params.get('room');
    if (sharedRoom) {
      setInviteRoomCode(sharedRoom.toUpperCase());
      setActiveTab('family');
      return;
    }
    const sharedId = params.get('reel');
    if (sharedId) {
      const found = allReels.find((r) => r.id === sharedId);
      if (found) setReplayReel(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch back to Feed tab cleanly: filter out newly watched items so NO watched video ever repeats!
  const handleSelectTab = (tab: ActiveTab) => {
    setReplayReel(null);
    if (tab === 'feed' && activeTab !== 'feed') {
      const watchedNow = new Set(state.watchedIds);
      const unseenBase = buildUnseenFeed([...state.userReels, ...CURATED_REELS], state.watchedIds).map(
        (r) => r.id
      );
      const unseenGen = sessionGenerated
        .map((r) => r.id)
        .filter((id) => !watchedNow.has(id));

      let nextIds = Array.from(new Set([...unseenBase, ...unseenGen]));
      if (nextIds.length < BATCH_SIZE) {
        const { reels, nextIndex } = generateInfiniteBatch(genCursorRef.current, BATCH_SIZE);
        genCursorRef.current = nextIndex;
        setSessionGenerated((prev) => [...prev, ...reels]);
        setState((prev) => ({
          ...prev,
          nextGenIndex: Math.max(prev.nextGenIndex, nextIndex),
        }));
        nextIds = Array.from(new Set([...nextIds, ...reels.map((r) => r.id)]));
      }

      setSessionQueueIds(nextIds);
      setActiveIndex(0);
      requestAnimationFrame(() => {
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
      });
    }
    setActiveTab(tab);
  };

  const sidebarNavItems: { id: ActiveTab; label: string; icon: typeof Clapperboard; badge?: number }[] = [
    { id: 'feed', label: 'ريلز', icon: Clapperboard },
    { id: 'search', label: 'بحث', icon: Search },
    { id: 'chat', label: 'الرسائل', icon: MessageCircle, badge: chat.unreadCount },
    { id: 'family', label: 'العب مع عائلتك', icon: Gamepad2 },
    { id: 'add', label: 'إضافة', icon: PlusSquare },
    { id: 'library', label: 'حسابي', icon: User },
  ];

  const navItems: { id: ActiveTab; label: string; shortLabel: string; icon: typeof Clapperboard }[] = [
    { id: 'feed', label: 'ريلز', shortLabel: 'ريلز', icon: Clapperboard },
    { id: 'search', label: 'بحث', shortLabel: 'بحث', icon: Search },
    { id: 'family', label: 'العب مع عائلتك', shortLabel: 'العب', icon: Gamepad2 },
    { id: 'add', label: 'إضافة', shortLabel: 'إضافة', icon: PlusSquare },
    { id: 'library', label: 'حسابي', shortLabel: 'حسابي', icon: User },
  ];

  return (
    <div className="flex h-[100dvh] w-full bg-[#09090B] text-[#FAFAFA] overflow-hidden">
      {/* Desktop Right-Side Instagram Sidebar (RTL) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-l border-[#232329] bg-[#0B0B0E] p-5 lg:flex">
        <div>
          <button
            onClick={() => handleSelectTab('feed')}
            className="flex items-center gap-3 px-2 py-1 text-right"
          >
            <img
              src="/pwa-192x192.png"
              alt="لَفَّة"
              className="h-9 w-9 rounded-xl border border-white/10"
            />
            <span className="font-display text-2xl font-extrabold tracking-tight text-white">
              لَفَّة
            </span>
          </button>

          <nav className="mt-8 space-y-1.5">
            {sidebarNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id && !replayReel;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex min-h-[46px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-[#18181D] text-white'
                      : 'text-[#A1A1AA] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3.5">
                    <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-[#FF2E5B]' : ''}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="font-mono-num flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF2E5B] px-1.5 text-[11px] font-bold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Quiet Infinite Mode & Points Balance */}
          <div className="mt-8 border-t border-[#232329] pt-5 px-2 text-xs text-[#A1A1AA] space-y-2">
            <div className="flex items-center justify-between text-white">
              <span className="flex items-center gap-1.5 font-semibold">
                <Coins className="h-4 w-4 text-[#FACC15]" />
                <span>نقاطي</span>
              </span>
              <span className="font-mono-num text-sm font-extrabold text-[#FACC15]">
                {state.points}
              </span>
            </div>
            <p className="leading-relaxed">
              تمت مشاهدة{' '}
              <span className="font-mono-num font-bold text-[#FAFAFA]">{watchedSet.size}</span>{' '}
              ريلز · خلاصة لا نهائية.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton variant="sidebar" />
          <PWAInstallButton variant="share" />
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* FEED VIEW */}
        {activeTab === 'feed' && !replayReel && (
          <div className="relative flex h-full w-full items-center justify-center bg-[#09090B]">
            {/* Mobile Compact Floating Top Bar */}
            <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-14 items-center justify-between px-4 pt-safe lg:hidden">
              <div className="pointer-events-auto flex items-center gap-2">
                <span className="font-display text-xl font-extrabold text-white drop-shadow">
                  لَفَّة
                </span>
                <button
                  onClick={() => handleSelectTab('family')}
                  className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-bold text-[#FACC15] backdrop-blur-md transition active:scale-95 font-mono-num"
                  aria-label="العب مع عائلتك وافتح أجزاء اللعبة"
                >
                  <Coins className="h-3.5 w-3.5" />
                  {state.points}
                </button>
              </div>
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  onClick={() => handleSelectTab('chat')}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition active:scale-90"
                  aria-label="الرسائل والدردشة"
                >
                  <Send className="h-[18px] w-[18px] -rotate-12" />
                  {chat.unreadCount > 0 && (
                    <span className="font-mono-num absolute -left-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF2E5B] px-1 text-[10px] font-bold text-white">
                      {chat.unreadCount > 9 ? '9+' : chat.unreadCount}
                    </span>
                  )}
                </button>
                <PWAInstallButton variant="compact" />
              </div>
            </header>

            <div className="relative flex h-full w-full items-center justify-center lg:py-4">
              {/* Infinite Snap-Scrolling Vertical 9:16 Stage */}
              <div
                ref={scrollerRef}
                onScroll={handleFeedScroll}
                className="reels-scroller h-full w-full overflow-y-scroll lg:h-[calc(100dvh-2rem)] lg:w-auto lg:aspect-[9/16] lg:max-w-[460px] lg:rounded-2xl lg:border lg:border-[#232329] lg:shadow-2xl"
              >
                {feedReels.map((reel, idx) => (
                  <div key={reel.id} className="reel-snap-item h-full w-full">
                    <ReelCard
                      reel={reel}
                      isActive={idx === activeIndex}
                      isLiked={likedSet.has(reel.id)}
                      isSaved={savedSet.has(reel.id)}
                      isFollowed={followedSet.has(reel.creatorHandle)}
                      commentCount={getTotalCommentCount(reel)}
                      muted={state.muted}
                      speed={state.playbackSpeed}
                      autoScroll={state.autoScroll}
                      onToggleLike={handleToggleLike}
                      onToggleSave={handleToggleSave}
                      onToggleFollow={handleToggleFollow}
                      onOpenComments={setCommentsReel}
                      onShare={handleShare}
                      onToggleMute={() => setState((p) => ({ ...p, muted: !p.muted }))}
                      onCycleSpeed={() =>
                        setState((p) => {
                          const next = SPEEDS[(SPEEDS.indexOf(p.playbackSpeed) + 1) % SPEEDS.length];
                          return { ...p, playbackSpeed: next };
                        })
                      }
                      onHideReel={handleHideReel}
                      onEarnPoints={handleEarnPoints}
                      onAutoNext={() => {
                        if (idx + 1 >= feedReels.length - 3) appendMoreInfiniteReels();
                        scrollToIndex(idx + 1);
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Desktop Prev / Next Controls beside the 9:16 Stage */}
              <div className="mr-5 hidden flex-col items-center gap-3 lg:flex">
                <button
                  onClick={() => scrollToIndex(activeIndex - 1)}
                  disabled={activeIndex <= 0}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#232329] bg-[#121215] text-white transition hover:bg-[#1E1E24] disabled:opacity-35"
                  aria-label="الريلز السابق"
                >
                  <ChevronUp className="h-5 w-5" />
                </button>
                <span className="font-mono-num text-xs text-[#A1A1AA]">
                  #{activeIndex + 1} · ∞
                </span>
                <button
                  onClick={() => scrollToIndex(activeIndex + 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#232329] bg-[#121215] text-white transition hover:bg-[#1E1E24]"
                  aria-label="الريلز التالي"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SEARCH VIEW */}
        {activeTab === 'search' && !replayReel && (
          <div className="h-full overflow-y-auto">
            <SearchView
              allReels={allReels}
              watchedIds={watchedSet}
              onSelectReel={(reel) => setReplayReel(reel)}
            />
          </div>
        )}

        {/* CHAT / INSTAGRAM DM VIEW */}
        {activeTab === 'chat' && !replayReel && (
          <ChatView
            userId={chat.userId}
            userName={chat.userName}
            connected={chat.connected}
            rooms={chat.rooms}
            activeRoomId={chat.activeRoomId}
            messagesByRoom={chat.messagesByRoom}
            allReels={allReels}
            leaderboard={leaderboard}
            currentUid={authUser?.uid}
            isSignedIn={Boolean(authUser)}
            onSelectRoom={chat.setActiveRoomId}
            onCreateRoom={chat.createPrivateRoom}
            onJoinByCode={chat.joinRoomByCode}
            onOpenDirectChat={chat.openDirectChat}
            onSendMessage={chat.sendMessage}
            onToggleReaction={chat.toggleReaction}
            onUpdateGuestName={chat.updateGuestName}
            onOpenSharedReel={handleOpenSharedReel}
            onSignIn={handleSignIn}
            onNotify={showToast}
          />
        )}

        {/* FAMILY PARTY GAME VIEW */}
        {activeTab === 'family' && !replayReel && (
          <div className="h-full overflow-y-auto">
            <FamilyGameView
              points={state.points}
              watchedCount={watchedSet.size}
              unlockedZones={state.unlockedZones}
              familyPlayers={state.familyPlayers}
              muted={state.muted}
              initialRoomCode={inviteRoomCode}
              onUnlockZone={handleUnlockZone}
              onUpdateFamilyPlayers={handleUpdateFamilyPlayers}
              onEarnPoints={handleEarnPoints}
              onNotify={showToast}
              onGoToFeed={() => handleSelectTab('feed')}
              isSignedIn={Boolean(authUser)}
              currentUid={authUser?.uid}
              leaderboard={leaderboard}
              onRefreshLeaderboard={handleRefreshLeaderboard}
              onSignIn={handleSignIn}
            />
          </div>
        )}

        {/* ADD VIEW */}
        {activeTab === 'add' && !replayReel && (
          <div className="h-full overflow-y-auto">
            <AddReelView
              onAddReel={handleAddReel}
              points={state.points}
              onSpendPoints={handleSpendPoints}
            />
          </div>
        )}

        {/* LIBRARY VIEW */}
        {activeTab === 'library' && !replayReel && (
          <div className="h-full overflow-y-auto">
            <LibraryView
              allReels={allReels}
              savedIds={savedSet}
              likedIds={likedSet}
              watchedIds={watchedSet}
              watchOrderIds={state.watchHistory.map((w) => w.reelId)}
              autoScroll={state.autoScroll}
              onToggleAutoScroll={() => setState((p) => ({ ...p, autoScroll: !p.autoScroll }))}
              onResetWatched={handleResetWatched}
              onSelectReel={(reel) => setReplayReel(reel)}
              onDeleteUpload={handleDeleteUpload}
              onPreviewWinter={() => setWinterPreview((v) => v + 1)}
              points={state.points}
              authUser={authUser}
              authBusy={authBusy}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          </div>
        )}

        {/* SEARCH / LIBRARY REPLAY VIEWER */}
        {replayReel && (
          <div className="relative flex h-full w-full items-center justify-center bg-[#09090B] lg:py-4">
            <button
              onClick={() => setReplayReel(null)}
              className="absolute right-4 top-4 z-50 flex min-h-[40px] items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-black/75 pt-safe"
            >
              <ArrowRight className="h-4 w-4" />
              <span>رجوع</span>
            </button>

            <div className="h-full w-full lg:h-[calc(100dvh-2rem)] lg:w-auto lg:aspect-[9/16] lg:max-w-[460px] lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[#232329] lg:shadow-2xl">
              <ReelCard
                reel={replayReel}
                isActive={true}
                isSearchReplay={watchedSet.has(replayReel.id)}
                isLiked={likedSet.has(replayReel.id)}
                isSaved={savedSet.has(replayReel.id)}
                isFollowed={followedSet.has(replayReel.creatorHandle)}
                commentCount={getTotalCommentCount(replayReel)}
                muted={state.muted}
                speed={state.playbackSpeed}
                autoScroll={false}
                onToggleLike={handleToggleLike}
                onToggleSave={handleToggleSave}
                onToggleFollow={handleToggleFollow}
                onOpenComments={setCommentsReel}
                onShare={handleShare}
                onToggleMute={() => setState((p) => ({ ...p, muted: !p.muted }))}
                onCycleSpeed={() =>
                  setState((p) => {
                    const next = SPEEDS[(SPEEDS.indexOf(p.playbackSpeed) + 1) % SPEEDS.length];
                    return { ...p, playbackSpeed: next };
                  })
                }
                onHideReel={handleHideReel}
                onEarnPoints={handleEarnPoints}
              />
            </div>
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t border-[#232329] bg-[#09090B]/92 backdrop-blur-md pb-safe lg:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id && !replayReel;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition ${
                active ? 'text-[#FF2E5B]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className={`h-[21px] w-[21px] ${active ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[10.5px] font-semibold tracking-tight whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Comments Drawer / Bottom Sheet */}
      {commentsReel && (
        <CommentsSheet
          reel={commentsReel}
          comments={getCommentsFor(commentsReel)}
          likedCommentIds={likedCommentIds}
          onClose={() => setCommentsReel(null)}
          onAddComment={(text, replyTo) => handleAddComment(commentsReel, text, replyTo)}
          onToggleCommentLike={(cid) => handleToggleCommentLike(commentsReel.id, cid)}
          onDeleteComment={(cid) => handleDeleteComment(commentsReel.id, cid)}
        />
      )}

      {/* Instagram Send Reel Share Sheet */}
      {shareReel && (
        <ShareReelSheet
          reel={shareReel}
          rooms={chat.rooms}
          leaderboard={leaderboard}
          currentUid={authUser?.uid}
          onClose={() => setShareReel(null)}
          onSendToRoom={(roomId, note, preview) => {
            chat.sendMessage(roomId, note, preview);
            showToast('تم إرسال الريلز في الدردشة');
          }}
          onSendToUser={(peerUid, peerName, note, preview) => {
            const dmId = chat.openDirectChat(peerUid, peerName);
            chat.sendMessage(dmId, note, preview);
            showToast(`تم إرسال الريلز إلى ${peerName}`);
          }}
          onCopyLink={handleCopyReelLink}
          onNativeShare={handleNativeShare}
          onGoToChat={(roomId) => {
            chat.setActiveRoomId(roomId);
            setReplayReel(null);
            setActiveTab('chat');
          }}
        />
      )}

      {/* Non-intrusive Offline Indicator */}
      {!isOnline && (
        <div className="fixed left-4 top-16 z-[60] inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#09090B] shadow-lg lg:top-4">
          <WifiOff className="h-3.5 w-3.5" />
          <span>وضع عدم الاتصال</span>
        </div>
      )}

      {/* Subtle Toast */}
      {toast && (
        <div className="animate-toast-in pointer-events-none fixed bottom-20 left-1/2 z-[75] rounded-xl border border-white/15 bg-[#18181D]/95 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md lg:bottom-6">
          {toast}
        </div>
      )}

      {/* 10-Second Idle Frost & Bottom Rope Climbers Animation */}
      <IdleWinterOverlay previewTrigger={winterPreview} muted={state.muted} />
    </div>
  );
}
