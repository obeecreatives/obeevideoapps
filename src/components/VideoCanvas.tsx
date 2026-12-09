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
} from '../types/editor';
import { renderExplainerBoard } from '../utils/explainerRenderer';
import { renderDocumentaryBroll } from '../utils/documentaryBrollRenderer';
import {
  Play,
  Pause,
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
} from 'lucide-react';
import { WorkspaceLayoutMode } from './Header';

interface VideoCanvasProps {
  videoUrl: string;
  videoClips?: VideoClip[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  aspectRatio: AspectRatio;
  workspaceLayout?: WorkspaceLayoutMode;
  onChangeWorkspaceLayout?: (mode: WorkspaceLayoutMode) => void;
  filterSettings: VideoFilterSettings;
  captions: CaptionItem[];
  brolls: BrollItem[];
  stickers: StickerOverlay[];
  zoomKeyframes: ZoomKeyframe[];
  audioDucking: boolean;
  layoutSettings: LayoutSettings;
  previewQuality: PreviewQuality;
  explainerProject?: ExplainerProject | null;
  onExplainerAudioDuration?: (dur: number) => void;
  onSelectAspectRatio?: (ratio: AspectRatio) => void;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onUpdateLayoutSettings: (settings: LayoutSettings) => void;
  onTimeUpdate: (time: number) => void;
  onDurationChange: (duration: number) => void;
  onTogglePlay: () => void;
  canvasRefOut?: React.RefObject<HTMLCanvasElement | null>;
  videoRefOut?: React.RefObject<HTMLVideoElement | null>;
  audioRefOut?: React.RefObject<HTMLAudioElement | null>;
}

export const VideoCanvas: React.FC<VideoCanvasProps> = ({
  videoUrl,
  videoClips,
  isPlaying,
  currentTime,
  duration,
  aspectRatio,
  workspaceLayout = 'default',
  onChangeWorkspaceLayout,
  filterSettings,
  captions,
  brolls,
  stickers,
  zoomKeyframes,
  audioDucking,
  layoutSettings,
  previewQuality,
  explainerProject,
  onExplainerAudioDuration,
  onSelectAspectRatio,
  onPreviewQualityChange,
  onUpdateLayoutSettings,
  onTimeUpdate,
  onDurationChange,
  onTogglePlay,
  canvasRefOut,
  videoRefOut,
  audioRefOut,
}) => {
  const localCanvasRef = useRef<HTMLCanvasElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localAudioRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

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
  const [activeCaptionText, setActiveCaptionText] = useState<string | null>(null);
  const [loadedImages, setLoadedImages] = useState<Map<string, HTMLImageElement>>(new Map());

  // Quality menu and Layout quick menu dropdown states
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);
  const [isLayoutMenuOpen, setIsLayoutMenuOpen] = useState(false);

  // Cached video elements for multi-clip / multi-slot playback
  const clipVideosMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  const currentTimeRef = useRef<number>(currentTime);
  const lastStateUpdateTimeRef = useRef<number>(0);

  // Keep internal ref in sync with prop
  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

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

  // Find active clip based on currentTime
  const activeClipIndex = useMemo(() => {
    const idx = clipsToUse.findIndex(
      (c) => currentTime >= c.startSec && currentTime < c.startSec + c.duration
    );
    return idx !== -1 ? idx : Math.max(0, clipsToUse.length - 1);
  }, [clipsToUse, currentTime]);

  const activeClip = clipsToUse[activeClipIndex] || clipsToUse[0];

  // Secondary clip for multi-slot templates (Split / PIP)
  const secondaryClip = useMemo(() => {
    if (clipsToUse.length > 1) {
      // Find clip other than activeClip or take clip 1
      const otherIdx = clipsToUse.findIndex((_, i) => i !== activeClipIndex);
      return otherIdx !== -1 ? clipsToUse[otherIdx] : clipsToUse[1] || clipsToUse[0];
    }
    // Fallback secondary video stream so split/PIP preview works immediately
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
  }, [clipsToUse, activeClipIndex, duration]);

