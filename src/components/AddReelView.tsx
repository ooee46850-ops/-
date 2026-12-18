import React, { useRef, useState } from 'react';
import { Coins, Film, Link2, Loader2, Sparkles, Upload, Wand2 } from 'lucide-react';
import type { ReelCategory, ReelItem, ReelSceneType } from '../types/reel';
import { saveVideoBlob } from '../utils/storage';

interface AddReelViewProps {
  onAddReel: (reel: ReelItem) => void;
  points: number;
  onSpendPoints: (cost: number) => void;
}

type AddMode = 'ai' | 'file' | 'url' | 'meme';

const AI_REEL_COST = 40;

const QUICK_AI_PROMPTS = [
  'ميمز عن لما تقول آخر ريلز وأنام وتطلع الشمس',
  'تحدي سباق كرات ملونة مجنون في الفضاء',
  'لعبة تفادي حواجز بسرعة خارقة مع عملات',
  'تحدي تركيز سريع للأذكياء فقط',
  'مطر هادئ بالليل مع خواطر مضحكة',
];

const CATEGORY_OPTIONS: { id: ReelCategory; label: string }[] = [
  { id: 'uploaded', label: 'مرفوعة' },
  { id: 'comedy', label: 'ضحك وفوضى' },
  { id: 'satisfying', label: 'مرضي للأعصاب' },
  { id: 'games', label: 'جري وألعاب' },
  { id: 'races', label: 'سباقات' },
  { id: 'optical', label: 'خداع بصري' },
  { id: 'challenge', label: 'تحديات' },
];

