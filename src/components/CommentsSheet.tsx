import React, { useMemo, useRef, useState } from 'react';
import { Heart, Send, Trash2, X } from 'lucide-react';
import type { ReelComment, ReelItem } from '../types/reel';
import { formatCount, formatRelativeArabic } from '../utils/arabicSearch';

interface CommentsSheetProps {
  reel: ReelItem;
  comments: ReelComment[];
  likedCommentIds: string[];
  onClose: () => void;
  onAddComment: (text: string, replyTo?: { commentId: string; handle: string }) => void;
  onToggleCommentLike: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
}

const INSTAGRAM_EMOJIS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];

export const CommentsSheet: React.FC<CommentsSheetProps> = ({
  reel,
  comments,
  likedCommentIds,
  onClose,
  onAddComment,
  onToggleCommentLike,
  onDeleteComment,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<{ commentId: string; handle: string } | null>(
    null
  );
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  const likedSet = useMemo(() => new Set(likedCommentIds), [likedCommentIds]);

  const totalCount = useMemo(() => {
    let total = 0;
    for (const c of comments) {
      total += 1 + (c.replies?.length || 0);
    }
    return total;
  }, [comments]);

  const handleStartReply = (commentId: string, handle: string) => {
    const normalizedHandle = handle.startsWith('@') ? handle : `@${handle}`;
    setReplyTarget({ commentId, handle: normalizedHandle });
    setDraft(`${normalizedHandle} `);
    setExpandedThreads((prev) => ({ ...prev, [commentId]: true }));
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAddComment(cleaned, replyTarget || undefined);
    if (replyTarget) {
      setExpandedThreads((prev) => ({ ...prev, [replyTarget.commentId]: true }));
    }
    setDraft('');
    setReplyTarget(null);
  };

  const toggleThread = (commentId: string) => {
    setExpandedThreads((prev) => ({ ...prev, [commentId]: !prev[commentId] }));
  };

  const renderCommentRow = (
    c: ReelComment,
    options: { isReply?: boolean; parentId?: string } = {}
  ) => {
    const { isReply = false, parentId } = options;
    const isLiked = isReply ? likedSet.has(c.id) : Boolean(c.likedByMe || likedSet.has(c.id));
    const displayLikes = isReply ? c.likes + (isLiked ? 1 : 0) : c.likes;
    const isCreator = c.handle === reel.creatorHandle;

    return (
      <div
        key={c.id}
        className={`flex items-start gap-3 ${isReply ? 'mt-3' : ''}`}
      >
        {/* Avatar */}
        <div
          className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${
            isReply ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-xs'
          } ${isCreator ? 'ring-2 ring-[#FF2E5B]/80 ring-offset-1 ring-offset-[#1C1C1E]' : ''}`}
          style={{ backgroundColor: c.avatarColor }}
        >
          {c.author.slice(0, 1)}
        </div>

        {/* Body */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
            <span className="font-bold text-white" dir="ltr">
              {c.handle.replace(/^@/, '')}
            </span>
            {isCreator && (
              <span className="rounded bg-white/10 px-1.5 py-[1px] text-[10px] font-medium text-white/80">
                صاحب المقطع
              </span>
            )}
            <span className="text-[11px] text-[#8E8E93]">
              {formatRelativeArabic(c.createdAt)}
            </span>
          </div>

          <p className="mt-0.5 text-[13.5px] leading-[1.45] text-[#F2F2F7] break-words">
            {c.text}
          </p>

          <div className="mt-1.5 flex items-center gap-4 text-[11.5px] font-semibold text-[#8E8E93]">
            <button
              type="button"
              onClick={() => handleStartReply(parentId || c.id, c.handle)}
              className="transition hover:text-white"
            >
              رد
            </button>
            {c.isMine && (
              <button
                type="button"
                onClick={() => onDeleteComment(c.id)}
                className="inline-flex items-center gap-1 text-[#8E8E93] transition hover:text-[#FF5D80]"
                aria-label="حذف التعليق"
              >
                <Trash2 className="h-3 w-3" />
                <span>حذف</span>
              </button>
            )}
          </div>
        </div>

        {/* Left Heart & Count (Instagram Style) */}
        <button
          type="button"
          onClick={() => onToggleCommentLike(c.id)}
          className="flex min-w-[32px] shrink-0 flex-col items-center justify-start gap-0.5 pt-1 text-[#8E8E93] transition active:scale-90"
          aria-label="إعجاب بالتعليق"
        >
          <Heart
            className={`h-[14px] w-[14px] transition ${
              isLiked ? 'scale-110 fill-[#FF2E5B] text-[#FF2E5B]' : 'stroke-[1.9] text-[#8E8E93]'
            }`}
          />
          {displayLikes > 0 && (
            <span className="font-mono-num text-[10.5px]">{formatCount(displayLikes)}</span>
          )}
        </button>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/55 backdrop-blur-[1px] lg:items-center lg:p-6"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex h-[74dvh] max-h-[680px] w-full max-w-lg flex-col rounded-t-[26px] border-t border-white/10 bg-[#1C1C1E] text-white shadow-2xl lg:h-[600px] lg:rounded-2xl lg:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-white/30" />

        {/* Centered Instagram Header */}
        <div className="relative flex items-center justify-center border-b border-white/10 px-5 py-3">
          <h3 className="text-[15px] font-bold text-white">
            التعليقات
            {totalCount > 0 && (
              <span className="font-mono-num mr-1.5 text-xs font-medium text-[#8E8E93]">
                {formatCount(totalCount)}
              </span>
            )}
          </h3>
          <button
            onClick={onClose}
            className="absolute left-3 flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E93] transition hover:bg-white/10 hover:text-white"
            aria-label="إغلاق التعليقات"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {comments.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <p className="text-base font-bold text-white">لا توجد تعليقات بعد</p>
              <p className="mt-1 text-xs text-[#8E8E93]">ابدأ المحادثة وشارك رأيك</p>
            </div>
          ) : (
            comments.map((c) => {
              const replies = c.replies || [];
              const expanded = Boolean(expandedThreads[c.id]);

              return (
                <div key={c.id}>
                  {renderCommentRow(c)}

                  {/* Nested Replies Section */}
                  {replies.length > 0 && (
                    <div className="mr-12 mt-2">
                      {expanded ? (
                        <>
                          {replies.map((r) => renderCommentRow(r, { isReply: true, parentId: c.id }))}
                          <button
                            type="button"
                            onClick={() => toggleThread(c.id)}
                            className="mt-2.5 flex items-center gap-2 text-[11.5px] font-semibold text-[#8E8E93] transition hover:text-white"
                          >
                            <span className="h-px w-6 bg-white/25" />
                            <span>إخفاء الردود</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleThread(c.id)}
                          className="flex items-center gap-2 text-[11.5px] font-semibold text-[#8E8E93] transition hover:text-white"
                        >
                          <span className="h-px w-6 bg-white/25" />
                          <span>عرض الردود ({replies.length})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Instagram Emoji Bar + Rounded Pill Input */}
        <div className="border-t border-white/10 bg-[#1C1C1E] px-3 pt-2 pb-safe">
          {replyTarget && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 text-xs text-[#D1D1D6]">
              <span>
                ترد على{' '}
                <strong className="text-white" dir="ltr">
                  {replyTarget.handle}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setReplyTarget(null);
                  setDraft('');
                }}
                className="text-[#8E8E93] hover:text-white"
              >
                إلغاء
              </button>
            </div>
          )}

          {/* Emoji Quick Row */}
          <div className="mb-2 flex items-center justify-between px-1">
            {INSTAGRAM_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  setDraft((prev) => `${prev}${emoji}`);
                  inputRef.current?.focus();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[22px] transition hover:bg-white/10 active:scale-90"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Pill Input */}
          <form onSubmit={handleSubmit} className="mb-2 flex items-center gap-2.5 px-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-xs font-bold text-white">
              أ
            </div>
            <div className="flex min-h-[40px] flex-1 items-center rounded-full border border-white/20 bg-transparent px-4 transition focus-within:border-white/45">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`أضف تعليقاً لـ ${reel.creatorHandle}...`}
                maxLength={240}
                className="w-full bg-transparent text-[13.5px] text-white placeholder-[#8E8E93] outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!draft.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0095F6] text-white transition hover:bg-[#1877F2] disabled:bg-white/10 disabled:text-white/35"
              aria-label="إرسال التعليق"
            >
              <Send className="h-4 w-4 -scale-x-100" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
