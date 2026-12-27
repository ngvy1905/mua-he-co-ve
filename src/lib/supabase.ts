import { createClient } from '@supabase/supabase-js';
import { DEFAULT_REACTIONS, ReactionKey, ReactionsMap } from '@/types/database';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('your-project-id');

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key'
);

export function normalizeReactions(raw: unknown): ReactionsMap {
  const result: ReactionsMap = { ...DEFAULT_REACTIONS };
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    (Object.keys(DEFAULT_REACTIONS) as ReactionKey[]).forEach((key) => {
      const val = Number(obj[key]);
      result[key] = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    });
  }
  return result;
}

export function normalizeCommentReactions(
  raw: unknown,
  fallbackLikesCount = 0
): ReactionsMap {
  const result = normalizeReactions(raw);
  const total = (Object.keys(result) as ReactionKey[]).reduce(
    (sum, k) => sum + result[k],
    0
  );
  if (total === 0 && fallbackLikesCount > 0) {
    result.like = Math.floor(fallbackLikesCount);
  }
  return result;
}
