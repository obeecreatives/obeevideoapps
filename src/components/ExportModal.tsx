import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Download,
  Loader2,
  CheckCircle2,
  Film,
  Sparkles,
  Volume2,
  RotateCcw,
  StopCircle,
  AlertCircle,
  Subtitles,
  FileCode2,
  Braces,
  FolderOpen,
  FolderCheck,
  Save,
  Trash2,
} from 'lucide-react';
import {
  AspectRatio,
  BgmTrack,
  BrollItem,
  CaptionItem,
  ExplainerProject,
  NarratorTrack,
  OverlayVideoTrack,
  PreviewQuality,
  ProjectThemePreset,
  ScriptItem,
  SfxType,
  VideoClip,
  VideoFilterSettings,
} from '../types/editor';
import { scheduleSfx } from '../utils/sfxSynthesizer';
import {
  buildFcpxmlContent,
  buildMarkerJsonContent,
  buildSrtContent,
  triggerTextDownload,
} from '../utils/nleExporter';
import {
  FSDirectoryHandle,
  clearSavedDirectoryHandle,
  ensureDirectoryPermission,
  isDirectoryPickerSupported,
  isSaveFilePickerSupported,
  loadSavedDirectoryHandle,
  pickExportDirectory,
  saveBlobWithFilePicker,
  writeBlobToDirectory,
} from '../utils/exportDestination';
import { computeEffectiveTimelineDuration } from '../utils/exportTimeline';
import {
  WebCodecsMp4ProbeResult,
  WebCodecsMp4Session,
  createWebCodecsMp4Session,
  probeWebCodecsMp4Support,
} from '../utils/webCodecsMp4Exporter';

export interface BrandWatermarkSettings {
  enabled: boolean;
  text: string;
  position: 'top' | 'bottom';
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectTitle?: string;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  getExportVideoElementsRef?: React.MutableRefObject<(() => HTMLVideoElement[]) | null>;
  onExportFrameRenderedRef?: React.MutableRefObject<((elapsedSec: number) => void) | null>;
  aspectRatio: AspectRatio;
  duration: number;
  currentTime?: number;
  filterSettings: VideoFilterSettings;
  projectTheme?: ProjectThemePreset;
  videoClips?: VideoClip[];
  overlayVideoTracks?: OverlayVideoTrack[];
  brolls?: BrollItem[];
  captions?: CaptionItem[];
  scripts?: ScriptItem[];
  bgmTrack?: BgmTrack | null;
  narratorTrack?: NarratorTrack | null;
  audioDucking?: boolean;
  explainerProject?: ExplainerProject | null;
  exportEndedSignal?: number;
  brandWatermark?: BrandWatermarkSettings;
  onChangeBrandWatermark?: (next: BrandWatermarkSettings) => void;
  onStartExportMode?: (quality: PreviewQuality) => void;
  onEndExportMode?: () => void;
  onSeek?: (time: number) => void;
  onSetPlaying?: (playing: boolean) => void;
}

// Persistent fallback WeakMap so a video element is NEVER double-bound to createMediaElementSource
const mediaElementBusCache = new WeakMap<
  HTMLMediaElement,
  {
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    dest: MediaStreamAudioDestinationNode;
  }
>();

function getOrCreateMediaElementAudioTrack(
  mediaEl: HTMLMediaElement
): MediaStreamTrack | null {
  try {
    let cached = mediaElementBusCache.get(mediaEl);
    if (!cached) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(mediaEl);
      const dest = ctx.createMediaStreamDestination();
      // Keep audible playback AND feed recording destination
      source.connect(ctx.destination);
      source.connect(dest);
      cached = { ctx, source, dest };
      mediaElementBusCache.set(mediaEl, cached);
    }
    if (cached.ctx.state === 'suspended') {
      cached.ctx.resume().catch(() => {});
    }
    return cached.dest.stream.getAudioTracks()[0] || null;
  } catch (err) {
    console.warn('[ExportModal] MediaElementAudioSource fallback failed:', err);
    return null;
  }
}

function getSupportedMimeCandidates(
  format: 'mp4' | 'webm',
  hasAudio = true
): Array<{ mimeType: string; ext: 'mp4' | 'webm' }> {
  if (typeof MediaRecorder === 'undefined') return [];

  // Prioritize high-compatibility 1080p H.264 + AAC profiles for Instagram Reels & TikTok
  const mp4Candidates = hasAudio
    ? [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4;codecs=avc1.4d002a,mp4a.40.2',
        'video/mp4;codecs=avc1.640028,mp4a.40.2',
        'video/mp4;codecs=avc1.42E028,mp4a.40.2',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=h264,aac',
        'video/mp4',
      ]
    : [
        'video/mp4;codecs=avc1.4d002a',
        'video/mp4;codecs=avc1.640028',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ];

  const webmCandidates = hasAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm',
      ]
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

  const list = format === 'mp4' ? mp4Candidates : webmCandidates;
  const supported: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [];
  for (const m of list) {
    try {
      if (MediaRecorder.isTypeSupported(m)) {
        supported.push({ mimeType: m, ext: format });
      }
    } catch {
      // ignore unsupported query
    }
  }
  return supported;
}

function pickSupportedMime(
  format: 'mp4' | 'webm',
  hasAudio = true
): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  return getSupportedMimeCandidates(format, hasAudio)[0] || null;
}

function waitAnimationFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function formatDurationClock(sec: number): string {
  const safe = Math.max(0, sec || 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function sanitizeFileName(raw: string): string {
  const clean = (raw || 'video')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || 'video';
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  projectTitle = 'obeemotion-project',
  canvasRef,
  videoRef,
  getExportVideoElementsRef,
  onExportFrameRenderedRef,
  aspectRatio,
  duration,
  currentTime = 0,
  filterSettings,
  projectTheme = 'viral-retention',
  videoClips = [],
  overlayVideoTracks = [],
  brolls = [],
  captions = [],
  scripts = [],
  bgmTrack = null,
  narratorTrack = null,
  audioDucking = false,
  explainerProject,
  exportEndedSignal = 0,
  brandWatermark,
  onChangeBrandWatermark,
  onStartExportMode,
  onEndExportMode,
  onSeek,
  onSetPlaying,
}) => {
  const [exportTab, setExportTab] = useState<'video' | 'nle'>('video');
  const [recentNleExport, setRecentNleExport] = useState<'srt' | 'fcpxml' | 'json' | null>(null);

  // Effective render duration ALWAYS respects Math.max(videoDuration, narratorDuration + 0.5s, ...)
  const effectiveDuration = useMemo(
    () =>
      computeEffectiveTimelineDuration({
        duration,
        videoClips,
        overlayVideoTracks,
        narratorTrack,
        explainerProject,
        captions,
        brolls,
      }),
    [duration, videoClips, overlayVideoTracks, narratorTrack, explainerProject, captions, brolls]
  );

  const sfxCues = useMemo(() => {
    const cues: Array<{ startSec: number; type: SfxType; volume: number }> = [];
    videoClips.forEach((c) => {
      if (c.sfxType && c.sfxType !== 'none') {
        cues.push({
          startSec: Math.max(0, c.startSec),
          type: c.sfxType,
          volume: c.sfxVolume ?? 0.75,
        });
      }
    });
    brolls.forEach((b) => {
      if (b.sfxType && b.sfxType !== 'none') {
        cues.push({
          startSec: Math.max(0, b.startSec),
          type: b.sfxType,
          volume: b.sfxVolume ?? 0.75,
        });
      }
    });
    return cues;
  }, [videoClips, brolls]);

  const mp4Support = useMemo(() => pickSupportedMime('mp4', true), []);
  const webmSupport = useMemo(() => pickSupportedMime('webm', true), []);
  const [webCodecsMp4, setWebCodecsMp4] = useState<WebCodecsMp4ProbeResult | null>(null);
  const canExportMp4 = Boolean(mp4Support || webCodecsMp4?.supported);
  const userPickedFormatRef = useRef<boolean>(false);

  const [resolution, setResolution] = useState<'1080p' | '720p'>('1080p');
  const [fps, setFps] = useState<30 | 60>(30);
  const [format, setFormat] = useState<'mp4' | 'webm'>(() => (mp4Support ? 'mp4' : 'webm'));
  const [usedWebmFallback, setUsedWebmFallback] = useState<boolean>(false);

  // Probe WebCodecs H.264/AAC MP4 support when native MediaRecorder MP4 is absent
  useEffect(() => {
    if (!isOpen || mp4Support) return;
    let cancelled = false;
    const dims =
      resolution === '1080p'
        ? aspectRatio === '9:16'
          ? { w: 1080, h: 1920 }
          : aspectRatio === '1:1'
          ? { w: 1080, h: 1080 }
          : aspectRatio === '4:5'
          ? { w: 1080, h: 1350 }
          : { w: 1920, h: 1080 }
        : aspectRatio === '9:16'
        ? { w: 720, h: 1280 }
        : aspectRatio === '1:1'
        ? { w: 720, h: 720 }
        : aspectRatio === '4:5'
        ? { w: 720, h: 900 }
        : { w: 1280, h: 720 };
    probeWebCodecsMp4Support(dims.w, dims.h, fps).then((res) => {
      if (cancelled) return;
      setWebCodecsMp4(res);
      if (res.supported && !userPickedFormatRef.current) {
        setFormat('mp4');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, mp4Support, resolution, aspectRatio, fps]);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [capturedAudioLabel, setCapturedAudioLabel] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [downloadExt, setDownloadExt] = useState<'mp4' | 'webm'>('mp4');
  const [downloadSizeBytes, setDownloadSizeBytes] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Destination folder & output filename state
  const dirPickerSupported = useMemo(() => isDirectoryPickerSupported(), []);
  const savePickerSupported = useMemo(() => isSaveFilePickerSupported(), []);
  const [exportDirHandle, setExportDirHandle] = useState<FSDirectoryHandle | null>(null);
  const [autoSaveToFolder, setAutoSaveToFolder] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('obee_export_autosave_folder');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [customFileBase, setCustomFileBase] = useState<string>('');
  const [isSavingToFolder, setIsSavingToFolder] = useState<boolean>(false);
  const [savedFolderPathLabel, setSavedFolderPathLabel] = useState<string | null>(null);
  const [folderNotice, setFolderNotice] = useState<string | null>(null);

  // Active recording refs for clean stop/cancel/unmount
  const recorderRef = useRef<MediaRecorder | null>(null);
  const webCodecsSessionRef = useRef<WebCodecsMp4Session | null>(null);
  const webCodecsFinalizeRef = useRef<(() => Promise<void>) | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const explainerSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bgmSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const narratorSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const intervalRef = useRef<number | null>(null);
  const isCancelledRef = useRef<boolean>(false);
  const lastEndedSignalRef = useRef<number>(exportEndedSignal);
  const exportDirHandleRef = useRef<FSDirectoryHandle | null>(null);
  exportDirHandleRef.current = exportDirHandle;
  const autoSaveToFolderRef = useRef<boolean>(autoSaveToFolder);
  autoSaveToFolderRef.current = autoSaveToFolder;
  const downloadFilenameRef = useRef<string>('obeemotion-video.mp4');

  // Load previously chosen destination folder handle from IndexedDB when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    loadSavedDirectoryHandle().then((handle) => {
      if (!cancelled && handle) {
        setExportDirHandle(handle);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleToggleAutoSaveFolder = (checked: boolean) => {
    setAutoSaveToFolder(checked);
    try {
      localStorage.setItem('obee_export_autosave_folder', checked ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  const cleanupExportResources = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (onExportFrameRenderedRef) {
      onExportFrameRenderedRef.current = null;
    }
    if (webCodecsSessionRef.current && isCancelledRef.current) {
      webCodecsSessionRef.current.abort();
      webCodecsSessionRef.current = null;
    }
    webCodecsFinalizeRef.current = null;
    if (explainerSourceRef.current) {
      try {
        explainerSourceRef.current.stop();
      } catch {
        // ignore
      }
      explainerSourceRef.current = null;
    }
    if (bgmSourceRef.current) {
      try {
        bgmSourceRef.current.stop();
      } catch {
        // ignore
      }
      bgmSourceRef.current = null;
    }
    if (narratorSourceRef.current) {
      try {
        narratorSourceRef.current.stop();
      } catch {
        // ignore
      }
      narratorSourceRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (onSetPlaying) onSetPlaying(false);
    if (onEndExportMode) onEndExportMode();
  }, [onSetPlaying, onEndExportMode, onExportFrameRenderedRef]);

  const stopActiveRecorder = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
      return;
    }
    if (webCodecsFinalizeRef.current) {
      const finalizeFn = webCodecsFinalizeRef.current;
      webCodecsFinalizeRef.current = null;
      void finalizeFn();
    }
  }, []);

  // Stop MediaRecorder / WebCodecs MP4 cleanly the exact moment VideoCanvas reaches the final frame
  useEffect(() => {
    if (exportEndedSignal !== lastEndedSignalRef.current) {
      lastEndedSignalRef.current = exportEndedSignal;
      if (
        isExporting &&
        ((recorderRef.current && recorderRef.current.state !== 'inactive') ||
          webCodecsFinalizeRef.current)
      ) {
        setExportProgress(100);
        stopActiveRecorder();
      }
    }
  }, [exportEndedSignal, isExporting, stopActiveRecorder]);

  // Keep progress smoothly synced with actual timeline timecode during export
  useEffect(() => {
    if (!isExporting || effectiveDuration <= 0) return;
    const pct = Math.min(99, Math.max(0, Math.round((currentTime / effectiveDuration) * 100)));
    setExportProgress((prev) => (pct > prev ? pct : prev));
  }, [isExporting, currentTime, effectiveDuration]);

  // Revoke object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  // Ensure resources are cleaned up if modal unmounts
  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        isCancelledRef.current = true;
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupExportResources();
    };
  }, [cleanupExportResources]);

  const finalizeExportBlob = useCallback(
    (blob: Blob, ext: 'mp4' | 'webm') => {
      const url = URL.createObjectURL(blob);
      setRenderedBlob(blob);
      setDownloadUrl(url);
      setDownloadExt(ext);
      setDownloadSizeBytes(blob.size);
      setIsExporting(false);
      setExportProgress(100);
      if (onSeek) onSeek(0);

      // Auto-save directly into the user's chosen destination folder if permission is granted
      const dir = exportDirHandleRef.current;
      if (dir && autoSaveToFolderRef.current) {
        const targetName = downloadFilenameRef.current.replace(/\.(mp4|webm)$/i, `.${ext}`);
        setIsSavingToFolder(true);
        writeBlobToDirectory(dir, targetName, blob, false)
          .then((res) => {
            if (res.ok && res.savedLabel) {
              setSavedFolderPathLabel(res.savedLabel);
              setFolderNotice(null);
            } else if (res.permissionDenied) {
              setFolderNotice(
                `Klik "Simpan ke Folder ${dir.name}" untuk menyetujui izin penyimpanan ke folder tersebut.`
              );
            } else if (res.error) {
              setFolderNotice(res.error);
            }
          })
          .finally(() => {
            setIsSavingToFolder(false);
          });
      }
    },
    [onSeek]
  );

  // IMPORTANT: Keep all hooks strictly above this early return to prevent React Error #310
  if (!isOpen) return null;

  const handleCancelExport = () => {
    isCancelledRef.current = true;
    stopActiveRecorder();
    cleanupExportResources();
    setIsExporting(false);
    setExportProgress(0);
    if (onSeek) onSeek(0);
  };

  const handleCloseModal = () => {
    if (isExporting) {
      handleCancelExport();
    }
    onClose();
  };

  const handleResetToConfigure = () => {
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }
    setRenderedBlob(null);
    setDownloadSizeBytes(0);
    setExportProgress(0);
    setErrorMessage(null);
    setSavedFolderPathLabel(null);
    setFolderNotice(null);
  };

  const handleChooseExportFolder = async () => {
    setFolderNotice(null);
    const result = await pickExportDirectory();
    if (result.cancelled) return;
    if (result.handle) {
      setExportDirHandle(result.handle);
      setSavedFolderPathLabel(null);
      setFolderNotice(null);
    } else if (result.error) {
      setFolderNotice(result.error);
    }
  };

  const handleClearExportFolder = async () => {
    await clearSavedDirectoryHandle();
    setExportDirHandle(null);
    setSavedFolderPathLabel(null);
    setFolderNotice(null);
  };

  const triggerDirectBrowserDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleStartExport = async () => {
    if (isExporting) return;
    const canvas = canvasRef.current;
    const masterVideo = videoRef.current;

    if (!canvas) {
      setErrorMessage('Canvas pemutar belum siap untuk dirender.');
      return;
    }

    // Stop any active preview audition audio immediately so ONLY 1 audio graph exists during export
    window.dispatchEvent(new CustomEvent('obeemotion:stop-audition'));

    const preferWebCodecsMp4 = Boolean(
      format === 'mp4' && !mp4Support && webCodecsMp4?.supported && webCodecsMp4.videoCodec
    );

    if (!preferWebCodecsMp4 && !mp4Support && !webmSupport) {
      setErrorMessage(
        'Browser ini belum mendukung perekaman video (MediaRecorder/WebCodecs). Gunakan Chrome, Edge, atau Safari versi terbaru.'
      );
      return;
    }

    // Request write permission on the chosen destination folder while inside the click gesture
    if (exportDirHandle && autoSaveToFolder) {
      const granted = await ensureDirectoryPermission(exportDirHandle, true);
      if (!granted) {
        setFolderNotice(
          `Izin tulis ke folder "${exportDirHandle.name}" belum aktif. Kamu tetap bisa menyimpan manual setelah render selesai.`
        );
      } else {
        setFolderNotice(null);
      }
    }

    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }
    setRenderedBlob(null);
    setSavedFolderPathLabel(null);
    setUsedWebmFallback(false);

    isCancelledRef.current = false;
    setErrorMessage(null);
    setIsExporting(true);
    setExportProgress(0);
    setDownloadSizeBytes(0);
    setCapturedAudioLabel('Menyiapkan video & audio...');

    try {
      // 1. Switch canvas to true export resolution (1080p or 720p) & silence all preview <audio> elements
      if (onStartExportMode) {
        onStartExportMode(resolution === '1080p' ? 'high' : 'normal');
      }
      if (onSetPlaying) onSetPlaying(false);
      if (onSeek) onSeek(0);

      // Give React + VideoCanvas 3 frames to resize canvas, silence preview audio, and repaint frame 0
      await waitAnimationFrames(3);

      const totalSec = Math.max(1, effectiveDuration || 15);
      const isSoloExplainerWithAudio = Boolean(
        explainerProject?.active && explainerProject.audioUrl
      );

      const videoBps =
        resolution === '1080p'
          ? fps === 60
            ? 12_000_000
            : 8_500_000
          : fps === 60
          ? 6_000_000
          : 4_500_000;

      // PATH A: WebCodecs H.264/AAC MP4 (used when user wants MP4 and MediaRecorder doesn't support MP4 natively)
      if (preferWebCodecsMp4 && webCodecsMp4?.videoCodec && onExportFrameRenderedRef) {
        setDownloadExt('mp4');
        setCapturedAudioLabel('Merender MP4 (H.264/AAC) via WebCodecs...');

        // Mix Narrator + BGM + Explainer + SFX deterministically via OfflineAudioContext (zero double playback!)
        const sampleRate = 48000;
        const offlineLength = Math.max(sampleRate, Math.ceil((totalSec + 0.2) * sampleRate));
        let mixedOfflineAudio: AudioBuffer | null = null;
        let hasAnyAudio = false;

        if (webCodecsMp4.audioSupported && typeof OfflineAudioContext !== 'undefined') {
          try {
            const offlineCtx = new OfflineAudioContext(2, offlineLength, sampleRate);
            let narStart = 0;
            let narDur = 0;
            let narReady = false;

            if (explainerProject?.active && explainerProject.audioUrl) {
              const resp = await fetch(explainerProject.audioUrl);
              const decoded = await offlineCtx.decodeAudioData(await resp.arrayBuffer());
              const src = offlineCtx.createBufferSource();
              src.buffer = decoded;
              src.connect(offlineCtx.destination);
              src.start(0);
              hasAnyAudio = true;
            } else if (
              narratorTrack?.url &&
              !narratorTrack.muted &&
              narratorTrack.volume > 0
            ) {
              const resp = await fetch(narratorTrack.url);
              const decoded = await offlineCtx.decodeAudioData(await resp.arrayBuffer());
              const src = offlineCtx.createBufferSource();
              src.buffer = decoded;
              const gain = offlineCtx.createGain();
              gain.gain.value = Math.max(0, Math.min(1.5, narratorTrack.volume));
              src.connect(gain);
              gain.connect(offlineCtx.destination);
              narStart = Math.max(0, narratorTrack.startSec || 0);
              narDur = decoded.duration || narratorTrack.duration || 0;
              src.start(narStart);
              narReady = true;
              hasAnyAudio = true;
            }

            if (bgmTrack?.url && !bgmTrack.muted && bgmTrack.volume > 0) {
              const resp = await fetch(bgmTrack.url);
              const decodedBgm = await offlineCtx.decodeAudioData(await resp.arrayBuffer());
              const src = offlineCtx.createBufferSource();
              src.buffer = decodedBgm;
              src.loop = Boolean(bgmTrack.loop);
              const bgmGain = offlineCtx.createGain();
              const baseVol = Math.max(0, Math.min(1, bgmTrack.volume * (audioDucking ? 0.35 : 1.0)));
              bgmGain.gain.value = baseVol;
              if (narReady && narDur > 0) {
                const ducked = Math.max(0, Math.min(1, bgmTrack.volume * Math.min(audioDucking ? 0.35 : 1.0, 0.316)));
                bgmGain.gain.setValueAtTime(narStart <= 0.02 ? ducked : baseVol, 0);
                if (narStart > 0.02) {
                  bgmGain.gain.setValueAtTime(baseVol, Math.max(0, narStart - 0.06));
                  bgmGain.gain.linearRampToValueAtTime(ducked, narStart + 0.04);
                }
                bgmGain.gain.setValueAtTime(ducked, narStart + narDur);
                bgmGain.gain.linearRampToValueAtTime(baseVol, narStart + narDur + 0.12);
              }
              src.connect(bgmGain);
              bgmGain.connect(offlineCtx.destination);
              src.start(0);
              hasAnyAudio = true;
            }

            if (sfxCues.length > 0) {
              sfxCues.forEach((cue) => {
                scheduleSfx(offlineCtx as unknown as AudioContext, offlineCtx.destination, cue.type, Math.max(0.015, cue.startSec), cue.volume);
              });
              hasAnyAudio = true;
            }

            if (hasAnyAudio) {
              mixedOfflineAudio = await offlineCtx.startRendering();
            }
          } catch (offErr) {
            console.warn('[ExportModal] Offline audio mix for WebCodecs MP4 skipped:', offErr);
            mixedOfflineAudio = null;
          }
        }

        let session: WebCodecsMp4Session | null = null;
        try {
          session = createWebCodecsMp4Session({
            canvas,
            width: canvas.width,
            height: canvas.height,
            fps,
            videoBps,
            videoCodec: webCodecsMp4.videoCodec,
            includeAudio: Boolean(mixedOfflineAudio),
            audioSampleRate: mixedOfflineAudio?.sampleRate || sampleRate,
            audioChannels: Math.min(2, Math.max(1, mixedOfflineAudio?.numberOfChannels || 2)),
          });
        } catch (wcInitErr) {
          console.warn(
            '[ExportModal] WebCodecs MP4 init failed, falling back to MediaRecorder:',
            wcInitErr
          );
          session = null;
        }

        if (session) {
          const activeSession = session;
          webCodecsSessionRef.current = activeSession;

          let finalized = false;
          const doFinalize = async () => {
            if (finalized) return;
            finalized = true;
            if (onExportFrameRenderedRef) onExportFrameRenderedRef.current = null;
            if (intervalRef.current !== null) {
              window.clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            if (isCancelledRef.current) {
              activeSession.abort();
              webCodecsSessionRef.current = null;
              cleanupExportResources();
              setIsExporting(false);
              setExportProgress(0);
              return;
            }
            try {
              setCapturedAudioLabel('Menyelesaikan kemasan MP4 (H.264/AAC)...');
              const mp4Blob = await activeSession.finish(mixedOfflineAudio);
              webCodecsSessionRef.current = null;
              cleanupExportResources();
              finalizeExportBlob(mp4Blob, 'mp4');
            } catch (finErr) {
              console.error('[ExportModal] WebCodecs MP4 finalize error:', finErr);
              webCodecsSessionRef.current = null;
              cleanupExportResources();
              setIsExporting(false);
              setErrorMessage(
                'Gagal mengemas MP4 via WebCodecs. Coba pilih format WebM atau resolusi 720p.'
              );
            }
          };

          webCodecsFinalizeRef.current = doFinalize;
          onExportFrameRenderedRef.current = (elapsedSec: number) => {
            activeSession.captureFrame(elapsedSec);
          };

          if (onSeek) onSeek(0);
          await waitAnimationFrames(2);
          activeSession.captureFrame(0);
          if (onSetPlaying) onSetPlaying(true);

          const startMs = performance.now();
          intervalRef.current = window.setInterval(() => {
            const elapsedSec = (performance.now() - startMs) / 1000;
            const estProgress = Math.min(99, Math.round((elapsedSec / totalSec) * 100));
            setExportProgress((prev) => (estProgress > prev ? estProgress : prev));
            if (elapsedSec >= totalSec + 0.5) {
              void doFinalize();
            }
          }, 200);
          return;
        }
      }

      // PATH B: Native MediaRecorder (prioritizes MP4 H.264/AAC, falls back to WebM only when unsupported)
      const videoElements =
        getExportVideoElementsRef?.current?.() ||
        (masterVideo ? [masterVideo] : []);

      // Reset master video to 0 (keep muted if narrator replaces audio or V1 clips are muted)
      const allV1Muted =
        videoClips.length > 0 && videoClips.every((c) => Boolean(c.muted) || (c.volume ?? 1) <= 0);
      if (masterVideo && !isSoloExplainerWithAudio) {
        masterVideo.muted = allV1Muted;
        try {
          masterVideo.currentTime = 0;
        } catch {
          // ignore
        }
      }

      // Build single unified Web Audio mixer for export (NEVER routes to ctx.destination to avoid double audio!)
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const exportAudioCtx = new AudioCtx();
      audioCtxRef.current = exportAudioCtx;
      if (exportAudioCtx.state === 'suspended') {
        await exportAudioCtx.resume().catch(() => {});
      }
      const audioDest = exportAudioCtx.createMediaStreamDestination();
      const extraDirectAudioTracks: MediaStreamTrack[] = [];
      let audioSourcesConnected = 0;

      // Helper to connect a <video>'s audio track into audioDest (via captureStream or fallback WeakMap bus)
      const attachVideoAudio = async (v: HTMLVideoElement): Promise<boolean> => {
        try {
          v.muted = false;
          const capFn =
            (v as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
              .captureStream ||
            (v as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;

          if (typeof capFn === 'function') {
            let stream = capFn.call(v);
            if (stream.getAudioTracks().length === 0) {
              await v.play().catch(() => {});
              await new Promise((r) => setTimeout(r, 80));
              stream = capFn.call(v);
              v.pause();
              try {
                v.currentTime = 0;
              } catch {
                // ignore
              }
            }
            const aTracks = stream.getAudioTracks();
            if (aTracks.length > 0) {
              const src = exportAudioCtx.createMediaStreamSource(new MediaStream(aTracks));
              src.connect(audioDest);
              return true;
            }
          }

          if (v === masterVideo) {
            const fallbackTrack = getOrCreateMediaElementAudioTrack(v);
            if (fallbackTrack) {
              extraDirectAudioTracks.push(fallbackTrack);
              return true;
            }
          }
        } catch (err) {
          console.warn('[ExportModal] Could not capture video audio track:', err);
        }
        return false;
      };

      // Attach audio from original video footage & unmuted V2+ overlay tracks (skip if solo AI Explainer)
      const hasUnmutedOverlayAudio = overlayVideoTracks.some(
        (tr) => tr.visible && !tr.muted && (tr.clips || []).some((c) => !c.muted && (c.volume ?? 1) > 0)
      );
      if (!isSoloExplainerWithAudio && (!allV1Muted || hasUnmutedOverlayAudio)) {
        for (const vidEl of videoElements) {
          if (allV1Muted && vidEl === masterVideo) continue;
          const hasSrc = Boolean(vidEl.getAttribute('src')?.trim() || vidEl.currentSrc);
          if (!hasSrc) continue;
          const attached = await attachVideoAudio(vidEl);
          if (attached) audioSourcesConnected += 1;
        }
      }

      // Attach AI Explainer voiceover WAV if active
      let explainerBufferSource: AudioBufferSourceNode | null = null;
      if (explainerProject?.active && explainerProject.audioUrl) {
        try {
          const resp = await fetch(explainerProject.audioUrl);
          const arrayBuf = await resp.arrayBuffer();
          const decoded = await exportAudioCtx.decodeAudioData(arrayBuf);
          explainerBufferSource = exportAudioCtx.createBufferSource();
          explainerBufferSource.buffer = decoded;
          explainerBufferSource.connect(audioDest);
          explainerSourceRef.current = explainerBufferSource;
          audioSourcesConnected += 1;
        } catch (audioErr) {
          console.warn('[ExportModal] Could not mux explainer audio into export:', audioErr);
        }
      }

      // Attach SINGLE Timeline Caption Narrator AI Audio Track (0 - 150% gain, strictly 1 source!)
      let narratorBufferSource: AudioBufferSourceNode | null = null;
      let narratorAttached = false;
      let narratorStartOffset = 0;
      let narratorDecodedDur = 0;
      if (
        !isSoloExplainerWithAudio &&
        narratorTrack?.url &&
        !narratorTrack.muted &&
        narratorTrack.volume > 0
      ) {
        try {
          const resp = await fetch(narratorTrack.url);
          const arrayBuf = await resp.arrayBuffer();
          const decodedNarrator = await exportAudioCtx.decodeAudioData(arrayBuf);
          narratorBufferSource = exportAudioCtx.createBufferSource();
          narratorBufferSource.buffer = decodedNarrator;

          const narratorGain = exportAudioCtx.createGain();
          narratorGain.gain.value = Math.max(0, Math.min(1.5, narratorTrack.volume));

          narratorBufferSource.connect(narratorGain);
          narratorGain.connect(audioDest);
          narratorSourceRef.current = narratorBufferSource;
          narratorStartOffset = Math.max(0, narratorTrack.startSec || 0);
          narratorDecodedDur = decodedNarrator.duration || narratorTrack.duration || 0;
          audioSourcesConnected += 1;
          narratorAttached = true;
        } catch (narErr) {
          console.warn('[ExportModal] Could not mux timeline narrator audio into export:', narErr);
        }
      }

      // Attach Real BGM Audio Track if loaded & audible
      let bgmBufferSource: AudioBufferSourceNode | null = null;
      let bgmGainNode: GainNode | null = null;
      let bgmBaseVol = 0;
      let bgmAttached = false;
      if (bgmTrack?.url && !bgmTrack.muted && bgmTrack.volume > 0) {
        try {
          const resp = await fetch(bgmTrack.url);
          const arrayBuf = await resp.arrayBuffer();
          const decodedBgm = await exportAudioCtx.decodeAudioData(arrayBuf);
          bgmBufferSource = exportAudioCtx.createBufferSource();
          bgmBufferSource.buffer = decodedBgm;
          bgmBufferSource.loop = Boolean(bgmTrack.loop);

          const bgmGain = exportAudioCtx.createGain();
          bgmBaseVol = Math.max(
            0,
            Math.min(1, bgmTrack.volume * (audioDucking ? 0.35 : 1.0))
          );
          bgmGain.gain.value = bgmBaseVol;
          bgmGainNode = bgmGain;

          bgmBufferSource.connect(bgmGain);
          bgmGain.connect(audioDest);
          bgmSourceRef.current = bgmBufferSource;
          audioSourcesConnected += 1;
          bgmAttached = true;
        } catch (bgmErr) {
          console.warn('[ExportModal] Could not mux BGM audio into export:', bgmErr);
        }
      }

      const hasSfxCues = sfxCues.length > 0;
      if (hasSfxCues) {
        audioSourcesConnected += 1;
      }

      if (extraDirectAudioTracks.length > 0 && (bgmAttached || narratorAttached || hasSfxCues)) {
        try {
          const fallbackSrc = exportAudioCtx.createMediaStreamSource(
            new MediaStream(extraDirectAudioTracks)
          );
          fallbackSrc.connect(audioDest);
          extraDirectAudioTracks.length = 0;
        } catch {
          // keep fallback tracks as-is
        }
      }

      if (audioSourcesConnected > 0) {
        const sfxSuffix = hasSfxCues ? ` + ${sfxCues.length} SFX Transisi` : '';
        if (isSoloExplainerWithAudio) {
          setCapturedAudioLabel(
            (bgmAttached ? 'Narator AI + Musik BGM' : 'Audio Narator AI') + sfxSuffix
          );
        } else if (narratorAttached && bgmAttached) {
          setCapturedAudioLabel(`Narator AI + BGM (-10 dB Ducking)${sfxSuffix} ikut direkam`);
        } else if (narratorAttached) {
          setCapturedAudioLabel(`Narator AI${sfxSuffix} ikut direkam`);
        } else if (bgmAttached) {
          setCapturedAudioLabel(`Audio video + BGM${sfxSuffix} ikut direkam`);
        } else if (hasSfxCues && audioSourcesConnected === 1) {
          setCapturedAudioLabel(`${sfxCues.length} SFX Transisi ikut direkam`);
        } else {
          setCapturedAudioLabel(`Audio asli video${sfxSuffix} ikut direkam`);
        }
      } else {
        setCapturedAudioLabel('Video saja (tanpa track audio)');
      }

      // Re-seek cleanly to 0 right before recorder starts
      if (onSeek) onSeek(0);
      if (masterVideo && !isSoloExplainerWithAudio) {
        try {
          masterVideo.currentTime = 0;
        } catch {
          // ignore
        }
      }
      await waitAnimationFrames(2);

      // 3. Combine full-resolution Canvas video stream + mixed audio track(s)
      const canvasStream = canvas.captureStream(fps);
      const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const mixedAudioTracks = audioDest.stream.getAudioTracks();
      const hasRecordedAudioTrack =
        (audioSourcesConnected > 0 && mixedAudioTracks.length > 0 && extraDirectAudioTracks.length === 0) ||
        extraDirectAudioTracks.length > 0;

      if (audioSourcesConnected > 0 && mixedAudioTracks.length > 0 && extraDirectAudioTracks.length === 0) {
        mixedAudioTracks.forEach((t) => combinedTracks.push(t));
      } else if (extraDirectAudioTracks.length > 0) {
        extraDirectAudioTracks.forEach((t) => combinedTracks.push(t));
      }

      const combinedStream = new MediaStream(combinedTracks);

      // 4. Pick best supported MIME prioritizing MP4 (H.264/AAC) across all compatible profiles before ever falling back to WebM
      const primaryCandidates = getSupportedMimeCandidates(format, hasRecordedAudioTrack);
      const fallbackCandidates = getSupportedMimeCandidates(
        format === 'mp4' ? 'webm' : 'mp4',
        hasRecordedAudioTrack
      );
      const orderedCandidates = [...primaryCandidates, ...fallbackCandidates];

      let recorder: MediaRecorder | null = null;
      let chosen: { mimeType: string; ext: 'mp4' | 'webm' } | null = null;

      for (const candidate of orderedCandidates) {
        try {
          const opts: MediaRecorderOptions = {
            mimeType: candidate.mimeType,
            videoBitsPerSecond: videoBps,
          };
          if (hasRecordedAudioTrack) {
            opts.audioBitsPerSecond = 128_000;
          }
          recorder = new MediaRecorder(combinedStream, opts);
          chosen = candidate;
          break;
        } catch {
          // Retry without explicit bitrate options (helps strict Android hardware encoders)
          try {
            recorder = new MediaRecorder(combinedStream, { mimeType: candidate.mimeType });
            chosen = candidate;
            break;
          } catch {
            // try next codec profile candidate
          }
        }
      }

      if (!recorder || !chosen) {
        try {
          recorder = new MediaRecorder(combinedStream);
          const inferredMime = recorder.mimeType || 'video/webm';
          chosen = {
            mimeType: inferredMime,
            ext: inferredMime.includes('mp4') ? 'mp4' : 'webm',
          };
        } catch {
          throw new Error('MediaRecorder failed to initialize for all supported MIME types.');
        }
      }

      setDownloadExt(chosen.ext);
      if (format === 'mp4' && chosen.ext === 'webm') {
        setUsedWebmFallback(true);
      }

      recorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onerror = () => {
        cleanupExportResources();
        setIsExporting(false);
        setErrorMessage('Terjadi kesalahan saat merekam stream video. Coba turunkan ke 720p atau WebM.');
      };

      const finalChosen = chosen;
      recorder.onstop = () => {
        recorderRef.current = null;
        cleanupExportResources();
        if (isCancelledRef.current) {
          setIsExporting(false);
          setExportProgress(0);
          return;
        }
        const blob = new Blob(chunks, { type: finalChosen.mimeType });
        if (blob.size === 0) {
          setIsExporting(false);
          setErrorMessage(
            'Hasil rekaman video kosong (0 KB). Coba turunkan resolusi ke 720p atau pilih format WebM.'
          );
          return;
        }
        finalizeExportBlob(blob, finalChosen.ext);
      };

      // Compute true render stop duration including actual decoded narrator duration + 0.5s tail
      const trueRenderTotalSec = Math.max(
        totalSec,
        narratorAttached && narratorDecodedDur > 0
          ? Number((narratorStartOffset + narratorDecodedDur + 0.5).toFixed(2))
          : 0
      );

      // Start recording in steady 250ms chunks + launch synchronized playback & SINGLE audio graph
      recorder.start(250);
      const exportAudioStart = exportAudioCtx.currentTime;
      if (sfxCues.length > 0) {
        sfxCues.forEach((cue) => {
          scheduleSfx(
            exportAudioCtx,
            audioDest,
            cue.type,
            exportAudioStart + Math.max(0.015, cue.startSec),
            cue.volume
          );
        });
      }
      if (explainerBufferSource) {
        explainerBufferSource.start(exportAudioStart);
      }
      if (narratorBufferSource) {
        narratorBufferSource.start(exportAudioStart + narratorStartOffset);
      }
      if (bgmBufferSource) {
        if (bgmGainNode && bgmTrack && narratorAttached && narratorDecodedDur > 0) {
          const duckedVol = Math.max(
            0,
            Math.min(1, bgmTrack.volume * Math.min(audioDucking ? 0.35 : 1.0, 0.316))
          );
          const duckStart = exportAudioStart + narratorStartOffset;
          const duckEnd = duckStart + narratorDecodedDur;
          bgmGainNode.gain.setValueAtTime(
            narratorStartOffset <= 0.02 ? duckedVol : bgmBaseVol,
            exportAudioStart
          );
          if (narratorStartOffset > 0.02) {
            bgmGainNode.gain.setValueAtTime(bgmBaseVol, Math.max(exportAudioStart, duckStart - 0.06));
            bgmGainNode.gain.linearRampToValueAtTime(duckedVol, duckStart + 0.04);
          }
          bgmGainNode.gain.setValueAtTime(duckedVol, duckEnd);
          bgmGainNode.gain.linearRampToValueAtTime(bgmBaseVol, duckEnd + 0.12);
        }
        bgmBufferSource.start(exportAudioStart);
      }
      if (onSetPlaying) onSetPlaying(true);

      // Safety fallback timeout synced to trueRenderTotalSec (never cuts off narrator mid-sentence!)
      const startMs = performance.now();
      intervalRef.current = window.setInterval(() => {
        const elapsedSec = (performance.now() - startMs) / 1000;
        const estProgress = Math.min(99, Math.round((elapsedSec / trueRenderTotalSec) * 100));
        setExportProgress((prev) => (estProgress > prev ? estProgress : prev));

        if (elapsedSec >= trueRenderTotalSec + 0.5) {
          if (intervalRef.current !== null) {
            window.clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          stopActiveRecorder();
        }
      }, 200);
    } catch (err) {
      console.error('[ExportModal] Export failed:', err);
      cleanupExportResources();
      setIsExporting(false);
      setErrorMessage('Gagal memulai render video di browser. Pastikan video sudah selesai dimuat lalu coba lagi.');
    }
  };

  const outputPixelLabel = (() => {
    if (resolution === '1080p') {
      switch (aspectRatio) {
        case '9:16':
          return '1080 × 1920';
        case '1:1':
          return '1080 × 1080';
        case '4:5':
          return '1080 × 1350';
        default:
          return '1920 × 1080';
      }
    }
    switch (aspectRatio) {
      case '9:16':
        return '720 × 1280';
      case '1:1':
        return '720 × 720';
      case '4:5':
        return '720 × 900';
      default:
        return '1280 × 720';
    }
  })();

  const slugBase = `obeemotion-${sanitizeFileName(projectTitle)}`;
  const activeExt = downloadUrl ? downloadExt : format;
  const effectiveFileBase =
    customFileBase
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
      .replace(/\.(mp4|webm)$/i, '') || `${slugBase}-${resolution}`;
  const downloadFilename = `${effectiveFileBase}.${activeExt}`;
  downloadFilenameRef.current = downloadFilename;

  const handleSaveToSelectedFolder = async () => {
    if (!renderedBlob) return;
    let targetDir = exportDirHandle;
    if (!targetDir) {
      const picked = await pickExportDirectory();
      if (picked.cancelled) return;
      if (!picked.handle) {
        if (picked.error) setFolderNotice(picked.error);
        if (picked.iframeBlocked && downloadUrl) {
          triggerDirectBrowserDownload(downloadUrl, downloadFilename);
        }
        return;
      }
      targetDir = picked.handle;
      setExportDirHandle(targetDir);
    }

    setIsSavingToFolder(true);
    setFolderNotice(null);
    const res = await writeBlobToDirectory(targetDir, downloadFilename, renderedBlob, true);
    setIsSavingToFolder(false);

    if (res.ok && res.savedLabel) {
      setSavedFolderPathLabel(res.savedLabel);
      setFolderNotice(null);
    } else if (res.error) {
      setFolderNotice(res.error);
    }
  };

  const handleSaveAsPicker = async () => {
    if (!renderedBlob) return;
    setIsSavingToFolder(true);
    setFolderNotice(null);
    const res = await saveBlobWithFilePicker(renderedBlob, downloadFilename, downloadExt);
    setIsSavingToFolder(false);

    if (res.ok && res.fileName) {
      setSavedFolderPathLabel(res.fileName);
      setFolderNotice(null);
      return;
    }
    if (res.cancelled) return;
    if (res.error) {
      setFolderNotice(res.error);
    }
    if (downloadUrl) {
      triggerDirectBrowserDownload(downloadUrl, downloadFilename);
    }
  };

  const flashNleDownloaded = (kind: 'srt' | 'fcpxml' | 'json') => {
    setRecentNleExport(kind);
    window.setTimeout(() => {
      setRecentNleExport((prev) => (prev === kind ? null : prev));
    }, 2200);
  };

  const saveOrDownloadText = async (
    filename: string,
    content: string,
    mime: string,
    kind: 'srt' | 'fcpxml' | 'json'
  ) => {
    if (exportDirHandle) {
      const blob = new Blob([content], { type: mime });
      const res = await writeBlobToDirectory(exportDirHandle, filename, blob, true);
      if (res.ok && res.savedLabel) {
        setSavedFolderPathLabel(res.savedLabel);
        setFolderNotice(null);
        flashNleDownloaded(kind);
        return;
      }
    }
    triggerTextDownload(filename, content, mime);
    flashNleDownloaded(kind);
  };

  const handleDownloadSrt = () => {
    const srt = buildSrtContent(captions);
    if (!srt.trim()) return;
    void saveOrDownloadText(`${slugBase}.srt`, srt, 'application/x-subrip;charset=utf-8', 'srt');
  };

  const handleDownloadFcpxml = () => {
    const xml = buildFcpxmlContent({
      projectTitle,
      aspectRatio,
      duration,
      projectTheme,
      videoClips,
      brolls,
      captions,
      scripts,
    });
    void saveOrDownloadText(`${slugBase}.fcpxml`, xml, 'application/xml;charset=utf-8', 'fcpxml');
  };

  const handleDownloadMarkerJson = () => {
    const json = buildMarkerJsonContent({
      projectTitle,
      aspectRatio,
      duration,
      projectTheme,
      videoClips,
      brolls,
      captions,
      scripts,
    });
    void saveOrDownloadText(
      `${slugBase}-timeline.json`,
      json,
      'application/json;charset=utf-8',
      'json'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl relative text-zinc-100 space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-zinc-100">Ekspor Video & Project NLE</h3>
              <p className="text-xs text-zinc-400">
                Render video HD siap unggah atau ekspor `.srt` & `.fcpxml` ke editor NLE
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs (hidden while actively recording video) */}
        {!isExporting && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-950 border border-zinc-800 text-xs">
            <button
              type="button"
              onClick={() => setExportTab('video')}
              className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                exportTab === 'video'
                  ? 'bg-cyan-400 text-black'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Render Video (MP4/WebM)</span>
            </button>
            <button
              type="button"
              onClick={() => setExportTab('nle')}
              className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                exportTab === 'nle'
                  ? 'bg-cyan-400 text-black'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Subtitle & NLE (.SRT/.XML)</span>
            </button>
          </div>
        )}

        {/* Error message banner */}
        {errorMessage && exportTab === 'video' && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2 justify-between">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-rose-200 ml-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* NLE & Subtitle Export Tab */}
        {exportTab === 'nle' && !isExporting && (
          <div className="space-y-3.5 text-xs">
            {/* Destination folder status bar for NLE exports */}
            {dirPickerSupported && (
              <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {exportDirHandle ? (
                    <FolderCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <FolderOpen className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                  <span className="truncate text-[11px] text-zinc-300">
                    {exportDirHandle ? (
                      <>
                        Folder: <strong className="text-emerald-300">{exportDirHandle.name}</strong>
                      </>
                    ) : (
                      'Folder Downloads (Default Browser)'
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleChooseExportFolder}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[10px] font-semibold cursor-pointer transition-colors"
                  >
                    {exportDirHandle ? 'Ganti' : 'Pilih Folder'}
                  </button>
                  {exportDirHandle && (
                    <button
                      type="button"
                      onClick={handleClearExportFolder}
                      className="p-1 rounded-lg bg-zinc-900 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 border border-zinc-800 cursor-pointer transition-colors"
                      title="Kembali ke folder Downloads default"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Timeline Inventory Summary */}
            <div className="p-3 bg-zinc-950 rounded-xl border border-zinc-800 grid grid-cols-4 gap-2 text-center">
              <div>
                <span className="text-[10px] text-zinc-500 block">Video V1</span>
                <span className="font-mono font-bold text-cyan-400">{videoClips.length}</span>
              </div>
              <div>
                <span className="text-[10px] text-zinc-500 block">B-Roll</span>
                <span className="font-mono font-bold text-amber-400">{brolls.length}</span>
              </div>
              <div>
                <span className="text-[10px] text-zinc-500 block">Subtitle</span>
                <span className="font-mono font-bold text-emerald-400">{captions.length}</span>
              </div>
              <div>
                <span className="text-[10px] text-zinc-500 block">Script</span>
                <span className="font-mono font-bold text-purple-400">{scripts.length}</span>
              </div>
            </div>

            {/* Option 1: SRT Subtitle */}
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
                  <Subtitles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-zinc-100">File Subtitle (.srt)</div>
                  <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                    Langsung impor ke CapCut, Premiere Pro, DaVinci Resolve, atau YouTube Studio.
                  </p>
                  {captions.length === 0 && (
                    <span className="text-[10px] text-amber-400 block mt-1">
                      Belum ada subtitle aktif di timeline.
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={captions.length === 0}
                onClick={handleDownloadSrt}
                className="px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {recentNleExport === 'srt' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terunduh</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>.SRT</span>
                  </>
                )}
              </button>
            </div>

            {/* Option 2: FCPXML 1.9 Timeline */}
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
                  <FileCode2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-zinc-100">Project Timeline (.fcpxml)</div>
                  <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                    FCPXML 1.9 untuk DaVinci Resolve, Final Cut Pro & Premiere Pro (potongan V1, marker B-Roll/Script, transisi & subtitle).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadFcpxml}
                className="px-3 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                {recentNleExport === 'fcpxml' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terunduh</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>.FCPXML</span>
                  </>
                )}
              </button>
            </div>

            {/* Option 3: Marker & Timeline JSON Fallback */}
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 shrink-0">
                  <Braces className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-zinc-100">Marker & Segmen (.json)</div>
                  <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                    Daftar timecode rapi (V1, transisi/SFX, B-Roll, script & subtitle) sebagai panduan referensi CapCut atau automasi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadMarkerJson}
                className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                {recentNleExport === 'json' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Terunduh</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>.JSON</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        )}

        {/* Export Configuration */}
        {exportTab === 'video' && !downloadUrl && !isExporting && (
          <div className="space-y-4 text-xs">
            {/* Resolution Selector */}
            <div>
              <label className="font-semibold text-zinc-300 block mb-2">
                Resolusi Output <span className="text-zinc-500 font-normal">(otomatis naik dari Draft saat render)</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setResolution('1080p')}
                  className={`p-3 rounded-xl border flex flex-col items-start gap-1 transition-all cursor-pointer ${
                    resolution === '1080p'
                      ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="font-bold text-sm">1080p Full HD</span>
                  <span className="text-[10px] text-zinc-400">
                    Tajam maksimal untuk TikTok, Reels & YouTube
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setResolution('720p')}
                  className={`p-3 rounded-xl border flex flex-col items-start gap-1 transition-all cursor-pointer ${
                    resolution === '720p'
                      ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="font-bold text-sm">720p HD Ringan</span>
                  <span className="text-[10px] text-zinc-400">
                    Render lebih ringan & ukuran file lebih hemat
                  </span>
                </button>
              </div>
            </div>

            {/* Format & Framerate Selectors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-zinc-300 block mb-1.5">
                  Format File{' '}
                  {canExportMp4 && (
                    <span className="text-[10px] font-normal text-emerald-400">(Reels/TikTok)</span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!canExportMp4}
                    onClick={() => {
                      userPickedFormatRef.current = true;
                      setFormat('mp4');
                    }}
                    className={`py-2 px-2.5 rounded-lg border font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      format === 'mp4'
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                    title={
                      canExportMp4
                        ? 'MP4 H.264/AAC — Direkomendasikan untuk Instagram Reels, TikTok, WhatsApp & iPhone'
                        : 'Browser ini belum mendukung rekaman MP4 H.264 langsung'
                    }
                  >
                    MP4
                  </button>
                  <button
                    type="button"
                    disabled={!webmSupport}
                    onClick={() => {
                      userPickedFormatRef.current = true;
                      setFormat('webm');
                    }}
                    className={`py-2 px-2.5 rounded-lg border font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      format === 'webm'
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    WebM
                  </button>
                </div>
              </div>

              <div>
                <label className="font-semibold text-zinc-300 block mb-1.5">Framerate</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFps(30)}
                    className={`py-2 px-2.5 rounded-lg border font-semibold transition-all cursor-pointer ${
                      fps === 30
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    30 FPS
                  </button>
                  <button
                    type="button"
                    onClick={() => setFps(60)}
                    className={`py-2 px-2.5 rounded-lg border font-semibold transition-all cursor-pointer ${
                      fps === 60
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    60 FPS
                  </button>
                </div>
              </div>
            </div>

            {!canExportMp4 && (
              <p className="text-[10.5px] text-amber-300/95 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 leading-snug">
                Browser ini belum mendukung rekaman MP4 H.264/AAC langsung, sehingga ekspor otomatis menggunakan WebM. Untuk hasil <strong>.MP4</strong> langsung siap unggah ke Instagram Reels/TikTok, gunakan Chrome, Edge, atau Safari versi terbaru.
              </p>
            )}

            {/* Optional Brand Watermark (Safe-Zone 9:16) */}
            {brandWatermark && onChangeBrandWatermark && (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={brandWatermark.enabled}
                      onChange={(e) =>
                        onChangeBrandWatermark({
                          ...brandWatermark,
                          enabled: e.target.checked,
                        })
                      }
                      className="accent-cyan-400 rounded cursor-pointer"
                    />
                    <span>Watermark Brand (Area Aman 9:16)</span>
                  </label>
                  {brandWatermark.enabled && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeBrandWatermark({ ...brandWatermark, position: 'top' })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          brandWatermark.position === 'top'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                        }`}
                      >
                        Atas
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeBrandWatermark({ ...brandWatermark, position: 'bottom' })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          brandWatermark.position === 'bottom'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                        }`}
                      >
                        Bawah
                      </button>
                    </div>
                  )}
                </div>
                {brandWatermark.enabled && (
                  <input
                    type="text"
                    value={brandWatermark.text}
                    onChange={(e) =>
                      onChangeBrandWatermark({
                        ...brandWatermark,
                        text: e.target.value.slice(0, 36),
                      })
                    }
                    placeholder="@kaidahkerja"
                    className="w-full rounded-lg bg-zinc-900 border border-zinc-800 focus:border-cyan-400 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
                  />
                )}
              </div>
            )}

            {/* Output Filename & Destination Folder Picker */}
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
              {/* Custom Output Filename */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-zinc-300 block">
                  Nama File Output
                </label>
                <div className="flex items-center rounded-lg bg-zinc-900 border border-zinc-800 focus-within:border-cyan-400 overflow-hidden">
                  <input
                    type="text"
                    value={customFileBase}
                    onChange={(e) => setCustomFileBase(e.target.value)}
                    placeholder={`${slugBase}-${resolution}`}
                    className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
                  />
                  <span className="px-2.5 py-1.5 text-[11px] font-mono font-semibold text-cyan-400 bg-zinc-950 border-l border-zinc-800 shrink-0">
                    .{format}
                  </span>
                </div>
              </div>

              {/* Destination Folder Row */}
              <div className="space-y-1.5 pt-1 border-t border-zinc-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-zinc-300">
                    Folder Tujuan Penyimpanan
                  </span>
                  {exportDirHandle && (
                    <span className="text-[10px] text-emerald-400 font-medium">Tersimpan otomatis</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border flex items-center gap-2 ${
                      exportDirHandle
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {exportDirHandle ? (
                      <FolderCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    )}
                    <span className="truncate text-[11px] font-medium">
                      {exportDirHandle ? exportDirHandle.name : 'Downloads (Default Browser)'}
                    </span>
                  </div>

                  {dirPickerSupported && (
                    <button
                      type="button"
                      onClick={handleChooseExportFolder}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{exportDirHandle ? 'Ganti Folder' : 'Pilih Folder'}</span>
                    </button>
                  )}

                  {exportDirHandle && (
                    <button
                      type="button"
                      onClick={handleClearExportFolder}
                      className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-500/20 border border-zinc-800 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 shrink-0 transition-colors cursor-pointer"
                      title="Kembali ke folder Downloads default"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {exportDirHandle && (
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={autoSaveToFolder}
                      onChange={(e) => handleToggleAutoSaveFolder(e.target.checked)}
                      className="accent-cyan-400 rounded cursor-pointer"
                    />
                    <span>Otomatis simpan ke folder ini setelah render selesai</span>
                  </label>
                )}

                {!dirPickerSupported && (
                  <p className="text-[10px] text-zinc-500 leading-snug">
                    Browser ini menyimpan ke folder Downloads default. Gunakan Chrome/Edge desktop atau versi PWA untuk memilih folder tujuan langsung.
                  </p>
                )}

                {folderNotice && (
                  <p className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5 leading-snug">
                    {folderNotice}
                  </p>
                )}
              </div>
            </div>

            {/* Summary Specs */}
            <div className="p-3 bg-zinc-950 rounded-xl border border-zinc-800 grid grid-cols-3 gap-2">
              <div>
                <span className="text-zinc-500 block text-[10px]">Dimensi ({aspectRatio})</span>
                <span className="font-bold text-cyan-400 font-mono tabular-nums text-xs">
                  {outputPixelLabel}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block text-[10px]">Durasi & Warna</span>
                <span className="font-mono tabular-nums text-amber-400 text-xs font-semibold">
                  {formatDurationClock(effectiveDuration)} · {filterSettings.filter}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block text-[10px]">Track Audio</span>
                <span className="font-semibold text-emerald-400 text-xs flex items-center gap-1 truncate">
                  <Volume2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {explainerProject?.active ||
                    (narratorTrack?.url && !narratorTrack.muted && narratorTrack.volume > 0)
                      ? bgmTrack && !bgmTrack.muted && bgmTrack.volume > 0
                        ? sfxCues.length > 0
                          ? 'Narator AI + BGM + SFX'
                          : 'Narator AI + BGM'
                        : sfxCues.length > 0
                        ? 'Narator AI + SFX'
                        : 'Narator AI'
                      : bgmTrack && !bgmTrack.muted && bgmTrack.volume > 0
                      ? sfxCues.length > 0
                        ? 'Audio + BGM + SFX'
                        : 'Audio + BGM'
                      : sfxCues.length > 0
                      ? `Audio + ${sfxCues.length} SFX`
                      : 'Audio Asli'}
                  </span>
                </span>
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Render berjalan real-time sesuai durasi penuh ({formatDurationClock(effectiveDuration)}, otomatis sinkron dengan narasi + loop B-Roll mulus). Pastikan tab browser tetap terbuka selama render.
            </p>
          </div>
        )}

        {/* Progress Display */}
        {isExporting && (
          <div className="py-6 space-y-4 text-center">
            <Loader2 className="w-10 h-10 animate-spin text-cyan-400 mx-auto" />
            <div>
              <div className="font-bold text-sm text-zinc-100">
                Merender Video {resolution} ({downloadExt.toUpperCase()})...
              </div>
              <div className="text-xs text-zinc-400 font-mono tabular-nums mt-1">
                {exportProgress}% · {formatDurationClock(currentTime)} / {formatDurationClock(effectiveDuration)}
              </div>
              {capturedAudioLabel && (
                <div className="text-[11px] text-emerald-400 mt-1.5 flex items-center justify-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{capturedAudioLabel}</span>
                </div>
              )}
            </div>
            <div className="w-full bg-zinc-800 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-cyan-400 h-full rounded-full transition-all duration-200"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={handleCancelExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 border border-zinc-700 hover:border-rose-500/40 text-xs font-semibold transition-colors cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" />
                <span>Batalkan Render</span>
              </button>
            </div>
          </div>
        )}

        {/* Download Success Screen */}
        {exportTab === 'video' && downloadUrl && (
          <div className="py-4 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-base text-zinc-100">Render Video Selesai!</h4>
              <p className="text-xs text-zinc-400 mt-1 font-mono tabular-nums">
                {outputPixelLabel} · {downloadExt.toUpperCase()} · {formatFileSize(downloadSizeBytes)}
              </p>
              {usedWebmFallback && (
                <p className="text-[10.5px] text-amber-300 mt-1.5 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5 leading-snug">
                  Browser ini fallback ke .WebM karena encoder MP4 H.264 langsung belum tersedia. Untuk upload langsung ke Instagram Reels/TikTok, buka di Chrome/Edge/Safari terbaru.
                </p>
              )}
            </div>

            {/* Editable Filename right before saving */}
            <div className="text-left space-y-1">
              <label className="text-[10px] font-semibold text-zinc-400 block">
                Nama File Hasil Render
              </label>
              <div className="flex items-center rounded-lg bg-zinc-950 border border-zinc-800 focus-within:border-cyan-400 overflow-hidden">
                <input
                  type="text"
                  value={customFileBase}
                  onChange={(e) => setCustomFileBase(e.target.value)}
                  placeholder={`${slugBase}-${resolution}`}
                  className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none"
                />
                <span className="px-2.5 py-1.5 text-[11px] font-mono font-semibold text-cyan-400 bg-zinc-900 border-l border-zinc-800 shrink-0">
                  .{downloadExt}
                </span>
              </div>
            </div>

            {/* Saved-to-Folder Success Banner */}
            {savedFolderPathLabel && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 text-xs flex items-center justify-center gap-2">
                <FolderCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                <span className="truncate">
                  Tersimpan di: <strong className="font-mono">{savedFolderPathLabel}</strong>
                </span>
              </div>
            )}

            {/* Folder Notice / Info */}
            {folderNotice && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] text-left leading-snug">
                {folderNotice}
              </div>
            )}

            {/* Primary Save / Download Action */}
            <div className="space-y-2">
              {exportDirHandle ? (
                <button
                  type="button"
                  disabled={isSavingToFolder}
                  onClick={handleSaveToSelectedFolder}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-black font-bold rounded-xl shadow-lg shadow-cyan-500/20 active:scale-[0.99] transition-all text-sm cursor-pointer"
                >
                  {isSavingToFolder ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderCheck className="w-4 h-4" />
                  )}
                  <span className="truncate px-2">
                    {savedFolderPathLabel
                      ? `Simpan Ulang ke "${exportDirHandle.name}" (${downloadExt.toUpperCase()})`
                      : `Simpan ke Folder "${exportDirHandle.name}" (${downloadExt.toUpperCase()})`}
                  </span>
                </button>
              ) : savePickerSupported ? (
                <button
                  type="button"
                  disabled={isSavingToFolder}
                  onClick={handleSaveAsPicker}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-black font-bold rounded-xl shadow-lg shadow-cyan-500/20 active:scale-[0.99] transition-all text-sm cursor-pointer"
                >
                  {isSavingToFolder ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Pilih Folder &amp; Simpan ({downloadExt.toUpperCase()})</span>
                </button>
              ) : (
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 bg-cyan-400 hover:bg-cyan-300 text-black font-bold rounded-xl shadow-lg shadow-cyan-500/20 active:scale-[0.99] transition-all text-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Video ({downloadExt.toUpperCase()})</span>
                </a>
              )}

              {/* Secondary Save Options Row */}
              {(exportDirHandle || savePickerSupported || dirPickerSupported) && (
                <div className="grid grid-cols-2 gap-2">
                  {exportDirHandle && savePickerSupported ? (
                    <button
                      type="button"
                      disabled={isSavingToFolder}
                      onClick={handleSaveAsPicker}
                      className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="truncate">Simpan di Folder Lain</span>
                    </button>
                  ) : dirPickerSupported ? (
                    <button
                      type="button"
                      disabled={isSavingToFolder}
                      onClick={handleChooseExportFolder}
                      className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="truncate">Tetapkan Folder Default</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  <a
                    href={downloadUrl}
                    download={downloadFilename}
                    className="py-2 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">Unduh ke Downloads</span>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetToConfigure}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Render Ulang dengan Pengaturan Lain</span>
            </button>
          </div>
        )}

        {/* Footer Actions */}
        {exportTab === 'video' && !downloadUrl && !isExporting && (
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
            <button
              type="button"
              onClick={handleCloseModal}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleStartExport}
              className="px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-bold flex items-center gap-2 shadow-md shadow-cyan-500/20 active:scale-[0.99] transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Mulai Render {format.toUpperCase()}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
