import { CaptionItem } from '../types/editor';

/**
 * Splits an edited raw transcript string into balanced, sentence-aware CaptionItem[]
 * distributed across [startOffsetSec, startOffsetSec + durationSec].
 * Runs instantaneously client-side (0ms, no extra AI round-trip) whenever the user
 * refines punctuation or spelling in the Raw Transcript Editor.
 */
export function buildCaptionsFromRawTranscript(params: {
  transcript: string;
  startOffsetSec: number;
  durationSec: number;
  style: CaptionItem['style'];
}): CaptionItem[] {
  const cleaned = params.transcript.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const safeStyle = params.style || 'alex-hormozi';
  const totalDur = Math.max(1.5, Number(params.durationSec) || 10);
  const startOffset = Math.max(0, Number(params.startOffsetSec) || 0);
  const maxWordsPerChunk = safeStyle === 'clean-minimal' ? 7 : 5;

  const rawClauses = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const clause of rawClauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    if (words.length <= maxWordsPerChunk) {
      chunks.push(words.join(' '));
      continue;
    }
    const chunkCount = Math.ceil(words.length / maxWordsPerChunk);
    const baseSize = Math.floor(words.length / chunkCount);
    const remainder = words.length % chunkCount;
    let idx = 0;
    for (let c = 0; c < chunkCount; c++) {
      const size = baseSize + (c < remainder ? 1 : 0);
      const seg = words.slice(idx, idx + size).join(' ').trim();
      if (seg) chunks.push(seg);
      idx += size;
    }
  }

  if (chunks.length === 0) return [];

  const weights = chunks.map((ch) => {
    const commaPause = (ch.match(/[,;:]/g) || []).length * 5;
    const sentencePause = (ch.match(/[.!?]/g) || []).length * 8;
    return Math.max(8, ch.length + commaPause + sentencePause);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;

  const palette =
    safeStyle === 'neon-glow'
      ? ['#22D3EE', '#F472B6', '#A78BFA', '#34D399']
      : safeStyle === 'clean-minimal'
      ? ['#38BDF8', '#F8FAFC']
      : ['#FACC15', '#34D399', '#FFFFFF', '#38BDF8'];

  let cursor = 0;
  const nowId = Date.now();
  return chunks.map((text, idx) => {
    const segDur = (weights[idx] / totalWeight) * totalDur;
    const startSec = Number((startOffset + cursor).toFixed(2));
    cursor += segDur;
    const endSec =
      idx === chunks.length - 1
        ? Number((startOffset + totalDur).toFixed(2))
        : Number(
            (startOffset + Math.max(cursor - segDur + 0.35, Math.min(totalDur, cursor))).toFixed(2)
          );

    const highlightCandidate = text
      .replace(/[^a-zA-Z0-9\u00C0-\u024F\s]/g, '')
      .split(/\s+/)
      .sort((a, b) => b.length - a.length)[0];

    return {
      id: `auto-cap-${nowId}-${idx}`,
      text,
      startSec,
      endSec,
      style: safeStyle,
      color: palette[idx % palette.length],
      highlightWord: highlightCandidate && highlightCandidate.length > 3 ? highlightCandidate : undefined,
    };
  });
}
