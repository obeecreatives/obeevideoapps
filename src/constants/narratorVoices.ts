import {
  CaptionItem,
  CaptionTextCase,
  NarratorProvider,
  NarratorVoiceId,
} from '../types/editor';

export interface NarratorPersona {
  id: NarratorVoiceId;
  provider: NarratorProvider;
  providerLabel: string;
  label: string;
  shortName: string;
  voiceName: string;
  audioExtension: 'wav' | 'mp3';
  usage: string;
  styleHint: string;
}

export const NARRATOR_PROVIDER_META: Record<
  NarratorProvider,
  { groupLabel: string; shortBadge: string; hint: string }
> = {
  edge: {
    groupLabel: 'Microsoft Edge Neural (100% Gratis · Tanpa API Key)',
    shortBadge: 'Edge Gratis',
    hint: 'Suara neural native bahasa Indonesia langsung aktif tanpa perlu API Key.',
  },
  elevenlabs: {
    groupLabel: 'ElevenLabs Multilingual v2 (Super Natural · Free Tier)',
    shortBadge: 'ElevenLabs',
    hint: 'Suara paling ekspresif & manusiawi. Membutuhkan ELEVENLABS_API_KEY di server/Vercel (Free 10.000 karakter/bulan).',
  },
  gemini: {
    groupLabel: 'Gemini 2.5 Flash TTS (Bawaan)',
    shortBadge: 'Gemini TTS',
    hint: 'Narator AI bawaan dengan 6 karakter bahasa Indonesia natural.',
  },
};