  // Pre-instantiate and buffer video elements for each clip
  useEffect(() => {
    const allUrls = [
      ...clipsToUse.map((c) => c.sourceUrl),
      secondaryClip.sourceUrl,
      videoUrl,
    ];

    allUrls.forEach((url) => {
      if (url && !clipVideosMap.current.has(url)) {
        const v = document.createElement('video');
        v.crossOrigin = 'anonymous';
        v.playsInline = true;
        v.muted = isMuted;
        v.src = url;
        v.preload = 'auto';
        clipVideosMap.current.set(url, v);
      } else if (url) {
        const v = clipVideosMap.current.get(url);
        if (v) v.muted = isMuted;
      }
    });
  }, [clipsToUse, secondaryClip, videoUrl, isMuted]);

  // Helper to get active video element
  const getActiveVideo = useCallback((): HTMLVideoElement | null => {
    if (clipsToUse.length > 1) {
      return clipVideosMap.current.get(activeClip.sourceUrl) || videoRef.current;
    }
    return videoRef.current;
  }, [clipsToUse, activeClip, videoRef]);

  // Helper to get secondary video element for layouts
  const getSecondaryVideo = useCallback((): HTMLVideoElement | null => {
    return clipVideosMap.current.get(secondaryClip.sourceUrl) || null;
  }, [secondaryClip]);

