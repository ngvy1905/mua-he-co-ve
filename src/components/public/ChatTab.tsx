'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Users,
  User,
  MousePointerClick,
  RotateCcw,
  Eye,
  ChevronLeft,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CharacterWithStory,
  ChatRoomWithMessages,
} from '@/types/database';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface ChatTabProps {
  rooms: ChatRoomWithMessages[];
  onSelectCharacter: (character: CharacterWithStory) => void;
}

export function ChatTab({ rooms, onSelectCharacter }: ChatTabProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    rooms[0]?.id ?? null
  );
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [searchRoom, setSearchRoom] = useState('');
  const [tapMode, setTapMode] = useState(false);
  const [revealedCount, setRevealedCount] = useState(1);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null,
    [rooms, selectedRoomId]
  );

  const filteredRooms = useMemo(() => {
    const q = searchRoom.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [rooms, searchRoom]);

  const totalMessages = activeRoom?.messages.length ?? 0;
  const visibleMessages = useMemo(() => {
    if (!activeRoom) return [];
    if (!tapMode) return activeRoom.messages;
    return activeRoom.messages.slice(0, Math.min(revealedCount, totalMessages));
  }, [activeRoom, tapMode, revealedCount, totalMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleMessages.length, activeRoom?.id]);

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setMobileShowChat(true);
    setRevealedCount(1);
  };

  const handleToggleTapMode = () => {
    setTapMode((prev) => {
      const next = !prev;
      if (next) setRevealedCount(1);
      return next;
    });
  };

  const handleRevealNext = () => {
    if (!tapMode) return;
    setRevealedCount((prev) => Math.min(prev + 1, totalMessages));
  };

  const handleResetTap = () => {
    setRevealedCount(1);
  };

  const handleRevealAll = () => {
    setRevealedCount(totalMessages);
  };

  if (rooms.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-white dark:bg-[#242526] rounded-2xl p-10 text-center border border-[#E4E6EB] dark:border-[#3A3B3C]">
          <MessageSquare className="w-12 h-12 mx-auto text-[#1877F2]/60 mb-3" />
          <h2 className="text-lg font-bold text-[#050505] dark:text-[#E4E6EB]">
            Chưa có phòng chat nào
          </h2>
          <p className="mt-1.5 text-sm text-[#65676B] dark:text-[#B0B3B8]">
            Vào trang Quản trị (/admin) → tab &ldquo;Tạo phòng chat&rdquo; để dán kịch bản hội thoại Messenger nhé!
          </p>
        </div>
      </div>
    );
  }

  const isDoneRevealing = revealedCount >= totalMessages;

  return (
    <div className="max-w-[1280px] mx-auto px-0 sm:px-4 sm:py-4">
      <div className="bg-white dark:bg-[#242526] sm:rounded-2xl sm:border border-[#E4E6EB] dark:border-[#3A3B3C] shadow-xs overflow-hidden flex h-[calc(100vh-64px)] sm:h-[calc(100vh-92px)]">
        {/* LEFT SIDEBAR: Rooms List */}
        <aside
          className={`${
            mobileShowChat ? 'hidden md:flex' : 'flex'
          } w-full md:w-[320px] lg:w-[340px] flex-col border-r border-[#E4E6EB] dark:border-[#3A3B3C] shrink-0`}
        >
          <div className="p-3.5 border-b border-[#E4E6EB] dark:border-[#3A3B3C]">
            <h2 className="text-xl font-bold text-[#050505] dark:text-[#E4E6EB] mb-2.5">
              Đoạn chat
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchRoom}
                onChange={(e) => setSearchRoom(e.target.value)}
                placeholder="Tìm phòng chat..."
                className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B] dark:placeholder:text-[#B0B3B8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredRooms.map((room) => {
              const isSelected = activeRoom?.id === room.id;
              const lastMsg = [...room.messages]
                .reverse()
                .find((m) => m.message_type === 'text');

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleSelectRoom(room.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E7F3FF] dark:bg-[#1877F2]/20'
                      : 'hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
                  }`}
                >
                  {room.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={room.avatar_url}
                      alt={room.title}
                      className="w-12 h-12 rounded-full object-cover shrink-0 ring-1 ring-black/10"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#1877F2] to-[#00B2FF] flex items-center justify-center text-white shrink-0">
                      {room.room_type === 'group' ? (
                        <Users className="w-5 h-5" />
                      ) : (
                        <User className="w-5 h-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB] truncate">
                        {room.title}
                      </p>
                      <span className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] shrink-0">
                        {room.messages.length} tin
                      </span>
                    </div>
                    <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] truncate mt-0.5">
                      {room.description ||
                        (lastMsg
                          ? `${lastMsg.character?.name ?? ''}: ${lastMsg.content}`
                          : 'Chưa có tin nhắn')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT PANE: Messenger Window */}
        <section
          className={`${
            mobileShowChat ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col min-w-0 bg-white dark:bg-[#242526]`}
        >
          {activeRoom ? (
            <>
              {/* Chat Header */}
              <div className="px-3 sm:px-4 py-3 border-b border-[#E4E6EB] dark:border-[#3A3B3C] flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] text-[#1877F2] cursor-pointer"
                    aria-label="Quay lại danh sách phòng chat"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  {activeRoom.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeRoom.avatar_url}
                      alt={activeRoom.title}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#1877F2] to-[#00B2FF] flex items-center justify-center text-white shrink-0">
                      {activeRoom.room_type === 'group' ? (
                        <Users className="w-4 h-4" />
                      ) : (
                        <User className="w-4 h-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h3 className="font-bold text-[15px] text-[#050505] dark:text-[#E4E6EB] truncate">
                      {activeRoom.title}
                    </h3>
                    <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] truncate">
                      {activeRoom.description ||
                        (activeRoom.room_type === 'group'
                          ? 'Nhóm chat giả tưởng'
                          : 'Trò chuyện 1-1')}
                    </p>
                  </div>
                </div>

                {/* Chạm từng tin toggle */}
                <button
                  type="button"
                  onClick={handleToggleTapMode}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    tapMode
                      ? 'bg-[#1877F2] text-white shadow-sm'
                      : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50]'
                  }`}
                >
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>Chạm từng tin</span>
                </button>
              </div>

              {/* Messages Canvas */}
              <div
                onClick={tapMode && !isDoneRevealing ? handleRevealNext : undefined}
                className={`flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5 bg-[#FFFFFF] dark:bg-[#1C1D1E] ${
                  tapMode && !isDoneRevealing ? 'cursor-pointer select-none' : ''
                }`}
              >
                {visibleMessages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                  const sameSenderAsPrev =
                    prevMsg &&
                    prevMsg.message_type === 'text' &&
                    msg.message_type === 'text' &&
                    prevMsg.character_id === msg.character_id &&
                    prevMsg.is_right === msg.is_right;

                  if (msg.message_type === 'timestamp') {
                    return (
                      <div
                        key={msg.id}
                        className="py-2 flex justify-center animate-msg-in"
                      >
                        <span className="px-3 py-1 rounded-full bg-[#F0F2F5] dark:bg-[#2F3031] text-[11px] font-semibold text-[#65676B] dark:text-[#B0B3B8]">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  if (msg.message_type === 'system') {
                    return (
                      <div
                        key={msg.id}
                        className="py-1.5 px-6 text-center animate-msg-in"
                      >
                        <p className="text-xs italic text-[#65676B] dark:text-[#B0B3B8]">
                          {msg.content}
                        </p>
                      </div>
                    );
                  }

                  // Text message bubble
                  if (msg.is_right) {
                    return (
                      <div
                        key={msg.id}
                        className="flex flex-col items-end animate-msg-in"
                      >
                        {!sameSenderAsPrev && msg.character && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCharacter(msg.character!);
                            }}
                            className="text-[11px] font-medium text-[#65676B] dark:text-[#B0B3B8] hover:underline mb-0.5 mr-2 cursor-pointer"
                          >
                            {msg.character.name}
                          </button>
                        )}
                        <div className="max-w-[80%] sm:max-w-[70%] px-3.5 py-2 rounded-2xl rounded-br-md bg-[#1877F2] text-white text-[14px] leading-relaxed whitespace-pre-line break-words shadow-2xs">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  // Left message bubble
                  return (
                    <div
                      key={msg.id}
                      className="flex items-end gap-2 animate-msg-in"
                    >
                      <div className="w-8 shrink-0">
                        {!sameSenderAsPrev ? (
                          <CharacterAvatar
                            character={msg.character}
                            size="sm"
                            onClick={
                              msg.character
                                ? () => onSelectCharacter(msg.character!)
                                : undefined
                            }
                          />
                        ) : null}
                      </div>

                      <div className="max-w-[80%] sm:max-w-[70%] flex flex-col items-start">
                        {!sameSenderAsPrev && msg.character && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCharacter(msg.character!);
                            }}
                            className="text-[11px] font-medium text-[#65676B] dark:text-[#B0B3B8] hover:underline mb-0.5 ml-2 flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{msg.character.name}</span>
                            {msg.character.story && (
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: msg.character.story.color }}
                              />
                            )}
                          </button>
                        )}
                        <div className="px-3.5 py-2 rounded-2xl rounded-bl-md bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] text-[14px] leading-relaxed whitespace-pre-line break-words">
                          {msg.content}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {totalMessages === 0 && (
                  <div className="h-full flex items-center justify-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
                    Phòng chat này chưa có tin nhắn nào.
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Bottom Controls */}
              <div className="p-3 border-t border-[#E4E6EB] dark:border-[#3A3B3C] bg-white dark:bg-[#242526]">
                {tapMode ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#65676B] dark:text-[#B0B3B8]">
                      <span>
                        Tin nhắn: <strong className="text-[#050505] dark:text-[#E4E6EB]">{Math.min(revealedCount, totalMessages)}</strong> / {totalMessages}
                      </span>
                      <button
                        type="button"
                        onClick={handleResetTap}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Đọc lại từ đầu</span>
                      </button>
                      {!isDoneRevealing && (
                        <button
                          type="button"
                          onClick={handleRevealAll}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Hiện hết</span>
                        </button>
                      )}
                    </div>

                    {!isDoneRevealing ? (
                      <button
                        type="button"
                        onClick={handleRevealNext}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] active:scale-[0.98] text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Chạm xem tin tiếp theo</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-full bg-emerald-500/10">
                        Đã đọc hết cuộc trò chuyện
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-[#65676B] dark:text-[#B0B3B8] px-2">
                    <span>Đang hiển thị toàn bộ {totalMessages} tin nhắn</span>
                    <button
                      type="button"
                      onClick={handleToggleTapMode}
                      className="text-[#1877F2] hover:underline font-medium cursor-pointer"
                    >
                      Thử chế độ &ldquo;Chạm từng tin&rdquo;
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
