import React, { useState } from 'react';
import { Check, Link2, MessageCircle, Play, Send, Share2, Users, X } from 'lucide-react';
import type { ChatRoomSummary, SharedReelPreview } from '../types/chat';
import type { ReelItem } from '../types/reel';
import type { LeaderboardPlayer } from '../utils/cloudSync';

interface ShareReelSheetProps {
  reel: ReelItem;
  rooms: ChatRoomSummary[];
  leaderboard: LeaderboardPlayer[];
  currentUid?: string;
  onClose: () => void;
  onSendToRoom: (roomId: string, note: string, reel: SharedReelPreview) => void;
  onSendToUser: (peerUid: string, peerName: string, note: string, reel: SharedReelPreview) => void;
  onCopyLink: (reel: ReelItem) => void;
  onNativeShare: (reel: ReelItem) => void;
  onGoToChat: (roomId: string) => void;
}

export function toSharedReelPreview(reel: ReelItem): SharedReelPreview {
  return {
    id: reel.id,
    title: reel.title,
    caption: reel.caption,
    creatorName: reel.creatorName,
    creatorHandle: reel.creatorHandle,
    creatorAvatarColor: reel.creatorAvatarColor,
    coverImage: reel.coverImage,
    videoUrl: reel.videoUrl,
    sceneType: reel.sceneType,
    durationSec: reel.durationSec,
  };
}

export const ShareReelSheet: React.FC<ShareReelSheetProps> = ({
  reel,
  rooms,
  leaderboard,
  currentUid,
  onClose,
  onSendToRoom,
  onSendToUser,
  onCopyLink,
  onNativeShare,
  onGoToChat,
}) => {
  const [note, setNote] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [lastSentRoomId, setLastSentRoomId] = useState<string | null>(null);

  const preview = toSharedReelPreview(reel);
  const peers = leaderboard.filter((p) => p.uid !== currentUid).slice(0, 10);

  const handleRoomSend = (roomId: string) => {
    if (sentIds.includes(roomId)) {
      onGoToChat(roomId);
      onClose();
      return;
    }
    onSendToRoom(roomId, note, preview);
    setSentIds((prev) => [...prev, roomId]);
    setLastSentRoomId(roomId);
  };

  const handlePeerSend = (peer: LeaderboardPlayer) => {
    const key = `peer_${peer.uid}`;
    if (sentIds.includes(key)) {
      onClose();
      return;
    }
    onSendToUser(peer.uid, peer.displayName, note, preview);
    setSentIds((prev) => [...prev, key]);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-[1px] lg:items-center lg:p-6"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[78dvh] w-full max-w-lg flex-col rounded-t-[26px] border-t border-white/10 bg-[#1C1C1E] text-white shadow-2xl lg:rounded-2xl lg:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-white/30" />

        {/* Header */}
        <div className="relative flex items-center justify-center border-b border-white/10 px-5 py-3">
          <h3 className="text-[15px] font-bold text-white">إرسال الريلز في الدردشة</h3>
          <button
            onClick={onClose}
            className="absolute left-3 flex h-8 w-8 items-center justify-center rounded-full text-[#8E8E93] transition hover:bg-white/10 hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mini Reel Preview + Optional Message */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black">
            {reel.coverImage ? (
              <img src={reel.coverImage} alt="" className="h-full w-full object-cover" />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center"
                style={{ backgroundColor: reel.creatorAvatarColor }}
              >
                <Play className="h-4 w-4 fill-white text-white" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="أضف رسالة مع الريلز..."
              maxLength={180}
              className="w-full rounded-xl bg-white/5 px-3 py-2 text-[13px] text-white placeholder-[#8E8E93] outline-none ring-1 ring-white/10 focus:ring-[#0095F6]"
            />
          </div>
        </div>

        {/* Recipients List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          <p className="text-[11.5px] font-semibold text-[#8E8E93]">الدردشات والمجموعات</p>

          {rooms.map((room) => {
            const isSent = sentIds.includes(room.id);
            return (
              <div
                key={room.id}
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition hover:bg-white/5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${
                      room.kind === 'public'
                        ? 'bg-gradient-to-tr from-[#FF2E5B] to-[#F59E0B]'
                        : 'bg-gradient-to-tr from-[#0095F6] to-[#6366F1]'
                    }`}
                  >
                    {room.kind === 'public' ? (
                      <MessageCircle className="h-5 w-5" />
                    ) : (
                      <Users className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{room.title}</p>
                    <p className="text-[11px] text-[#8E8E93]">
                      {room.kind === 'public'
                        ? 'غرفة مفتوحة للجميع'
                        : room.code
                        ? `كود: ${room.code}`
                        : 'محادثة خاصة'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => handleRoomSend(room.id)}
                  className={`flex min-w-[78px] items-center justify-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    isSent
                      ? 'bg-white/15 text-white'
                      : 'bg-[#0095F6] text-white hover:bg-[#1877F2]'
                  }`}
                >
                  {isSent ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>افتح</span>
                    </>
                  ) : (
                    <span>إرسال</span>
                  )}
                </button>
              </div>
            );
          })}

          {peers.length > 0 && (
            <>
              <p className="pt-2 text-[11.5px] font-semibold text-[#8E8E93]">مستخدمو لَفَّة</p>
              {peers.map((peer) => {
                const key = `peer_${peer.uid}`;
                const isSent = sentIds.includes(key);
                return (
                  <div
                    key={peer.uid}
                    className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition hover:bg-white/5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {peer.photoURL ? (
                        <img
                          src={peer.photoURL}
                          alt=""
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2C2C32] text-sm font-bold text-white">
                          {peer.displayName.slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {peer.displayName}
                        </p>
                        <p className="font-mono-num text-[11px] text-[#8E8E93]">
                          {peer.points} نقطة
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => handlePeerSend(peer)}
                      className={`flex min-w-[78px] items-center justify-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                        isSent
                          ? 'bg-white/15 text-white'
                          : 'bg-[#0095F6] text-white hover:bg-[#1877F2]'
                      }`}
                    >
                      {isSent ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>تم</span>
                        </>
                      ) : (
                        <span>إرسال</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Bottom Actions Strip */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3 pb-safe">
          <button
            onClick={() => onCopyLink(reel)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15"
          >
            <Link2 className="h-4 w-4" />
            <span>نسخ الرابط</span>
          </button>
          <button
            onClick={() => onNativeShare(reel)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white transition hover:bg-white/15"
          >
            <Share2 className="h-4 w-4" />
            <span>مشاركة أخرى</span>
          </button>
          {lastSentRoomId && (
            <button
              onClick={() => {
                onGoToChat(lastSentRoomId);
                onClose();
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#FF2E5B] px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF4770]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>للدردشة</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
