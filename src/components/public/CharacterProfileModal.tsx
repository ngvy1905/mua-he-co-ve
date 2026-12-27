'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { X, BookOpen, Globe, MessageCircle, ArrowUpRight } from 'lucide-react';
import {
  CharacterWithStory,
  PostWithRelations,
  REACTION_LIST,
} from '@/types/database';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface CharacterProfileModalProps {
  character: CharacterWithStory | null;
  posts: PostWithRelations[];
  onClose: () => void;
}

export function CharacterProfileModal({
  character,
  posts,
  onClose,
}: CharacterProfileModalProps) {
  useEffect(() => {
    if (!character) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [character, onClose]);

  if (!character) return null;

  const storyColor = character.story?.color ?? '#1877F2';
  const charPosts = posts.filter((p) => p.character_id === character.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#242526] rounded-2xl shadow-2xl border border-[#E4E6EB] dark:border-[#3A3B3C] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cover Header */}
        <div
          className="h-36 sm:h-44 relative shrink-0"
          style={{
            background: `linear-gradient(135deg, ${storyColor} 0%, ${storyColor}cc 55%, #1877F2aa 100%)`,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-2 rounded-full bg-black/35 hover:bg-black/55 text-white transition-colors cursor-pointer"
            aria-label="Đóng hồ sơ"
          >
            <X className="w-5 h-5" />
          </button>

          {character.story && (
            <div className="absolute bottom-3 right-4 px-3 py-1 rounded-full bg-black/35 backdrop-blur-xs text-white text-xs font-medium flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{character.story.name}</span>
            </div>
          )}
        </div>

        {/* Scrollable Profile Body */}
        <div className="overflow-y-auto flex-1">
          {/* Avatar + Identity */}
          <div className="px-5 pb-4 border-b border-[#E4E6EB] dark:border-[#3A3B3C]">
            <div className="-mt-12 sm:-mt-14 mb-3 flex items-end justify-between gap-3">
              <CharacterAvatar
                character={character}
                size="xl"
                showOnline
                className="ring-4 ring-white dark:ring-[#242526]"
              />
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  character.is_online
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8]'
                }`}
              >
                {character.is_online ? '● Đang hoạt động' : 'Ngoại tuyến'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-[#050505] dark:text-[#E4E6EB]">
                {character.name}
              </h2>
              {character.badge && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-[#66A6FF]">
                  {character.badge}
                </span>
              )}
            </div>

            {character.story && (
              <p className="mt-1 text-sm font-medium flex items-center gap-1.5 text-[#65676B] dark:text-[#B0B3B8]">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: storyColor }}
                />
                <span>Thuộc bộ truyện: {character.story.name}</span>
              </p>
            )}

            {character.bio ? (
              <p className="mt-3 text-sm leading-relaxed text-[#050505] dark:text-[#E4E6EB] bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 rounded-xl p-3 whitespace-pre-line">
                {character.bio}
              </p>
            ) : (
              <p className="mt-2 text-xs italic text-[#65676B] dark:text-[#B0B3B8]">
                Nhân vật này chưa cập nhật tiểu sử.
              </p>
            )}
          </div>

          {/* Character's Posts */}
          <div className="p-5 bg-[#F0F2F5]/60 dark:bg-[#18191A]/60 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#65676B] dark:text-[#B0B3B8]">
              Bài viết đã đăng ({charPosts.length})
            </h3>

            {charPosts.length > 0 ? (
              charPosts.map((post) => {
                const totalReactions = REACTION_LIST.reduce(
                  (sum, r) => sum + (post.reactions[r.key] ?? 0),
                  0
                );
                return (
                  <Link
                    key={post.id}
                    href={`/post/${post.id}`}
                    onClick={onClose}
                    className="block bg-white dark:bg-[#242526] rounded-xl p-4 border border-[#E4E6EB] dark:border-[#3A3B3C] hover:border-[#1877F2]/60 transition-colors space-y-2.5 group"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#050505] dark:text-[#E4E6EB]">
                          {character.name}
                        </span>
                        <span>·</span>
                        <span>{post.fake_time}</span>
                        <Globe className="w-3 h-3" />
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[#1877F2] font-medium opacity-80 group-hover:opacity-100">
                        Xem riêng
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line break-words">
                      {post.content}
                    </p>

                    {post.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.image_url}
                        alt="Ảnh bài viết"
                        className="w-full max-h-72 object-contain rounded-lg bg-black/5 dark:bg-black/30"
                        loading="lazy"
                      />
                    )}

                    <div className="pt-2 border-t border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between text-xs text-[#65676B] dark:text-[#B0B3B8]">
                      <div className="flex items-center gap-1.5">
                        {REACTION_LIST.filter((r) => (post.reactions[r.key] ?? 0) > 0)
                          .slice(0, 3)
                          .map((r) => (
                            <span key={r.key}>{r.emoji}</span>
                          ))}
                        <span>{totalReactions} cảm xúc</span>
                      </div>
                      <span className="flex items-center gap-1">
                        <MessageCircle className="w-3.5 h-3.5" />
                        {post.total_comments} bình luận
                      </span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="bg-white dark:bg-[#242526] rounded-xl p-6 text-center text-sm text-[#65676B] dark:text-[#B0B3B8] border border-[#E4E6EB] dark:border-[#3A3B3C]">
                {character.name} chưa đăng bài viết nào trên bảng tin.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