export const NARRATOR_PERSONAS: NarratorPersona[] = [
  // Microsoft Edge Neural TTS (100% Free, Native Indonesian, No API Key)
  {
    id: 'edge_gadis',
    provider: 'edge',
    providerLabel: 'Microsoft Edge Neural',
    label: 'Gadis — Jernih & Natural (Edge Gratis)',
    shortName: 'Gadis',
    voiceName: 'id-ID-GadisNeural',
    audioExtension: 'mp3',
    usage: 'Suara wanita native Indonesia paling jernih untuk Reels, edukasi & presenter (100% gratis)',
    styleHint: 'Natural clear Indonesian female neural voice',
  },
  {
    id: 'edge_ardi',
    provider: 'edge',
    providerLabel: 'Microsoft Edge Neural',
    label: 'Ardi — Tegas & Jelas (Edge Gratis)',
    shortName: 'Ardi',
    voiceName: 'id-ID-ArdiNeural',
    audioExtension: 'mp3',
    usage: 'Suara pria native Indonesia tegas untuk berita, analisis bisnis & explainer (100% gratis)',
    styleHint: 'Natural crisp Indonesian male neural voice',
  },
  {
    id: 'edge_gadis_ceria',
    provider: 'edge',
    providerLabel: 'Microsoft Edge Neural',
    label: 'Gadis Ceria — Cepat & Energik (Edge Gratis)',
    shortName: 'Gadis Ceria',
    voiceName: 'id-ID-GadisNeural',
    audioExtension: 'mp3',
    usage: 'Tempo lebih cepat & bersemangat untuk hook TikTok, promo & konten singkat (100% gratis)',
    styleHint: 'Upbeat fast-paced Indonesian female neural voice',
  },
  {
    id: 'edge_ardi_berat',
    provider: 'edge',
    providerLabel: 'Microsoft Edge Neural',
    label: 'Ardi Santai — Hangat & Dokumenter (Edge Gratis)',
    shortName: 'Ardi Santai',
    voiceName: 'id-ID-ArdiNeural',
    audioExtension: 'mp3',
    usage: 'Tempo tenang & agak dalam untuk storytelling, opini & video dokumenter (100% gratis)',
    styleHint: 'Calm deep documentary Indonesian male neural voice',
  },

  // ElevenLabs Free Tier (Multilingual v2 — Requires ELEVENLABS_API_KEY)
  {
    id: 'el_sarah',
    provider: 'elevenlabs',
    providerLabel: 'ElevenLabs',
    label: 'Sarah — Hangat & Manusiawi (ElevenLabs)',
    shortName: 'Sarah',
    voiceName: 'Sarah',
    audioExtension: 'mp3',
    usage: 'Intonasi wanita super natural & meyakinkan untuk storytelling & narasi brand',
    styleHint: 'Warm confident human-like female narrator',
  },
  {
    id: 'el_roger',
    provider: 'elevenlabs',
    providerLabel: 'ElevenLabs',
    label: 'Roger — Santai & Gaya Ngobrol (ElevenLabs)',
    shortName: 'Roger',
    voiceName: 'Roger',
    audioExtension: 'mp3',
    usage: 'Gaya pria santai seperti kreator/podcaster untuk Reels, opini & edukasi kasual',
    styleHint: 'Laid-back conversational male narrator',
  },
  {
    id: 'el_adam',
    provider: 'elevenlabs',
    providerLabel: 'ElevenLabs',
    label: 'Adam — Berat & Sinematik (ElevenLabs)',
    shortName: 'Adam',
    voiceName: 'Adam',
    audioExtension: 'mp3',
    usage: 'Suara pria dalam & berwibawa untuk dokumenter, finansial & narasi dramatis',
    styleHint: 'Deep authoritative cinematic male narrator',
  },
  {
    id: 'el_rachel',
    provider: 'elevenlabs',
    providerLabel: 'ElevenLabs',
    label: 'Rachel — Lembut & Persuasif (ElevenLabs)',
    shortName: 'Rachel',
    voiceName: 'Rachel',
    audioExtension: 'mp3',
    usage: 'Suara lembut, ekspresif & hangat untuk lifestyle, ulasan produk & soft-selling',
    styleHint: 'Soft expressive persuasive female narrator',
  },

  // Gemini 2.5 Flash TTS (Existing Built-in 6 Personas — 100% Preserved)
  {
    id: 'arya',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Arya — Energik & Ramah',
    shortName: 'Arya',
    voiceName: 'Puck',
    audioExtension: 'wav',
    usage: 'Cocok untuk Reels promo, hook cepat & iklan dinamis',
    styleHint: 'Energetic, friendly, upbeat Indonesian commercial narrator',
  },
  {
    id: 'nadia',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Nadia — Profesional & Jelas',
    shortName: 'Nadia',
    voiceName: 'Kore',
    audioExtension: 'wav',
    usage: 'Cocok untuk edukasi, tutorial & presentasi brand',
    styleHint: 'Clear, articulate, warm Indonesian presenter',
  },
  {
    id: 'bima',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Bima — Berat & Elegan',
    shortName: 'Bima',
    voiceName: 'Charon',
    audioExtension: 'wav',
    usage: 'Cocok untuk dokumenter, finansial & storytelling premium',
    styleHint: 'Deep, calm, authoritative Indonesian brand narrator',
  },
  {
    id: 'siti',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Siti — Santai & Hangat',
    shortName: 'Siti',
    voiceName: 'Zephyr',
    audioExtension: 'wav',
    usage: 'Cocok untuk cerita santai, vlog & konten relatable',
    styleHint: 'Relaxed, conversational, warm Indonesian storyteller',
  },
  {
    id: 'raka',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Raka — Tegas & Informatif',
    shortName: 'Raka',
    voiceName: 'Fenrir',
    audioExtension: 'wav',
    usage: 'Cocok untuk fakta cepat, berita & analisis bisnis',
    styleHint: 'Confident, crisp, informative Indonesian host',
  },
  {
    id: 'laras',
    provider: 'gemini',
    providerLabel: 'Gemini 2.5 Flash TTS',
    label: 'Laras — Lembut & Persuasif',
    shortName: 'Laras',
    voiceName: 'Aoede',
    audioExtension: 'wav',
    usage: 'Cocok untuk lifestyle, beauty, kuliner & soft-selling',
    styleHint: 'Soft, persuasive, natural Indonesian lifestyle narrator',
  },
];

export const NARRATOR_PROVIDER_ORDER: NarratorProvider[] = ['edge', 'elevenlabs', 'gemini'];

export function getNarratorPersona(voiceId: NarratorVoiceId): NarratorPersona {
  return (
    NARRATOR_PERSONAS.find((p) => p.id === voiceId) ||
    NARRATOR_PERSONAS.find((p) => p.id === 'nadia') ||
    NARRATOR_PERSONAS[0]
  );
}

const MALE_NARRATOR_VOICE_IDS = new Set<NarratorVoiceId>([
  'edge_ardi',
  'edge_ardi_berat',
  'el_roger',
  'el_adam',
  'arya',
  'bima',
  'raka',
]);

/**
 * Returns the matching free native Indonesian Edge Neural fallback persona (`edge_ardi` or `edge_gadis`)
 * matching the gender of the requested voiceId.
 */
export function getEdgeFallbackVoiceId(voiceId: NarratorVoiceId): NarratorVoiceId {
  if (voiceId === 'edge_ardi' || voiceId === 'edge_ardi_berat') return voiceId;
  if (voiceId === 'edge_gadis' || voiceId === 'edge_gadis_ceria') return voiceId;
  return MALE_NARRATOR_VOICE_IDS.has(voiceId) ? 'edge_ardi' : 'edge_gadis';
}

