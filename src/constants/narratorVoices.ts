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
 * Joins all timeline captions ordered by startSec into a clean Indonesian script for TTS.
 */
export function buildCleanNarrationFromCaptions(captions: CaptionItem[]): string {
  const ordered = [...captions].sort((a, b) => a.startSec - b.startSec);
  const parts: string[] = [];

  for (const cap of ordered) {
    const cleaned = cleanCaptionForSpeech(cap.text);
    if (!cleaned) continue;
    const hasEndPunctuation = /[.!?]$/.test(cleaned);
    parts.push(hasEndPunctuation ? cleaned : `${cleaned}.`);
  }

  return parts.join(' ').trim();
}

/**
 * Proportionally aligns all timeline captions' startSec and endSec to match the measured
 * narrator WAV audio duration based on word + punctuation weight.
 */
export function alignCaptionsToNarratorDuration(
  captions: CaptionItem[],
  audioDurationSec: number
): CaptionItem[] {
  if (!captions.length || !Number.isFinite(audioDurationSec) || audioDurationSec <= 0.2) {
    return captions;
  }

  const ordered = [...captions].sort((a, b) => a.startSec - b.startSec);
  const totalDur = Math.max(0.5, Number(audioDurationSec.toFixed(2)));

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

  let cursor = 0;
  const alignedById = new Map<string, { startSec: number; endSec: number }>();

  ordered.forEach((cap, idx) => {
    const isLast = idx === ordered.length - 1;
    const blockDur = rawDurations[idx] * scale;
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast
      ? Number(totalDur.toFixed(2))
      : Number(Math.min(totalDur, cursor + blockDur).toFixed(2));
    alignedById.set(cap.id, {
      startSec,
      endSec: Math.max(startSec + 0.15, endSec),
    });
    cursor = endSec;
  });

  return captions.map((cap) => {
    const timing = alignedById.get(cap.id);
    if (!timing) return cap;
    return {
      ...cap,
      startSec: timing.startSec,
      endSec: timing.endSec,
    };
  });
}
