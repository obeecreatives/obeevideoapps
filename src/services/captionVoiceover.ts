import { NarratorProvider, NarratorVoiceId } from '../types/editor';
import { getNarratorPersona } from '../constants/narratorVoices';

export interface TtsProvidersStatus {
  edge: boolean;
  elevenlabs: boolean;
  gemini: boolean;
}

export interface CaptionVoiceoverResult {
  ok: boolean;
  audioUrl?: string;
  blob?: Blob;
  durationSec?: number;
  voiceId?: NarratorVoiceId;
  voiceName?: string;
  provider?: NarratorProvider;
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

/**
 * Calls POST /api/ai/caption-voiceover and returns a ready-to-play Blob + ObjectURL + exact duration.
 */
export async function requestCaptionVoiceover(params: {
  text: string;
  voiceId: NarratorVoiceId;
  styleHint?: string;
  speakingRate?: number;
}): Promise<CaptionVoiceoverResult> {
  const persona = getNarratorPersona(params.voiceId);
  const trimmed = (params.text || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Teks caption masih kosong. Tambahkan minimal 1 caption terlebih dahulu.',
    };
  }

  try {
    const response = await fetch('/api/ai/caption-voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: trimmed,
        voiceId: persona.id,
        styleHint: params.styleHint || persona.styleHint,
        speakingRate: params.speakingRate ?? 1.0,
      }),
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok || !json?.audioUrl) {
      return {
        ok: false,
        error:
          json?.error ||
          json?.warning ||
          `Gagal membuat suara narator AI (HTTP ${response.status}).`,
      };
    }

    const blob = dataUrlToBlob(json.audioUrl as string);
    const durationSec = await measureAudioBlobDuration(blob);
    const objectUrl = URL.createObjectURL(blob);

    return {
      ok: true,
      audioUrl: objectUrl,
      blob,
      durationSec,
      voiceId: persona.id,
      voiceName: (json.voiceName as string) || persona.voiceName,
      provider: (json.provider as NarratorProvider) || persona.provider,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Koneksi ke server TTS gagal. Periksa jaringan dan coba lagi.',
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