  // Cache B-roll images (both standard image B-rolls and custom photo/newspaper images inside documentary B-rolls)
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
        if (!targetUrl.startsWith('data:')) {
          img.crossOrigin = 'anonymous';
        }
        img.src = targetUrl;
        img.onload = () => {
          setLoadedImages((prev) => new Map(prev).set(targetUrl, img));
        };
      }
    });
  }, [brolls, loadedImages]);

  // Synchronize play/pause for videos and AI Explainer voiceover audio
  useEffect(() => {
    const activeVid = getActiveVideo();
    const secVid = getSecondaryVideo();
    const expAudio = audioRef.current;

    if (isPlaying) {
      if (activeVid && !(isExplainerActive && layoutSettings.type === 'solo')) {
        activeVid.play().catch(() => {});
      }
      if (secVid && layoutSettings.type !== 'solo' && !isExplainerActive) {
        secVid.play().catch(() => {});
      }
      if (expAudio && isExplainerActive && explainerProject?.audioUrl) {
        if (Math.abs(expAudio.currentTime - currentTimeRef.current) > 0.35) {
          expAudio.currentTime = Math.min(
            currentTimeRef.current,
            Math.max(0, (expAudio.duration || duration) - 0.1)
          );
        }
        expAudio.play().catch(() => {});
      }
    } else {
      if (activeVid) activeVid.pause();
      if (secVid) secVid.pause();
      if (expAudio && !expAudio.paused) expAudio.pause();
      clipVideosMap.current.forEach((v) => {
        if (!v.paused) v.pause();
      });
    }
  }, [
    isPlaying,
    activeClip.sourceUrl,
    layoutSettings.type,
    isExplainerActive,
    explainerProject?.audioUrl,
    duration,
    getActiveVideo,
    getSecondaryVideo,
    audioRef,
  ]);

  // Synchronize seek/time
  useEffect(() => {
    const activeVid = getActiveVideo();
    const secVid = getSecondaryVideo();
    const expAudio = audioRef.current;

    if (activeVid && !(isExplainerActive && layoutSettings.type === 'solo')) {
      const clipLocalTime = Math.max(
        0,
        (currentTime - activeClip.startSec) * (activeClip.speed || 1) +
          (activeClip.sourceStartSec || 0)
      );
      if (Math.abs(activeVid.currentTime - clipLocalTime) > 0.3) {
        activeVid.currentTime = clipLocalTime;
      }
    }

    if (secVid && layoutSettings.type !== 'solo' && !isExplainerActive) {
      const secLocalTime = (currentTime * 1.05) % (secVid.duration || 15);
      if (Math.abs(secVid.currentTime - secLocalTime) > 0.5) {
        secVid.currentTime = secLocalTime;
      }
    }

    if (expAudio && isExplainerActive && explainerProject?.audioUrl) {
      const targetAudioTime = Math.min(
        Math.max(0, currentTime),
        Math.max(0, (expAudio.duration || duration) - 0.05)
      );
      if (Math.abs(expAudio.currentTime - targetAudioTime) > 0.35) {
        expAudio.currentTime = targetAudioTime;
      }
    }
  }, [
    currentTime,
    activeClip,
    layoutSettings.type,
    isExplainerActive,
    explainerProject?.audioUrl,
    duration,
    getActiveVideo,
    getSecondaryVideo,
    audioRef,
  ]);

  // Video event handlers for single master video
  const handleLoadedMetadata = () => {
    if (!isExplainerActive && clipsToUse.length <= 1 && videoRef.current) {
      const dur = videoRef.current.duration || 15;
      onDurationChange(dur);
    }
  };

  const handleTimeUpdate = () => {
    if (!isExplainerActive && clipsToUse.length <= 1 && videoRef.current) {
      const now = performance.now();
      // Throttle state update to max 20Hz (50ms) to prevent UI stutter
      if (now - lastStateUpdateTimeRef.current >= 45) {
        lastStateUpdateTimeRef.current = now;
        onTimeUpdate(videoRef.current.currentTime);
      }
    }
  };

  // High performance, stutter-free playback timer loop
  useEffect(() => {
    if (!isPlaying) return;

    let lastTimestamp = performance.now();
    let frameId: number;
    const throttleMs = previewQuality === 'draft' ? 65 : 45;

    const step = (now: number) => {
      const deltaSec = (now - lastTimestamp) / 1000;
      lastTimestamp = now;

      // When AI Explainer voiceover audio is actively playing, lock timeline directly to audio clock for zero drift!
      const expAudio = audioRef.current;
      let nextTime: number;
      if (
        isExplainerActive &&
        explainerProject?.audioUrl &&
        expAudio &&
        !expAudio.paused &&
        !expAudio.ended &&
        expAudio.currentTime > 0
      ) {
        nextTime = expAudio.currentTime;
      } else {
        nextTime = currentTimeRef.current + deltaSec;
      }

      if (nextTime >= duration) {
        currentTimeRef.current = 0;
        onTimeUpdate(0);
        onTogglePlay();
        return;
      }

      currentTimeRef.current = nextTime;

      // Throttle React state update to avoid overwhelming the React render tree
      if (now - lastStateUpdateTimeRef.current >= throttleMs) {
        lastStateUpdateTimeRef.current = now;
        onTimeUpdate(nextTime);
      }

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [
    isPlaying,
    duration,
    previewQuality,
    isExplainerActive,
    explainerProject?.audioUrl,
    audioRef,
    onTimeUpdate,
    onTogglePlay,
  ]);

  // Canvas dimensions based on aspect ratio AND preview quality mode
  const getCanvasDimensions = useCallback((): { width: number; height: number } => {
    // Quality multipliers:
    // Draft: low-res canvas for ultra-smooth 60fps even on low-end devices
    // Normal: 720p balanced crisp & fast
    // High: full 1080p studio
    if (previewQuality === 'draft') {
      switch (aspectRatio) {
        case '9:16':
          return { width: 450, height: 800 };
        case '1:1':
          return { width: 500, height: 500 };
        case '4:5':
          return { width: 480, height: 600 };
        case '16:9':
        default:
          return { width: 720, height: 405 };
      }
    }

    if (previewQuality === 'normal') {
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
  }, [aspectRatio, previewQuality]);

  // Reusable helper to draw a video covering a bounding rectangle
  const drawVideoCover = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      video: HTMLVideoElement | null,
      dx: number,
      dy: number,
      dWidth: number,
      dHeight: number,
      roundedRadius = 0
    ) => {
      if (!video || video.readyState < 2) {
        ctx.fillStyle = '#18181b';
        if (roundedRadius > 0) {
          ctx.beginPath();
          ctx.roundRect(dx, dy, dWidth, dHeight, roundedRadius);
          ctx.fill();
        } else {
          ctx.fillRect(dx, dy, dWidth, dHeight);
        }
        return;
      }

      const vWidth = video.videoWidth || 1920;
      const vHeight = video.videoHeight || 1080;
      const hRatio = dWidth / vWidth;
      const vRatio = dHeight / vHeight;
      const ratio = Math.max(hRatio, vRatio);

      const renderW = vWidth * ratio;
      const renderH = vHeight * ratio;
      const shiftX = dx + (dWidth - renderW) / 2;
      const shiftY = dy + (dHeight - renderH) / 2;

      ctx.save();
      ctx.beginPath();
      if (roundedRadius > 0) {
        ctx.roundRect(dx, dy, dWidth, dHeight, roundedRadius);
      } else {
        ctx.rect(dx, dy, dWidth, dHeight);
      }
      ctx.clip();
      ctx.drawImage(video, shiftX, shiftY, renderW, renderH);
      ctx.restore();
    },
    []
  );

  // Main high-performance render loop
  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      const activeVideo = getActiveVideo();
      const secVideo = getSecondaryVideo();
      const primaryVideo = activeVideo || videoRef.current;

      if (!canvas) {
        animId = requestAnimationFrame(render);
        return;
      }

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        animId = requestAnimationFrame(render);
        return;
      }

      const { width, height } = getCanvasDimensions();
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const currTime = currentTimeRef.current;

      // Check zoom keyframe
      let currentZoom = 1;
      const activeZoom = zoomKeyframes.find(
        (z) => currTime >= z.startSec && currTime <= z.endSec
      );
      if (activeZoom) {
        currentZoom = activeZoom.scale;
      }

      // Clear canvas
      ctx.clearRect(0, 0, width, height);
      ctx.save();

      // Apply zoom if active
      if (currentZoom !== 1) {
        ctx.translate(width / 2, height / 2);
        ctx.scale(currentZoom, currentZoom);
        ctx.translate(-width / 2, -height / 2);
      }

      // Apply filter: In Draft mode, filters are applied via CSS on the wrapper to keep canvas draw 100% lag-free
      if (previewQuality !== 'draft') {
        const { contrast, saturation, brightness } = filterSettings;
        const filterParts: string[] = [
          `contrast(${contrast * 100}%)`,
          `saturate(${saturation * 100}%)`,
          `brightness(${brightness * 100}%)`,
        ];
        if (filterSettings.filter === 'noir') {
          filterParts.push('grayscale(100%)');
        }
        ctx.filter = filterParts.join(' ');
      } else {
        ctx.filter = 'none';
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
          // When Explainer is paired in multi-slot layout:
          // Default (not swapped): Slot 1 = Presenter Video, Slot 2 = AI Motion Explainer Board
          // Swapped: Slot 1 = AI Motion Explainer Board, Slot 2 = Presenter Video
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
          drawVideoCover(ctx, primaryVideo, dx, dy, dWidth, dHeight, roundedRadius);
          return;
        }
        drawVideoCover(
          ctx,
          slotIndex === 1 ? vidSlot1 : vidSlot2,
          dx,
          dy,
          dWidth,
          dHeight,
          roundedRadius
        );
      };

      // RENDER TEMPLATE LAYOUTS
      if (layoutSettings.type === 'split-vertical') {
        // TOP / BOTTOM SPLIT SCREEN
        const splitRatio = layoutSettings.splitRatio || 0.5;
        const splitY = Math.round(height * splitRatio);

        // Top Slot (Slot 1)
        drawSlot(1, 0, 0, width, splitY);

        // Bottom Slot (Slot 2)
        drawSlot(2, 0, splitY, width, height - splitY);

        // Neon Divider Bar
        if (layoutSettings.showDivider) {
          ctx.save();
          ctx.strokeStyle = layoutSettings.dividerColor || '#06b6d4';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, splitY);
          ctx.lineTo(width, splitY);
          ctx.stroke();

          // Subtle divider center badge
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
        // LEFT / RIGHT SPLIT SCREEN
        const splitRatio = layoutSettings.splitRatio || 0.5;
        const splitX = Math.round(width * splitRatio);

        // Left Slot (Slot 1)
        drawSlot(1, 0, 0, splitX, height);

        // Right Slot (Slot 2)
        drawSlot(2, splitX, 0, width - splitX, height);

        // Neon Divider Bar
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
        // PICTURE-IN-PICTURE (PIP)
        // Background (Slot 1)
        drawSlot(1, 0, 0, width, height);

        // Floating PIP Window (Slot 2)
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

        // Draw PIP with shadow, rounded clip, and neon border
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.roundRect(pipX, pipY, pipW, pipH, 12);
        ctx.fill();
        ctx.restore();

        // Draw PIP Content
        drawSlot(2, pipX, pipY, pipW, pipH, 12);

        // Draw PIP Border & Badge
        ctx.save();
        ctx.strokeStyle = layoutSettings.dividerColor || '#06b6d4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(pipX, pipY, pipW, pipH, 12);
        ctx.stroke();

        // Small tag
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
        // REACTION FRAME (Top 58% Content, Bottom 42% Reaction)
        const splitY = Math.round(height * 0.58);
        drawSlot(1, 0, 0, width, splitY);
        drawSlot(2, 0, splitY, width, height - splitY);

        // Studio divider line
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
          isExplainerActive ? '📊 AI MOTION EXPLAINER & PRESENTER' : '🎙️ REAKSI & ULASAN KONTEN',
          width / 2,
          splitY
        );
        ctx.restore();
      } else if (isExplainerActive && explainerProject) {
        // FULLSCREEN AI MOTION EXPLAINER
        ctx.save();
        ctx.filter = 'none';
        renderExplainerBoard(ctx, explainerProject, currTime, 0, 0, width, height);
        ctx.restore();
      } else {
        // STANDARD SOLO FULLSCREEN
        drawVideoCover(ctx, primaryVideo, 0, 0, width, height);
      }

      // Reset filter
      ctx.filter = 'none';

      // Specialized visual tints (only active in normal and high quality)
      if (previewQuality !== 'draft') {
        if (filterSettings.filter === 'cinematic-teal') {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.10)';
          ctx.globalCompositeOperation = 'color-burn';
          ctx.fillRect(0, 0, width, height);
          ctx.globalCompositeOperation = 'source-over';
        } else if (filterSettings.filter === 'cyberpunk') {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
          ctx.globalCompositeOperation = 'overlay';
          ctx.fillRect(0, 0, width, height);
          ctx.globalCompositeOperation = 'source-over';
        } else if (filterSettings.filter === 'vintage') {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.12)';
          ctx.globalCompositeOperation = 'multiply';
          ctx.fillRect(0, 0, width, height);
          ctx.globalCompositeOperation = 'source-over';
        }

        // Vignette effect
        if (filterSettings.vignette > 0) {
          const radius = Math.max(width, height) * 0.7;
          const radial = ctx.createRadialGradient(
            width / 2,
            height / 2,
            radius * 0.4,
            width / 2,
            height / 2,
            radius
          );
          radial.addColorStop(0, 'rgba(0,0,0,0)');
          radial.addColorStop(1, `rgba(0,0,0,${filterSettings.vignette})`);
          ctx.fillStyle = radial;
          ctx.fillRect(0, 0, width, height);
        }
      }

      ctx.restore();

      // LAYER 2: B-ROLL OVERLAYS
      const activeBroll = brolls.find(
        (b) => currTime >= b.startSec && currTime <= b.startSec + b.duration
      );

      if (activeBroll) {
        setActiveBrollTitle(activeBroll.title);
        ctx.save();

        if (activeBroll.type === 'documentary' && activeBroll.motionGraphic) {
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          const localTime = Math.max(0, currTime - activeBroll.startSec);
          const customImg = activeBroll.motionGraphic.imageUrl
            ? loadedImages.get(activeBroll.motionGraphic.imageUrl) || null
            : null;
          renderDocumentaryBroll(
            ctx,
            activeBroll.motionGraphic,
            localTime,
            Math.max(0.5, activeBroll.duration),
            width,
            height,
            customImg
          );
        } else {
          ctx.globalAlpha = activeBroll.opacity || 0.9;
          ctx.globalCompositeOperation = activeBroll.blendMode || 'source-over';

          if (activeBroll.type === 'image' && loadedImages.has(activeBroll.url)) {
            const img = loadedImages.get(activeBroll.url)!;
            const hRatio = width / img.width;
            const vRatio = height / img.height;
            const ratio = Math.max(hRatio, vRatio);
            const shiftX = (width - img.width * ratio) / 2;
            const shiftY = (height - img.height * ratio) / 2;
            ctx.drawImage(img, shiftX, shiftY, img.width * ratio, img.height * ratio);
          } else {
            // Animated procedural AI B-roll card
            const bGrad = ctx.createLinearGradient(0, 0, width, height);
            bGrad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
            bGrad.addColorStop(1, 'rgba(30, 27, 75, 0.95)');
            ctx.fillStyle = bGrad;
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = '#38bdf8';
            ctx.font = `bold ${Math.round(width * 0.045)}px 'Plus Jakarta Sans', sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`[ AI B-ROLL: ${activeBroll.title.toUpperCase()} ]`, width / 2, height / 2);
          }
        }

        ctx.restore();
      } else {
        setActiveBrollTitle(null);
      }

      // LAYER 3: RESPONSIVE WRAPPED CAPTIONS (Zero clipping & safe bottom margin)
      const activeCap = captions.find(
        (c) => currTime >= c.startSec && currTime <= c.endSec
      );

      if (activeCap) {
        setActiveCaptionText(activeCap.text);
        ctx.save();

        const isClean = activeCap.style === 'clean-minimal';
        const baseUnit = Math.min(width, height);
        const fontSize = Math.max(
          16,
          Math.round(
            isClean
              ? baseUnit * (aspectRatio === '9:16' ? 0.044 : 0.042)
              : baseUnit * 0.056
          )
        );
        ctx.font = `${isClean ? 700 : 900} ${fontSize}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Word wrap inside safe 84% canvas width (max 2 lines)
        const maxCapWidth = width * 0.84;
        const words = activeCap.text.trim().split(/\s+/);
        const capLines: string[] = [];
        let lineBuf = '';
        for (const w of words) {
          const test = lineBuf ? `${lineBuf} ${w}` : w;
          if (ctx.measureText(test).width <= maxCapWidth) {
            lineBuf = test;
          } else {
            if (lineBuf) capLines.push(lineBuf);
            lineBuf = w;
          }
        }
        if (lineBuf) capLines.push(lineBuf);
        const displayLines = capLines.slice(0, 2);

        const maxMeasuredLineW = displayLines.reduce(
          (max, l) => Math.max(max, ctx.measureText(l).width),
          0
        );
        const lineHeight = fontSize * 1.28;
        const boxPadX = fontSize * 0.8;
        const boxPadY = fontSize * 0.42;
        const boxW = Math.min(width * 0.92, maxMeasuredLineW + boxPadX * 2);
        const boxH = displayLines.length * lineHeight + boxPadY * 2;

        // Safe lower-third position that stays below Explainer cards
        const capY =
          isExplainerActive
            ? height - boxH / 2 - Math.round(height * 0.045)
            : aspectRatio === '9:16'
            ? height * 0.74
            : height * 0.85;

        ctx.translate(width / 2, capY);

        // Clean studio pill background
        ctx.fillStyle = isClean ? 'rgba(6, 12, 24, 0.88)' : 'rgba(0, 0, 0, 0.85)';
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 12);
        ctx.fill();

        ctx.strokeStyle = isClean
          ? `${activeCap.color || '#38bdf8'}aa`
          : activeCap.color || '#FACC15';
        ctx.lineWidth = isClean ? 2 : 3.2;
        ctx.stroke();

        // Draw each wrapped line centered inside box
        const firstLineY = -((displayLines.length - 1) * lineHeight) / 2;
        displayLines.forEach((line, idx) => {
          const ly = firstLineY + idx * lineHeight;
          if (!isClean) {
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = fontSize * 0.14;
            ctx.lineJoin = 'round';
            ctx.strokeText(line, 0, ly);
          }
          ctx.fillStyle = isClean ? '#f8fafc' : activeCap.color || '#FACC15';
          ctx.fillText(line, 0, ly);
        });

        ctx.restore();
      } else {
        setActiveCaptionText(null);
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

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    aspectRatio,
    previewQuality,
    filterSettings,
    layoutSettings,
    captions,
    brolls,
    stickers,
    zoomKeyframes,
    loadedImages,
    isExplainerActive,
    explainerProject,
    getCanvasDimensions,
    drawVideoCover,
    getActiveVideo,
    getSecondaryVideo,
    canvasRef,
    videoRef,
  ]);

  // Handle Audio Ducking
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (audioDucking) {
      video.volume = 0.35;
    } else {
      video.volume = 1.0;
    }
  }, [audioDucking, videoRef]);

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

  // CSS Filter string for GPU hardware acceleration in Draft mode
  const getDraftCssFilter = () => {
    if (previewQuality !== 'draft') return undefined;
    const { contrast, saturation, brightness } = filterSettings;
    return `contrast(${contrast * 100}%) saturate(${saturation * 100}%) brightness(${brightness * 100}%)`;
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

  return (
    <div className="flex flex-col w-full h-full bg-[#16181d] select-none overflow-hidden">
      {/* Hidden Source Video Element (sync engine) */}
      <video
        ref={videoRef}
        src={videoUrl}
        crossOrigin="anonymous"
        playsInline
        muted={isMuted || (isExplainerActive && Boolean(explainerProject?.audioUrl))}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        className="hidden"
      />

      {/* Hidden AI Explainer Voiceover Audio Element */}
      {explainerProject?.audioUrl && (
        <audio
          ref={audioRef}
          src={explainerProject.audioUrl}
          muted={isMuted}
          onLoadedMetadata={() => {
            if (audioRef.current && audioRef.current.duration > 0 && onExplainerAudioDuration) {
              onExplainerAudioDuration(audioRef.current.duration);
            }
          }}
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
          <div className="relative">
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
          <canvas
            ref={canvasRef}
            style={{ filter: getDraftCssFilter() }}
            className="w-full h-full object-contain cursor-pointer block"
            onClick={onTogglePlay}
          />

          {/* Discreet Center Play Overlay only when paused */}
          {!isPlaying && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/50 hover:bg-cyan-400 text-white hover:text-black border border-white/20 hover:border-cyan-300 flex items-center justify-center shadow-xl transition-all backdrop-blur-sm cursor-pointer z-10"
              title="Putar Video (Spasi)"
            >
              <Play className="w-6 h-6 fill-current translate-x-0.5" />
            </button>
          )}
        </div>
      </div>

      {/* CapCut-style 3-Zone Bottom Transport Bar (Left Timecode | Center Play | Right Ratio & Layout) */}
      <div className="h-10 px-3 bg-[#16181d] flex items-center justify-between gap-2 shrink-0 text-xs relative">
        {/* Left: Timecode */}
        <div className="font-mono tabular-nums text-[11px] flex items-center gap-1 shrink-0">
          <span className="text-cyan-400 font-semibold">{formatPlayerTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatPlayerTime(duration)}</span>
        </div>

        {/* Center: Play / Pause (matching CapCut center transport button) */}
        <button
          type="button"
          onClick={onTogglePlay}
          className="w-7 h-7 rounded-md hover:bg-zinc-800 text-zinc-100 hover:text-cyan-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          )}
        </button>

        {/* Right: Audio Mute + Aspect Ratio + Quick Default/Vertical Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              isMuted
                ? 'bg-rose-500/15 text-rose-400'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
            title={isMuted ? 'Nyalakan Suara' : 'Bisukan Suara'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {onSelectAspectRatio && (
            <select
              value={aspectRatio}
              onChange={(e) => onSelectAspectRatio(e.target.value as AspectRatio)}
              aria-label="Rasio Aspek"
              title="Ubah Rasio Aspek Video"
              className="bg-[#0e1014] hover:bg-zinc-800 border border-zinc-700/80 rounded px-1.5 py-0.5 text-[11px] font-mono text-cyan-400 font-semibold outline-none cursor-pointer"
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
