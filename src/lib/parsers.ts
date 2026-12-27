import {
  Character,
  DEFAULT_REACTIONS,
  ReactionKey,
  ReactionsMap,
  STORY_COLOR_PRESETS,
} from '@/types/database';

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
  reactions: ReactionsMap;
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

const STANDALONE_IMAGE_URL_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|bmp)(?:\?\S*)?)$/i;

export function encodeChatMessageContent(text: string, imageUrl?: string): string {
  const cleanImg = (imageUrl ?? '').trim();
  const cleanText = text.trim();
  if (!cleanImg) return cleanText;
  return cleanText ? `[img]${cleanImg}[/img]\n${cleanText}` : `[img]${cleanImg}[/img]`;
}

export function extractChatMessageMedia(rawContent: string): {
  imageUrl: string | null;
  text: string;
} {
  const trimmed = rawContent.trim();
  if (!trimmed) return { imageUrl: null, text: '' };

  // 1. Định dạng chuẩn: [img]https://...[/img] kèm chú thích tùy chọn
  const tagMatch = trimmed.match(/\[img\](https?:\/\/[^\s\]]+)\[\/img\]/i);
  if (tagMatch) {
    const imageUrl = tagMatch[1].trim();
    const text = trimmed.replace(tagMatch[0], '').trim();
    return { imageUrl, text };
  }

  // 2. Định dạng kịch bản nhanh: [ảnh] https://... hoặc [img] https://... (có thể kèm "| chú thích")
  const prefixMatch = trimmed.match(
    /^\[(?:ảnh|anh|hình|hinh|img|image)\]\s*:?\s*(https?:\/\/[^\s|]+)(?:\s*\|\s*([\s\S]+)|\s+([\s\S]+))?$/i
  );
  if (prefixMatch) {
    const imageUrl = prefixMatch[1].trim();
    const text = (prefixMatch[2] ?? prefixMatch[3] ?? '').trim();
    return { imageUrl, text };
  }

  // 3. Tự nhận diện nếu cả tin nhắn chỉ là một đường link ảnh trực tiếp
  const standaloneMatch = trimmed.match(STANDALONE_IMAGE_URL_RE);
  if (standaloneMatch) {
    return { imageUrl: standaloneMatch[1].trim(), text: '' };
  }

  return { imageUrl: null, text: rawContent };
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

function sumReactionsMap(map: ReactionsMap): number {
  return (Object.keys(DEFAULT_REACTIONS) as ReactionKey[]).reduce(
    (sum, k) => sum + (map[k] ?? 0),
    0
  );
}

/**
 * Hỗ trợ đọc cảm xúc trong kịch bản bình luận:
 * - Số đơn thuần: "25" -> like: 25
 * - Kèm emoji: "😆25 ❤️10", "👍 12, 😢 3"
 * - Kèm tên tiếng Anh: "haha:25 love:10", "wow 5"
 */
function parseCommentReactionsToken(token: string): ReactionsMap | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  // 1. Số nguyên đơn thuần (VD: "25")
  if (/^\d+$/.test(trimmed)) {
    return { ...DEFAULT_REACTIONS, like: parseInt(trimmed, 10) };
  }

  const result: ReactionsMap = { ...DEFAULT_REACTIONS };
  let matchedAny = false;

  const emojiMap: Record<string, ReactionKey> = {
    '👍': 'like',
    '❤️': 'love',
    '❤': 'love',
    '♥': 'love',
    '😆': 'haha',
    '😂': 'haha',
    '😮': 'wow',
    '😢': 'sad',
    '😭': 'sad',
    '😡': 'angry',
    '😠': 'angry',
  };

  // Match emoji + optional space/colon + number (or number before emoji)
  const emojiRegex =
    /(👍|❤️|❤|♥|😆|😂|😮|😢|😭|😡|😠)\s*:?\s*(\d+)|(\d+)\s*(👍|❤️|❤|♥|😆|😂|😮|😢|😭|😡|😠)/gu;
  let m: RegExpExecArray | null;
  while ((m = emojiRegex.exec(trimmed)) !== null) {
    const emoji = m[1] ?? m[4];
    const num = parseInt(m[2] ?? m[3], 10);
    const key = emojiMap[emoji];
    if (key && Number.isFinite(num) && num >= 0) {
      result[key] += num;
      matchedAny = true;
    }
  }

  // Match text key + optional colon/space + number (VD: "haha:25 love:10")
  const textRegex = /\b(like|love|haha|wow|sad|angry)\s*:?\s*(\d+)\b/gi;
  while ((m = textRegex.exec(trimmed)) !== null) {
    const key = m[1].toLowerCase() as ReactionKey;
    const num = parseInt(m[2], 10);
    if (Number.isFinite(num) && num >= 0) {
      result[key] += num;
      matchedAny = true;
    }
  }

  return matchedAny ? result : null;
}

