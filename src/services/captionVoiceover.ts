import { NarratorProvider, NarratorVoiceId } from '../types/editor';
import { getEdgeFallbackVoiceId, getNarratorPersona, NarratorPersona } from '../constants/narratorVoices';

export interface TtsProvidersStatus {
  edge: boolean;
  elevenlabs: boolean;
  gemini: boolean;
}

export interface CaptionVoiceoverResult {
  ok: boolean;
  aborted?: boolean;
  audioUrl?: string;
  blob?: Blob;
  durationSec?: number;
  voiceId?: NarratorVoiceId;
  voiceName?: string;
  provider?: NarratorProvider;
  usedFallback?: boolean;
  fallbackFromProvider?: NarratorProvider;
  fallbackNotice?: string;
  error?: string;
}

export async function fetchTtsProvidersStatus(): Promise<TtsProvidersStatus> {
  try {
    const res = await fetch('/api/ai/tts-providers');
    if (!res.ok) {
      return { edge: true, elevenlabs: false, gemini: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      edge: data?.edge !== false,
      elevenlabs: Boolean(data?.elevenlabs),
      gemini: data?.gemini !== false,
    };
  } catch {
    return { edge: true, elevenlabs: false, gemini: true };
  }
}

/**
 * Converts a base64 data URL (e.g. data:audio/wav;base64,... or data:audio/mpeg;base64,...) into a Blob.
 */
function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Format audio data URL tidak valid.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'audio/wav';

  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Measures the exact duration (in seconds) of an audio Blob using WebAudio decodeAudioData,
 * with an HTMLAudioElement metadata fallback.
 */
export async function measureAudioBlobDuration(blob: Blob): Promise<number> {
  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (AudioCtxClass) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtxClass();
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
        return decoded.duration;
      }
    } catch {
      // Fallback to HTMLAudioElement below
    } finally {
      if (ctx) {
        try {
          await ctx.close();
        } catch {
          // ignore
        }
      }
    }
  }

  return await new Promise<number>((resolve) => {
    const tempUrl = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (val: number) => {
      URL.revokeObjectURL(tempUrl);
      resolve(val > 0 && Number.isFinite(val) ? val : 3);
    };
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(3);
    audio.src = tempUrl;
  });
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

interface SingleTtsAttemptResult {
  ok: boolean;
  aborted?: boolean;
  retryable?: boolean;
  audioUrl?: string;
  voiceName?: string;
  provider?: NarratorProvider;
  error?: string;
}

