import React, { useState } from 'react';
import {
  Bookmark,
  Coins,
  History,
  Heart,
  LogIn,
  LogOut,
  RotateCcw,
  Snowflake,
  Trash2,
  Upload,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { ReelItem } from '../types/reel';
import { PWAInstallButton } from './PWAInstallButton';
import { ReelThumb } from './ReelThumb';

type LibrarySection = 'saved' | 'liked' | 'history' | 'uploads';

interface LibraryViewProps {
  allReels: ReelItem[];
  savedIds: Set<string>;
  likedIds: Set<string>;
  watchedIds: Set<string>;
  watchOrderIds: string[];
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  onResetWatched: () => void;
  onSelectReel: (reel: ReelItem) => void;
  onDeleteUpload: (reelId: string) => void;
  onPreviewWinter: () => void;
  points: number;
  authUser: FirebaseUser | null;
  authBusy?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  allReels,
  savedIds,
  likedIds,
  watchedIds,
  watchOrderIds,
  autoScroll,
  onToggleAutoScroll,
  onResetWatched,
  onSelectReel,
  onDeleteUpload,
  onPreviewWinter,
  points,
  authUser,
  authBusy = false,
  onSignIn,
  onSignOut,
}) => {
  const [section, setSection] = useState<LibrarySection>('saved');
  const [confirmReset, setConfirmReset] = useState(false);

  const byId = new Map(allReels.map((r) => [r.id, r]));
  const savedList = allReels.filter((r) => savedIds.has(r.id));
  const likedList = allReels.filter((r) => likedIds.has(r.id));
  const uploadsList = allReels.filter((r) => r.isUserUploaded);
  const historyList = watchOrderIds
    .map((id) => byId.get(id))
    .filter((r): r is ReelItem => Boolean(r));

  const currentList =
    section === 'saved'
      ? savedList
      : section === 'liked'
      ? likedList
      : section === 'history'
      ? historyList
      : uploadsList;

  const sectionCountLabel = 'لا نهائي';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6 lg:pb-12 lg:pt-8">
      {/* Header & Summary */}
      <div className="flex flex-col gap-5 border-b border-[#232329] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {authUser?.photoURL ? (
            <img
              src={authUser.photoURL}
              alt={authUser.displayName || 'حسابك'}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-2xl border border-white/15 object-cover"
            />
          ) : (
            <img
              src="/pwa-192x192.png"
              alt="لَفَّة"
              className="h-16 w-16 rounded-2xl border border-white/10 object-cover"
            />
          )}
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              {authUser ? authUser.displayName || 'حسابي' : 'حسابي ومكتبتي'}
            </h1>
            {authUser?.email && (
              <p className="text-xs text-[#71717A]" dir="ltr">{authUser.email}</p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1 font-bold text-[#FACC15]">
                <Coins className="h-3.5 w-3.5" />
                <span className="font-mono-num">{points}</span> نقطة
              </span>
              <span aria-hidden="true">·</span>
              <span>
                شاهدت <span className="font-mono-num font-semibold text-white">{watchedIds.size}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                الخلاصة <span className="font-semibold text-white">{sectionCountLabel}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                المحفوظات <span className="font-mono-num font-semibold text-white">{savedIds.size}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[260px]">
          {authUser ? (
            <button
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#232329] bg-[#121215] px-4 text-xs font-bold text-[#A1A1AA] transition hover:border-white/25 hover:text-white disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          ) : (
            <button
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-white px-4 text-xs font-extrabold text-[#09090B] transition hover:bg-white/90 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              <span>{authBusy ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول بحساب جوجل'}</span>
            </button>
          )}
          <PWAInstallButton variant="card" />
          <PWAInstallButton variant="share" />
        </div>
      </div>

      {/* Preferences Row */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <button
          onClick={onToggleAutoScroll}
          className="flex min-h-[56px] items-center justify-between rounded-xl border border-[#232329] bg-[#121215] px-4 py-3 text-right transition hover:border-white/25"
        >
          <div>
            <p className="text-sm font-semibold text-white">التمرير التلقائي</p>
            <p className="text-xs text-[#A1A1AA]">ينتقل للريلز التالي بعد انتهاء المقطع</p>
          </div>
          <span
            className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${
              autoScroll ? 'bg-[#FF2E5B]' : 'bg-[#27272E]'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                autoScroll ? '-translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        <button
          onClick={onPreviewWinter}
          className="flex min-h-[56px] items-center justify-between rounded-xl border border-[#232329] bg-[#121215] px-4 py-3 text-right transition hover:border-[#38BDF8]/50"
        >
          <div>
            <p className="text-sm font-semibold text-white">حركة الخمول الشتوية</p>
            <p className="text-xs text-[#A1A1AA]">تظهر تلقائياً بعد 10 ثوانٍ · اضغط للتجربة</p>
          </div>
          <Snowflake className="h-5 w-5 shrink-0 text-[#7DD3FC]" />
        </button>

        <div className="flex min-h-[56px] items-center justify-between rounded-xl border border-[#232329] bg-[#121215] px-4 py-3">
          {confirmReset ? (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">إعادة إظهار الكل؟</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    onResetWatched();
                    setConfirmReset(false);
                  }}
                  className="min-h-[34px] rounded-lg bg-[#FF2E5B] px-3 text-xs font-bold text-white"
                >
                  تأكيد
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[34px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-white"
                >
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="flex w-full items-center justify-between text-right"
            >
              <div>
                <p className="text-sm font-semibold text-white">إعادة ضبط المشاهدة</p>
                <p className="text-xs text-[#A1A1AA]">تصفير السجل لإتاحة الريلز من جديد</p>
              </div>
              <RotateCcw className="h-5 w-5 shrink-0 text-[#A1A1AA]" />
            </button>
          )}
        </div>
      </div>

      {/* Section Tabs */}
      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto border-b border-[#232329] pb-3 no-scrollbar">
        <button
          onClick={() => setSection('saved')}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition whitespace-nowrap ${
            section === 'saved' ? 'bg-[#FAFAFA] text-[#09090B]' : 'bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          المحفوظات ({savedList.length})
        </button>
        <button
          onClick={() => setSection('liked')}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition whitespace-nowrap ${
            section === 'liked' ? 'bg-[#FAFAFA] text-[#09090B]' : 'bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Heart className="h-3.5 w-3.5" />
          الإعجابات ({likedList.length})
        </button>
        <button
          onClick={() => setSection('history')}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition whitespace-nowrap ${
            section === 'history' ? 'bg-[#FAFAFA] text-[#09090B]' : 'bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          سجل المشاهدة ({historyList.length})
        </button>
        <button
          onClick={() => setSection('uploads')}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition whitespace-nowrap ${
            section === 'uploads' ? 'bg-[#FAFAFA] text-[#09090B]' : 'bg-[#121215] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          مرفوعاتي ({uploadsList.length})
        </button>
      </div>

      {/* Grid */}
      {currentList.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-[#232329] bg-[#121215] px-6 py-14 text-center">
          <p className="font-display text-base font-bold text-white">هذا القسم فارغ حالياً</p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {section === 'saved' && 'اضغط أيقونة الحفظ على أي ريلز للرجوع إليه هنا.'}
            {section === 'liked' && 'انقر مرتين على أي ريلز لإضافته إلى إعجاباتك.'}
            {section === 'history' && 'الريلز التي تشاهدها لن تتكرر بالخلاصة وتجدها محفوظة هنا.'}
            {section === 'uploads' && 'أضف أول فيديو لك من تبويب إضافة.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {currentList.map((reel) => (
            <div key={reel.id} className="relative">
              <ReelThumb
                reel={reel}
                watched={watchedIds.has(reel.id)}
                onClick={() => onSelectReel(reel)}
              />
              {section === 'uploads' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteUpload(reel.id);
                  }}
                  className="absolute bottom-2.5 left-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-lg bg-black/70 text-[#FF5D80] backdrop-blur-sm transition hover:bg-[#FF2E5B] hover:text-white"
                  aria-label="حذف الفيديو"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
