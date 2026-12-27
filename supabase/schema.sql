-- ============================================================================
-- MÙA HÈ CÓ VE - SUPABASE DATABASE SCHEMA (BẢN ĐẦY ĐỦ + PHÂN QUYỀN GRANT)
-- Chạy toàn bộ file này trong Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- Lưu ý: Nếu bảng cũ từ lần thử trước bị lệch cột (ví dụ bảng stories thiếu cột name),
-- hãy chạy dòng DROP bên dưới để tạo lại 6 bảng sạch sẽ (chỉ dùng khi chưa có dữ liệu cần giữ):
DROP TABLE IF EXISTS public.chat_messages CASCADE;
DROP TABLE IF EXISTS public.chat_rooms CASCADE;
DROP TABLE IF EXISTS public.comments CASCADE;
DROP TABLE IF EXISTS public.posts CASCADE;
DROP TABLE IF EXISTS public.characters CASCADE;
DROP TABLE IF EXISTS public.stories CASCADE;

-- 1. Bảng Bộ truyện (stories)
CREATE TABLE public.stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#1877F2',
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Bảng Nhân vật (characters)
CREATE TABLE public.characters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID REFERENCES public.stories(id) ON DELETE SET NULL,
  name TEXT NOT NULL UNIQUE,
  avatar_url TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  is_online BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Bảng Bài viết (posts)
CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id UUID NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  fake_time TEXT NOT NULL DEFAULT 'Vừa xong',
  reactions JSONB NOT NULL DEFAULT '{"like": 0, "love": 0, "haha": 0, "wow": 0, "sad": 0, "angry": 0}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Bảng Bình luận (comments) - Hỗ trợ lồng nhau 2 cấp qua parent_id và 6 cảm xúc
CREATE TABLE public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  character_id UUID NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  likes_count INTEGER NOT NULL DEFAULT 0,
  reactions JSONB NOT NULL DEFAULT '{"like": 0, "love": 0, "haha": 0, "wow": 0, "sad": 0, "angry": 0}'::jsonb,
  fake_time TEXT NOT NULL DEFAULT 'Vừa xong',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Bảng Phòng chat (chat_rooms)
CREATE TABLE public.chat_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  room_type TEXT NOT NULL DEFAULT 'group' CHECK (room_type IN ('group', 'direct')),
  pov_character_id UUID REFERENCES public.characters(id) ON DELETE SET NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Bảng Tin nhắn phòng chat (chat_messages)
CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
  character_id UUID REFERENCES public.characters(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system', 'timestamp')),
  content TEXT NOT NULL,
  is_right BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- CHỈ MỤC (INDEXES) TỐI ƯU TỐC ĐỘ TẢI TRANG
-- ============================================================================
CREATE INDEX idx_characters_story_id ON public.characters(story_id);
CREATE INDEX idx_posts_character_id ON public.posts(character_id);
CREATE INDEX idx_posts_created_at ON public.posts(created_at DESC);
CREATE INDEX idx_comments_post_id_order ON public.comments(post_id, sort_order ASC, created_at ASC);
CREATE INDEX idx_comments_parent_id ON public.comments(parent_id);
CREATE INDEX idx_chat_messages_room_order ON public.chat_messages(room_id, sort_order ASC, created_at ASC);

-- ============================================================================
-- CẤP QUYỀN TRUY CẬP BẢNG (BẮT BUỘC VỚI SUPABASE PUBLISHABLE KEY)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON
  public.stories,
  public.characters,
  public.posts,
  public.comments,
  public.chat_rooms,
  public.chat_messages
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON
  public.stories,
  public.characters,
  public.posts,
  public.comments,
  public.chat_rooms,
  public.chat_messages
TO authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Độc giả công khai: chỉ được XEM (SELECT)
-- Admin đã đăng nhập (authenticated): được THÊM / SỬA / XÓA
-- ============================================================================
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read stories" ON public.stories
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public read characters" ON public.characters
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public read posts" ON public.posts
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public read comments" ON public.comments
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public read chat_rooms" ON public.chat_rooms
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public read chat_messages" ON public.chat_messages
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admin write stories" ON public.stories
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin write characters" ON public.characters
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin write posts" ON public.posts
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin write comments" ON public.comments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin write chat_rooms" ON public.chat_rooms
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Admin write chat_messages" ON public.chat_messages
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============================================================================
-- HÀM RPC AN TOÀN CHO ĐỘC GIẢ THẢ CẢM XÚC KHÔNG CẦN ĐĂNG NHẬP
-- Chỉ cho phép tăng (+1) hoặc giảm (-1) đúng 1 trong 6 loại cảm xúc hợp lệ
-- ============================================================================
CREATE OR REPLACE FUNCTION public.increment_post_reaction(
  p_post_id UUID,
  p_reaction TEXT,
  p_delta INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed TEXT[] := ARRAY['like', 'love', 'haha', 'wow', 'sad', 'angry'];
  v_safe_delta INTEGER;
  v_new_reactions JSONB;
BEGIN
  IF NOT (p_reaction = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Loại cảm xúc không hợp lệ: %', p_reaction;
  END IF;

  IF p_delta >= 1 THEN
    v_safe_delta := 1;
  ELSIF p_delta <= -1 THEN
    v_safe_delta := -1;
  ELSE
    v_safe_delta := 0;
  END IF;

  UPDATE public.posts
  SET reactions = jsonb_set(
    COALESCE(reactions, '{"like":0,"love":0,"haha":0,"wow":0,"sad":0,"angry":0}'::jsonb),
    ARRAY[p_reaction],
    to_jsonb(GREATEST(0, COALESCE((reactions ->> p_reaction)::INTEGER, 0) + v_safe_delta)),
    true
  )
  WHERE id = p_post_id
  RETURNING reactions INTO v_new_reactions;

  IF v_new_reactions IS NULL THEN
    RAISE EXCEPTION 'Không tìm thấy bài viết với id: %', p_post_id;
  END IF;

  RETURN v_new_reactions;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_post_reaction(UUID, TEXT, INTEGER) TO anon, authenticated;

-- Hàm RPC an toàn cho độc giả thả 6 cảm xúc trên bình luận
CREATE OR REPLACE FUNCTION public.increment_comment_reaction(
  p_comment_id UUID,
  p_reaction TEXT,
  p_delta INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed TEXT[] := ARRAY['like', 'love', 'haha', 'wow', 'sad', 'angry'];
  v_safe_delta INTEGER;
  v_new_reactions JSONB;
BEGIN
  IF NOT (p_reaction = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Loại cảm xúc không hợp lệ: %', p_reaction;
  END IF;

  IF p_delta >= 1 THEN
    v_safe_delta := 1;
  ELSIF p_delta <= -1 THEN
    v_safe_delta := -1;
  ELSE
    v_safe_delta := 0;
  END IF;

  UPDATE public.comments
  SET reactions = jsonb_set(
    COALESCE(reactions, '{"like":0,"love":0,"haha":0,"wow":0,"sad":0,"angry":0}'::jsonb),
    ARRAY[p_reaction],
    to_jsonb(GREATEST(0, COALESCE((reactions ->> p_reaction)::INTEGER, 0) + v_safe_delta)),
    true
  )
  WHERE id = p_comment_id
  RETURNING reactions INTO v_new_reactions;

  IF v_new_reactions IS NULL THEN
    RAISE EXCEPTION 'Không tìm thấy bình luận với id: %', p_comment_id;
  END IF;

  RETURN v_new_reactions;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_comment_reaction(UUID, TEXT, INTEGER) TO anon, authenticated;
