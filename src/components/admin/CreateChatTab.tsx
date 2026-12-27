'use client';

import React, { useMemo, useState } from 'react';
import {
  MessageSquarePlus,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
  FileJson,
  Sparkles,
} from 'lucide-react';
import { CharacterWithStory } from '@/types/database';
import {
  extractChatMessageMedia,
  parseChatRoomsImportJson,
  parseChatScript,
} from '@/lib/parsers';
import { supabase } from '@/lib/supabase';

interface CreateChatTabProps {
  characters: CharacterWithStory[];
  onCreated: () => Promise<void>;
}

export function CreateChatTab({ characters, onCreated }: CreateChatTabProps) {
  const [mode, setMode] = useState<'single' | 'json'>('single');

  // Single room state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roomType, setRoomType] = useState<'group' | 'direct'>('group');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [povCharacterId, setPovCharacterId] = useState('');
  const [script, setScript] = useState('');

  // Bulk JSON state
  const [jsonInput, setJsonInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const parsed = useMemo(
    () => parseChatScript(script, characters, povCharacterId || null),
    [script, characters, povCharacterId]
  );

  const parsedBulkRooms = useMemo(
    () => parseChatRoomsImportJson(jsonInput, characters),
    [jsonInput, characters]
  );

  const handleLoadSampleJson = () => {
    const c1 = characters[0]?.name ?? 'Tên Nhân Vật 1';
    const c2 = characters[1]?.name ?? c1;
    const c3 = characters[2]?.name ?? c2;

    const sample = [
      {
        title: 'Hội Cú Đêm 23h59',
        description: 'Nhóm chat tụ tập lúc nửa đêm',
        room_type: 'group',
        pov_character: c2,
        messages: [
          { type: 'timestamp', content: '23:45' },
          { type: 'system', content: `${c1} đã tạo nhóm chat.` },
          { author: c1, content: 'Mọi người ngủ hết chưa?', is_right: false },
          {
            author: c1,
            image_url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600',
            content: 'Ngoài trời đẹp lắm nè!',
            is_right: false,
          },
          { author: c2, content: 'Chưa, có chuyện gì thế?', is_right: true },
          { type: 'timestamp', content: '10 phút sau' },
          { author: c3, content: 'Hai người nhắn ít thôi cho tôi ngủ!', is_right: false },
        ],
      },
      {
        title: `Chat riêng: ${c1} & ${c2}`,
        description: 'Cũng hỗ trợ viết tin nhắn dạng mảng kịch bản siêu gọn!',
        room_type: 'direct',
        messages: [
          '[01:15]',
          `${c1}: Này, mai nhớ mang sách nhé.`,
          `> ${c2}: Biết rồi, ngủ sớm đi.`,
        ],
      },
    ];

    setJsonInput(JSON.stringify(sample, null, 2));
  };

  const handleSubmitSingle = async (e: React.FormEvent) => {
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

      const createdTitle = title.trim();
      setTitle('');
      setDescription('');
      setAvatarUrl('');
      setPovCharacterId('');
      setScript('');
      setStatusMessage({
        type: 'success',
        text: `Đã tạo phòng chat "${createdTitle}" với ${messageRows.length} tin nhắn!`,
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

  const handleBulkImportRooms = async () => {
    setStatusMessage(null);
    if (parsedBulkRooms.errors.length > 0 || parsedBulkRooms.items.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng sửa hết các lỗi màu đỏ trước khi nạp hàng loạt phòng chat.',
      });
      return;
    }

    setSubmitting(true);
    try {
      let totalMessages = 0;

      for (const room of parsedBulkRooms.items) {
        const { data: roomData, error: roomError } = await supabase
          .from('chat_rooms')
          .insert({
            title: room.title,
            description: room.description,
            room_type: room.roomType,
            pov_character_id: room.povCharacterId,
            avatar_url: room.avatarUrl,
          })
          .select('id')
          .single();

        if (roomError || !roomData) {
          throw roomError ?? new Error(`Không thể tạo phòng chat "${room.title}".`);
        }

        const msgRows = room.messages.map((m, idx) => ({
          room_id: roomData.id,
          character_id: m.characterId,
          message_type: m.messageType,
          content: m.content,
          is_right: m.isRight,
          sort_order: idx,
        }));

        const { error: msgError } = await supabase.from('chat_messages').insert(msgRows);
        if (msgError) throw msgError;
        totalMessages += msgRows.length;
      }

      const count = parsedBulkRooms.items.length;
      setJsonInput('');
      setStatusMessage({
        type: 'success',
        text: `Đã import thành công ${count} phòng chat với tổng cộng ${totalMessages} tin nhắn!`,
      });
      await onCreated();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi import phòng chat.',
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
          <MessageSquarePlus className="w-4 h-4" />
          Tạo lẻ 1 phòng chat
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
                <p>
                  • Gửi ảnh (thêm <code>| chú thích</code> nếu muốn):{' '}
                  <code className="px-1 py-0.5 rounded bg-white dark:bg-[#242526] text-[#1877F2]">
                    Tên Nhân Vật: [ảnh] https://link-anh.jpg | Nhìn nè!
                  </code>
                </p>
              </div>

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

                    const media = extractChatMessageMedia(msg.content);

                    if (msg.isRight) {
                      return (
                        <div key={idx} className="flex flex-col items-end gap-1">
                          <span className="text-[10px] text-[#65676B] dark:text-[#B0B3B8] mr-2 mb-0.5">
                            {msg.characterName}
                          </span>
                          {media.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={media.imageUrl}
                              alt="Xem trước ảnh"
                              className="max-w-[180px] max-h-[160px] rounded-xl object-cover border border-[#1877F2]/30"
                            />
                          )}
                          {media.text && (
                            <div className="max-w-[80%] px-3 py-1.5 rounded-2xl rounded-br-sm bg-[#1877F2] text-white text-xs leading-relaxed">
                              {media.text}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={idx} className="flex flex-col items-start gap-1">
                        <span className="text-[10px] text-[#65676B] dark:text-[#B0B3B8] ml-2 mb-0.5">
                          {msg.characterName}
                        </span>
                        {media.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={media.imageUrl}
                            alt="Xem trước ảnh"
                            className="max-w-[180px] max-h-[160px] rounded-xl object-cover border border-[#E4E6EB] dark:border-[#3A3B3C]"
                          />
                        )}
                        {media.text && (
                          <div className="max-w-[80%] px-3 py-1.5 rounded-2xl rounded-bl-sm bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] text-xs leading-relaxed">
                            {media.text}
                          </div>
                        )}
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
      ) : (
        /* BULK JSON CHAT ROOMS IMPORT */
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
                <FileJson className="w-4 h-4 text-[#1877F2]" />
                Import hàng loạt phòng chat & tin nhắn bằng JSON
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
                Nạp cùng lúc nhiều phòng chat (nhóm hoặc 1-1). Trường <code>&quot;messages&quot;</code> hỗ trợ cả dạng đối tượng JSON lẫn mảng dòng kịch bản ngắn.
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
            placeholder='Dán mảng JSON các phòng chat vào đây... Bấm "Điền JSON mẫu" ở góc phải để xem cấu trúc chuẩn.'
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs sm:text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
          />

          {parsedBulkRooms.missingCharacters.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-1.5">
              <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Các nhân vật chưa có trong hệ thống (cần thêm trước):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {parsedBulkRooms.missingCharacters.map((name) => (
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

          {parsedBulkRooms.errors.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 max-h-44 overflow-y-auto space-y-1">
              <p className="text-xs font-bold text-red-700 dark:text-red-300">
                Phát hiện {parsedBulkRooms.errors.length} lỗi:
              </p>
              <ul className="text-xs text-red-600 dark:text-red-300 space-y-0.5 list-disc pl-4">
                {parsedBulkRooms.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {parsedBulkRooms.items.length > 0 && parsedBulkRooms.errors.length === 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                ✓ JSON hợp lệ! Sẵn sàng tạo {parsedBulkRooms.items.length} phòng chat (tổng{' '}
                {parsedBulkRooms.items.reduce((s, r) => s + r.messages.length, 0)} tin nhắn):
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {parsedBulkRooms.items.map((r, idx) => (
                  <div
                    key={idx}
                    className="text-xs bg-white dark:bg-[#242526] px-3 py-2 rounded-lg border border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#050505] dark:text-[#E4E6EB]">
                        #{idx + 1} {r.title}
                      </span>{' '}
                      <span className="text-[#65676B] dark:text-[#B0B3B8]">
                        ({r.roomType === 'group' ? 'Nhóm chat' : 'Chat 1-1'})
                        {r.description ? ` — ${r.description}` : ''}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[#1877F2]">
                      {r.messages.length} tin nhắn
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={
                submitting ||
                parsedBulkRooms.errors.length > 0 ||
                parsedBulkRooms.items.length === 0
              }
              onClick={() => void handleBulkImportRooms()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang tạo phòng chat...
                </>
              ) : (
                <>
                  <FileJson className="w-4 h-4" />
                  Nạp hàng loạt {parsedBulkRooms.items.length > 0 ? `(${parsedBulkRooms.items.length} phòng)` : 'phòng chat'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
