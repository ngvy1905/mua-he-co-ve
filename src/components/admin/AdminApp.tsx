'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { Session } from '@supabase/supabase-js';
import {
  PenSquare,
  MessageSquarePlus,
  Users,
  Trash2,
  LogOut,
  ExternalLink,
  Sun,
  Moon,
  SunMedium,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  Character,
  CharacterWithStory,
  ChatMessage,
  ChatRoom,
  ChatRoomWithMessages,
  Comment,
  Post,
  PostWithRelations,
  Story,
} from '@/types/database';
import {
  isSupabaseConfigured,
  normalizeReactions,
  supabase,
} from '@/lib/supabase';
import { useTheme } from '@/components/ThemeProvider';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { CreatePostTab } from '@/components/admin/CreatePostTab';
import { CreateChatTab } from '@/components/admin/CreateChatTab';
import { CharactersAdminTab } from '@/components/admin/CharactersAdminTab';
import { ManageContentTab } from '@/components/admin/ManageContentTab';

type AdminTab = 'post' | 'chat' | 'characters' | 'manage';

export function AdminApp() {
  const { theme, toggleTheme } = useTheme();
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('post');
  const [loadingData, setLoadingData] = useState(false);

  const [stories, setStories] = useState<Story[]>([]);
  const [characters, setCharacters] = useState<CharacterWithStory[]>([]);
  const [posts, setPosts] = useState<PostWithRelations[]>([]);
  const [rooms, setRooms] = useState<ChatRoomWithMessages[]>([]);

  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      if (!isSupabaseConfigured) {
        if (mounted) setAuthChecked(true);
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (mounted) {
        setSession(data.session ?? null);
        setAuthChecked(true);
      }
    }

    void initAuth();

    if (!isSupabaseConfigured) return;

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession);
        setAuthChecked(true);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const fetchAdminData = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoadingData(true);
    try {
      const [
        storiesRes,
        charactersRes,
        postsRes,
        commentsRes,
        roomsRes,
        messagesRes,
      ] = await Promise.all([
        supabase.from('stories').select('*').order('name', { ascending: true }),
        supabase.from('characters').select('*').order('name', { ascending: true }),
        supabase.from('posts').select('*').order('created_at', { ascending: false }),
        supabase.from('comments').select('*'),
        supabase.from('chat_rooms').select('*').order('created_at', { ascending: false }),
        supabase.from('chat_messages').select('*').order('sort_order', { ascending: true }),
      ]);

      const storyList = (storiesRes.data ?? []) as Story[];
      const storyMap = new Map<string, Story>(storyList.map((s) => [s.id, s]));

      const charList: CharacterWithStory[] = ((charactersRes.data ?? []) as Character[]).map(
        (ch) => ({
          ...ch,
          story: ch.story_id ? storyMap.get(ch.story_id) ?? null : null,
        })
      );
      const charMap = new Map<string, CharacterWithStory>(charList.map((c) => [c.id, c]));

      const commentCountByPost = new Map<string, number>();
      for (const c of (commentsRes.data ?? []) as Comment[]) {
        commentCountByPost.set(c.post_id, (commentCountByPost.get(c.post_id) ?? 0) + 1);
      }

      const postList: PostWithRelations[] = ((postsRes.data ?? []) as Post[]).map((p) => ({
        ...p,
        reactions: normalizeReactions(p.reactions),
        character: charMap.get(p.character_id) ?? null,
        comments: [],
        total_comments: commentCountByPost.get(p.id) ?? 0,
      }));

      const messagesByRoom = new Map<string, ChatMessage[]>();
      for (const m of (messagesRes.data ?? []) as ChatMessage[]) {
        const list = messagesByRoom.get(m.room_id) ?? [];
        list.push(m);
        messagesByRoom.set(m.room_id, list);
      }

      const roomList: ChatRoomWithMessages[] = ((roomsRes.data ?? []) as ChatRoom[]).map(
        (r) => ({
          ...r,
          pov_character: r.pov_character_id
            ? charMap.get(r.pov_character_id) ?? null
            : null,
          messages: (messagesByRoom.get(r.id) ?? []).map((msg) => ({
            ...msg,
            character: msg.character_id ? charMap.get(msg.character_id) ?? null : null,
          })),
        })
      );

      setStories(storyList);
      setCharacters(charList);
      setPosts(postList);
      setRooms(roomList);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(() => {
      void fetchAdminData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [session, fetchAdminData]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5] dark:bg-[#18191A]">
        <Loader2 className="w-7 h-7 animate-spin text-[#1877F2]" />
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'post', label: 'Đăng bài & Bình luận', icon: <PenSquare className="w-4 h-4" /> },
    { id: 'chat', label: 'Tạo phòng chat', icon: <MessageSquarePlus className="w-4 h-4" /> },
    { id: 'characters', label: 'Nhân vật & Import JSON', icon: <Users className="w-4 h-4" /> },
    { id: 'manage', label: 'Quản lý / Xóa', icon: <Trash2 className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F2F5] dark:bg-[#18191A]">
      {/* Sticky Admin Header */}
      <header className="sticky top-0 z-40 bg-white dark:bg-[#242526] border-b border-[#E4E6EB] dark:border-[#3A3B3C] shadow-2xs">
        <div className="max-w-[1240px] mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1877F2] to-[#00A3FF] flex items-center justify-center text-white shrink-0">
              <SunMedium className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base text-[#050505] dark:text-[#E4E6EB] truncate">
                Quản trị — Mùa hè có Ve
              </h1>
              <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                {session.user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchAdminData()}
              disabled={loadingData}
              className="p-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
              title="Chuyển đổi Sáng/Tối"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#1877F2]" />
              )}
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-[#66A6FF] text-xs font-semibold hover:bg-[#D4E9FF]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Xem trang web</span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 text-xs font-semibold text-[#050505] dark:text-[#E4E6EB] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Admin Body */}
      <main className="max-w-[1240px] w-full mx-auto px-3 sm:px-4 py-5 space-y-5">
        {/* Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Bộ truyện', value: stories.length },
            { label: 'Nhân vật', value: characters.length },
            { label: 'Bài viết', value: posts.length },
            { label: 'Phòng chat', value: rooms.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white dark:bg-[#242526] rounded-xl px-4 py-3 border border-[#E4E6EB] dark:border-[#3A3B3C]"
            >
              <p className="text-xs text-[#65676B] dark:text-[#B0B3B8]">{stat.label}</p>
              <p className="text-xl font-bold text-[#050505] dark:text-[#E4E6EB] tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1877F2] text-white shadow-xs'
                    : 'bg-white dark:bg-[#242526] text-[#050505] dark:text-[#E4E6EB] border border-[#E4E6EB] dark:border-[#3A3B3C] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === 'post' && (
          <CreatePostTab characters={characters} onCreated={fetchAdminData} />
        )}
        {activeTab === 'chat' && (
          <CreateChatTab
            characters={characters}
            rooms={rooms}
            onCreated={fetchAdminData}
          />
        )}
        {activeTab === 'characters' && (
          <CharactersAdminTab stories={stories} onUpdated={fetchAdminData} />
        )}
        {activeTab === 'manage' && (
          <ManageContentTab
            posts={posts}
            rooms={rooms}
            characters={characters}
            stories={stories}
            onUpdated={fetchAdminData}
          />
        )}
      </main>
    </div>
  );
}
