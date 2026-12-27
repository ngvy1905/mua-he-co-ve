'use client';

import React, { useMemo, useState } from 'react';
import {
  MessageSquarePlus,
  MessageSquareDiff,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
  FileJson,
  Sparkles,
  History,
} from 'lucide-react';
import { CharacterWithStory, ChatRoomWithMessages } from '@/types/database';
import {
  extractChatMessageMedia,
  parseChatRoomsImportJson,
  parseChatScript,
} from '@/lib/parsers';
import { supabase } from '@/lib/supabase';

interface CreateChatTabProps {
  characters: CharacterWithStory[];
  rooms: ChatRoomWithMessages[];
  onCreated: () => Promise<void>;
}

function normalizeTitle(t: string): string {
  return t.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function getDirectPairKey(
  roomType: 'group' | 'direct',
  characterIds: (string | null | undefined)[]
): string | null {
  if (roomType !== 'direct') return null;
  const unique = Array.from(
    new Set(characterIds.filter((id): id is string => Boolean(id)))
  ).sort();
  return unique.length === 2 ? unique.join('::') : null;
}

function getCanonicalRightCharId(room: ChatRoomWithMessages): string | null {
  if (room.pov_character_id) return room.pov_character_id;
  const firstRight = room.messages.find(
    (m) => m.message_type === 'text' && m.is_right && m.character_id
  );
  return firstRight?.character_id ?? null;
}

interface SimpleMsgRow {
  messageType: 'text' | 'system' | 'timestamp';
  characterId: string | null;
  content: string;
  isRight: boolean;
}

function prepareMessagesForAppend(
  incoming: SimpleMsgRow[],
  options: {
    roomType: 'group' | 'direct';
    canonicalRightCharId: string | null;
    addConversationDivider: boolean;
  }
): SimpleMsgRow[] {
  const aligned = incoming.map((m) => {
    if (
      options.roomType === 'direct' &&
      options.canonicalRightCharId &&
      m.messageType === 'text' &&
      m.characterId
    ) {
      return { ...m, isRight: m.characterId === options.canonicalRightCharId };
    }
    return { ...m };
  });

  if (!options.addConversationDivider || aligned.length === 0) {
    return aligned;
  }

  const first = aligned[0];
  if (first.messageType === 'timestamp') {
    const label = first.content.replace(/^---::/, '').trim();
    aligned[0] = {
      ...first,
      content: label && label !== '---' ? `---::${label}` : '---',
    };
    return aligned;
  }

  return [
    {
      messageType: 'timestamp',
      characterId: null,
      content: '---',
      isRight: false,
    },
    ...aligned,
  ];
}

export function CreateChatTab({ characters, rooms, onCreated }: CreateChatTabProps) {
  const [mode, setMode] = useState<'single' | 'append' | 'json'>('single');

  // Create new room state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roomType, setRoomType] = useState<'group' | 'direct'>('group');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [povCharacterId, setPovCharacterId] = useState('');
  const [script, setScript] = useState('');
  const [autoMergeSingleDirect, setAutoMergeSingleDirect] = useState(true);

  // Append to existing room state
  const [appendRoomId, setAppendRoomId] = useState(rooms[0]?.id ?? '');
  const [appendPovOverride, setAppendPovOverride] = useState<string>('__room_default__');
  const [appendScript, setAppendScript] = useState('');

  // Bulk JSON state
  const [jsonInput, setJsonInput] = useState('');
  const [mergeExistingByTitle, setMergeExistingByTitle] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const effectiveAppendRoomId = rooms.some((r) => r.id === appendRoomId)
    ? appendRoomId
    : rooms[0]?.id ?? '';

  const selectedAppendRoom = useMemo(
    () => rooms.find((r) => r.id === effectiveAppendRoomId) ?? null,
    [rooms, effectiveAppendRoomId]
  );

  const effectiveAppendPovId =
    appendPovOverride === '__room_default__'
      ? selectedAppendRoom?.pov_character_id ?? null
      : appendPovOverride || null;

  const existingRoomsByTitle = useMemo(() => {
    const map = new Map<string, ChatRoomWithMessages>();
    for (const r of rooms) {
      map.set(normalizeTitle(r.title), r);
    }
    return map;
  }, [rooms]);

  const existingDirectRoomsByPair = useMemo(() => {
    const map = new Map<string, ChatRoomWithMessages>();
    for (const r of rooms) {
      const pairKey = getDirectPairKey(r.room_type, [
        r.pov_character_id,
        ...r.messages.map((m) => m.character_id),
      ]);
      if (pairKey && !map.has(pairKey)) {
        map.set(pairKey, r);
      }
    }
    return map;
  }, [rooms]);

  const parsedSingle = useMemo(
    () => parseChatScript(script, characters, povCharacterId || null),
    [script, characters, povCharacterId]
  );

  const matchedExistingDirectForSingle = useMemo(() => {
    const pairKey = getDirectPairKey(roomType, [
      povCharacterId || null,
      ...parsedSingle.messages.map((m) => m.characterId),
    ]);
    return pairKey ? existingDirectRoomsByPair.get(pairKey) ?? null : null;
  }, [roomType, povCharacterId, parsedSingle.messages, existingDirectRoomsByPair]);

  const parsedAppend = useMemo(
    () => parseChatScript(appendScript, characters, effectiveAppendPovId),
    [appendScript, characters, effectiveAppendPovId]
  );

  const parsedBulkRooms = useMemo(
    () => parseChatRoomsImportJson(jsonInput, characters),
    [jsonInput, characters]
  );

  const handleLoadSampleJson = () => {
    const c1 = characters[0]?.name ?? 'Tên Nhân Vật 1';
    const c2 = characters[1]?.name ?? c1;
    const c3 = characters[2]?.name ?? c2;
    const existingTitle = rooms[0]?.title ?? 'Hội Cú Đêm 23h59';

    const sample = [
      {
        title: existingTitle,
        description: 'Nếu trùng tên phòng đã có, tin nhắn sẽ được tự động nối tiếp vào cuối!',
        room_type: 'group',
        pov_character: c2,
        messages: [
          { type: 'timestamp', content: 'Sáng hôm sau' },
          { author: c1, content: 'Chào buổi sáng cả nhà!', is_right: false },
          {
            author: c1,
            image_url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600',
            content: 'Ngoài trời đẹp lắm nè!',
            is_right: false,
          },
          { author: c2, content: 'Hôm nay đi đâu chơi không?', is_right: true },
          { author: c3, content: 'Cho tôi đi với!', is_right: false },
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

    const willAppendToExistingDirect =
      autoMergeSingleDirect && Boolean(matchedExistingDirectForSingle);

    if (!willAppendToExistingDirect && !title.trim()) {
      setStatusMessage({ type: 'error', text: 'Vui lòng nhập tên phòng chat.' });
      return;
    }

    if (parsedSingle.errors.length > 0) {
      setStatusMessage({
        type: 'error',
        text: 'Kịch bản đang có lỗi hoặc chứa tên nhân vật chưa tồn tại. Vui lòng xem chi tiết khung báo lỗi màu đỏ.',
      });
      return;
    }

    if (parsedSingle.messages.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng dán ít nhất 1 dòng tin nhắn trong kịch bản hội thoại.',
      });
      return;
    }

    setSubmitting(true);
    try {
      let targetRoomId: string;
      let startOrder = 0;
      let finalRoomTitle = title.trim();

      if (willAppendToExistingDirect && matchedExistingDirectForSingle) {
        targetRoomId = matchedExistingDirectForSingle.id;
        finalRoomTitle = matchedExistingDirectForSingle.title;
        const maxOrder = matchedExistingDirectForSingle.messages.reduce(
          (max, m) => Math.max(max, m.sort_order),
          -1
        );
        startOrder = Math.max(maxOrder + 1, matchedExistingDirectForSingle.messages.length);
      } else {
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
        targetRoomId = roomData.id;
      }

      const preparedMessages = willAppendToExistingDirect && matchedExistingDirectForSingle
        ? prepareMessagesForAppend(parsedSingle.messages, {
            roomType: 'direct',
            canonicalRightCharId: getCanonicalRightCharId(matchedExistingDirectForSingle),
            addConversationDivider: matchedExistingDirectForSingle.messages.length > 0,
          })
        : parsedSingle.messages;

      const messageRows = preparedMessages.map((msg, idx) => ({
        room_id: targetRoomId,
        character_id: msg.characterId,
        message_type: msg.messageType,
        content: msg.content,
        is_right: msg.isRight,
        sort_order: startOrder + idx,
      }));

      const { error: msgError } = await supabase
        .from('chat_messages')
        .insert(messageRows);

      if (msgError) throw msgError;

      setTitle('');
      setDescription('');
      setAvatarUrl('');
      setPovCharacterId('');
      setScript('');
      setStatusMessage({
        type: 'success',
        text: willAppendToExistingDirect
          ? `Đã giữ cùng đoạn chat 1-1 "${finalRoomTitle}" và nối thêm ${messageRows.length} tin nhắn mới!`
          : `Đã tạo phòng chat "${finalRoomTitle}" với ${messageRows.length} tin nhắn!`,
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

  const handleSubmitAppend = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!selectedAppendRoom) {
      setStatusMessage({
        type: 'error',
        text: 'Chưa có phòng chat nào để nối tiếp. Hãy tạo ít nhất 1 phòng chat trước.',
      });
      return;
    }

    if (parsedAppend.errors.length > 0) {
      setStatusMessage({
        type: 'error',
        text: 'Kịch bản nối tiếp đang có lỗi hoặc tên nhân vật chưa tồn tại. Hãy xem khung báo lỗi màu đỏ.',
      });
      return;
    }

    if (parsedAppend.messages.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Vui lòng dán ít nhất 1 dòng tin nhắn mới để nối tiếp.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const currentMaxOrder = selectedAppendRoom.messages.reduce(
        (max, m) => Math.max(max, m.sort_order),
        -1
      );
      const startOrder = Math.max(currentMaxOrder + 1, selectedAppendRoom.messages.length);

      const preparedAppendMessages = prepareMessagesForAppend(parsedAppend.messages, {
        roomType: selectedAppendRoom.room_type,
        canonicalRightCharId: getCanonicalRightCharId(selectedAppendRoom),
        addConversationDivider: selectedAppendRoom.messages.length > 0,
      });

      const messageRows = preparedAppendMessages.map((msg, idx) => ({
        room_id: selectedAppendRoom.id,
        character_id: msg.characterId,
        message_type: msg.messageType,
        content: msg.content,
        is_right: msg.isRight,
        sort_order: startOrder + idx,
      }));

      const { error: msgError } = await supabase
        .from('chat_messages')
        .insert(messageRows);

      if (msgError) throw msgError;

      setAppendScript('');
      setStatusMessage({
        type: 'success',
        text: `Đã nối tiếp thành công ${messageRows.length} tin nhắn mới vào cuối phòng "${selectedAppendRoom.title}"!`,
      });
      await onCreated();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi nối tiếp phòng chat.',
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
      let createdCount = 0;
      let appendedCount = 0;
      let totalMessages = 0;

      // Track live next sort_order & canonical right character per roomId (supports merging by title AND by 1-1 character pair!)
      const cursorByRoomId = new Map<
        string,
        {
          id: string;
          title: string;
          roomType: 'group' | 'direct';
          canonicalRightCharId: string | null;
          nextOrder: number;
          hasMessages: boolean;
        }
      >();
      const roomIdByTitle = new Map<string, string>();
      const roomIdByDirectPair = new Map<string, string>();

      for (const existing of rooms) {
        const maxOrder = existing.messages.reduce((m, msg) => Math.max(m, msg.sort_order), -1);
        cursorByRoomId.set(existing.id, {
          id: existing.id,
          title: existing.title,
          roomType: existing.room_type,
          canonicalRightCharId: getCanonicalRightCharId(existing),
          nextOrder: Math.max(maxOrder + 1, existing.messages.length),
          hasMessages: existing.messages.length > 0,
        });
        roomIdByTitle.set(normalizeTitle(existing.title), existing.id);

        const pairKey = getDirectPairKey(existing.room_type, [
          existing.pov_character_id,
          ...existing.messages.map((m) => m.character_id),
        ]);
        if (pairKey && !roomIdByDirectPair.has(pairKey)) {
          roomIdByDirectPair.set(pairKey, existing.id);
        }
      }

      for (const room of parsedBulkRooms.items) {
        const normTitle = normalizeTitle(room.title);
        const directPairKey = getDirectPairKey(room.roomType, [
          room.povCharacterId,
          ...room.messages.map((m) => m.characterId),
        ]);

        const matchedId = mergeExistingByTitle
          ? roomIdByTitle.get(normTitle) ??
            (directPairKey ? roomIdByDirectPair.get(directPairKey) : undefined)
          : undefined;
        const existingCursor = matchedId ? cursorByRoomId.get(matchedId) : undefined;

        let targetRoomId: string;
        let startOrder = 0;
        let targetRoomType: 'group' | 'direct' = room.roomType;
        let canonicalRightCharId: string | null =
          room.povCharacterId ??
          room.messages.find((m) => m.messageType === 'text' && m.isRight && m.characterId)
            ?.characterId ??
          null;
        let shouldAddDivider = false;

        if (existingCursor) {
          targetRoomId = existingCursor.id;
          startOrder = existingCursor.nextOrder;
          targetRoomType = existingCursor.roomType;
          canonicalRightCharId =
            existingCursor.canonicalRightCharId ?? canonicalRightCharId;
          shouldAddDivider = existingCursor.hasMessages;
          appendedCount++;
        } else {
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
          targetRoomId = roomData.id;
          startOrder = 0;
          createdCount++;
        }

        const preparedMsgs = prepareMessagesForAppend(room.messages, {
          roomType: targetRoomType,
          canonicalRightCharId,
          addConversationDivider: shouldAddDivider,
        });

        const msgRows = preparedMsgs.map((m, idx) => ({
          room_id: targetRoomId,
          character_id: m.characterId,
          message_type: m.messageType,
          content: m.content,
          is_right: m.isRight,
          sort_order: startOrder + idx,
        }));

        const { error: msgError } = await supabase.from('chat_messages').insert(msgRows);
        if (msgError) throw msgError;

        totalMessages += msgRows.length;
        cursorByRoomId.set(targetRoomId, {
          id: targetRoomId,
          title: existingCursor?.title ?? room.title,
          roomType: targetRoomType,
          canonicalRightCharId,
          nextOrder: startOrder + msgRows.length,
          hasMessages: true,
        });
        roomIdByTitle.set(normTitle, targetRoomId);
        if (directPairKey && !roomIdByDirectPair.has(directPairKey)) {
          roomIdByDirectPair.set(directPairKey, targetRoomId);
        }
      }

      setJsonInput('');
      const summaryParts: string[] = [];
      if (createdCount > 0) summaryParts.push(`tạo mới ${createdCount} phòng`);
      if (appendedCount > 0) summaryParts.push(`nối tiếp vào ${appendedCount} phòng cũ`);

      setStatusMessage({
        type: 'success',
        text: `Thành công: ${summaryParts.join(' và ')} (tổng cộng ${totalMessages} tin nhắn)!`,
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

  const renderCheatsheet = () => (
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
          [Sáng hôm sau]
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
  );

  const renderPreviewPanel = (
    parsedData: ReturnType<typeof parseChatScript>,
    emptyHint: string
  ) => (
    <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] flex flex-col space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#1877F2]" />
          Xem trước hội thoại ({parsedData.messages.length} dòng)
        </h2>
        {parsedData.errors.length === 0 && parsedData.messages.length > 0 && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            ✓ Sẵn sàng lưu
          </span>
        )}
      </div>

      {parsedData.missingCharacters.length > 0 && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-1.5">
          <p className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Nhân vật chưa tồn tại trong hệ thống:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {parsedData.missingCharacters.map((name) => (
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

      {parsedData.errors.length > 0 && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 max-h-40 overflow-y-auto">
          <p className="text-xs font-bold text-red-700 dark:text-red-300 mb-1">
            Chi tiết lỗi ({parsedData.errors.length}):
          </p>
          <ul className="text-xs text-red-600 dark:text-red-300 space-y-0.5 list-disc pl-4">
            {parsedData.errors.map((err, idx) => (
              <li key={idx}>
                Dòng {err.line}: {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex-1 min-h-[320px] max-h-[520px] overflow-y-auto rounded-xl bg-[#F8F9FA] dark:bg-[#1C1D1E] border border-[#E4E6EB] dark:border-[#3A3B3C] p-4 space-y-2.5">
        {parsedData.messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#65676B] dark:text-[#B0B3B8] text-center px-6">
            {emptyHint}
          </div>
        ) : (
          parsedData.messages.map((msg, idx) => {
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
  );

  return (
    <div className="space-y-5">
      {/* 3-Mode Switcher */}
      <div className="inline-flex flex-wrap p-1 rounded-xl bg-white dark:bg-[#242526] border border-[#E4E6EB] dark:border-[#3A3B3C] gap-1">
        <button
          type="button"
          onClick={() => {
            setMode('single');
            setStatusMessage(null);
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'single'
              ? 'bg-[#1877F2] text-white'
              : 'text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white'
          }`}
        >
          <MessageSquarePlus className="w-4 h-4" />
          Tạo phòng mới
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('append');
            setStatusMessage(null);
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            mode === 'append'
              ? 'bg-[#1877F2] text-white'
              : 'text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white'
          }`}
        >
          <MessageSquareDiff className="w-4 h-4" />
          Nối tiếp phòng cũ ({rooms.length})
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('json');
            setStatusMessage(null);
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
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

      {/* MODE 1: CREATE NEW ROOM */}
      {mode === 'single' && (
        <form onSubmit={handleSubmitSingle} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
                Thông tin phòng chat mới & Kịch bản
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

              {matchedExistingDirectForSingle && (
                <div className="p-3 rounded-xl bg-[#E7F3FF] dark:bg-[#1877F2]/20 border border-[#1877F2]/30 space-y-2">
                  <p className="text-xs font-semibold text-[#1877F2] dark:text-[#66A6FF]">
                    Phát hiện đã có phòng chat 1-1 giữa 2 nhân vật này: &ldquo;{matchedExistingDirectForSingle.title}&rdquo; ({matchedExistingDirectForSingle.messages.length} tin)
                  </p>
                  <label className="inline-flex items-center gap-2 text-xs text-[#050505] dark:text-[#E4E6EB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoMergeSingleDirect}
                      onChange={(e) => setAutoMergeSingleDirect(e.target.checked)}
                      className="w-4 h-4 accent-[#1877F2] rounded"
                    />
                    <span>Giữ nguyên cùng 1 đoạn chat 1-1 này và nối tiếp tin mới (dù đổi góc nhìn POV)</span>
                  </label>
                </div>
              )}

              {renderCheatsheet()}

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

            {renderPreviewPanel(
              parsedSingle,
              'Dán kịch bản ở khung bên trái để xem trước bong bóng Messenger ngay lập tức.'
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || parsedSingle.errors.length > 0 || parsedSingle.messages.length === 0}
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
      )}

      {/* MODE 2: APPEND TO EXISTING ROOM */}
      {mode === 'append' && (
        <form onSubmit={handleSubmitAppend} className="space-y-6">
          {rooms.length === 0 ? (
            <div className="bg-white dark:bg-[#242526] rounded-2xl p-8 text-center border border-[#E4E6EB] dark:border-[#3A3B3C]">
              <p className="text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Chưa có phòng chat nào trong hệ thống. Hãy chuyển sang tab &ldquo;Tạo phòng mới&rdquo; trước nhé!
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
                  <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
                    <MessageSquareDiff className="w-4 h-4 text-[#1877F2]" />
                    Nối tiếp tin nhắn vào phòng chat đã có
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                        Chọn phòng chat muốn viết tiếp <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={effectiveAppendRoomId}
                        onChange={(e) => {
                          setAppendRoomId(e.target.value);
                          setAppendPovOverride('__room_default__');
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} ({r.messages.length} tin hiện có)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                        Góc nhìn bên phải (tùy chọn)
                      </label>
                      <select
                        value={appendPovOverride}
                        onChange={(e) => setAppendPovOverride(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      >
                        <option value="__room_default__">
                          — Theo mặc định của phòng{' '}
                          {selectedAppendRoom?.pov_character
                            ? `(${selectedAppendRoom.pov_character.name})`
                            : '(dùng dấu >)'}{' '}
                          —
                        </option>
                        <option value="">— Không cố định (chỉ dùng dấu &gt;) —</option>
                        {characters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Mini recap of the last 3 messages in the selected room */}
                  {selectedAppendRoom && selectedAppendRoom.messages.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#FAFBFC] dark:bg-[#1C1D1E] border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#65676B] dark:text-[#B0B3B8] flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-[#1877F2]" />
                        3 dòng gần nhất của phòng &ldquo;{selectedAppendRoom.title}&rdquo;:
                      </p>
                      {selectedAppendRoom.messages.slice(-3).map((m) => {
                        const media = extractChatMessageMedia(m.content);
                        const display = media.imageUrl
                          ? media.text
                            ? `📷 ${media.text}`
                            : '📷 [Hình ảnh]'
                          : media.text;
                        return (
                          <p
                            key={m.id}
                            className="text-xs text-[#65676B] dark:text-[#B0B3B8] truncate"
                          >
                            {m.message_type === 'timestamp'
                              ? m.content === '---'
                                ? '─── Cuộc trò chuyện tiếp theo ───'
                                : m.content.startsWith('---::')
                                  ? `─── ${m.content.slice(5).trim()} ───`
                                  : `[${m.content}]`
                              : m.message_type === 'system'
                                ? `[Hệ thống]: ${m.content}`
                                : `${m.is_right ? '> ' : ''}${m.character?.name ?? 'Ẩn danh'}: ${display}`}
                          </p>
                        );
                      })}
                    </div>
                  )}

                  {renderCheatsheet()}

                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                      Dán đoạn hội thoại nối tiếp <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={10}
                      value={appendScript}
                      onChange={(e) => setAppendScript(e.target.value)}
                      placeholder={`[Sáng hôm sau - 08:00]\nTên Nhân Vật 1: Dậy hết chưa mọi người?\n> Tên Nhân Vật 2: Dậy từ 5 giờ rồi.`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                    />
                  </div>
                </div>

                {renderPreviewPanel(
                  parsedAppend,
                  'Dán đoạn hội thoại mới ở khung bên trái để xem trước các tin nhắn sẽ được nối vào cuối phòng.'
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    parsedAppend.errors.length > 0 ||
                    parsedAppend.messages.length === 0
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Đang nối tin nhắn...
                    </>
                  ) : (
                    <>
                      <MessageSquareDiff className="w-4 h-4" />
                      Nối thêm {parsedAppend.messages.length > 0 ? `${parsedAppend.messages.length} tin ` : ''}vào phòng này
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* MODE 3: BULK JSON CHAT ROOMS IMPORT */}
      {mode === 'json' && (
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
                <FileJson className="w-4 h-4 text-[#1877F2]" />
                Import hàng loạt phòng chat & nối tiếp bằng JSON
              </h2>
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
                Nạp cùng lúc nhiều phòng chat hoặc nối tiếp tin nhắn vào phòng cũ trùng tên <code>&quot;title&quot;</code>.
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

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#050505] dark:text-[#E4E6EB] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={mergeExistingByTitle}
              onChange={(e) => setMergeExistingByTitle(e.target.checked)}
              className="w-4 h-4 accent-[#1877F2] rounded"
            />
            <span>
              Nếu trùng tên phòng <strong>hoặc trùng cặp nhân vật chat 1-1 (dù đổi tên hay đổi POV)</strong> →{' '}
              <strong>tự động nối tiếp tin nhắn vào cùng 1 phòng cũ</strong>
            </span>
          </label>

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
                ✓ JSON hợp lệ! Sẵn sàng xử lý {parsedBulkRooms.items.length} phòng chat (tổng{' '}
                {parsedBulkRooms.items.reduce((s, r) => s + r.messages.length, 0)} tin nhắn):
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {parsedBulkRooms.items.map((r, idx) => {
                  const directPairKey = getDirectPairKey(r.roomType, [
                    r.povCharacterId,
                    ...r.messages.map((m) => m.characterId),
                  ]);
                  const matchedByTitle = existingRoomsByTitle.get(normalizeTitle(r.title));
                  const matchedByPair = directPairKey
                    ? existingDirectRoomsByPair.get(directPairKey)
                    : undefined;
                  const matchedRoom = mergeExistingByTitle
                    ? matchedByTitle ?? matchedByPair
                    : undefined;
                  const willAppend = Boolean(matchedRoom);
                  return (
                    <div
                      key={idx}
                      className="text-xs bg-white dark:bg-[#242526] px-3 py-2 rounded-lg border border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            willAppend
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                          }`}
                        >
                          {willAppend ? '➕ Nối phòng cũ' : '✨ Tạo mới'}
                        </span>
                        <span className="font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                          {matchedRoom && matchedRoom.title !== r.title
                            ? `${matchedRoom.title} (gộp từ "${r.title}")`
                            : r.title}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[#1877F2]">
                        +{r.messages.length} tin nhắn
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
                parsedBulkRooms.errors.length > 0 ||
                parsedBulkRooms.items.length === 0
              }
              onClick={() => void handleBulkImportRooms()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-semibold text-sm shadow-sm cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang lưu phòng chat...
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
