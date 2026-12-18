import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, ChatRoomSummary, SharedReelPreview } from '../types/chat';

const STORAGE_ROOMS_KEY = 'laffa_chat_rooms_v1';
const STORAGE_MSGS_KEY = 'laffa_chat_msgs_v1';
const STORAGE_USER_ID_KEY = 'laffa_chat_uid_v1';
const STORAGE_GUEST_NAME_KEY = 'laffa_chat_name_v1';

const DEFAULT_PUBLIC_ROOM: ChatRoomSummary = {
  id: 'general',
  title: 'الدردشة العامة',
  kind: 'public',
  onlineCount: 1,
  createdAt: Date.now(),
};

function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_USER_ID_KEY);
    if (existing) return existing;
    const id = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(STORAGE_USER_ID_KEY, id);
    return id;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 9)}`;
  }
}

function loadSavedRooms(): ChatRoomSummary[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_ROOMS_KEY);
    if (!raw) return [DEFAULT_PUBLIC_ROOM];
    const parsed = JSON.parse(raw) as ChatRoomSummary[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [DEFAULT_PUBLIC_ROOM];
    const hasGeneral = parsed.some((r) => r.id === 'general');
    return hasGeneral ? parsed : [DEFAULT_PUBLIC_ROOM, ...parsed];
  } catch {
    return [DEFAULT_PUBLIC_ROOM];
  }
}

function loadSavedMessages(): Record<string, ChatMessage[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_MSGS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {};
  } catch {
    return {};
  }
}

export function buildDmRoomId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `dm_${first.slice(0, 24)}_${second.slice(0, 24)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

interface UseChatSocketOptions {
  authUid?: string;
  authDisplayName?: string | null;
  authPhotoURL?: string | null;
  isChatOpen: boolean;
  onNotify?: (msg: string) => void;
}

export function useChatSocket({
  authUid,
  authDisplayName,
  authPhotoURL,
  isChatOpen,
  onNotify,
}: UseChatSocketOptions) {
  const [guestId] = useState<string>(() => getOrCreateGuestId());
  const [guestName, setGuestName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_GUEST_NAME_KEY) || 'مستخدم لَفَّة';
    } catch {
      return 'مستخدم لَفَّة';
    }
  });

  const userId = authUid || guestId;
  const userName = authDisplayName?.trim() || guestName;
  const userHandle = authUid ? `@${authUid.slice(0, 6)}` : `@${guestId.slice(-5)}`;
  const userColor = authUid ? '#0095F6' : '#FF2E5B';

  const [rooms, setRooms] = useState<ChatRoomSummary[]>(() => loadSavedRooms());
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessage[]>>(() =>
    loadSavedMessages()
  );
  const [activeRoomId, setActiveRoomId] = useState<string>('general');
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const roomsRef = useRef(rooms);
  const activeRoomIdRef = useRef(activeRoomId);
  const isChatOpenRef = useRef(isChatOpen);
  const userRef = useRef({ userId, userName, userHandle, userColor, authPhotoURL });

  roomsRef.current = rooms;
  activeRoomIdRef.current = activeRoomId;
  isChatOpenRef.current = isChatOpen;
  userRef.current = { userId, userName, userHandle, userColor, authPhotoURL };

  // Clear unread when user opens chat tab
  useEffect(() => {
    if (isChatOpen) setUnreadCount(0);
  }, [isChatOpen]);

  // Persist rooms & messages locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ROOMS_KEY, JSON.stringify(rooms));
    } catch {
      // ignore
    }
  }, [rooms]);

  useEffect(() => {
    try {
      const trimmed: Record<string, ChatMessage[]> = {};
      for (const [k, list] of Object.entries(messagesByRoom)) {
        trimmed[k] = list.slice(-100);
      }
      window.localStorage.setItem(STORAGE_MSGS_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore
    }
  }, [messagesByRoom]);

  const sendRaw = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const upsertRoom = useCallback((incoming: ChatRoomSummary) => {
    setRooms((prev) => {
      const idx = prev.findIndex((r) => r.id === incoming.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          ...incoming,
          lastMessage: incoming.lastMessage || copy[idx].lastMessage,
        };
        return copy;
      }
      return [incoming, ...prev];
    });
  }, []);

  // Connect WebSocket with auto-reconnect
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByUnmount) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws/chat`);
      wsRef.current = socket;

      socket.onopen = () => {
        setConnected(true);
        const me = userRef.current;
        socket.send(
          JSON.stringify({
            type: 'chat:identify',
            userId: me.userId,
            name: me.userName,
          })
        );
        // Rejoin all saved rooms so live messages arrive immediately
        for (const r of roomsRef.current) {
          socket.send(
            JSON.stringify({
              type: 'chat:join',
              roomId: r.id,
              kind: r.kind,
              title: r.title,
              userId: me.userId,
              name: me.userName,
            })
          );
        }
      };

      socket.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(data.type || '');

        if (type === 'chat:joined') {
          const room = data.room as ChatRoomSummary | undefined;
          const serverMsgs = (data.messages as ChatMessage[]) || [];
          if (room) {
            upsertRoom(room);
            setMessagesByRoom((prev) => {
              const existing = prev[room.id] || [];
              const map = new Map<string, ChatMessage>();
              for (const m of existing) map.set(m.id, m);
              for (const m of serverMsgs) map.set(m.id, m);
              const merged = Array.from(map.values()).sort((a, b) => a.createdAt - b.createdAt);
              return { ...prev, [room.id]: merged.slice(-150) };
            });
          }
          return;
        }

        if (type === 'chat:room_meta') {
          const room = data.room as ChatRoomSummary | undefined;
          if (room) upsertRoom(room);
          return;
        }

        if (type === 'chat:message') {
          const message = data.message as ChatMessage | undefined;
          const room = data.room as ChatRoomSummary | undefined;
          if (!message) return;
          if (room) upsertRoom(room);

          setMessagesByRoom((prev) => {
            const existing = prev[message.roomId] || [];
            if (existing.some((m) => m.id === message.id)) return prev;
            return {
              ...prev,
              [message.roomId]: [...existing, message].slice(-150),
            };
          });

          if (
            message.senderId !== userRef.current.userId &&
            (!isChatOpenRef.current || message.roomId !== activeRoomIdRef.current)
          ) {
            setUnreadCount((c) => c + 1);
          }
          return;
        }

        if (type === 'chat:reactions') {
          const roomId = String(data.roomId || '');
          const messageId = String(data.messageId || '');
          const reactions = (data.reactions as ChatMessage['reactions']) || [];
          if (!roomId || !messageId) return;
          setMessagesByRoom((prev) => {
            const list = prev[roomId];
            if (!list) return prev;
            return {
              ...prev,
              [roomId]: list.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
            };
          });
          return;
        }

        if (type === 'chat:error') {
          const message = String(data.message || 'تعذّر الاتصال بالغرفة');
          onNotify?.(message);
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [upsertRoom, onNotify]);

  // Re-identify when user signs in/out or changes guest name
  useEffect(() => {
    sendRaw({ type: 'chat:identify', userId, name: userName });
  }, [userId, userName, sendRaw]);

  const updateGuestName = useCallback((name: string) => {
    const clean = name.trim().slice(0, 24) || 'مستخدم لَفَّة';
    setGuestName(clean);
    try {
      window.localStorage.setItem(STORAGE_GUEST_NAME_KEY, clean);
    } catch {
      // ignore
    }
  }, []);

  const createPrivateRoom = useCallback(
    (title: string) => {
      const clean = title.trim().slice(0, 40) || 'مجموعة جديدة';
      const sent = sendRaw({ type: 'chat:create_room', title: clean });
      if (!sent) {
        onNotify?.('انتظر قليلاً حتى يكتمل الاتصال بالدردشة');
      }
    },
    [sendRaw, onNotify]
  );

  const joinRoomByCode = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!clean) return;
      const sent = sendRaw({
        type: 'chat:join',
        code: clean,
        userId,
        name: userName,
      });
      if (sent) {
        setActiveRoomId(`room_${clean}`);
      } else {
        onNotify?.('انتظر قليلاً حتى يكتمل الاتصال');
      }
    },
    [sendRaw, userId, userName, onNotify]
  );

  const openDirectChat = useCallback(
    (peerUid: string, peerName: string) => {
      const dmId = buildDmRoomId(userId, peerUid);
      const dmSummary: ChatRoomSummary = {
        id: dmId,
        title: peerName,
        kind: 'dm',
        onlineCount: 1,
        createdAt: Date.now(),
      };
      upsertRoom(dmSummary);
      setActiveRoomId(dmId);
      sendRaw({
        type: 'chat:join',
        roomId: dmId,
        kind: 'dm',
        title: peerName,
        userId,
        name: userName,
      });
      return dmId;
    },
    [userId, userName, upsertRoom, sendRaw]
  );

  const sendMessage = useCallback(
    (roomId: string, text: string, reel?: SharedReelPreview) => {
      const cleanText = text.trim();
      if (!cleanText && !reel) return false;

      const sent = sendRaw({
        type: 'chat:send',
        roomId,
        text: cleanText,
        reel,
        senderId: userId,
        senderName: userName,
        senderHandle: userHandle,
        senderColor: userColor,
        senderPhoto: authPhotoURL || undefined,
      });

      if (!sent) {
        // Optimistic offline/local save so message is never lost
        const localMsg: ChatMessage = {
          id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          roomId,
          senderId: userId,
          senderName: userName,
          senderHandle: userHandle,
          senderColor: userColor,
          senderPhoto: authPhotoURL || undefined,
          text: cleanText,
          reel,
          reactions: [],
          createdAt: Date.now(),
        };
        setMessagesByRoom((prev) => ({
          ...prev,
          [roomId]: [...(prev[roomId] || []), localMsg].slice(-150),
        }));
      }
      return true;
    },
    [sendRaw, userId, userName, userHandle, userColor, authPhotoURL]
  );

  const toggleReaction = useCallback(
    (roomId: string, messageId: string, emoji: string) => {
      sendRaw({
        type: 'chat:react',
        roomId,
        messageId,
        emoji,
        userId,
        userName,
      });
    },
    [sendRaw, userId, userName]
  );

  return {
    userId,
    userName,
    connected,
    rooms,
    activeRoomId,
    setActiveRoomId,
    messagesByRoom,
    unreadCount,
    updateGuestName,
    createPrivateRoom,
    joinRoomByCode,
    openDirectChat,
    sendMessage,
    toggleReaction,
  };
}