export const AddReelView: React.FC<AddReelViewProps> = ({
  onAddReel,
  points,
  onSpendPoints,
}) => {
  const [mode, setMode] = useState<AddMode>('ai');
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState<ReelCategory>('uploaded');
  const [videoUrl, setVideoUrl] = useState('');
  const [memeText, setMemeText] = useState(
    'لما تقول بنام بدري...\nوتفتح لَفَّة بس 5 دقائق\nوفجأة يأذن الفجر 💀'
  );
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleGenerateAiReel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const prompt = aiPrompt.trim();
    if (!prompt) {
      setError('اكتب فكرة الريلز اللي بدك الذكاء الاصطناعي يصنعه.');
      return;
    }
    if (points < AI_REEL_COST) {
      setError(`تحتاج ${AI_REEL_COST} نقطة على الأقل (معك حالياً ${points}). احضر ريلز أو العب لكسب النقاط!`);
      return;
    }

    try {
      setGenerating(true);
      const res = await fetch('/api/ai/generate-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(String(data?.error || 'تعذّر توليد الريلز حالياً.'));
        return;
      }

      const id = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const cat = (data.category || 'comedy') as ReelCategory;
      const catObj = CATEGORY_OPTIONS.find((c) => c.id === cat) || CATEGORY_OPTIONS[1];
      const comments = Array.isArray(data.comments)
        ? data.comments.map((c: { author: string; text: string }, idx: number) => ({
            id: `${id}_c_${idx}`,
            author: c.author,
            handle: `@user${idx + 1}`,
            avatarColor: idx % 2 === 0 ? '#38BDF8' : '#10B981',
            text: c.text,
            createdAt: Date.now() - (idx + 1) * 60_000,
            likes: 12 + idx * 7,
          }))
        : [];

      onSpendPoints(AI_REEL_COST);
      onAddReel({
        id,
        title: String(data.title || prompt.slice(0, 60)),
        caption: String(data.caption || prompt),
        creatorName: String(data.creatorName || 'مخرج لَفَّة الذكي'),
        creatorHandle: String(data.creatorHandle || '@laffa_ai'),
        creatorAvatarColor: data.palette?.[0] || '#FF2E5B',
        verified: true,
        category: cat,
        categoryLabel: catObj.label,
        tags: [...(Array.isArray(data.tags) ? data.tags : []), 'ذكاء_اصطناعي'],
        soundName: String(data.soundName || 'إيقاع لَفَّة الذكي'),
        durationSec: 15,
        sceneType: (data.sceneType || 'meme_bounce') as ReelSceneType,
        palette: (Array.isArray(data.palette) && data.palette.length === 3
          ? data.palette
          : ['#FF2E5B', '#FACC15', '#18181D']) as [string, string, string],
        memeLines: Array.isArray(data.memeLines) ? data.memeLines : undefined,
        quizPrompt: data.quizPrompt,
        initialLikes: 14,
        initialShares: 3,
        seed: Math.floor(Math.random() * 90000) + 100,
        comments,
        isUserUploaded: true,
        createdAt: Date.now(),
      });
      setAiPrompt('');
    } catch {
      setError('تعذّر الاتصال بالخادم لتوليد الريلز. تأكد من الإنترنت وحاول مجدداً.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('أضف عنواناً للريلز حتى تقدر تبحث عنه لاحقاً.');
      return;
    }

    const catObj = CATEGORY_OPTIONS.find((c) => c.id === category) || CATEGORY_OPTIONS[0];
    const tagList = tags
      .split(/[,،\s]+/)
      .map((t) => t.replace('#', '').trim())
      .filter(Boolean);

    const id = `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    try {
      setSaving(true);

      if (mode === 'file') {
        if (!file) {
          setError('اختر ملف فيديو (MP4 أو WebM أو MOV) من جهازك.');
          setSaving(false);
          return;
        }
        const blobKey = `blob_${id}`;
        await saveVideoBlob(blobKey, file);
        onAddReel({
          id,
          title: cleanTitle,
          caption: caption.trim() || 'فيديو مرفوع من جهازك.',
          creatorName: 'أنت',
          creatorHandle: '@you',
          creatorAvatarColor: '#FF2E5B',
          category,
          categoryLabel: catObj.label,
          tags: [cleanTitle, ...tagList],
          soundName: 'صوت الفيديو الأصلي',
          durationSec: 20,
          sceneType: 'video_blob',
          palette: ['#FF2E5B', '#FAFAFA', '#09090B'],
          blobKey,
          initialLikes: 1,
          initialShares: 0,
          seed: Math.floor(Math.random() * 9000),
          comments: [],
          isUserUploaded: true,
          createdAt: Date.now(),
        });
      } else if (mode === 'url') {
        const cleanedUrl = videoUrl.trim();
        if (!cleanedUrl || !/^https?:\/\//i.test(cleanedUrl)) {
          setError('أدخل رابط فيديو مباشر صحيح يبدأ بـ https://');
          setSaving(false);
          return;
        }
        onAddReel({
          id,
          title: cleanTitle,
          caption: caption.trim() || 'ريلز مضاف عبر رابط مباشر.',
          creatorName: 'أنت',
          creatorHandle: '@you',
          creatorAvatarColor: '#38BDF8',
          category,
          categoryLabel: catObj.label,
          tags: [cleanTitle, ...tagList],
          soundName: 'صوت الرابط المباشر',
          durationSec: 20,
          sceneType: 'video_url',
          palette: ['#38BDF8', '#FF2E5B', '#09090B'],
          videoUrl: cleanedUrl,
          initialLikes: 1,
          initialShares: 0,
          seed: Math.floor(Math.random() * 9000),
          comments: [],
          isUserUploaded: true,
          createdAt: Date.now(),
        });
      } else {
        const lines = memeText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) {
          setError('اكتب جملة واحدة على الأقل للريلز.');
          setSaving(false);
          return;
        }
        onAddReel({
          id,
          title: cleanTitle,
          caption: caption.trim() || lines[0],
          creatorName: 'أنت',
          creatorHandle: '@you',
          creatorAvatarColor: '#FACC15',
          category,
          categoryLabel: catObj.label,
          tags: [cleanTitle, ...tagList, 'ميمز'],
          soundName: 'إيقاع النص الحركي — أصلي',
          durationSec: 15,
          sceneType: 'meme_bounce',
          palette: ['#FF2E5B', '#FACC15', '#09090B'],
          memeLines: lines,
          initialLikes: 1,
          initialShares: 0,
          seed: Math.floor(Math.random() * 9000),
          comments: [],
          isUserUploaded: true,
          createdAt: Date.now(),
        });
      }

      setTitle('');
      setCaption('');
      setTags('');
      setVideoUrl('');
      setFile(null);
    } catch {
      setError('تعذّر حفظ الفيديو على الجهاز. تأكد من المساحة المتاحة وحاول مجدداً.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6 lg:pb-12 lg:pt-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">إضافة ريلز جديد</h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            اصنع ريلز تفاعلي بالذكاء الاصطناعي بنقاطك، أو ارفع فيديوهاتك من جهازك.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#FACC15]/25 bg-[#FACC15]/10 px-3 py-1.5 text-xs font-extrabold text-[#FACC15] font-mono-num">
          <Coins className="h-3.5 w-3.5" />
          <span>{points} نقطة</span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#232329] bg-[#121215] p-1 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setMode('ai');
            setError('');
          }}
          className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            mode === 'ai' ? 'bg-[#FF2E5B] text-white' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Wand2 className="h-4 w-4" />
          <span>ذكاء اصطناعي</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('file');
            setError('');
          }}
          className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            mode === 'file' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Upload className="h-4 w-4" />
          <span>من جهازي</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('url');
            setError('');
          }}
          className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            mode === 'url' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Link2 className="h-4 w-4" />
          <span>رابط فيديو</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('meme');
            setError('');
          }}
          className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            mode === 'meme' ? 'bg-[#FAFAFA] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>ريلز ميمز</span>
        </button>
      </div>

      {/* AI Reel Director Form (Free-tier Gemini text AI crafting playable/animated reels) */}
      {mode === 'ai' ? (
        <form onSubmit={handleGenerateAiReel} className="mt-6 space-y-4">
          <div className="rounded-2xl border border-[#FF2E5B]/30 bg-[#121215] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-white">
                مخرج لَفَّة بالذكاء الاصطناعي
              </h2>
              <span className="rounded-lg bg-[#FACC15]/15 px-2.5 py-1 text-[11px] font-bold text-[#FACC15] font-mono-num">
                {AI_REEL_COST} نقطة / ريلز
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              اكتب أي فكرة وسيتولى الذكاء الاصطناعي كتابة السيناريو واختيار الألوان والحركة التفاعلية واللعبة أو الميمز المناسبة وإضافتها فوراً لأعلى الخلاصة (نسخة تفاعلية مجانية بدون مفتاح مدفوع).
            </p>

            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              maxLength={280}
              placeholder="مثال: ريلز مضحك عن شخص يقول بنام الساعة ١٠ ويصحى يلاقي نفسه يتابع سباق كرات..."
              className="mt-4 w-full rounded-xl border border-[#27272E] bg-[#09090B] px-4 py-3 text-sm leading-relaxed text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
            />

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_AI_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setAiPrompt(chip)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-[#D4D4D8] transition hover:border-[#FF2E5B]/60 hover:text-white"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-[#FF2E5B]/35 bg-[#FF2E5B]/10 px-4 py-2.5 text-xs font-medium text-[#FF85A1]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={generating || points < AI_REEL_COST}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E5B] px-5 text-sm font-extrabold text-white transition hover:bg-[#FF4770] active:scale-[0.98] disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>الذكاء الاصطناعي يجهّز الريلز...</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>
                  {points < AI_REEL_COST
                    ? `تحتاج ${AI_REEL_COST - points} نقطة إضافية`
                    : `اصنع الريلز الآن (−${AI_REEL_COST} نقطة)`}
                </span>
              </>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {mode === 'file' && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#34343E] bg-[#121215] px-6 py-10 text-center transition hover:border-[#FF2E5B]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FF2E5B]/15 text-[#FF2E5B]">
                  <Film className="h-6 w-6" />
                </div>
                {file ? (
                  <>
                    <p className="text-sm font-bold text-white break-all">{file.name}</p>
                    <p className="font-mono-num text-xs text-[#A1A1AA]">
                      {(file.size / (1024 * 1024)).toFixed(1)} MB · اضغط للتغيير
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-white">اختر فيديو عمودي من هاتفك أو حاسوبك</p>
                    <p className="text-xs text-[#A1A1AA]">يُحفظ محلياً داخل التطبيق للعمل حتى بدون إنترنت</p>
                  </>
                )}
              </button>
            </div>
          )}

          {mode === 'url' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">رابط الفيديو المباشر</label>
              <input
                type="url"
                dir="ltr"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://example.com/reel.mp4"
                className="min-h-[46px] w-full rounded-xl border border-[#232329] bg-[#121215] px-4 text-left text-sm text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
              />
            </div>
          )}

          {mode === 'meme' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">
                جمل الميمز (كل سطر يظهر بحركة مرتدة)
              </label>
              <textarea
                rows={4}
                value={memeText}
                onChange={(e) => setMemeText(e.target.value)}
                className="w-full rounded-xl border border-[#232329] bg-[#121215] px-4 py-3 text-sm leading-relaxed text-white outline-none transition focus:border-[#FF2E5B]"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">العنوان (مطلوب للبحث)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: سباق القطة ضد السلحفاة"
              maxLength={80}
              className="min-h-[46px] w-full rounded-xl border border-[#232329] bg-[#121215] px-4 text-sm text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">التصنيف</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReelCategory)}
                className="min-h-[46px] w-full rounded-xl border border-[#232329] bg-[#121215] px-3.5 text-sm text-white outline-none transition focus:border-[#FF2E5B]"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">كلمات مفتاحية</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="ضحك، سباق، تحدي"
                className="min-h-[46px] w-full rounded-xl border border-[#232329] bg-[#121215] px-4 text-sm text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#E4E4E7]">وصف اختياري</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="جملة قصيرة تظهر أسفل الفيديو..."
              maxLength={180}
              className="min-h-[46px] w-full rounded-xl border border-[#232329] bg-[#121215] px-4 text-sm text-white placeholder-[#71717A] outline-none transition focus:border-[#FF2E5B]"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-[#FF2E5B]/35 bg-[#FF2E5B]/10 px-4 py-2.5 text-xs font-medium text-[#FF85A1]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] w-full rounded-xl bg-[#FF2E5B] px-5 text-sm font-bold text-white transition hover:bg-[#FF4770] active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'جارٍ الحفظ...' : 'نشر وإضافة للخلاصة'}
          </button>
        </form>
      )}
    </div>
  );
};
