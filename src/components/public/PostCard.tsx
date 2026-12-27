'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Globe,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  X,
  ArrowUpRight,
} from 'lucide-react';
import {
  CharacterWithStory,
  CommentWithRelations,
  PostWithRelations,
  REACTION_LIST,
  ReactionKey,
} from '@/types/database';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface PostCardProps {
  post: PostWithRelations;
  userReaction: ReactionKey | null;
  onReact: (postId: string, reaction: ReactionKey) => void;
  userCommentReactions?: Record<string, ReactionKey>;
  onReactComment?: (commentId: string, reaction: ReactionKey) => void;
  onSelectCharacter: (character: CharacterWithStory) => void;
  isDetailView?: boolean;
}

export function PostCard({
  post,
  userReaction,
  onReact,
  userCommentReactions = {},
  onReactComment,
  onSelectCharacter,
  isDetailView = false,
}: PostCardProps) {
  const router = useRouter();
  const [showComments, setShowComments] = useState(
    isDetailView || (post.total_comments > 0 && post.total_comments <= 6)
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const author = post.character;
  const story = author?.story;
  const storyColor = story?.color ?? '#1877F2';

  const totalReactions = REACTION_LIST.reduce(
    (sum, r) => sum + (post.reactions[r.key] ?? 0),
    0
  );

  const topReactions = REACTION_LIST.filter((r) => (post.reactions[r.key] ?? 0) > 0)
    .sort((a, b) => (post.reactions[b.key] ?? 0) - (post.reactions[a.key] ?? 0))
    .slice(0, 3);

  const handleAuthorClick = () => {
    if (author) onSelectCharacter(author);
  };

  const handleContentClick = () => {
    if (isDetailView) return;
    const selection = window.getSelection()?.toString();
    if (selection && selection.length > 0) return;
    router.push(`/post/${post.id}`);
  };

  return (
    <article className="bg-white dark:bg-[#242526] rounded-xl shadow-xs border border-[#E4E6EB] dark:border-[#3A3B3C] overflow-hidden transition-colors">
      {/* Header */}
      <div className="p-4 pb-2.5 flex items-start gap-3">
        <CharacterAvatar
          character={author}
          size="md"
          showOnline
          onClick={author ? handleAuthorClick : undefined}
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={handleAuthorClick}
              className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer text-left leading-snug"
            >
              {author?.name ?? 'Nhân vật ẩn danh'}
            </button>

            {author?.badge && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20 dark:text-[#66A6FF]">
                {author.badge}
              </span>
            )}

            {story && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border"
                style={{
                  backgroundColor: `${storyColor}18`,
                  borderColor: `${storyColor}40`,
                  color: storyColor,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: storyColor }}
                />
                {story.name}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#65676B] dark:text-[#B0B3B8]">
            {isDetailView ? (
              <span>{post.fake_time || 'Vừa xong'}</span>
            ) : (
              <Link
                href={`/post/${post.id}`}
                className="hover:underline"
                title="Mở trang riêng của bài viết này"
              >
                {post.fake_time || 'Vừa xong'}
              </Link>
            )}
            <span>·</span>
            <Globe className="w-3.5 h-3.5" aria-label="Công khai" />
          </div>
        </div>

        {!isDetailView && (
          <Link
            href={`/post/${post.id}`}
            className="shrink-0 p-1.5 rounded-full text-[#65676B] dark:text-[#B0B3B8] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] hover:text-[#1877F2] transition-colors"
            title="Xem riêng bài viết này"
            aria-label="Xem riêng bài viết"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      {/* Content */}
      <div
        onClick={handleContentClick}
        className={`px-4 pb-3 text-[15px] leading-relaxed text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line break-words ${
          !isDetailView
            ? 'cursor-pointer hover:bg-[#F7F8FA]/70 dark:hover:bg-white/[0.02] transition-colors'
            : ''
        }`}
        title={!isDetailView ? 'Bấm để mở riêng bài viết này' : undefined}
      >
        {post.content}
      </div>

      {/* Optional Image */}
      {post.image_url && (
        <div className="bg-black/5 dark:bg-black/30 border-y border-[#E4E6EB] dark:border-[#3A3B3C]">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="w-full block cursor-zoom-in focus:outline-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.image_url}
              alt={`Ảnh đính kèm từ ${author?.name ?? 'bài viết'}`}
              className="w-full max-h-[520px] object-contain mx-auto"
              loading="lazy"
            />
          </button>
        </div>
      )}

      {/* Reaction & Comment Summary */}
      <div className="px-4 py-2.5 flex items-center justify-between text-xs text-[#65676B] dark:text-[#B0B3B8]">
        <div className="flex items-center gap-1.5 min-h-[20px]">
          {topReactions.length > 0 ? (
            <>
              <div className="flex items-center -space-x-1">
                {topReactions.map((r) => (
                  <span
                    key={r.key}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs ring-2 ring-white dark:ring-[#242526]"
                    title={r.label}
                  >
                    {r.emoji}
                  </span>
                ))}
              </div>
              <span className="font-medium ml-1">{totalReactions.toLocaleString('vi-VN')}</span>
            </>
          ) : (
            <span className="text-[12px] opacity-75">Hãy là người đầu tiên thả cảm xúc</span>
          )}
        </div>

        {post.total_comments > 0 && (
          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="hover:underline cursor-pointer font-medium flex items-center gap-1"
          >
            <span>{post.total_comments} bình luận</span>
            {showComments ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* 6-Reaction Interactive Bar */}
      <div className="mx-3 py-1.5 border-y border-[#E4E6EB] dark:border-[#3A3B3C] flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center flex-wrap gap-1 flex-1">
          {REACTION_LIST.map((r) => {
            const count = post.reactions[r.key] ?? 0;
            const isSelected = userReaction === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => onReact(post.id, r.key)}
                title={`${r.label}${isSelected ? ' (bấm lại để bỏ)' : ''}`}
                className={`group flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer active:scale-95 ${
                  isSelected
                    ? 'bg-[#E7F3FF] dark:bg-[#1877F2]/25 ring-1 ring-[#1877F2]/50 text-[#1877F2] dark:text-[#66A6FF]'
                    : 'hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8]'
                }`}
              >
                <span className="text-base leading-none transition-transform group-hover:scale-125">
                  {r.emoji}
                </span>
                {count > 0 && (
                  <span className="tabular-nums font-semibold">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        {post.total_comments > 0 && (
          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#65676B] dark:text-[#B0B3B8] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="hidden sm:inline">{showComments ? 'Ẩn bình luận' : 'Bình luận'}</span>
          </button>
        )}
      </div>

      {/* Comments Section (2-level nested with connecting line) */}
      {post.total_comments > 0 && showComments && (
        <div className="px-4 py-3 space-y-3 bg-[#FAFBFC] dark:bg-[#242526]/60">
          {post.comments.map((comment) => (
            <CommentThread
              key={comment.id}
              comment={comment}
              userCommentReactions={userCommentReactions}
              onReactComment={onReactComment}
              onSelectCharacter={onSelectCharacter}
            />
          ))}
        </div>
      )}

      {/* Lightbox for image */}
      {lightboxOpen && post.image_url && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.image_url}
            alt="Ảnh phóng to"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </article>
  );
}

function CommentThread({
  comment,
  userCommentReactions,
  onReactComment,
  onSelectCharacter,
}: {
  comment: CommentWithRelations;
  userCommentReactions: Record<string, ReactionKey>;
  onReactComment?: (commentId: string, reaction: ReactionKey) => void;
  onSelectCharacter: (character: CharacterWithStory) => void;
}) {
  const hasReplies = comment.replies.length > 0;

  return (
    <div className="relative">
      <div className="flex items-start gap-2.5 relative">
        {hasReplies && (
          <div
            className="absolute left-[15px] top-9 bottom-0 w-[2px] bg-[#D8DADF] dark:bg-[#3E4042]"
            aria-hidden="true"
          />
        )}

        <CharacterAvatar
          character={comment.character}
          size="sm"
          onClick={comment.character ? () => onSelectCharacter(comment.character!) : undefined}
          className="z-10"
        />

        <div className="min-w-0 flex-1">
          <CommentBubble
            comment={comment}
            userReaction={userCommentReactions[comment.id] ?? null}
            onReactComment={onReactComment}
            onSelectCharacter={onSelectCharacter}
          />
        </div>
      </div>

      {hasReplies && (
        <div className="mt-2 ml-[15px] pl-6 space-y-2 relative">
          {comment.replies.map((reply, idx) => {
            const isLast = idx === comment.replies.length - 1;
            return (
              <div key={reply.id} className="relative flex items-start gap-2">
                {!isLast && (
                  <div
                    className="absolute -left-6 top-0 bottom-[-8px] w-[2px] bg-[#D8DADF] dark:bg-[#3E4042]"
                    aria-hidden="true"
                  />
                )}
                <div
                  className="absolute -left-6 top-[-8px] w-5 h-6 border-l-2 border-b-2 border-[#D8DADF] dark:border-[#3E4042] rounded-bl-xl"
                  aria-hidden="true"
                />

                <CharacterAvatar
                  character={reply.character}
                  size="xs"
                  onClick={reply.character ? () => onSelectCharacter(reply.character!) : undefined}
                  className="mt-0.5 z-10"
                />

                <div className="min-w-0 flex-1">
                  <CommentBubble
                    comment={reply}
                    userReaction={userCommentReactions[reply.id] ?? null}
                    onReactComment={onReactComment}
                    onSelectCharacter={onSelectCharacter}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CommentBubble({
  comment,
  userReaction,
  onReactComment,
  onSelectCharacter,
}: {
  comment: CommentWithRelations;
  userReaction: ReactionKey | null;
  onReactComment?: (commentId: string, reaction: ReactionKey) => void;
  onSelectCharacter: (character: CharacterWithStory) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const author = comment.character;
  const storyColor = author?.story?.color;

  const totalReactions = REACTION_LIST.reduce(
    (sum, r) => sum + (comment.reactions?.[r.key] ?? 0),
    0
  );

  const topReactions = REACTION_LIST.filter((r) => (comment.reactions?.[r.key] ?? 0) > 0)
    .sort((a, b) => (comment.reactions?.[b.key] ?? 0) - (comment.reactions?.[a.key] ?? 0))
    .slice(0, 3);

  const activeMeta = userReaction
    ? REACTION_LIST.find((r) => r.key === userReaction) ?? null
    : null;

  const breakdownTooltip = REACTION_LIST.filter((r) => (comment.reactions?.[r.key] ?? 0) > 0)
    .map((r) => `${r.emoji} ${comment.reactions[r.key]}`)
    .join(' · ');

  return (
    <div className="inline-block max-w-full">
      <div className="relative inline-block max-w-full bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-2xl px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => author && onSelectCharacter(author)}
            className="font-semibold text-[13px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer text-left"
          >
            {author?.name ?? 'Nhân vật ẩn danh'}
          </button>

          {storyColor && (
            <span
              className="w-2 h-2 rounded-full inline-block shrink-0"
              style={{ backgroundColor: storyColor }}
              title={author?.story?.name}
            />
          )}

          {author?.badge && (
            <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-white/70 dark:bg-black/25 text-[#65676B] dark:text-[#B0B3B8]">
              {author.badge}
            </span>
          )}
        </div>

        <p className="text-[14px] leading-snug text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line break-words mt-0.5">
          {comment.content}
        </p>

        {totalReactions > 0 && (
          <div
            title={breakdownTooltip}
            className="absolute -bottom-2.5 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white dark:bg-[#242526] shadow-xs border border-[#E4E6EB] dark:border-[#3E4042] text-[11px] font-semibold text-[#65676B] dark:text-[#B0B3B8]"
          >
            <span className="flex items-center -space-x-0.5">
              {topReactions.map((r) => (
                <span key={r.key}>{r.emoji}</span>
              ))}
            </span>
            <span className="tabular-nums">{totalReactions}</span>
          </div>
        )}
      </div>

      {/* Footer: Thời gian + nút thả 6 cảm xúc */}
      <div className="relative mt-1 ml-3 flex items-center gap-3 text-[11px] font-medium text-[#65676B] dark:text-[#B0B3B8]">
        <span>{comment.fake_time || 'Vừa xong'}</span>

        {onReactComment && (
          <div className="relative inline-flex items-center">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="font-bold hover:underline cursor-pointer flex items-center gap-1 transition-colors"
              style={{ color: activeMeta ? activeMeta.color : undefined }}
            >
              {activeMeta ? (
                <>
                  <span>{activeMeta.emoji}</span>
                  <span>{activeMeta.label}</span>
                </>
              ) : (
                <span>Thích</span>
              )}
            </button>

            {pickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setPickerOpen(false)}
                />
                <div className="absolute bottom-full left-0 mb-1.5 z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white dark:bg-[#242526] shadow-lg border border-[#E4E6EB] dark:border-[#3E4042]">
                  {REACTION_LIST.map((r) => {
                    const selected = userReaction === r.key;
                    return (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => {
                          onReactComment(comment.id, r.key);
                          setPickerOpen(false);
                        }}
                        title={`${r.label}${selected ? ' (bấm lại để bỏ)' : ''}`}
                        className={`w-7 h-7 flex items-center justify-center rounded-full text-base transition-transform hover:scale-125 cursor-pointer ${
                          selected ? 'bg-[#E7F3FF] dark:bg-[#1877F2]/25 ring-1 ring-[#1877F2]/50' : ''
                        }`}
                      >
                        {r.emoji}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
