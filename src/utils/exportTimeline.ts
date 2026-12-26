import {
  BrollItem,
  CaptionItem,
  ExplainerProject,
  NarratorTrack,
  OverlayVideoTrack,
  VideoClip,
} from '../types/editor';
import {
  cleanCaptionForSpeech,
  deduplicateCaptionItems,
} from '../constants/narratorVoices';

export interface EffectiveDurationInput {
  duration: number;
  videoClips?: VideoClip[];
  overlayVideoTracks?: OverlayVideoTrack[];
  narratorTrack?: NarratorTrack | null;
  explainerProject?: ExplainerProject | null;
  captions?: CaptionItem[];
  brolls?: BrollItem[];
}

/**
 * Computes the true minimum timeline / render duration so video NEVER cuts off
 * mid-sentence while narrator audio is still speaking:
 *   Math.max(totalVideoDuration, totalNarratorDuration + 0.5s, ...)
 */
export function computeEffectiveTimelineDuration({
  duration,
  videoClips = [],
  overlayVideoTracks = [],
  narratorTrack = null,
  explainerProject = null,
  captions = [],
  brolls = [],
}: EffectiveDurationInput): number {
  const baseDur = Number.isFinite(duration) && duration > 0 ? duration : 0;

  let videoEnd = 0;
  for (const clip of videoClips) {
    const end = (Number(clip.startSec) || 0) + Math.max(0, Number(clip.duration) || 0);
    if (end > videoEnd) videoEnd = end;
  }

  let overlayVideoEnd = 0;
  for (const track of overlayVideoTracks) {
    for (const clip of track.clips || []) {
      const end = (Number(clip.startSec) || 0) + Math.max(0, Number(clip.duration) || 0);
      if (end > overlayVideoEnd) overlayVideoEnd = end;
    }
  }

  let narratorEndWithPad = 0;
  if (
    narratorTrack?.url &&
    !narratorTrack.muted &&
    Number.isFinite(narratorTrack.duration) &&
    narratorTrack.duration > 0
  ) {
    narratorEndWithPad = Math.max(0, Number(narratorTrack.startSec) || 0) + narratorTrack.duration + 0.5;
  }

  let explainerEnd = 0;
  if (
    explainerProject?.active &&
    Number.isFinite(explainerProject.totalDuration) &&
    explainerProject.totalDuration > 0
  ) {
    explainerEnd = explainerProject.totalDuration;
  }

  let captionEnd = 0;
  for (const cap of captions) {
    const end = Number(cap.endSec) || 0;
    if (end > captionEnd) captionEnd = end;
  }

  let brollEnd = 0;
  for (const b of brolls) {
    const end = (Number(b.startSec) || 0) + Math.max(0, Number(b.duration) || 0);
    if (end > brollEnd) brollEnd = end;
  }

  const maxDur = Math.max(
    1,
    baseDur,
    videoEnd,
    overlayVideoEnd,
    narratorEndWithPad,
    explainerEnd,
    captionEnd,
    brollEnd
  );

  return Number(maxDur.toFixed(2));
}

function computeSpeechWeight(text: string): number {
  const cleaned = cleanCaptionForSpeech(text);
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const charWeight = cleaned.length * 0.08;
  const punctCount = (cleaned.match(/[,;:.!?]/g) || []).length;
  return Math.max(1.2, words.length + charWeight * 0.25 + punctCount * 0.35);
}

/**
 * Guarantees strictly monotonic, non-overlapping, time-synced captions for canvas playback & export.
 * If timestamps are missing, invalid, collapsed/overlapping, or severely out of sync with the
 * active full narrator audio track, proportionally redistributes them by word + punctuation weight.
 */
