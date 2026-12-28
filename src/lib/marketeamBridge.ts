import { AspectRatio, CaptionItem, ScriptItem, ScriptPhase } from '../types/editor';
import { buildCleanNarrationFromCaptions } from '../constants/narratorVoices';

export interface MarketeamPayload {
  id?: string;
  brand: string;
  title: string;
  script: string;
  tagline?: string;
  cta?: string;
  channel?: string;
  contentType?: string;
  status?: string;
  scheduledFor?: string;
  scheduledTime?: string;
  brandColor?: string;
  sourceMode?: 'deeplink' | 'json';
}

export interface MarketeamSessionState {
  items: MarketeamPayload[];
  activeIndex: number;
}

/**
 * Exact 9:16 Reels/TikTok Safe-Zone metrics synchronized with MARKETEAM.
 */
export const MARKETEAM_SAFE_ZONE_9_16 = {
  topHazardPct: 13.5,
  bottomHazardPct: 24.0,
  rightHazardPct: 16.5,
  safeBox: {
    topPct: 22.0,
    bottomPct: 25.5,
    leftPct: 8.0,
    rightPct: 16.5,
  },
} as const;

const SESSION_STORAGE_KEY = 'obeemotion_marketeam_bridge_v1';
const MAX_JSON_FILE_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

function sanitizeText(raw: unknown, maxLen: number, preserveNewlines = false): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  const cleaned = preserveNewlines
    ? str.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : str.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
  return cleaned.trim().slice(0, maxLen);
}

/**
 * Cleans internal MARKETEAM queue prefixes from titles
 * (e.g. `#1 [REELS · Kaidah Kerja] · Judul Konten` -> `Judul Konten`).
 */
