import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildFamilyRound,
  FAMILY_ZONES,
  type FamilyZoneId,
} from './src/data/familyGameData';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_AI_SCENES = new Set([
  'meme_bounce',
  'bouncing_ring',
  'marble_race',
  'subway_dodge',
  'gravity_crush',
  'bubble_pop',
  'reaction_quiz',
  'block_slice',
  'domino_spiral',
  'vortex_hypno',
  'dvd_corner',
  'rain_window',
  'pendulum_wave',
  'hydraulic_press',
  'kinetic_sand',
  'spiral_orbit',
  'laser_grid',
]);

const ALLOWED_AI_CATEGORIES = new Set([
  'comedy',
  'satisfying',
  'games',
  'races',
  'optical',
  'challenge',
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const PLAYER_COLORS = ['#FF2E5B', '#FACC15', '#38BDF8', '#10B981', '#A855F7', '#F97316'];
const VALID_ZONES = new Set<FamilyZoneId>(['reflex', 'emoji_trivia', 'memory_blitz', 'math_rush']);

interface RoomPlayer {
  id: string;
  name: string;
  color: string;
  score: number;
  answeredRound: number;
  lastCorrect: boolean | null;
  lastDelta: number;
  connected: boolean;
  ws: WebSocket | null;
}

interface GameRoom {
  code: string;
  hostId: string;
  zoneId: FamilyZoneId;
  status: 'lobby' | 'playing' | 'reveal' | 'finished';
  seed: number;
  roundIndex: number;
  totalRounds: number;
  roundStartedAt: number;
  roundFirstCorrectId: string | null;
  players: Map<string, RoomPlayer>;
  advanceTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, GameRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `LF${Math.floor(1000 + Math.random() * 8999)}`;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'لاعب';
  const cleaned = raw.trim().slice(0, 20);
  return cleaned || 'لاعب';
}

function serializeRoom(room: GameRoom) {
  const zone = FAMILY_ZONES.find((z) => z.id === room.zoneId) || FAMILY_ZONES[0];
  const round =
    room.status === 'playing' || room.status === 'reveal'
      ? buildFamilyRound(room.zoneId, room.roundIndex, room.seed)
      : null;

  return {
    code: room.code,
    hostId: room.hostId,
    zoneId: room.zoneId,
    status: room.status,
    seed: room.seed,
    roundIndex: room.roundIndex,
    totalRounds: room.totalRounds,
    roundStartedAt: room.roundStartedAt,
    // Strip correctIndex during active play so clients cannot peek
    round:
      round && room.status === 'playing'
        ? { ...round, correctIndex: -1, oddTileIndex: round.oddTileIndex }
        : round,
    players: Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        score: p.score,
        answered: p.answeredRound === room.roundIndex,
        lastCorrect: p.lastCorrect,
        lastDelta: p.lastDelta,
        connected: p.connected,
      }))
      .sort((a, b) => b.score - a.score),
    zoneTitle: zone.title,
  };
}

function broadcastRoom(room: GameRoom) {
  const payload = JSON.stringify({ type: 'room:state', room: serializeRoom(room) });
  for (const player of room.players.values()) {
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(payload);
    }
  }
}