export function resolveTimedCaptions(
  captions: CaptionItem[],
  effectiveDuration: number,
  narratorTrack?: NarratorTrack | null
): CaptionItem[] {
  if (!captions || captions.length === 0) return [];

  const deduped = deduplicateCaptionItems(captions);
  if (deduped.length === 0) return [];

  const sorted = [...deduped].sort((a, b) => {
    const diff = (Number(a.startSec) || 0) - (Number(b.startSec) || 0);
    return Math.abs(diff) > 0.001 ? diff : 0;
  });

  const hasFullNarrator = Boolean(
    narratorTrack?.url &&
      !narratorTrack.muted &&
      narratorTrack.mode !== 'single' &&
      Number.isFinite(narratorTrack.duration) &&
      narratorTrack.duration > 0.3
  );

  const targetStart = hasFullNarrator ? Math.max(0, Number(narratorTrack?.startSec) || 0) : 0;
  const targetSpan = hasFullNarrator
    ? Math.max(0.5, Number(narratorTrack?.duration) || effectiveDuration)
    : Math.max(1, Number(effectiveDuration) || 15);

  // Detect invalid, collapsed, overlapping, or wildly mismatched timestamps
  let needsRedistribution = false;
  let lastEnd = -1;
  let overlappingCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    const s = Number(c.startSec);
    const e = Number(c.endSec);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s + 0.08) {
      needsRedistribution = true;
      break;
    }
    if (i > 0 && s < lastEnd - 0.15) {
      overlappingCount += 1;
    }
    lastEnd = Math.max(lastEnd, e);
  }

  if (sorted.length > 1 && overlappingCount > 0) {
    needsRedistribution = true;
  }

  // If full narrator audio exists, verify total caption span roughly tracks narrator duration
  if (!needsRedistribution && hasFullNarrator && sorted.length > 0) {
    const firstStart = sorted[0].startSec;
    const finalEnd = sorted[sorted.length - 1].endSec;
    const capSpan = Math.max(0, finalEnd - firstStart);
    if (capSpan < targetSpan * 0.55 || capSpan > targetSpan * 1.45) {
      needsRedistribution = true;
    }
  }

  if (!needsRedistribution) {
    return sorted;
  }

  const weights = sorted.map((c) => computeSpeechWeight(c.text));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const minBlock = Math.min(0.45, targetSpan / sorted.length);
  const rawDurs = weights.map((w) => Math.max(minBlock, (w / totalWeight) * targetSpan));
  const rawSum = rawDurs.reduce((acc, d) => acc + d, 0) || targetSpan;
  const scale = targetSpan / rawSum;

  let cursor = targetStart;
  return sorted.map((cap, idx) => {
    const isLast = idx === sorted.length - 1;
    const dur = rawDurs[idx] * scale;
    const startSec = Number(cursor.toFixed(2));
    const endSec = isLast
      ? Number((targetStart + targetSpan).toFixed(2))
      : Number(Math.min(targetStart + targetSpan, cursor + dur).toFixed(2));
    cursor = endSec;
    return {
      ...cap,
      startSec,
      endSec: Math.max(startSec + 0.15, endSec),
    };
  });
}

/**
 * Finds the active caption at `currTime` using a strict non-sticky lookup.
 */
export function findActiveCaptionAtTime(
  timedCaptions: CaptionItem[],
  currTime: number
): CaptionItem | null {
  if (!timedCaptions.length) return null;
  for (let i = 0; i < timedCaptions.length; i++) {
    const c = timedCaptions[i];
    const isLast = i === timedCaptions.length - 1;
    if (isLast) {
      if (currTime >= c.startSec && currTime <= c.endSec + 0.25) {
        return c;
      }
    } else if (currTime >= c.startSec && currTime < c.endSec) {
      return c;
    }
  }
  return null;
}

export interface PaginatedCaptionPage {
  tokens: string[];
  /** Index inside `tokens` representing the word currently being spoken */
  activeWordIndex: number;
  /** Offset of this page's first token in the full caption token list */
  pageTokenStartOffset: number;
  pageIndex: number;
  totalPages: number;
}

/**
 * Splits long captions (> maxWordsPerPage) into crisp Reels/TikTok subtitle pages
 * proportionally timed by word length, and calculates the exact active spoken word index.
 */
export function paginateCaptionTokensForTime(
  rawTokens: string[],
  localProgress: number,
  maxWordsPerPage = 8
): PaginatedCaptionPage {
  if (rawTokens.length === 0) {
    return {
      tokens: [],
      activeWordIndex: 0,
      pageTokenStartOffset: 0,
      pageIndex: 0,
      totalPages: 1,
    };
  }

  const clampedProgress = Math.max(0, Math.min(0.9999, localProgress));

  // Compute character-weighted spoken durations per word so longer words get proportional time
  const wordWeights = rawTokens.map((w) => {
    const cleanLen = w.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '').length;
    const pauseBonus = /[,;:.!?]$/.test(w) ? 2.5 : 0;
    return Math.max(2, cleanLen + 1.5 + pauseBonus);
  });
  const totalWordWeight = wordWeights.reduce((acc, w) => acc + w, 0) || 1;

  // Build pages (balanced chunks of <= maxWordsPerPage)
  const pages: Array<{ tokens: string[]; startOffset: number; weight: number }> = [];
  if (rawTokens.length <= maxWordsPerPage) {
    pages.push({
      tokens: rawTokens,
      startOffset: 0,
      weight: totalWordWeight,
    });
  } else {
    const pageCount = Math.ceil(rawTokens.length / maxWordsPerPage);
    const baseSize = Math.floor(rawTokens.length / pageCount);
    const remainder = rawTokens.length % pageCount;
    let offset = 0;
    for (let p = 0; p < pageCount; p++) {
      const size = baseSize + (p < remainder ? 1 : 0);
      const slice = rawTokens.slice(offset, offset + size);
      let pageWeight = 0;
      for (let k = offset; k < offset + size; k++) {
        pageWeight += wordWeights[k];
      }
      pages.push({ tokens: slice, startOffset: offset, weight: pageWeight });
      offset += size;
    }
  }

  // Locate which page is active at clampedProgress
  const targetWeightPos = clampedProgress * totalWordWeight;
  let accum = 0;
  let selectedPageIdx = pages.length - 1;
  let pageStartWeight = 0;

  for (let i = 0; i < pages.length; i++) {
    const nextAccum = accum + pages[i].weight;
    if (targetWeightPos < nextAccum || i === pages.length - 1) {
      selectedPageIdx = i;
      pageStartWeight = accum;
      break;
    }
    accum = nextAccum;
  }

  const page = pages[selectedPageIdx];
  const weightInsidePage = Math.max(0, targetWeightPos - pageStartWeight);
  let wAccum = 0;
  let activeWordIndex = page.tokens.length - 1;

  for (let j = 0; j < page.tokens.length; j++) {
    const w = wordWeights[page.startOffset + j] || 2;
    wAccum += w;
    if (weightInsidePage < wAccum || j === page.tokens.length - 1) {
      activeWordIndex = j;
      break;
    }
  }

  return {
    tokens: page.tokens,
    activeWordIndex,
    pageTokenStartOffset: page.startOffset,
    pageIndex: selectedPageIdx,
    totalPages: pages.length,
  };
}

