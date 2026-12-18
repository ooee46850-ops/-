import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Copy,
  Hash,
  MessageCircle,
  Play,
  Plus,
  Send,
  Smile,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatRoomSummary, SharedReelPreview } from '../types/chat';
import type { ReelItem } from '../types/reel';
import type { LeaderboardPlayer } from '../utils/cloudSync';
import { formatRelativeArabic } from '../utils/arabicSearch';
import { toSharedReelPreview } from './ShareReelSheet';

interface ChatViewProps {
  userId: string;
  userName: string;
  connected: boolean;
  rooms: ChatRoomSummary[];
  activeRoomId: string;
  messagesByRoom: Record<string, ChatMessage[]>;
  allReels: ReelItem[];
  leaderboard: LeaderboardPlayer[];
  currentUid?: string;
  isSignedIn: boolean;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (title: string) => void;
  onJoinByCode: (code: string) => void;
  onOpenDirectChat: (peerUid: string, peerName: string) => string;
  onSendMessage: (roomId: string, text: string, reel?: SharedReelPreview) => void;
  onToggleReaction: (roomId: string, messageId: string, emoji: string) => void;
  onUpdateGuestName: (name: string) => void;
  onOpenSharedReel: (shared: SharedReelPreview) => void;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
}

const REACTION_CHOICES = ['❤️', '😂', '🔥', '😮', '👏', '😢'];
const QUICK_EMOJIS = ['❤️', '😂', '🔥', '😍', '👏', '😭', '✨', '🙌'];

