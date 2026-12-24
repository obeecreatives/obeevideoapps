import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export interface WebCodecsMp4ProbeResult {
  supported: boolean;
  videoCodec: string | null;
  audioSupported: boolean;
}

const H264_WEBCODECS_CANDIDATES = [
  'avc1.4d002a', // Main Profile Level 4.2 (1080p 60fps — Reels/TikTok/iOS gold standard)
  'avc1.640028', // High Profile Level 4.0 (1080p 30fps)
  'avc1.420028', // Baseline Profile Level 4.0 (1080p)
  'avc1.42001f', // Baseline Profile Level 3.1 (720p)
];

/**
 * Safely probes whether the current browser supports WebCodecs H.264 (+ AAC) MP4 encoding
 * as a fallback when native MediaRecorder MP4 is unavailable.
 */
export async function probeWebCodecsMp4Support(
  width = 1080,
  height = 1920,
  fps = 30
): Promise<WebCodecsMp4ProbeResult> {
  if (
    typeof window === 'undefined' ||
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined'
  ) {
    return { supported: false, videoCodec: null, audioSupported: false };
  }

  // H.264 requires even dimensions
  const evenW = Math.max(2, width - (width % 2));
  const evenH = Math.max(2, height - (height % 2));

  let matchedVideoCodec: string | null = null;
  for (const codec of H264_WEBCODECS_CANDIDATES) {
    try {
      const check = await VideoEncoder.isConfigSupported({
        codec,
        width: evenW,
        height: evenH,
        bitrate: 6_000_000,
        framerate: fps,
      });
      if (check?.supported) {
        matchedVideoCodec = codec;
        break;
      }
    } catch {
      // try next H.264 profile
    }
  }

  if (!matchedVideoCodec) {
    return { supported: false, videoCodec: null, audioSupported: false };
  }

  let audioSupported = false;
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    try {
      const aCheck = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      });
      audioSupported = Boolean(aCheck?.supported);
    } catch {
      audioSupported = false;
    }
  }

  return {
    supported: true,
    videoCodec: matchedVideoCodec,
    audioSupported,
  };
}

export interface WebCodecsMp4Session {
  captureFrame: (elapsedSec: number) => void;
  finish: (mixedAudioBuffer?: AudioBuffer | null) => Promise<Blob>;
  abort: () => void;
}

/**
 * Encodes live canvas frames + optional mixed AudioBuffer directly into a fast-start H.264/AAC `.mp4`
 * using WebCodecs + `mp4-muxer`.
 */
export function createWebCodecsMp4Session(params: {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  videoBps: number;
  videoCodec: string;
  includeAudio: boolean;
  audioSampleRate?: number;
  audioChannels?: number;
}): WebCodecsMp4Session {
  const {
    canvas,
    fps,
    videoBps,
    videoCodec,
    includeAudio,
    audioSampleRate = 48000,
    audioChannels = 2,
  } = params;

  const evenW = Math.max(2, params.width - (params.width % 2));
  const evenH = Math.max(2, params.height - (params.height % 2));
  const target = new ArrayBufferTarget();

  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: evenW,
      height: evenH,
    },
    audio: includeAudio
      ? {
          codec: 'aac',
          numberOfChannels: audioChannels,
          sampleRate: audioSampleRate,
        }
      : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let aborted = false;
  let encoderError: Error | null = null;
  let frameIndex = 0;
  let lastTimestampUs = -1;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encoderError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: videoCodec,
    width: evenW,
    height: evenH,
    bitrate: videoBps,
    framerate: fps,
  });

  // Reusable even-dimension staging canvas only if source canvas has odd dimensions
  let stagingCanvas: HTMLCanvasElement | null = null;
  if (canvas.width !== evenW || canvas.height !== evenH) {
    stagingCanvas = document.createElement('canvas');
    stagingCanvas.width = evenW;
    stagingCanvas.height = evenH;
  }

  const frameDurationUs = Math.round(1_000_000 / Math.max(15, fps));

  const captureFrame = (elapsedSec: number) => {
    if (aborted || encoderError || videoEncoder.state !== 'configured') return;
    // Prevent memory runaway if GPU encoder falls slightly behind
    if (videoEncoder.encodeQueueSize > 12) return;

    const rawUs = Math.max(0, Math.round(elapsedSec * 1_000_000));
    const timestampUs = rawUs <= lastTimestampUs ? lastTimestampUs + Math.round(frameDurationUs / 2) : rawUs;
    lastTimestampUs = timestampUs;

    try {
      let source: HTMLCanvasElement = canvas;
      if (stagingCanvas) {
        if (stagingCanvas.width !== evenW || stagingCanvas.height !== evenH) {
          stagingCanvas.width = evenW;
          stagingCanvas.height = evenH;
        }
        const sCtx = stagingCanvas.getContext('2d');
        if (sCtx) {
          sCtx.drawImage(canvas, 0, 0, evenW, evenH);
          source = stagingCanvas;
        }
      }
      const frame = new VideoFrame(source, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      const keyFrame = frameIndex % Math.max(15, fps * 2) === 0;
      videoEncoder.encode(frame, { keyFrame });
      frame.close();
      frameIndex += 1;
    } catch (err) {
      encoderError = err instanceof Error ? err : new Error(String(err));
    }
  };

  const finish = async (mixedAudioBuffer?: AudioBuffer | null): Promise<Blob> => {
    if (aborted) {
      throw new Error('Render MP4 dibatalkan.');
    }
    if (encoderError) {
      throw encoderError;
    }

    if (videoEncoder.state === 'configured') {
      await videoEncoder.flush();
      videoEncoder.close();
    }

    if (includeAudio && mixedAudioBuffer && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      let audioErr: Error | null = null;
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          try {
            muxer.addAudioChunk(chunk, meta);
          } catch (err) {
            audioErr = err instanceof Error ? err : new Error(String(err));
          }
        },
        error: (err) => {
          audioErr = err instanceof Error ? err : new Error(String(err));
        },
      });

      const channels = Math.min(2, Math.max(1, mixedAudioBuffer.numberOfChannels));
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        numberOfChannels: channels,
        sampleRate: mixedAudioBuffer.sampleRate,
        bitrate: 128_000,
      });

      const totalFrames = mixedAudioBuffer.length;
      const chunkFrames = 1024;
      for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
        if (aborted || audioErr) break;
        const count = Math.min(chunkFrames, totalFrames - offset);
        const planar = new Float32Array(count * channels);
        for (let ch = 0; ch < channels; ch++) {
          const channelData = mixedAudioBuffer.getChannelData(ch);
          planar.set(channelData.subarray(offset, offset + count), ch * count);
        }
        const timestampUs = Math.round((offset / mixedAudioBuffer.sampleRate) * 1_000_000);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: mixedAudioBuffer.sampleRate,
          numberOfFrames: count,
          numberOfChannels: channels,
          timestamp: timestampUs,
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }

      if (audioEncoder.state === 'configured') {
        await audioEncoder.flush();
        audioEncoder.close();
      }
      if (audioErr) throw audioErr;
    }

    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  };

  const abort = () => {
    aborted = true;
    try {
      if (videoEncoder.state !== 'closed') {
        videoEncoder.close();
      }
    } catch {
      // ignore
    }
  };

  return { captureFrame, finish, abort };
}
