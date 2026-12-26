import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  AspectRatio,
  VideoFilterSettings,
  CaptionItem,
  BrollItem,
  StickerOverlay,
  ZoomKeyframe,
  VideoClip,
  LayoutSettings,
  PreviewQuality,
  PipPosition,
  ExplainerProject,
  BgmTrack,
  NarratorTrack,
  OverlayVideoTrack,
  ProjectThemePreset,
} from '../types/editor';
import { applyCaptionTextCase } from '../constants/narratorVoices';
import { getThemePackConfig } from '../constants/themePacks';
import { renderExplainerBoard } from '../utils/explainerRenderer';
import {
  computeBrollOverlayRect,
  renderDocumentaryBroll,
} from '../utils/documentaryBrollRenderer';
import {
  computeTransitionTransform,
  drawTransitionOverlay,
} from '../utils/transitionRenderer';
import { computeCameraMotionTransform } from '../utils/cameraMotionRenderer';
import { playSfxLive } from '../utils/sfxSynthesizer';
import { computeHighlightedTokenIndices } from '../utils/captionHighlight';
import {
  Play,
  Pause,
  Rewind,
  FastForward,
  Volume2,
  VolumeX,
  Sparkles,
  Layers,
  ArrowLeftRight,
  Maximize2,
  Minimize2,
  Sliders,
  Gauge,
  Check,
  ChevronDown,
  Columns2,
  Rows2,
  PictureInPicture2,
  Move,
  LayoutPanelTop,
  PanelRight,
  RotateCw,
  Shield,
} from 'lucide-react';
import { WorkspaceLayoutMode } from './Header';
import { MARKETEAM_SAFE_ZONE_9_16 } from '../lib/marketeamBridge';
import {
  clipSourceToTimelineTime,
  getClipInstantSpeedAt,
  timelineToClipSourceTime,
} from '../utils/speedCurve';
import {
  findActiveCaptionAtTime,
  paginateCaptionTokensForTime,
  resolveActiveBrollAtTime,
  resolveTimedCaptions,
  resolveV1ClipAtTime,
} from '../utils/exportTimeline';

function applyClipPlaybackSpeed(
  vid: HTMLVideoElement,
  clip: VideoClip | undefined,
  localTimelineSec = 0
): void {
  const safeSpeed = getClipInstantSpeedAt(clip, localTimelineSec);
  if (Math.abs(vid.playbackRate - safeSpeed) > 0.015) {
    try {
      vid.playbackRate = safeSpeed;
    } catch {
      // Ignore unsupported rate error on some browsers
    }
  }
  const keepPitch = clip?.preservesPitch !== false;
  const pitchVid = vid as HTMLVideoElement & {
    preservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
    mozPreservesPitch?: boolean;
  };
  if ('preservesPitch' in pitchVid) pitchVid.preservesPitch = keepPitch;
  if ('webkitPreservesPitch' in pitchVid) pitchVid.webkitPreservesPitch = keepPitch;
  if ('mozPreservesPitch' in pitchVid) pitchVid.mozPreservesPitch = keepPitch;
}