function sendJson(ws: WebSocket, obj: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function advanceOrFinish(room: GameRoom) {
  if (room.advanceTimer) {
    clearTimeout(room.advanceTimer);
    room.advanceTimer = null;
  }
  if (room.roundIndex + 1 >= room.totalRounds) {
    room.status = 'finished';
    broadcastRoom(room);
    return;
  }
  room.roundIndex += 1;
  room.status = 'playing';
  room.roundStartedAt = Date.now();
  room.roundFirstCorrectId = null;
  for (const p of room.players.values()) {
    p.lastCorrect = null;
    p.lastDelta = 0;
  }
  broadcastRoom(room);
}

function scheduleCleanupIfEmpty(room: GameRoom) {
  const hasConnected = Array.from(room.players.values()).some((p) => p.connected);
  if (hasConnected) {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    return;
  }
  if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
  room.cleanupTimer = setTimeout(() => {
    if (room.advanceTimer) clearTimeout(room.advanceTimer);
    rooms.delete(room.code);
  }, 120_000);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'laffa-reels', activeRooms: rooms.size });
  });

  app.post('/api/ai/generate-reel', async (req, res) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 300) : '';
    if (!rawPrompt) {
      res.status(400).json({ error: 'اكتب فكرة الريلز أولاً.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'خدمة الذكاء الاصطناعي غير متاحة حالياً. تأكد من إعداد مفتاح API في الإعدادات.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'أنت مخرج إبداعي لتطبيق ريلز عربي ترفيهي اسمه "لَفَّة". حوّل فكرة المستخدم إلى ريلز جاهز وممتع باللغة العربية (لهجة شبابية خفيفة ومناسبة للعائلة). اختر sceneType الأكثر مناسبة من القائمة المسموحة: meme_bounce (للميمز والنكت والقصص السريعة)، subway_dodge (للألعاب والتفادي والجري)، gravity_crush (لكسر المكعبات والتحديات)، bubble_pop (للفقاعات والراحة)، reaction_quiz (لتحدي الملاحظة والذكاء)، bouncing_ring (للكرة المرتدة)، marble_race (للسباقات)، rain_window (للمطر والهدوء)، hydraulic_press (للمكبس الهيدروليكي)، vortex_hypno أو laser_grid (للخداع البصري)، domino_spiral أو block_slice أو pendulum_wave أو kinetic_sand أو spiral_orbit (لمقاطع الإرضاء البصري). الألوان palette يجب أن تكون 3 ألوان HEX متناسقة وجذابة على خلفية داكنة.',
        input: `فكرة المستخدم للريلز: ${rawPrompt}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'عنوان قصير وجذاب للريلز بالعربية (حتى 8 كلمات).' },
              caption: { type: 'string', description: 'وصف قصير ومضحك أو مشوّق للريلز.' },
              creatorName: { type: 'string', description: 'اسم مبتكر عربي مناسب.' },
              creatorHandle: { type: 'string', description: 'معرّف يبدأ بـ @ بحروف إنجليزية فقط.' },
              soundName: { type: 'string', description: 'اسم صوت أو إيقاع تخيلي للريلز بالعربية.' },
              category: { type: 'string', description: 'أحد: comedy, satisfying, games, races, optical, challenge' },
              sceneType: { type: 'string', description: 'أحد أنواع المشاهد المسموحة.' },
              palette: {
                type: 'array',
                items: { type: 'string' },
                description: '3 ألوان HEX مثل ["#FF2E5B","#FACC15","#1E1B4B"].',
              },
              memeLines: {
                type: 'array',
                items: { type: 'string' },
                description: '3 إلى 4 جمل عربية قصيرة وطريفة تظهر بالتتابع.',
              },
              quizPrompt: { type: 'string', description: 'تحدي قصير إن كان المشهد reaction_quiz.' },
              tags: {
                type: 'array',
                items: { type: 'string' },
                description: '4 كلمات مفتاحية عربية.',
              },
              comments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    author: { type: 'string' },
                    text: { type: 'string' },
                  },
                  required: ['author', 'text'],
                },
              },
            },
            required: [
              'title',
              'caption',
              'creatorName',
              'creatorHandle',
              'soundName',
              'category',
              'sceneType',
              'palette',
              'memeLines',
              'tags',
              'comments',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'لم يصل رد كامل من الذكاء الاصطناعي، حاول مرة ثانية.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const hexRegex = /^#[0-9a-fA-F]{6}$/;
      const rawPalette = Array.isArray(parsed.palette) ? parsed.palette.map(String) : [];
      const palette: [string, string, string] = [
        hexRegex.test(rawPalette[0] || '') ? rawPalette[0] : '#FF2E5B',
        hexRegex.test(rawPalette[1] || '') ? rawPalette[1] : '#FACC15',
        hexRegex.test(rawPalette[2] || '') ? rawPalette[2] : '#18181D',
      ];

      const rawScene = String(parsed.sceneType || 'meme_bounce');
      const sceneType = ALLOWED_AI_SCENES.has(rawScene) ? rawScene : 'meme_bounce';
      const rawCategory = String(parsed.category || 'comedy');
      const category = ALLOWED_AI_CATEGORIES.has(rawCategory) ? rawCategory : 'comedy';

      res.json({
        title: String(parsed.title || rawPrompt.slice(0, 60)).slice(0, 80),
        caption: String(parsed.caption || rawPrompt).slice(0, 180),
        creatorName: String(parsed.creatorName || 'مخرج لَفَّة الذكي').slice(0, 40),
        creatorHandle: String(parsed.creatorHandle || '@laffa_ai')
          .replace(/[^a-zA-Z0-9_@]/g, '')
          .slice(0, 28) || '@laffa_ai',
        soundName: String(parsed.soundName || 'إيقاع لَفَّة الذكي').slice(0, 60),
        category,
        sceneType,
        palette,
        memeLines: Array.isArray(parsed.memeLines)
          ? parsed.memeLines.map((x) => String(x).trim().slice(0, 90)).filter(Boolean).slice(0, 5)
          : [rawPrompt.slice(0, 80)],
        quizPrompt: typeof parsed.quizPrompt === 'string' ? parsed.quizPrompt.slice(0, 80) : undefined,
        tags: Array.isArray(parsed.tags)
          ? parsed.tags.map((x) => String(x).replace('#', '').trim().slice(0, 24)).filter(Boolean).slice(0, 6)
          : ['ذكاء_اصطناعي'],
        comments: Array.isArray(parsed.comments)
          ? parsed.comments.slice(0, 3).map((c) => {
              const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
              return {
                author: String(obj.author || 'متابع').slice(0, 30),
                text: String(obj.text || 'رهيب!').slice(0, 140),
              };
            })
          : [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('AI Reel generation failed:', msg);
      res.status(500).json({
        error: 'تعذّر توليد الريلز حالياً. تحقق من الاتصال أو حاول مرة أخرى.',
      });
    }
  });

  const server = http.createServer(app);
  const wssParty = new WebSocketServer({ noServer: true });
  const wssChat = new WebSocketServer({ noServer: true });

  // ----- Real-Time Instagram DM Chat State (/ws/chat) -----
  interface ChatReelPayload {
    id: string;
    title: string;
    caption: string;
    creatorName: string;
    creatorHandle: string;
    creatorAvatarColor: string;
    coverImage?: string;
    videoUrl?: string;
    sceneType: string;
    durationSec: number;
  }

  interface ServerChatReaction {
    emoji: string;
    userId: string;
    userName: string;
  }

  interface ServerChatMessage {
    id: string;
    roomId: string;
    senderId: string;
    senderName: string;
    senderHandle: string;
    senderColor: string;
    senderPhoto?: string;
    text: string;
    reel?: ChatReelPayload;
    reactions: ServerChatReaction[];
    createdAt: number;
  }

  interface ServerChatRoom {
    id: string;
    title: string;
    kind: 'public' | 'private' | 'dm';
    code?: string;
    messages: ServerChatMessage[];
    clients: Map<WebSocket, { userId: string; name: string }>;
    createdAt: number;
  }

  const chatRooms = new Map<string, ServerChatRoom>();
  chatRooms.set('general', {
    id: 'general',
    title: 'الدردشة العامة',
    kind: 'public',
    messages: [],
    clients: new Map(),
    createdAt: Date.now(),
  });

  const ALLOWED_REACTIONS = new Set(['❤️', '😂', '🔥', '😮', '👏', '😢']);

  function sanitizeRoomId(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  }

  function generateChatCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 40; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      if (!chatRooms.has(`room_${code}`)) return code;
    }
    return `CH${Math.floor(1000 + Math.random() * 8999)}`;
  }

  function sanitizeReelPayload(raw: unknown): ChatReelPayload | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const obj = raw as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 100) : '';
    if (!id) return undefined;
    const coverImage =
      typeof obj.coverImage === 'string' && /^https?:\/\//i.test(obj.coverImage)
        ? obj.coverImage.slice(0, 500)
        : undefined;
    const videoUrl =
      typeof obj.videoUrl === 'string' && /^https?:\/\//i.test(obj.videoUrl)
        ? obj.videoUrl.slice(0, 500)
        : undefined;
    return {
      id,
      title: String(obj.title || 'ريلز').slice(0, 100),
      caption: String(obj.caption || '').slice(0, 220),
      creatorName: String(obj.creatorName || 'مستخدم').slice(0, 48),
      creatorHandle: String(obj.creatorHandle || '@laffa').slice(0, 36),
      creatorAvatarColor:
        typeof obj.creatorAvatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.creatorAvatarColor)
          ? obj.creatorAvatarColor
          : '#FF2E5B',
      ...(coverImage ? { coverImage } : {}),
      ...(videoUrl ? { videoUrl } : {}),
      sceneType: String(obj.sceneType || 'video_url').slice(0, 32),
      durationSec: Math.max(1, Math.min(180, Math.round(Number(obj.durationSec || 15)))),
    };
  }

  function broadcastToChatRoom(room: ServerChatRoom, payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const client of room.clients.keys()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  function serializeChatRoomMeta(room: ServerChatRoom) {
    return {
      id: room.id,
      title: room.title,
      kind: room.kind,
      code: room.code,
      onlineCount: room.clients.size,
      lastMessage: room.messages.length > 0 ? room.messages[room.messages.length - 1] : undefined,
      createdAt: room.createdAt,
    };
  }

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/ws/party') {
      wssParty.handleUpgrade(request, socket, head, (ws) => {
        wssParty.emit('connection', ws, request);
      });
    } else if (urlPath === '/ws/chat') {
      wssChat.handleUpgrade(request, socket, head, (ws) => {
        wssChat.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wssChat.on('connection', (ws) => {
    const joinedRooms = new Set<string>();
    let clientUserId = '';
    let clientName = 'مستخدم';

    const leaveRoom = (roomId: string) => {
      const room = chatRooms.get(roomId);
      if (!room) return;
      room.clients.delete(ws);
      joinedRooms.delete(roomId);
      broadcastToChatRoom(room, {
        type: 'chat:room_meta',
        room: serializeChatRoomMeta(room),
      });
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'chat:identify') {
        clientUserId =
          typeof msg.userId === 'string' && msg.userId.trim()
            ? msg.userId.trim().slice(0, 64)
            : `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        clientName = sanitizeName(msg.name);
        return;
      }

      if (type === 'chat:create_room') {
        const title =
          typeof msg.title === 'string' && msg.title.trim()
            ? msg.title.trim().slice(0, 40)
            : 'مجموعة جديدة';
        const code = generateChatCode();
        const roomId = `room_${code}`;
        const room: ServerChatRoom = {
          id: roomId,
          title,
          kind: 'private',
          code,
          messages: [],
          clients: new Map(),
          createdAt: Date.now(),
        };
        chatRooms.set(roomId, room);
        room.clients.set(ws, { userId: clientUserId || 'guest', name: clientName });
        joinedRooms.add(roomId);
        sendJson(ws, {
          type: 'chat:joined',
          room: serializeChatRoomMeta(room),
          messages: room.messages,
        });
        return;
      }

      if (type === 'chat:join') {
        let roomId = sanitizeRoomId(msg.roomId);
        const codeRaw = typeof msg.code === 'string' ? msg.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
        if (!roomId && codeRaw) {
          roomId = `room_${codeRaw}`;
        }
        if (!roomId) return;

        let room = chatRooms.get(roomId);
        if (!room) {
          if (msg.kind === 'dm' || roomId.startsWith('dm_')) {
            const title =
              typeof msg.title === 'string' && msg.title.trim()
                ? msg.title.trim().slice(0, 40)
                : 'محادثة خاصة';
            room = {
              id: roomId,
              title,
              kind: 'dm',
              messages: [],
              clients: new Map(),
              createdAt: Date.now(),
            };
            chatRooms.set(roomId, room);
          } else {
            sendJson(ws, {
              type: 'chat:error',
              message: 'الغرفة غير موجودة أو انتهت صلاحيتها',
            });
            return;
          }
        }

        if (typeof msg.userId === 'string' && msg.userId.trim()) {
          clientUserId = msg.userId.trim().slice(0, 64);
        }
        if (typeof msg.name === 'string' && msg.name.trim()) {
          clientName = sanitizeName(msg.name);
        }

        room.clients.set(ws, { userId: clientUserId || 'guest', name: clientName });
        joinedRooms.add(room.id);

        sendJson(ws, {
          type: 'chat:joined',
          room: serializeChatRoomMeta(room),
          messages: room.messages.slice(-120),
        });
        broadcastToChatRoom(room, {
          type: 'chat:room_meta',
          room: serializeChatRoomMeta(room),
        });
        return;
      }

      if (type === 'chat:send') {
        const roomId = sanitizeRoomId(msg.roomId);
        const room = chatRooms.get(roomId);
        if (!room) {
          sendJson(ws, { type: 'chat:error', message: 'الغرفة غير موجودة' });
          return;
        }
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 500) : '';
        const reel = sanitizeReelPayload(msg.reel);
        if (!text && !reel) return;

        const senderId =
          typeof msg.senderId === 'string' && msg.senderId.trim()
            ? msg.senderId.trim().slice(0, 64)
            : clientUserId || `u_${Date.now()}`;
        const senderName = sanitizeName(msg.senderName || clientName);
        const senderHandle =
          typeof msg.senderHandle === 'string' && msg.senderHandle.trim()
            ? msg.senderHandle.trim().slice(0, 32)
            : `@${senderId.slice(0, 6)}`;
        const senderColor =
          typeof msg.senderColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.senderColor)
            ? msg.senderColor
            : PLAYER_COLORS[senderId.length % PLAYER_COLORS.length];
        const senderPhoto =
          typeof msg.senderPhoto === 'string' && /^https?:\/\//i.test(msg.senderPhoto)
            ? msg.senderPhoto.slice(0, 500)
            : undefined;

        const chatMsg: ServerChatMessage = {
          id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          roomId: room.id,
          senderId,
          senderName,
          senderHandle,
          senderColor,
          ...(senderPhoto ? { senderPhoto } : {}),
          text,
          ...(reel ? { reel } : {}),
          reactions: [],
          createdAt: Date.now(),
        };

        room.messages.push(chatMsg);
        if (room.messages.length > 200) {
          room.messages = room.messages.slice(-200);
        }

        if (!room.clients.has(ws)) {
          room.clients.set(ws, { userId: senderId, name: senderName });
          joinedRooms.add(room.id);
        }

        broadcastToChatRoom(room, {
          type: 'chat:message',
          message: chatMsg,
          room: serializeChatRoomMeta(room),
        });
        return;
      }

      if (type === 'chat:react') {
        const roomId = sanitizeRoomId(msg.roomId);
        const room = chatRooms.get(roomId);
        if (!room) return;
        const messageId = typeof msg.messageId === 'string' ? msg.messageId : '';
        const emoji = typeof msg.emoji === 'string' ? msg.emoji : '';
        if (!messageId || !ALLOWED_REACTIONS.has(emoji)) return;

        const target = room.messages.find((m) => m.id === messageId);
        if (!target) return;

        const userId =
          typeof msg.userId === 'string' && msg.userId.trim()
            ? msg.userId.trim().slice(0, 64)
            : clientUserId || 'guest';
        const userName = sanitizeName(msg.userName || clientName);

        const existingIdx = target.reactions.findIndex(
          (r) => r.userId === userId && r.emoji === emoji
        );
        if (existingIdx >= 0) {
          target.reactions.splice(existingIdx, 1);
        } else {
          target.reactions.push({ emoji, userId, userName });
        }

        broadcastToChatRoom(room, {
          type: 'chat:reactions',
          roomId: room.id,
          messageId: target.id,
          reactions: target.reactions,
        });
        return;
      }

      if (type === 'chat:leave') {
        const roomId = sanitizeRoomId(msg.roomId);
        if (roomId) leaveRoom(roomId);
      }
    });

    ws.on('close', () => {
      for (const roomId of Array.from(joinedRooms)) {
        leaveRoom(roomId);
      }
    });
  });

  wssParty.on('connection', (ws) => {
    let currentRoomCode: string | null = null;
    let currentPlayerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        const playerId = typeof msg.playerId === 'string' && msg.playerId.trim() ? msg.playerId.trim().slice(0, 48) : `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const name = sanitizeName(msg.name);
        const zoneRaw = String(msg.zoneId || 'reflex') as FamilyZoneId;
        const zoneId: FamilyZoneId = VALID_ZONES.has(zoneRaw) ? zoneRaw : 'reflex';
        const zoneDef = FAMILY_ZONES.find((z) => z.id === zoneId) || FAMILY_ZONES[0];
        const code = generateRoomCode();

        const room: GameRoom = {
          code,
          hostId: playerId,
          zoneId,
          status: 'lobby',
          seed: Math.floor(Math.random() * 100000) + 1,
          roundIndex: 0,
          totalRounds: zoneDef.rounds,
          roundStartedAt: 0,
          roundFirstCorrectId: null,
          players: new Map(),
          advanceTimer: null,
          cleanupTimer: null,
        };

        room.players.set(playerId, {
          id: playerId,
          name,
          color: PLAYER_COLORS[0],
          score: 0,
          answeredRound: -1,
          lastCorrect: null,
          lastDelta: 0,
          connected: true,
          ws,
        });

        rooms.set(code, room);
        currentRoomCode = code;
        currentPlayerId = playerId;

        sendJson(ws, { type: 'room:joined', code, playerId });
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: 'الغرفة غير موجودة أو انتهت صلاحيتها' });
          return;
        }
        const playerId = typeof msg.playerId === 'string' && msg.playerId.trim() ? msg.playerId.trim().slice(0, 48) : `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const name = sanitizeName(msg.name);

        const existing = room.players.get(playerId);
        if (existing) {
          existing.ws = ws;
          existing.connected = true;
          existing.name = name;
        } else {
          if (room.players.size >= 8) {
            sendJson(ws, { type: 'room:error', message: 'الغرفة ممتلئة (الحد الأقصى 8 لاعبين)' });
            return;
          }
          room.players.set(playerId, {
            id: playerId,
            name,
            color: PLAYER_COLORS[room.players.size % PLAYER_COLORS.length],
            score: 0,
            answeredRound: -1,
            lastCorrect: null,
            lastDelta: 0,
            connected: true,
            ws,
          });
        }

        currentRoomCode = code;
        currentPlayerId = playerId;
        scheduleCleanupIfEmpty(room);
        sendJson(ws, { type: 'room:joined', code, playerId });
        broadcastRoom(room);
        return;
      }

      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;

      if (type === 'room:select_zone') {
        if (room.hostId !== currentPlayerId) return;
        const zoneRaw = String(msg.zoneId || 'reflex') as FamilyZoneId;
        if (!VALID_ZONES.has(zoneRaw)) return;
        const zoneDef = FAMILY_ZONES.find((z) => z.id === zoneRaw) || FAMILY_ZONES[0];
        room.zoneId = zoneRaw;
        room.totalRounds = zoneDef.rounds;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:start' || type === 'room:rematch') {
        if (room.hostId !== currentPlayerId) return;
        if (room.advanceTimer) {
          clearTimeout(room.advanceTimer);
          room.advanceTimer = null;
        }
        const zoneDef = FAMILY_ZONES.find((z) => z.id === room.zoneId) || FAMILY_ZONES[0];
        room.seed = Math.floor(Math.random() * 100000) + 1;
        room.roundIndex = 0;
        room.totalRounds = zoneDef.rounds;
        room.status = 'playing';
        room.roundStartedAt = Date.now();
        room.roundFirstCorrectId = null;
        for (const p of room.players.values()) {
          p.score = 0;
          p.answeredRound = -1;
          p.lastCorrect = null;
          p.lastDelta = 0;
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'room:answer') {
        if (room.status !== 'playing') return;
        const player = room.players.get(currentPlayerId);
        if (!player || player.answeredRound === room.roundIndex) return;

        const choiceIndex = Number(msg.choiceIndex);
        if (!Number.isInteger(choiceIndex)) return;

        const round = buildFamilyRound(room.zoneId, room.roundIndex, room.seed);
        const isCorrect = choiceIndex === round.correctIndex;
        player.answeredRound = room.roundIndex;
        player.lastCorrect = isCorrect;

        if (isCorrect) {
          const elapsedSec = Math.max(0, (Date.now() - room.roundStartedAt) / 1000);
          const speedBonus = Math.max(0, Math.round(10 - elapsedSec * 1.5));
          const firstBonus = room.roundFirstCorrectId ? 0 : 5;
          if (!room.roundFirstCorrectId) room.roundFirstCorrectId = player.id;
          const delta = 15 + speedBonus + firstBonus;
          player.score += delta;
          player.lastDelta = delta;
        } else {
          player.lastDelta = 0;
        }

        const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
        const allAnswered = connectedPlayers.every((p) => p.answeredRound === room.roundIndex);
        if (allAnswered) {
          room.status = 'reveal';
          broadcastRoom(room);
          if (room.advanceTimer) clearTimeout(room.advanceTimer);
          room.advanceTimer = setTimeout(() => advanceOrFinish(room), 1500);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'room:next') {
        if (room.hostId !== currentPlayerId) return;
        if (room.status === 'playing' || room.status === 'reveal') {
          advanceOrFinish(room);
        }
        return;
      }

      if (type === 'room:leave') {
        const player = room.players.get(currentPlayerId);
        if (player) {
          player.connected = false;
          player.ws = null;
        }
        if (room.hostId === currentPlayerId) {
          const nextHost = Array.from(room.players.values()).find((p) => p.connected);
          if (nextHost) room.hostId = nextHost.id;
        }
        scheduleCleanupIfEmpty(room);
        broadcastRoom(room);
        currentRoomCode = null;
        currentPlayerId = null;
      }
    });

    ws.on('close', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (player && player.ws === ws) {
        player.connected = false;
        player.ws = null;
      }
      if (room.hostId === currentPlayerId) {
        const nextHost = Array.from(room.players.values()).find((p) => p.connected);
        if (nextHost) room.hostId = nextHost.id;
      }
      scheduleCleanupIfEmpty(room);
      broadcastRoom(room);
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Laffa Reels server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