/**
 * Cú pháp bình luận:
 *   Tên Nhân Vật: Nội dung | Số like hoặc cảm xúc (VD: 15 hoặc 😆20 ❤️10) | Thời gian
 *   -> Tên Nhân Vật: Nội dung trả lời | Cảm xúc | Thời gian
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

    let reactions: ReactionsMap = { ...DEFAULT_REACTIONS };
    let fakeTime = 'Vừa xong';

    if (parts.length >= 2 && parts[1] !== '') {
      const parsedReacts = parseCommentReactionsToken(parts[1]);
      if (parsedReacts) {
        reactions = parsedReacts;
      } else if (parts.length === 2) {
        // Người dùng chỉ ghi "Nội dung | Thời gian"
        fakeTime = parts[1];
      }
    }

    if (parts.length >= 3 && parts[2] !== '') {
      fakeTime = parts[2];
    }

    const likesCount = sumReactionsMap(reactions);
    const itemIndex = items.length;
    items.push({
      line: lineNum,
      characterId: matchedChar.id,
      characterName: matchedChar.name,
      content,
      likesCount,
      reactions,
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
    const media = extractChatMessageMedia(content);
    const normalizedContent = media.imageUrl
      ? encodeChatMessageContent(media.text, media.imageUrl)
      : content;

    messages.push({
      line: lineNum,
      messageType: 'text',
      characterId: matchedChar.id,
      characterName: matchedChar.name,
      content: normalizedContent,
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

export interface ParsedImportComment {
  characterId: string;
  characterName: string;
  content: string;
  likesCount: number;
  reactions: ReactionsMap;
  fakeTime: string;
  replies: {
    characterId: string;
    characterName: string;
    content: string;
    likesCount: number;
    reactions: ReactionsMap;
    fakeTime: string;
  }[];
}

export interface ParsedImportPost {
  characterId: string;
  characterName: string;
  content: string;
  fakeTime: string;
  imageUrl: string;
  reactions: ReactionsMap;
  comments: ParsedImportComment[];
  totalComments: number;
}

export interface ParsedImportChatRoom {
  title: string;
  description: string;
  roomType: 'group' | 'direct';
  avatarUrl: string;
  povCharacterId: string | null;
  messages: {
    messageType: 'text' | 'system' | 'timestamp';
    characterId: string | null;
    characterName: string | null;
    content: string;
    isRight: boolean;
  }[];
}

function parseReactionsObject(raw: unknown): ReactionsMap {
  if (typeof raw === 'string') {
    return parseCommentReactionsToken(raw) ?? { ...DEFAULT_REACTIONS };
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return { ...DEFAULT_REACTIONS, like: Math.floor(raw) };
  }

  const result: ReactionsMap = { ...DEFAULT_REACTIONS };
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const keyAliasMap: Record<string, ReactionKey> = {
      like: 'like',
      likes: 'like',
      thich: 'like',
      '👍': 'like',
      love: 'love',
      heart: 'love',
      yeu: 'love',
      '❤️': 'love',
      '❤': 'love',
      '♥': 'love',
      haha: 'haha',
      cuoi: 'haha',
      '😆': 'haha',
      '😂': 'haha',
      wow: 'wow',
      '😮': 'wow',
      sad: 'sad',
      buon: 'sad',
      '😢': 'sad',
      '😭': 'sad',
      angry: 'angry',
      phanno: 'angry',
      gian: 'angry',
      '😡': 'angry',
      '😠': 'angry',
    };

    for (const [rawKey, rawVal] of Object.entries(obj)) {
      const normalizedKey = rawKey.trim().toLowerCase();
      const mapped = keyAliasMap[normalizedKey];
      const val = Number(rawVal);
      if (mapped && Number.isFinite(val) && val >= 0) {
        result[mapped] += Math.floor(val);
      }
    }
  }
  return result;
}

export function parsePostsImportJson(
  rawJson: string,
  characters: Character[]
): {
  items: ParsedImportPost[];
  errors: string[];
  missingCharacters: string[];
} {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { items: [], errors: [], missingCharacters: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      items: [],
      errors: [
        `Lỗi cú pháp JSON: ${err instanceof Error ? err.message : 'Không thể đọc dữ liệu.'}`,
      ],
      missingCharacters: [],
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      items: [],
      errors: ['Dữ liệu JSON phải là một mảng danh sách bài viết (bắt đầu bằng [ và kết thúc bằng ]).'],
      missingCharacters: [],
    };
  }

  if (parsed.length === 0) {
    return {
      items: [],
      errors: ['Mảng JSON đang trống, chưa có bài viết nào.'],
      missingCharacters: [],
    };
  }

  const lookup = buildCharacterLookup(characters);
  const items: ParsedImportPost[] = [];
  const errors: string[] = [];
  const missingSet = new Set<string>();

  parsed.forEach((row, idx) => {
    const postNum = idx + 1;
    if (!row || typeof row !== 'object') {
      errors.push(`Bài viết #${postNum}: không phải là đối tượng JSON hợp lệ.`);
      return;
    }

    const obj = row as Record<string, unknown>;
    const authorName = String(obj.author ?? obj.character ?? obj.name ?? '').trim();
    const content = String(obj.content ?? '').trim();
    const fakeTime = String(obj.fake_time ?? obj.time ?? 'Vừa xong').trim() || 'Vừa xong';
    const imageUrl = String(obj.image_url ?? obj.image ?? '').trim();
    const reactions = parseReactionsObject(obj.reactions ?? obj.reaction);

    if (!authorName) {
      errors.push(`Bài viết #${postNum}: thiếu tên nhân vật đăng bài ("author").`);
      return;
    }

    const matchedAuthor = lookup.get(normalizeName(authorName));
    if (!matchedAuthor) {
      missingSet.add(authorName);
      errors.push(`Bài viết #${postNum}: nhân vật "${authorName}" chưa tồn tại trong hệ thống.`);
    }

    if (!content) {
      errors.push(`Bài viết #${postNum}: thiếu nội dung bài viết ("content").`);
      return;
    }

    const comments: ParsedImportComment[] = [];
    let totalComments = 0;

    if (typeof obj.comments === 'string' && obj.comments.trim()) {
      const scriptParsed = parseCommentScript(obj.comments, characters);
      scriptParsed.missingCharacters.forEach((m) => missingSet.add(m));
      scriptParsed.errors.forEach((e) =>
        errors.push(`Bài viết #${postNum} (bình luận dòng ${e.line}): ${e.message}`)
      );

      let currentRoot: ParsedImportComment | null = null;
      for (const item of scriptParsed.items) {
        if (!item.isReply) {
          currentRoot = {
            characterId: item.characterId,
            characterName: item.characterName,
            content: item.content,
            likesCount: item.likesCount,
            reactions: item.reactions,
            fakeTime: item.fakeTime,
            replies: [],
          };
          comments.push(currentRoot);
          totalComments++;
        } else if (currentRoot) {
          currentRoot.replies.push({
            characterId: item.characterId,
            characterName: item.characterName,
            content: item.content,
            likesCount: item.likesCount,
            reactions: item.reactions,
            fakeTime: item.fakeTime,
          });
          totalComments++;
        }
      }
    } else if (Array.isArray(obj.comments)) {
      obj.comments.forEach((cRaw, cIdx) => {
        const cNum = cIdx + 1;
        if (!cRaw || typeof cRaw !== 'object') {
          errors.push(`Bài viết #${postNum} - Bình luận #${cNum}: sai định dạng đối tượng.`);
          return;
        }
        const cObj = cRaw as Record<string, unknown>;
        const cAuthor = String(cObj.author ?? cObj.character ?? cObj.name ?? '').trim();
        const cContent = String(cObj.content ?? '').trim();
        const cReactions = parseReactionsObject(cObj.reactions ?? cObj.reaction);
        const cLegacyLikes = Math.max(0, Math.floor(Number(cObj.likes ?? cObj.likes_count ?? 0) || 0));
        if (cLegacyLikes > 0 && cReactions.like === 0) {
          cReactions.like = cLegacyLikes;
        }
        const cLikes = sumReactionsMap(cReactions);
        const cTime = String(cObj.fake_time ?? cObj.time ?? 'Vừa xong').trim() || 'Vừa xong';

        if (!cAuthor) {
          errors.push(`Bài viết #${postNum} - Bình luận #${cNum}: thiếu tên nhân vật ("author").`);
          return;
        }
        const matchedCmtChar = lookup.get(normalizeName(cAuthor));
        if (!matchedCmtChar) {
          missingSet.add(cAuthor);
          errors.push(`Bài viết #${postNum} - Bình luận #${cNum}: nhân vật "${cAuthor}" chưa tồn tại.`);
        }
        if (!cContent) {
          errors.push(`Bài viết #${postNum} - Bình luận #${cNum}: thiếu nội dung ("content").`);
          return;
        }

        const replies: ParsedImportComment['replies'] = [];
        if (Array.isArray(cObj.replies)) {
          cObj.replies.forEach((rRaw, rIdx) => {
            const rNum = rIdx + 1;
            if (!rRaw || typeof rRaw !== 'object') {
              errors.push(
                `Bài viết #${postNum} - Bình luận #${cNum} - Reply #${rNum}: sai định dạng đối tượng.`
              );
              return;
            }
            const rObj = rRaw as Record<string, unknown>;
            const rAuthor = String(rObj.author ?? rObj.character ?? rObj.name ?? '').trim();
            const rContent = String(rObj.content ?? '').trim();
            const rReactions = parseReactionsObject(rObj.reactions ?? rObj.reaction);
            const rLegacyLikes = Math.max(0, Math.floor(Number(rObj.likes ?? rObj.likes_count ?? 0) || 0));
            if (rLegacyLikes > 0 && rReactions.like === 0) {
              rReactions.like = rLegacyLikes;
            }
            const rLikes = sumReactionsMap(rReactions);
            const rTime = String(rObj.fake_time ?? rObj.time ?? 'Vừa xong').trim() || 'Vừa xong';

            if (!rAuthor) {
              errors.push(
                `Bài viết #${postNum} - Bình luận #${cNum} - Reply #${rNum}: thiếu tên nhân vật ("author").`
              );
              return;
            }
            const matchedReplyChar = lookup.get(normalizeName(rAuthor));
            if (!matchedReplyChar) {
              missingSet.add(rAuthor);
              errors.push(
                `Bài viết #${postNum} - Bình luận #${cNum} - Reply #${rNum}: nhân vật "${rAuthor}" chưa tồn tại.`
              );
            }
            if (!rContent) {
              errors.push(
                `Bài viết #${postNum} - Bình luận #${cNum} - Reply #${rNum}: thiếu nội dung ("content").`
              );
              return;
            }

            if (matchedReplyChar) {
              replies.push({
                characterId: matchedReplyChar.id,
                characterName: matchedReplyChar.name,
                content: rContent,
                likesCount: rLikes,
                reactions: rReactions,
                fakeTime: rTime,
              });
              totalComments++;
            }
          });
        }

        if (matchedCmtChar) {
          comments.push({
            characterId: matchedCmtChar.id,
            characterName: matchedCmtChar.name,
            content: cContent,
            likesCount: cLikes,
            reactions: cReactions,
            fakeTime: cTime,
            replies,
          });
          totalComments++;
        }
      });
    }

    if (matchedAuthor) {
      items.push({
        characterId: matchedAuthor.id,
        characterName: matchedAuthor.name,
        content,
        fakeTime,
        imageUrl,
        reactions,
        comments,
        totalComments,
      });
    }
  });

  return {
    items,
    errors,
    missingCharacters: Array.from(missingSet),
  };
}

export function parseChatRoomsImportJson(
  rawJson: string,
  characters: Character[]
): {
  items: ParsedImportChatRoom[];
  errors: string[];
  missingCharacters: string[];
} {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { items: [], errors: [], missingCharacters: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      items: [],
      errors: [
        `Lỗi cú pháp JSON: ${err instanceof Error ? err.message : 'Không thể đọc dữ liệu.'}`,
      ],
      missingCharacters: [],
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      items: [],
      errors: ['Dữ liệu JSON phải là một mảng danh sách phòng chat (bắt đầu bằng [ và kết thúc bằng ]).'],
      missingCharacters: [],
    };
  }

  if (parsed.length === 0) {
    return {
      items: [],
      errors: ['Mảng JSON đang trống, chưa có phòng chat nào.'],
      missingCharacters: [],
    };
  }

  const lookup = buildCharacterLookup(characters);
  const items: ParsedImportChatRoom[] = [];
  const errors: string[] = [];
  const missingSet = new Set<string>();

  parsed.forEach((row, idx) => {
    const roomNum = idx + 1;
    if (!row || typeof row !== 'object') {
      errors.push(`Phòng chat #${roomNum}: không phải là đối tượng JSON hợp lệ.`);
      return;
    }

    const obj = row as Record<string, unknown>;
    const title = String(obj.title ?? obj.name ?? '').trim();
    const description = String(obj.description ?? '').trim();
    const rawType = String(obj.room_type ?? obj.type ?? 'group').trim().toLowerCase();
    const roomType: 'group' | 'direct' = rawType === 'direct' ? 'direct' : 'group';
    const avatarUrl = String(obj.avatar_url ?? obj.avatar ?? '').trim();
    const povName = String(obj.pov_character ?? obj.pov ?? '').trim();

    if (!title) {
      errors.push(`Phòng chat #${roomNum}: thiếu tên phòng chat ("title").`);
      return;
    }

    let povCharacterId: string | null = null;
    if (povName) {
      const matchedPov = lookup.get(normalizeName(povName));
      if (!matchedPov) {
        missingSet.add(povName);
        errors.push(
          `Phòng chat #${roomNum} ("${title}"): nhân vật góc nhìn phải "${povName}" chưa tồn tại.`
        );
      } else {
        povCharacterId = matchedPov.id;
      }
    }

    const messages: ParsedImportChatRoom['messages'] = [];

    if (typeof obj.messages === 'string' && obj.messages.trim()) {
      const scriptRes = parseChatScript(obj.messages, characters, povCharacterId);
      scriptRes.missingCharacters.forEach((m) => missingSet.add(m));
      scriptRes.errors.forEach((e) =>
        errors.push(`Phòng chat #${roomNum} ("${title}") dòng ${e.line}: ${e.message}`)
      );
      scriptRes.messages.forEach((m) => {
        messages.push({
          messageType: m.messageType,
          characterId: m.characterId,
          characterName: m.characterName,
          content: m.content,
          isRight: m.isRight,
        });
      });
    } else if (Array.isArray(obj.messages)) {
      const allStrings = obj.messages.every((m) => typeof m === 'string');
      if (allStrings) {
        const scriptRes = parseChatScript(
          (obj.messages as string[]).join('\n'),
          characters,
          povCharacterId
        );
        scriptRes.missingCharacters.forEach((m) => missingSet.add(m));
        scriptRes.errors.forEach((e) =>
          errors.push(`Phòng chat #${roomNum} ("${title}") dòng ${e.line}: ${e.message}`)
        );
        scriptRes.messages.forEach((m) => {
          messages.push({
            messageType: m.messageType,
            characterId: m.characterId,
            characterName: m.characterName,
            content: m.content,
            isRight: m.isRight,
          });
        });
      } else {
        obj.messages.forEach((mRaw, mIdx) => {
          const msgNum = mIdx + 1;
          if (typeof mRaw === 'string') {
            const lineRes = parseChatScript(mRaw, characters, povCharacterId);
            lineRes.missingCharacters.forEach((m) => missingSet.add(m));
            lineRes.errors.forEach((e) =>
              errors.push(`Phòng chat #${roomNum} ("${title}") tin #${msgNum}: ${e.message}`)
            );
            lineRes.messages.forEach((m) =>
              messages.push({
                messageType: m.messageType,
                characterId: m.characterId,
                characterName: m.characterName,
                content: m.content,
                isRight: m.isRight,
              })
            );
            return;
          }

          if (!mRaw || typeof mRaw !== 'object') {
            errors.push(`Phòng chat #${roomNum} ("${title}") tin #${msgNum}: sai định dạng.`);
            return;
          }

          const mObj = mRaw as Record<string, unknown>;
          const mTypeRaw = String(mObj.type ?? mObj.message_type ?? 'text')
            .trim()
            .toLowerCase();
          const mContent = String(mObj.content ?? '').trim();
          const mImageUrl = String(mObj.image_url ?? mObj.image ?? '').trim();

          if (!mContent && !mImageUrl) {
            errors.push(
              `Phòng chat #${roomNum} ("${title}") tin #${msgNum}: thiếu nội dung ("content") hoặc link ảnh ("image_url").`
            );
            return;
          }

          if (mTypeRaw === 'system' || mTypeRaw === 'timestamp') {
            if (!mContent) {
              errors.push(
                `Phòng chat #${roomNum} ("${title}") tin #${msgNum}: thiếu nội dung ("content").`
              );
              return;
            }
            messages.push({
              messageType: mTypeRaw,
              characterId: null,
              characterName: null,
              content: mContent,
              isRight: false,
            });
            return;
          }

          const senderName = String(
            mObj.author ?? mObj.character ?? mObj.sender ?? mObj.name ?? ''
          ).trim();
          if (!senderName) {
            errors.push(
              `Phòng chat #${roomNum} ("${title}") tin #${msgNum}: thiếu tên nhân vật ("author").`
            );
            return;
          }

          const matchedSender = lookup.get(normalizeName(senderName));
          if (!matchedSender) {
            missingSet.add(senderName);
            errors.push(
              `Phòng chat #${roomNum} ("${title}") tin #${msgNum}: nhân vật "${senderName}" chưa tồn tại.`
            );
            return;
          }

          const explicitRight = mObj.is_right ?? mObj.right;
          const isRight =
            typeof explicitRight === 'boolean'
              ? explicitRight
              : Boolean(povCharacterId) && matchedSender.id === povCharacterId;

          const parsedMedia = mImageUrl
            ? { imageUrl: mImageUrl, text: mContent }
            : extractChatMessageMedia(mContent);

          messages.push({
            messageType: 'text',
            characterId: matchedSender.id,
            characterName: matchedSender.name,
            content: parsedMedia.imageUrl
              ? encodeChatMessageContent(parsedMedia.text, parsedMedia.imageUrl)
              : mContent,
            isRight,
          });
        });
      }
    } else {
      errors.push(`Phòng chat #${roomNum} ("${title}"): thiếu danh sách tin nhắn ("messages").`);
      return;
    }

    if (messages.length === 0) {
      errors.push(`Phòng chat #${roomNum} ("${title}"): chưa có tin nhắn nào.`);
      return;
    }

    items.push({
      title,
      description,
      roomType,
      avatarUrl,
      povCharacterId,
      messages,
    });
  });

  return {
    items,
    errors,
    missingCharacters: Array.from(missingSet),
  };
}
