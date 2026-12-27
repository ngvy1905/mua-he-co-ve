'use client';

import React, { useMemo, useState } from 'react';
import {
  MessageSquarePlus,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
} from 'lucide-react';
import { CharacterWithStory } from '@/types/database';
import { parseChatScript } from '@/lib/parsers';
import { supabase } from '@/lib/supabase';

interface CreateChatTabProps {
  characters: CharacterWithStory[];
  onCreated: () => Promise<void>;
}

export function CreateChatTab({ characters, onCreated }: CreateChatTabProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roomType, setRoomType] = useState<'group' | 'direct'>('group');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [povCharacterId, setPovCharacterId] = useState('');
  const [script, setScript] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const parsed = useMemo(
    () => parseChatScript(script, characters, povCharacterId || null),
    [script, characters, povCharacterId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!title.trim()) {
      setStatusMessage({ type: 'error', text: 'Vui lòng nhập tên phòng chat.' });
      return;
    }

    if (parsed.errors.length > 0) {
      setStatusMessage({
        type: 'error',
        text: 'Kịch bản đang có lỗi hoặc chứa tên nhân vật chưa tồn tại. Vui lòng xem chi tiết khung báo lỗi màu đỏ.',
      });
      return;
    }

    if (parsed.messages.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng dán ít nhất 1 dòng tin nhắn trong kịch bản hội thoại.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const { data: roomData, error: roomError } = await supabase
        .from('chat_rooms')
        .insert({
          title: title.trim(),
          description: description.trim(),
          room_type: roomType,
          pov_character_id: povCharacterId || null,
          avatar_url: avatarUrl.trim(),
        })
        .select('id')
        .single();

      if (roomError || !roomData) {
        throw roomError ?? new Error('Không thể tạo phòng chat.');
      }

      const messageRows = parsed.messages.map((msg, idx) => ({
        room_id: roomData.id,
        character_id: msg.characterId,
        message_type: msg.messageType,
        content: msg.content,
        is_right: msg.isRight,
        sort_order: idx,
      }));

      const { error: msgError } = await supabase
        .from('chat_messages')
        .insert(messageRows);

      if (msgError) {
        throw msgError;
      }

      setTitle('');
      setDescription('');
      setAvatarUrl('');
      setPovCharacterId('');
      setScript('');
      setStatusMessage({
        type: 'success',
        text: `Đã tạo phòng chat "${title.trim()}" với ${messageRows.length} tin nhắn!`,
      });
      await onCreated();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo phòng chat.',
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
        {/* LEFT: Room metadata + Script input */}
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            Thông tin phòng chat & Kịch bản
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Tên phòng chat <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Hội Nói Xấu Sư Tôn"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Loại phòng
              </label>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as 'group' | 'direct')}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              >
                <option value="group">Nhóm chat nhiều người</option>
                <option value="direct">Chat riêng 1-1</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Mô tả ngắn (tùy chọn)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="VD: Nơi tụ tập lúc nửa đêm của các đồ đệ"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Nhân vật góc nhìn bên phải (tùy chọn)
              </label>
              <select
                value={povCharacterId}
                onChange={(e) => setPovCharacterId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              >
                <option value="">— Tự đánh dấu bằng dấu &quot;&gt;&quot; —</option>
                {characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Link ảnh đại diện phòng (tùy chọn)
              </label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>
          </div>

          {/* Cheatsheet */}
          <div className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/70 text-xs text-[#65676B] dark:text-[#B0B3B8] space-y-1">
            <p className="font-semibold text-[#050505] dark:text-[#E4E6EB]">Cú pháp kịch bản phòng chat:</p>
            <p>
              • Thông báo hệ thống:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                [Hệ thống]: Ai đó đã đổi tên nhóm
              </code>
            </p>
            <p>
              • Mốc thời gian:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                [23:45]
              </code>{' '}
              hoặc{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                [15 phút sau]
              </code>
            </p>
            <p>
              • Bong bóng bên trái:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                Tên Nhân Vật: Nội dung
              </code>
            </p>
            <p>
              • Bong bóng xanh bên phải:{' '}
              <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                &gt; Tên Nhân Vật: Nội dung
              </code>
            </p>
          </div>

          {/* Script textarea */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Dán kịch bản hội thoại <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={11}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder={`[23:45]\n[Hệ thống]: Ngụy Vô Tiện đã tạo nhóm chat.\nNgụy Vô Tiện: Mọi người ngủ hết chưa?\n> Lam Vong Cơ: Quá giờ Hợi rồi.\n[15 phút sau]\nGiang Trừng: Hai người im lặng cho tôi ngủ!`}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>
        </div>

        {/* RIGHT: Live Parser Validation + Messenger Preview */}
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#1877F2]" />
              Xem trước hội thoại ({parsed.messages.length} dòng)
            </h2>
            {parsed.errors.length === 0 && parsed.messages.length > 0 && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                ✓ Sẵn sàng lưu
              </span>
            )}
          </div>

          {parsed.missingCharacters.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-1.5">
              <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Nhân vật chưa tồn tại trong hệ thống:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {parsed.missingCharacters.map((name) => (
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

          {parsed.errors.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 max-h-40 overflow-y-auto">
              <p className="text-xs font-bold text-red-700 dark:text-red-300 mb-1">
                Chi tiết lỗi ({parsed.errors.length}):
              </p>
              <ul className="text-xs text-red-600 dark:text-red-300 space-y-0.5 list-disc pl-4">
                {parsed.errors.map((err, idx) => (
                  <li key={idx}>
                    Dòng {err.line}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Messenger Preview Box */}
          <div className="flex-1 min-h-[320px] max-h-[520px] overflow-y-auto rounded-xl bg-[#F8F9FA] dark:bg-[#1C1D1E] border border-[#E4E6EB] dark:border-[#3A3B3C] p-4 space-y-2.5">
            {parsed.messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#65676B] dark:text-[#B0B3B8] text-center px-6">
                Dán kịch bản ở khung bên trái để xem trước bong bóng Messenger ngay lập tức.
              </div>
            ) : (
              parsed.messages.map((msg, idx) => {
                if (msg.messageType === 'timestamp') {
                  return (
                    <div key={idx} className="flex justify-center py-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E4E6EB] dark:bg-[#2F3031] text-[11px] font-semibold text-[#65676B] dark:text-[#B0B3B8]">
                        {msg.content}
                      </span>
                    </div>
                  );
                }

                if (msg.messageType === 'system') {
                  return (
                    <p
                      key={idx}
                      className="text-center text-xs italic text-[#65676B] dark:text-[#B0B3B8] py-0.5"
                    >
                      {msg.content}
                    </p>
                  );
                }

                if (msg.isRight) {
                  return (
                    <div key={idx} className="flex flex-col items-end">
                      <span className="text-[10px] text-[#65676B] dark:text-[#B0B3B8] mr-2 mb-0.5">
                        {msg.characterName}
                      </span>
                      <div className="max-w-[80%] px-3 py-1.5 rounded-2xl rounded-br-sm bg-[#1877F2] text-white text-xs leading-relaxed">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={idx} className="flex flex-col items-start">
                    <span className="text-[10px] text-[#65676B] dark:text-[#B0B3B8] ml-2 mb-0.5">
                      {msg.characterName}
                    </span>
                    <div className="max-w-[80%] px-3 py-1.5 rounded-2xl rounded-bl-sm bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] text-xs leading-relaxed">
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || parsed.errors.length > 0 || parsed.messages.length === 0}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang lưu phòng chat...
            </>
          ) : (
            <>
              <MessageSquarePlus className="w-4 h-4" />
              Tạo phòng chat
            </>
          )}
        </button>
      </div>
    </form>
  );
}
