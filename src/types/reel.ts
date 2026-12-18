export type ReelCategory =
  | 'satisfying'
  | 'comedy'
  | 'games'
  | 'races'
  | 'optical'
  | 'challenge'
  | 'uploaded';

export type ReelSceneType =
  | 'bouncing_ring'
  | 'marble_race'
  | 'block_slice'
  | 'subway_dodge'
  | 'domino_spiral'
  | 'meme_bounce'
  | 'vortex_hypno'
  | 'dvd_corner'
  | 'rain_window'
  | 'gravity_crush'
  | 'kinetic_sand'
  | 'reaction_quiz'
  | 'pendulum_wave'
  | 'hydraulic_press'
  | 'spiral_orbit'
  | 'bubble_pop'
  | 'laser_grid'
  | 'color_pour'
  | 'video_url'
  | 'video_blob';

export interface ReelComment {
  id: string;
  author: string;
  handle: string;
  avatarColor: string;
  text: string;
  createdAt: number;
  likes: number;
  likedByMe?: boolean;
  isMine?: boolean;
  replies?: ReelComment[];
}

export interface ReelItem {
  id: string;
  title: string;
  caption: string;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarColor: string;
  verified?: boolean;
  category: ReelCategory;
  categoryLabel: string;
  tags: string[];
  soundName: string;
  durationSec: number;
  sceneType: ReelSceneType;
  palette: [string, string, string];
  coverImage?: string;
  videoUrl?: string;
  blobKey?: string;
  initialLikes: number;
  initialShares: number;
  seed: number;
  memeLines?: string[];
  quizPrompt?: string;
  comments: ReelComment[];
  isUserUploaded?: boolean;
  createdAt: number;
}

export interface WatchRecord {
  reelId: string;
  watchedAt: number;
}

export interface AppStorageState {
  watchedIds: string[];
  watchHistory: WatchRecord[];
  likedIds: string[];
  savedIds: string[];
  followedHandles: string[];
  commentsByReel: Record<string, ReelComment[]>;
  userReels: ReelItem[];
  autoScroll: boolean;
  muted: boolean;
  playbackSpeed: number;
  nextGenIndex: number;
  archivedGeneratedReels: ReelItem[];
  points: number;
  totalGamesPlayed: number;
  unlockedZones: string[];
  rewardedReelIds: string[];
  familyPlayers: string[];
}

export type ActiveTab = 'feed' | 'search' | 'chat' | 'family' | 'add' | 'library';
