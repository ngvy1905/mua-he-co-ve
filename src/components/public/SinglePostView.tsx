'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Sun,
  Moon,
  SunMedium,
  Shield,
  Link2,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  Character,
  CharacterWithStory,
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
import { PostCard } from '@/components/public/PostCard';
import { CharacterProfileModal } from '@/components/public/CharacterProfileModal';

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

export function SinglePostView() {
  const params = useParams<{ id: string }>();
  const postId = typeof params?.id === 'string' ? params.id : '';

  const { theme, toggleTheme } = useTheme();
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [post, setPost] = useState<PostWithRelations | null>(null);
  const [allPosts, setAllPosts] = useState<PostWithRelations[]>([]);
  const [userReactions, setUserReactions] = useState<Record<string, ReactionKey>>({});
  const [userCommentReactions, setUserCommentReactions] = useState<Record<string, ReactionKey>>({});
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterWithStory | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchPostData = useCallback(async () => {
    if (!isSupabaseConfigured || !postId) {
      setLoading(false);
      return;
    }

    try {
      const [storiesRes, charactersRes, postsRes, commentsRes] = await Promise.all([
        supabase.from('stories').select('*'),
        supabase.from('characters').select('*'),
        supabase.from('posts').select('*').order('created_at', { ascending: false }),
        supabase
          .from('comments')
          .select('*')
          .eq('post_id', postId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
      ]);

      const firstError =
        storiesRes.error || charactersRes.error || postsRes.error || commentsRes.error;
      if (firstError) throw firstError;

      const storyMap = new Map<string, Story>(
        ((storiesRes.data ?? []) as Story[]).map((s) => [s.id, s])
      );

      const charMap = new Map<string, CharacterWithStory>(
        ((charactersRes.data ?? []) as Character[]).map((ch) => [
          ch.id,
          {
            ...ch,
            story: ch.story_id ? storyMap.get(ch.story_id) ?? null : null,
          },
        ])
      );

      const rawPosts = (postsRes.data ?? []) as Post[];
      const targetRawPost = rawPosts.find((p) => p.id === postId);

      const rawComments = (commentsRes.data ?? []) as Comment[];
      const nodeMap = new Map<string, CommentWithRelations>();
      const roots: CommentWithRelations[] = [];

      for (const c of rawComments) {
        nodeMap.set(c.id, {
          ...c,
          reactions: normalizeCommentReactions(c.reactions, c.likes_count),
          character: charMap.get(c.character_id) ?? null,
          replies: [],
        });
      }
      for (const c of rawComments) {
        const node = nodeMap.get(c.id)!;
        if (c.parent_id && nodeMap.has(c.parent_id)) {
          nodeMap.get(c.parent_id)!.replies.push(node);
        } else {
          roots.push(node);
        }
      }

      const enrichedAllPosts: PostWithRelations[] = rawPosts.map((p) => ({
        ...p,
        reactions: normalizeReactions(p.reactions),
        character: charMap.get(p.character_id) ?? null,
        comments: p.id === postId ? roots : [],
        total_comments: p.id === postId ? rawComments.length : 0,
      }));

      setUserReactions(readStoredMap(STORAGE_REACTIONS_KEY));
      setUserCommentReactions(readStoredMap(STORAGE_COMMENT_REACTIONS_KEY));
      setAllPosts(enrichedAllPosts);

      if (!targetRawPost) {
        setPost(null);
        setErrorMessage('Không tìm thấy bài viết này hoặc bài viết đã bị xóa.');
      } else {
        setPost(enrichedAllPosts.find((p) => p.id === postId) ?? null);
        setErrorMessage(null);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không thể tải bài viết từ Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPostData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchPostData]);

  const handleReact = useCallback(
    async (targetPostId: string, reaction: ReactionKey) => {
      if (!isSupabaseConfigured || !post) return;

      const prevReaction = userReactions[targetPostId] ?? null;
      const nextReactionsMap = { ...userReactions };
      if (prevReaction === reaction) {
        delete nextReactionsMap[targetPostId];
      } else {
        nextReactionsMap[targetPostId] = reaction;
      }

      setUserReactions(nextReactionsMap);
      try {
        window.localStorage.setItem(
          STORAGE_REACTIONS_KEY,
          JSON.stringify(nextReactionsMap)
        );
      } catch {
        // Ignore storage errors
      }

      setPost((prev) => {
        if (!prev || prev.id !== targetPostId) return prev;
        const updated = { ...prev.reactions };
        if (prevReaction === reaction) {
          updated[reaction] = Math.max(0, (updated[reaction] ?? 0) - 1);
        } else {
          if (prevReaction) {
            updated[prevReaction] = Math.max(0, (updated[prevReaction] ?? 0) - 1);
          }
          updated[reaction] = (updated[reaction] ?? 0) + 1;
        }
        return { ...prev, reactions: updated };
      });

      try {
        if (prevReaction === reaction) {
          const { data } = await supabase.rpc('increment_post_reaction', {
            p_post_id: targetPostId,
            p_reaction: reaction,
            p_delta: -1,
          });
          if (data) {
            setPost((prev) =>
              prev ? { ...prev, reactions: normalizeReactions(data) } : prev
            );
          }
        } else {
          if (prevReaction) {
            await supabase.rpc('increment_post_reaction', {
              p_post_id: targetPostId,
              p_reaction: prevReaction,
              p_delta: -1,
            });
          }
          const { data } = await supabase.rpc('increment_post_reaction', {
            p_post_id: targetPostId,
            p_reaction: reaction,
            p_delta: 1,
          });
          if (data) {
            setPost((prev) =>
              prev ? { ...prev, reactions: normalizeReactions(data) } : prev
            );
          }
        }
      } catch {
        // Keep optimistic UI
      }
    },
    [post, userReactions]
  );

  const handleReactComment = useCallback(
    async (commentId: string, reaction: ReactionKey) => {
      if (!isSupabaseConfigured || !post) return;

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

      setPost((prev) =>
        prev
          ? {
              ...prev,
              comments: updateCommentReactionsInTree(prev.comments, commentId, (curr) => {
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
            }
          : prev
      );

      try {
        if (prevReaction === reaction) {
          const { data } = await supabase.rpc('increment_comment_reaction', {
            p_comment_id: commentId,
            p_reaction: reaction,
            p_delta: -1,
          });
          if (data) {
            setPost((prev) =>
              prev
                ? {
                    ...prev,
                    comments: updateCommentReactionsInTree(prev.comments, commentId, () =>
                      normalizeReactions(data)
                    ),
                  }
                : prev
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
            setPost((prev) =>
              prev
                ? {
                    ...prev,
                    comments: updateCommentReactionsInTree(prev.comments, commentId, () =>
                      normalizeReactions(data)
                    ),
                  }
                : prev
            );
          }
        }
      } catch {
        // Keep optimistic UI
      }
    },
    [post, userCommentReactions]
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 h-14 bg-white dark:bg-[#242526] border-b border-[#E4E6EB] dark:border-[#3A3B3C] shadow-2xs">
        <div className="max-w-[960px] h-full mx-auto px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-xs sm:text-sm font-semibold text-[#050505] dark:text-[#E4E6EB] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-[#1877F2]" />
              <span>Bảng tin</span>
            </Link>

            <Link href="/" className="hidden sm:flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1877F2] to-[#00A3FF] flex items-center justify-center text-white shrink-0">
                <SunMedium className="w-4 h-4" />
              </div>
              <span className="font-bold text-[15px] text-[#1877F2] truncate">
                Mùa hè có Ve
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-[#66A6FF] hover:bg-[#D4E9FF] text-xs font-semibold transition-colors cursor-pointer"
              title="Sao chép đường dẫn bài viết này"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Đã copy link</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copy link bài</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] flex items-center justify-center text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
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
              className="w-9 h-9 sm:w-auto sm:px-3 sm:py-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#050505] dark:text-[#E4E6EB]"
              title="Trang quản trị"
            >
              <Shield className="w-3.5 h-3.5 text-[#1877F2]" />
              <span className="hidden sm:inline">Quản trị</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Single Post Container */}
      <main className="flex-1 max-w-[680px] w-full mx-auto px-3 sm:px-4 py-6">
        {loading ? (
          <div className="bg-white dark:bg-[#242526] rounded-xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] animate-pulse space-y-3">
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
        ) : errorMessage || !post ? (
          <div className="bg-white dark:bg-[#242526] rounded-2xl p-8 text-center border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-3">
            <AlertCircle className="w-10 h-10 mx-auto text-amber-500" />
            <h1 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
              {errorMessage || 'Không tìm thấy bài viết'}
            </h1>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay về Bảng tin
            </Link>
          </div>
        ) : (
          <PostCard
            post={post}
            userReaction={userReactions[post.id] ?? null}
            onReact={handleReact}
            userCommentReactions={userCommentReactions}
            onReactComment={handleReactComment}
            onSelectCharacter={setSelectedCharacter}
            isDetailView
          />
        )}
      </main>

      <CharacterProfileModal
        character={selectedCharacter}
        posts={allPosts}
        onClose={() => setSelectedCharacter(null)}
      />
    </div>
  );
}
