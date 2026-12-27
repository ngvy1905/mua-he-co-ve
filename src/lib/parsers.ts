import { Character, STORY_COLOR_PRESETS } from '@/types/database';

export interface ParseError {
  line: number;
  message: string;
}

export interface ParsedCommentItem {
  line: number;
  characterId: string;
  characterName: string;
  content: string;
  likesCount: number;
  fakeTime: string;
  isReply: boolean;
  parentIndex: number | null;
}

export interface ParsedChatMessage {
  line: number;
  messageType: 'text' | 'system' | 'timestamp';
  characterId: string | null;
  characterName: string | null;
  content: string;
  isRight: boolean;
}

export interface NormalizedImportCharacter {
  name: string;
  story: string;
  storyColor?: string;
  badge: string;
  avatarUrl: string;
  bio: string;
  isOnline: boolean;
}

function normalizeName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildCharacterLookup(characters: Character[]): Map<string, Character> {
  const map = new Map<string, Character>();
  for (const ch of characters) {
    map.set(normalizeName(ch.name), ch);
  }
  return map;
}

/**
 * Cú pháp bình luận:
 *   Tên Nhân Vật: Nội dung | Số like | Thời gian
 *   -> Tên Nhân Vật: Nội dung trả lời | Số like | Thời gian
 */
export function parseCommentScript(
  script: string,
  characters: Character[]
): {
  items: ParsedCommentItem[];
  errors: ParseError[];
  missingCharacters: string[];
} {
  const lookup = buildCharacterLookup(characters);
  const lines = script.split(/\r?\n/);
  const items: ParsedCommentItem[] = [];
  const errors: ParseError[] = [];
  const missingSet = new Set<string>();
  let lastRootIndex: number | null = null;

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    let isReply = false;
    let body = trimmed;

    if (trimmed.startsWith('->')) {
      isReply = true;
      body = trimmed.slice(2).trim();
    } else if (trimmed.startsWith('↳')) {
      isReply = true;
      body = trimmed.slice(1).trim();
    }

    if (isReply && lastRootIndex === null) {
      errors.push({
        line: lineNum,
        message: 'Bình luận trả lời ("-> ") phải nằm sau ít nhất một bình luận gốc.',
      });
      return;
    }

    const colonIdx = body.indexOf(':');
    if (colonIdx === -1) {
      errors.push({
        line: lineNum,
        message:
          'Thiếu dấu hai chấm ":" phân tách tên nhân vật và nội dung. Mẫu: Tên Nhân Vật: Nội dung | 10 | 5 phút trước',
      });
      return;
    }

    const charNameRaw = body.slice(0, colonIdx).trim();
    const rest = body.slice(colonIdx + 1).trim();

    if (!charNameRaw) {
      errors.push({
        line: lineNum,
        message: 'Thiếu tên nhân vật trước dấu ":".',
      });
      return;
    }

    const matchedChar = lookup.get(normalizeName(charNameRaw));
    if (!matchedChar) {
      missingSet.add(charNameRaw);
      errors.push({
        line: lineNum,
        message: `Nhân vật "${charNameRaw}" chưa tồn tại trong hệ thống.`,
      });
      return;
    }

    const parts = rest.split('|').map((p) => p.trim());
    const content = parts[0] ?? '';
    if (!content) {
      errors.push({
        line: lineNum,
        message: `Thiếu nội dung bình luận cho nhân vật "${charNameRaw}".`,
      });
      return;
    }

    let likesCount = 0;
    let fakeTime = 'Vừa xong';

    if (parts.length >= 2 && parts[1] !== '') {
      const parsedLikes = Number(parts[1].replace(/[^\d-]/g, ''));
      if (Number.isFinite(parsedLikes) && parsedLikes >= 0) {
        likesCount = Math.floor(parsedLikes);
      } else if (parts.length === 2) {
        // Người dùng chỉ ghi "Nội dung | Thời gian"
        fakeTime = parts[1];
      }
    }

    if (parts.length >= 3 && parts[2] !== '') {
      fakeTime = parts[2];
    }

    const itemIndex = items.length;
    items.push({
      line: lineNum,
      characterId: matchedChar.id,
      characterName: matchedChar.name,
      content,
      likesCount,
      fakeTime,
      isReply,
      parentIndex: isReply ? lastRootIndex : null,
    });

    if (!isReply) {
      lastRootIndex = itemIndex;
    }
  });

  return {
    items,
    errors,
    missingCharacters: Array.from(missingSet),
  };
}

/**
 * Cú pháp phòng chat:
 *   [Hệ thống]: Nội dung thông báo
 *   [Mốc thời gian] (VD: [23:45], [15 phút sau])
 *   Tên Nhân Vật: Nội dung (bong bóng bên trái, hoặc phải nếu là nhân vật POV)
 *   > Tên Nhân Vật: Nội dung (bong bóng màu xanh bên phải)
 */
