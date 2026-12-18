import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { ReelComment } from '../types/reel';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  points: number;
  watchedCount: number;
  unlockedZones: string[];
}

export interface LeaderboardPlayer {
  uid: string;
  displayName: string;
  photoURL?: string;
  points: number;
  watchedCount: number;
}

function clampStr(val: string | null | undefined, max: number, fallback = ''): string {
  const clean = (val || '').trim();
  return (clean || fallback).slice(0, max);
}

function clampInt(val: number, max = 1_000_000): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.min(max, Math.floor(val));
}

function sanitizeZones(zones: string[]): string[] {
  const merged = Array.from(new Set(['reflex', ...zones.map((z) => z.trim().slice(0, 40)).filter(Boolean)]));
  return merged.slice(0, 10);
}

export async function loadCloudUserProfile(user: User): Promise<CloudUserProfile | null> {
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || user.uid),
      email: String(d.email || user.email || ''),
      displayName: String(d.displayName || user.displayName || 'مستخدم لَفَّة'),
      photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
      points: clampInt(Number(d.points || 0)),
      watchedCount: clampInt(Number(d.watchedCount || 0)),
      unlockedZones: Array.isArray(d.unlockedZones)
        ? sanitizeZones(d.unlockedZones.map(String))
        : ['reflex'],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudUserAndLeaderboard(
  user: User,
  data: { points: number; watchedCount: number; unlockedZones: string[] }
): Promise<void> {
  if (!user.emailVerified) return;

  const displayName = clampStr(user.displayName, 60, 'لاعب لَفَّة');
  const email = clampStr(user.email, 160, '');
  const photoURL = clampStr(user.photoURL, 500, '');
  const points = clampInt(data.points);
  const watchedCount = clampInt(data.watchedCount);
  const unlockedZones = sanitizeZones(data.unlockedZones);

  const userRef = doc(db, 'users', user.uid);
  const lbRef = doc(db, 'leaderboard', user.uid);

  try {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        displayName,
        points,
        watchedCount,
        unlockedZones,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(userRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        points,
        watchedCount,
        unlockedZones,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) updatePayload.photoURL = photoURL;
      await updateDoc(userRef, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const lbExisting = await getDoc(lbRef);
    const lbPayload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      points,
      watchedCount,
      isPublic: true,
      updatedAt: serverTimestamp(),
    };
    if (photoURL) lbPayload.photoURL = photoURL;
    if (!lbExisting.exists()) {
      await setDoc(lbRef, lbPayload);
    } else {
      await updateDoc(lbRef, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        points,
        watchedCount,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${user.uid}`);
  }
}

export async function fetchPublicLeaderboard(maxItems = 20): Promise<LeaderboardPlayer[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      limit(Math.min(50, maxItems * 2))
    );
    const snap = await getDocs(q);
    const list: LeaderboardPlayer[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        uid: String(d.uid || docSnap.id),
        displayName: String(d.displayName || 'لاعب'),
        photoURL: typeof d.photoURL === 'string' && d.photoURL ? d.photoURL : undefined,
        points: clampInt(Number(d.points || 0)),
        watchedCount: clampInt(Number(d.watchedCount || 0)),
      });
    });
    return list.sort((a, b) => b.points - a.points).slice(0, maxItems);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

export async function fetchCloudReelComments(reelId: string): Promise<ReelComment[]> {
  const safeId = reelId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 100);
  if (!safeId) return [];
  try {
    const q = query(
      collection(db, 'comments'),
      where('reelId', '==', safeId),
      where('isPublic', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    const list: ReelComment[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as Timestamp | undefined;
      const createdAt = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
      const authorId = String(d.authorId || '');
      list.push({
        id: docSnap.id,
        author: String(d.authorName || 'مستخدم'),
        handle: `@${authorId.slice(0, 6)}`,
        avatarColor: '#38BDF8',
        text: String(d.text || ''),
        createdAt,
        likes: 0,
        isMine: false,
      });
    });
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'comments');
  }
}

export async function postCloudComment(
  user: User,
  reelId: string,
  rawText: string
): Promise<string | null> {
  if (!user.emailVerified) return null;
  const safeReelId = reelId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 100);
  const text = clampStr(rawText, 300);
  if (!safeReelId || !text) return null;

  const commentId = `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const payload: Record<string, unknown> = {
    reelId: safeReelId,
    authorId: user.uid,
    authorName: clampStr(user.displayName, 60, 'مستخدم لَفَّة'),
    text,
    isPublic: true,
    createdAt: serverTimestamp(),
  };
  const photo = clampStr(user.photoURL, 500);
  if (photo) payload.authorPhoto = photo;

  try {
    await setDoc(doc(db, 'comments', commentId), payload);
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `comments/${commentId}`);
  }
}

export async function deleteCloudComment(commentId: string): Promise<void> {
  const safeId = commentId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  if (!safeId) return;
  try {
    await deleteDoc(doc(db, 'comments', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `comments/${safeId}`);
  }
}
