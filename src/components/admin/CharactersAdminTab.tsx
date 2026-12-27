'use client';

import React, { useState } from 'react';
import {
  BookPlus,
  UserPlus,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { STORY_COLOR_PRESETS, Story } from '@/types/database';
import { parseCharacterImportJson, pickStoryColor } from '@/lib/parsers';
import { supabase } from '@/lib/supabase';
import { CharacterAvatar } from '@/components/CharacterAvatar';

interface CharactersAdminTabProps {
  stories: Story[];
  onUpdated: () => Promise<void>;
}

const SAMPLE_JSON = `[
  {
    "name": "Ngụy Vô Tiện",
    "story": "Ma Đạo Tổ Sư",
    "story_color": "#E11D48",
    "badge": "Di Lăng Lão Tổ",
    "avatar_url": "",
    "bio": "Thích uống Thiên Tử Tiếu và trêu chọc Hàm Quang Quân.",
    "is_online": true
  },
  {
    "name": "Lam Vong Cơ",
    "story": "Ma Đạo Tổ Sư",
    "badge": "Hàm Quang Quân",
    "bio": "Vân Thâm Bất Tri Xứ · Ba nghìn điều gia quy.",
    "is_online": true
  },
  {
    "name": "Tạ Liên",
    "story": "Thiên Quan Tứ Phúc",
    "story_color": "#0891B2",
    "badge": "Thái Tử Điện Hạ",
    "bio": "Nhặt đồng nát chuyên nghiệp, biết nấu ăn (nhưng đừng ăn thử).",
    "is_online": true
  }
]`;

export function CharactersAdminTab({ stories, onUpdated }: CharactersAdminTabProps) {
  // Single Story Form
  const [storyName, setStoryName] = useState('');
  const [storyColor, setStoryColor] = useState(STORY_COLOR_PRESETS[0]);
  const [storyDesc, setStoryDesc] = useState('');
  const [storySaving, setStorySaving] = useState(false);

  // Single Character Form
  const [charName, setCharName] = useState('');
  const [charStoryId, setCharStoryId] = useState(stories[0]?.id ?? '');
  const [charBadge, setCharBadge] = useState('');
  const [charAvatarUrl, setCharAvatarUrl] = useState('');
  const [charBio, setCharBio] = useState('');
  const [charOnline, setCharOnline] = useState(true);
  const [charSaving, setCharSaving] = useState(false);

  // Bulk JSON Import
  const [jsonInput, setJsonInput] = useState('');
  const [jsonImporting, setJsonImporting] = useState(false);

  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const effectiveStoryId =
    stories.some((s) => s.id === charStoryId) ? charStoryId : stories[0]?.id ?? '';

  const handleAddStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!storyName.trim()) {
      setNotice({ type: 'error', text: 'Vui lòng nhập tên bộ truyện.' });
      return;
    }

    setStorySaving(true);
    try {
      const { error } = await supabase.from('stories').upsert(
        {
          name: storyName.trim(),
          color: storyColor,
          description: storyDesc.trim(),
        },
        { onConflict: 'name' }
      );
      if (error) throw error;

      setStoryName('');
      setStoryDesc('');
      setNotice({ type: 'success', text: `Đã lưu bộ truyện "${storyName.trim()}" thành công!` });
      await onUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể thêm bộ truyện.',
      });
    } finally {
      setStorySaving(false);
    }
  };

  const handleAddCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!charName.trim()) {
      setNotice({ type: 'error', text: 'Vui lòng nhập tên nhân vật.' });
      return;
    }

    setCharSaving(true);
    try {
      const { error } = await supabase.from('characters').upsert(
        {
          name: charName.trim(),
          story_id: effectiveStoryId || null,
          badge: charBadge.trim(),
          avatar_url: charAvatarUrl.trim(),
          bio: charBio.trim(),
          is_online: charOnline,
        },
        { onConflict: 'name' }
      );
      if (error) throw error;

      setCharName('');
      setCharBadge('');
      setCharAvatarUrl('');
      setCharBio('');
      setCharOnline(true);
      setNotice({ type: 'success', text: `Đã thêm/cập nhật nhân vật "${charName.trim()}"!` });
      await onUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể thêm nhân vật.',
      });
    } finally {
      setCharSaving(false);
    }
  };

  const handleBulkImport = async () => {
    setNotice(null);
    const { items, error } = parseCharacterImportJson(jsonInput);
    if (error) {
      setNotice({ type: 'error', text: error });
      return;
    }

    setJsonImporting(true);
    try {
      // 1. Lấy danh sách bộ truyện hiện có
      const { data: existingStoriesData, error: fetchStoriesErr } = await supabase
        .from('stories')
        .select('id, name, color');

      if (fetchStoriesErr) throw fetchStoriesErr;

      const storyMap = new Map<string, string>();
      for (const s of existingStoriesData ?? []) {
        storyMap.set(s.name.normalize('NFC').trim().toLowerCase(), s.id);
      }

      // 2. Tìm các bộ truyện chưa tồn tại và tạo mới tự động
      const storiesToCreate = new Map<string, { name: string; color: string }>();
      let colorCursor = (existingStoriesData ?? []).length;

      for (const item of items) {
        if (!item.story) continue;
        const normKey = item.story.normalize('NFC').trim().toLowerCase();
        if (!storyMap.has(normKey) && !storiesToCreate.has(normKey)) {
          storiesToCreate.set(normKey, {
            name: item.story,
            color: item.storyColor ?? pickStoryColor(colorCursor++),
          });
        }
      }

      let createdStoriesCount = 0;
      if (storiesToCreate.size > 0) {
        const { data: insertedStories, error: insertStoriesErr } = await supabase
          .from('stories')
          .upsert(Array.from(storiesToCreate.values()), { onConflict: 'name' })
          .select('id, name');

        if (insertStoriesErr) throw insertStoriesErr;
        createdStoriesCount = insertedStories?.length ?? 0;

        for (const s of insertedStories ?? []) {
          storyMap.set(s.name.normalize('NFC').trim().toLowerCase(), s.id);
        }
      }

      // 3. Upsert nhân vật theo tên để tránh trùng lặp (khử trùng trong cùng 1 batch)
      const dedupedByName = new Map<
        string,
        {
          name: string;
          story_id: string | null;
          badge: string;
          avatar_url: string;
          bio: string;
          is_online: boolean;
        }
      >();

      for (const item of items) {
        const storyId = item.story
          ? storyMap.get(item.story.normalize('NFC').trim().toLowerCase()) ?? null
          : null;

        dedupedByName.set(item.name.normalize('NFC').trim().toLowerCase(), {
          name: item.name,
          story_id: storyId,
          badge: item.badge,
          avatar_url: item.avatarUrl,
          bio: item.bio,
          is_online: item.isOnline,
        });
      }

      const payload = Array.from(dedupedByName.values());
      const { error: upsertErr } = await supabase
        .from('characters')
        .upsert(payload, { onConflict: 'name' });

      if (upsertErr) throw upsertErr;

      setJsonInput('');
      setNotice({
        type: 'success',
        text: `Import thành công ${payload.length} nhân vật${
          createdStoriesCount > 0
            ? ` (tự động tạo thêm ${createdStoriesCount} bộ truyện mới)`
            : ''
        }!`,
      });
      await onUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi import JSON.',
      });
    } finally {
      setJsonImporting(false);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Row 1: Add Story + Add Single Character */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form 1: Add Story */}
        <form
          onSubmit={handleAddStory}
          className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4"
        >
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
            <BookPlus className="w-4 h-4 text-[#1877F2]" />
            Thêm bộ truyện mới
          </h2>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Tên bộ truyện <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={storyName}
              onChange={(e) => setStoryName(e.target.value)}
              placeholder="VD: Ma Đạo Tổ Sư"
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Màu nhận diện bộ truyện
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {STORY_COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setStoryColor(c)}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    storyColor === c ? 'scale-110 ring-2 ring-offset-2 ring-[#1877F2] dark:ring-offset-[#242526]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Chọn màu ${c}`}
                />
              ))}
              <input
                type="color"
                value={storyColor}
                onChange={(e) => setStoryColor(e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                title="Chọn màu tùy chỉnh"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Mô tả ngắn (tùy chọn)
            </label>
            <input
              type="text"
              value={storyDesc}
              onChange={(e) => setStoryDesc(e.target.value)}
              placeholder="Tác giả, thể loại..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>

          <button
            type="submit"
            disabled={storySaving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {storySaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Lưu bộ truyện
          </button>
        </form>

        {/* Form 2: Add Single Character */}
        <form
          onSubmit={handleAddCharacter}
          className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#1877F2]" />
              Thêm lẻ 1 nhân vật
            </h2>
            <CharacterAvatar
              name={charName || 'NV'}
              avatarUrl={charAvatarUrl}
              storyColor={stories.find((s) => s.id === effectiveStoryId)?.color}
              size="sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Tên nhân vật <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                placeholder="VD: Ngụy Vô Tiện"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Bộ truyện
              </label>
              <select
                value={effectiveStoryId}
                onChange={(e) => setCharStoryId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              >
                <option value="">— Chưa gán bộ truyện —</option>
                {stories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Danh hiệu (Badge)
              </label>
              <input
                type="text"
                value={charBadge}
                onChange={(e) => setCharBadge(e.target.value)}
                placeholder="VD: Di Lăng Lão Tổ"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
                Link ảnh đại diện (Avatar)
              </label>
              <input
                type="url"
                value={charAvatarUrl}
                onChange={(e) => setCharAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#050505] dark:text-[#E4E6EB]">
              Tiểu sử (Bio)
            </label>
            <textarea
              rows={2}
              value={charBio}
              onChange={(e) => setCharBio(e.target.value)}
              placeholder="Giới thiệu ngắn hiển thị trong hồ sơ nhân vật..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-[#050505] dark:text-[#E4E6EB] cursor-pointer">
              <input
                type="checkbox"
                checked={charOnline}
                onChange={(e) => setCharOnline(e.target.checked)}
                className="w-4 h-4 accent-[#1877F2] rounded"
              />
              <span>Hiển thị chấm xanh &ldquo;Đang hoạt động&rdquo;</span>
            </label>

            <button
              type="submit"
              disabled={charSaving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {charSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Lưu nhân vật
            </button>
          </div>
        </form>
      </div>

      {/* Row 2: Bulk JSON Import */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl p-5 border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB] flex items-center gap-2">
              <FileJson className="w-4 h-4 text-[#1877F2]" />
              Import hàng loạt nhân vật bằng JSON
            </h2>
            <p className="text-xs text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
              Tự động tạo bộ truyện mới nếu tên trong trường <code>&quot;story&quot;</code> chưa có, và dùng{' '}
              <code>upsert</code> theo tên nhân vật để cập nhật mà không tạo trùng.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setJsonInput(SAMPLE_JSON)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-[#66A6FF] text-xs font-semibold hover:bg-[#D4E9FF] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Điền JSON mẫu
          </button>
        </div>

        <textarea
          rows={10}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder='Dán mảng JSON nhân vật vào đây... Bấm "Điền JSON mẫu" ở góc phải để xem cấu trúc.'
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] text-xs sm:text-sm font-mono text-[#050505] dark:text-[#E4E6EB] placeholder:text-[#65676B]/70 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
        />

        <div className="flex justify-end">
          <button
            type="button"
            disabled={jsonImporting || !jsonInput.trim()}
            onClick={() => void handleBulkImport()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {jsonImporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang nạp dữ liệu...
              </>
            ) : (
              <>
                <FileJson className="w-4 h-4" />
                Nạp danh sách nhân vật (JSON)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
