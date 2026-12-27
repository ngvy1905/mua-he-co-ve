'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Home,
  MessageCircle,
  Users,
  Sun,
  Moon,
  Shield,
  RefreshCw,
  AlertCircle,
  SunMedium,
} from 'lucide-react';
import {
  Character,
  CharacterWithStory,
  ChatMessage,
  ChatRoom,
  ChatRoomWithMessages,
  Comment,
  CommentWithRelations,
  Post,
  PostWithRelations,
  ReactionKey,
  Story,
} from '@/types/database';
import {
  isSupabaseConfigured,
  normalizeCommentReactions,
  normalizeReactions,
  supabase,
} from '@/lib/supabase';
import { useTheme } from '@/components/ThemeProvider';
import { FeedTab } from '@/components/public/FeedTab';
import { ChatTab } from '@/components/public/ChatTab';
import { CharactersTab } from '@/components/public/CharactersTab';
import { CharacterProfileModal } from '@/components/public/CharacterProfileModal';

type PublicTab = 'feed' | 'chat' | 'characters';

const STORAGE_REACTIONS_KEY = 'mhcv-user-reactions';
const STORAGE_COMMENT_REACTIONS_KEY = 'mhcv-user-comment-reactions';

function readStoredMap(key: string): Record<string, ReactionKey> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function updateCommentReactionsInTree(
  comments: CommentWithRelations[],
  commentId: string,
  updater: (prev: CommentWithRelations['reactions']) => CommentWithRelations['reactions']
): CommentWithRelations[] {
  return comments.map((c) => {
    if (c.id === commentId) {
      return { ...c, reactions: updater(c.reactions) };
    }
    if (c.replies.length > 0) {
      return {
        ...c,
        replies: c.replies.map((r) =>
          r.id === commentId ? { ...r, reactions: updater(r.reactions) } : r
        ),
      };
    }
    return c;
  });
}

