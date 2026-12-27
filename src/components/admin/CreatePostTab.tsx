'use client';

import React, { useMemo, useState } from 'react';
import {
  Send,
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  MessageSquareText,
  Loader2,
  CornerDownRight,
} from 'lucide-react';
import {
  CharacterWithStory,
  DEFAULT_REACTIONS,
  REACTION_LIST,
  ReactionKey,
  ReactionsMap,
} from '@/types/database';
import { parseCommentScript } from '@/lib/parsers';
import { supabase } from '@/lib/supabase';

interface CreatePostTabProps {
  characters: CharacterWithStory[];
  onCreated: () => Promise<void>;
}

const FAKE_TIME_SUGGESTIONS = ['Vừa xong', '5 phút trước', '1 giờ trước', 'Giờ Tý', 'Nửa đêm', 'Hôm qua'];

export function CreatePostTab({ characters, onCreated }: CreatePostTabProps) {
  const [characterId, setCharacterId] = useState(characters[0]?.id ?? '');
  const [content, setContent] = useState('');
  const [fakeTime, setFakeTime] = useState('Vừa xong');
  const [imageUrl, setImageUrl] = useState('');
  const [reactions, setReactions] = useState<ReactionsMap>({ ...DEFAULT_REACTIONS });
  const [commentScript, setCommentScript] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const effectiveCharId =
    characters.some((c) => c.id === characterId)
      ? characterId
      : characters[0]?.id ?? '';

  const parsedComments = useMemo(
    () => parseCommentScript(commentScript, characters),
    [commentScript, characters]
  );

  const handleReactionChange = (key: ReactionKey, value: string) => {
    const num = Math.max(0, parseInt(value || '0', 10) || 0);
    setReactions((prev) => ({ ...prev, [key]: num }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!effectiveCharId) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng tạo ít nhất 1 nhân vật ở tab "Nhân vật & Import JSON" trước khi đăng bài.',
      });
      return;
    }

    if (!content.trim()) {
      setStatusMessage({ type: 'error', text: 'Nội dung bài viết không được để trống.' });
      return;
    }

    if (commentScript.trim() && parsedComments.errors.length > 0) {
      setStatusMessage({
        type: 'error',
        text: 'Kịch bản bình luận đang có lỗi cú pháp hoặc tên nhân vật chưa tồn tại. Hãy sửa các dòng báo đỏ bên dưới trước khi đăng.',
      });
      return;
    }

    setSubmitting(true);
    try {
      // 1. Tạo bài viết
      const { data: postData, error: postError } = await supabase
        .from('posts')
        .insert({
          character_id: effectiveCharId,
          content: content.trim(),
          image_url: imageUrl.trim(),
          fake_time: fakeTime.trim() || 'Vừa xong',
          reactions,
        })
        .select('id')
        .single();

      if (postError || !postData) {
        throw postError ?? new Error('Không thể lưu bài viết.');
      }

      // 2. Tạo bình luận 2 cấp theo đúng thứ tự kịch bản
      const insertedIds = new Map<number, string>();

      for (let i = 0; i < parsedComments.items.length; i++) {
        const item = parsedComments.items[i];
        const parentId =
          item.isReply && item.parentIndex !== null
            ? insertedIds.get(item.parentIndex) ?? null
            : null;

        const { data: cmtData, error: cmtError } = await supabase
          .from('comments')
          .insert({
            post_id: postData.id,
            parent_id: parentId,
            character_id: item.characterId,
            content: item.content,
            likes_count: item.likesCount,
            fake_time: item.fakeTime,
            sort_order: i,
          })
          .select('id')
          .single();

        if (cmtError || !cmtData) {
          throw cmtError ?? new Error(`Lỗi khi lưu bình luận dòng ${item.line}.`);
        }

        insertedIds.set(i, cmtData.id);
      }

      // Reset form
      setContent('');
      setImageUrl('');
      setFakeTime('Vừa xong');
      setReactions({ ...DEFAULT_REACTIONS });
      setCommentScript('');
      setStatusMessage({
        type: 'success',
        text: `Đã đăng bài viết thành công${
          parsedComments.items.length > 0
            ? ` kèm ${parsedComments.items.length} bình luận!`
            : '!'
        }`,
      });
      await onCreated();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi đăng bài.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Post Details */}
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            1. Thông tin bài đăng
          </h2>

          {/* Character selector */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Nhân vật đăng bài <span className="text-red-500">*</span>
            </label>
            <select
              value={effectiveCharId}
              onChange={(e) => setCharacterId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            >
              {characters.length === 0 ? (
                <option value="">— Chưa có nhân vật nào —</option>
              ) : (
                characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} {ch.story ? `(${ch.story.name})` : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Content */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Nội dung bài viết <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhân vật hôm nay muốn than thở hay kể chuyện gì nào..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>

          {/* Fake time */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Thời gian giả lập
            </label>
            <input
              type="text"
              value={fakeTime}
              onChange={(e) => setFakeTime(e.target.value)}
              placeholder="VD: Vừa xong, Giờ Tý, 2 giờ trước..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {FAKE_TIME_SUGGESTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFakeTime(t)}
                  className="px-2.5 py-1 rounded-full text-xs bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E7F3FF] hover:text-[#1877F2] dark:hover:bg-[#1877F2]/20 text-[#65676B] dark:text-[#B0B3B8] cursor-pointer"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Image URL */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB] flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-[#1877F2]" />
              Link ảnh đính kèm (tùy chọn)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
            {imageUrl.trim() && (
              <div className="mt-2 rounded-xl overflow-hidden border border-[#E4E6EB] dark:border-[#3A3B3C] bg-black/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl.trim()}
                  alt="Xem trước ảnh đính kèm"
                  className="max-h-48 w-full object-contain"
                />
              </div>
            )}
          </div>

          {/* Initial 6 reactions */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Số cảm xúc ban đầu (tùy chọn)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {REACTION_LIST.map((r) => (
                <div
                  key={r.key}
                  className="flex flex-col items-center p-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]"
                >
                  <span className="text-lg mb-1" title={r.label}>
                    {r.emoji}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={reactions[r.key]}
                    onChange={(e) => handleReactionChange(r.key, e.target.value)}
                    className="w-full text-center text-xs font-semibold bg-white dark:bg-[#242526] rounded-lg py-1 text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT: Quick Comment Script */}
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-[#1877F2]" />
              2. Dán nhanh kịch bản bình luận
            </h2>
            {parsedComments.items.length > 0 && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#E7F3FF] text-[#1877F2] dark:bg-[#1877F2]/20">
                {parsedComments.items.length} bình luận
              </span>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/70 text-xs text-[#65676B] dark:text-[#B0B3B8] space-y-1">
            <p className="font-semibold text-[#050505] dark:text-[#E4E6EB]">Cú pháp mỗi dòng:</p>
            <p>
              • Bình luận gốc:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                Tên Nhân Vật: Nội dung | Số like | Thời gian
              </code>
            </p>
            <p>
              • Trả lời (reply) cho bình luận gốc phía trên:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                -&gt; Tên Nhân Vật: Nội dung | Số like | Thời gian
              </code>
            </p>
          </div>

          <textarea
            rows={10}
            value={commentScript}
            onChange={(e) => setCommentScript(e.target.value)}
            placeholder={`Ngụy Vô Tiện: Ai rủ đi uống Thiên Tử Tiếu không? | 25 | 10 phút trước\n-> Lam Vong Cơ: Cấm rượu. | 42 | 9 phút trước\n-> Giang Trừng: Cút về mà chép gia quy! | 18 | 8 phút trước`}
            className="w-full flex-1 px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
          />

          {/* Errors */}
          {parsedComments.errors.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-1">
              <p className="text-xs font-bold text-red-700 dark:text-red-300">
                Phát hiện {parsedComments.errors.length} lỗi trong kịch bản bình luận:
              </p>
              <ul className="text-xs text-red-600 dark:text-red-300 space-y-0.5 list-disc pl-4">
                {parsedComments.errors.map((err, idx) => (
                  <li key={idx}>
                    Dòng {err.line}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Parsed preview */}
          {parsedComments.items.length > 0 && parsedComments.errors.length === 0 && (
            <div className="p-3 rounded-xl bg-[#FAFBFC] dark:bg-[#1C1D1E] border border-[#E4E6EB] dark:border-[#3A3B3C] max-h-48 overflow-y-auto space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                ✓ Kịch bản hợp lệ — Xem nhanh cấu trúc:
              </p>
              {parsedComments.items.map((item, idx) => (
                <div
                  key={idx}
                  className={`text-xs flex items-start gap-1.5 ${
                    item.isReply ? 'ml-5 text-[#65676B] dark:text-[#B0B3B8]' : 'text-[#050505] dark:text-[#E4E6EB]'
                  }`}
                >
                  {item.isReply && <CornerDownRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#1877F2]" />}
                  <span className="font-semibold">{item.characterName}:</span>
                  <span className="truncate flex-1">{item.content}</span>
                  <span className="shrink-0 opacity-75">
                    👍{item.likesCount} · {item.fakeTime}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || (Boolean(commentScript.trim()) && parsedComments.errors.length > 0)}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang đăng bài...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              Đăng bài lên Bảng tin
            </>
          )}
        </button>
      </div>
    </form>
  );
}