export function cleanMarketeamTitle(rawTitle: string): string {
  let out = (rawTitle || '').trim();
  if (!out) return '';
  for (let i = 0; i < 4; i++) {
    const prev = out;
    out = out
      .replace(/^#\d+\s*(?:[·•|:\-–—]\s*)?/, '')
      .replace(/^\[[^\]]+\]\s*(?:[·•|:\-–—]\s*)?/, '')
      .replace(/^[·•|:\-–—]+\s*/, '')
      .trim();
    if (out === prev) break;
  }
  out = out
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/[*`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out || (rawTitle || '').trim();
}

export function sanitizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return undefined;
}

function getOwnString(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined && obj[key] !== null) {
      return obj[key];
    }
  }
  return undefined;
}

export function normalizeMarketeamRecord(
  raw: unknown,
  sourceMode: 'deeplink' | 'json'
): MarketeamPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;

  const brand = sanitizeText(getOwnString(rec, ['brand', 'brandName', 'brand_name']), 120);
  const rawTitle = sanitizeText(getOwnString(rec, ['title', 'judul', 'headline', 'topic']), 220);
  const title = cleanMarketeamTitle(rawTitle);
  const script = sanitizeText(
    getOwnString(rec, ['script', 'naskah', 'caption', 'body', 'content']),
    12_000,
    true
  );
  const tagline = sanitizeText(getOwnString(rec, ['tagline', 'usp']), 240);
  const cta = sanitizeText(getOwnString(rec, ['cta', 'callToAction', 'call_to_action']), 320);
  const channel = sanitizeText(getOwnString(rec, ['channel', 'platform']), 80);
  const contentType = sanitizeText(
    getOwnString(rec, ['contentType', 'content_type', 'format', 'type']),
    80
  );
  const status = sanitizeText(getOwnString(rec, ['status']), 60);
  const scheduledFor = sanitizeText(
    getOwnString(rec, ['scheduledFor', 'scheduled_for', 'date']),
    60
  );
  const scheduledTime = sanitizeText(
    getOwnString(rec, ['scheduledTime', 'scheduled_time', 'time']),
    40
  );
  const brandColor = sanitizeHexColor(
    getOwnString(rec, ['brandColor', 'brand_color', 'accentColor', 'accent_color'])
  );
  const id = sanitizeText(getOwnString(rec, ['id']), 120) || undefined;

  if (!title && !script && !brand) {
    return null;
  }

  return {
    id,
    brand: brand || 'MARKETEAM',
    title: title || 'Konten Tanpa Judul',
    script,
    tagline: tagline || undefined,
    cta: cta || undefined,
    channel: channel || undefined,
    contentType: contentType || undefined,
    status: status || undefined,
    scheduledFor: scheduledFor || undefined,
    scheduledTime: scheduledTime || undefined,
    brandColor,
    sourceMode,
  };
}

/**
 * Parse `?source=marketeam` (or MARKETEAM script/title params) from window.location.search.
 */
export function parseMarketeamDeepLink(search: string): MarketeamPayload | null {
  if (!search || search.length <= 1) return null;
  try {
    const params = new URLSearchParams(search);
    const source = (params.get('source') || '').trim().toLowerCase();
    const rawScript = params.get('script') || '';
    const rawTitle = params.get('title') || '';
    const rawBrand = params.get('brand') || '';
    const rawTagline = params.get('tagline') || '';
    const rawCta = params.get('cta') || '';
    const rawChannel = params.get('channel') || '';
    const rawContentType = params.get('contentType') || params.get('content_type') || '';
    const rawBrandColor = params.get('brandColor') || params.get('brand_color') || '';

    const isMarketeamSource = source === 'marketeam';
    const hasMarketeamFields = Boolean(rawScript.trim() || rawTitle.trim());

    if (!isMarketeamSource && !hasMarketeamFields) {
      return null;
    }

    return normalizeMarketeamRecord(
      {
        brand: rawBrand,
        title: rawTitle,
        script: rawScript,
        tagline: rawTagline,
        cta: rawCta,
        channel: rawChannel,
        contentType: rawContentType,
        brandColor: rawBrandColor,
      },
      'deeplink'
    );
  } catch {
    return null;
  }
}

export function clearMarketeamUrlQuery(): void {
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  } catch {
    // Ignore history API restrictions in embedded frames
  }
}

export function saveMarketeamSession(state: MarketeamSessionState | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (!state || state.items.length === 0) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadMarketeamSession(): MarketeamSessionState | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;
    const items = parsed.items
      .map((entry: unknown) => normalizeMarketeamRecord(entry, 'json'))
      .filter((item: MarketeamPayload | null): item is MarketeamPayload => Boolean(item));
    if (items.length === 0) return null;
    const activeIndex =
      typeof parsed.activeIndex === 'number' &&
      parsed.activeIndex >= 0 &&
      parsed.activeIndex < items.length
        ? parsed.activeIndex
        : 0;
    return { items, activeIndex };
  } catch {
    return null;
  }
}

export function clearMarketeamSession(): void {
  saveMarketeamSession(null);
}

/**
 * Parse uploaded `marketeam-video-studio-queue-*.json` (supports Array, Single Object, or `{ items/queue/data: [...] }`).
 */
export async function parseMarketeamJsonFile(
  file: File
): Promise<{ items: MarketeamPayload[]; error?: string }> {
  if (!file) {
    return { items: [], error: 'File tidak ditemukan.' };
  }
  if (file.size > MAX_JSON_FILE_BYTES) {
    return { items: [], error: 'Ukuran file JSON terlalu besar (maksimal 5 MB).' };
  }

  let parsed: unknown;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    return {
      items: [],
      error: 'Format JSON tidak valid. Pastikan memilih file ekspor .json dari MARKETEAM.',
    };
  }

  let rawList: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      rawList = obj.items;
    } else if (Array.isArray(obj.queue)) {
      rawList = obj.queue;
    } else if (Array.isArray(obj.data)) {
      rawList = obj.data;
    } else {
      rawList = [obj];
    }
  }

  const normalized = rawList
    .slice(0, 100)
    .map((entry) => normalizeMarketeamRecord(entry, 'json'))
    .filter((item): item is MarketeamPayload => Boolean(item));

  if (normalized.length === 0) {
    return {
      items: [],
      error:
        'Tidak ditemukan item naskah valid di file JSON ini. Pastikan terdapat minimal field title, script, atau brand.',
    };
  }

  return { items: normalized };
}

export function buildMarketeamProjectTitle(item: MarketeamPayload): string {
  const brand = item.brand.trim();
  const title = cleanMarketeamTitle(item.title || '').trim();
  if (brand && title && title.toLowerCase() !== 'konten tanpa judul') {
    return `${brand} - ${title}`.slice(0, 100);
  }
  return (title || brand || 'Proyek MARKETEAM').slice(0, 100);
}

/**
 * Deterministic key for a MARKETEAM payload item (used to prevent duplicate auto-VO triggers).
 */
export function getMarketeamPayloadKey(item: MarketeamPayload): string {
  const idPart = (item.id || '').trim();
  if (idPart) return `id:${idPart}`;
  const brand = (item.brand || '').trim().toLowerCase();
  const title = cleanMarketeamTitle(item.title || '').toLowerCase();
  const scriptSnippet = (item.script || '').trim().slice(0, 140).toLowerCase();
  return `sig:${brand}|${title}|${scriptSnippet}`;
}

export function inferAspectRatioFromMarketeam(item: MarketeamPayload): AspectRatio {
  const combined = `${item.channel || ''} ${item.contentType || ''}`.toLowerCase();
  if (
    combined.includes('reels') ||
    combined.includes('tiktok') ||
    combined.includes('shorts') ||
    combined.includes('story') ||
    combined.includes('stories') ||
    combined.includes('9:16') ||
    combined.includes('vertikal') ||
    combined.includes('vertical')
  ) {
    return '9:16';
  }
  if (combined.includes('carousel') || combined.includes('4:5')) {
    return '4:5';
  }
  if (combined.includes('1:1') || combined.includes('square')) {
    return '1:1';
  }
  if (combined.includes('instagram')) {
    return '9:16';
  }
  return '16:9';
}

export function buildMarketeamExplainerPrompt(item: MarketeamPayload): string {
  const lines: string[] = [];
  if (item.brand) lines.push(`Brand: ${item.brand}`);
  if (item.tagline) lines.push(`Tagline / USP: ${item.tagline}`);
  if (item.channel || item.contentType) {
    lines.push(
      `Format: ${[item.channel, item.contentType].filter(Boolean).join(' · ')}`
    );
  }
  if (item.title) lines.push(`Judul Konten: ${item.title}`);
  if (item.script) {
    lines.push('');
    lines.push('Naskah Video:');
    lines.push(item.script);
  }
  if (item.cta) {
    lines.push('');
    lines.push(`Call to Action (CTA): ${item.cta}`);
  }
  return lines.join('\n').trim();
}

export function buildMarketeamBrollInput(item: MarketeamPayload): string {
  const parts: string[] = [];
  if (item.title) {
    parts.push(item.brand ? `[${item.brand}] ${item.title}` : item.title);
  }
  if (item.script) {
    parts.push(item.script);
  }
  if (item.cta) {
    parts.push(`CTA: ${item.cta}`);
  }
  return parts.join('\n\n').trim();
}

interface ParsedSegment {
  label: string;
  phase: ScriptPhase;
  text: string;
  color: string;
  visualCue: string;
  audioCue: string;
}

function estimateSegmentDuration(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // ~2.5 words/sec for crisp Reels/TikTok pacing, bounded between 2.6s and 8.5s
  return Number(Math.max(2.6, Math.min(8.5, words / 2.5 + 0.8)).toFixed(2));
}

function pickHighlightWord(text: string): string | undefined {
  const words = text
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  if (words.length === 0) return undefined;
  return words.sort((a, b) => b.length - a.length)[0];
}

type DetectedSectionTag = 'hook' | 'body' | 'cta' | 'visual';

const KNOWN_SECTION_KEYWORDS =
  'hook|pembuka|opening|intro|hero\\s+headline|headline|subheadline|sub\\s+headline|body|isi(?:\\s*\\d+)?|poin\\s*\\d*|teks\\s+layar|on[-\\s]?screen\\s+text|narasi|narrator|voice\\s*over|voiceover|vo|dialog|cta|penutup|closing|call\\s*to\\s*action|visual\\s*(?:\\/\\s*shot|direction)?|shot|kamera|camera|b-?roll|audio|sfx|scene\\s*\\d*|slide\\s*\\d*';

const SPOKEN_CHANNEL_LABEL_RE =
  /^(?:teks\s+layar|on[-\s]?screen\s+text|narasi|narrator|voice\s*over|voiceover|vo|dialog)$/i;

// Matches bracketed structural tags including time ranges with hyphen/en-dash/em-dash:
// e.g. `[HOOK — 0:00–0:03]`, `[ISI 1 - 00:05-00:12]`, `[CTA]`, `[Script: HOOK]`
const BRACKETED_SECTION_TAG_RE = new RegExp(
  `^[\\s*#]*\\[\\s*(?:script\\s*:\\s*)?(${KNOWN_SECTION_KEYWORDS})(?:\\s*\\d+)?(?:\\s*(?:[-–—:|•·]|\\()[^\\]]*)?\\][\\s*#]*[:\\-–—]?\\s*`,
  'i'
);

// Matches any standalone bracketed block such as `[0:00–0:03]` or `[TRANSISI — 0:05]`
const GENERIC_STANDALONE_BRACKET_RE = /^[\s*#]*\[[^\]]+\][\s*#]*[:\-–—]?\s*$/;

const STANDALONE_SECTION_LABEL_RE = new RegExp(
  `^[\\[*#\\s]*(?:script\\s*:\\s*)?(${KNOWN_SECTION_KEYWORDS})(?:\\s*\\d+)?(?:\\s*\\([^)]*\\))?(?:\\s*[-–—]\\s*\\d{1,2}:\\d{2}(?:\\s*[-–—]\\s*\\d{1,2}:\\d{2})?)?[\\]*#\\s]*[:\\-–—]?\\s*$`,
  'i'
);

const INLINE_SECTION_PREFIX_RE = new RegExp(
  `^[\\[*#\\s]*(?:script\\s*:\\s*)?(${KNOWN_SECTION_KEYWORDS})(?:\\s*\\d+)?(?:\\s*\\([^)]*\\))?[\\]*#\\s]*[:\\-–—]\\s*`,
  'i'
);

// Catch any standalone 1–2 word header ending with a colon (e.g. `TAGLINE:`, `ANGLE:`, `OFFER:`)
const GENERIC_STANDALONE_HEADER_RE =
  /^[\[*#\s]*[A-Za-z][A-Za-z0-9/-]*(?:\s+[A-Za-z0-9/-]+){0,2}[\]*#\s]*:\s*$/;

/**
 * Cuts off everything below a `--- CAPTION` / `--- HASHTAG` divider and removes standalone hashtag lines.
 */
export function stripMarketeamCaptionFooter(rawScript: string): string {
  const normalized = (rawScript || '').replace(/\r\n/g, '\n');
  const cutMatch = normalized.match(
    /(?:^|\n)\s*[-—–=_*]{2,}\s*(?:caption|deskripsi|hashtag|hashtags|ig\s+caption|tiktok\s+caption)\b[\s\S]*$/i
  );
  const body =
    cutMatch && typeof cutMatch.index === 'number'
      ? normalized.slice(0, cutMatch.index)
      : normalized;

  const filteredLines = body.split('\n').filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    // Drop pure separator lines like `---` or `===`
    if (/^[-—–=_*]{3,}$/.test(trimmed)) return false;
    // Drop standalone hashtag-only lines (e.g. `#kaidahkerja #leadership`)
    if (/^(?:#[\p{L}\p{N}_-]+\s*)+$/u.test(trimmed)) return false;
    return true;
  });

  return filteredLines.join('\n').trim();
}

/**
 * Strips light markdown (`**bold**`, `*italic*`, `` `code` ``), inline bracket tags,
 * bullet prefixes, and inline `#hashtags` so TTS never spells awkward symbols.
 */
export function stripMarkdownAndNoise(raw: string): string {
  let out = (raw || '').trim();
  if (!out) return '';

  // Remove any remaining inline bracketed tags like `[HOOK — 0:00–0:03]`, `[CTA]`, `[0:05-0:10]`
  out = out.replace(/\[[^\]]*\]/g, ' ');

  // Remove markdown wrappers while preserving inner text
  out = out
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(^|[\s([{"'“‘])\*([^*\n]+)\*(?=[\s)\]}"'”’.,!?;:]|$)/g, '$1$2')
    .replace(/(^|[\s([{"'“‘])_([^_\n]+)_(?=[\s)\]}"'”’.,!?;:]|$)/g, '$1$2');

  // Remove leading markdown bullets/headings, stray formatting symbols, and inline hashtags
  out = out
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/^\s*[-•*]+\s+/, '')
    .replace(/[*`~|>]+/g, '')
    .replace(/(^|\s)#[\p{L}][\p{L}\p{N}_-]*/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

function classifySectionTag(rawKeyword: string): DetectedSectionTag {
  const k = rawKeyword.toLowerCase().trim();
  if (/^(hook|pembuka|opening|intro|hero\s+headline|headline)/.test(k)) return 'hook';
  if (/^(cta|penutup|closing|call\s*to\s*action)/.test(k)) return 'cta';
  if (/^(visual|shot|kamera|camera|b-?roll|audio|sfx)/.test(k)) return 'visual';
  return 'body';
}

function stripSectionPrefixes(raw: string): string {
  let out = (raw || '').trim();
  // Strip repeated leading labels like `[HOOK — 0:00–0:03]`, `Teks Layar:`, `Narasi:`, `Voice Over:`, `Visual / Shot:`
  for (let i = 0; i < 5; i++) {
    const prev = out;
    out = out
      .replace(BRACKETED_SECTION_TAG_RE, '')
      .replace(/^\[script\s*:\s*[^\]]+\]\s*/i, '')
      .replace(INLINE_SECTION_PREFIX_RE, '')
      .trim();
    if (out === prev) break;
  }
  // If after stripping it's only a bare label / standalone short header with no sentence content, return empty
  if (
    STANDALONE_SECTION_LABEL_RE.test(out) ||
    GENERIC_STANDALONE_HEADER_RE.test(out) ||
    GENERIC_STANDALONE_BRACKET_RE.test(out)
  ) {
    return '';
  }
  return stripMarkdownAndNoise(out);
}

interface NormalizedScriptEntry {
  section: DetectedSectionTag | null;
  text: string;
  visualCue?: string;
}

function parseStructuredScriptLines(rawScript: string): NormalizedScriptEntry[] {
  const withoutFooter = stripMarketeamCaptionFooter(rawScript);
  const rawLines = withoutFooter
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];

  // Single block without line breaks: split by sentences if long enough
  if (rawLines.length === 1) {
    const bracketMatch = rawLines[0].match(BRACKETED_SECTION_TAG_RE);
    const inlineMatch = rawLines[0].match(INLINE_SECTION_PREFIX_RE);
    const matchedKeyword = bracketMatch?.[1] || inlineMatch?.[1] || '';
    const detected = matchedKeyword ? classifySectionTag(matchedKeyword) : null;
    const cleaned = stripSectionPrefixes(rawLines[0]);
    if (!cleaned) return [];
    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => stripSectionPrefixes(s))
      .filter(Boolean);
    if (sentences.length >= 2) {
      return sentences.map((s, idx) => ({
        section: idx === 0 ? detected || 'hook' : 'body',
        text: s,
      }));
    }
    return [{ section: detected, text: cleaned }];
  }

  const entries: NormalizedScriptEntry[] = [];
  let currentSection: DetectedSectionTag | null = null;
  let pendingVisualCue = '';

  for (const rawLine of rawLines) {
    // Strip light markdown emphasis around standalone labels (e.g. `**HOOK:**` or `**[HOOK — 0:00–0:03]**`)
    const line = rawLine.replace(/^\*{1,2}([^*]+)\*{1,2}$/, '$1').trim();
    if (!line) continue;

    // 1. Bracketed structural tag at line start (e.g. `[HOOK — 0:00–0:03]`, `[ISI 1 - 00:05-00:12]`, `[CTA]`)
    const bracketMatch = line.match(BRACKETED_SECTION_TAG_RE);
    if (bracketMatch) {
      const tagClass = classifySectionTag(bracketMatch[1]);
      const remainder = line.slice(bracketMatch[0].length).trim();
      if (!remainder) {
        if (tagClass !== 'visual') {
          currentSection = tagClass;
        }
        continue;
      }
      // Inline text after bracketed tag
      const cleanAfterBracket = stripSectionPrefixes(remainder);
      if (tagClass === 'visual') {
        if (cleanAfterBracket) {
          if (entries.length > 0 && !entries[entries.length - 1].visualCue) {
            entries[entries.length - 1].visualCue = cleanAfterBracket;
          } else {
            pendingVisualCue = pendingVisualCue
              ? `${pendingVisualCue}; ${cleanAfterBracket}`
              : cleanAfterBracket;
          }
        }
        continue;
      }
      currentSection = tagClass;
      if (cleanAfterBracket) {
        entries.push({
          section: tagClass,
          text: cleanAfterBracket,
          visualCue: pendingVisualCue || undefined,
        });
        pendingVisualCue = '';
      }
      continue;
    }

    // 1b. Any other standalone bracket line (e.g. `[0:00–0:03]`, `[TRANSISI]`)
    if (GENERIC_STANDALONE_BRACKET_RE.test(line)) {
      continue;
    }

    // 2. Standalone section label line (e.g. `HOOK:`, `BODY:`, `ISI:`, `CTA:`, `VISUAL DIRECTION:`)
    const standaloneMatch = line.match(STANDALONE_SECTION_LABEL_RE);
    if (standaloneMatch) {
      const keyword = standaloneMatch[1];
      if (!SPOKEN_CHANNEL_LABEL_RE.test(keyword)) {
        const tagClass = classifySectionTag(keyword);
        if (tagClass !== 'visual') {
          currentSection = tagClass;
        }
      }
      continue;
    }

    // 2b. Generic 1–2 word standalone header ending with `:` (drop header, let next line carry content)
    if (GENERIC_STANDALONE_HEADER_RE.test(line)) {
      continue;
    }

    // 3. Inline labeled line (e.g. `Visual / Shot: ...`, `Teks Layar: ...`, `Narasi: ...`, `VO: ...`, `CTA: ...`)
    const inlineMatch = line.match(INLINE_SECTION_PREFIX_RE);
    let lineSection: DetectedSectionTag | null = currentSection;
    if (inlineMatch) {
      const keyword = inlineMatch[1];
      if (SPOKEN_CHANNEL_LABEL_RE.test(keyword)) {
        // Channel marker (Teks Layar / Narasi / VO / Voice Over): inherit active structural section
        lineSection = currentSection;
      } else {
        const classified = classifySectionTag(keyword);
        lineSection = classified;
        if (classified !== 'visual') {
          currentSection = classified;
        }
      }
    }

    const cleanText = stripSectionPrefixes(line);
    if (!cleanText) continue;

    // 4. Visual/production cue lines attach to previous or next spoken segment instead of becoming caption/TTS text
    if (lineSection === 'visual') {
      if (entries.length > 0 && !entries[entries.length - 1].visualCue) {
        entries[entries.length - 1].visualCue = cleanText;
      } else {
        pendingVisualCue = pendingVisualCue
          ? `${pendingVisualCue}; ${cleanText}`
          : cleanText;
      }
      continue;
    }

    entries.push({
      section: lineSection,
      text: cleanText,
      visualCue: pendingVisualCue || undefined,
    });
    pendingVisualCue = '';
  }

  // Fallback if the script only contained VISUAL: lines with no spoken text
  if (entries.length === 0 && pendingVisualCue) {
    entries.push({ section: 'hook', text: pendingVisualCue });
  }

  return entries;
}

/**
 * Derives a clean social watermark handle from a brand name (e.g. "Kaidah Kerja" -> "@kaidahkerja").
 */
export function deriveBrandWatermarkHandle(brandName?: string): string {
  const clean = (brandName || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]+/g, '');
  return clean ? `@${clean}` : '';
}

function normalizeSegmentDedupKey(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function deduplicateParsedEntries(entries: NormalizedScriptEntry[]): NormalizedScriptEntry[] {
  const out: NormalizedScriptEntry[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const key = normalizeSegmentDedupKey(entry.text);
    if (!key) continue;
    if (seenKeys.has(key)) continue;

    // Skip if identical or fully contained inside the immediately preceding entry
    if (out.length > 0) {
      const prevKey = normalizeSegmentDedupKey(out[out.length - 1].text);
      if (prevKey === key || (key.length >= 16 && prevKey.includes(key))) {
        continue;
      }
      // If current entry starts with the exact previous entry, strip the repeated prefix
      if (prevKey.length >= 14 && key.startsWith(`${prevKey} `)) {
        const escapedPrev = out[out.length - 1].text
          .trim()
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const stripped = entry.text
          .replace(new RegExp(`^${escapedPrev}[\\s.,!?:;\\-–—]*`, 'i'), '')
          .trim();
        if (stripped.length >= 6) {
          const strippedKey = normalizeSegmentDedupKey(stripped);
          if (!seenKeys.has(strippedKey)) {
            out.push({ ...entry, text: stripped });
            seenKeys.add(strippedKey);
          }
          continue;
        }
      }
    }

    out.push(entry);
    seenKeys.add(key);
  }

  return out;
}

function splitCaptionChunkText(text: string, maxWords = 10): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return [clean];

  // Prefer splitting on sentence boundaries first, then balanced word groups
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sent of sentences) {
    const sWords = sent.split(/\s+/).filter(Boolean);
    if (sWords.length <= maxWords) {
      chunks.push(sent);
      continue;
    }
    const count = Math.ceil(sWords.length / maxWords);
    const base = Math.floor(sWords.length / count);
    const rem = sWords.length % count;
    let idx = 0;
    for (let c = 0; c < count; c++) {
      const size = base + (c < rem ? 1 : 0);
      const part = sWords.slice(idx, idx + size).join(' ').trim();
      if (part) chunks.push(part);
      idx += size;
    }
  }
  return chunks.length > 0 ? chunks : [clean];
}

/**
 * Splits MARKETEAM `script` and `cta` into sequential, strictly deduplicated HOOK / BODY / CTA timeline clips.
 */
export function buildMarketeamTimelineClips(item: MarketeamPayload): {
  scripts: ScriptItem[];
  captions: CaptionItem[];
  totalDuration: number;
  cleanNarrationText: string;
} {
  const brandAccent = item.brandColor || '#F19A38';
  const rawScript = (item.script || '').trim();
  const cleanExplicitCta = stripSectionPrefixes(stripMarketeamCaptionFooter(item.cta || ''));

  const parsedEntries = deduplicateParsedEntries(parseStructuredScriptLines(rawScript));
  const segments: ParsedSegment[] = [];

  if (parsedEntries.length === 0) {
    segments.push({
      label: '[Script: HOOK]',
      phase: 'hook',
      text: stripSectionPrefixes(cleanMarketeamTitle(item.title || '')) || 'Hook Pembuka',
      color: '#F59E0B',
      visualCue: 'Opening hook close-up & judul besar di area aman 9:16',
      audioCue: 'Riser + Whoosh pembuka',
    });
  } else {
    // Separate explicit HOOK / BODY / CTA entries while preserving original reading order
    const hookEntries: NormalizedScriptEntry[] = [];
    const bodyEntries: NormalizedScriptEntry[] = [];
    const inlineCtaEntries: NormalizedScriptEntry[] = [];

    parsedEntries.forEach((entry, idx) => {
      if (entry.section === 'hook' || (idx === 0 && entry.section === null)) {
        hookEntries.push(entry);
      } else if (entry.section === 'cta') {
        inlineCtaEntries.push(entry);
      } else {
        bodyEntries.push(entry);
      }
    });

    // If script had labeled BODY/CTA without a HOOK, promote the first available entry to HOOK
    if (hookEntries.length === 0 && bodyEntries.length > 0) {
      const promoted = bodyEntries.shift();
      if (promoted) hookEntries.push(promoted);
    }

    // Deduplicate hookEntries internally (prevents HERO HEADLINE + HOOK from duplicating the opening sentence!)
    const uniqueHookEntries = deduplicateParsedEntries(hookEntries);

    // If no explicit CTA was provided and no inline CTA tag existed, detect closing CTA sentence
    if (!cleanExplicitCta && inlineCtaEntries.length === 0 && bodyEntries.length >= 2) {
      const last = bodyEntries[bodyEntries.length - 1];
      if (/komen|follow|klik|link|dm|simpan|share/i.test(last.text)) {
        const moved = bodyEntries.pop();
        if (moved) inlineCtaEntries.push(moved);
      }
    }

    let hookKey = '';
    if (uniqueHookEntries.length > 0) {
      const hookText = uniqueHookEntries.map((e) => e.text).join(' ').trim();
      const hookVisual = uniqueHookEntries.find((e) => e.visualCue)?.visualCue;
      if (hookText) {
        hookKey = normalizeSegmentDedupKey(hookText);
        segments.push({
          label: '[Script: HOOK]',
          phase: 'hook',
          text: hookText,
          color: '#F59E0B',
          visualCue: hookVisual || 'Visual hook dinamis di 3 detik pertama',
          audioCue: 'Whoosh pembuka + beat masuk',
        });
      }
    }

    // Filter out any body entry that duplicates the hook text
    const uniqueBodyEntries = deduplicateParsedEntries(bodyEntries).filter((e) => {
      const k = normalizeSegmentDedupKey(e.text);
      if (!k) return false;
      if (hookKey && (k === hookKey || (k.length >= 16 && hookKey.includes(k)))) {
        return false;
      }
      return true;
    });

    // Group long body lists into max 4 crisp readable BODY segments
    const groupedBody: { text: string; visualCue?: string }[] = [];
    if (uniqueBodyEntries.length <= 4) {
      uniqueBodyEntries.forEach((e) => groupedBody.push({ text: e.text, visualCue: e.visualCue }));
    } else {
      const groupSize = Math.ceil(uniqueBodyEntries.length / 4);
      for (let i = 0; i < uniqueBodyEntries.length; i += groupSize) {
        const slice = uniqueBodyEntries.slice(i, i + groupSize);
        groupedBody.push({
          text: slice.map((e) => e.text).join(' ').trim(),
          visualCue: slice.find((e) => e.visualCue)?.visualCue,
        });
      }
    }

    groupedBody.forEach((bodySeg, idx) => {
      if (!bodySeg.text) return;
      segments.push({
        label: groupedBody.length > 1 ? `[Script: BODY ${idx + 1}]` : '[Script: BODY]',
        phase: idx === 0 ? 'problem' : 'data',
        text: bodySeg.text,
        color: '#38BDF8',
        visualCue: bodySeg.visualCue || 'B-Roll pendukung / motion graphic di area aman',
        audioCue: 'Narasi jelas + BGM ducking',
      });
    });

    const uniqueInlineCta = deduplicateParsedEntries(inlineCtaEntries);
    const inlineCtaText = uniqueInlineCta.map((e) => e.text).join(' ').trim();
    const inlineCtaVisual = uniqueInlineCta.find((e) => e.visualCue)?.visualCue;
    if (inlineCtaText) {
      segments.push({
        label: '[Script: CTA]',
        phase: 'cta',
        text: inlineCtaText,
        color: '#22C55E',
        visualCue: inlineCtaVisual || 'Tampilkan tombol / ajakan CTA mencolok',
        audioCue: 'Pop / Bell CTA',
      });
    }
  }

  // Append explicit `item.cta` if provided and not already identical to inline CTA
  if (cleanExplicitCta) {
    const existingCta = segments.find((s) => s.phase === 'cta');
    const explicitKey = normalizeSegmentDedupKey(cleanExplicitCta);
    const isDuplicate =
      existingCta &&
      normalizeSegmentDedupKey(existingCta.text).includes(explicitKey);
    if (!isDuplicate) {
      segments.push({
        label: '[Script: CTA]',
        phase: 'cta',
        text: cleanExplicitCta,
        color: '#22C55E',
        visualCue: `Tampilkan CTA "${cleanExplicitCta.slice(0, 42)}" + identitas ${item.brand}`,
        audioCue: 'Pop / Ding penutup',
      });
    }
  }

  const stamp = Date.now();
  let cursor = 0;
  const scripts: ScriptItem[] = [];
  const captions: CaptionItem[] = [];
  let capCounter = 0;
  const emittedSegmentKeys = new Set<string>();

  segments.forEach((seg, idx) => {
    const cleanText = stripSectionPrefixes(seg.text);
    const segKey = normalizeSegmentDedupKey(cleanText);
    if (!cleanText || !segKey || emittedSegmentKeys.has(segKey)) return;
    emittedSegmentKeys.add(segKey);

    const dur = estimateSegmentDuration(cleanText);
    const startSec = Number(cursor.toFixed(2));
    const endSec = Number((cursor + dur).toFixed(2));
    cursor = endSec;

    scripts.push({
      id: `mt-script-${stamp}-${idx}`,
      title: seg.label,
      phase: seg.phase,
      narration: cleanText,
      visualCue: seg.visualCue,
      audioCue: seg.audioCue,
      startSec,
      endSec,
      color: seg.color,
    });

    // Split long segments into crisp 8-10 word on-screen subtitle blocks with proportional timing
    const capChunks = splitCaptionChunkText(cleanText, 9);
    const chunkWeights = capChunks.map((ch) => Math.max(2, ch.split(/\s+/).filter(Boolean).length));
    const totalChunkWeight = chunkWeights.reduce((acc, w) => acc + w, 0) || 1;
    let subCursor = startSec;

    capChunks.forEach((chunkText, cIdx) => {
      const isLastChunk = cIdx === capChunks.length - 1;
      const chunkDur = (chunkWeights[cIdx] / totalChunkWeight) * dur;
      const cStart = Number(subCursor.toFixed(2));
      const cEnd = isLastChunk
        ? endSec
        : Number(Math.min(endSec, subCursor + Math.max(0.6, chunkDur)).toFixed(2));
      subCursor = cEnd;

      captions.push({
        id: `mt-cap-${stamp}-${capCounter++}`,
        text: chunkText,
        startSec: cStart,
        endSec: Math.max(cStart + 0.35, cEnd),
        style: seg.phase === 'cta' ? 'neon-glow' : 'alex-hormozi',
        color: seg.phase === 'cta' ? '#4ADE80' : brandAccent,
        highlightWord: pickHighlightWord(chunkText),
      });
    });
  });

  const totalDuration = Number(Math.max(15, Math.ceil(cursor + 1)).toFixed(2));
  const cleanNarrationText =
    scripts.length > 0
      ? scripts
          .map((s) => {
            const t = stripMarkdownAndNoise(s.narration || '');
            if (!t) return '';
            return /[.!?]$/.test(t) ? t : `${t}.`;
          })
          .filter(Boolean)
          .join(' ')
          .trim()
      : buildCleanNarrationFromCaptions(captions);

  return { scripts, captions, totalDuration, cleanNarrationText };
}

/**
 * Proportionally aligns script blocks to match the actual measured VO audio duration
 * so Script, Caption, and Narrator tracks end in tight lockstep.
 */
export function alignMarketeamScriptsToDuration(
  scripts: ScriptItem[],
  audioDurationSec: number,
  startOffsetSec = 0
): ScriptItem[] {
  if (!scripts.length || !Number.isFinite(audioDurationSec) || audioDurationSec <= 0.2) {
    return scripts;
  }
  const ordered = [...scripts].sort((a, b) => a.startSec - b.startSec);
  const totalDur = Math.max(0.5, Number(audioDurationSec.toFixed(2)));
  const offset = Math.max(0, Number(startOffsetSec) || 0);

  const weights = ordered.map((s) => {
    const cleaned = stripMarkdownAndNoise(s.narration || '');
    const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
    return Math.max(1.5, words + cleaned.length * 0.02);
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  let cursor = offset;
  return ordered.map((seg, idx) => {
    const isLast = idx === ordered.length - 1;
    const dur = (weights[idx] / totalWeight) * totalDur;
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast
      ? Number((offset + totalDur).toFixed(2))
      : Number(Math.min(offset + totalDur, cursor + Math.max(0.35, dur)).toFixed(2));
    cursor = endSec;
    return {
      ...seg,
      startSec,
      endSec: Math.max(startSec + 0.2, endSec),
    };
  });
}
