'use client';

import React, { useState } from 'react';
import {
  Trash2,
  FileText,
  MessageSquare,
  Users,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  CharacterWithStory,
  ChatRoomWithMessages,
  PostWithRelations,
  Story,
} from '@/types/database';
import { supabase } from '@/lib/supabase';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface ManageContentTabProps {
  posts: PostWithRelations[];
  rooms: ChatRoomWithMessages[];
  characters: CharacterWithStory[];
  stories: Story[];
  onUpdated: () => Promise<void>;
}

type SubSection = 'posts' | 'rooms' | 'characters' | 'stories';

export function ManageContentTab({
  posts,
  rooms,
  characters,
  stories,
  onUpdated,
}: ManageContentTabProps) {
  const [section, setSection] = useState<SubSection>('posts');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleDelete = async (
    table: 'posts' | 'chat_rooms' | 'characters' | 'stories',
    id: string,
    label: string
  ) => {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa "${label}" không? Hành động này không thể hoàn tác.`
    );
    if (!confirmed) return;

    setDeletingId(id);
    setNotice(null);
    try {
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      setNotice({ type: 'success', text: `Đã xóa "${label}" thành công.` });
      await onUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể xóa mục này.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const tabs: { id: SubSection; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'posts', label: 'Bài viết', count: posts.length, icon: <FileText className="w-4 h-4" /> },
    { id: 'rooms', label: 'Phòng chat', count: rooms.length, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'characters', label: 'Nhân vật', count: characters.length, icon: <Users className="w-4 h-4" /> },
    { id: 'stories', label: 'Bộ truyện', count: stories.length, icon: <BookOpen className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              section === t.id
                ? 'bg-[#1877F2] text-white'
                : 'bg-white dark:bg-[#242526] text-[#050505] dark:text-[#E4E6EB] border border-[#E4E6EB] dark:border-[#3A3B3C] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-xs ${
                section === t.id
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8]'
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Content List */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl border border-[#E4E6EB] dark:border-[#3A3B3C] divide-y divide-[#E4E6EB] dark:divide-[#3A3B3C] overflow-hidden">
        {section === 'posts' && (
          <>
            {posts.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Chưa có bài viết nào.
              </p>
            ) : (
              posts.map((post) => (
                <div key={post.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <CharacterAvatar character={post.character} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#050505] dark:text-[#E4E6EB]">
                        {post.character?.name ?? 'Nhân vật ẩn danh'}{' '}
                        <span className="font-normal text-xs text-[#65676B] dark:text-[#B0B3B8]">
                          · {post.fake_time} · {post.total_comments} bình luận
                        </span>
                      </p>
                      <p className="text-sm text-[#65676B] dark:text-[#B0B3B8] line-clamp-2 mt-0.5">
                        {post.content}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === post.id}
                    onClick={() =>
                      void handleDelete(
                        'posts',
                        post.id,
                        `Bài viết của ${post.character?.name ?? 'ẩn danh'}`
                      )
                    }
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold cursor-pointer"
                  >
                    {deletingId === post.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Xóa
                  </button>
                </div>
              ))
            )}
          </>
        )}

        {section === 'rooms' && (
          <>
            {rooms.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Chưa có phòng chat nào.
              </p>
            ) : (
              rooms.map((room) => (
                <div key={room.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                      {room.title}
                    </p>
                    <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] mt-0.5 truncate">
                      {room.room_type === 'group' ? 'Nhóm chat' : 'Chat 1-1'} ·{' '}
                      {room.messages.length} tin nhắn
                      {room.description ? ` · ${room.description}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === room.id}
                    onClick={() => void handleDelete('chat_rooms', room.id, room.title)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold cursor-pointer"
                  >
                    {deletingId === room.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Xóa
                  </button>
                </div>
              ))
            )}
          </>
        )}

        {section === 'characters' && (
          <>
            {characters.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Chưa có nhân vật nào.
              </p>
            ) : (
              characters.map((char) => (
                <div key={char.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <CharacterAvatar character={char} size="sm" showOnline />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                        {char.name}
                        {char.badge && (
                          <span className="ml-2 text-xs font-normal text-[#1877F2]">
                            {char.badge}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] truncate">
                        {char.story?.name ?? 'Chưa gán bộ truyện'}
                        {char.bio ? ` · ${char.bio}` : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === char.id}
                    onClick={() =>
                      void handleDelete(
                        'characters',
                        char.id,
                        `nhân vật ${char.name} (sẽ xóa luôn bài viết & bình luận của nhân vật này)`
                      )
                    }
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold cursor-pointer"
                  >
                    {deletingId === char.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Xóa
                  </button>
                </div>
              ))
            )}
          </>
        )}

        {section === 'stories' && (
          <>
            {stories.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
                Chưa có bộ truyện nào.
              </p>
            ) : (
              stories.map((story) => (
                <div key={story.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: story.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                        {story.name}
                      </p>
                      {story.description && (
                        <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] truncate">
                          {story.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === story.id}
                    onClick={() => void handleDelete('stories', story.id, `bộ truyện ${story.name}`)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 text-xs font-semibold cursor-pointer"
                  >
                    {deletingId === story.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Xóa
                  </button>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}
