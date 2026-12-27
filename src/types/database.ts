export type ReactionKey = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export type ReactionsMap = Record<ReactionKey, number>;

export interface ReactionMeta {
  key: ReactionKey;
  emoji: string;
  label: string;
  color: string;
}

export const REACTION_LIST: ReactionMeta[] = [
  { key: 'like', emoji: '👍', label: 'Thích', color: '#1877F2' },
  { key: 'love', emoji: '❤️', label: 'Yêu thích', color: '#F33E58' },
  { key: 'haha', emoji: '😆', label: 'Haha', color: '#F7B125' },
  { key: 'wow', emoji: '😮', label: 'Wow', color: '#F7B125' },
  { key: 'sad', emoji: '😢', label: 'Buồn', color: '#F7B125' },
  { key: 'angry', emoji: '😡', label: 'Phẫn nộ', color: '#E9710F' },
];

export const DEFAULT_REACTIONS: ReactionsMap = {
  like: 0,
  love: 0,
  haha: 0,
  wow: 0,
  sad: 0,
  angry: 0,
};

export const STORY_COLOR_PRESETS = [
  '#1877F2', // Xanh Facebook
  '#E11D48', // Đỏ hoa hồng
  '#7C3AED', // Tím mộng mơ
  '#059669', // Xanh ngọc lục bảo
  '#D97706', // Vàng hổ phách
  '#0891B2', // Xanh biển sâu
  '#DB2777', // Hồng cánh sen
  '#4F46E5', // Chàm
  '#EA580C', // Cam hoàng hôn
  '#0D9488', // Xanh mòng két
];

export interface Story {
  id: string;
  name: string;
  color: string;
  description: string;
  created_at: string;
}

export interface Character {
  id: string;
  story_id: string | null;
  name: string;
  avatar_url: string;
  badge: string;
  bio: string;
  is_online: boolean;
  created_at: string;
}

export interface CharacterWithStory extends Character {
  story?: Story | null;
}

export interface Post {
  id: string;
  character_id: string;
  content: string;
  image_url: string;
  fake_time: string;
  reactions: ReactionsMap;
  created_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  parent_id: string | null;
  character_id: string;
  content: string;
  likes_count: number;
  reactions?: ReactionsMap;
  fake_time: string;
  sort_order: number;
  created_at: string;
}

export interface CommentWithRelations extends Omit<Comment, 'reactions'> {
  reactions: ReactionsMap;
  character?: CharacterWithStory | null;
  replies: CommentWithRelations[];
}

export interface PostWithRelations extends Post {
  character?: CharacterWithStory | null;
  comments: CommentWithRelations[];
  total_comments: number;
}

export interface ChatRoom {
  id: string;
  title: string;
  description: string;
  room_type: 'group' | 'direct';
  pov_character_id: string | null;
  avatar_url: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  room_id: string;
  character_id: string | null;
  message_type: 'text' | 'system' | 'timestamp';
  content: string;
  is_right: boolean;
  sort_order: number;
  created_at: string;
}

export interface ChatMessageWithCharacter extends ChatMessage {
  character?: CharacterWithStory | null;
}

export interface ChatRoomWithMessages extends ChatRoom {
  messages: ChatMessageWithCharacter[];
  pov_character?: CharacterWithStory | null;
}