interface VideoCanvasProps {
  videoUrl: string;
  videoClips?: VideoClip[];
  overlayVideoTracks?: OverlayVideoTrack[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  aspectRatio: AspectRatio;
  workspaceLayout?: WorkspaceLayoutMode;
  onChangeWorkspaceLayout?: (mode: WorkspaceLayoutMode) => void;
  filterSettings: VideoFilterSettings;
  projectTheme?: ProjectThemePreset;
  captions: CaptionItem[];
  brolls: BrollItem[];
  stickers: StickerOverlay[];
  zoomKeyframes: ZoomKeyframe[];
  audioDucking: boolean;
  bgmTrack?: BgmTrack | null;
  narratorTrack?: NarratorTrack | null;
  layoutSettings: LayoutSettings;
  previewQuality: PreviewQuality;
  exportQualityOverride?: PreviewQuality | null;
  isExporting?: boolean;
  isVideoTrackHidden?: boolean;
  onExportPlaybackEnded?: () => void;
  getExportVideoElementsRef?: React.MutableRefObject<(() => HTMLVideoElement[]) | null>;
  explainerProject?: ExplainerProject | null;
  onExplainerAudioDuration?: (dur: number) => void;
  onSelectAspectRatio?: (ratio: AspectRatio) => void;
  onRotateActiveVideo?: () => void;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onUpdateLayoutSettings: (settings: LayoutSettings) => void;
  onTimeUpdate: (time: number) => void;
  onDurationChange: (duration: number) => void;
  onTogglePlay: () => void;
  canvasRefOut?: React.RefObject<HTMLCanvasElement | null>;
  videoRefOut?: React.RefObject<HTMLVideoElement | null>;
  audioRefOut?: React.RefObject<HTMLAudioElement | null>;
  showSafeZone916?: boolean;
  onToggleSafeZone916?: () => void;
  brandAccentColor?: string;
  brandWatermark?: {
    enabled: boolean;
    text: string;
    position: 'top' | 'bottom';
  };
  onExportFrameRenderedRef?: React.MutableRefObject<((elapsedSec: number) => void) | null>;
}

export const VideoCanvas: React.FC<VideoCanvasProps> = ({
  videoUrl,
  videoClips,
  overlayVideoTracks = [],
  isPlaying,
  currentTime,
  duration,
  aspectRatio,
  workspaceLayout = 'default',
  onChangeWorkspaceLayout,
  filterSettings,
  projectTheme = 'viral-retention',
  captions,
  brolls,
  stickers,
  zoomKeyframes,
  audioDucking,
  bgmTrack = null,
  narratorTrack = null,
  layoutSettings,
  previewQuality,
  exportQualityOverride = null,
  isExporting = false,
  isVideoTrackHidden = false,
  onExportPlaybackEnded,
  getExportVideoElementsRef,
  explainerProject,
  onExplainerAudioDuration,
  onSelectAspectRatio,
  onRotateActiveVideo,
  onPreviewQualityChange,
  onUpdateLayoutSettings,
  onTimeUpdate,
  onDurationChange,
  onTogglePlay,
  canvasRefOut,
  videoRefOut,
  audioRefOut,
  showSafeZone916,
  onToggleSafeZone916,
  brandAccentColor,
  brandWatermark,
  onExportFrameRenderedRef,
}) => {
  const localCanvasRef = useRef<HTMLCanvasElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localAudioRef = useRef<HTMLAudioElement>(null);
  const bgmAudioRef = useRef<HTMLAudioElement>(null);
  const narratorAudioRef = useRef<HTMLAudioElement>(null);
  const narratorGainNodeRef = useRef<GainNode | null>(null);
  const narratorAudioCtxRef = useRef<AudioContext | null>(null);
  const narratorSourceBoundElRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [localSafeZone916, setLocalSafeZone916] = useState(false);
  const isSafeZone916Active =
    typeof showSafeZone916 === 'boolean' ? showSafeZone916 : localSafeZone916;
  const handleToggleSafeZone = () => {
    if (onToggleSafeZone916) {
      onToggleSafeZone916();
    } else {
      setLocalSafeZone916((prev) => !prev);
    }
  };

  const canvasRef = canvasRefOut || localCanvasRef;
  const videoRef = videoRefOut || localVideoRef;
  const audioRef = audioRefOut || localAudioRef;
  const isExplainerActive = Boolean(explainerProject?.active && explainerProject.slides.length > 0);

  // Track exact available stage dimensions so the video frame ALWAYS fills maximum space
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ width: rect.width, height: rect.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [isMuted, setIsMuted] = useState(false);
  const [activeBrollTitle, setActiveBrollTitle] = useState<string | null>(null);
  const [loadedImages, setLoadedImages] = useState<Map<string, HTMLImageElement>>(new Map());

  // Quality menu dropdown state & click-outside ref
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);
  const qualityMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isQualityMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (qualityMenuRef.current && !qualityMenuRef.current.contains(e.target as Node)) {
        setIsQualityMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isQualityMenuOpen]);

  // Cached video elements for multi-clip / multi-slot playback (distinct URLs only)
  const clipVideosMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  // Cached muted looping video elements for uploaded custom B-Roll video clips (MP4/WebM)
  const brollVideosMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  // Cached independent video elements for upper video tracks (V2, V3, ...) keyed by clip.id
  const overlayVideosMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  const overlayTracksRef = useRef<OverlayVideoTrack[]>(overlayVideoTracks);
  overlayTracksRef.current = overlayVideoTracks;
  const currentTimeRef = useRef<number>(currentTime);
  const lastEmittedTimeRef = useRef<number>(currentTime);
  const emittedPlaybackTimesRef = useRef<Set<number>>(new Set());
  const lastStateUpdateTimeRef = useRef<number>(0);
  const lastBrollTitleRef = useRef<string | null>(null);
  const activeClipIdRef = useRef<string | null>(null);
  const drawFrameRef = useRef<() => void>(() => {});
  const overlayClearedRef = useRef<boolean>(false);
  const videoZoomWrapRef = useRef<HTMLDivElement>(null);
  const brollsRef = useRef<BrollItem[]>(brolls);
  brollsRef.current = brolls;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const isExportingRef = useRef<boolean>(isExporting);
  isExportingRef.current = isExporting;
  const forceRafUntilRef = useRef<number>(0);
  const wasHiddenRef = useRef<boolean>(false);
  const offscreenVideosHostRef = useRef<HTMLDivElement>(null);
  const lastGoodVideoFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasLastGoodVideoFrameRef = useRef<boolean>(false);
  const lastGoodBrollFrameMapRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const triggeredSfxKeysRef = useRef<Set<string>>(new Set());
  const lastSfxTimeRef = useRef<number>(currentTime);

  const recordEmittedPlaybackTime = useCallback((t: number) => {
    lastEmittedTimeRef.current = t;
    const set = emittedPlaybackTimesRef.current;
    set.add(t);
    if (set.size > 32) {
      const oldest = set.values().next().value;
      if (oldest !== undefined) set.delete(oldest);
    }
  }, []);

  // Normalize clips to use
  const clipsToUse: VideoClip[] = useMemo(() => {
    if (videoClips && videoClips.length > 0) return videoClips;
    return [
      {
        id: 'single-master',
        sourceUrl: videoUrl,
        title: 'Master Footage',
        startSec: 0,
        duration: duration || 15,
        sourceStartSec: 0,
        sourceDuration: duration || 15,
        speed: 1,
        volume: 1,
        muted: false,
      },
    ];
  }, [videoClips, videoUrl, duration]);

  // Monotonic, deduplicated, proportionally time-synced captions (prevents stuck subtitle #1)
  const timedCaptions = useMemo(
    () => resolveTimedCaptions(captions, duration, narratorTrack),
    [captions, duration, narratorTrack]
  );

  const hasRealV1Source = useMemo(() => {
    if (Array.isArray(videoClips)) {
      return videoClips.some((c) => Boolean(c.sourceUrl && c.sourceUrl.trim()));
    }
    return Boolean(videoUrl && videoUrl.trim());
  }, [videoClips, videoUrl]);

  const allowSeamlessBrollLoop = !hasRealV1Source || isVideoTrackHidden;
  const allowSeamlessBrollLoopRef = useRef<boolean>(allowSeamlessBrollLoop);
  allowSeamlessBrollLoopRef.current = allowSeamlessBrollLoop;

  // Helper to resolve clip at any timeline timestamp with seamless looping when narration outlasts V1 footage
  const findClipAtTime = useCallback(
    (t: number): { clip: VideoClip; index: number; effectiveTimelineTime: number; isLooped: boolean } => {
      return resolveV1ClipAtTime(clipsToUse, t);
    },
    [clipsToUse]
  );

  // Active clip based on current prop time
  const activeClipIndex = useMemo(() => {
    return resolveV1ClipAtTime(clipsToUse, currentTime).index;
  }, [clipsToUse, currentTime]);

  const activeClip = clipsToUse[activeClipIndex] || clipsToUse[0];

  // Secondary clip for multi-slot templates (only used when layoutSettings.type !== 'solo')
  const secondaryClip = useMemo(() => {
    if (layoutSettings.type === 'solo') return null;
    if (clipsToUse.length > 1) {
      const otherIdx = clipsToUse.findIndex(
        (c, i) => i !== activeClipIndex && c.sourceUrl !== activeClip.sourceUrl
      );
      if (otherIdx !== -1) return clipsToUse[otherIdx];
    }
    return {
      id: 'secondary-sample',
      sourceUrl:
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
      title: 'Secondary Stream (Reels)',
      startSec: 0,
      duration: duration || 15,
      sourceStartSec: 0,
      sourceDuration: duration || 15,
      speed: 1,
      volume: 0,
      muted: true,
    };
  }, [layoutSettings.type, clipsToUse, activeClipIndex, activeClip.sourceUrl, duration]);

  // Pre-instantiate video elements ONLY for distinct URLs (never duplicate videoUrl or preload unused secondary HD streams)
  useEffect(() => {
    const extraUrls: string[] = [];
    clipsToUse.forEach((c) => {
      if (c.sourceUrl && c.sourceUrl !== videoUrl) {
        extraUrls.push(c.sourceUrl);
      }
    });
    if (secondaryClip && secondaryClip.sourceUrl && secondaryClip.sourceUrl !== videoUrl) {
      extraUrls.push(secondaryClip.sourceUrl);
    }

    const triggerDraw = () => drawFrameRef.current();

    extraUrls.forEach((url) => {
      if (!clipVideosMap.current.has(url)) {
        const v = document.createElement('video');
        if (!url.startsWith('blob:') && !url.startsWith('data:')) {
          v.crossOrigin = 'anonymous';
        }
        v.playsInline = true;
        v.muted = isExporting ? false : isMuted;
        v.preload = 'auto';
        v.src = url;
        v.className = 'w-full h-full object-cover';
        v.addEventListener('loadeddata', triggerDraw);
        v.addEventListener('seeked', triggerDraw);
        if (offscreenVideosHostRef.current) {
          offscreenVideosHostRef.current.appendChild(v);
        }
        clipVideosMap.current.set(url, v);
      } else {
        const v = clipVideosMap.current.get(url);
        if (v) {
          v.muted = isExporting ? false : isMuted;
          if (!v.isConnected && offscreenVideosHostRef.current) {
            offscreenVideosHostRef.current.appendChild(v);
          }
        }
      }
    });

    // Clean up stale cached video elements that are no longer referenced
    const validSet = new Set(extraUrls);
    clipVideosMap.current.forEach((vid, key) => {
      if (!validSet.has(key)) {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
        vid.remove();
        clipVideosMap.current.delete(key);
      }
    });
  }, [clipsToUse, secondaryClip, videoUrl, isMuted, isExporting]);

  // Pre-instantiate independent video elements for upper video tracks (V2, V3, ...) keyed by clip.id
  useEffect(() => {
    const activeClipIds = new Set<string>();
    const triggerDraw = () => drawFrameRef.current();

    overlayVideoTracks.forEach((track) => {
      (track.clips || []).forEach((clip) => {
        if (!clip.sourceUrl || !clip.sourceUrl.trim()) return;
        activeClipIds.add(clip.id);
        const shouldMute = isExporting
          ? Boolean(track.muted || clip.muted || !track.visible)
          : Boolean(isMuted || track.muted || clip.muted || !track.visible);

        const existing = overlayVideosMap.current.get(clip.id);
        if (!existing) {
          const ov = document.createElement('video');
          if (!clip.sourceUrl.startsWith('blob:') && !clip.sourceUrl.startsWith('data:')) {
            ov.crossOrigin = 'anonymous';
          }
          ov.playsInline = true;
          ov.muted = shouldMute;
          ov.volume = Math.max(0, Math.min(1, clip.volume ?? 1));
          ov.preload = 'auto';
          ov.src = clip.sourceUrl;
          ov.className = 'w-full h-full object-cover';
          ov.addEventListener('loadeddata', triggerDraw);
          ov.addEventListener('seeked', triggerDraw);
          if (offscreenVideosHostRef.current) {
            offscreenVideosHostRef.current.appendChild(ov);
          }
          overlayVideosMap.current.set(clip.id, ov);
        } else {
          if (existing.getAttribute('src') !== clip.sourceUrl) {
            existing.src = clip.sourceUrl;
            existing.load();
          }
          existing.muted = shouldMute;
          existing.volume = Math.max(0, Math.min(1, clip.volume ?? 1));
          if (!existing.isConnected && offscreenVideosHostRef.current) {
            offscreenVideosHostRef.current.appendChild(existing);
          }
        }
      });
    });

    overlayVideosMap.current.forEach((ov, clipId) => {
      if (!activeClipIds.has(clipId)) {
        ov.pause();
        ov.removeAttribute('src');
        ov.load();
        ov.remove();
        overlayVideosMap.current.delete(clipId);
      }
    });
  }, [overlayVideoTracks, isMuted, isExporting]);

  // Expose active video elements (V1 + unmuted V2+ overlay clips) to ExportModal for audio capture
  useEffect(() => {
    if (!getExportVideoElementsRef) return;
    getExportVideoElementsRef.current = () => {
      const elements: HTMLVideoElement[] = [];
      const seen = new Set<HTMLVideoElement>();
      if (videoRef.current) {
        elements.push(videoRef.current);
        seen.add(videoRef.current);
      }
      clipsToUse.forEach((c) => {
        const v =
          c.sourceUrl === videoUrl
            ? videoRef.current
            : clipVideosMap.current.get(c.sourceUrl) || null;
        if (v && !seen.has(v)) {
          elements.push(v);
          seen.add(v);
        }
      });
      overlayTracksRef.current.forEach((track) => {
        if (!track.visible || track.muted) return;
        (track.clips || []).forEach((clip) => {
          if (clip.muted) return;
          const ov = overlayVideosMap.current.get(clip.id);
          if (ov && !seen.has(ov)) {
            elements.push(ov);
            seen.add(ov);
          }
        });
      });
      return elements;
    };
    return () => {
      getExportVideoElementsRef.current = null;
    };
  }, [getExportVideoElementsRef, clipsToUse, overlayVideoTracks, videoUrl, videoRef]);

  // Helper to get the video element for a specific clip (always reuse videoRef for primary URL!)
  const getVideoForClip = useCallback(
    (clip: VideoClip | undefined): HTMLVideoElement | null => {
      if (Array.isArray(videoClips) && videoClips.length === 0) return null;
      if (!clip || !clip.sourceUrl || !clip.sourceUrl.trim()) return null;
      if (clip.sourceUrl === videoUrl) return videoRef.current;
      return clipVideosMap.current.get(clip.sourceUrl) || videoRef.current;
    },
    [videoClips, videoUrl, videoRef]
  );

  // Helper to get active video element at currentTimeRef
  const getActiveVideo = useCallback((): HTMLVideoElement | null => {
    const { clip } = findClipAtTime(currentTimeRef.current);
    return getVideoForClip(clip);
  }, [findClipAtTime, getVideoForClip]);

  // Helper to get secondary video element for multi-slot layouts
  const getSecondaryVideo = useCallback((): HTMLVideoElement | null => {
    if (!secondaryClip || layoutSettings.type === 'solo') return null;
    if (secondaryClip.sourceUrl === videoUrl) return videoRef.current;
    return clipVideosMap.current.get(secondaryClip.sourceUrl) || null;
  }, [secondaryClip, layoutSettings.type, videoUrl, videoRef]);

  // Cache B-roll images (standard image B-rolls and custom photo/newspaper images inside documentary B-rolls)
  useEffect(() => {
    brolls.forEach((b) => {
      const targetUrl =
        b.type === 'image'
          ? b.url
          : b.type === 'documentary'
          ? b.motionGraphic?.imageUrl
          : undefined;
      if (targetUrl && !loadedImages.has(targetUrl)) {
        const img = new Image();
        if (!targetUrl.startsWith('data:') && !targetUrl.startsWith('blob:')) {
          img.crossOrigin = 'anonymous';
        }
        img.src = targetUrl;
        img.onload = () => {
          setLoadedImages((prev) => new Map(prev).set(targetUrl, img));
        };
      }
    });
  }, [brolls, loadedImages]);

  // Cache muted looping <video> elements for uploaded custom Video B-Roll clips (e.g., Google Flow / Veo MP4/WebM)
  useEffect(() => {
    const activeUrls = new Set<string>();
    const triggerDraw = () => drawFrameRef.current();

    brolls.forEach((b) => {
      if (b.type === 'video' && b.url) {
        activeUrls.add(b.url);
        if (!brollVideosMap.current.has(b.url)) {
          const bv = document.createElement('video');
          if (!b.url.startsWith('blob:') && !b.url.startsWith('data:')) {
            bv.crossOrigin = 'anonymous';
          }
          bv.playsInline = true;
          bv.muted = true;
          bv.loop = true;
          bv.preload = 'auto';
          bv.src = b.url;
          bv.className = 'w-full h-full object-cover';
          bv.addEventListener('loadeddata', triggerDraw);
          bv.addEventListener('seeked', triggerDraw);
          if (offscreenVideosHostRef.current) {
            offscreenVideosHostRef.current.appendChild(bv);
          }
          brollVideosMap.current.set(b.url, bv);
        } else {
          const existing = brollVideosMap.current.get(b.url);
          if (existing && !existing.isConnected && offscreenVideosHostRef.current) {
            offscreenVideosHostRef.current.appendChild(existing);
          }
        }
      }
    });

    brollVideosMap.current.forEach((bv, url) => {
      if (!activeUrls.has(url)) {
        bv.pause();
        bv.removeAttribute('src');
        bv.load();
        bv.remove();
        brollVideosMap.current.delete(url);
        lastGoodBrollFrameMapRef.current.delete(url);
      }
    });
  }, [brolls]);

  // Reset frame-hold buffer on source swap or export toggle, and pre-warm all clip/B-Roll decoders for gapless export
  useEffect(() => {
    hasLastGoodVideoFrameRef.current = false;
    if (!isExporting) return;

    brollVideosMap.current.forEach((bv) => {
      bv.preload = 'auto';
      if (bv.readyState === 0 && bv.src) {
        try {
          bv.load();
        } catch {
          // ignore
        }
      } else if (bv.readyState >= 1 && Math.abs(bv.currentTime) > 0.05 && !bv.seeking) {
        try {
          bv.currentTime = 0;
        } catch {
          // ignore
        }
      }
    });

    clipVideosMap.current.forEach((cv) => {
      cv.preload = 'auto';
      if (cv.readyState === 0 && cv.src) {
        try {
          cv.load();
        } catch {
          // ignore
        }
      }
    });

    overlayVideosMap.current.forEach((ov) => {
      ov.preload = 'auto';
      if (ov.readyState === 0 && ov.src) {
        try {
          ov.load();
        } catch {
          // ignore
        }
      }
    });
  }, [isExporting, videoUrl]);

  // Sync V2+ overlay video track clips with timeline playhead & play/pause state (with 1.0s lookahead pre-roll)
  const syncOverlayVideos = useCallback((t: number, playing: boolean) => {
    const activeIds = new Set<string>();
    const preRollIds = new Set<string>();

    for (const track of overlayTracksRef.current) {
      if (!track.visible) continue;
      for (const clip of track.clips || []) {
        if (!clip.sourceUrl) continue;
        const ov = overlayVideosMap.current.get(clip.id);
        if (!ov) continue;

        const clipEnd = clip.startSec + clip.duration;
        const isInWindow = t >= clip.startSec && t < clipEnd;
        const isPreRoll = !isInWindow && t >= clip.startSec - 1.0 && t < clip.startSec;

        if (isInWindow) {
          activeIds.add(clip.id);
          const localTime = Math.max(0, t - clip.startSec);
          applyClipPlaybackSpeed(ov, clip, localTime);
          const rawTarget = timelineToClipSourceTime(clip, t);
          const hasDur = Number.isFinite(ov.duration) && ov.duration > 0.1;
          const targetT = hasDur ? ((rawTarget % ov.duration) + ov.duration) % ov.duration : Math.max(0, rawTarget);

          if (playing) {
            const nearLoopSeam =
              hasDur &&
              ((ov.currentTime > ov.duration - 0.25 && targetT < 0.25) ||
                (targetT > ov.duration - 0.25 && ov.currentTime < 0.25));
            if (
              !nearLoopSeam &&
              ov.readyState >= 1 &&
              Math.abs(ov.currentTime - targetT) > 0.35 &&
              !ov.seeking
            ) {
              try {
                ov.currentTime = targetT;
              } catch {
                // ignore
              }
            }
            if (ov.paused) {
              ov.play().catch(() => {});
            }
          } else {
            if (!ov.paused) ov.pause();
            if (ov.readyState >= 1 && Math.abs(ov.currentTime - targetT) > 0.06 && !ov.seeking) {
              try {
                ov.currentTime = targetT;
              } catch {
                // ignore
              }
            }
          }
        } else if (isPreRoll) {
          preRollIds.add(clip.id);
          if (!ov.paused) ov.pause();
          const startTarget = Math.max(0, clip.sourceStartSec || 0);
          if (ov.readyState === 0 && ov.src) {
            try {
              ov.load();
            } catch {
              // ignore
            }
          } else if (ov.readyState >= 1 && Math.abs(ov.currentTime - startTarget) > 0.08 && !ov.seeking) {
            try {
              ov.currentTime = startTarget;
            } catch {
              // ignore
            }
          }
        }
      }
    }

    overlayVideosMap.current.forEach((ov, clipId) => {
      if (!activeIds.has(clipId) && !preRollIds.has(clipId)) {
        if (!ov.paused) ov.pause();
      }
    });
  }, []);

  // Sync custom Video B-Roll elements with current timeline time & play state (with 1.0s lookahead pre-roll + seamless loop!)
  const syncBrollVideos = useCallback((t: number, playing: boolean) => {
    const activeBrollUrls = new Set<string>();
    const preRollUrls = new Set<string>();

    // Resolve seamless looped B-Roll when V1 footage is empty/hidden and narrator extends past last B-Roll
    const resolvedBroll = resolveActiveBrollAtTime(
      brollsRef.current,
      t,
      allowSeamlessBrollLoopRef.current
    );

    const syncSingleVideoBroll = (b: BrollItem, localT: number) => {
      if (b.type !== 'video' || !b.url) return;
      const bv = brollVideosMap.current.get(b.url);
      if (!bv) return;
      activeBrollUrls.add(b.url);

      const hasDur = Number.isFinite(bv.duration) && bv.duration > 0.1;
      const targetT = hasDur ? ((localT % bv.duration) + bv.duration) % bv.duration : Math.max(0, localT);

      if (playing) {
        const nearLoopSeam =
          hasDur &&
          ((bv.currentTime > bv.duration - 0.25 && targetT < 0.25) ||
            (targetT > bv.duration - 0.25 && bv.currentTime < 0.25));
        if (
          !nearLoopSeam &&
          bv.readyState >= 1 &&
          Math.abs(bv.currentTime - targetT) > 0.35 &&
          !bv.seeking
        ) {
          try {
            bv.currentTime = targetT;
          } catch {
            // ignore before metadata
          }
        }
        if (bv.paused) {
          bv.play().catch(() => {});
        }
      } else {
        if (!bv.paused) bv.pause();
        if (bv.readyState >= 1 && Math.abs(bv.currentTime - targetT) > 0.06 && !bv.seeking) {
          try {
            bv.currentTime = targetT;
          } catch {
            // ignore before metadata
          }
        }
      }
    };

    if (resolvedBroll?.isLooped) {
      syncSingleVideoBroll(resolvedBroll.broll, resolvedBroll.localTime);
    }

    for (const b of brollsRef.current) {
      if (b.type !== 'video' || !b.url) continue;
      if (activeBrollUrls.has(b.url)) continue;

      const isInWindow = t >= b.startSec && t <= b.startSec + b.duration;
      const isPreRoll = !isInWindow && t >= b.startSec - 1.0 && t < b.startSec;

      const bv = brollVideosMap.current.get(b.url);
      if (!bv) continue;

      if (isPreRoll) {
        preRollUrls.add(b.url);
        if (!bv.paused) bv.pause();
        if (bv.readyState === 0 && bv.src) {
          try {
            bv.load();
          } catch {
            // ignore
          }
        } else if (bv.readyState >= 1 && Math.abs(bv.currentTime) > 0.06 && !bv.seeking) {
          try {
            bv.currentTime = 0;
          } catch {
            // ignore
          }
        }
        continue;
      }

      if (!isInWindow) continue;
      syncSingleVideoBroll(b, Math.max(0, t - b.startSec));
    }

    // Pause inactive B-Roll videos immediately to keep GPU decode overhead at zero
    brollVideosMap.current.forEach((bv, url) => {
      if (!activeBrollUrls.has(url) && !preRollUrls.has(url) && !bv.paused) {
        bv.pause();
      }
    });
  }, []);

  // Wake up / re-prime a Chromium <video> hardware decoder after background tab suspension or frame freeze
  const wakeUpVideoElement = useCallback(
    (
      vid: HTMLVideoElement | null,
      targetLocalTime: number,
      shouldPlay: boolean,
      hardReload = false
    ) => {
      if (!vid || !vid.src) return;

      const applySeekAndResume = () => {
        const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
        const safeTarget =
          dur > 0
            ? Math.min(Math.max(0, targetLocalTime), Math.max(0, dur - 0.05))
            : Math.max(0, targetLocalTime);

        try {
          // A tiny 1ms micro-seek nudges Chromium WebMediaPlayerImpl to re-attach the hardware video track & upload a fresh GPU frame
          const nudged =
            dur > 0.05
              ? safeTarget + 0.001 < dur - 0.02
                ? safeTarget + 0.001
                : Math.max(0, safeTarget - 0.001)
              : safeTarget;
          vid.currentTime = nudged;
        } catch {
          // ignore before metadata
        }

        if (shouldPlay) {
          vid.play().catch(() => {});
        }
        overlayClearedRef.current = false;
        drawFrameRef.current();
      };

      const needsReload =
        hardReload ||
        Boolean(vid.error) ||
        vid.networkState === HTMLMediaElement.NETWORK_EMPTY ||
        (vid.readyState === 0 && vid.networkState !== HTMLMediaElement.NETWORK_LOADING);

      if (needsReload) {
        let handled = false;
        const onReady = () => {
          if (handled) return;
          handled = true;
          vid.removeEventListener('loadeddata', onReady);
          vid.removeEventListener('canplay', onReady);
          applySeekAndResume();
        };
        vid.addEventListener('loadeddata', onReady);
        vid.addEventListener('canplay', onReady);
        try {
          vid.load();
        } catch {
          // ignore
        }
        return;
      }

      if (vid.readyState < 2) {
        const onCanPlay = () => {
          vid.removeEventListener('canplay', onCanPlay);
          applySeekAndResume();
        };
        vid.addEventListener('canplay', onCanPlay);
        if (shouldPlay) {
          vid.play().catch(() => {});
        }
        return;
      }

      applySeekAndResume();
    },
    []
  );

  // Recover hardware video decoders immediately when user returns from another browser tab (fixes frozen-image playback!)
  useEffect(() => {
    const recoverOnForeground = () => {
      if (isExportingRef.current) return;
      const t = currentTimeRef.current;
      const { clip } = findClipAtTime(t);
      const activeVid = getVideoForClip(clip);
      const secVid = getSecondaryVideo();
      const targetLocal = timelineToClipSourceTime(clip, t);

      forceRafUntilRef.current = performance.now() + 1200;
      overlayClearedRef.current = false;

      if (activeVid && !(isExplainerActive && layoutSettings.type === 'solo')) {
        applyClipPlaybackSpeed(activeVid, clip, Math.max(0, t - clip.startSec));
        wakeUpVideoElement(activeVid, targetLocal, isPlayingRef.current, false);
      }

      if (secVid && layoutSettings.type !== 'solo' && !isExplainerActive) {
        const secTarget = (t * 1.05) % (secVid.duration || 15);
        wakeUpVideoElement(secVid, secTarget, isPlayingRef.current, false);
      }

      // Also wake up any active custom Video B-Roll elements
      for (const b of brollsRef.current) {
        if (b.type !== 'video' || !b.url) continue;
        if (t >= b.startSec && t <= b.startSec + b.duration) {
          const bv = brollVideosMap.current.get(b.url);
          if (bv) {
            const localT = Math.max(0, t - b.startSec);
            const bTarget =
              Number.isFinite(bv.duration) && bv.duration > 0.1 ? localT % bv.duration : localT;
            wakeUpVideoElement(bv, bTarget, isPlayingRef.current, false);
          }
        }
      }

      window.requestAnimationFrame(() => {
        drawFrameRef.current();
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasHiddenRef.current = true;
      } else if (document.visibilityState === 'visible') {
        wasHiddenRef.current = false;
        recoverOnForeground();
      }
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted || wasHiddenRef.current) {
        wasHiddenRef.current = false;
        recoverOnForeground();
      }
    };

    const handleWindowFocus = () => {
      if (wasHiddenRef.current && document.visibilityState === 'visible') {
        wasHiddenRef.current = false;
        recoverOnForeground();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [
    findClipAtTime,
    getVideoForClip,
    getSecondaryVideo,
    isExplainerActive,
    layoutSettings.type,
    wakeUpVideoElement,
  ]);

  // Synchronize play/pause for videos and AI Explainer voiceover audio
  useEffect(() => {
    const { clip, effectiveTimelineTime } = findClipAtTime(currentTimeRef.current);
    const activeVid = getVideoForClip(clip);
    const secVid = getSecondaryVideo();
    const expAudio = audioRef.current;

    if (isPlaying) {
      // Pause any other cached video elements first
      clipVideosMap.current.forEach((v) => {
        if (v !== activeVid && v !== secVid && !v.paused) {
          v.pause();
        }
      });

      if (activeVid && !(isExplainerActive && layoutSettings.type === 'solo')) {
        applyClipPlaybackSpeed(
          activeVid,
          clip,
          Math.max(0, effectiveTimelineTime - clip.startSec)
        );
        const targetLocalTime = timelineToClipSourceTime(clip, effectiveTimelineTime);
        const clampedLocal =
          Number.isFinite(activeVid.duration) && activeVid.duration > 0
            ? Math.min(targetLocalTime, Math.max(0, activeVid.duration - 0.05))
            : targetLocalTime;

        activeClipIdRef.current = clip.id;
        if (activeVid.error || activeVid.readyState < 2 || activeVid.ended) {
          wakeUpVideoElement(activeVid, clampedLocal, true, Boolean(activeVid.error));
        } else {
          if (Math.abs(activeVid.currentTime - clampedLocal) > 0.15) {
            try {
              activeVid.currentTime = clampedLocal;
            } catch {
              // ignore seek errors before metadata
            }
          }
          activeVid.play().catch(() => {});
        }
      }

      if (secVid && layoutSettings.type !== 'solo' && !isExplainerActive) {
        if (secVid.error || secVid.readyState < 2) {
          const secTarget = (currentTimeRef.current * 1.05) % (secVid.duration || 15);
          wakeUpVideoElement(secVid, secTarget, true, Boolean(secVid.error));
        } else {
          secVid.play().catch(() => {});
        }
      }

      // During Export, ExportModal mixes Explainer audio into its single WebAudio graph — NEVER play preview audio simultaneously!
      if (expAudio && isExplainerActive && explainerProject?.audioUrl) {
        if (isExporting) {
          if (!expAudio.paused) expAudio.pause();
          expAudio.muted = true;
        } else {
          expAudio.muted = isMuted;
          if (Math.abs(expAudio.currentTime - currentTimeRef.current) > 0.25) {
            expAudio.currentTime = Math.min(
              currentTimeRef.current,
              Math.max(0, (expAudio.duration || duration) - 0.1)
            );
          }
          expAudio.play().catch(() => {});
        }
      }

      syncBrollVideos(currentTimeRef.current, true);
      syncOverlayVideos(currentTimeRef.current, true);
    } else {
      triggeredSfxKeysRef.current.clear();
      lastSfxTimeRef.current = currentTimeRef.current;
      if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
      if (secVid && !secVid.paused) secVid.pause();
      if (expAudio && !expAudio.paused) expAudio.pause();
      clipVideosMap.current.forEach((v) => {
        if (!v.paused) v.pause();
      });
      syncBrollVideos(currentTimeRef.current, false);
      syncOverlayVideos(currentTimeRef.current, false);
    }
  }, [
    isPlaying,
    isExporting,
    isMuted,
    layoutSettings.type,
    isExplainerActive,
    explainerProject?.audioUrl,
    duration,
    findClipAtTime,
    getVideoForClip,
    getSecondaryVideo,
    syncBrollVideos,
    syncOverlayVideos,
    wakeUpVideoElement,
    videoRef,
    audioRef,
  ]);

  // Immediately synchronize playbackRate & pitch preservation when user edits clip speed or speed curve live
  useEffect(() => {
    const { clip } = findClipAtTime(currentTimeRef.current);
    const activeVid = getVideoForClip(clip);
    if (activeVid) {
      applyClipPlaybackSpeed(
        activeVid,
        clip,
        Math.max(0, currentTimeRef.current - clip.startSec)
      );
    }
  }, [
    activeClip.id,
    activeClip.speed,
    activeClip.preservesPitch,
    activeClip.speedCurve,
    findClipAtTime,
    getVideoForClip,
  ]);

  // Synchronize explicit seek/scrub ONLY when paused or when user jumps playhead (NEVER fight decoder mid-playback!)
  useEffect(() => {
    const isOwnPlaybackTick =
      isPlaying &&
      (emittedPlaybackTimesRef.current.has(currentTime) ||
        Math.abs(currentTime - lastEmittedTimeRef.current) < 0.5);

    if (isOwnPlaybackTick) {
      return;
    }

    currentTimeRef.current = currentTime;
    lastEmittedTimeRef.current = currentTime;
    triggeredSfxKeysRef.current.clear();
    lastSfxTimeRef.current = currentTime;

    const { clip, effectiveTimelineTime } = findClipAtTime(currentTime);
    const activeVid = getVideoForClip(clip);
    const secVid = getSecondaryVideo();
    const expAudio = audioRef.current;

    if (activeVid && !(isExplainerActive && layoutSettings.type === 'solo')) {
      applyClipPlaybackSpeed(activeVid, clip, Math.max(0, effectiveTimelineTime - clip.startSec));
      const clipLocalTime = timelineToClipSourceTime(clip, effectiveTimelineTime);
      const clampedLocal =
        Number.isFinite(activeVid.duration) && activeVid.duration > 0
          ? Math.min(clipLocalTime, Math.max(0, activeVid.duration - 0.05))
          : clipLocalTime;

      if (activeVid.readyState >= 1 && Math.abs(activeVid.currentTime - clampedLocal) > 0.06) {
        try {
          activeVid.currentTime = clampedLocal;
        } catch {
          // ignore if metadata not yet loaded
        }
      }
      // If user explicitly sought while playing, ensure video keeps playing smoothly
      if (isPlaying && activeVid.paused && !activeVid.ended) {
        activeVid.play().catch(() => {});
      }
    }

    if (secVid && layoutSettings.type !== 'solo' && !isExplainerActive && secVid.readyState >= 1) {
      const secLocalTime = (currentTime * 1.05) % (secVid.duration || 15);
      if (Math.abs(secVid.currentTime - secLocalTime) > 0.35) {
        try {
          secVid.currentTime = secLocalTime;
        } catch {
          // ignore
        }
      }
      if (isPlaying && secVid.paused && !secVid.ended) {
        secVid.play().catch(() => {});
      }
    }

    if (expAudio && isExplainerActive && explainerProject?.audioUrl && expAudio.readyState >= 1) {
      if (isExporting) {
        if (!expAudio.paused) expAudio.pause();
      } else {
        const targetAudioTime = Math.min(
          Math.max(0, currentTime),
          Math.max(0, (expAudio.duration || duration) - 0.05)
        );
        if (Math.abs(expAudio.currentTime - targetAudioTime) > 0.2) {
          try {
            expAudio.currentTime = targetAudioTime;
          } catch {
            // ignore
          }
        }
        if (isPlaying && expAudio.paused && !expAudio.ended) {
          expAudio.play().catch(() => {});
        }
      }
    }

    // Keep header B-Roll label, custom Video B-Roll & V2+ overlay video clips in sync on explicit seek/pause
    syncBrollVideos(currentTime, isPlaying);
    syncOverlayVideos(currentTime, isPlaying);
    const brollResolved = resolveActiveBrollAtTime(
      brollsRef.current,
      currentTime,
      allowSeamlessBrollLoopRef.current
    );
    const nextTitle = brollResolved ? brollResolved.broll.title : null;
    if (lastBrollTitleRef.current !== nextTitle) {
      lastBrollTitleRef.current = nextTitle;
      setActiveBrollTitle(nextTitle);
    }

    drawFrameRef.current();
  }, [
    currentTime,
    isPlaying,
    isExporting,
    layoutSettings.type,
    isExplainerActive,
    explainerProject?.audioUrl,
    duration,
    findClipAtTime,
    getVideoForClip,
    getSecondaryVideo,
    syncBrollVideos,
    syncOverlayVideos,
    audioRef,
  ]);

  // Video event handlers for master video element (NEVER shrink timeline duration shorter than narrator/captions!)
  const handleLoadedMetadata = () => {
    if (!isExplainerActive && clipsToUse.length <= 1 && videoRef.current) {
      const dur = videoRef.current.duration;
      const minAudioOrCapDur = Math.max(
        narratorTrack?.url && !narratorTrack.muted && narratorTrack.duration > 0
          ? (narratorTrack.startSec || 0) + narratorTrack.duration + 0.5
          : 0,
        timedCaptions.length > 0 ? timedCaptions[timedCaptions.length - 1].endSec : 0
      );
      const targetDur = Math.max(dur, minAudioOrCapDur);
      if (Number.isFinite(dur) && dur > 0 && Math.abs(targetDur - duration) > 0.25) {
        onDurationChange(Number(targetDur.toFixed(2)));
      }
    }
    drawFrameRef.current();
  };

  const effectiveQuality: PreviewQuality = exportQualityOverride || previewQuality;

  // Color-grading CSS/Canvas filter string (applied via CSS during preview, baked into canvas pixels during export)
  const colorFilterCss = useMemo((): string => {
    const { contrast, saturation, brightness, filter } = filterSettings;
    const parts: string[] = [];
    if (contrast !== 1) parts.push(`contrast(${Math.round(contrast * 100)}%)`);
    if (saturation !== 1) parts.push(`saturate(${Math.round(saturation * 100)}%)`);
    if (brightness !== 1) parts.push(`brightness(${Math.round(brightness * 100)}%)`);
    if (filter === 'noir') parts.push('grayscale(100%)');
    return parts.join(' ');
  }, [filterSettings]);

  // Canvas dimensions based on aspect ratio AND effective quality mode (preview or export override)
  const getCanvasDimensions = useCallback((): { width: number; height: number } => {
    if (effectiveQuality === 'draft') {
      switch (aspectRatio) {
        case '9:16':
          return { width: 360, height: 640 };
        case '1:1':
          return { width: 480, height: 480 };
        case '4:5':
          return { width: 432, height: 540 };
        case '16:9':
        default:
          return { width: 640, height: 360 };
      }
    }

    if (effectiveQuality === 'normal') {
      switch (aspectRatio) {
        case '9:16':
          return { width: 720, height: 1280 };
        case '1:1':
          return { width: 720, height: 720 };
        case '4:5':
          return { width: 720, height: 900 };
        case '16:9':
        default:
          return { width: 1280, height: 720 };
      }
    }

    // High quality (1080p full)
    switch (aspectRatio) {
      case '9:16':
        return { width: 1080, height: 1920 };
      case '1:1':
        return { width: 1080, height: 1080 };
      case '4:5':
        return { width: 1080, height: 1350 };
      case '16:9':
      default:
        return { width: 1920, height: 1080 };
    }
  }, [aspectRatio, effectiveQuality]);

  // Reusable helper to draw a video covering a bounding rectangle (supports 0°/90°/180°/270° rotation)
  const drawVideoCover = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      video: HTMLVideoElement | null,
      dx: number,
      dy: number,
      dWidth: number,
      dHeight: number,
      roundedRadius = 0,
      rotation: 0 | 90 | 180 | 270 = 0
    ) => {
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        const heldFrame = lastGoodVideoFrameCanvasRef.current;
        if (hasLastGoodVideoFrameRef.current && heldFrame && heldFrame.width > 0 && heldFrame.height > 0) {
          ctx.save();
          ctx.beginPath();
          if (roundedRadius > 0) {
            ctx.roundRect(dx, dy, dWidth, dHeight, roundedRadius);
          } else {
            ctx.rect(dx, dy, dWidth, dHeight);
          }
          ctx.clip();
          ctx.drawImage(heldFrame, dx, dy, dWidth, dHeight);
          ctx.restore();
          return;
        }
        ctx.fillStyle = '#14161b';
        if (roundedRadius > 0) {
          ctx.beginPath();
          ctx.roundRect(dx, dy, dWidth, dHeight, roundedRadius);
          ctx.fill();
        } else {
          ctx.fillRect(dx, dy, dWidth, dHeight);
        }
        return;
      }

      const vWidth = video.videoWidth;
      const vHeight = video.videoHeight;
      const isQuarterTurn = rotation === 90 || rotation === 270;
      const effW = isQuarterTurn ? vHeight : vWidth;
      const effH = isQuarterTurn ? vWidth : vHeight;
      const hRatio = dWidth / effW;
      const vRatio = dHeight / effH;
      const ratio = Math.max(hRatio, vRatio);

      const renderW = vWidth * ratio;
      const renderH = vHeight * ratio;

      ctx.save();
      ctx.beginPath();
      if (roundedRadius > 0) {
        ctx.roundRect(dx, dy, dWidth, dHeight, roundedRadius);
      } else {
        ctx.rect(dx, dy, dWidth, dHeight);
      }
      ctx.clip();

      // Bake contrast/saturation/brightness/noir directly into pixels during Export
      if (isExporting && colorFilterCss) {
        try {
          ctx.filter = colorFilterCss;
        } catch {
          ctx.filter = 'none';
        }
      }
      if (rotation !== 0) {
        ctx.translate(dx + dWidth / 2, dy + dHeight / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(video, -renderW / 2, -renderH / 2, renderW, renderH);
      } else {
        const shiftX = dx + (dWidth - renderW) / 2;
        const shiftY = dy + (dHeight - renderH) / 2;
        ctx.drawImage(video, shiftX, shiftY, renderW, renderH);
      }
      ctx.filter = 'none';
      ctx.restore();
    },
    [isExporting, colorFilterCss]
  );

  // Pure single-frame renderer:
  // - In Direct Hardware Preview mode (solo video, not exporting): hardware <video> renders directly on GPU plane (zero copy!)
  //   and Canvas only draws lightweight transparent overlays (tint, vignette, B-Roll, captions, stickers).
  // - In Export / Split / PIP / Explainer / Secondary-Clip mode: Canvas composites everything into pixels.
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const activeVideo = getActiveVideo();
    const secVideo = getSecondaryVideo();
    const primaryVideo = activeVideo || videoRef.current;

    const { width, height } = getCanvasDimensions();
    const canvasResized = canvas.width !== width || canvas.height !== height;
    if (canvasResized) {
      canvas.width = width;
      canvas.height = height;
      overlayClearedRef.current = false;
    }

    const currTime = currentTimeRef.current;
    const { clip: activeClipNow, effectiveTimelineTime: v1EffectiveTime } = findClipAtTime(currTime);
    const v1LocalTime = Math.max(0, v1EffectiveTime - activeClipNow.startSec);
    const v1TransDur = activeClipNow.transitionDuration ?? 0.38;
    const v1Transition = !isVideoTrackHidden
      ? computeTransitionTransform(
          activeClipNow.transitionIn,
          v1LocalTime,
          v1TransDur,
          width,
          height
        )
      : { tx: 0, ty: 0, scale: 1, alpha: 1, active: false, progress: 1 };

    const v1Camera = !isVideoTrackHidden
      ? computeCameraMotionTransform(
          activeClipNow.cameraMotion,
          v1LocalTime,
          activeClipNow.duration,
          width,
          height
        )
      : { scale: 1, tx: 0, ty: 0, active: false };

    // Check legacy global zoom keyframe
    let currentZoom = 1;
    const activeZoom = zoomKeyframes.find(
      (z) => currTime >= z.startSec && currTime <= z.endSec
    );
    if (activeZoom) {
      currentZoom = activeZoom.scale;
    }

    const combinedScale =
      currentZoom *
      (v1Camera.active ? v1Camera.scale : 1) *
      (v1Transition.active ? v1Transition.scale : 1);
    const combinedTx =
      (v1Camera.active ? v1Camera.tx : 0) +
      (v1Transition.active ? v1Transition.tx : 0);
    const combinedTy =
      (v1Camera.active ? v1Camera.ty : 0) +
      (v1Transition.active ? v1Transition.ty : 0);

    const activeClipRotation: 0 | 90 | 180 | 270 = activeClipNow.rotation || 0;

    // Resolve active upper video track clips (V2, V3, ...) at currTime
    const activeOverlayEntries: Array<{
      track: OverlayVideoTrack;
      clip: VideoClip;
      videoEl: HTMLVideoElement | null;
    }> = [];
    for (const track of overlayVideoTracks) {
      if (!track.visible) continue;
      const clipNow = (track.clips || []).find(
        (c) => currTime >= c.startSec && currTime < c.startSec + c.duration
      );
      if (clipNow) {
        activeOverlayEntries.push({
          track,
          clip: clipNow,
          videoEl: overlayVideosMap.current.get(clipNow.id) || null,
        });
      }
    }
    const activeSplitOverlayEntry =
      [...activeOverlayEntries]
        .reverse()
        .find((entry) => entry.track.displayMode === 'split-top-bottom') || null;
    const hasAnyActiveOverlayVideo = activeOverlayEntries.length > 0;

    const useDirectHardwareLayer =
      !isExporting &&
      !isExplainerActive &&
      !hasAnyActiveOverlayVideo &&
      layoutSettings.type === 'solo' &&
      Boolean(videoUrl) &&
      primaryVideo === videoRef.current &&
      activeClipRotation === 0;

    // Apply GPU zoom + per-segment Camera Motion + V1 entrance transition directly on dedicated wrapper
    if (videoZoomWrapRef.current) {
      let nextTransform = '';
      if (useDirectHardwareLayer) {
        if (Math.abs(combinedTx) > 0.1 || Math.abs(combinedTy) > 0.1) {
          const txPct = ((combinedTx / Math.max(1, width)) * 100).toFixed(3);
          const tyPct = ((combinedTy / Math.max(1, height)) * 100).toFixed(3);
          nextTransform = `translate3d(${txPct}%, ${tyPct}%, 0) scale(${combinedScale.toFixed(4)})`;
        } else if (Math.abs(combinedScale - 1) > 0.0005) {
          nextTransform = `scale(${combinedScale.toFixed(4)})`;
        }
      }
      if (videoZoomWrapRef.current.style.transform !== nextTransform) {
        videoZoomWrapRef.current.style.transform = nextTransform;
      }
      const nextOpacity =
        useDirectHardwareLayer && v1Transition.active && v1Transition.alpha < 0.995
          ? v1Transition.alpha.toFixed(3)
          : '';
      if (videoZoomWrapRef.current.style.opacity !== nextOpacity) {
        videoZoomWrapRef.current.style.opacity = nextOpacity;
      }
    }

    // Pre-resolve active overlays (B-Roll with seamless loop when V1 empty, monotonic timed captions, stickers, watermark)
    const resolvedBrollNow = resolveActiveBrollAtTime(
      brolls,
      currTime,
      allowSeamlessBrollLoop
    );
    const activeBroll = resolvedBrollNow ? resolvedBrollNow.broll : undefined;
    const activeBrollLocalTime = resolvedBrollNow ? resolvedBrollNow.localTime : 0;
    const activeCap = findActiveCaptionAtTime(timedCaptions, currTime);
    const hasActiveSticker = stickers.some(
      (st) => currTime >= st.startSec && currTime <= st.endSec
    );
    const hasBrandWatermark = Boolean(brandWatermark?.enabled && brandWatermark.text.trim());

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';

    if (useDirectHardwareLayer) {
      // True Zero-Copy Fast Path: 0 Canvas 2D draw calls even with Color Grading, Vignette & Camera Motion active!
      if (!activeBroll && !activeCap && !hasActiveSticker && !v1Transition.active && !hasBrandWatermark) {
        if (!overlayClearedRef.current) {
          ctx.clearRect(0, 0, width, height);
          overlayClearedRef.current = true;
        }
        return;
      }
      ctx.clearRect(0, 0, width, height);
      overlayClearedRef.current = false;
    } else {
      overlayClearedRef.current = false;
      // Solid dark canvas backdrop (safe across all browsers/GPUs without alpha:false bugs)
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, width, height);

      // Seamless A->B outgoing frame hold behind incoming V1 clip transitions (prevents black gaps on wipe/slide/fade!)
      const heldOutgoing = lastGoodVideoFrameCanvasRef.current;
      if (
        !isVideoTrackHidden &&
        v1Transition.active &&
        hasLastGoodVideoFrameRef.current &&
        heldOutgoing &&
        heldOutgoing.width > 0 &&
        heldOutgoing.height > 0
      ) {
        ctx.drawImage(heldOutgoing, 0, 0, width, height);
      }
    }

    ctx.save();

    // Apply zoom + per-segment Camera Motion + V1 entrance transition on canvas layer when compositing video on canvas
    if (!useDirectHardwareLayer) {
      if (v1Transition.active) {
        ctx.globalAlpha = v1Transition.alpha;
      }
      if (
        Math.abs(combinedScale - 1) > 0.0005 ||
        Math.abs(combinedTx) > 0.1 ||
        Math.abs(combinedTy) > 0.1
      ) {
        ctx.translate(width / 2 + combinedTx, height / 2 + combinedTy);
        ctx.scale(combinedScale, combinedScale);
        ctx.translate(-width / 2, -height / 2);
      }
    }

    // Determine which source fills Slot 1 and Slot 2 based on swapSlots and Explainer mode
    const isSwapped = layoutSettings.swapSlots;
    const vidSlot1 = isSwapped ? secVideo || primaryVideo : primaryVideo;
    const vidSlot2 = isSwapped ? primaryVideo : secVideo || primaryVideo;

    const drawSlot = (
      slotIndex: 1 | 2,
      dx: number,
      dy: number,
      dWidth: number,
      dHeight: number,
      roundedRadius = 0
    ) => {
      if (isExplainerActive && explainerProject) {
        const showBoardHere =
          (slotIndex === 2 && !isSwapped) || (slotIndex === 1 && isSwapped);
        if (showBoardHere) {
          ctx.save();
          ctx.filter = 'none';
          renderExplainerBoard(
            ctx,
            explainerProject,
            currTime,
            dx,
            dy,
            dWidth,
            dHeight,
            roundedRadius
          );
          ctx.restore();
          return;
        }
        drawVideoCover(ctx, primaryVideo, dx, dy, dWidth, dHeight, roundedRadius, activeClipRotation);
        return;
      }
      const slotVideo = slotIndex === 1 ? vidSlot1 : vidSlot2;
      drawVideoCover(
        ctx,
        slotVideo,
        dx,
        dy,
        dWidth,
        dHeight,
        roundedRadius,
        slotVideo === primaryVideo ? activeClipRotation : 0
      );
    };

    // RENDER TEMPLATE LAYOUTS (or V2+ Multi-Track Split Atas-Bawah when active)
    if (activeSplitOverlayEntry && !isExplainerActive) {
      // Multi-Track Split Atas-Bawah: upper track (V2+) on TOP, base track (V1) on BOTTOM (or swapped)
      const splitRatio = Math.max(0.25, Math.min(0.75, activeSplitOverlayEntry.track.splitRatio || 0.5));
      const splitY = Math.round(height * splitRatio);
      const isSwapped = Boolean(activeSplitOverlayEntry.track.swapSplit);
      const upperVid = activeSplitOverlayEntry.videoEl;
      const upperRot: 0 | 90 | 180 | 270 = activeSplitOverlayEntry.clip.rotation || 0;

      const drawBaseV1InRect = (dx: number, dy: number, dw: number, dh: number) => {
        if (!isVideoTrackHidden) {
          drawVideoCover(ctx, primaryVideo, dx, dy, dw, dh, 0, activeClipRotation);
        }
      };
      const drawUpperInRect = (dx: number, dy: number, dw: number, dh: number) => {
        const op = Math.max(0.1, Math.min(1, activeSplitOverlayEntry.track.opacity ?? 1));
        ctx.save();
        ctx.globalAlpha = op;
        drawVideoCover(ctx, upperVid, dx, dy, dw, dh, 0, upperRot);
        ctx.restore();
      };

      if (!isSwapped) {
        drawUpperInRect(0, 0, width, splitY);
        drawBaseV1InRect(0, splitY, width, height - splitY);
      } else {
        drawBaseV1InRect(0, 0, width, splitY);
        drawUpperInRect(0, splitY, width, height - splitY);
      }

      if (activeSplitOverlayEntry.track.showDivider !== false) {
        ctx.save();
        ctx.strokeStyle = layoutSettings.dividerColor || '#22d3ee';
        ctx.lineWidth = Math.max(2, Math.round(width * 0.004));
        ctx.beginPath();
        ctx.moveTo(0, splitY);
        ctx.lineTo(width, splitY);
        ctx.stroke();
        ctx.restore();
      }
    } else if (isVideoTrackHidden) {
      // Leave clean dark backdrop so visible B-Roll / Teks / V2+ tracks can be inspected or exported isolated
    } else if (layoutSettings.type === 'split-vertical') {
      const splitRatio = layoutSettings.splitRatio || 0.5;
      const splitY = Math.round(height * splitRatio);

      drawSlot(1, 0, 0, width, splitY);
      drawSlot(2, 0, splitY, width, height - splitY);

      if (layoutSettings.showDivider) {
        ctx.save();
        ctx.strokeStyle = layoutSettings.dividerColor || '#06b6d4';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, splitY);
        ctx.lineTo(width, splitY);
        ctx.stroke();

        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        const badgeW = 90;
        const badgeH = 20;
        ctx.beginPath();
        ctx.roundRect((width - badgeW) / 2, splitY - badgeH / 2, badgeW, badgeH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.font = `bold 10px 'Plus Jakarta Sans', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `SPLIT ${Math.round(splitRatio * 100)}:${100 - Math.round(splitRatio * 100)}`,
          width / 2,
          splitY
        );
        ctx.restore();
      }
    } else if (layoutSettings.type === 'split-horizontal') {
      const splitRatio = layoutSettings.splitRatio || 0.5;
      const splitX = Math.round(width * splitRatio);

      drawSlot(1, 0, 0, splitX, height);
      drawSlot(2, splitX, 0, width - splitX, height);

      if (layoutSettings.showDivider) {
        ctx.save();
        ctx.strokeStyle = layoutSettings.dividerColor || '#06b6d4';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, height);
        ctx.stroke();
        ctx.restore();
      }
    } else if (layoutSettings.type === 'pip') {
      drawSlot(1, 0, 0, width, height);

      const pipScale = layoutSettings.pipScale || 0.35;
      const pipW = Math.round(width * pipScale);
      const pipH = Math.round(pipW * (aspectRatio === '9:16' ? 1.3 : 0.65));
      const margin = Math.round(width * 0.04);

      let pipX = width - pipW - margin;
      let pipY = height - pipH - margin - 50;

      switch (layoutSettings.pipPosition) {
        case 'top-right':
          pipX = width - pipW - margin;
          pipY = margin + 45;
          break;
        case 'top-left':
          pipX = margin;
          pipY = margin + 45;
          break;
        case 'bottom-left':
          pipX = margin;
          pipY = height - pipH - margin - 50;
          break;
        case 'bottom-right':
          pipX = width - pipW - margin;
          pipY = height - pipH - margin - 50;
          break;
        case 'center':
          pipX = (width - pipW) / 2;
          pipY = (height - pipH) / 2;
          break;
      }

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 12);
      ctx.fill();
      ctx.restore();

      drawSlot(2, pipX, pipY, pipW, pipH, 12);

      ctx.save();
      ctx.strokeStyle = layoutSettings.dividerColor || '#06b6d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 12);
      ctx.stroke();

      ctx.fillStyle = 'rgba(6, 182, 212, 0.9)';
      ctx.beginPath();
      ctx.roundRect(pipX + 8, pipY + 8, 56, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.font = `bold 9px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isExplainerActive ? 'EXPLAINER' : 'PIP CAM', pipX + 36, pipY + 16);
      ctx.restore();
    } else if (layoutSettings.type === 'reaction-frame') {
      const splitY = Math.round(height * 0.58);
      drawSlot(1, 0, 0, width, splitY);
      drawSlot(2, 0, splitY, width, height - splitY);

      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, splitY - 14, width, 28);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, splitY);
      ctx.lineTo(width, splitY);
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = `bold 11px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isExplainerActive ? 'AI MOTION EXPLAINER & PRESENTER' : 'REAKSI & ULASAN KONTEN',
        width / 2,
        splitY
      );
      ctx.restore();
    } else if (isExplainerActive && explainerProject) {
      ctx.save();
      ctx.filter = 'none';
      renderExplainerBoard(ctx, explainerProject, currTime, 0, 0, width, height);
      ctx.restore();
    } else if (!useDirectHardwareLayer) {
      drawVideoCover(ctx, primaryVideo, 0, 0, width, height, 0, activeClipRotation);
    }

    // Safe translucent color-grading tints & vignette (only baked on canvas when NOT using GPU CSS overlay layer)
    if (!isVideoTrackHidden && !useDirectHardwareLayer && (!isExplainerActive || layoutSettings.type !== 'solo')) {
      ctx.globalCompositeOperation = 'source-over';
      if (filterSettings.filter === 'cinematic-teal') {
        ctx.fillStyle = 'rgba(6, 182, 212, 0.06)';
        ctx.fillRect(0, 0, width, height);
      } else if (filterSettings.filter === 'cyberpunk') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.11)';
        ctx.fillRect(0, 0, width, height);
      } else if (filterSettings.filter === 'vintage') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.09)';
        ctx.fillRect(0, 0, width, height);
      } else if (filterSettings.filter === 'warm') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.08)';
        ctx.fillRect(0, 0, width, height);
      }

      // Vignette effect
      if (filterSettings.vignette > 0) {
        const radius = Math.max(width, height) * 0.72;
        const radial = ctx.createRadialGradient(
          width / 2,
          height / 2,
          radius * 0.42,
          width / 2,
          height / 2,
          radius
        );
        radial.addColorStop(0, 'rgba(0,0,0,0)');
        radial.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, filterSettings.vignette)})`);
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, width, height);
      }
    }

    ctx.restore();

    // Snapshot clean V1 composited frame (outside transition window) for gapless A->B transitions & seek-hold
    if (
      !useDirectHardwareLayer &&
      !isVideoTrackHidden &&
      !v1Transition.active &&
      primaryVideo &&
      primaryVideo.readyState >= 2 &&
      primaryVideo.videoWidth > 0 &&
      primaryVideo.videoHeight > 0
    ) {
      let snap = lastGoodVideoFrameCanvasRef.current;
      if (!snap) {
        snap = document.createElement('canvas');
        lastGoodVideoFrameCanvasRef.current = snap;
      }
      if (snap.width !== width || snap.height !== height) {
        snap.width = width;
        snap.height = height;
      }
      const snapCtx = snap.getContext('2d');
      if (snapCtx) {
        snapCtx.drawImage(canvas, 0, 0, width, height);
        hasLastGoodVideoFrameRef.current = true;
      }
    }

    // V1 Entrance Transition Visual Accent Overlay (Flash, Whip Streaks, Zoom Speed-Lines, Glitch RGB)
    if (!isVideoTrackHidden && v1Transition.active) {
      drawTransitionOverlay(ctx, activeClipNow.transitionIn, v1LocalTime, v1TransDur, width, height);
    }

    // LAYER 1.5: UPPER VIDEO TRACKS (V2, V3, ...) in Overlay / PiP modes (stacked above V1 / Split)
    if (activeOverlayEntries.length > 0) {
      for (const entry of activeOverlayEntries) {
        if (entry === activeSplitOverlayEntry && !isExplainerActive) {
          continue; // Already composited in Split Atas-Bawah layout
        }
        const { track, clip: ovClip, videoEl: ovVid } = entry;
        if (!ovVid) continue;
        const ovRot: 0 | 90 | 180 | 270 = ovClip.rotation || 0;
        const ovAlpha = Math.max(0.1, Math.min(1, track.opacity ?? 1));

        ctx.save();
        ctx.globalAlpha = ovAlpha;
        ctx.filter = 'none';

        if (track.displayMode === 'pip') {
          const pipScale = Math.max(0.2, Math.min(0.68, track.pipScale ?? 0.36));
          const pipW = Math.round(width * pipScale);
          const pipH = Math.round(pipW * (aspectRatio === '9:16' ? 1.35 : 0.65));
          const margin = Math.round(width * 0.045);
          const pos = track.pipPosition || 'top-right';

          let pipX = width - pipW - margin;
          let pipY = margin + Math.round(height * 0.04);
          if (pos === 'top-left') {
            pipX = margin;
            pipY = margin + Math.round(height * 0.04);
          } else if (pos === 'bottom-left') {
            pipX = margin;
            pipY = height - pipH - margin - Math.round(height * 0.06);
          } else if (pos === 'bottom-right') {
            pipX = width - pipW - margin;
            pipY = height - pipH - margin - Math.round(height * 0.06);
          } else if (pos === 'center') {
            pipX = Math.round((width - pipW) / 2);
            pipY = Math.round((height - pipH) / 2);
          }

          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.roundRect(pipX, pipY, pipW, pipH, 12);
          ctx.fill();
          ctx.restore();

          drawVideoCover(ctx, ovVid, pipX, pipY, pipW, pipH, 12, ovRot);

          ctx.save();
          ctx.strokeStyle = 'rgba(167, 139, 250, 0.9)';
          ctx.lineWidth = Math.max(2, Math.round(width * 0.003));
          ctx.beginPath();
          ctx.roundRect(pipX, pipY, pipW, pipH, 12);
          ctx.stroke();
          ctx.restore();
        } else {
          // Full Overlay mode (or fallback when Split track overlaps Explainer)
          drawVideoCover(ctx, ovVid, 0, 0, width, height, 0, ovRot);
        }

        ctx.restore();
      }
    }

    // LAYER 2: B-ROLL OVERLAYS (with seamless loop + gentle Ken Burns slow zoom on static/held frames)
    if (activeBroll) {
      ctx.save();
      const localTime = activeBrollLocalTime;
      const brollDur = Math.max(0.5, activeBroll.duration);
      const brollTransDur = activeBroll.transitionDuration ?? 0.36;
      const brollTrans = computeTransitionTransform(
        activeBroll.transitionIn,
        localTime,
        brollTransDur,
        width,
        height
      );
      if (brollTrans.active) {
        ctx.translate(width / 2 + brollTrans.tx, height / 2 + brollTrans.ty);
        ctx.scale(brollTrans.scale, brollTrans.scale);
        ctx.translate(-width / 2, -height / 2);
      }

      if (activeBroll.type === 'documentary' && activeBroll.motionGraphic) {
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        const customImg = activeBroll.motionGraphic.imageUrl
          ? loadedImages.get(activeBroll.motionGraphic.imageUrl) || null
          : null;
        renderDocumentaryBroll(
          ctx,
          activeBroll.motionGraphic,
          localTime,
          brollDur,
          width,
          height,
          customImg,
          !isExporting && previewQuality !== 'high',
          activeBroll.overlayLayout,
          projectTheme
        );
      } else {
        const isFloating = activeBroll.overlayLayout?.mode === 'overlay';
        const fadeIn = brollTrans.active ? brollTrans.alpha : Math.min(1, localTime / 0.14);
        const fadeOut = Math.min(1, Math.max(0, (brollDur - localTime) / 0.18));
        const baseAlpha = isFloating
          ? Math.max(0.25, Math.min(1, activeBroll.overlayLayout?.opacity ?? activeBroll.opacity ?? 1))
          : activeBroll.opacity || 1;
        ctx.globalAlpha = Math.min(fadeIn, fadeOut) * baseAlpha;
        ctx.globalCompositeOperation = activeBroll.blendMode || 'source-over';

        const drawMediaInBox = (
          media: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
          naturalW: number,
          naturalH: number
        ) => {
          if (isFloating && activeBroll.overlayLayout) {
            const rect = computeBrollOverlayRect(
              width,
              height,
              activeBroll.overlayLayout,
              naturalW > 0 && naturalH > 0 ? naturalW / naturalH : undefined
            );
            const radius = Math.max(10, Math.round(Math.min(rect.w, rect.h) * 0.055));

            // Floating PIP drop shadow on high quality / export
            if (isExporting || previewQuality === 'high') {
              ctx.save();
              ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
              ctx.shadowBlur = 26;
              ctx.shadowOffsetY = 10;
              ctx.fillStyle = '#090b10';
              ctx.beginPath();
              ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
              ctx.fill();
              ctx.restore();
            }

            ctx.save();
            ctx.beginPath();
            ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
            ctx.clip();
            const ratio = Math.max(rect.w / naturalW, rect.h / naturalH);
            const dw = naturalW * ratio;
            const dh = naturalH * ratio;
            ctx.drawImage(
              media,
              rect.x + (rect.w - dw) / 2,
              rect.y + (rect.h - dh) / 2,
              dw,
              dh
            );
            ctx.restore();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.003);
            ctx.beginPath();
            ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
            ctx.stroke();
          } else {
            const ratio = Math.max(width / naturalW, height / naturalH);
            const dw = naturalW * ratio;
            const dh = naturalH * ratio;
            ctx.drawImage(media, (width - dw) / 2, (height - dh) / 2, dw, dh);
          }
        };

        const brollVid =
          activeBroll.type === 'video' && activeBroll.url
            ? brollVideosMap.current.get(activeBroll.url) || null
            : null;
        const brollImg =
          activeBroll.type === 'image' && activeBroll.url
            ? loadedImages.get(activeBroll.url) || null
            : null;

        if (brollVid && brollVid.readyState >= 2 && brollVid.videoWidth > 0 && brollVid.videoHeight > 0) {
          drawMediaInBox(brollVid, brollVid.videoWidth, brollVid.videoHeight);

          // Lightweight frame-hold cache for Video B-Roll (prevents dark flicker on loop wraparound or seek)
          if (activeBroll.url) {
            const bvDur = Number.isFinite(brollVid.duration) ? brollVid.duration : 0;
            const existingSnap = lastGoodBrollFrameMapRef.current.get(activeBroll.url);
            const shouldRefreshSnap =
              !existingSnap ||
              localTime < 0.2 ||
              (bvDur > 0.25 && bvDur - (localTime % bvDur) < 0.35);
            if (shouldRefreshSnap) {
              const snapScale = Math.min(1, 960 / Math.max(1, brollVid.videoWidth));
              const sw = Math.max(2, Math.round(brollVid.videoWidth * snapScale));
              const sh = Math.max(2, Math.round(brollVid.videoHeight * snapScale));
              const snapCanvas = existingSnap || document.createElement('canvas');
              if (snapCanvas.width !== sw || snapCanvas.height !== sh) {
                snapCanvas.width = sw;
                snapCanvas.height = sh;
              }
              const sCtx = snapCanvas.getContext('2d');
              if (sCtx) {
                sCtx.drawImage(brollVid, 0, 0, sw, sh);
                lastGoodBrollFrameMapRef.current.set(activeBroll.url, snapCanvas);
              }
            }
          }
        } else if (brollImg && brollImg.complete && brollImg.naturalWidth > 0) {
          // Gentle Ken Burns slow zoom on image B-Rolls so frames always stay cinematically alive
          const kbScale = 1 + 0.055 * Math.min(1, localTime / Math.max(1, brollDur));
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.scale(kbScale, kbScale);
          ctx.translate(-width / 2, -height / 2);
          drawMediaInBox(brollImg, brollImg.naturalWidth, brollImg.naturalHeight);
          ctx.restore();
        } else if (activeBroll.type === 'video' && activeBroll.url) {
          // Video B-Roll is buffering or wrapping loop: hold last decoded frame with gentle slow zoom (never dark flash!)
          const cachedSnap = lastGoodBrollFrameMapRef.current.get(activeBroll.url);
          if (cachedSnap && cachedSnap.width > 0 && cachedSnap.height > 0) {
            const kbScale = 1 + 0.035 * Math.min(1, localTime / Math.max(1, brollDur));
            ctx.save();
            ctx.translate(width / 2, height / 2);
            ctx.scale(kbScale, kbScale);
            ctx.translate(-width / 2, -height / 2);
            drawMediaInBox(cachedSnap, cachedSnap.width, cachedSnap.height);
            ctx.restore();
          }
        } else if (!activeBroll.url) {
          const bGrad = ctx.createLinearGradient(0, 0, width, height);
          bGrad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
          bGrad.addColorStop(1, 'rgba(30, 27, 75, 0.95)');
          ctx.fillStyle = bGrad;
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#38bdf8';
          ctx.font = `bold ${Math.round(width * 0.042)}px 'Plus Jakarta Sans', sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(
            `[ AI B-ROLL: ${activeBroll.title.toUpperCase()} ]`,
            width / 2,
            height / 2
          );
        }
      }

      ctx.restore();

      if (brollTrans.active) {
        drawTransitionOverlay(ctx, activeBroll.transitionIn, localTime, brollTransDur, width, height);
      }
    }

    // LAYER 3: DYNAMIC PAGINATED CAPTIONS (Active spoken word + brandColor accent highlight + all 4 styles)
    if (activeCap) {
      ctx.save();

      const capStyle = activeCap.style || 'alex-hormozi';
      // Prioritize active brandColor accent (e.g. #F19A38) for crisp Reels/TikTok brand consistency
      const accent =
        brandAccentColor ||
        activeCap.color ||
        (capStyle === 'neon-glow' ? '#22D3EE' : capStyle === 'karaoke' ? '#4ADE80' : '#F19A38');
      const isHormozi = capStyle === 'alex-hormozi';
      const isNeon = capStyle === 'neon-glow';
      const isClean = capStyle === 'clean-minimal';
      const isKaraoke = capStyle === 'karaoke';

      const baseUnit = Math.min(width, height);
      const fontSize = Math.max(
        14,
        Math.round(
          isClean
            ? baseUnit * (aspectRatio === '9:16' ? 0.043 : 0.04)
            : isHormozi
            ? baseUnit * (aspectRatio === '9:16' ? 0.062 : 0.056)
            : baseUnit * (aspectRatio === '9:16' ? 0.054 : 0.05)
        )
      );
      const themeCfg = getThemePackConfig(projectTheme);
      const fontWeight = isHormozi ? 900 : isClean ? 600 : 800;
      const capFontFamily =
        projectTheme === 'documentary-editorial' && isClean
          ? themeCfg.headlineFont
          : projectTheme === 'apple-clean'
          ? themeCfg.headlineFont
          : "'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.font = `${fontWeight} ${fontSize}px ${capFontFamily}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const fullRawText =
        (activeCap.text || '').trim() +
        (activeCap.emoji?.trim() ? ` ${activeCap.emoji.trim()}` : '');
      const displayText = applyCaptionTextCase(fullRawText, capStyle, activeCap.textCase);
      const fullTokens = displayText.split(/\s+/).filter(Boolean);

      // Compute exact word-weighted progress & dynamic subtitle pagination so text NEVER freezes on screen
      const capDur = Math.max(0.25, activeCap.endSec - activeCap.startSec);
      const capProgress = Math.max(0, Math.min(0.999, (currTime - activeCap.startSec) / capDur));
      const maxWordsPerPage = aspectRatio === '9:16' ? 7 : 10;
      const paged = paginateCaptionTokensForTime(fullTokens, capProgress, maxWordsPerPage);
      const pageTokens = paged.tokens;
      const activeWordPageIdx = paged.activeWordIndex;
      const spaceW = ctx.measureText(' ').width;
      const isVerticalSafeZoneMode = aspectRatio === '9:16' && !isExplainerActive;
      const maxCapWidth = isVerticalSafeZoneMode ? width * 0.72 : width * 0.84;

      // Wrap current page tokens into up to 3 balanced lines
      interface CapLineToken {
        word: string;
        pageIndex: number;
        globalIndex: number;
        width: number;
      }
      const capLines: CapLineToken[][] = [];
      let currentLine: CapLineToken[] = [];
      let currentLineW = 0;

      pageTokens.forEach((word, pageIdx) => {
        const w = ctx.measureText(word).width;
        const nextW = currentLine.length === 0 ? w : currentLineW + spaceW + w;
        const globalIndex = paged.pageTokenStartOffset + pageIdx;
        if (nextW <= maxCapWidth || currentLine.length === 0) {
          currentLine.push({ word, pageIndex: pageIdx, globalIndex, width: w });
          currentLineW = nextW;
        } else {
          capLines.push(currentLine);
          currentLine = [{ word, pageIndex: pageIdx, globalIndex, width: w }];
          currentLineW = w;
        }
      });
      if (currentLine.length > 0) capLines.push(currentLine);
      const visibleLines = capLines.slice(0, 3);

      const lineWidths = visibleLines.map(
        (tokens) =>
          tokens.reduce((acc, t) => acc + t.width, 0) +
          Math.max(0, tokens.length - 1) * spaceW
      );
      const maxMeasuredLineW = lineWidths.reduce((max, w) => Math.max(max, w), 0);
      const lineHeight = fontSize * (isHormozi ? 1.24 : 1.32);
      const boxPadX = fontSize * (isClean ? 0.72 : 0.65);
      const boxPadY = fontSize * (isClean ? 0.38 : 0.36);
      const boxW = Math.min(
        isVerticalSafeZoneMode ? width * 0.74 : width * 0.92,
        maxMeasuredLineW + boxPadX * 2
      );
      const boxH = visibleLines.length * lineHeight + boxPadY * 2;

      const capX = isVerticalSafeZoneMode ? width * 0.46 : width / 2;
      const capY = isExplainerActive
        ? height - boxH / 2 - Math.round(height * 0.045)
        : isVerticalSafeZoneMode
        ? Math.max(height * 0.22 + boxH / 2, Math.min(height * 0.66, height * 0.745 - boxH / 2))
        : height * 0.84;

      ctx.translate(capX, capY);

      // Draw style-specific backdrop container (Hormozi Pop has NO heavy box — bold floating stroke text!)
      if (isClean) {
        ctx.fillStyle = 'rgba(7, 10, 18, 0.86)';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.round(fontSize * 0.45));
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = Math.max(1.2, baseUnit * 0.0022);
        ctx.stroke();
      } else if (isKaraoke) {
        ctx.fillStyle = 'rgba(12, 15, 22, 0.88)';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.round(fontSize * 0.4));
        ctx.fill();
        ctx.strokeStyle = `${accent}88`;
        ctx.lineWidth = Math.max(1.8, baseUnit * 0.003);
        ctx.stroke();
      } else if (isNeon) {
        ctx.fillStyle = 'rgba(4, 8, 20, 0.56)';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.round(fontSize * 0.5));
        ctx.fill();
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = Math.round(fontSize * 0.55);
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1.8, baseUnit * 0.0032);
        ctx.stroke();
        ctx.restore();
      }

      const highlightedIndices = computeHighlightedTokenIndices(
        fullTokens,
        activeCap.highlightWord
      );

      // Dynamic word highlight: highlights active spoken word + explicit keyword using brand accent!
      const isWordActive = (token: CapLineToken): boolean =>
        token.pageIndex === activeWordPageIdx;
      const isWordHighlighted = (token: CapLineToken): boolean => {
        if (isKaraoke) {
          return token.pageIndex === activeWordPageIdx;
        }
        return token.pageIndex === activeWordPageIdx || highlightedIndices.has(token.globalIndex);
      };

      const firstLineY = -((visibleLines.length - 1) * lineHeight) / 2;
      visibleLines.forEach((tokens, lineIdx) => {
        const ly = firstLineY + lineIdx * lineHeight;
        let cursorX = -lineWidths[lineIdx] / 2;

        tokens.forEach((token) => {
          const activeNow = isWordActive(token);
          const highlighted = isWordHighlighted(token);

          if (isHormozi) {
            ctx.save();
            if (activeNow) {
              // High-contrast subtle brand pill glow behind currently spoken word on 9:16
              const padX = Math.max(5, fontSize * 0.16);
              const pillH = fontSize * 1.14;
              ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
              ctx.beginPath();
              ctx.roundRect(
                cursorX - padX,
                ly - pillH / 2,
                token.width + padX * 2,
                pillH,
                Math.round(fontSize * 0.22)
              );
              ctx.fill();
            }
            ctx.shadowColor = 'rgba(0, 0, 0, 0.94)';
            ctx.shadowBlur = Math.round(fontSize * 0.24);
            ctx.shadowOffsetY = Math.max(2, Math.round(fontSize * 0.1));
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = Math.max(4, fontSize * 0.22);
            ctx.lineJoin = 'round';
            ctx.strokeText(token.word, cursorX, ly);
            ctx.fillStyle = highlighted ? accent : '#FFFFFF';
            ctx.fillText(token.word, cursorX, ly);
            ctx.restore();
          } else if (isNeon) {
            ctx.save();
            ctx.shadowColor = accent;
            ctx.shadowBlur = highlighted ? Math.round(fontSize * 0.72) : Math.round(fontSize * 0.42);
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
            ctx.lineWidth = Math.max(2, fontSize * 0.09);
            ctx.lineJoin = 'round';
            ctx.strokeText(token.word, cursorX, ly);
            ctx.fillStyle = highlighted ? accent : '#FFFFFF';
            ctx.fillText(token.word, cursorX, ly);
            ctx.restore();
          } else if (isKaraoke) {
            if (highlighted) {
              const padX = Math.max(4, fontSize * 0.18);
              const pillH = fontSize * 1.16;
              ctx.save();
              ctx.fillStyle = accent;
              ctx.beginPath();
              ctx.roundRect(
                cursorX - padX,
                ly - pillH / 2,
                token.width + padX * 2,
                pillH,
                Math.round(fontSize * 0.24)
              );
              ctx.fill();
              ctx.fillStyle = '#090b0f';
              ctx.fillText(token.word, cursorX, ly);
              ctx.restore();
            } else {
              ctx.fillStyle = token.pageIndex < activeWordPageIdx ? '#FFFFFF' : 'rgba(241, 245, 249, 0.78)';
              ctx.fillText(token.word, cursorX, ly);
            }
          } else {
            // Clean Minimal
            if (highlighted) {
              const padX = Math.max(4, fontSize * 0.16);
              const pillH = fontSize * 1.12;
              ctx.save();
              ctx.fillStyle = accent;
              ctx.beginPath();
              ctx.roundRect(
                cursorX - padX,
                ly - pillH / 2,
                token.width + padX * 2,
                pillH,
                Math.round(fontSize * 0.22)
              );
              ctx.fill();
              ctx.fillStyle = '#090b0f';
              ctx.fillText(token.word, cursorX, ly);
              ctx.restore();
            } else {
              ctx.fillStyle = '#F8FAFC';
              ctx.fillText(token.word, cursorX, ly);
            }
          }

          cursorX += token.width + spaceW;
        });
      });

      ctx.restore();
    }

    // LAYER 4: STICKERS
    stickers.forEach((st) => {
      if (currTime >= st.startSec && currTime <= st.endSec) {
        ctx.save();
        const stX = (width * st.xPercent) / 100;
        const stY = (height * st.yPercent) / 100;

        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.font = `bold 20px 'Plus Jakarta Sans', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const sWidth = ctx.measureText(st.text).width + 24;
        ctx.beginPath();
        ctx.roundRect(stX - sWidth / 2, stY - 18, sWidth, 36, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.fillText(st.text, stX, stY);
        ctx.restore();
      }
    });

    // LAYER 5: OPTIONAL BRAND WATERMARK (strictly inside Reels/TikTok 9:16 Safe Zone)
    if (hasBrandWatermark && brandWatermark) {
      ctx.save();
      const wmText = brandWatermark.text.trim().slice(0, 36);
      const baseUnit = Math.min(width, height);
      const wmFontSize = Math.max(12, Math.round(baseUnit * (aspectRatio === '9:16' ? 0.029 : 0.025)));
      ctx.font = `700 ${wmFontSize}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const wmAccent = brandAccentColor || '#F19A38';
      const dotR = Math.max(3, Math.round(wmFontSize * 0.2));
      const dotGap = Math.round(wmFontSize * 0.42);
      const textW = ctx.measureText(wmText).width;
      const padX = Math.round(wmFontSize * 0.65);
      const padY = Math.round(wmFontSize * 0.34);
      const pillW = dotR * 2 + dotGap + textW + padX * 2;
      const pillH = wmFontSize + padY * 2;

      const wmX = aspectRatio === '9:16' ? width * 0.08 : width * 0.04;
      const wmY =
        brandWatermark.position === 'bottom'
          ? aspectRatio === '9:16'
            ? height * 0.725 - pillH / 2
            : height * 0.92 - pillH / 2
          : aspectRatio === '9:16'
          ? height * 0.165
          : height * 0.055;

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(9, 11, 16, 0.58)';
      ctx.beginPath();
      ctx.roundRect(wmX, wmY, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = Math.max(1, baseUnit * 0.0018);
      ctx.stroke();

      // Brand accent indicator dot
      ctx.fillStyle = wmAccent;
      ctx.beginPath();
      ctx.arc(wmX + padX + dotR, wmY + pillH / 2, dotR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp watermark handle text
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(wmText, wmX + padX + dotR * 2 + dotGap, wmY + pillH / 2);
      ctx.restore();
    }
  }, [
    aspectRatio,
    filterSettings,
    projectTheme,
    layoutSettings,
    timedCaptions,
    brolls,
    stickers,
    zoomKeyframes,
    loadedImages,
    isExporting,
    isVideoTrackHidden,
    allowSeamlessBrollLoop,
    brandAccentColor,
    brandWatermark,
    previewQuality,
    videoUrl,
    overlayVideoTracks,
    isExplainerActive,
    explainerProject,
    getCanvasDimensions,
    drawVideoCover,
    findClipAtTime,
    getActiveVideo,
    getSecondaryVideo,
    canvasRef,
    videoRef,
  ]);

  // Keep drawFrameRef always pointing to the latest closure
  drawFrameRef.current = drawFrame;

  // Render immediately whenever paused state, quality, aspect ratio, filter, or overlays change
  useEffect(() => {
    drawFrame();
  }, [drawFrame, previewQuality, videoUrl, clipsToUse]);

  // Unified stutter-free playback & frame-synced render loop:
  // - Uses hardware requestVideoFrameCallback (rVFC) during normal video preview so 30fps video stays locked to 30fps even on 120Hz phones.
  // - Automatically uses requestAnimationFrame (rAF) during Export, AI Explainer, or animated Documentary B-Roll segments.
  // - Includes stall/occlusion watchdog + automatic play recovery so B-Roll transitions NEVER freeze or stop playback!
  useEffect(() => {
    if (!isPlaying) return;

    type RvfcMetadata = { mediaTime?: number };
    type VideoWithRvfc = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: (now: number, meta: RvfcMetadata) => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };

    let cancelled = false;
    let lastTimestamp = performance.now();
    const exportClockStartMs = lastTimestamp - currentTimeRef.current * 1000;
    let lastFrameTickAt = performance.now();
    let lastBrollDrawAt = 0;
    let lastPlayNudgeAt = 0;
    let forceRafUntil = forceRafUntilRef.current;
    let lastTrackedVid: HTMLVideoElement | null = null;
    let lastDecodedFrameCount = -1;
    let lastDecodedFrameAdvanceAt = performance.now();
    let frozenRecoveryStrikes = 0;
    let rafId: number | null = null;
    let rvfcId: number | null = null;
    let rvfcVideo: VideoWithRvfc | null = null;
    const uiThrottleMs = previewQuality === 'draft' ? 95 : 65;
    const draftBrollIntervalMs = previewQuality === 'draft' ? 30 : 0;

    const clearPendingCallbacks = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (rvfcId !== null && rvfcVideo?.cancelVideoFrameCallback) {
        try {
          rvfcVideo.cancelVideoFrameCallback(rvfcId);
        } catch {
          // ignore
        }
        rvfcId = null;
        rvfcVideo = null;
      }
    };

    const safeDrawFrame = () => {
      try {
        drawFrameRef.current();
      } catch (err) {
        console.warn('[VideoCanvas] Skipped overlay frame error:', err);
      }
    };

    const syncHeaderBrollTitle = (t: number) => {
      const resolved = resolveActiveBrollAtTime(
        brollsRef.current,
        t,
        allowSeamlessBrollLoopRef.current
      );
      const nextTitle = resolved ? resolved.broll.title : null;
      if (lastBrollTitleRef.current !== nextTitle) {
        lastBrollTitleRef.current = nextTitle;
        setActiveBrollTitle(nextTitle);
      }
    };

    const stepClockAndRender = (now: number, reportedMediaTime?: number): boolean => {
      if (cancelled) return false;

      lastFrameTickAt = now;
      const deltaSec = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const expAudio = audioRef.current;
      let nextTime = currentTimeRef.current;

      if (isExporting) {
        // MONOTONIC EXPORT MASTER CLOCK:
        // During export, NEVER let a paused/buffering/looping <video> stall currentTime at 0:00!
        // Always advance smoothly in real-time lockstep with ExportModal's WebAudio narrator/BGM graph.
        const wallElapsed = Math.max(0, (now - exportClockStartMs) / 1000);
        nextTime = Math.max(currentTimeRef.current + Math.min(0.05, deltaSec), wallElapsed);

        // Keep V1 video smoothly playing & seamlessly looping to match nextTime
        if (!(isExplainerActive && layoutSettings.type === 'solo')) {
          const { clip, effectiveTimelineTime } = findClipAtTime(nextTime);
          const vid = clip?.sourceUrl?.trim() ? getVideoForClip(clip) : null;
          if (vid && vid.getAttribute('src')?.trim() && !vid.error) {
            applyClipPlaybackSpeed(vid, clip, Math.max(0, effectiveTimelineTime - clip.startSec));
            const targetLocal = timelineToClipSourceTime(clip, effectiveTimelineTime);
            const vidDur = Number.isFinite(vid.duration) && vid.duration > 0.1 ? vid.duration : 0;
            const wrappedTarget =
              vidDur > 0
                ? ((targetLocal % vidDur) + vidDur) % vidDur
                : Math.max(0, targetLocal);

            if (vid.readyState >= 1 && !vid.seeking && Math.abs(vid.currentTime - wrappedTarget) > 0.4) {
              try {
                vid.currentTime = wrappedTarget;
              } catch {
                // ignore seek error
              }
            }
            if ((vid.paused || vid.ended) && now - lastPlayNudgeAt > 250) {
              lastPlayNudgeAt = now;
              vid.play().catch(() => {});
            }
          }
        }
      } else if (
        isExplainerActive &&
        explainerProject?.audioUrl &&
        expAudio &&
        !expAudio.paused &&
        !expAudio.ended &&
        expAudio.currentTime > 0
      ) {
        // Lock timeline to AI Explainer voiceover clock
        nextTime = expAudio.currentTime;
      } else if (!(isExplainerActive && layoutSettings.type === 'solo')) {
        // Lock timeline to hardware-decoded <video> element clock — ZERO mid-playback seek fights!
        const hasRealVideoClip = Array.isArray(videoClips)
          ? videoClips.length > 0
          : Boolean(videoUrl && videoUrl.trim());
        const { clip, index, effectiveTimelineTime, isLooped } = findClipAtTime(currentTimeRef.current);
        const clipHasSource = Boolean(
          hasRealVideoClip && clip && clip.sourceUrl && clip.sourceUrl.trim()
        );
        const vid = clipHasSource ? getVideoForClip(clip) : null;
        const vidHasSource = Boolean(vid && vid.getAttribute('src')?.trim());
        const vidFailed = Boolean(
          vid &&
            (vid.error || vid.networkState === HTMLMediaElement.NETWORK_NO_SOURCE)
        );

        if (!clipHasSource || !vid || !vidHasSource || vidFailed) {
          // Empty V1 canvas, missing video.src, or failed media load:
          // Keep advancing timeline clock smoothly so Script, Captions & B-Roll preview never freeze!
          nextTime = currentTimeRef.current + deltaSec;
        } else if (isLooped) {
          // Narrator audio outlasts V1 footage: advance timeline monotonically and seamlessly loop V1 video!
          nextTime = currentTimeRef.current + deltaSec;
          const loopedRes = findClipAtTime(nextTime);
          const loopVid = getVideoForClip(loopedRes.clip);
          if (loopVid && loopVid.readyState >= 1) {
            const targetLocal = timelineToClipSourceTime(
              loopedRes.clip,
              loopedRes.effectiveTimelineTime
            );
            const vDur = Number.isFinite(loopVid.duration) && loopVid.duration > 0.1 ? loopVid.duration : 0;
            const safeLocal = vDur > 0 ? ((targetLocal % vDur) + vDur) % vDur : targetLocal;
            if (!loopVid.seeking && Math.abs(loopVid.currentTime - safeLocal) > 0.4) {
              try {
                loopVid.currentTime = safeLocal;
              } catch {
                // ignore
              }
            }
            if ((loopVid.paused || loopVid.ended) && now - lastPlayNudgeAt > 250) {
              lastPlayNudgeAt = now;
              loopVid.play().catch(() => {});
            }
          }
        } else if (!vid.paused && !vid.ended && vid.readyState >= 2) {
          const mediaPos =
            typeof reportedMediaTime === 'number' && Number.isFinite(reportedMediaTime)
              ? reportedMediaTime
              : vid.currentTime;
          const derivedTime = clipSourceToTimelineTime(clip, mediaPos);
          // Guard against brief stale video currentTime right after clip switch
          if (derivedTime >= clip.startSec - 0.15) {
            nextTime = Math.max(clip.startSec, derivedTime);
          } else {
            nextTime = currentTimeRef.current + deltaSec;
          }
          // Smoothly update live playbackRate along Speed Curve (or constant speed)
          applyClipPlaybackSpeed(vid, clip, Math.max(0, nextTime - clip.startSec));

          // Smooth multi-clip boundary handover with 0.85s lookahead pre-roll & zero redundant seek on contiguous splits
          const clipEnd = clip.startSec + clip.duration;
          if (
            nextTime >= clipEnd - 0.85 &&
            nextTime < clipEnd - 0.035 &&
            index + 1 < clipsToUse.length
          ) {
            const upcomingClip = clipsToUse[index + 1];
            const upcomingVid = getVideoForClip(upcomingClip);
            if (upcomingVid && upcomingVid !== vid && upcomingVid.readyState >= 1) {
              const upcomingStart = upcomingClip.sourceStartSec || 0;
              if (
                Math.abs(upcomingVid.currentTime - upcomingStart) > 0.08 &&
                !upcomingVid.seeking
              ) {
                try {
                  upcomingVid.currentTime = upcomingStart;
                } catch {
                  // ignore
                }
              }
            }
          }

          if (nextTime >= clipEnd - 0.035 && index + 1 < clipsToUse.length) {
            const nextClip = clipsToUse[index + 1];
            const nextVid = getVideoForClip(nextClip);
            nextTime = nextClip.startSec;
            if (nextVid && nextVid !== vid) {
              vid.pause();
            }
            if (nextVid) {
              applyClipPlaybackSpeed(nextVid, nextClip, 0);
              const targetSourceStart = nextClip.sourceStartSec || 0;
              const needsSeek =
                nextVid !== vid
                  ? Math.abs(nextVid.currentTime - targetSourceStart) > 0.08
                  : Math.abs(nextVid.currentTime - targetSourceStart) > 0.14;
              if (nextVid.readyState >= 1 && needsSeek) {
                try {
                  nextVid.currentTime = targetSourceStart;
                } catch {
                  // ignore
                }
              }
              if (nextVid.paused) {
                nextVid.play().catch(() => {});
              }
            }
            activeClipIdRef.current = nextClip.id;
          }
        } else if (vid.ended) {
          const expectedLocal = timelineToClipSourceTime(clip, effectiveTimelineTime);
          const vidDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
          if (vidDur > 0 && expectedLocal < vidDur - 0.15 && now - lastPlayNudgeAt > 350) {
            lastPlayNudgeAt = now;
            wakeUpVideoElement(vid, expectedLocal, true, false);
          } else {
            nextTime = currentTimeRef.current + deltaSec;
          }
        } else if (vid.paused && !vid.ended && currentTimeRef.current < duration - 0.1) {
          // Recover automatically if Chromium/browser momentarily paused the decoder during an effect, seek, or tab switch
          if (now - lastPlayNudgeAt > 350) {
            lastPlayNudgeAt = now;
            if (vid.readyState < 2) {
              const expectedLocal = timelineToClipSourceTime(clip, effectiveTimelineTime);
              wakeUpVideoElement(vid, expectedLocal, true, false);
            } else {
              vid.play().catch(() => {});
            }
          }
        } else if (vid.readyState === 0 && vid.networkState === HTMLMediaElement.NETWORK_EMPTY) {
          if (now - lastPlayNudgeAt > 500) {
            lastPlayNudgeAt = now;
            const expectedLocal = timelineToClipSourceTime(clip, effectiveTimelineTime);
            wakeUpVideoElement(vid, expectedLocal, true, true);
          }
        }
      } else {
        // Explainer without audio
        nextTime = currentTimeRef.current + deltaSec;
      }

      if (nextTime >= duration) {
        if (isExporting) {
          currentTimeRef.current = duration;
          recordEmittedPlaybackTime(duration);
          safeDrawFrame();
          onExportFrameRenderedRef?.current?.(duration);
          onTimeUpdate(duration);
          if (onExportPlaybackEnded) {
            onExportPlaybackEnded();
          }
          return false;
        }
        currentTimeRef.current = 0;
        triggeredSfxKeysRef.current.clear();
        lastSfxTimeRef.current = 0;
        recordEmittedPlaybackTime(0);
        syncHeaderBrollTitle(0);
        onTimeUpdate(0);
        onTogglePlay();
        safeDrawFrame();
        return false;
      }

      // Trigger Auto-Sync / Manual Transition SFX during live preview (export mixes SFX directly in ExportModal)
      if (!isExporting && !isMutedRef.current) {
        const prevT = lastSfxTimeRef.current;
        const hitBoundary = (targetStart: number) =>
          (prevT < targetStart && nextTime >= targetStart) ||
          (targetStart === 0 && prevT === 0 && nextTime >= 0 && nextTime < 0.25);

        for (const clip of clipsToUse) {
          if (!clip.sfxType || clip.sfxType === 'none') continue;
          const key = `v1:${clip.id}`;
          if (!triggeredSfxKeysRef.current.has(key) && hitBoundary(clip.startSec)) {
            triggeredSfxKeysRef.current.add(key);
            playSfxLive(clip.sfxType, clip.sfxVolume ?? 0.75);
          }
        }
        for (const br of brollsRef.current) {
          if (!br.sfxType || br.sfxType === 'none') continue;
          const key = `broll:${br.id}`;
          if (!triggeredSfxKeysRef.current.has(key) && hitBoundary(br.startSec)) {
            triggeredSfxKeysRef.current.add(key);
            playSfxLive(br.sfxType, br.sfxVolume ?? 0.75);
          }
        }
      }
      lastSfxTimeRef.current = nextTime;

      currentTimeRef.current = nextTime;
      syncBrollVideos(nextTime, true);
      syncOverlayVideos(nextTime, true);

      // Paint synchronized video/overlay frame (cap animated draft B-Roll overlay to ~33fps so hardware video never stalls)
      const isAnimatedBrollNow = brollsRef.current.some(
        (b) =>
          (b.type === 'documentary' || b.type === 'video') &&
          nextTime >= b.startSec &&
          nextTime <= b.startSec + b.duration
      );
      const hasOverlayVideoNow = overlayTracksRef.current.some(
        (tr) =>
          tr.visible &&
          (tr.clips || []).some((c) => nextTime >= c.startSec && nextTime < c.startSec + c.duration)
      );
      if (
        isExporting ||
        hasOverlayVideoNow ||
        !isAnimatedBrollNow ||
        draftBrollIntervalMs === 0 ||
        now - lastBrollDrawAt >= draftBrollIntervalMs
      ) {
        if (isAnimatedBrollNow) lastBrollDrawAt = now;
        safeDrawFrame();
        if (isExporting) {
          onExportFrameRenderedRef?.current?.(nextTime);
        }
      }

      // Throttle React timeline/timecode & header B-Roll title updates so React never stutters video decode
      if (now - lastStateUpdateTimeRef.current >= uiThrottleMs) {
        lastStateUpdateTimeRef.current = now;
        recordEmittedPlaybackTime(nextTime);
        syncHeaderBrollTitle(nextTime);
        onTimeUpdate(nextTime);
      }

      return true;
    };

    const scheduleNext = () => {
      if (cancelled) return;
      clearPendingCallbacks();

      const now = performance.now();
      const t = currentTimeRef.current;
      const hasAnimatedBrollNow = brollsRef.current.some(
        (b) =>
          (b.type === 'documentary' || b.type === 'video' || (b.transitionIn && b.transitionIn !== 'none')) &&
          t >= b.startSec - 0.15 &&
          t <= b.startSec + b.duration + 0.15
      );
      const hasActiveOverlayVideoNow = overlayTracksRef.current.some(
        (tr) =>
          tr.visible &&
          (tr.clips || []).some((c) => t >= c.startSec - 0.15 && t <= c.startSec + c.duration + 0.15)
      );
      const { clip: clipNow } = findClipAtTime(t);
      const hasActiveV1Transition = Boolean(
        clipNow.transitionIn &&
          clipNow.transitionIn !== 'none' &&
          t >= clipNow.startSec - 0.06 &&
          t <= clipNow.startSec + (clipNow.transitionDuration ?? 0.38) + 0.08
      );
      const hasActiveV1CameraMotion = Boolean(
        clipNow.cameraMotion && clipNow.cameraMotion.type !== 'none'
      );

      if (
        !isExporting &&
        !isExplainerActive &&
        !hasAnimatedBrollNow &&
        !hasActiveOverlayVideoNow &&
        !hasActiveV1Transition &&
        !hasActiveV1CameraMotion &&
        now >= Math.max(forceRafUntil, forceRafUntilRef.current)
      ) {
        const activeVid = getVideoForClip(clipNow) as VideoWithRvfc | null;
        if (
          activeVid &&
          !activeVid.paused &&
          !activeVid.ended &&
          activeVid.readyState >= 2 &&
          typeof activeVid.requestVideoFrameCallback === 'function'
        ) {
          rvfcVideo = activeVid;
          rvfcId = activeVid.requestVideoFrameCallback((cbNow, meta) => {
            rvfcId = null;
            rvfcVideo = null;
            if (stepClockAndRender(cbNow, meta?.mediaTime)) {
              scheduleNext();
            }
          });
          return;
        }
      }

      rafId = requestAnimationFrame((cbNow) => {
        rafId = null;
        if (stepClockAndRender(cbNow)) {
          scheduleNext();
        }
      });
    };

    const getDecodedFrameCount = (vid: HTMLVideoElement): number | null => {
      if (typeof vid.getVideoPlaybackQuality === 'function') {
        const q = vid.getVideoPlaybackQuality();
        if (q && typeof q.totalVideoFrames === 'number') {
          return q.totalVideoFrames;
        }
      }
      const legacy = (vid as HTMLVideoElement & { webkitDecodedFrameCount?: number })
        .webkitDecodedFrameCount;
      return typeof legacy === 'number' ? legacy : null;
    };

    // Robust Stall / Occlusion / Frozen-Decoder Watchdog:
    // - Pauses cleanly while document.hidden === true so background tabs never corrupt rVFC/rAF.
    // - Detects Chromium frozen video tracks (audio/clock advancing with 0 new decoded video frames) and auto-recovers!
    const watchdogId = window.setInterval(() => {
      if (cancelled) return;
      if (document.hidden && !isExporting) {
        lastTimestamp = performance.now();
        lastFrameTickAt = lastTimestamp;
        lastDecodedFrameAdvanceAt = lastTimestamp;
        return;
      }
      const now = performance.now();

      // Hardware Frozen-Frame Detector (catches "moving like a still image" after tab switch or GPU eviction)
      if (!(isExplainerActive && layoutSettings.type === 'solo') && currentTimeRef.current < duration - 0.15) {
        const { clip: clipNow } = findClipAtTime(currentTimeRef.current);
        const activeVid = getVideoForClip(clipNow);
        if (
          activeVid &&
          activeVid.getAttribute('src')?.trim() &&
          !activeVid.error &&
          activeVid.networkState !== HTMLMediaElement.NETWORK_NO_SOURCE
        ) {
          if (activeVid !== lastTrackedVid) {
            lastTrackedVid = activeVid;
            lastDecodedFrameCount = getDecodedFrameCount(activeVid) ?? -1;
            lastDecodedFrameAdvanceAt = now;
            frozenRecoveryStrikes = 0;
          } else if (!activeVid.paused && !activeVid.ended && activeVid.readyState >= 2) {
            const count = getDecodedFrameCount(activeVid);
            if (count !== null) {
              if (count > lastDecodedFrameCount) {
                lastDecodedFrameCount = count;
                lastDecodedFrameAdvanceAt = now;
                frozenRecoveryStrikes = 0;
              } else if (now - lastDecodedFrameAdvanceAt > 950) {
                frozenRecoveryStrikes += 1;
                lastDecodedFrameAdvanceAt = now;
                const expectedLocal = timelineToClipSourceTime(
                  clipNow,
                  currentTimeRef.current
                );
                const hardReload = frozenRecoveryStrikes >= 2;
                forceRafUntil = now + 900;
                forceRafUntilRef.current = forceRafUntil;
                wakeUpVideoElement(activeVid, expectedLocal, true, hardReload);
                if (hardReload) {
                  frozenRecoveryStrikes = 0;
                }
              }
            }
          }
        }
      }

      if (rvfcId !== null && rvfcVideo) {
        const rvfcSilent = now - lastFrameTickAt > 200;
        if (rvfcVideo.ended || rvfcVideo.paused || rvfcSilent) {
          if (rvfcVideo.paused && !rvfcVideo.ended && currentTimeRef.current < duration - 0.1) {
            lastPlayNudgeAt = now;
            rvfcVideo.play().catch(() => {});
          }
          if (rvfcSilent) {
            forceRafUntil = now + 600;
          }
          clearPendingCallbacks();
          if (stepClockAndRender(now)) {
            scheduleNext();
          }
          return;
        }
      }

      // Safety net: if neither rAF nor rVFC is pending while playing, re-arm immediately
      if (rafId === null && rvfcId === null) {
        if (stepClockAndRender(now)) {
          scheduleNext();
        }
      }
    }, 150);

    scheduleNext();

    return () => {
      cancelled = true;
      window.clearInterval(watchdogId);
      clearPendingCallbacks();
    };
  }, [
    isPlaying,
    isExporting,
    onExportPlaybackEnded,
    duration,
    previewQuality,
    isExplainerActive,
    explainerProject?.audioUrl,
    layoutSettings.type,
    videoClips,
    videoUrl,
    clipsToUse,
    findClipAtTime,
    getVideoForClip,
    syncBrollVideos,
    syncOverlayVideos,
    wakeUpVideoElement,
    recordEmittedPlaybackTime,
    audioRef,
    onTimeUpdate,
    onTogglePlay,
  ]);

  // Handle Audio Ducking on primary video (keep voice loud when BGM is active; only attenuate video if no BGM)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = bgmTrack ? 1.0 : audioDucking ? 0.35 : 1.0;
  }, [audioDucking, bgmTrack, videoRef]);

  // Determine whether the AI Narrator is actively speaking at current playhead for -10 dB BGM Auto-Ducking
  const isNarratorAudibleAtPlayhead = Boolean(
    narratorTrack?.url &&
      !narratorTrack.muted &&
      narratorTrack.volume > 0 &&
      currentTime >= Math.max(0, narratorTrack.startSec - 0.05) &&
      currentTime <= narratorTrack.startSec + Math.max(0.2, narratorTrack.duration) + 0.05
  );

  // Handle Real BGM Volume, Mute, and Automatic -10 dB Auto-Ducking when Narrator is active
  // (muted during export since ExportModal mixes BGM + Narrator directly into WebAudio)
  useEffect(() => {
    const bgmEl = bgmAudioRef.current;
    if (!bgmEl || !bgmTrack) return;
    const manualDuck = audioDucking ? 0.35 : 1.0;
    const narratorAutoDuck = isNarratorAudibleAtPlayhead ? 0.316 : 1.0; // -10 dB ≈ 0.3162 linear gain
    const duckMultiplier = Math.min(manualDuck, narratorAutoDuck);
    bgmEl.volume = Math.max(0, Math.min(1, bgmTrack.volume * duckMultiplier));
    bgmEl.muted = isExporting || isMuted || bgmTrack.muted;
    bgmEl.loop = Boolean(bgmTrack.loop);
  }, [bgmTrack, audioDucking, isNarratorAudibleAtPlayhead, isMuted, isExporting]);

  // Sync Real BGM Play/Pause with Timeline Playback
  useEffect(() => {
    const bgmEl = bgmAudioRef.current;
    if (!bgmEl || !bgmTrack?.url) return;

    const bgmDur =
      bgmEl.duration && Number.isFinite(bgmEl.duration) && bgmEl.duration > 0
        ? bgmEl.duration
        : bgmTrack.duration || 30;
    const t = currentTimeRef.current;

    if (isPlaying && !isExporting) {
      if (!bgmTrack.loop && t >= bgmDur) {
        bgmEl.pause();
        return;
      }
      const targetPos = bgmTrack.loop ? t % bgmDur : Math.min(bgmDur, Math.max(0, t));
      if (Math.abs(bgmEl.currentTime - targetPos) > 0.25) {
        try {
          bgmEl.currentTime = targetPos;
        } catch {
          // ignore before metadata loaded
        }
      }
      bgmEl.play().catch(() => {});
    } else {
      bgmEl.pause();
    }
  }, [isPlaying, isExporting, bgmTrack?.url, bgmTrack?.loop, bgmTrack?.duration]);

  // Sync Real BGM Seek Position when user scrubs timeline
  useEffect(() => {
    const bgmEl = bgmAudioRef.current;
    if (!bgmEl || !bgmTrack?.url) return;
    if (
      isPlaying &&
      (emittedPlaybackTimesRef.current.has(currentTime) ||
        Math.abs(currentTime - lastEmittedTimeRef.current) < 0.5)
    ) {
      return;
    }
    const bgmDur =
      bgmEl.duration && Number.isFinite(bgmEl.duration) && bgmEl.duration > 0
        ? bgmEl.duration
        : bgmTrack.duration || 30;
    const targetPos = bgmTrack.loop
      ? currentTime % Math.max(0.5, bgmDur)
      : Math.min(bgmDur, Math.max(0, currentTime));
    if (Math.abs(bgmEl.currentTime - targetPos) > 0.2) {
      try {
        bgmEl.currentTime = targetPos;
      } catch {
        // ignore before metadata loaded
      }
    }
  }, [currentTime, isPlaying, bgmTrack?.url, bgmTrack?.loop, bgmTrack?.duration]);

  // Handle Timeline Caption Narrator AI Volume (0 - 150% via WebAudio GainNode when > 100%) & Mute
  // CRITICAL: During export, force gain = 0 AND pause/mute preview <audio> so ONLY ExportModal's single graph plays!
  useEffect(() => {
    const narEl = narratorAudioRef.current;
    if (!narEl || !narratorTrack) return;
    const targetGain = Math.max(0, Math.min(1.5, narratorTrack.volume));
    const shouldSilence = isExporting || isMuted || narratorTrack.muted;
    narEl.muted = shouldSilence;

    if (shouldSilence) {
      if (isExporting && !narEl.paused) {
        narEl.pause();
      }
      if (narratorGainNodeRef.current && narratorSourceBoundElRef.current === narEl) {
        narratorGainNodeRef.current.gain.value = 0;
      }
      narEl.volume = 0;
      return;
    }

    if (targetGain > 1.0) {
      try {
        if (!narratorGainNodeRef.current || narratorSourceBoundElRef.current !== narEl) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = narratorAudioCtxRef.current || new AudioCtx();
            narratorAudioCtxRef.current = ctx;
            const src = ctx.createMediaElementSource(narEl);
            const gain = ctx.createGain();
            src.connect(gain);
            gain.connect(ctx.destination);
            narratorGainNodeRef.current = gain;
            narratorSourceBoundElRef.current = narEl;
          }
        }
        if (narratorGainNodeRef.current) {
          if (narratorAudioCtxRef.current?.state === 'suspended') {
            narratorAudioCtxRef.current.resume().catch(() => {});
          }
          narEl.volume = 1.0;
          narratorGainNodeRef.current.gain.value = targetGain;
          return;
        }
      } catch {
        // Fallback to standard HTMLAudioElement volume capped at 1.0
      }
    }

    if (narratorGainNodeRef.current && narratorSourceBoundElRef.current === narEl) {
      narratorGainNodeRef.current.gain.value = targetGain;
      narEl.volume = 1.0;
    } else {
      narEl.volume = Math.max(0, Math.min(1, targetGain));
    }
  }, [narratorTrack, isMuted, isExporting]);

  // Clean up narrator WebAudio context on unmount to prevent AudioContext leaks
  useEffect(() => {
    return () => {
      if (narratorAudioCtxRef.current) {
        narratorAudioCtxRef.current.close().catch(() => {});
        narratorAudioCtxRef.current = null;
      }
      narratorGainNodeRef.current = null;
      narratorSourceBoundElRef.current = null;
    };
  }, []);

  // Sync Timeline Caption Narrator AI Play/Pause & Window Entry/Exit (strictly disabled during export)
  useEffect(() => {
    const narEl = narratorAudioRef.current;
    if (!narEl || !narratorTrack?.url) return;

    const narStart = Math.max(0, narratorTrack.startSec || 0);
    const narDur =
      narEl.duration && Number.isFinite(narEl.duration) && narEl.duration > 0
        ? narEl.duration
        : Math.max(0.2, narratorTrack.duration || 1);
    const localPos = currentTime - narStart;
    const withinWindow = localPos >= -0.05 && localPos < narDur - 0.02;

    if (!isPlaying || isExporting || !withinWindow) {
      if (!narEl.paused) narEl.pause();
      if (!isPlaying && !isExporting && withinWindow) {
        const clamped = Math.max(0, Math.min(narDur, localPos));
        if (Math.abs(narEl.currentTime - clamped) > 0.18) {
          try {
            narEl.currentTime = clamped;
          } catch {
            // ignore before metadata loaded
          }
        }
      }
      return;
    }

    const clamped = Math.max(0, Math.min(narDur, localPos));
    const isScrubbed =
      !emittedPlaybackTimesRef.current.has(currentTime) &&
      Math.abs(currentTime - lastEmittedTimeRef.current) >= 0.5;
    // Use generous 0.55s drift threshold during continuous playback so opening words never stutter/repeat
    if (narEl.paused || isScrubbed || Math.abs(narEl.currentTime - clamped) > 0.55) {
      try {
        narEl.currentTime = clamped;
      } catch {
        // ignore before metadata loaded
      }
    }
    if (narratorAudioCtxRef.current?.state === 'suspended') {
      narratorAudioCtxRef.current.resume().catch(() => {});
    }
    if (narEl.paused) {
      narEl.play().catch(() => {});
    }
  }, [currentTime, isPlaying, isExporting, narratorTrack?.url, narratorTrack?.startSec, narratorTrack?.duration]);

  // Handle swapping slots
  const handleSwapSlots = () => {
    onUpdateLayoutSettings({
      ...layoutSettings,
      swapSlots: !layoutSettings.swapSlots,
    });
  };

  // Handle changing split ratio (resize / perbesar)
  const handleCycleSplitRatio = () => {
    let nextRatio = 0.5;
    if (layoutSettings.splitRatio === 0.5) nextRatio = 0.65;
    else if (layoutSettings.splitRatio === 0.65) nextRatio = 0.35;
    else nextRatio = 0.5;

    onUpdateLayoutSettings({
      ...layoutSettings,
      splitRatio: nextRatio,
    });
  };

  // Handle resizing PIP (perbesar / perkecil)
  const handleCyclePipScale = () => {
    let nextScale = 0.35;
    if (layoutSettings.pipScale <= 0.25) nextScale = 0.38;
    else if (layoutSettings.pipScale <= 0.4) nextScale = 0.52;
    else if (layoutSettings.pipScale <= 0.55) nextScale = 0.65;
    else nextScale = 0.25;

    onUpdateLayoutSettings({
      ...layoutSettings,
      pipScale: nextScale,
    });
  };

  // Handle cycling PIP corner position
  const handleCyclePipPosition = () => {
    const positions: PipPosition[] = [
      'bottom-right',
      'bottom-left',
      'top-left',
      'top-right',
      'center',
    ];
    const currentIndex = positions.indexOf(layoutSettings.pipPosition);
    const nextIndex = (currentIndex + 1) % positions.length;
    onUpdateLayoutSettings({
      ...layoutSettings,
      pipPosition: positions[nextIndex],
    });
  };

  // Hardware-accelerated CSS filter during interactive preview (disabled during export since ctx.filter bakes it into pixels)
  const getCanvasCssFilter = (): string | undefined => {
    if (isExporting) return undefined;
    if (isExplainerActive && layoutSettings.type === 'solo') return undefined;
    return colorFilterCss || undefined;
  };

  // Compute exact maximum-fit pixel box for the chosen aspect ratio inside the stage (CapCut-style full height)
  const getFittedFrameStyle = (): React.CSSProperties => {
    const pad = 4;
    const availW = Math.max(120, stageSize.width - pad);
    const availH = Math.max(90, stageSize.height - pad);
    const targetRatio =
      aspectRatio === '9:16'
        ? 9 / 16
        : aspectRatio === '1:1'
        ? 1
        : aspectRatio === '4:5'
        ? 4 / 5
        : 16 / 9;

    if (stageSize.width === 0 || stageSize.height === 0) {
      return { width: '100%', height: '100%', maxHeight: '100%' };
    }

    if (availW / availH > targetRatio) {
      const h = Math.floor(availH);
      const w = Math.floor(h * targetRatio);
      return { width: `${w}px`, height: `${h}px` };
    }
    const w = Math.floor(availW);
    const h = Math.floor(w / targetRatio);
    return { width: `${w}px`, height: `${h}px` };
  };

  const formatPlayerTime = (secs: number) => {
    const safe = Math.max(0, secs || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.floor((safe % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  const isLocalSource = videoUrl.startsWith('blob:') || videoUrl.startsWith('data:');
  const shouldMuteMasterVideo = isExporting
    ? isExplainerActive && layoutSettings.type === 'solo' && Boolean(explainerProject?.audioUrl)
    : isMuted || (isExplainerActive && Boolean(explainerProject?.audioUrl));

  const hasVisibleOverlayClips = overlayVideoTracks.some(
    (tr) => tr.visible && (tr.clips || []).length > 0
  );

  // Hardware Direct Video Preview is active whenever solo primary video is previewing unrotated (never during Export/Split/PIP/Explainer/Rotation/Multi-Track Video)
  const isDirectHardwarePreview =
    !isExporting &&
    !isExplainerActive &&
    !hasVisibleOverlayClips &&
    layoutSettings.type === 'solo' &&
    Boolean(videoUrl) &&
    (!activeClip || (activeClip.sourceUrl === videoUrl && (activeClip.rotation || 0) === 0));

  // GPU-composited color tint CSS color for Direct Hardware Preview (zero Canvas 2D draw calls!)
  const directPreviewTintBg =
    filterSettings.filter === 'cinematic-teal'
      ? 'rgba(6, 182, 212, 0.06)'
      : filterSettings.filter === 'cyberpunk'
      ? 'rgba(168, 85, 247, 0.11)'
      : filterSettings.filter === 'vintage'
      ? 'rgba(251, 191, 36, 0.09)'
      : filterSettings.filter === 'warm'
      ? 'rgba(251, 146, 60, 0.08)'
      : null;

  return (
    <div className="flex flex-col w-full h-full bg-[#16181d] select-none overflow-hidden">

      {/* Hidden AI Explainer Voiceover Audio Element (strictly muted during export so single WebAudio graph renders cleanly) */}
      {explainerProject?.audioUrl && (
        <audio
          ref={audioRef}
          src={explainerProject.audioUrl}
          muted={isExporting || isMuted}
          onLoadedMetadata={() => {
            if (audioRef.current && audioRef.current.duration > 0 && onExplainerAudioDuration) {
              onExplainerAudioDuration(audioRef.current.duration);
            }
          }}
          className="hidden"
        />
      )}

      {/* Hidden Real Background Music (BGM) Audio Element */}
      {bgmTrack?.url && (
        <audio
          ref={bgmAudioRef}
          src={bgmTrack.url}
          loop={bgmTrack.loop}
          preload="auto"
          className="hidden"
        />
      )}

      {/* Hidden Timeline Caption AI Narrator Audio Element */}
      {narratorTrack?.url && (
        <audio
          ref={narratorAudioRef}
          src={narratorTrack.url}
          preload="auto"
          className="hidden"
        />
      )}

      {/* CapCut-style Slim Pemutar Header Bar */}
      <div className="h-9 px-3 bg-[#16181d] flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex items-center gap-2 min-w-0 text-zinc-400">
          <span className="font-semibold text-zinc-200 whitespace-nowrap">Pemutar</span>
          {isExplainerActive && (
            <>
              <span className="text-zinc-700">·</span>
              <span className="text-emerald-400 font-medium truncate">AI Explainer</span>
            </>
          )}
          {layoutSettings.type !== 'solo' && (
            <>
              <span className="text-zinc-700">·</span>
              <span className="text-cyan-400 capitalize truncate">
                {layoutSettings.type.replace('-', ' ')}
              </span>
            </>
          )}
          {activeBrollTitle && (
            <>
              <span className="text-zinc-700 hidden sm:inline">·</span>
              <span className="text-amber-300 truncate hidden sm:inline">
                B-Roll: {activeBrollTitle}
              </span>
            </>
          )}
        </div>

        {/* Right: Multi-slot layout quick actions + Preview Quality Dropdown */}
        <div className="flex items-center gap-1.5 shrink-0">
          {layoutSettings.type !== 'solo' && (
            <div className="hidden sm:flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={handleSwapSlots}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  layoutSettings.swapSlots
                    ? 'bg-cyan-400 text-black'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
                title="Tukar posisi Slot 1 & Slot 2"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Tukar</span>
              </button>
              {layoutSettings.type.startsWith('split') && (
                <button
                  type="button"
                  onClick={handleCycleSplitRatio}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-mono tabular-nums cursor-pointer"
                  title="Ubah rasio pembagian split"
                >
                  {Math.round(layoutSettings.splitRatio * 100)}:{100 - Math.round(layoutSettings.splitRatio * 100)}
                </button>
              )}
              {layoutSettings.type === 'pip' && (
                <>
                  <button
                    type="button"
                    onClick={handleCyclePipScale}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-mono tabular-nums cursor-pointer"
                    title="Ubah ukuran PIP"
                  >
                    {Math.round(layoutSettings.pipScale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={handleCyclePipPosition}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] cursor-pointer"
                    title="Pindah sudut PIP"
                  >
                    <Move className="w-3 h-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => onUpdateLayoutSettings({ ...layoutSettings, type: 'solo' })}
                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
                title="Kembali ke Solo"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Quality Selector Dropdown */}
          <div ref={qualityMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsQualityMenuOpen(!isQualityMenuOpen)}
              className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded bg-[#1c1f26] hover:bg-[#252932] border border-zinc-800 text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
              title="Kualitas Preview Video"
            >
              <Gauge className="w-3 h-3 text-cyan-400" />
              <span className="font-mono tabular-nums">
                {previewQuality === 'draft'
                  ? 'Draft'
                  : previewQuality === 'normal'
                  ? '720p'
                  : '1080p'}
              </span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {isQualityMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-56 p-1.5 bg-[#181b22] border border-zinc-700/80 rounded-lg shadow-2xl z-50 text-xs">
                <div className="px-2 py-1 text-[11px] text-zinc-400 font-medium border-b border-zinc-800 mb-1">
                  Kualitas Preview
                </div>
                {([
                  { id: 'draft', label: 'Draft (Ringan)', desc: 'Paling mulus untuk laptop/HP' },
                  { id: 'normal', label: 'Normal (720p)', desc: 'Seimbang & responsif' },
                  { id: 'high', label: 'Tinggi (1080p)', desc: 'Detail maksimal sebelum ekspor' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onPreviewQualityChange(opt.id);
                      setIsQualityMenuOpen(false);
                    }}
                    className={`w-full flex items-start gap-2 p-2 rounded-md text-left transition-colors cursor-pointer ${
                      previewQuality === opt.id
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="mt-0.5 w-3.5 h-3.5 shrink-0">
                      {previewQuality === opt.id && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                    </div>
                    <div>
                      <div className="font-semibold text-xs">{opt.label}</div>
                      <p className="text-[10px] text-zinc-400 leading-snug">{opt.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Unobstructed Full-Fit Video Stage */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 w-full flex items-center justify-center bg-[#121317] relative overflow-hidden"
      >
        <div
          style={getFittedFrameStyle()}
          className="relative bg-black rounded-sm overflow-hidden shadow-2xl ring-1 ring-zinc-800/70 flex items-center justify-center"
        >
          {/* Offscreen DOM host for multi-clip & Video B-Roll elements (non-zero opacity behind canvas prevents Chromium background-tab video-track suspension!) */}
          <div
            ref={offscreenVideosHostRef}
            aria-hidden="true"
            className="absolute bottom-0 right-0 w-8 h-8 opacity-[0.004] pointer-events-none overflow-hidden z-0"
          />

          {/* Single Persistent Hardware Video Element inside GPU zoom wrapper:
              - Visible directly on GPU hardware plane during solo preview (zero-copy, silky smooth on phones & laptops!)
              - Kept DOM-visible at 0.4% opacity behind opaque z-[2] canvas during Export / Split / PIP / Rotation so Chromium NEVER disables its video track on tab switch */}
          <div
            ref={videoZoomWrapRef}
            className={
              isVideoTrackHidden
                ? 'absolute w-px h-px opacity-0 pointer-events-none'
                : isDirectHardwarePreview
                ? 'absolute inset-0 w-full h-full pointer-events-none will-change-transform'
                : 'absolute inset-0 w-full h-full opacity-[0.004] pointer-events-none z-0'
            }
          >
            <video
              ref={videoRef}
              src={videoUrl && videoUrl.trim() ? videoUrl : undefined}
              crossOrigin={isLocalSource ? undefined : 'anonymous'}
              playsInline
              preload="auto"
              muted={shouldMuteMasterVideo}
              onLoadedMetadata={handleLoadedMetadata}
              onLoadedData={() => drawFrameRef.current()}
              onCanPlay={() => drawFrameRef.current()}
              onSeeked={() => drawFrameRef.current()}
              style={isDirectHardwarePreview && !isVideoTrackHidden ? { filter: getCanvasCssFilter() } : undefined}
              className="w-full h-full object-cover block pointer-events-none"
            />
          </div>

          {/* Pure GPU CSS Color Tint & Vignette Overlays during Direct Hardware Preview (0 Canvas 2D cost!) */}
          {isDirectHardwarePreview && !isVideoTrackHidden && directPreviewTintBg && (
            <div
              className="absolute inset-0 pointer-events-none z-[1]"
              style={{ backgroundColor: directPreviewTintBg }}
            />
          )}
          {isDirectHardwarePreview && !isVideoTrackHidden && filterSettings.vignette > 0 && (
            <div
              className="absolute inset-0 pointer-events-none z-[1]"
              style={{
                background: `radial-gradient(circle, rgba(0,0,0,0) 42%, rgba(0,0,0,${Math.min(
                  0.75,
                  filterSettings.vignette
                )}) 100%)`,
              }}
            />
          )}

          {/* Overlay Canvas (transparent in Direct Hardware Preview; full compositor in Export / Split / PIP / Explainer) */}
          <canvas
            ref={canvasRef}
            style={isDirectHardwarePreview ? undefined : { filter: getCanvasCssFilter() }}
            className="relative z-[2] w-full h-full object-contain cursor-pointer block"
            onClick={onTogglePlay}
          />

          {/* Optional MARKETEAM 9:16 Safe-Zone Guide Overlay (pointer-events-none, default OFF, never exported) */}
          {isSafeZone916Active && !isExporting && aspectRatio === '9:16' && (
            <div
              className="absolute inset-0 pointer-events-none z-[5] select-none overflow-hidden"
              aria-hidden="true"
            >
              {/* Top Hazard Zone (13.5%) */}
              <div
                className="absolute left-0 right-0 top-0 bg-rose-500/12 border-b border-dashed border-rose-400/65 flex items-end justify-center pb-0.5"
                style={{ height: `${MARKETEAM_SAFE_ZONE_9_16.topHazardPct}%` }}
              >
                <span className="text-[8px] font-mono font-semibold tracking-wide text-rose-200/90 bg-black/55 px-1 rounded">
                  ATAS {MARKETEAM_SAFE_ZONE_9_16.topHazardPct}%
                </span>
              </div>

              {/* Bottom Hazard Zone (24.0%) */}
              <div
                className="absolute left-0 right-0 bottom-0 bg-rose-500/14 border-t border-dashed border-rose-400/65 flex items-start justify-center pt-0.5"
                style={{ height: `${MARKETEAM_SAFE_ZONE_9_16.bottomHazardPct}%` }}
              >
                <span className="text-[8px] font-mono font-semibold tracking-wide text-rose-200/90 bg-black/55 px-1 rounded">
                  CAPTION &amp; UI BAWAH {MARKETEAM_SAFE_ZONE_9_16.bottomHazardPct}%
                </span>
              </div>

              {/* Right Hazard Zone (16.5%) */}
              <div
                className="absolute right-0 bg-amber-500/12 border-l border-dashed border-amber-400/65 flex items-center justify-center"
                style={{
                  width: `${MARKETEAM_SAFE_ZONE_9_16.rightHazardPct}%`,
                  top: `${MARKETEAM_SAFE_ZONE_9_16.topHazardPct}%`,
                  bottom: `${MARKETEAM_SAFE_ZONE_9_16.bottomHazardPct}%`,
                }}
              >
                <span className="text-[8px] font-mono font-semibold text-amber-200/90 bg-black/55 px-1 rounded -rotate-90 whitespace-nowrap">
                  IKON {MARKETEAM_SAFE_ZONE_9_16.rightHazardPct}%
                </span>
              </div>

              {/* Safe Text Box (top 22.0%, bottom 25.5%, left 8.0%, right 16.5%) */}
              <div
                className="absolute border border-dashed border-emerald-400/80 bg-emerald-400/[0.04] rounded-sm"
                style={{
                  top: `${MARKETEAM_SAFE_ZONE_9_16.safeBox.topPct}%`,
                  bottom: `${MARKETEAM_SAFE_ZONE_9_16.safeBox.bottomPct}%`,
                  left: `${MARKETEAM_SAFE_ZONE_9_16.safeBox.leftPct}%`,
                  right: `${MARKETEAM_SAFE_ZONE_9_16.safeBox.rightPct}%`,
                }}
              >
                <span className="absolute top-1 left-1 text-[8px] font-mono font-bold tracking-wide text-emerald-300 bg-black/65 px-1 py-0.5 rounded">
                  SAFE-ZONE TEKS
                </span>
              </div>
            </div>
          )}

          {/* Discreet Center Play Overlay only when paused (shifted above caption zone on 9:16) */}
          {!isPlaying && (
            <button
              type="button"
              onClick={onTogglePlay}
              className={`absolute ${
                aspectRatio === '9:16'
                  ? 'top-[32%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12'
                  : 'inset-0 m-auto w-12 h-12 sm:w-14 sm:h-14'
              } rounded-full bg-black/50 hover:bg-cyan-400 text-white hover:text-black border border-white/20 hover:border-cyan-300 flex items-center justify-center shadow-xl transition-all backdrop-blur-sm cursor-pointer z-10`}
              title="Putar Video (Spasi)"
              aria-label="Putar Video"
            >
              <Play
                className={`${
                  aspectRatio === '9:16' ? 'w-5 h-5' : 'w-5 h-5 sm:w-6 sm:h-6'
                } fill-current translate-x-0.5`}
              />
            </button>
          )}
        </div>
      </div>

      {/* CapCut-style 3-Zone Bottom Transport Bar (Left Timecode | Center Play | Right Ratio & Layout) */}
      <div className="h-10 px-2 sm:px-3 bg-[#16181d] flex items-center justify-between gap-1 sm:gap-2 shrink-0 text-xs relative overflow-hidden">
        {/* Left: Timecode */}
        <div className="font-mono tabular-nums text-[10px] sm:text-[11px] flex items-center gap-0.5 sm:gap-1 shrink-0">
          <span className="text-cyan-400 font-semibold">{formatPlayerTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatPlayerTime(duration)}</span>
        </div>

        {/* Center: Rewind / Play-Pause / FastForward (matching CapCut center transport bar) */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onTimeUpdate(Math.max(0, Number((currentTime - 5).toFixed(2))))}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md hover:bg-zinc-800 text-zinc-300 hover:text-cyan-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Mundur 5 detik"
            aria-label="Mundur 5 detik"
          >
            <Rewind className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-md hover:bg-zinc-800 text-zinc-100 hover:text-cyan-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[1px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onTimeUpdate(Math.min(duration || 15, Number((currentTime + 5).toFixed(2))))}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md hover:bg-zinc-800 text-zinc-300 hover:text-cyan-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Maju 5 detik"
            aria-label="Maju 5 detik"
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Audio Mute + Aspect Ratio + Quick Default/Vertical Toggle */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            className={`p-1 sm:p-1.5 rounded-md transition-colors cursor-pointer ${
              isMuted
                ? 'bg-rose-500/15 text-rose-400'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
            title={isMuted ? 'Nyalakan Suara' : 'Bisukan Suara'}
            aria-label={isMuted ? 'Nyalakan Suara' : 'Bisukan Suara'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {onRotateActiveVideo && (
            <button
              type="button"
              onClick={onRotateActiveVideo}
              className={`px-1.5 sm:px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                activeClip?.rotation
                  ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-300'
                  : 'bg-[#0e1014] hover:bg-zinc-800 border-zinc-700/80 text-zinc-300 hover:text-cyan-400'
              }`}
              title="Putar Video 90° (Otomatis tukar rasio 16:9 ⇄ 9:16)"
              aria-label="Putar Video 90 derajat"
            >
              <RotateCw className="w-3 h-3 shrink-0" />
              {activeClip?.rotation ? (
                <span className="font-mono tabular-nums">{activeClip.rotation}°</span>
              ) : (
                <span className="hidden sm:inline font-mono tabular-nums">Putar</span>
              )}
            </button>
          )}

          {/* Lightweight 9:16 Safe-Zone Guide Toggle (default OFF) */}
          <button
            type="button"
            onClick={handleToggleSafeZone}
            className={`px-1.5 py-1 rounded-md border text-[10px] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              isSafeZone916Active
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-[#0e1014] hover:bg-zinc-800 border-zinc-700/80 text-zinc-400 hover:text-zinc-200'
            }`}
            title={
              aspectRatio === '9:16'
                ? isSafeZone916Active
                  ? 'Matikan panduan Safe-Zone 9:16 MARKETEAM'
                  : 'Tampilkan panduan Safe-Zone 9:16 Reels/TikTok (tidak ikut terekspor)'
                : 'Panduan Safe-Zone 9:16 (aktif terlihat saat rasio 9:16 dipilih)'
            }
          >
            <Shield className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">Safe-Zone 9:16</span>
          </button>

          {onSelectAspectRatio && (
            <select
              value={aspectRatio}
              onChange={(e) => onSelectAspectRatio(e.target.value as AspectRatio)}
              aria-label="Rasio Aspek"
              title="Ubah Rasio Aspek Video"
              className="bg-[#0e1014] hover:bg-zinc-800 border border-zinc-700/80 rounded px-1 sm:px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono text-cyan-400 font-semibold outline-none cursor-pointer"
            >
              <option value="16:9" className="bg-zinc-900 text-zinc-100">16:9</option>
              <option value="9:16" className="bg-zinc-900 text-zinc-100">9:16</option>
              <option value="1:1" className="bg-zinc-900 text-zinc-100">1:1</option>
              <option value="4:5" className="bg-zinc-900 text-zinc-100">4:5</option>
            </select>
          )}

          {onChangeWorkspaceLayout && (
            <button
              type="button"
              onClick={() =>
                onChangeWorkspaceLayout(workspaceLayout === 'default' ? 'vertical' : 'default')
              }
              className="hidden lg:flex p-1.5 rounded-md bg-[#0e1014] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-cyan-400 transition-colors cursor-pointer"
              title={
                workspaceLayout === 'default'
                  ? 'Pindah ke Tata Letak Vertikal (Pemutar tinggi penuh)'
                  : 'Kembali ke Tata Letak Default'
              }
            >
              {workspaceLayout === 'default' ? (
                <PanelRight className="w-3.5 h-3.5" />
              ) : (
                <LayoutPanelTop className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