export function parseChatScript(
  script: string,
  characters: Character[],
  povCharacterId?: string | null
): {
  messages: ParsedChatMessage[];
  errors: ParseError[];
  missingCharacters: string[];
} {
  const lookup = buildCharacterLookup(characters);
  const lines = script.split(/\r?\n/);
  const messages: ParsedChatMessage[] = [];
  const errors: ParseError[] = [];
  const missingSet = new Set<string>();

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    // 1. Dòng thông báo hệ thống: [Hệ thống]: Nội dung
    const systemMatch = trimmed.match(/^\[(?:hệ\s*thống|he\s*thong|system)\]\s*:?\s*(.+)$/i);
    if (systemMatch) {
      const content = systemMatch[1].trim();
      if (!content) {
        errors.push({
          line: lineNum,
          message: 'Dòng [Hệ thống] đang bị trống nội dung.',
        });
        return;
      }
      messages.push({
        line: lineNum,
        messageType: 'system',
        characterId: null,
        characterName: null,
        content,
        isRight: false,
      });
      return;
    }

    // 2. Dòng mốc thời gian: [23:45] hoặc [15 phút sau]
    if (trimmed.startsWith('[') && trimmed.endsWith(']') && trimmed.length > 2) {
      const timeLabel = trimmed.slice(1, -1).trim();
      if (!timeLabel) {
        errors.push({
          line: lineNum,
          message: 'Mốc thời gian trong dấu ngoặc vuông đang trống.',
        });
        return;
      }
      messages.push({
        line: lineNum,
        messageType: 'timestamp',
        characterId: null,
        characterName: null,
        content: timeLabel,
        isRight: false,
      });
      return;
    }

    // 3. Dòng hội thoại nhân vật (có thể bắt đầu bằng ">" cho bên phải)
    let forceRight = false;
    let body = trimmed;
    if (trimmed.startsWith('>')) {
      forceRight = true;
      body = trimmed.slice(1).trim();
    }

    const colonIdx = body.indexOf(':');
    if (colonIdx === -1) {
      errors.push({
        line: lineNum,
        message:
          'Sai cú pháp. Dùng "Tên Nhân Vật: Nội dung", "> Tên Nhân Vật: Nội dung", "[Hệ thống]: ..." hoặc "[Mốc thời gian]".',
      });
      return;
    }

    const charNameRaw = body.slice(0, colonIdx).trim();
    const content = body.slice(colonIdx + 1).trim();

    if (!charNameRaw) {
      errors.push({
        line: lineNum,
        message: 'Thiếu tên nhân vật trước dấu ":".',
      });
      return;
    }

    if (!content) {
      errors.push({
        line: lineNum,
        message: `Thiếu nội dung tin nhắn của "${charNameRaw}".`,
      });
      return;
    }

    const matchedChar = lookup.get(normalizeName(charNameRaw));
    if (!matchedChar) {
      missingSet.add(charNameRaw);
      errors.push({
        line: lineNum,
        message: `Nhân vật "${charNameRaw}" chưa tồn tại trong hệ thống. Hãy thêm nhân vật này ở tab "Nhân vật & Import JSON" trước.`,
      });
      return;
    }

    const isRight = forceRight || (Boolean(povCharacterId) && matchedChar.id === povCharacterId);

    messages.push({
      line: lineNum,
      messageType: 'text',
      characterId: matchedChar.id,
      characterName: matchedChar.name,
      content,
      isRight,
    });
  });

  return {
    messages,
    errors,
    missingCharacters: Array.from(missingSet),
  };
}

export function parseCharacterImportJson(rawJson: string): {
  items: NormalizedImportCharacter[];
  error: string | null;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return {
        items: [],
        error: 'Dữ liệu JSON phải là một mảng (bắt đầu bằng [ và kết thúc bằng ]).',
      };
    }

    const items: NormalizedImportCharacter[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const row = parsed[i];
      if (!row || typeof row !== 'object') {
        return {
          items: [],
          error: `Phần tử thứ ${i + 1} không phải là đối tượng JSON hợp lệ.`,
        };
      }
      const obj = row as Record<string, unknown>;
      const name = String(obj.name ?? obj.ten ?? '').trim();
      if (!name) {
        return {
          items: [],
          error: `Phần tử thứ ${i + 1} bị thiếu trường "name" (tên nhân vật).`,
        };
      }

      const story = String(obj.story ?? obj.bo_truyen ?? '').trim();
      const storyColorRaw = String(obj.story_color ?? obj.color ?? obj.mau ?? '').trim();
      const badge = String(obj.badge ?? obj.danh_hieu ?? '').trim();
      const avatarUrl = String(obj.avatar_url ?? obj.avatar ?? '').trim();
      const bio = String(obj.bio ?? obj.tieu_su ?? '').trim();
      const isOnlineRaw = obj.is_online ?? obj.online;
      const isOnline = typeof isOnlineRaw === 'boolean' ? isOnlineRaw : true;

      items.push({
        name,
        story,
        storyColor: /^#[0-9a-fA-F]{3,8}$/.test(storyColorRaw) ? storyColorRaw : undefined,
        badge,
        avatarUrl,
        bio,
        isOnline,
      });
    }

    if (items.length === 0) {
      return { items: [], error: 'Mảng JSON đang trống, chưa có nhân vật nào.' };
    }

    return { items, error: null };
  } catch (err) {
    return {
      items: [],
      error: `Lỗi cú pháp JSON: ${err instanceof Error ? err.message : 'Không thể đọc dữ liệu.'}`,
    };
  }
}

export function pickStoryColor(index: number): string {
  return STORY_COLOR_PRESETS[index % STORY_COLOR_PRESETS.length];
}
