import type { AppStorageState, ReelItem } from '../types/reel';

const STORAGE_KEY = 'laffa_reels_state_v1';
const DB_NAME = 'laffa_videos_db';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export const DEFAULT_STATE: AppStorageState = {
  watchedIds: [],
  watchHistory: [],
  likedIds: [],
  savedIds: [],
  followedHandles: [],
  commentsByReel: {},
  userReels: [],
  autoScroll: false,
  muted: true,
  playbackSpeed: 1,
  nextGenIndex: 0,
  archivedGeneratedReels: [],
  points: 20,
  totalGamesPlayed: 0,
  unlockedZones: ['reflex'],
  rewardedReelIds: [],
  familyPlayers: ['أنا', 'ماما', 'بابا', 'أختي'],
};

export function loadAppState(): AppStorageState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<AppStorageState>;
    const uniqueWatched = Array.from(new Set(Array.isArray(parsed.watchedIds) ? parsed.watchedIds : []));
    return {
      watchedIds: uniqueWatched,
      watchHistory: Array.isArray(parsed.watchHistory) ? parsed.watchHistory.slice(0, 200) : [],
      likedIds: Array.from(new Set(Array.isArray(parsed.likedIds) ? parsed.likedIds : [])),
      savedIds: Array.from(new Set(Array.isArray(parsed.savedIds) ? parsed.savedIds : [])),
      followedHandles: Array.from(
        new Set(Array.isArray(parsed.followedHandles) ? parsed.followedHandles : [])
      ),
      commentsByReel:
        parsed.commentsByReel && typeof parsed.commentsByReel === 'object'
          ? parsed.commentsByReel
          : {},
      userReels: Array.isArray(parsed.userReels) ? parsed.userReels : [],
      autoScroll: Boolean(parsed.autoScroll),
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : true,
      playbackSpeed:
        typeof parsed.playbackSpeed === 'number' && [1, 1.5, 2].includes(parsed.playbackSpeed)
          ? parsed.playbackSpeed
          : 1,
      nextGenIndex:
        typeof parsed.nextGenIndex === 'number' && parsed.nextGenIndex >= 0
          ? Math.floor(parsed.nextGenIndex)
          : 0,
      archivedGeneratedReels: Array.isArray(parsed.archivedGeneratedReels)
        ? parsed.archivedGeneratedReels.slice(0, 300)
        : [],
      points:
        typeof parsed.points === 'number' && Number.isFinite(parsed.points) && parsed.points >= 0
          ? Math.floor(parsed.points)
          : 20,
      totalGamesPlayed:
        typeof parsed.totalGamesPlayed === 'number' && parsed.totalGamesPlayed >= 0
          ? Math.floor(parsed.totalGamesPlayed)
          : 0,
      unlockedZones: Array.from(
        new Set(['reflex', ...(Array.isArray(parsed.unlockedZones) ? parsed.unlockedZones : [])])
      ),
      rewardedReelIds: Array.from(
        new Set(Array.isArray(parsed.rewardedReelIds) ? parsed.rewardedReelIds : [])
      ).slice(0, 500),
      familyPlayers:
        Array.isArray(parsed.familyPlayers) && parsed.familyPlayers.length >= 2
          ? parsed.familyPlayers.slice(0, 4).map((n) => String(n).trim() || 'لاعب')
          : ['أنا', 'ماما', 'بابا', 'أختي'],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveAppState(state: AppStorageState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota fallback: ignore silently
  }
}

/**
 * Guarantees strictly unique IDs and excludes every previously watched reel.
 */
export function buildUnseenFeed(allReels: ReelItem[], watchedIds: string[]): ReelItem[] {
  const watchedSet = new Set(watchedIds);
  const seenInFeed = new Set<string>();
  const unseen: ReelItem[] = [];

  for (const reel of allReels) {
    if (watchedSet.has(reel.id)) continue;
    if (seenInFeed.has(reel.id)) continue;
    seenInFeed.add(reel.id);
    unseen.push(reel);
  }
  return unseen;
}

// IndexedDB helpers for user-uploaded videos
function openVideoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVideoBlob(key: string, blob: Blob): Promise<void> {
  const db = await openVideoDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadVideoBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openVideoDB();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function deleteVideoBlob(key: string): Promise<void> {
  try {
    const db = await openVideoDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
