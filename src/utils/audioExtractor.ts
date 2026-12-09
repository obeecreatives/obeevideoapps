import { VideoClip } from '../types/editor';
import { getMediaBlob } from './projectStorage';

export interface ExtractedAudioPayload {
  audioBase64: string;
  mimeType: 'audio/wav';
  durationSec: number;
  sampleRate: number;
  rawBytes: number;
  wasTrimmed: boolean;
}

// Keep raw WAV <= 2.65 MB so base64 JSON stays comfortably below Vercel's 4.5 MB serverless limit
const MAX_WAV_BYTES = 2_650_000;
const MAX_TRANSCRIBE_SECONDS = 165; // ~2m45s at 8kHz mono 16-bit PCM

function encodeMonoWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const numSamples = samples.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono (1 channel)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate = sampleRate * channels * bytesPerSample
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

async function resolveVideoBlob(clip: VideoClip): Promise<Blob> {
  if (clip.mediaId) {
    const stored = await getMediaBlob(clip.mediaId);
    if (stored?.blob) {
      return stored.blob;
    }
  }
  if (!clip.sourceUrl) {
    throw new Error('Sumber file video tidak ditemukan untuk diekstrak audionya.');
  }
  const res = await fetch(clip.sourceUrl);
  if (!res.ok) {
    throw new Error('Gagal membaca file video untuk ekstraksi audio.');
  }
  return await res.blob();
}

/**
 * Extracts and downsamples the actual audio track from the user's timeline video clip(s)
 * into a lightweight mono PCM WAV encoded in base64 (always safely < 4.5 MB for Vercel).
 */
export async function extractVideoAudioWavBase64(
  videoClips: VideoClip[],
  fallbackUrl?: string
): Promise<ExtractedAudioPayload> {
  const targetClip: VideoClip | null =
    videoClips && videoClips.length > 0
      ? videoClips[0]
      : fallbackUrl
      ? {
          id: 'fallback',
          sourceUrl: fallbackUrl,
          title: 'Video',
          startSec: 0,
          duration: 15,
          sourceStartSec: 0,
          sourceDuration: 15,
          speed: 1,
          volume: 1,
          muted: false,
        }
      : null;

  if (!targetClip) {
    throw new Error('Belum ada video di timeline untuk diekstrak suaranya.');
  }

  const blob = await resolveVideoBlob(targetClip);
  const arrayBuf = await blob.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();

  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
  } catch {
    throw new Error(
      'Video ini tidak memiliki track audio yang dapat dibaca (atau format audio tidak didukung browser).'
    );
  } finally {
    decodeCtx.close().catch(() => {});
  }

  const sourceStart = Math.max(0, targetClip.sourceStartSec || 0);
  const fullAvailable = Math.max(0.5, decoded.duration - sourceStart);
  const clipSpan = Math.min(fullAvailable, Math.max(0.5, targetClip.duration || fullAvailable));
  const wasTrimmed = clipSpan > MAX_TRANSCRIBE_SECONDS;
  const effectiveDur = Math.min(clipSpan, MAX_TRANSCRIBE_SECONDS);

  // Pick optimal speech sample rate (16kHz ideal, gracefully down to 8kHz for longer videos)
  const maxSamplesAllowed = Math.floor((MAX_WAV_BYTES - 44) / 2);
  const idealRate = Math.floor(maxSamplesAllowed / Math.max(1, effectiveDur));
  const targetSampleRate = Math.max(8000, Math.min(16000, idealRate));

  const targetFrameCount = Math.max(1, Math.ceil(effectiveDur * targetSampleRate));
  const offlineCtx = new OfflineAudioContext(1, targetFrameCount, targetSampleRate);

  const srcNode = offlineCtx.createBufferSource();
  srcNode.buffer = decoded;
  srcNode.connect(offlineCtx.destination);
  srcNode.start(0, sourceStart, effectiveDur);

  const rendered = await offlineCtx.startRendering();
  const monoData = rendered.getChannelData(0);

  // Quick RMS check to warn user if track is completely silent
  let sumSq = 0;
  const step = Math.max(1, Math.floor(monoData.length / 4000));
  let count = 0;
  for (let i = 0; i < monoData.length; i += step) {
    sumSq += monoData[i] * monoData[i];
    count += 1;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  if (rms < 0.0005) {
    throw new Error('Audio pada video terlalu pelan atau hening total sehingga tidak ada ucapan yang bisa ditranskripsi.');
  }

  const wavBytes = encodeMonoWav(monoData, targetSampleRate);
  const audioBase64 = uint8ToBase64(wavBytes);

  return {
    audioBase64,
    mimeType: 'audio/wav',
    durationSec: Number(effectiveDur.toFixed(2)),
    sampleRate: targetSampleRate,
    rawBytes: wavBytes.byteLength,
    wasTrimmed,
  };
}
