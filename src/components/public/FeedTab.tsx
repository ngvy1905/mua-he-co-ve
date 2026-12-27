'use client';

import React, { useMemo, useState } from 'react';
import { Search, BookOpen, Sparkles, Users, X } from 'lucide-react';
import {
  CharacterWithStory,
  PostWithRelations,
  ReactionKey,
  Story,
} from '@/types/database';
import { PostCard } from '@/components/public/PostCard';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface FeedTabProps {
  posts: PostWithRelations[];
  stories: Story[];
  characters: CharacterWithStory[];
  userReactions: Record<string, ReactionKey>;
  onReact: (postId: string, reaction: ReactionKey) => void;
  userCommentReactions: Record<string, ReactionKey>;
  onReactComment: (commentId: string, reaction: ReactionKey) => void;
  onSelectCharacter: (character: CharacterWithStory) => void;
}

export function FeedTab({
  posts,
  stories,
  characters,
  userReactions,
  onReact,
  userCommentReactions,
  onReactComment,
  onSelectCharacter,
}: FeedTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStoryId, setSelectedStoryId] = useState<string>('all');

  const postCountByStory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      const sid = post.character?.story_id;
      if (sid) counts.set(sid, (counts.get(sid) ?? 0) + 1);
    }
    return counts;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (selectedStoryId !== 'all' && post.character?.story_id !== selectedStoryId) {
        return false;
      }
      if (!q) return true;

      const inPost =
        post.content.toLowerCase().includes(q) ||
        (post.character?.name ?? '').toLowerCase().includes(q) ||
        (post.character?.badge ?? '').toLowerCase().includes(q) ||
        (post.character?.story?.name ?? '').toLowerCase().includes(q);

      if (inPost) return true;

      return post.comments.some(
        (c) =>
          c.content.toLowerCase().includes(q) ||
          (c.character?.name ?? '').toLowerCase().includes(q) ||
          c.replies.some(
            (r) =>
              r.content.toLowerCase().includes(q) ||
              (r.character?.name ?? '').toLowerCase().includes(q)
          )
      );
    });
  }, [posts, selectedStoryId, searchQuery]);

  const activeCharacters = useMemo(() => {
    return [...characters].sort((a, b) => {
      if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [characters]);

  const onlineCount = useMemo(
    () => characters.filter((c) => c.is_online).length,
    [characters]
  );

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-4 py-4 lg:py-5">
      {/* Mobile Search & Story Filter Strip */}
      <div className="lg:hidden mb-4 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm bài viết, nhân vật, bộ truyện..."
            className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white dark:bg-[#242526] border border-[#E4E6EB] dark:border-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B] dark:placeholder:text-[#B0B3B8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505] dark:hover:text-white cursor-pointer"
              aria-label="Xóa tìm kiếm"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedStoryId('all')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              selectedStoryId === 'all'
                ? 'bg-[#1877F2] text-white'
                : 'bg-white dark:bg-[#242526] text-[#050505] dark:text-[#E4E6EB] border border-[#E4E6EB] dark:border-[#3A3B3C]'
            }`}
          >
            Tất cả ({posts.length})
          </button>
          {stories.map((story) => {
            const active = selectedStoryId === story.id;
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => setSelectedStoryId(story.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-white dark:bg-[#242526] text-[#050505] dark:text-[#E4E6EB] border border-[#E4E6EB] dark:border-[#3A3B3C]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? '#ffffff' : story.color }}
                />
                <span>{story.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop 3-column Facebook Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,660px)_270px] justify-center gap-5 items-start">
        {/* LEFT COLUMN: Search + Story Filters */}
        <aside className="hidden lg:block sticky top-[72px] space-y-4 max-h-[calc(100vh-88px)] overflow-y-auto pr-1">
          <div className="bg-white dark:bg-[#242526] rounded-xl p-3.5 border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm trên Mùa hè có Ve..."
                className="w-full pl-9 pr-8 py-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B] dark:placeholder:text-[#B0B3B8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#050505] dark:hover:text-white cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#242526] rounded-xl p-3 border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs">
            <div className="px-2 pb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#65676B] dark:text-[#B0B3B8]">
              <BookOpen className="w-3.5 h-3.5 text-[#1877F2]" />
              <span>Lọc theo bộ truyện</span>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setSelectedStoryId('all')}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  selectedStoryId === 'all'
                    ? 'bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-[#66A6FF]'
                    : 'text-[#050505] dark:text-[#E4E6EB] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Sparkles className="w-4 h-4 shrink-0 text-[#1877F2]" />
                  <span className="truncate">Tất cả bộ truyện</span>
                </span>
                <span className="text-xs opacity-70 tabular-nums">{posts.length}</span>
              </button>

              {stories.map((story) => {
                const isSelected = selectedStoryId === story.id;
                const count = postCountByStory.get(story.id) ?? 0;
                return (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => setSelectedStoryId(story.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-[#66A6FF]'
                        : 'text-[#050505] dark:text-[#E4E6EB] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white dark:ring-[#242526]"
                        style={{ backgroundColor: story.color }}
                      />
                      <span className="truncate">{story.name}</span>
                    </span>
                    <span className="text-xs opacity-70 tabular-nums ml-2">{count}</span>
                  </button>
                );
              })}

              {stories.length === 0 && (
                <p className="px-2.5 py-3 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                  Chưa có bộ truyện nào.
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER COLUMN: Posts Feed */}
        <section className="space-y-4 min-w-0">
          {filteredPosts.length > 0 ? (
            filteredPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                userReaction={userReactions[post.id] ?? null}
                onReact={onReact}
                userCommentReactions={userCommentReactions}
                onReactComment={onReactComment}
                onSelectCharacter={onSelectCharacter}
              />
            ))
          ) : (
            <div className="bg-white dark:bg-[#242526] rounded-xl p-10 text-center border border-[#E4E6EB] dark:border-[#3A3B3C]">
              <p className="text-base font-semibold text-[#050505] dark:text-[#E4E6EB]">
                {posts.length === 0
                  ? 'Bảng tin chưa có bài viết nào'
                  : 'Không tìm thấy bài viết phù hợp'}
              </p>
              <p className="mt-1.5 text-sm text-[#65676B] dark:text-[#B0B3B8]">
                {posts.length === 0
                  ? 'Vào trang Quản trị (/admin) để đăng bài viết crossover đầu tiên cho Mùa hè có Ve nhé!'
                  : 'Hãy thử đổi từ khóa tìm kiếm hoặc chọn "Tất cả bộ truyện".'}
              </p>
              {(searchQuery || selectedStoryId !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedStoryId('all');
                  }}
                  className="mt-4 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-medium cursor-pointer"
                >
                  Xem lại tất cả bài viết
                </button>
              )}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Online Characters */}
        <aside className="hidden lg:block sticky top-[72px] space-y-4 max-h-[calc(100vh-88px)] overflow-y-auto pl-1">
          <div className="bg-white dark:bg-[#242526] rounded-xl p-3 border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs">
            <div className="px-2 pb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#65676B] dark:text-[#B0B3B8]">
                <Users className="w-3.5 h-3.5 text-emerald-500" />
                <span>Đang hoạt động</span>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                {onlineCount}
              </span>
            </div>

            <div className="space-y-0.5">
              {activeCharacters.map((char) => (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => onSelectCharacter(char)}
                  className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] transition-colors text-left cursor-pointer"
                >
                  <CharacterAvatar character={char} size="sm" showOnline />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                      {char.name}
                    </p>
                    {char.story && (
                      <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] truncate flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: char.story.color }}
                        />
                        <span className="truncate">{char.story.name}</span>
                      </p>
                    )}
                  </div>
                </button>
              ))}

              {activeCharacters.length === 0 && (
                <p className="px-2 py-4 text-xs text-[#65676B] dark:text-[#B0B3B8] text-center">
                  Chưa có nhân vật nào trong thế giới này.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
