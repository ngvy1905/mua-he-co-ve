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
  FileJson,
  Sparkles,
  PenSquare,
} from 'lucide-react';
import {
  CharacterWithStory,
  DEFAULT_REACTIONS,
  REACTION_LIST,
  ReactionKey,
  ReactionsMap,
} from '@/types/database';
import { parseCommentScript, parsePostsImportJson } from '@/lib/parsers';
import { supabase } from '@/lib/supabase';

interface CreatePostTabProps {
  characters: CharacterWithStory[];
  onCreated: () => Promise<void>;
}

const FAKE_TIME_SUGGESTIONS = ['Vừa xong', '5 phút trước', '1 giờ trước', 'Giờ Tý', 'Nửa đêm', 'Hôm qua'];

export function CreatePostTab({ characters, onCreated }: CreatePostTabProps) {
  const [mode, setMode] = useState<'single' | 'json'>('single');

  // Single post state
  const [characterId, setCharacterId] = useState(characters[0]?.id ?? '');
  const [content, setContent] = useState('');
  const [fakeTime, setFakeTime] = useState('Vừa xong');
  const [imageUrl, setImageUrl] = useState('');
  const [reactions, setReactions] = useState<ReactionsMap>({ ...DEFAULT_REACTIONS });
  const [commentScript, setCommentScript] = useState('');

  // Bulk JSON state
  const [jsonInput, setJsonInput] = useState('');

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

  const parsedBulkPosts = useMemo(
    () => parsePostsImportJson(jsonInput, characters),
    [jsonInput, characters]
  );

  const handleLoadSampleJson = () => {
    const c1 = characters[0]?.name ?? 'Tên Nhân Vật 1';
    const c2 = characters[1]?.name ?? c1;
    const c3 = characters[2]?.name ?? c2;

    const sample = [
      {
        author: c1,
        content: 'Hôm nay trời nóng quá, có ai đi uống trà đá không?',
        fake_time: 'Vừa xong',
        image_url: '',
        reactions: { like: 18, love: 9, haha: 12, wow: 0, sad: 0, angry: 0 },
        comments: [
          {
            author: c2,
            content: 'Đi liền, chờ 5 phút!',
            reactions: { love: 10, haha: 5 },
            fake_time: '2 phút trước',
            replies: [
              {
                author: c1,
                content: 'Nhớ mang ví nha bạn hiền.',
                reactions: { haha: 14, like: 3 },
                fake_time: '1 phút trước',
              },
            ],
          },
          {
            author: c3,
            content: 'Cho đi ké với!',
            likes: 4,
            fake_time: 'Vừa xong',
          },
        ],
      },
      {
        author: c2,
        content: 'Bài viết thứ 2: cũng hỗ trợ viết bình luận dạng kịch bản rút gọn kèm đủ 6 cảm xúc!',
        fake_time: 'Giờ Tý',
        reactions: { like: 25, haha: 30 },
        comments: `${c1}: Đỉnh quá bạn ơi! | 😆12 ❤️8 | 5 phút trước\n-> ${c2}: Quá khen rồi. | 👍5 ❤️4 | 3 phút trước`,
      },
    ];

    setJsonInput(JSON.stringify(sample, null, 2));
  };

  const handleReactionChange = (key: ReactionKey, value: string) => {
    const num = Math.max(0, parseInt(value || '0', 10) || 0);
    setReactions((prev) => ({ ...prev, [key]: num }));
  };

  const handleSubmitSingle = async (e: React.FormEvent) => {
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
            reactions: item.reactions,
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

  const handleBulkImportPosts = async () => {
    setStatusMessage(null);
    if (parsedBulkPosts.errors.length > 0 || parsedBulkPosts.items.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng sửa hết các lỗi màu đỏ trước khi nạp hàng loạt bài viết.',
      });
      return;
    }

    setSubmitting(true);
    try {
      let totalInsertedComments = 0;

      for (const post of parsedBulkPosts.items) {
        const { data: postData, error: postError } = await supabase
          .from('posts')
          .insert({
            character_id: post.characterId,
            content: post.content,
            image_url: post.imageUrl,
            fake_time: post.fakeTime,
            reactions: post.reactions,
          })
          .select('id')
          .single();

        if (postError || !postData) {
          throw postError ?? new Error(`Không thể lưu bài viết của ${post.characterName}.`);
        }

        let sortOrder = 0;
        for (const rootCmt of post.comments) {
          const { data: rootRow, error: rootErr } = await supabase
            .from('comments')
            .insert({
              post_id: postData.id,
              parent_id: null,
              character_id: rootCmt.characterId,
              content: rootCmt.content,
              likes_count: rootCmt.likesCount,
              reactions: rootCmt.reactions,
              fake_time: rootCmt.fakeTime,
              sort_order: sortOrder++,
            })
            .select('id')
            .single();

          if (rootErr || !rootRow) {
            throw rootErr ?? new Error('Lỗi khi lưu bình luận gốc.');
          }
          totalInsertedComments++;

          if (rootCmt.replies.length > 0) {
            const replyRows = rootCmt.replies.map((r) => ({
              post_id: postData.id,
              parent_id: rootRow.id,
              character_id: r.characterId,
              content: r.content,
              likes_count: r.likesCount,
              reactions: r.reactions,
              fake_time: r.fakeTime,
              sort_order: sortOrder++,
            }));

            const { error: replyErr } = await supabase.from('comments').insert(replyRows);
            if (replyErr) throw replyErr;
            totalInsertedComments += replyRows.length;
          }
        }
      }

      const count = parsedBulkPosts.items.length;
      setJsonInput('');
      setStatusMessage({
        type: 'success',
        text: `Đã import thành công ${count} bài viết kèm ${totalInsertedComments} bình luận lên Bảng tin!`,
      });
      await onCreated();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi import bài viết.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#242526] border border-[#E4E6EB] dark:border-[#3A3B3C]">
        <button
          type="button"
          onClick={() => {
            setMode('single');
            setStatusMessage(null);
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'single'
              ? 'bg-[#1877F2] text-white'
              : 'text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white'
          }`}
        >
          <PenSquare className="w-4 h-4" />
          Đăng lẻ 1 bài
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('json');
            setStatusMessage(null);
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'json'
              ? 'bg-[#1877F2] text-white'
              : 'text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white'
          }`}
        >
          <FileJson className="w-4 h-4" />
          Import JSON hàng loạt
        </button>
      </div>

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

      {mode === 'single' ? (
        <form onSubmit={handleSubmitSingle} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LEFT: Post Details */}
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
                1. Thông tin bài đăng
              </h2>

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
                <p className="font-semibold text-[#050505] dark:text-[#E4E6EB]">Cú pháp mỗi dòng (hỗ trợ đủ 6 cảm xúc):</p>
                <p>
                  • Bình luận gốc:{' '}
                  <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                    Tên Nhân Vật: Nội dung | 😆20 ❤️10 | Thời gian
                  </code>
                </p>
                <p>
                  • Trả lời (reply):{' '}
                  <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                    -&gt; Tên Nhân Vật: Nội dung | 15 | Thời gian
                  </code>{' '}
                  <span className="opacity-80">(ghi số như <code>15</code> tự hiểu là 👍15)</span>
                </p>
              </div>

              <textarea
                rows={10}
                value={commentScript}
                onChange={(e) => setCommentScript(e.target.value)}
                placeholder={`Ngụy Vô Tiện: Ai rủ đi uống Thiên Tử Tiếu không? | 25 | 10 phút trước\n-> Lam Vong Cơ: Cấm rượu. | 42 | 9 phút trước\n-> Giang Trừng: Cút về mà chép gia quy! | 18 | 8 phút trước`}
                className="w-full flex-1 px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />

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
                        {REACTION_LIST.filter((r) => item.reactions[r.key] > 0)
                          .map((r) => `${r.emoji}${item.reactions[r.key]}`)
                          .join(' ') || '👍0'}{' '}
                        · {item.fakeTime}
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
      ) : (
        /* BULK JSON POSTS IMPORT */
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
                <FileJson className="w-4 h-4 text-[#1877F2]" />
                Import hàng loạt bài viết & bình luận bằng JSON
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
                Dán mảng JSON gồm nhiều bài viết (hỗ trợ cả cảm xúc, ảnh, bình luận gốc + trả lời 2 cấp). Nhân vật cần được thêm trước ở tab Nhân vật.
              </p>
            </div>

            <button
              type="button"
              onClick={handleLoadSampleJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-[#66A6FF] text-xs font-semibold hover:bg-[#D4E9FF] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Điền JSON mẫu
            </button>
          </div>

          <textarea
            rows={14}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='Dán mảng JSON các bài viết vào đây... Bấm "Điền JSON mẫu" ở góc phải để xem cấu trúc chuẩn.'
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs sm:text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
          />

          {parsedBulkPosts.missingCharacters.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-1.5">
              <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Các nhân vật chưa có trong hệ thống (cần thêm trước):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {parsedBulkPosts.missingCharacters.map((name) => (
                  <span
                    key={name}
                    className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200 text-xs font-semibold"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {parsedBulkPosts.errors.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 max-h-44 overflow-y-auto space-y-1">
              <p className="text-xs font-bold text-red-700 dark:text-red-300">
                Phát hiện {parsedBulkPosts.errors.length} lỗi:
              </p>
              <ul className="text-xs text-red-600 dark:text-red-300 space-y-0.5 list-disc pl-4">
                {parsedBulkPosts.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {parsedBulkPosts.items.length > 0 && parsedBulkPosts.errors.length === 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                ✓ JSON hợp lệ! Sẵn sàng đăng {parsedBulkPosts.items.length} bài viết (tổng{' '}
                {parsedBulkPosts.items.reduce((s, p) => s + p.totalComments, 0)} bình luận):
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {parsedBulkPosts.items.map((p, idx) => {
                  const totalCmtReacts = p.comments.reduce(
                    (sum, c) =>
                      sum +
                      c.likesCount +
                      c.replies.reduce((rs, r) => rs + r.likesCount, 0),
                    0
                  );
                  return (
                    <div
                      key={idx}
                      className="text-xs bg-white dark:bg-[#242526] px-3 py-2 rounded-lg border border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#050505] dark:text-[#E4E6EB]">
                          #{idx + 1} {p.characterName}
                        </span>{' '}
                        <span className="text-[#65676B] dark:text-[#B0B3B8]">
                          ({p.fakeTime}): {p.content.slice(0, 70)}
                          {p.content.length > 70 ? '...' : ''}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[#1877F2]">
                        {p.totalComments} bình luận · {totalCmtReacts} cảm xúc BL
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={
                submitting ||
                parsedBulkPosts.errors.length > 0 ||
                parsedBulkPosts.items.length === 0
              }
              onClick={() => void handleBulkImportPosts()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang nạp bài viết...
                </>
              ) : (
                <>
                  <FileJson className="w-4 h-4" />
                  Nạp hàng loạt {parsedBulkPosts.items.length > 0 ? `(${parsedBulkPosts.items.length} bài)` : 'bài viết'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
