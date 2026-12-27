-- ============================================================================
-- MÙA HÈ CÓ VE — NÂNG CẤP 6 CẢM XÚC CHO BÌNH LUẬN (KHÔNG MẤT DỮ LIỆU CŨ)
-- Chạy toàn bộ file này trong Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Thêm cột reactions (JSONB) vào bảng comments
ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL
  DEFAULT '{"like": 0, "love": 0, "haha": 0, "wow": 0, "sad": 0, "angry": 0}'::jsonb;

-- 2. Giữ nguyên số like cũ bằng cách đồng bộ likes_count sang reactions.like
UPDATE public.comments
SET reactions = jsonb_set(
  COALESCE(reactions, '{"like":0,"love":0,"haha":0,"wow":0,"sad":0,"angry":0}'::jsonb),
  ARRAY['like'],
  to_jsonb(GREATEST(COALESCE((reactions ->> 'like')::INTEGER, 0), COALESCE(likes_count, 0))),
  true
)
WHERE likes_count > 0;

-- 3. Hàm RPC an toàn cho độc giả thả 6 cảm xúc vào bình luận không cần đăng nhập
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
