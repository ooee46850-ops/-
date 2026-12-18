export interface SharedReelPreview {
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

export interface ChatReaction {
  emoji: string;
  userId: string;
  userName: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderColor: string;
  senderPhoto?: string;
  text: string;
  reel?: SharedReelPreview;
  reactions: ChatReaction[];
  createdAt: number;
}

export interface ChatRoomSummary {
  id: string;
  title: string;
  kind: 'public' | 'private' | 'dm';
  code?: string;
  onlineCount: number;
  lastMessage?: ChatMessage;
  createdAt: number;
}
