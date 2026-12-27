'use client';

import React, { useMemo, useState } from 'react';
import { Search, FileText, X } from 'lucide-react';
import { CharacterWithStory, PostWithRelations, Story } from '@/types/database';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface CharactersTabProps {
  characters: CharacterWithStory[];
  stories: Story[];
  posts: PostWithRelations[];
  onSelectCharacter: (character: CharacterWithStory) => void;
}

export function CharactersTab({
  characters,
  stories,
  posts,
  onSelectCharacter,
}: CharactersTabProps) {
  const [search, setSearch] = useState('');
  const [selectedStoryId, setSelectedStoryId] = useState<string>('all');

  const postCountByChar = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of posts) {
      map.set(p.character_id, (map.get(p.character_id) ?? 0) + 1);
    }
    return map;
  }, [posts]);

  const filteredCharacters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((c) => {
      if (selectedStoryId !== 'all' && c.story_id !== selectedStoryId) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.badge.toLowerCase().includes(q) ||
        c.bio.toLowerCase().includes(q) ||
        (c.story?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [characters, search, selectedStoryId]);

  return (
    <div className="max-w-[1180px] mx-auto px-3 sm:px-4 py-5 space-y-5">
      {/* Header + Filters */}
      <div className="bg-white dark:bg-[#242526] rounded-xl p-4 border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
              Danh sách nhân vật ({filteredCharacters.length})
            </h2>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">
              Bấm vào bất kỳ nhân vật nào để xem trang cá nhân và bài viết đã đăng.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên nhân vật, danh hiệu..."
              className="w-full pl-9 pr-8 py-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B] dark:placeholder:text-[#B0B3B8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65676B] cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedStoryId('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              selectedStoryId === 'all'
                ? 'bg-[#1877F2] text-white'
                : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50]'
            }`}
          >
            Tất cả ({characters.length})
          </button>
          {stories.map((story) => {
            const active = selectedStoryId === story.id;
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => setSelectedStoryId(story.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#ffffff' : story.color }}
                />
                <span>{story.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Character Grid */}
      {filteredCharacters.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredCharacters.map((char) => {
            const storyColor = char.story?.color ?? '#1877F2';
            const postCount = postCountByChar.get(char.id) ?? 0;

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => onSelectCharacter(char)}
                className="group text-left bg-white dark:bg-[#242526] rounded-xl overflow-hidden border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col"
              >
                {/* Cover Banner */}
                <div
                  className="h-20 w-full relative"
                  style={{
                    background: `linear-gradient(135deg, ${storyColor} 0%, ${storyColor}99 100%)`,
                  }}
                />

                <div className="px-4 pb-4 flex-1 flex flex-col">
                  <div className="-mt-8 mb-2.5">
                    <CharacterAvatar
                      character={char}
                      size="lg"
                      showOnline
                      className="ring-4 ring-white dark:ring-[#242526]"
                    />
                  </div>

                  <h3 className="font-bold text-[15px] text-[#050505] dark:text-[#E4E6EB] group-hover:text-[#1877F2] transition-colors truncate">
                    {char.name}
                  </h3>

                  {char.badge && (
                    <span className="mt-1 self-start inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-[#66A6FF]">
                      {char.badge}
                    </span>
                  )}

                  {char.story && (
                    <p className="mt-1.5 text-xs font-medium flex items-center gap-1.5 text-[#65676B] dark:text-[#B0B3B8]">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: storyColor }}
                      />
                      <span className="truncate">{char.story.name}</span>
                    </p>
                  )}

                  {char.bio && (
                    <p className="mt-2 text-xs text-[#65676B] dark:text-[#B0B3B8] line-clamp-2 flex-1">
                      {char.bio}
                    </p>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between text-xs text-[#65676B] dark:text-[#B0B3B8]">
                    <span className="flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      {postCount} bài viết
                    </span>
                    <span className="text-[#1877F2] font-semibold">Xem hồ sơ →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#242526] rounded-xl p-10 text-center border border-[#E4E6EB] dark:border-[#3A3B3C]">
          <p className="text-sm font-medium text-[#65676B] dark:text-[#B0B3B8]">
            Chưa có nhân vật nào phù hợp với bộ lọc.
          </p>
        </div>
      )}
    </div>
  );
}