async function callCaptionVoiceoverOnce(params: {
  text: string;
  persona: NarratorPersona;
  styleHint?: string;
  speakingRate: number;
  signal?: AbortSignal;
  timeoutMs: number;
}): Promise<SingleTtsAttemptResult> {
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
  }

  const localController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    localController.abort();
  };
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    localController.abort();
  }, params.timeoutMs);

  try {
    const response = await fetch('/api/ai/caption-voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: localController.signal,
      body: JSON.stringify({
        text: params.text,
        voiceId: params.persona.id,
        styleHint: params.styleHint || params.persona.styleHint,
        speakingRate: params.speakingRate,
      }),
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json?.audioUrl) {
      return {
        ok: false,
        retryable: isTransientHttpStatus(response.status),
        error:
          json?.error ||
          json?.warning ||
          `Gagal membuat suara narator AI (HTTP ${response.status}).`,
      };
    }

    return {
      ok: true,
      audioUrl: json.audioUrl as string,
      voiceName: (json.voiceName as string) || params.persona.voiceName,
      provider: (json.provider as NarratorProvider) || params.persona.provider,
    };
  } catch (err) {
    if (params.signal?.aborted) {
      return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
    }
    if (timedOut) {
      return {
        ok: false,
        retryable: true,
        error: 'Permintaan suara narator melebihi batas waktu jaringan.',
      };
    }
    return {
      ok: false,
      retryable: true,
      error:
        err instanceof Error
          ? err.message
          : 'Koneksi ke server TTS gagal. Periksa jaringan dan coba lagi.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
}

async function callCaptionVoiceoverWithRetry(params: {
  text: string;
  persona: NarratorPersona;
  styleHint?: string;
  speakingRate: number;
  signal?: AbortSignal;
  timeoutMs: number;
  enableRetry: boolean;
}): Promise<SingleTtsAttemptResult> {
  const first = await callCaptionVoiceoverOnce(params);
  if (first.ok || first.aborted || !params.enableRetry || !first.retryable) {
    return first;
  }

  // Wait briefly (cancellable) before automatic 1x transient retry
  const canContinue = await sleepWithAbort(750, params.signal);
  if (!canContinue) {
    return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
  }

  return await callCaptionVoiceoverOnce(params);
}

/**
 * Calls POST /api/ai/caption-voiceover (1-shot) with:
 * - End-to-end AbortSignal support
 * - 1x automatic transient retry (429 / 5xx / timeout / network)
 * - Automatic fallback to free native Indonesian Edge Neural (`edge_ardi` / `edge_gadis`)
 *   when a non-Edge provider (`gemini` or `elevenlabs`) fails
 */
export async function requestCaptionVoiceover(params: {
  text: string;
  voiceId: NarratorVoiceId;
  styleHint?: string;
  speakingRate?: number;
  signal?: AbortSignal;
  enableRetry?: boolean;
  enableEdgeFallback?: boolean;
  timeoutMs?: number;
}): Promise<CaptionVoiceoverResult> {
  const persona = getNarratorPersona(params.voiceId);
  const trimmed = (params.text || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Teks caption masih kosong. Tambahkan minimal 1 caption terlebih dahulu.',
    };
  }
  if (params.signal?.aborted) {
    return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
  }

  const speakingRate = params.speakingRate ?? 1.0;
  const enableRetry = params.enableRetry !== false;
  const enableEdgeFallback = params.enableEdgeFallback !== false;
  const timeoutMs = params.timeoutMs ?? 45_000;

  let activePersona = persona;
  let usedFallback = false;
  let fallbackFromProvider: NarratorProvider | undefined;

  let attempt = await callCaptionVoiceoverWithRetry({
    text: trimmed,
    persona,
    styleHint: params.styleHint || persona.styleHint,
    speakingRate,
    signal: params.signal,
    timeoutMs,
    enableRetry,
  });

  if (attempt.aborted) {
    return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
  }

  // Automatic fallback to free native Indonesian Edge Neural if Gemini / ElevenLabs fails
  if (!attempt.ok && enableEdgeFallback && persona.provider !== 'edge') {
    const fallbackVoiceId = getEdgeFallbackVoiceId(persona.id);
    const fallbackPersona = getNarratorPersona(fallbackVoiceId);

    const fallbackAttempt = await callCaptionVoiceoverWithRetry({
      text: trimmed,
      persona: fallbackPersona,
      styleHint: fallbackPersona.styleHint,
      speakingRate,
      signal: params.signal,
      timeoutMs,
      enableRetry,
    });

    if (fallbackAttempt.aborted) {
      return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
    }

    if (fallbackAttempt.ok && fallbackAttempt.audioUrl) {
      attempt = fallbackAttempt;
      activePersona = fallbackPersona;
      usedFallback = true;
      fallbackFromProvider = persona.provider;
    } else {
      return {
        ok: false,
        error:
          attempt.error ||
          fallbackAttempt.error ||
          'Gagal membuat suara narator AI (termasuk cadangan Edge Neural).',
      };
    }
  }

  if (!attempt.ok || !attempt.audioUrl) {
    return {
      ok: false,
      error: attempt.error || 'Gagal membuat suara narator AI.',
    };
  }

  try {
    const blob = dataUrlToBlob(attempt.audioUrl);
    if (params.signal?.aborted) {
      return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
    }
    const durationSec = await measureAudioBlobDuration(blob);
    if (params.signal?.aborted) {
      return { ok: false, aborted: true, error: 'Pembuatan suara narator dibatalkan.' };
    }
    const objectUrl = URL.createObjectURL(blob);

    return {
      ok: true,
      audioUrl: objectUrl,
      blob,
      durationSec,
      voiceId: activePersona.id,
      voiceName: attempt.voiceName || activePersona.voiceName,
      provider: attempt.provider || activePersona.provider,
      usedFallback,
      fallbackFromProvider,
      fallbackNotice: usedFallback
        ? `${persona.providerLabel} sedang tidak tersedia — suara dibuat via Edge Neural (${activePersona.shortName}) sebagai cadangan.`
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal memproses file audio hasil TTS.',
    };
  }
}

/**
 * Triggers a clean browser download of the generated narrator audio file (.wav or .mp3).
 */
export function downloadNarratorWav(url: string, filename = 'obeemotion-narator-ai.wav'): void {
  if (!url) return;
  const hasExt = /\.(wav|mp3)$/i.test(filename);
  const safeName = hasExt ? filename : `${filename}.wav`;
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