export function PublicApp() {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<PublicTab>('feed');
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [stories, setStories] = useState<Story[]>([]);
  const [characters, setCharacters] = useState<CharacterWithStory[]>([]);
  const [posts, setPosts] = useState<PostWithRelations[]>([]);
  const [chatRooms, setChatRooms] = useState<ChatRoomWithMessages[]>([]);
  const [userReactions, setUserReactions] = useState<Record<string, ReactionKey>>({});
  const [userCommentReactions, setUserCommentReactions] = useState<Record<string, ReactionKey>>({});
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterWithStory | null>(null);

  const fetchAllData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      return;
    }

    try {
      const [
        storiesRes,
        charactersRes,
        postsRes,
        commentsRes,
        roomsRes,
        messagesRes,
      ] = await Promise.all([
        supabase.from('stories').select('*').order('name', { ascending: true }),
        supabase.from('characters').select('*').order('name', { ascending: true }),
        supabase.from('posts').select('*').order('created_at', { ascending: false }),
        supabase
          .from('comments')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase.from('chat_rooms').select('*').order('created_at', { ascending: false }),
        supabase
          .from('chat_messages')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
      ]);

      const firstError =
        storiesRes.error ||
        charactersRes.error ||
        postsRes.error ||
        commentsRes.error ||
        roomsRes.error ||
        messagesRes.error;

      if (firstError) {
        throw firstError;
      }

      const storyList = (storiesRes.data ?? []) as Story[];
      const storyMap = new Map<string, Story>(storyList.map((s) => [s.id, s]));

      const charList: CharacterWithStory[] = ((charactersRes.data ?? []) as Character[]).map(
        (ch) => ({
          ...ch,
          story: ch.story_id ? storyMap.get(ch.story_id) ?? null : null,
        })
      );
      const charMap = new Map<string, CharacterWithStory>(charList.map((c) => [c.id, c]));

      // Build 2-level nested comments per post
      const rawComments = (commentsRes.data ?? []) as Comment[];
      const commentsByPost = new Map<string, Comment[]>();
      for (const c of rawComments) {
        const list = commentsByPost.get(c.post_id) ?? [];
        list.push(c);
        commentsByPost.set(c.post_id, list);
      }

      const postList: PostWithRelations[] = ((postsRes.data ?? []) as Post[]).map((post) => {
        const postComments = commentsByPost.get(post.id) ?? [];
        const nodeMap = new Map<string, CommentWithRelations>();
        const roots: CommentWithRelations[] = [];

        for (const c of postComments) {
          nodeMap.set(c.id, {
            ...c,
            reactions: normalizeCommentReactions(c.reactions, c.likes_count),
            character: charMap.get(c.character_id) ?? null,
            replies: [],
          });
        }

        for (const c of postComments) {
          const node = nodeMap.get(c.id)!;
          if (c.parent_id && nodeMap.has(c.parent_id)) {
            nodeMap.get(c.parent_id)!.replies.push(node);
          } else {
            roots.push(node);
          }
        }

        return {
          ...post,
          reactions: normalizeReactions(post.reactions),
          character: charMap.get(post.character_id) ?? null,
          comments: roots,
          total_comments: postComments.length,
        };
      });

      // Build chat rooms with messages
      const rawMessages = (messagesRes.data ?? []) as ChatMessage[];
      const messagesByRoom = new Map<string, ChatMessage[]>();
      for (const m of rawMessages) {
        const list = messagesByRoom.get(m.room_id) ?? [];
        list.push(m);
        messagesByRoom.set(m.room_id, list);
      }

      const roomList: ChatRoomWithMessages[] = ((roomsRes.data ?? []) as ChatRoom[]).map(
        (room) => ({
          ...room,
          pov_character: room.pov_character_id
            ? charMap.get(room.pov_character_id) ?? null
            : null,
          messages: (messagesByRoom.get(room.id) ?? []).map((msg) => ({
            ...msg,
            character: msg.character_id ? charMap.get(msg.character_id) ?? null : null,
          })),
        })
      );

      setUserReactions(readStoredMap(STORAGE_REACTIONS_KEY));
      setUserCommentReactions(readStoredMap(STORAGE_COMMENT_REACTIONS_KEY));
      setStories(storyList);
      setCharacters(charList);
      setPosts(postList);
      setChatRooms(roomList);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu từ Supabase. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAllData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchAllData]);

  const handleRetry = () => {
    setLoading(true);
    setErrorMessage(null);
    void fetchAllData();
  };

  const handleReact = useCallback(
    async (postId: string, reaction: ReactionKey) => {
      if (!isSupabaseConfigured) return;

      const prevReaction = userReactions[postId] ?? null;
      const nextReactionsMap = { ...userReactions };

      if (prevReaction === reaction) {
        delete nextReactionsMap[postId];
      } else {
        nextReactionsMap[postId] = reaction;
      }

      setUserReactions(nextReactionsMap);
      try {
        window.localStorage.setItem(
          STORAGE_REACTIONS_KEY,
          JSON.stringify(nextReactionsMap)
        );
      } catch {
        // Ignore storage errors in private mode
      }

      // Optimistic update
      setPosts((prevPosts) =>
        prevPosts.map((p) => {
          if (p.id !== postId) return p;
          const updated = { ...p.reactions };
          if (prevReaction === reaction) {
            updated[reaction] = Math.max(0, (updated[reaction] ?? 0) - 1);
          } else {
            if (prevReaction) {
              updated[prevReaction] = Math.max(0, (updated[prevReaction] ?? 0) - 1);
            }
            updated[reaction] = (updated[reaction] ?? 0) + 1;
          }
          return { ...p, reactions: updated };
        })
      );

      // Persist securely via Supabase RPC
      try {
        if (prevReaction === reaction) {
          const { data } = await supabase.rpc('increment_post_reaction', {
            p_post_id: postId,
            p_reaction: reaction,
            p_delta: -1,
          });
          if (data) {
            setPosts((prev) =>
              prev.map((p) =>
                p.id === postId ? { ...p, reactions: normalizeReactions(data) } : p
              )
            );
          }
        } else {
          if (prevReaction) {
            await supabase.rpc('increment_post_reaction', {
              p_post_id: postId,
              p_reaction: prevReaction,
              p_delta: -1,
            });
          }
          const { data } = await supabase.rpc('increment_post_reaction', {
            p_post_id: postId,
            p_reaction: reaction,
            p_delta: 1,
          });
          if (data) {
            setPosts((prev) =>
              prev.map((p) =>
                p.id === postId ? { ...p, reactions: normalizeReactions(data) } : p
              )
            );
          }
        }
      } catch {
        // Keep optimistic UI or re-sync on next refresh
      }
    },
    [userReactions]
  );

  const handleReactComment = useCallback(
    async (commentId: string, reaction: ReactionKey) => {
      if (!isSupabaseConfigured) return;

      const prevReaction = userCommentReactions[commentId] ?? null;
      const nextMap = { ...userCommentReactions };
      if (prevReaction === reaction) {
        delete nextMap[commentId];
      } else {
        nextMap[commentId] = reaction;
      }

      setUserCommentReactions(nextMap);
      try {
        window.localStorage.setItem(
          STORAGE_COMMENT_REACTIONS_KEY,
          JSON.stringify(nextMap)
        );
      } catch {
        // Ignore storage errors
      }

      setPosts((prevPosts) =>
        prevPosts.map((p) => ({
          ...p,
          comments: updateCommentReactionsInTree(p.comments, commentId, (curr) => {
            const updated = { ...curr };
            if (prevReaction === reaction) {
              updated[reaction] = Math.max(0, (updated[reaction] ?? 0) - 1);
            } else {
              if (prevReaction) {
                updated[prevReaction] = Math.max(0, (updated[prevReaction] ?? 0) - 1);
              }
              updated[reaction] = (updated[reaction] ?? 0) + 1;
            }
            return updated;
          }),
        }))
      );

      try {
        if (prevReaction === reaction) {
          const { data } = await supabase.rpc('increment_comment_reaction', {
            p_comment_id: commentId,
            p_reaction: reaction,
            p_delta: -1,
          });
          if (data) {
            setPosts((prevPosts) =>
              prevPosts.map((p) => ({
                ...p,
                comments: updateCommentReactionsInTree(p.comments, commentId, () =>
                  normalizeReactions(data)
                ),
              }))
            );
          }
        } else {
          if (prevReaction) {
            await supabase.rpc('increment_comment_reaction', {
              p_comment_id: commentId,
              p_reaction: prevReaction,
              p_delta: -1,
            });
          }
          const { data } = await supabase.rpc('increment_comment_reaction', {
            p_comment_id: commentId,
            p_reaction: reaction,
            p_delta: 1,
          });
          if (data) {
            setPosts((prevPosts) =>
              prevPosts.map((p) => ({
                ...p,
                comments: updateCommentReactionsInTree(p.comments, commentId, () =>
                  normalizeReactions(data)
                ),
              }))
            );
          }
        }
      } catch {
        // Keep optimistic UI
      }
    },
    [userCommentReactions]
  );

  const navItems: { id: PublicTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'feed', label: 'Bảng tin', icon: <Home className="w-5 h-5" /> },
    {
      id: 'chat',
      label: 'Phòng chat',
      icon: <MessageCircle className="w-5 h-5" />,
      badge: chatRooms.length > 0 ? chatRooms.length : undefined,
    },
    { id: 'characters', label: 'Nhân vật', icon: <Users className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Facebook-style Top Navbar */}
      <header className="sticky top-0 z-40 h-14 bg-white dark:bg-[#242526] border-b border-[#E4E6EB] dark:border-[#3A3B3C] shadow-2xs">
        <div className="max-w-[1360px] h-full mx-auto px-3 sm:px-4 flex items-center justify-between gap-2">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2 shrink-0 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1877F2] to-[#00A3FF] flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform">
              <SunMedium className="w-5 h-5" />
            </div>
            <div className="text-left leading-tight">
              <span className="block font-bold text-[15px] sm:text-[17px] tracking-tight text-[#1877F2]">
                Mùa hè có Ve
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-[#65676B] dark:text-[#B0B3B8]">
                Social Media AU
              </span>
            </div>
          </button>

          {/* Center Tabs */}
          <nav className="flex items-center h-full gap-1 sm:gap-2" aria-label="Điều hướng chính">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative h-full px-3 sm:px-6 flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#1877F2]'
                      : 'text-[#65676B] dark:text-[#B0B3B8] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] rounded-lg my-1.5 h-[calc(100%-12px)]'
                  }`}
                >
                  {item.icon}
                  <span className="hidden md:inline">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="hidden lg:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#1877F2]/15 text-[#1877F2] dark:text-[#66A6FF] text-[10px] font-bold">
                      {item.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-1 right-1 h-[3px] rounded-t-full bg-[#1877F2]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] flex items-center justify-center text-[#050505] dark:text-[#E4E6EB] transition-colors cursor-pointer"
              title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label="Chuyển đổi Sáng/Tối"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#1877F2]" />
              )}
            </button>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-xs font-semibold text-[#050505] dark:text-[#E4E6EB] transition-colors"
              title="Trang quản trị cho dịch giả"
            >
              <Shield className="w-3.5 h-3.5 text-[#1877F2]" />
              <span className="hidden sm:inline">Quản trị</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {!isSupabaseConfigured ? (
          <div className="max-w-xl mx-auto px-4 py-14">
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs space-y-3 text-center">
              <AlertCircle className="w-10 h-10 mx-auto text-amber-500" />
              <h2 className="text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
                Chưa kết nối Supabase
              </h2>
              <p className="text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Website đã sẵn sàng nhưng cần cấu hình 2 khóa{' '}
                <code className="px-1.5 py-0.5 rounded bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{' '}
                và{' '}
                <code className="px-1.5 py-0.5 rounded bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>{' '}
                trong tệp <code className="text-xs font-semibold">.env.local</code>.
              </p>
            </div>
          </div>
        ) : loading ? (
          <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white dark:bg-[#242526] rounded-xl p-4 border border-[#E4E6EB] dark:border-[#3A3B3C] animate-pulse space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#E4E6EB] dark:bg-[#3A3B3C]" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-36 rounded bg-[#E4E6EB] dark:bg-[#3A3B3C]" />
                    <div className="h-2.5 w-20 rounded bg-[#E4E6EB] dark:bg-[#3A3B3C]" />
                  </div>
                </div>
                <div className="h-4 w-full rounded bg-[#E4E6EB] dark:bg-[#3A3B3C]" />
                <div className="h-4 w-4/5 rounded bg-[#E4E6EB] dark:bg-[#3A3B3C]" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <div className="max-w-xl mx-auto px-4 py-14">
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-6 border border-red-200 dark:border-red-900/50 text-center space-y-3">
              <AlertCircle className="w-10 h-10 mx-auto text-red-500" />
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
                Có lỗi khi tải dữ liệu
              </h2>
              <p className="text-sm text-[#65676B] dark:text-[#B0B3B8]">{errorMessage}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-medium cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Thử lại
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'feed' && (
              <FeedTab
                posts={posts}
                stories={stories}
                characters={characters}
                userReactions={userReactions}
                onReact={handleReact}
                userCommentReactions={userCommentReactions}
                onReactComment={handleReactComment}
                onSelectCharacter={setSelectedCharacter}
              />
            )}

            {activeTab === 'chat' && (
              <ChatTab
                rooms={chatRooms}
                onSelectCharacter={setSelectedCharacter}
              />
            )}

            {activeTab === 'characters' && (
              <CharactersTab
                characters={characters}
                stories={stories}
                posts={posts}
                onSelectCharacter={setSelectedCharacter}
              />
            )}
          </>
        )}
      </main>

      {/* Shared Character Profile Modal */}
      <CharacterProfileModal
        character={selectedCharacter}
        posts={posts}
        onClose={() => setSelectedCharacter(null)}
      />
    </div>
  );
}