export const ChatView: React.FC<ChatViewProps> = ({
  userId,
  userName,
  connected,
  rooms,
  activeRoomId,
  messagesByRoom,
  allReels,
  leaderboard,
  currentUid,
  isSignedIn,
  onSelectRoom,
  onCreateRoom,
  onJoinByCode,
  onOpenDirectChat,
  onSendMessage,
  onToggleReaction,
  onUpdateGuestName,
  onOpenSharedReel,
  onSignIn,
  onNotify,
}) => {
  const [mobileScreen, setMobileScreen] = useState<'inbox' | 'thread'>('inbox');
  const [draft, setDraft] = useState('');
  const [showReelPicker, setShowReelPicker] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userName);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeRoom = rooms.find((r) => r.id === activeRoomId) || rooms[0];
  const messages = useMemo(
    () => (activeRoom ? messagesByRoom[activeRoom.id] || [] : []),
    [activeRoom, messagesByRoom]
  );

  const peers = useMemo(
    () => leaderboard.filter((p) => p.uid !== currentUid).slice(0, 12),
    [leaderboard, currentUid]
  );

  const pickableReels = useMemo(() => allReels.slice(0, 30), [allReels]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeRoom?.id]);

  const handleOpenRoom = (roomId: string) => {
    onSelectRoom(roomId);
    setMobileScreen('thread');
    setReactingMsgId(null);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    const text = draft.trim();
    if (!text) return;
    onSendMessage(activeRoom.id, text);
    setDraft('');
    setShowEmojiBar(false);
  };

  const handleSendReel = (reel: ReelItem) => {
    if (!activeRoom) return;
    onSendMessage(activeRoom.id, '', toSharedReelPreview(reel));
    setShowReelPicker(false);
    onNotify('تم إرسال الريلز في المحادثة');
  };

  const handleCopyInvite = async (room: ChatRoomSummary) => {
    if (!room.code) return;
    const url = `${window.location.origin}/?chat=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`تم نسخ رابط الدعوة (${room.code})`);
    } catch {
      onNotify(`كود الغرفة: ${room.code}`);
    }
  };

  const groupReactions = (msg: ChatMessage) => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of msg.reactions || []) {
      const prev = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false };
      prev.count += 1;
      if (r.userId === userId) prev.mine = true;
      map.set(r.emoji, prev);
    }
    return Array.from(map.values());
  };

  const renderLastPreview = (room: ChatRoomSummary) => {
    const list = messagesByRoom[room.id] || [];
    const last = list.length > 0 ? list[list.length - 1] : room.lastMessage;
    if (!last) return 'ابدأ المحادثة وأرسل أول ريلز';
    if (last.reel && !last.text) return `أرسل ريلز · ${last.reel.creatorHandle}`;
    return last.text;
  };

  return (
    <div className="flex h-[calc(100dvh-4rem)] w-full bg-[#09090B] text-white lg:h-[100dvh]">
      {/* RIGHT INBOX COLUMN (RTL) */}
      <aside
        className={`flex h-full w-full flex-col border-l border-[#232329] bg-[#0B0B0E] lg:w-80 lg:shrink-0 ${
          mobileScreen === 'thread' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Inbox Header */}
        <div className="flex items-center justify-between border-b border-[#232329] px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-extrabold text-white">الرسائل</h1>
              <span
                className={`h-2 w-2 rounded-full ${connected ? 'bg-[#10B981]' : 'bg-amber-400'}`}
                title={connected ? 'متصل الآن' : 'جاري الاتصال'}
              />
            </div>
            {editingName && !isSignedIn ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateGuestName(nameDraft);
                  setEditingName(false);
                }}
                className="mt-1 flex items-center gap-1"
              >
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={20}
                  className="w-32 rounded bg-white/10 px-2 py-0.5 text-xs text-white outline-none"
                  autoFocus
                />
                <button type="submit" className="text-[11px] font-bold text-[#0095F6]">
                  حفظ
                </button>
              </form>
            ) : (
              <button
                onClick={() => {
                  if (!isSignedIn) {
                    setNameDraft(userName);
                    setEditingName(true);
                  }
                }}
                className="truncate text-[11.5px] text-[#8E8E93] hover:text-white"
              >
                {userName} {!isSignedIn && '· تعديل الاسم'}
              </button>
            )}
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/15"
            aria-label="غرفة جديدة أو انضمام"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {/* Rooms List */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
          {rooms.map((room) => {
            const isSelected = activeRoom?.id === room.id;
            return (
              <button
                key={room.id}
                onClick={() => handleOpenRoom(room.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition ${
                  isSelected ? 'bg-[#1C1C21]' : 'hover:bg-white/5'
                }`}
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow ${
                    room.kind === 'public'
                      ? 'bg-gradient-to-tr from-[#FF2E5B] to-[#F59E0B]'
                      : room.kind === 'dm'
                      ? 'bg-gradient-to-tr from-[#8B5CF6] to-[#EC4899]'
                      : 'bg-gradient-to-tr from-[#0095F6] to-[#38BDF8]'
                  }`}
                >
                  {room.kind === 'public' ? (
                    <Hash className="h-5 w-5" />
                  ) : room.kind === 'dm' ? (
                    <MessageCircle className="h-5 w-5" />
                  ) : (
                    <Users className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-white">{room.title}</span>
                    {room.onlineCount > 0 && (
                      <span className="font-mono-num shrink-0 text-[10.5px] text-[#10B981]">
                        {room.onlineCount} متصل
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#8E8E93]">{renderLastPreview(room)}</p>
                </div>
              </button>
            );
          })}

          {/* Real Users from Leaderboard for 1-on-1 DMs */}
          <div className="mt-4 border-t border-[#232329] px-2 pt-3">
            <p className="mb-2 text-[11px] font-semibold text-[#8E8E93]">مستخدمون حقيقيون للدردشة</p>
            {!isSignedIn ? (
              <button
                onClick={onSignIn}
                className="w-full rounded-xl bg-white/5 px-3 py-2.5 text-center text-xs font-semibold text-[#38BDF8] transition hover:bg-white/10"
              >
                سجّل دخولك بجوجل لرؤية الأصدقاء ومراسلتهم
              </button>
            ) : peers.length === 0 ? (
              <p className="px-1 text-xs text-[#71717A]">لا يوجد مستخدمون آخرون ظاهرون بعد.</p>
            ) : (
              peers.map((peer) => (
                <button
                  key={peer.uid}
                  onClick={() => {
                    const dmId = onOpenDirectChat(peer.uid, peer.displayName);
                    handleOpenRoom(dmId);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-right transition hover:bg-white/5"
                >
                  {peer.photoURL ? (
                    <img
                      src={peer.photoURL}
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#27272E] text-xs font-bold text-white">
                      {peer.displayName.slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{peer.displayName}</p>
                    <p className="font-mono-num text-[10.5px] text-[#8E8E93]">
                      {peer.points} نقطة
                    </p>
                  </div>
                  <Send className="h-3.5 w-3.5 text-[#8E8E93]" />
                </button>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* CONVERSATION PANE */}
      <section
        className={`flex h-full min-w-0 flex-1 flex-col bg-[#09090B] ${
          mobileScreen === 'inbox' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Active Chat Header */}
        <header className="flex items-center justify-between border-b border-[#232329] bg-[#0B0B0E]/95 px-4 py-3 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileScreen('inbox')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 lg:hidden"
              aria-label="رجوع للرسائل"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${
                activeRoom?.kind === 'public'
                  ? 'bg-gradient-to-tr from-[#FF2E5B] to-[#F59E0B]'
                  : 'bg-gradient-to-tr from-[#0095F6] to-[#6366F1]'
              }`}
            >
              {activeRoom?.kind === 'public' ? (
                <Hash className="h-4 w-4" />
              ) : (
                <Users className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-white">
                {activeRoom?.title || 'الدردشة'}
              </h2>
              <p className="text-[11px] text-[#8E8E93]">
                {activeRoom?.code ? `كود الغرفة: ${activeRoom.code} · ` : ''}
                <span className="font-mono-num">{activeRoom?.onlineCount || 1}</span> متصل الآن
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeRoom?.code && (
              <button
                onClick={() => handleCopyInvite(activeRoom)}
                className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/15"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>دعوة</span>
              </button>
            )}
            <button
              onClick={() => setShowReelPicker(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#FF2E5B]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#FF5D80] transition hover:bg-[#FF2E5B]/25"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span>أرسل ريلز</span>
            </button>
          </div>
        </header>

        {/* Messages Stream */}
        <div
          className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          onClick={() => setReactingMsgId(null)}
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/20">
                <Send className="h-7 w-7 -rotate-12 text-white/75" />
              </div>
              <p className="mt-4 text-base font-bold text-white">ابدأ المحادثة الآن</p>
              <p className="mt-1 max-w-xs text-xs text-[#8E8E93]">
                أرسل رسالة أو شارك ريلز مع أصحابك مباشرة من زر الريلز بالأسفل
              </p>
              <button
                onClick={() => setShowReelPicker(true)}
                className="mt-4 flex items-center gap-2 rounded-full bg-[#0095F6] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1877F2]"
              >
                <Clapperboard className="h-4 w-4" />
                <span>إرسال أول ريلز</span>
              </button>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === userId;
              const reactionGroups = groupReactions(msg);

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMine ? 'justify-start' : 'justify-end'}`}
                  dir="rtl"
                >
                  {/* Received Sender Avatar */}
                  {!isMine && (
                    <div className="mb-1 shrink-0">
                      {msg.senderPhoto ? (
                        <img
                          src={msg.senderPhoto}
                          alt=""
                          className="h-7 w-7 rounded-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: msg.senderColor }}
                        >
                          {msg.senderName.slice(0, 1)}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`relative flex max-w-[78%] flex-col ${
                      isMine ? 'items-start' : 'items-end'
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setReactingMsgId((cur) => (cur === msg.id ? null : msg.id));
                    }}
                  >
                    {!isMine && (
                      <span className="mb-1 px-1 text-[11px] font-medium text-[#8E8E93]">
                        {msg.senderName}
                      </span>
                    )}

                    {/* Shared Reel Instagram DM Preview Card */}
                    {msg.reel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSharedReel(msg.reel!);
                        }}
                        className="group relative mb-1 block w-[190px] overflow-hidden rounded-2xl border border-white/15 bg-[#18181C] text-right shadow-lg transition hover:scale-[1.02] active:scale-[0.98]"
                      >
                        <div className="relative aspect-[9/14] w-full overflow-hidden bg-black">
                          {msg.reel.coverImage ? (
                            <img
                              src={msg.reel.coverImage}
                              alt=""
                              className="h-full w-full object-cover transition group-hover:scale-105"
                            />
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center"
                              style={{ backgroundColor: msg.reel.creatorAvatarColor }}
                            >
                              <Clapperboard className="h-10 w-10 text-white/80" />
                            </div>
                          )}

                          {/* Top Creator Overlay */}
                          <div className="absolute inset-x-0 top-0 flex items-center gap-1.5 bg-gradient-to-b from-black/75 to-transparent p-2.5">
                            <div
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                              style={{ backgroundColor: msg.reel.creatorAvatarColor }}
                            >
                              {msg.reel.creatorName.slice(0, 1)}
                            </div>
                            <span
                              className="truncate text-[11px] font-bold text-white drop-shadow"
                              dir="ltr"
                            >
                              {msg.reel.creatorHandle.replace(/^@/, '')}
                            </span>
                          </div>

                          {/* Center Play Badge */}
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm transition group-hover:bg-[#FF2E5B]">
                              <Play className="h-5 w-5 fill-white text-white translate-x-0.5" />
                            </div>
                          </div>

                          {/* Bottom Reel Label */}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2.5">
                            <p className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-white">
                              {msg.reel.caption || msg.reel.title}
                            </p>
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Text Bubble */}
                    {msg.text && (
                      <div
                        className={`rounded-[20px] px-3.5 py-2 text-[13.5px] leading-relaxed break-words shadow-sm ${
                          isMine
                            ? 'bg-gradient-to-l from-[#0095F6] to-[#3B82F6] text-white'
                            : 'bg-[#262629] text-[#F2F2F7]'
                        }`}
                      >
                        {msg.text}
                      </div>
                    )}

                    {/* Quick Reaction Picker Popover */}
                    {reactingMsgId === msg.id && (
                      <div
                        className="animate-sheet-up z-20 mt-1 flex items-center gap-1 rounded-full border border-white/15 bg-[#1C1C1E] px-2 py-1 shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {REACTION_CHOICES.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => {
                              if (activeRoom) onToggleReaction(activeRoom.id, msg.id, emoji);
                              setReactingMsgId(null);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition hover:bg-white/10 active:scale-90"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Reaction Badges */}
                    {reactionGroups.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 px-1">
                        {reactionGroups.map((rg) => (
                          <button
                            key={rg.emoji}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (activeRoom) onToggleReaction(activeRoom.id, msg.id, rg.emoji);
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                              rg.mine
                                ? 'border-[#0095F6] bg-[#0095F6]/20 text-white'
                                : 'border-white/15 bg-[#1C1C1E] text-white/85'
                            }`}
                          >
                            <span>{rg.emoji}</span>
                            {rg.count > 1 && <span className="font-mono-num">{rg.count}</span>}
                          </button>
                        ))}
                      </div>
                    )}

                    <span className="mt-0.5 px-1 text-[10px] text-[#71717A]">
                      {formatRelativeArabic(msg.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Instagram DM Composer */}
        <div className="border-t border-[#232329] bg-[#0B0B0E] px-3 py-2.5">
          {showEmojiBar && (
            <div className="mb-2 flex items-center justify-between px-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setDraft((prev) => `${prev}${emoji}`)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xl transition hover:bg-white/10 active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowReelPicker(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF2E5B] text-white transition hover:bg-[#FF4770] active:scale-90"
              aria-label="إرسال ريلز"
              title="أرسل ريلز"
            >
              <Clapperboard className="h-5 w-5" />
            </button>

            <div className="flex min-h-[42px] flex-1 items-center gap-2 rounded-full border border-white/15 bg-[#18181D] px-3.5 transition focus-within:border-[#0095F6]">
              <button
                type="button"
                onClick={() => setShowEmojiBar((x) => !x)}
                className="text-[#8E8E93] transition hover:text-white"
                aria-label="إيموجي"
              >
                <Smile className="h-5 w-5" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="راسل..."
                maxLength={500}
                className="w-full bg-transparent text-[13.5px] text-white placeholder-[#8E8E93] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!draft.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0095F6] text-white transition hover:bg-[#1877F2] disabled:bg-white/10 disabled:text-white/35"
              aria-label="إرسال"
            >
              <Send className="h-4 w-4 -scale-x-100" />
            </button>
          </form>
        </div>
      </section>

      {/* REEL PICKER MODAL */}
      {showReelPicker && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/65 backdrop-blur-[2px] lg:items-center lg:p-6"
          onClick={() => setShowReelPicker(false)}
        >
          <div
            className="animate-sheet-up flex max-h-[76dvh] w-full max-w-lg flex-col rounded-t-[26px] border-t border-white/10 bg-[#1C1C1E] text-white shadow-2xl lg:rounded-2xl lg:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-white/30" />
            <div className="relative flex items-center justify-center border-b border-white/10 px-5 py-3">
              <h3 className="text-[15px] font-bold">اختر ريلز لإرساله</h3>
              <button
                onClick={() => setShowReelPicker(false)}
                className="absolute left-3 flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E93] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-1.5 overflow-y-auto p-3">
              {pickableReels.map((reel) => (
                <button
                  key={reel.id}
                  onClick={() => handleSendReel(reel)}
                  className="group relative aspect-[9/14] overflow-hidden rounded-xl bg-black text-right"
                >
                  {reel.coverImage ? (
                    <img
                      src={reel.coverImage}
                      alt=""
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center p-2 text-center text-[11px] font-bold text-white"
                      style={{ backgroundColor: reel.creatorAvatarColor }}
                    >
                      {reel.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-1.5">
                    <p className="truncate text-[10px] font-bold text-white" dir="ltr">
                      {reel.creatorHandle.replace(/^@/, '')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / JOIN PRIVATE ROOM MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#1C1C1E] p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">مجموعة دردشة جديدة</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#8E8E93] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newRoomTitle.trim()) return;
                onCreateRoom(newRoomTitle.trim());
                setNewRoomTitle('');
                setShowCreateModal(false);
                setMobileScreen('thread');
              }}
              className="space-y-2.5"
            >
              <label className="block text-xs font-semibold text-[#A1A1AA]">
                إنشاء غرفة خاصة مع أصحابك أو عائلتك
              </label>
              <input
                type="text"
                value={newRoomTitle}
                onChange={(e) => setNewRoomTitle(e.target.value)}
                placeholder="مثال: قروب الريلز 🔥"
                maxLength={40}
                className="w-full rounded-xl border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#0095F6]"
              />
              <button
                type="submit"
                disabled={!newRoomTitle.trim()}
                className="w-full rounded-xl bg-[#0095F6] py-2.5 text-sm font-bold text-white transition hover:bg-[#1877F2] disabled:opacity-40"
              >
                إنشاء الغرفة
              </button>
            </form>

            <div className="my-4 border-t border-white/10" />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!joinCode.trim()) return;
                onJoinByCode(joinCode.trim());
                setJoinCode('');
                setShowCreateModal(false);
                setMobileScreen('thread');
              }}
              className="space-y-2.5"
            >
              <label className="block text-xs font-semibold text-[#A1A1AA]">
                أو انضم بكود غرفة
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={8}
                  className="font-mono-num flex-1 rounded-xl border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-center text-sm uppercase tracking-widest text-white outline-none focus:border-[#FF2E5B]"
                  dir="ltr"
                />
                <button
                  type="submit"
                  disabled={!joinCode.trim()}
                  className="rounded-xl bg-[#FF2E5B] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#FF4770] disabled:opacity-40"
                >
                  انضمام
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
