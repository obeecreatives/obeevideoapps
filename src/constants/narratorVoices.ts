import { CaptionItem, CaptionTextCase, NarratorVoiceId } from '../types/editor';

export interface NarratorPersona {
  id: NarratorVoiceId;
  label: string;
  shortName: string;
  voiceName: 'Puck' | 'Kore' | 'Charon' | 'Zephyr' | 'Fenrir' | 'Aoede';
  usage: string;
  styleHint: string;
}

export const NARRATOR_PERSONAS: NarratorPersona[] = [
  {
    id: 'arya',
    label: 'Arya — Energik & Ramah',
    shortName: 'Arya',
    voiceName: 'Puck',
    usage: 'Cocok untuk Reels promo, hook cepat & iklan dinamis',
    styleHint: 'Energetic, friendly, upbeat Indonesian commercial narrator',
  },
  {
    id: 'nadia',
    label: 'Nadia — Profesional & Jelas',
    shortName: 'Nadia',
    voiceName: 'Kore',
    usage: 'Cocok untuk edukasi, tutorial & presentasi brand',
    styleHint: 'Clear, articulate, warm Indonesian presenter',
  },
  {
    id: 'bima',
    label: 'Bima — Berat & Elegan',
    shortName: 'Bima',
    voiceName: 'Charon',
    usage: 'Cocok untuk dokumenter, finansial & storytelling premium',
    styleHint: 'Deep, calm, authoritative Indonesian brand narrator',
  },
  {
    id: 'siti',
    label: 'Siti — Santai & Hangat',
    shortName: 'Siti',
    voiceName: 'Zephyr',
    usage: 'Cocok untuk cerita santai, vlog & konten relatable',
    styleHint: 'Relaxed, conversational, warm Indonesian storyteller',
  },
  {
    id: 'raka',
    label: 'Raka — Tegas & Informatif',
    shortName: 'Raka',
    voiceName: 'Fenrir',
    usage: 'Cocok untuk fakta cepat, berita & analisis bisnis',
    styleHint: 'Confident, crisp, informative Indonesian host',
  },
  {
    id: 'laras',
    label: 'Laras — Lembut & Persuasif',
    shortName: 'Laras',
    voiceName: 'Aoede',
    usage: 'Cocok untuk lifestyle, beauty, kuliner & soft-selling',
    styleHint: 'Soft, persuasive, natural Indonesian lifestyle narrator',
  },
];

export function getNarratorPersona(voiceId: NarratorVoiceId): NarratorPersona {
  return NARRATOR_PERSONAS.find((p) => p.id === voiceId) || NARRATOR_PERSONAS[1];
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