export const CAPTION_TEXT_CASE_OPTIONS: Array<{
  id: CaptionTextCase;
  label: string;
  shortLabel: string;
}> = [
  { id: 'as-typed', label: 'Sesuai ketikan', shortLabel: 'Normal' },
  { id: 'uppercase', label: 'UPPERCASE', shortLabel: 'UPPER' },
  { id: 'sentence', label: 'Sentence case', shortLabel: 'Sentence' },
  { id: 'capitalize', label: 'Capitalize', shortLabel: 'Title' },
];

/**
 * Formats caption text casing while staying 100% backward-compatible:
 * - When `textCase` is undefined: preserves legacy Hormozi uppercase behavior and leaves other styles as-typed.
 * - When `textCase` is explicitly chosen: applies that exact casing consistently across styles.
 */
export function applyCaptionTextCase(
  text: string,
  style: CaptionItem['style'],
  textCase?: CaptionTextCase
): string {
  const raw = text || '';
  if (!raw) return '';

  const effectiveCase: CaptionTextCase =
    textCase ?? (style === 'alex-hormozi' ? 'uppercase' : 'as-typed');

  switch (effectiveCase) {
    case 'uppercase':
      return raw.toUpperCase();
    case 'sentence': {
      const lowered = raw.toLowerCase();
      return lowered.replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, prefix: string, ch: string) => {
        return `${prefix}${ch.toUpperCase()}`;
      });
    }
    case 'capitalize':
      return raw
        .toLowerCase()
        .replace(/(^|[\s\-\/(\["'“‘])(\p{L})/gu, (_m, sep: string, ch: string) => {
          return `${sep}${ch.toUpperCase()}`;
        });
    case 'as-typed':
    default:
      return raw;
  }
}

/**
 * Cleans caption text for natural Indonesian TTS narration (strips emojis, brackets, symbols).
 */
export function cleanCaptionForSpeech(rawText: string): string {
  return (rawText || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[#*_~`|>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Indonesian text into a comparison key for duplicate segment detection.
 */
function normalizeNarrationDedupKey(raw: string): string {
  return cleanCaptionForSpeech(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Removes accidentally repeated consecutive sentences inside a single string
 * (e.g. "Kalimat A. Kalimat A." -> "Kalimat A.").
 */
export function deduplicateConsecutiveSentences(rawText: string): string {
  const cleaned = cleanCaptionForSpeech(rawText);
  if (!cleaned) return '';

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) return cleaned;

  const unique: string[] = [];
  let prevKey = '';
  for (const s of sentences) {
    const key = normalizeNarrationDedupKey(s);
    if (!key) continue;
    if (key === prevKey) continue;
    unique.push(s);
    prevKey = key;
  }

  return unique.join(' ').trim();
}

/**
 * Computes word-set overlap ratio between two normalized strings (0..1).
 */
function computeTokenOverlapRatio(a: string, b: string): number {
  const tokensA = a.split(' ').filter((w) => w.length >= 2);
  const tokensB = b.split(' ').filter((w) => w.length >= 2);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setB = new Set(tokensB);
  let shared = 0;
  for (const t of tokensA) {
    if (setB.has(t)) shared += 1;
  }
  return shared / Math.min(tokensA.length, tokensB.length);
}

/**
 * Removes duplicate consecutive or overlapping captions so neither timeline subtitles
 * nor TTS narration ever repeat the opening sentence twice in a row.
 */
export function deduplicateCaptionItems(captions: CaptionItem[]): CaptionItem[] {
  if (!captions || captions.length === 0) return [];

  const ordered = [...captions].sort((a, b) => a.startSec - b.startSec);
  const result: CaptionItem[] = [];
  let prevKey = '';
  const seenOpeningKeys = new Set<string>();

  for (let i = 0; i < ordered.length; i++) {
    const cap = ordered[i];
    const dedupedText = deduplicateConsecutiveSentences(cap.text);
    const key = normalizeNarrationDedupKey(dedupedText);
    if (!key) continue;

    // Drop exact consecutive duplicate or near-identical consecutive duplicate (>= 88% overlap)
    if (
      prevKey &&
      (key === prevKey ||
        (key.length >= 16 && prevKey.length >= 16 && computeTokenOverlapRatio(key, prevKey) >= 0.88))
    ) {
      continue;
    }

    // Also guard the first 3 blocks against duplicate opening hook repeated right after intro
    if (i <= 2 && seenOpeningKeys.has(key)) {
      continue;
    }

    // If current caption starts with the exact previous caption text plus extra words, strip duplicated prefix
    let finalText = cap.text.trim();
    if (prevKey && prevKey.length >= 12 && key.startsWith(`${prevKey} `) && result.length > 0) {
      const prevClean = cleanCaptionForSpeech(result[result.length - 1].text);
      const escapedPrev = prevClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const stripped = finalText
        .replace(new RegExp(`^${escapedPrev}[\\s.,!?:;\\-–—]*`, 'i'), '')
        .trim();
      if (stripped.length >= 6) {
        finalText = stripped;
      }
    } else if (dedupedText && dedupedText.length < cleanCaptionForSpeech(cap.text).length) {
      finalText = dedupedText;
    }

    const finalKey = normalizeNarrationDedupKey(finalText);
    if (!finalKey || finalKey === prevKey) continue;

    result.push(finalText === cap.text ? cap : { ...cap, text: finalText });
    prevKey = finalKey;
    if (result.length <= 3) {
      seenOpeningKeys.add(finalKey);
    }
  }

  return result;
}

/**
 * Joins all unique timeline captions ordered by startSec into a clean Indonesian script for TTS.
 * Deduplicates consecutive & overlapping opening segments so narration NEVER repeats twice.
 */
export function buildCleanNarrationFromCaptions(captions: CaptionItem[]): string {
  const uniqueCaptions = deduplicateCaptionItems(captions);
  const parts: string[] = [];
  const emittedSentenceKeys: string[] = [];

  for (const cap of uniqueCaptions) {
    const cleaned = deduplicateConsecutiveSentences(cap.text);
    if (!cleaned) continue;

    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      const key = normalizeNarrationDedupKey(sentence);
      if (!key) continue;
      const lastEmitted = emittedSentenceKeys[emittedSentenceKeys.length - 1] || '';
      const firstEmitted = emittedSentenceKeys[0] || '';
      // Prevent back-to-back repetition or opening sentence repeating within the first 3 sentences
      if (
        key === lastEmitted ||
        (key.length >= 16 &&
          lastEmitted.length >= 16 &&
          computeTokenOverlapRatio(key, lastEmitted) >= 0.88) ||
        (emittedSentenceKeys.length <= 3 &&
          firstEmitted &&
          (key === firstEmitted ||
            (key.length >= 16 &&
              firstEmitted.length >= 16 &&
              computeTokenOverlapRatio(key, firstEmitted) >= 0.88)))
      ) {
        continue;
      }
      emittedSentenceKeys.push(key);
      const hasEndPunctuation = /[.!?]$/.test(sentence);
      parts.push(hasEndPunctuation ? sentence : `${sentence}.`);
    }
  }

  return parts.join(' ').trim();
}

/**
 * Proportionally aligns all timeline captions' startSec and endSec to match the measured
 * narrator audio duration based on word + punctuation weight.
 */
export function alignCaptionsToNarratorDuration(
  captions: CaptionItem[],
  audioDurationSec: number,
  startOffsetSec = 0
): CaptionItem[] {
  if (!captions.length || !Number.isFinite(audioDurationSec) || audioDurationSec <= 0.2) {
    return captions;
  }

  const ordered = deduplicateCaptionItems(captions);
  if (!ordered.length) return [];

  const totalDur = Math.max(0.5, Number(audioDurationSec.toFixed(2)));
  const offset = Math.max(0, Number(startOffsetSec) || 0);

  // Weight each caption by spoken word count + slight pause weight for sentence breaks
  const weights = ordered.map((cap) => {
    const cleaned = cleanCaptionForSpeech(cap.text);
    const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
    const charWeight = cleaned.length * 0.08;
    const punctCount = (cleaned.match(/[,;:.!?]/g) || []).length;
    return Math.max(1.2, words.length + charWeight * 0.25 + punctCount * 0.35);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const minBlockSec = Math.min(0.45, totalDur / ordered.length);

  // Allocate durations respecting minimum floor while summing exactly to totalDur
  const rawDurations = weights.map((w) => Math.max(minBlockSec, (w / totalWeight) * totalDur));
  const rawSum = rawDurations.reduce((acc, d) => acc + d, 0) || totalDur;
  const scale = totalDur / rawSum;

  let cursor = offset;
  return ordered.map((cap, idx) => {
    const isLast = idx === ordered.length - 1;
    const blockDur = rawDurations[idx] * scale;
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast
      ? Number((offset + totalDur).toFixed(2))
      : Number(Math.min(offset + totalDur, cursor + blockDur).toFixed(2));
    cursor = endSec;
    return {
      ...cap,
      startSec,
      endSec: Math.max(startSec + 0.15, endSec),
    };
  });
}