export interface ResolvedBrollAtTime {
  broll: BrollItem;
  localTime: number;
  isLooped: boolean;
}

/**
 * Resolves the active B-Roll at timeline time `t`.
 * When `allowSeamlessLoop` is true (e.g. V1 is empty or narrator outlasts the last B-Roll),
 * automatically loops seamlessly across all available B-Roll clips so video NEVER turns black.
 */
export function resolveActiveBrollAtTime(
  brolls: BrollItem[],
  t: number,
  allowSeamlessLoop: boolean
): ResolvedBrollAtTime | null {
  if (!brolls || brolls.length === 0) return null;

  // 1. Exact timeline match first
  const exact = brolls.find((b) => t >= b.startSec && t <= b.startSec + b.duration);
  if (exact) {
    return {
      broll: exact,
      localTime: Math.max(0, t - exact.startSec),
      isLooped: false,
    };
  }

  if (!allowSeamlessLoop) return null;

  // 2. Seamless loop through all B-Roll clips when timeline extends beyond them
  const ordered = [...brolls]
    .filter((b) => b.duration > 0.2)
    .sort((a, b) => a.startSec - b.startSec);
  if (ordered.length === 0) return null;

  const totalCycleDur = ordered.reduce((sum, b) => sum + Math.max(0.5, b.duration), 0);
  if (totalCycleDur <= 0.2) return null;

  const wrapped = ((t % totalCycleDur) + totalCycleDur) % totalCycleDur;
  let cursor = 0;
  for (const b of ordered) {
    const dur = Math.max(0.5, b.duration);
    if (wrapped < cursor + dur) {
      return {
        broll: b,
        localTime: Math.max(0, wrapped - cursor),
        isLooped: true,
      };
    }
    cursor += dur;
  }

  const last = ordered[ordered.length - 1];
  return {
    broll: last,
    localTime: 0,
    isLooped: true,
  };
}

export interface ResolvedV1ClipAtTime {
  clip: VideoClip;
  index: number;
  effectiveTimelineTime: number;
  isLooped: boolean;
}

/**
 * Resolves the active V1 clip at timeline time `t`.
 * When `t` exceeds total V1 clip duration (e.g., narrator audio is longer than video footage),
 * seamlessly wraps `t` modulo total V1 duration so footage loops smoothly until narration completes.
 */
export function resolveV1ClipAtTime(
  clipsToUse: VideoClip[],
  t: number
): ResolvedV1ClipAtTime {
  if (!clipsToUse.length) {
    throw new Error('clipsToUse must not be empty');
  }

  const totalV1Dur = clipsToUse.reduce(
    (maxEnd, c) => Math.max(maxEnd, (c.startSec || 0) + Math.max(0, c.duration || 0)),
    0
  );

  const isLooped = totalV1Dur > 0.25 && t >= totalV1Dur;
  const effectiveT = isLooped ? ((t % totalV1Dur) + totalV1Dur) % totalV1Dur : Math.max(0, t);

  const idx = clipsToUse.findIndex(
    (c) => effectiveT >= c.startSec && effectiveT < c.startSec + c.duration
  );
  const safeIdx = idx !== -1 ? idx : Math.max(0, clipsToUse.length - 1);

  return {
    clip: clipsToUse[safeIdx] || clipsToUse[0],
    index: safeIdx,
    effectiveTimelineTime: effectiveT,
    isLooped,
  };
}
