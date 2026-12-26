import React, { useRef, useState, useEffect, useLayoutEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Rewind,
  FastForward,
  Scissors,
  ZoomIn,
  ZoomOut,
  Volume2,
  VolumeX,
  Subtitles,
  Film,
  Layers,
  FileText,
  Trash2,
  Undo2,
  Redo2,
  Copy,
  Magnet,
  ArrowLeftToLine,
  ArrowRightToLine,
  Plus,
  Pencil,
  Music,
  Repeat,
  Eye,
  EyeOff,
  Zap,
  Focus,
  CheckSquare,
  RotateCw,
  Gauge,
  Activity,
  Rows2,
  PictureInPicture2,
  ArrowUpDown,
  Upload,
} from 'lucide-react';
import {
  BgmTrack,
  CaptionItem,
  BrollItem,
  VideoClip,
  OverlayVideoTrack,
  OverlayVideoDisplayMode,
  PipPosition,
  ScriptItem,
  LibraryDragPayload,
  TrackVisibility,
} from '../types/editor';
import { LIBRARY_DRAG_MIME } from '../constants/libraryPresets';
import { getTransitionMeta, getSfxMeta } from '../constants/transitions';
import { getCameraMotionMeta } from '../constants/cameraMotion';
import { ClipSpeedPatch } from './SpeedControlPanel';
import {
  buildSpeedCurveSvgPaths,
  clampVideoSpeed,
  formatSpeedLabel,
  getClipEffectiveSpeed,
  getSpeedCurvePresetMeta,
  isClipSpeedCurveActive,
} from '../utils/speedCurve';

export interface TimelineSelection {
  track: 'script' | 'broll' | 'caption' | 'video' | 'overlay-video';
  id: string;
  trackId?: string;
}

interface TimelineProps {
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  scripts: ScriptItem[];
  captions: CaptionItem[];
  brolls: BrollItem[];
  videoClips?: VideoClip[];
  overlayVideoTracks?: OverlayVideoTrack[];
  bgmTrack?: BgmTrack | null;
  audioDucking: boolean;
  trackVisibility?: TrackVisibility;
  onToggleTrackVisibility?: (track: keyof TrackVisibility) => void;
  selectedItem: TimelineSelection | null;
  selectedItems?: TimelineSelection[];
  activeDragKind?: LibraryDragPayload['kind'] | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectItem: (item: TimelineSelection | null) => void;
  onSelectItems?: (items: TimelineSelection[]) => void;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCommitHistory: () => void;
  onSplitAtPlayhead: (selection: TimelineSelection | null) => void;
  onTrimToPlayhead: (side: 'left' | 'right', selection: TimelineSelection | null) => void;
  onDuplicateSelected: (selection: TimelineSelection | null) => void;
  onDeleteSelected: (selection: TimelineSelection | null) => void;
  onDeleteSelectedItems?: (items: TimelineSelection[]) => void;
  onUpdateScripts: (scripts: ScriptItem[]) => void;
  onUpdateBrolls: (brolls: BrollItem[]) => void;
  onUpdateCaptions: (captions: CaptionItem[]) => void;
  onUpdateVideoClips: (clips: VideoClip[]) => void;
  onAddOverlayVideoTrack?: (initialMode?: OverlayVideoDisplayMode) => void;
  onRemoveOverlayVideoTrack?: (trackId: string) => void;
  onUpdateOverlayVideoTrack?: (trackId: string, patch: Partial<OverlayVideoTrack>) => void;
  onUploadOverlayTrackVideos?: (trackId: string, files: File[], insertAtSec?: number) => void;
  onUpdateOverlayTrackClips?: (trackId: string, clips: VideoClip[]) => void;
  onDeleteOverlayClip?: (trackId: string, clipId: string) => void;
  onDropLibraryMediaToOverlayTrack?: (
    trackId: string,
    payload: Extract<LibraryDragPayload, { kind: 'media' }>,
    dropTimeSec: number
  ) => void;
  onUpdateClipSpeed?: (target: string | 'all', patch: ClipSpeedPatch) => void;
  onQuickAddScript?: () => void;
  onQuickAddCaption?: () => void;
  onQuickAddBroll?: () => void;
  onEditScript?: (item: ScriptItem) => void;
  onEditCaption?: (item: CaptionItem) => void;
  onEditBroll?: (item: BrollItem) => void;
  onDeleteScript?: (id: string) => void;
  onDeleteBroll?: (id: string) => void;
  onDeleteCaption?: (id: string) => void;
  onDeleteClip?: (id: string) => void;
  onUploadBgm?: (file: File) => void;
  onUpdateBgm?: (updated: BgmTrack) => void;
  onRemoveBgm?: () => void;
  onDropLibraryItem?: (payload: LibraryDragPayload, dropTimeSec: number) => void;
  onLibraryDragEnd?: () => void;
}

type DragAction = {
  track: 'script' | 'broll' | 'caption' | 'video' | 'overlay-video';
  id: string;
  trackId?: string;
  mode: 'move' | 'trim-left' | 'trim-right';
  startClientX: number;
  origStartSec: number;
  origDuration: number;
  origSourceStartSec: number;
  origSourceDuration: number;
};

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  currentTime,
  isPlaying,
  scripts,
  captions,
  brolls,
  videoClips = [],
  overlayVideoTracks = [],
  bgmTrack = null,
  audioDucking,
  trackVisibility = { script: true, caption: true, broll: true, video: true, audio: true },
  onToggleTrackVisibility,
  selectedItem,
  selectedItems,
  activeDragKind = null,
  canUndo,
  canRedo,
  onSelectItem,
  onSelectItems,
  onSeek,
  onTogglePlay,
  onUndo,
  onRedo,
  onCommitHistory,
  onSplitAtPlayhead,
  onTrimToPlayhead,
  onDuplicateSelected,
  onDeleteSelected,
  onDeleteSelectedItems,
  onUpdateScripts,
  onUpdateBrolls,
  onUpdateCaptions,
  onUpdateVideoClips,
  onAddOverlayVideoTrack,
  onRemoveOverlayVideoTrack,
  onUpdateOverlayVideoTrack,
  onUploadOverlayTrackVideos,
  onUpdateOverlayTrackClips,
  onDeleteOverlayClip,
  onDropLibraryMediaToOverlayTrack,
  onUpdateClipSpeed,
  onQuickAddScript,
  onQuickAddCaption,
  onQuickAddBroll,
  onEditScript,
  onEditCaption,
  onEditBroll,
  onDeleteScript,
  onDeleteBroll,
  onDeleteCaption,
  onDeleteClip,
  onUploadBgm,
  onUpdateBgm,
  onRemoveBgm,
  onDropLibraryItem,
  onLibraryDragEnd,
}) => {
  const bgmFileInputRef = useRef<HTMLInputElement>(null);
  const overlayFileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadTrackIdRef = useRef<string | null>(null);
  const [focusedOverlayTrackId, setFocusedOverlayTrackId] = useState<string | null>(null);
  const [dropOverlayTrackId, setDropOverlayTrackId] = useState<string | null>(null);
  const timelineRootRef = useRef<HTMLDivElement>(null);
  const timelineViewportRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const trackContentRef = useRef<HTMLDivElement>(null);
  const dragCommittedRef = useRef<boolean>(false);
  const pendingScrollLeftRef = useRef<number | null>(null);
  const wheelStatusTimerRef = useRef<number | null>(null);

  const [zoomLevel, setZoomLevel] = useState(1);
  const zoomLevelRef = useRef<number>(1);
  zoomLevelRef.current = zoomLevel;

  const [snapEnabled, setSnapEnabled] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [dragState, setDragState] = useState<DragAction | null>(null);
  const [dragTooltip, setDragTooltip] = useState<string | null>(null);
  const [wheelHint, setWheelHint] = useState<string | null>(null);
  const [dropIndicatorSec, setDropIndicatorSec] = useState<number | null>(null);

  // Marquee drag-box multi-selection state (client coordinates + live rendered box)
  const marqueePendingRef = useRef<{
    startClientX: number;
    startClientY: number;
    additive: boolean;
    baseSelection: TimelineSelection[];
    active: boolean;
  } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const effectiveSelectedItems: TimelineSelection[] =
    selectedItems !== undefined ? selectedItems : selectedItem ? [selectedItem] : [];

  const selectionKey = (item: TimelineSelection) => `${item.track}:${item.id}`;

  const isItemSelected = (track: TimelineSelection['track'], id: string) =>
    effectiveSelectedItems.some((item) => item.track === track && item.id === id);

  const applySelectionList = useCallback(
    (items: TimelineSelection[]) => {
      // Deduplicate by track:id preserving order
      const seen = new Set<string>();
      const unique: TimelineSelection[] = [];
      for (const item of items) {
        const key = `${item.track}:${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(item);
        }
      }
      if (onSelectItems) {
        onSelectItems(unique);
      } else {
        onSelectItem(unique.length > 0 ? unique[unique.length - 1] : null);
      }
    },
    [onSelectItems, onSelectItem]
  );

  const toggleItemInSelection = useCallback(
    (target: TimelineSelection) => {
      const targetKey = `${target.track}:${target.id}`;
      const exists = effectiveSelectedItems.some(
        (item) => `${item.track}:${item.id}` === targetKey
      );
      if (exists) {
        applySelectionList(
          effectiveSelectedItems.filter(
            (item) => `${item.track}:${item.id}` !== targetKey
          )
        );
      } else {
        applySelectionList([...effectiveSelectedItems, target]);
      }
    },
    [effectiveSelectedItems, applySelectionList]
  );

  const allTimelineItems = useCallback((): TimelineSelection[] => {
    const all: TimelineSelection[] = [];
    scripts.forEach((s) => all.push({ track: 'script', id: s.id }));
    captions.forEach((c) => all.push({ track: 'caption', id: c.id }));
    brolls.forEach((b) => all.push({ track: 'broll', id: b.id }));
    overlayVideoTracks.forEach((tr) => {
      (tr.clips || []).forEach((c) =>
        all.push({ track: 'overlay-video', id: c.id, trackId: tr.id })
      );
    });
    videoClips.forEach((v) => all.push({ track: 'video', id: v.id }));
    return all;
  }, [scripts, captions, brolls, overlayVideoTracks, videoClips]);

  const totalDuration = Math.max(5, duration || 15);
  const MIN_CLIP_DUR = 0.5;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 20;

  const showTransientHint = useCallback((msg: string) => {
    setWheelHint(msg);
    if (wheelStatusTimerRef.current !== null) {
      window.clearTimeout(wheelStatusTimerRef.current);
    }
    wheelStatusTimerRef.current = window.setTimeout(() => {
      setWheelHint(null);
      wheelStatusTimerRef.current = null;
    }, 950);
  }, []);

  useEffect(() => {
    return () => {
      if (wheelStatusTimerRef.current !== null) {
        window.clearTimeout(wheelStatusTimerRef.current);
      }
    };
  }, []);

  // Apply scrollLeft synchronously after zoomLevel layout update so cursor/playhead anchor stays rock-solid
  useLayoutEffect(() => {
    if (pendingScrollLeftRef.current !== null && scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = pendingScrollLeftRef.current;
      pendingScrollLeftRef.current = null;
    }
  }, [zoomLevel]);

  // Zoom anchored to cursor X (for Ctrl+Scroll) or playhead (for buttons & Ctrl+/-)
  const applyZoomAnchored = useCallback(
    (targetZoom: number, anchorClientX?: number) => {
      const clampedZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Math.round(targetZoom * 100) / 100)
      );
      const oldZoom = zoomLevelRef.current;
      const scroller = scrollContainerRef.current;

      if (scroller && clampedZoom !== oldZoom) {
        const viewportW = Math.max(1, scroller.clientWidth);
        const effectiveScrollLeft =
          pendingScrollLeftRef.current !== null
            ? pendingScrollLeftRef.current
            : scroller.scrollLeft;
        if (clampedZoom <= MIN_ZOOM) {
          pendingScrollLeftRef.current = 0;
        } else if (typeof anchorClientX === 'number') {
          const rect = scroller.getBoundingClientRect();
          const pointerX = Math.max(0, Math.min(viewportW, anchorClientX - rect.left));
          const anchorRatio = (effectiveScrollLeft + pointerX) / (viewportW * oldZoom);
          pendingScrollLeftRef.current = Math.max(
            0,
            anchorRatio * viewportW * clampedZoom - pointerX
          );
        } else {
          const playheadRatio = Math.max(0, Math.min(1, currentTime / totalDuration));
          const oldPlayheadPx = playheadRatio * viewportW * oldZoom;
          const inViewX = oldPlayheadPx - effectiveScrollLeft;
          const keepX = inViewX >= 0 && inViewX <= viewportW ? inViewX : viewportW * 0.5;
          pendingScrollLeftRef.current = Math.max(
            0,
            playheadRatio * viewportW * clampedZoom - keepX
          );
        }
      }

      zoomLevelRef.current = clampedZoom;
      setZoomLevel(clampedZoom);
      return clampedZoom;
    },
    [currentTime, totalDuration]
  );

  // CapCut-standard Mouse Wheel Shortcuts (attached on root timeline container in capture phase
  // so browser zoom/scroll NEVER hijacks Ctrl+Scroll or Alt+Scroll):
  // - Ctrl/Cmd + Scroll OR Alt + Scroll (or trackpad pinch): Horizontal Zoom In / Out anchored at cursor
  // - Shift + Scroll: Horizontal Pan / Scroll timeline left & right
  useEffect(() => {
    const rootEl = timelineRootRef.current;
    if (!rootEl) return;

    const normalizeDelta = (delta: number, deltaMode: number, pageSize: number) => {
      if (deltaMode === 1) return delta * 24;
      if (deltaMode === 2) return delta * pageSize;
      return delta;
    };

    const handleWheel = (e: WheelEvent) => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;

      // 1. Ctrl/Cmd + Scroll OR Alt + Scroll (CapCut Desktop & trackpad pinch) -> Horizontal Zoom
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        e.stopPropagation();

        const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        const deltaPx = normalizeDelta(raw, e.deltaMode, scroller.clientHeight || 200);
        if (deltaPx === 0) return;

        const clampedPx = Math.max(-260, Math.min(260, deltaPx));
        const factor = Math.exp(-clampedPx * 0.0026);
        const nextZoom = applyZoomAnchored(zoomLevelRef.current * factor, e.clientX);
        showTransientHint(`Zoom ${Math.round(nextZoom * 100)}%`);
        return;
      }

      // 2. Shift + Scroll -> Scroll Timeline Left / Right
      if (e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();

        // Windows Chrome/Edge may swap deltaY into deltaX when Shift is held
        const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        const deltaPx = normalizeDelta(raw, e.deltaMode, scroller.clientWidth);
        if (deltaPx === 0) return;

        const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        if (maxScroll <= 0) {
          showTransientHint('Perbesar timeline (Ctrl/Alt+Scroll) untuk geser');
          return;
        }
        const nextScroll = Math.max(0, Math.min(maxScroll, scroller.scrollLeft + deltaPx * 1.2));
        scroller.scrollLeft = nextScroll;
        return;
      }

      // 3. Native 2-finger horizontal swipe over track headers -> forward to horizontal timeline scroll
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !scroller.contains(e.target as Node)) {
        const deltaPx = normalizeDelta(e.deltaX, e.deltaMode, scroller.clientWidth);
        if (deltaPx !== 0) {
          e.preventDefault();
          scroller.scrollLeft += deltaPx;
        }
      }
    };

    rootEl.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => rootEl.removeEventListener('wheel', handleWheel, { capture: true });
  }, [applyZoomAnchored, showTransientHint]);

  // CapCut-standard Keyboard Zoom & Select-All Shortcuts:
  // - Ctrl/Cmd + '=' or '+' (or bare '+' / '=') : Zoom In
  // - Ctrl/Cmd + '-'        (or bare '-')      : Zoom Out
  // - Shift + Z                                : Zoom to Fit (100%)
  // - Ctrl/Cmd + A                             : Select All Timeline Items
  useEffect(() => {
    const handleZoomKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && e.key.toLowerCase() === 'a') {
        const all = allTimelineItems();
        if (all.length > 0) {
          e.preventDefault();
          applySelectionList(all);
          showTransientHint(`${all.length} elemen dipilih · Tekan Del untuk hapus`);
        }
        return;
      }

      if (
        (mod || (!e.altKey && !e.shiftKey)) &&
        (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd')
      ) {
        e.preventDefault();
        const next = applyZoomAnchored(zoomLevelRef.current * 1.28);
        showTransientHint(`Zoom ${Math.round(next * 100)}%`);
      } else if (
        (mod || (!e.altKey && !e.shiftKey)) &&
        (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract')
      ) {
        e.preventDefault();
        const next = applyZoomAnchored(zoomLevelRef.current / 1.28);
        showTransientHint(`Zoom ${Math.round(next * 100)}%`);
      } else if (!mod && !e.altKey && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        applyZoomAnchored(1);
        showTransientHint('Fit Timeline (100%)');
      }
    };

    window.addEventListener('keydown', handleZoomKeyDown);
    return () => window.removeEventListener('keydown', handleZoomKeyDown);
  }, [applyZoomAnchored, showTransientHint, allTimelineItems, applySelectionList]);

  const formatTime = (secs: number) => {
    const safe = Math.max(0, secs || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.floor((safe % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  // Snap helper: magnetically snaps to playhead, 0, totalDuration, and other clip edges
  const applySnap = useCallback(
    (
      rawTime: number,
      excludeId: string,
      track: 'script' | 'broll' | 'caption' | 'video' | 'overlay-video'
    ) => {
      if (!snapEnabled) return rawTime;
      const threshold = Math.max(0.18, (totalDuration / zoomLevel) * 0.012);
      const targets: number[] = [0, currentTime, totalDuration];

      if (track === 'script') {
        scripts.forEach((s) => {
          if (s.id !== excludeId) {
            targets.push(s.startSec, s.endSec);
          }
        });
      } else if (track === 'broll') {
        brolls.forEach((b) => {
          if (b.id !== excludeId) {
            targets.push(b.startSec, b.startSec + b.duration);
          }
        });
      } else if (track === 'caption') {
        captions.forEach((c) => {
          if (c.id !== excludeId) {
            targets.push(c.startSec, c.endSec);
          }
        });
      } else if (track === 'overlay-video') {
        videoClips.forEach((v) => {
          targets.push(v.startSec, v.startSec + v.duration);
        });
        overlayVideoTracks.forEach((tr) => {
          (tr.clips || []).forEach((c) => {
            if (c.id !== excludeId) {
              targets.push(c.startSec, c.startSec + c.duration);
            }
          });
        });
      }

      let best = rawTime;
      let bestDist = threshold;
      for (const t of targets) {
        const d = Math.abs(rawTime - t);
        if (d < bestDist) {
          bestDist = d;
          best = t;
        }
      }
      return best;
    },
    [snapEnabled, totalDuration, zoomLevel, currentTime, scripts, brolls, captions, videoClips, overlayVideoTracks]
  );

  // Convert pointer clientX to timeline seconds inside the zoomed track canvas
  const clientXToTime = useCallback(
    (clientX: number) => {
      if (!trackContentRef.current) return 0;
      const rect = trackContentRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / Math.max(1, rect.width)));
      return Number((ratio * totalDuration).toFixed(2));
    },
    [totalDuration]
  );

  // HTML5 Drag & Drop handlers for cards dragged from LeftLibraryPanel
  const handleTrackDragOver = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer.types || []);
    const isLibraryDrag =
      Boolean(activeDragKind) || types.includes(LIBRARY_DRAG_MIME) || types.includes('text/plain');
    if (!isLibraryDrag) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';

    const rawSec = clientXToTime(e.clientX);
    const snapTrack: 'script' | 'broll' | 'caption' | 'video' =
      activeDragKind === 'script'
        ? 'script'
        : activeDragKind === 'caption'
        ? 'caption'
        : activeDragKind === 'media'
        ? 'video'
        : 'broll';
    const snappedSec = applySnap(rawSec, '__drop__', snapTrack);
    setDropIndicatorSec(Number(Math.max(0, Math.min(totalDuration, snappedSec)).toFixed(2)));
  };

  const handleTrackDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropIndicatorSec(null);
    }
  };

  const handleTrackDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const raw =
      e.dataTransfer.getData(LIBRARY_DRAG_MIME) || e.dataTransfer.getData('text/plain');
    const finalSec = dropIndicatorSec !== null ? dropIndicatorSec : clientXToTime(e.clientX);
    setDropIndicatorSec(null);
    onLibraryDragEnd?.();

    if (!raw || !onDropLibraryItem) return;
    try {
      const payload = JSON.parse(raw) as LibraryDragPayload;
      if (payload && typeof payload === 'object' && 'kind' in payload) {
        onDropLibraryItem(payload, finalSec);
      }
    } catch {
      // ignore non-JSON drops
    }
  };

  // Start scrubbing playhead (clicking/touching ruler or playhead needle)
  const startScrubAtPointer = (
    e: React.PointerEvent,
    options?: { keepSelection?: boolean }
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!options?.keepSelection) {
      applySelectionList([]);
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    setIsScrubbing(true);
    onSeek(clientXToTime(e.clientX));
  };

  // Dragging empty track background creates a CapCut-style marquee selection box to select multiple items;
  // clicking without dragging clears selection and seeks the playhead.
  const [isMarqueeTracking, setIsMarqueeTracking] = useState(false);

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // On touch devices when zoomed in > 100%, allow horizontal pan on empty tracks;
    // ruler & playhead handle ALWAYS scrub directly.
    if (e.pointerType === 'touch' && zoomLevel > 1) {
      applySelectionList([]);
      onSeek(clientXToTime(e.clientX));
      return;
    }

    if (e.pointerType === 'touch') {
      startScrubAtPointer(e);
      return;
    }

    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    marqueePendingRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      additive,
      baseSelection: additive ? [...effectiveSelectedItems] : [],
      active: false,
    };
    setIsMarqueeTracking(true);
  };

  const handlePlayheadPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    startScrubAtPointer(e, { keepSelection: true });
  };

  // Start moving or edge-trimming a clip (works with mouse, touch, and stylus; Ctrl/Shift+Click toggles multi-select)
  const startClipDrag = (
    e: React.PointerEvent,
    track: 'script' | 'broll' | 'caption' | 'video' | 'overlay-video',
    id: string,
    mode: 'move' | 'trim-left' | 'trim-right',
    origStartSec: number,
    origDuration: number,
    origSourceStartSec = 0,
    origSourceDuration = origDuration,
    trackId?: string
  ) => {
    e.stopPropagation();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    if (mode === 'move' && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      toggleItemInSelection({ track, id, trackId });
      return;
    }

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }

    applySelectionList([{ track, id, trackId }]);
    if (track === 'overlay-video' && trackId) {
      setFocusedOverlayTrackId(trackId);
    }
    dragCommittedRef.current = false;
    setDragState({
      track,
      id,
      trackId,
      mode,
      startClientX: e.clientX,
      origStartSec,
      origDuration,
      origSourceStartSec,
      origSourceDuration,
    });
  };

  // Global pointermove / pointerup listeners for smooth mouse & mobile touch scrubbing, dragging, and trimming
  useEffect(() => {
    if (!isScrubbing && !dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (isScrubbing) {
        onSeek(clientXToTime(e.clientX));
        return;
      }

      if (dragState && trackContentRef.current) {
        const deltaPx = e.clientX - dragState.startClientX;
        if (!dragCommittedRef.current) {
          if (Math.abs(deltaPx) < 4) return;
          dragCommittedRef.current = true;
          onCommitHistory();
        }
        const rect = trackContentRef.current.getBoundingClientRect();
        const deltaSec = (deltaPx / Math.max(1, rect.width)) * totalDuration;

        if (dragState.track === 'script') {
          const updated = scripts.map((s) => {
            if (s.id !== dragState.id) return s;
            if (dragState.mode === 'move') {
              const rawStart = Math.max(
                0,
                Math.min(totalDuration - dragState.origDuration, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, s.id, 'script');
              const finalStart = Number(
                Math.max(0, Math.min(totalDuration - dragState.origDuration, snappedStart)).toFixed(2)
              );
              const finalEnd = Number((finalStart + dragState.origDuration).toFixed(2));
              setDragTooltip(`${finalStart.toFixed(1)}s – ${finalEnd.toFixed(1)}s`);
              return { ...s, startSec: finalStart, endSec: finalEnd };
            }

            if (dragState.mode === 'trim-left') {
              const origEnd = dragState.origStartSec + dragState.origDuration;
              const rawStart = Math.max(
                0,
                Math.min(origEnd - MIN_CLIP_DUR, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, s.id, 'script');
              const finalStart = Number(
                Math.max(0, Math.min(origEnd - MIN_CLIP_DUR, snappedStart)).toFixed(2)
              );
              setDragTooltip(
                `${finalStart.toFixed(1)}s – ${origEnd.toFixed(1)}s (${(origEnd - finalStart).toFixed(1)}s)`
              );
              return { ...s, startSec: finalStart };
            }

            // trim-right
            const rawEnd = Math.max(
              dragState.origStartSec + MIN_CLIP_DUR,
              Math.min(totalDuration, dragState.origStartSec + dragState.origDuration + deltaSec)
            );
            const snappedEnd = applySnap(rawEnd, s.id, 'script');
            const finalEnd = Number(
              Math.max(
                dragState.origStartSec + MIN_CLIP_DUR,
                Math.min(totalDuration, snappedEnd)
              ).toFixed(2)
            );
            setDragTooltip(
              `${dragState.origStartSec.toFixed(1)}s – ${finalEnd.toFixed(1)}s (${(
                finalEnd - dragState.origStartSec
              ).toFixed(1)}s)`
            );
            return { ...s, endSec: finalEnd };
          });
          onUpdateScripts(updated);
        } else if (dragState.track === 'broll') {
          const updated = brolls.map((b) => {
            if (b.id !== dragState.id) return b;
            if (dragState.mode === 'move') {
              const rawStart = Math.max(
                0,
                Math.min(totalDuration - dragState.origDuration, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, b.id, 'broll');
              const clampedStart = Number(
                Math.max(0, Math.min(totalDuration - dragState.origDuration, snappedStart)).toFixed(2)
              );
              setDragTooltip(
                `${clampedStart.toFixed(1)}s – ${(clampedStart + dragState.origDuration).toFixed(1)}s`
              );
              return { ...b, startSec: clampedStart };
            }

            if (dragState.mode === 'trim-left') {
              const origEnd = dragState.origStartSec + dragState.origDuration;
              const rawStart = Math.max(
                0,
                Math.min(origEnd - MIN_CLIP_DUR, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, b.id, 'broll');
              const finalStart = Number(
                Math.max(0, Math.min(origEnd - MIN_CLIP_DUR, snappedStart)).toFixed(2)
              );
              const newDur = Number((origEnd - finalStart).toFixed(2));
              setDragTooltip(`${finalStart.toFixed(1)}s – ${origEnd.toFixed(1)}s (${newDur.toFixed(1)}s)`);
              return { ...b, startSec: finalStart, duration: newDur };
            }

            // trim-right
            const rawEnd = Math.max(
              dragState.origStartSec + MIN_CLIP_DUR,
              Math.min(totalDuration, dragState.origStartSec + dragState.origDuration + deltaSec)
            );
            const snappedEnd = applySnap(rawEnd, b.id, 'broll');
            const finalEnd = Number(
              Math.max(
                dragState.origStartSec + MIN_CLIP_DUR,
                Math.min(totalDuration, snappedEnd)
              ).toFixed(2)
            );
            const newDur = Number((finalEnd - dragState.origStartSec).toFixed(2));
            setDragTooltip(
              `${dragState.origStartSec.toFixed(1)}s – ${finalEnd.toFixed(1)}s (${newDur.toFixed(1)}s)`
            );
            return { ...b, duration: newDur };
          });
          onUpdateBrolls(updated);
        } else if (dragState.track === 'caption') {
          const updated = captions.map((c) => {
            if (c.id !== dragState.id) return c;
            if (dragState.mode === 'move') {
              const rawStart = Math.max(
                0,
                Math.min(totalDuration - dragState.origDuration, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, c.id, 'caption');
              const finalStart = Number(
                Math.max(0, Math.min(totalDuration - dragState.origDuration, snappedStart)).toFixed(2)
              );
              const finalEnd = Number((finalStart + dragState.origDuration).toFixed(2));
              setDragTooltip(`${finalStart.toFixed(1)}s – ${finalEnd.toFixed(1)}s`);
              return { ...c, startSec: finalStart, endSec: finalEnd };
            }

            if (dragState.mode === 'trim-left') {
              const origEnd = dragState.origStartSec + dragState.origDuration;
              const rawStart = Math.max(
                0,
                Math.min(origEnd - MIN_CLIP_DUR, dragState.origStartSec + deltaSec)
              );
              const snappedStart = applySnap(rawStart, c.id, 'caption');
              const finalStart = Number(
                Math.max(0, Math.min(origEnd - MIN_CLIP_DUR, snappedStart)).toFixed(2)
              );
              setDragTooltip(
                `${finalStart.toFixed(1)}s – ${origEnd.toFixed(1)}s (${(origEnd - finalStart).toFixed(1)}s)`
              );
              return { ...c, startSec: finalStart };
            }

            // trim-right
            const rawEnd = Math.max(
              dragState.origStartSec + MIN_CLIP_DUR,
              Math.min(totalDuration, dragState.origStartSec + dragState.origDuration + deltaSec)
            );
            const snappedEnd = applySnap(rawEnd, c.id, 'caption');
            const finalEnd = Number(
              Math.max(
                dragState.origStartSec + MIN_CLIP_DUR,
                Math.min(totalDuration, snappedEnd)
              ).toFixed(2)
            );
            setDragTooltip(
              `${dragState.origStartSec.toFixed(1)}s – ${finalEnd.toFixed(1)}s (${(
                finalEnd - dragState.origStartSec
              ).toFixed(1)}s)`
            );
            return { ...c, endSec: finalEnd };
          });
          onUpdateCaptions(updated);
        } else if (dragState.track === 'video' && dragState.mode !== 'move') {
          const updated = videoClips.map((clip) => {
            if (clip.id !== dragState.id) return clip;
            const clipSpeed = getClipEffectiveSpeed(clip);
            if (dragState.mode === 'trim-left') {
              const maxTrimIn = dragState.origDuration - MIN_CLIP_DUR;
              const minTrimIn = -dragState.origSourceStartSec / clipSpeed;
              const clampedDelta = Math.max(minTrimIn, Math.min(maxTrimIn, deltaSec));
              const newSourceStart = Number(
                Math.max(0, dragState.origSourceStartSec + clampedDelta * clipSpeed).toFixed(2)
              );
              const newDur = Number((dragState.origDuration - clampedDelta).toFixed(2));
              setDragTooltip(`Trim V1 In: durasi ${newDur.toFixed(1)}s`);
              return { ...clip, sourceStartSec: newSourceStart, duration: newDur };
            } else {
              const maxAvailableDur = Math.max(
                MIN_CLIP_DUR,
                (dragState.origSourceDuration - dragState.origSourceStartSec) / clipSpeed
              );
              const newDur = Number(
                Math.max(
                  MIN_CLIP_DUR,
                  Math.min(maxAvailableDur, dragState.origDuration + deltaSec)
                ).toFixed(2)
              );
              setDragTooltip(`Trim V1 Out: durasi ${newDur.toFixed(1)}s`);
              return { ...clip, duration: newDur };
            }
          });
          onUpdateVideoClips(updated);
        } else if (dragState.track === 'overlay-video' && dragState.trackId && onUpdateOverlayTrackClips) {
          const targetTrack = overlayVideoTracks.find((tr) => tr.id === dragState.trackId);
          if (targetTrack) {
            const updated = (targetTrack.clips || []).map((clip) => {
              if (clip.id !== dragState.id) return clip;
              const clipSpeed = getClipEffectiveSpeed(clip);
              if (dragState.mode === 'move') {
                const rawStart = Math.max(
                  0,
                  Math.min(
                    Math.max(0, totalDuration - dragState.origDuration + 15),
                    dragState.origStartSec + deltaSec
                  )
                );
                const snappedStart = applySnap(rawStart, clip.id, 'overlay-video');
                const finalStart = Number(Math.max(0, snappedStart).toFixed(2));
                setDragTooltip(
                  `${targetTrack.name}: ${finalStart.toFixed(1)}s – ${(
                    finalStart + dragState.origDuration
                  ).toFixed(1)}s`
                );
                return { ...clip, startSec: finalStart };
              }
              if (dragState.mode === 'trim-left') {
                const origEnd = dragState.origStartSec + dragState.origDuration;
                const maxDelta = dragState.origDuration - MIN_CLIP_DUR;
                const minDelta = Math.max(
                  -dragState.origStartSec,
                  -dragState.origSourceStartSec / clipSpeed
                );
                const clampedDelta = Math.max(minDelta, Math.min(maxDelta, deltaSec));
                const rawStart = dragState.origStartSec + clampedDelta;
                const snappedStart = applySnap(rawStart, clip.id, 'overlay-video');
                const finalStart = Number(
                  Math.max(
                    dragState.origStartSec + minDelta,
                    Math.min(origEnd - MIN_CLIP_DUR, snappedStart)
                  ).toFixed(2)
                );
                const actualDelta = finalStart - dragState.origStartSec;
                const newSourceStart = Number(
                  Math.max(0, dragState.origSourceStartSec + actualDelta * clipSpeed).toFixed(2)
                );
                const newDur = Number((origEnd - finalStart).toFixed(2));
                setDragTooltip(`Trim ${targetTrack.name} In: ${newDur.toFixed(1)}s`);
                return {
                  ...clip,
                  startSec: finalStart,
                  sourceStartSec: newSourceStart,
                  duration: newDur,
                };
              }
              // trim-right
              const maxAvailableDur = Math.max(
                MIN_CLIP_DUR,
                (dragState.origSourceDuration - dragState.origSourceStartSec) / clipSpeed
              );
              const rawEnd = dragState.origStartSec + dragState.origDuration + deltaSec;
              const snappedEnd = applySnap(rawEnd, clip.id, 'overlay-video');
              const newDur = Number(
                Math.max(
                  MIN_CLIP_DUR,
                  Math.min(maxAvailableDur, snappedEnd - dragState.origStartSec)
                ).toFixed(2)
              );
              setDragTooltip(`Trim ${targetTrack.name} Out: ${newDur.toFixed(1)}s`);
              return { ...clip, duration: newDur };
            });
            onUpdateOverlayTrackClips(targetTrack.id, updated);
          }
        }
      }
    };

    const handlePointerUp = () => {
      setIsScrubbing(false);
      setDragState(null);
      setDragTooltip(null);
      dragCommittedRef.current = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    isScrubbing,
    dragState,
    clientXToTime,
    totalDuration,
    scripts,
    brolls,
    captions,
    videoClips,
    overlayVideoTracks,
    applySnap,
    onSeek,
    onCommitHistory,
    onUpdateScripts,
    onUpdateBrolls,
    onUpdateCaptions,
    onUpdateVideoClips,
    onUpdateOverlayTrackClips,
  ]);

  // Global pointermove / pointerup listeners for marquee drag-box multi-selection
  useEffect(() => {
    if (!isMarqueeTracking) return;

    const handleMarqueeMove = (e: PointerEvent) => {
      const pending = marqueePendingRef.current;
      const container = trackContentRef.current;
      if (!pending || !container) return;

      const dx = e.clientX - pending.startClientX;
      const dy = e.clientY - pending.startClientY;
      if (!pending.active && Math.hypot(dx, dy) < 6) {
        return;
      }
      pending.active = true;

      // Edge auto-scroll horizontally while marquee-dragging across a zoomed timeline
      const scroller = scrollContainerRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (e.clientX > sRect.right - 24) {
          scroller.scrollLeft += 14;
        } else if (e.clientX < sRect.left + 24) {
          scroller.scrollLeft -= 14;
        }
      }

      const minX = Math.min(pending.startClientX, e.clientX);
      const maxX = Math.max(pending.startClientX, e.clientX);
      const minY = Math.min(pending.startClientY, e.clientY);
      const maxY = Math.max(pending.startClientY, e.clientY);

      const cRect = container.getBoundingClientRect();
      setMarqueeRect({
        left: Math.max(0, minX - cRect.left),
        top: Math.max(0, minY - cRect.top),
        width: Math.max(2, maxX - minX),
        height: Math.max(2, maxY - minY),
      });

      const hits: TimelineSelection[] = [...pending.baseSelection];
      const itemNodes = container.querySelectorAll<HTMLElement>('[data-timeline-item="true"]');
      itemNodes.forEach((node) => {
        const r = node.getBoundingClientRect();
        const intersects =
          r.right >= minX && r.left <= maxX && r.bottom >= minY && r.top <= maxY;
        if (intersects) {
          const track = node.dataset.track as TimelineSelection['track'] | undefined;
          const id = node.dataset.id;
          const trackId = node.dataset.trackId;
          if (track && id) {
            hits.push({ track, id, ...(trackId ? { trackId } : {}) });
          }
        }
      });
      applySelectionList(hits);
    };

    const handleMarqueeUp = (e: PointerEvent) => {
      const pending = marqueePendingRef.current;
      marqueePendingRef.current = null;
      setIsMarqueeTracking(false);
      setMarqueeRect(null);

      if (pending && !pending.active) {
        // Plain click on empty track background -> clear selection and seek playhead
        if (!pending.additive) {
          applySelectionList([]);
        }
        onSeek(clientXToTime(e.clientX));
      } else if (pending && pending.active) {
        const container = trackContentRef.current;
        if (container) {
          const minX = Math.min(pending.startClientX, e.clientX);
          const maxX = Math.max(pending.startClientX, e.clientX);
          const minY = Math.min(pending.startClientY, e.clientY);
          const maxY = Math.max(pending.startClientY, e.clientY);
          const seen = new Set<string>(pending.baseSelection.map((x) => `${x.track}:${x.id}`));
          container.querySelectorAll<HTMLElement>('[data-timeline-item="true"]').forEach((node) => {
            const r = node.getBoundingClientRect();
            if (r.right >= minX && r.left <= maxX && r.bottom >= minY && r.top <= maxY) {
              if (node.dataset.track && node.dataset.id) {
                seen.add(`${node.dataset.track}:${node.dataset.id}`);
              }
            }
          });
          if (seen.size > 0) {
            showTransientHint(`${seen.size} elemen dipilih · Tekan Del untuk hapus`);
          }
        }
      }
    };

    window.addEventListener('pointermove', handleMarqueeMove);
    window.addEventListener('pointerup', handleMarqueeUp);
    window.addEventListener('pointercancel', handleMarqueeUp);
    return () => {
      window.removeEventListener('pointermove', handleMarqueeMove);
      window.removeEventListener('pointerup', handleMarqueeUp);
      window.removeEventListener('pointercancel', handleMarqueeUp);
    };
  }, [isMarqueeTracking, applySelectionList, clientXToTime, onSeek, showTransientHint]);

  const playheadPercent = Math.min(100, Math.max(0, (currentTime / totalDuration) * 100));

  // Adaptive ruler ticks based on totalDuration & zoomLevel
  const effectiveSecsPerScreen = totalDuration / zoomLevel;
  const tickStep =
    effectiveSecsPerScreen > 90
      ? 10
      : effectiveSecsPerScreen > 40
      ? 5
      : effectiveSecsPerScreen > 18
      ? 2
      : effectiveSecsPerScreen > 8
      ? 1
      : 0.5;
  const ticks: number[] = [];
  for (let i = 0; i <= totalDuration + 0.0001; i = Number((i + tickStep).toFixed(2))) {
    ticks.push(i);
  }

  // Selected item(s) summary for toolbar feedback
  const selectedSummary = (() => {
    if (effectiveSelectedItems.length > 1) {
      return `${effectiveSelectedItems.length} elemen dipilih`;
    }
    if (!selectedItem) return null;
    if (selectedItem.track === 'script') {
      const s = scripts.find((x) => x.id === selectedItem.id);
      return s ? `Script: ${s.title} (${(s.endSec - s.startSec).toFixed(1)}s)` : null;
    }
    if (selectedItem.track === 'broll') {
      const b = brolls.find((x) => x.id === selectedItem.id);
      return b ? `B-Roll: ${b.title} (${b.duration.toFixed(1)}s)` : null;
    }
    if (selectedItem.track === 'caption') {
      const c = captions.find((x) => x.id === selectedItem.id);
      return c ? `Teks (${(c.endSec - c.startSec).toFixed(1)}s)` : null;
    }
    if (selectedItem.track === 'video') {
      const v = videoClips.find((x) => x.id === selectedItem.id);
      return v ? `Video: ${v.title} (${v.duration.toFixed(1)}s)` : null;
    }
    if (selectedItem.track === 'overlay-video') {
      const tr = overlayVideoTracks.find(
        (t) => t.id === selectedItem.trackId || (t.clips || []).some((c) => c.id === selectedItem.id)
      );
      const ov = tr?.clips.find((c) => c.id === selectedItem.id);
      return ov && tr ? `${tr.name}: ${ov.title} (${ov.duration.toFixed(1)}s)` : null;
    }
    return null;
  })();

  const hasDeletableSelection = effectiveSelectedItems.some(
    (item) => item.track !== 'video' || videoClips.length > 1
  );
  const canDeleteCurrent = hasDeletableSelection;
  const totalOverlayClipsCount = overlayVideoTracks.reduce(
    (sum, tr) => sum + (tr.clips?.length || 0),
    0
  );
  const totalSelectableCount =
    scripts.length + captions.length + brolls.length + videoClips.length + totalOverlayClipsCount;
  const isAllSelected =
    totalSelectableCount > 0 && effectiveSelectedItems.length >= totalSelectableCount;

  // Active overlay track for the compact contextual mode bar (Split Atas-Bawah / Overlay / PiP)
  const activeControlOverlayTrack: OverlayVideoTrack | null = (() => {
    if (overlayVideoTracks.length === 0) return null;
    if (selectedItem?.track === 'overlay-video') {
      const match = overlayVideoTracks.find(
        (t) => t.id === selectedItem.trackId || t.clips.some((c) => c.id === selectedItem.id)
      );
      if (match) return match;
    }
    if (focusedOverlayTrackId) {
      const match = overlayVideoTracks.find((t) => t.id === focusedOverlayTrackId);
      if (match) return match;
    }
    return overlayVideoTracks[overlayVideoTracks.length - 1] || null;
  })();

  const selectedOverlayClip: VideoClip | null =
    selectedItem?.track === 'overlay-video' && activeControlOverlayTrack
      ? activeControlOverlayTrack.clips.find((c) => c.id === selectedItem.id) || null
      : null;

  const cycleOverlayDisplayMode = (track: OverlayVideoTrack) => {
    if (!onUpdateOverlayVideoTrack) return;
    const order: OverlayVideoDisplayMode[] = ['split-top-bottom', 'overlay', 'pip'];
    const nextIdx = (order.indexOf(track.displayMode) + 1) % order.length;
    onUpdateOverlayVideoTrack(track.id, { displayMode: order[nextIdx] });
    setFocusedOverlayTrackId(track.id);
  };

  const triggerOverlayTrackUpload = (trackId: string) => {
    pendingUploadTrackIdRef.current = trackId;
    setFocusedOverlayTrackId(trackId);
    overlayFileInputRef.current?.click();
  };

  const isDropActive = dropIndicatorSec !== null;
  const dropHighlightTrack: 'script' | 'caption' | 'broll' | 'video' | null = isDropActive
    ? activeDragKind === 'script'
      ? 'script'
      : activeDragKind === 'caption'
      ? 'caption'
      : activeDragKind === 'media'
      ? 'video'
      : 'broll'
    : null;

  // Render extra video tracks stacked above V1 (V3 -> V2 -> V1)
  const stackedOverlayTracks = [...overlayVideoTracks].reverse();
  const OVERLAY_ACCENTS = [
    {
      badge: 'text-violet-300',
      clip: 'bg-violet-900/50 border-violet-500/70 hover:border-violet-300 text-violet-50',
      clipSelected: 'bg-violet-700/65 border-white ring-1 ring-white/80 text-white',
      dot: 'bg-violet-400',
    },
    {
      badge: 'text-sky-300',
      clip: 'bg-sky-900/50 border-sky-500/70 hover:border-sky-300 text-sky-50',
      clipSelected: 'bg-sky-700/65 border-white ring-1 ring-white/80 text-white',
      dot: 'bg-sky-400',
    },
    {
      badge: 'text-amber-300',
      clip: 'bg-amber-900/45 border-amber-500/70 hover:border-amber-300 text-amber-50',
      clipSelected: 'bg-amber-700/65 border-white ring-1 ring-white/80 text-white',
      dot: 'bg-amber-400',
    },
    {
      badge: 'text-emerald-300',
      clip: 'bg-emerald-900/45 border-emerald-500/70 hover:border-emerald-300 text-emerald-50',
      clipSelected: 'bg-emerald-700/65 border-white ring-1 ring-white/80 text-white',
      dot: 'bg-emerald-400',
    },
  ];

  return (
    <div
      ref={timelineRootRef}
      className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden select-none"
    >
      {/* CapCut-style NLE Editing Toolbar */}
      <div className="h-9 px-2.5 sm:px-3 border-b border-zinc-800/80 bg-[#14161b] flex items-center justify-between gap-2 text-xs shrink-0 overflow-x-auto no-scrollbar">
        {/* Left: Core NLE Editing Tools */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 transition-colors cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 transition-colors cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-zinc-800 mx-1" />

          {/* Real Split at Playhead */}
          <button
            type="button"
            onClick={() => onSplitAtPlayhead(selectedItem)}
            className="px-2 py-1 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-100 border border-zinc-800 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="Potong klip di posisi playhead (Shortcut: S / Ctrl+B)"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span>Split</span>
          </button>

          {/* Edit Selected Script, Caption, or B-Roll Detail Modal */}
          <button
            type="button"
            onClick={() => {
              if (!selectedItem) return;
              if (selectedItem.track === 'broll') {
                const target = brolls.find((x) => x.id === selectedItem.id);
                if (target) onEditBroll?.(target);
              } else if (selectedItem.track === 'caption') {
                const target = captions.find((x) => x.id === selectedItem.id);
                if (target) onEditCaption?.(target);
              } else if (selectedItem.track === 'script') {
                const target = scripts.find((x) => x.id === selectedItem.id);
                if (target) onEditScript?.(target);
              }
            }}
            disabled={
              !selectedItem ||
              selectedItem.track === 'video' ||
              selectedItem.track === 'overlay-video'
            }
            className={`px-2 py-1 rounded border flex items-center gap-1 transition-colors whitespace-nowrap ${
              selectedItem &&
              selectedItem.track !== 'video' &&
              selectedItem.track !== 'overlay-video'
                ? 'bg-amber-400/15 hover:bg-amber-400/25 border-amber-400/50 text-amber-200 cursor-pointer'
                : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 opacity-35 cursor-not-allowed'
            }`}
            title="Edit detail klip terpilih (atau double-klik klip di timeline)"
          >
            <Pencil className="w-3 h-3" />
            <span className="hidden sm:inline">Edit Detail</span>
          </button>

          {/* Add Upper Video Track (+ V2 / + V3) */}
          {onAddOverlayVideoTrack && (
            <button
              type="button"
              onClick={() => onAddOverlayVideoTrack('split-top-bottom')}
              disabled={overlayVideoTracks.length >= 4}
              className="px-2 py-1 rounded bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-35 disabled:cursor-not-allowed text-violet-200 border border-violet-500/45 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              title="Tambah track footage video baru di atas V1 (mendukung Split Atas-Bawah, Overlay Menimpa, & PiP)"
            >
              <Plus className="w-3 h-3 text-violet-300" />
              <span>Track V{overlayVideoTracks.length + 2}</span>
            </button>
          )}

          {/* Trim Left to Playhead */}
          <button
            type="button"
            onClick={() => onTrimToPlayhead('left', selectedItem)}
            disabled={!selectedItem}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
            title="Potong bagian kiri klip sampai playhead (Trim Left)"
          >
            <ArrowLeftToLine className="w-3.5 h-3.5" />
          </button>

          {/* Trim Right to Playhead */}
          <button
            type="button"
            onClick={() => onTrimToPlayhead('right', selectedItem)}
            disabled={!selectedItem}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
            title="Potong bagian kanan klip dari playhead (Trim Right)"
          >
            <ArrowRightToLine className="w-3.5 h-3.5" />
          </button>

          {/* Duplicate Selected */}
          <button
            type="button"
            onClick={() => onDuplicateSelected(selectedItem)}
            disabled={!selectedItem || selectedItem.track === 'video'}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
            title="Duplikat klip terpilih"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {/* Select All / Clear Selection Toggle (or drag-box on empty timeline) */}
          <button
            type="button"
            onClick={() => {
              if (isAllSelected) {
                applySelectionList([]);
              } else {
                const all = allTimelineItems();
                applySelectionList(all);
                if (all.length > 0) {
                  showTransientHint(`${all.length} elemen dipilih · Tekan Del untuk hapus`);
                }
              }
            }}
            disabled={totalSelectableCount === 0}
            className={`px-2 py-1 rounded border flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap ${
              effectiveSelectedItems.length > 1
                ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                : 'bg-[#1c1f26] hover:bg-zinc-700 border-zinc-800 text-zinc-300'
            }`}
            title="Pilih semua elemen timeline (Ctrl+A) atau seret kotak blok di area kosong timeline · Ctrl+Klik untuk pilih beberapa"
          >
            <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden xl:inline">
              {isAllSelected
                ? 'Batal Blok'
                : effectiveSelectedItems.length > 1
                ? `${effectiveSelectedItems.length} Dipilih`
                : 'Blok Semua'}
            </span>
          </button>

          {/* Delete Selected (supports single & multi-selected bulk delete) */}
          <button
            type="button"
            onClick={() => {
              if (effectiveSelectedItems.length > 1 && onDeleteSelectedItems) {
                onDeleteSelectedItems(effectiveSelectedItems);
              } else {
                onDeleteSelected(selectedItem);
              }
            }}
            disabled={!canDeleteCurrent}
            className={`rounded border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap ${
              effectiveSelectedItems.length > 1 && canDeleteCurrent
                ? 'px-2 py-1 bg-rose-600 hover:bg-rose-500 border-rose-400/60 text-white font-semibold'
                : 'p-1.5 bg-[#1c1f26] hover:bg-rose-600/80 border-zinc-800 text-zinc-200 hover:text-white'
            }`}
            title={
              effectiveSelectedItems.length > 1
                ? `Hapus ${effectiveSelectedItems.length} elemen terpilih sekaligus (Del / Backspace)`
                : 'Hapus klip terpilih (Del / Backspace)'
            }
          >
            <Trash2 className="w-3.5 h-3.5" />
            {effectiveSelectedItems.length > 1 && (
              <span className="text-[11px] font-mono tabular-nums">
                Hapus ({effectiveSelectedItems.length})
              </span>
            )}
          </button>

          {/* Quick Video Speed Selector (CapCut Style: 0.1x – 10x + Curve Indicator) */}
          {onUpdateClipSpeed && videoClips.length > 0 && (() => {
            const targetClip =
              (selectedItem?.track === 'video'
                ? videoClips.find((c) => c.id === selectedItem.id)
                : null) ||
              videoClips.find(
                (c) => currentTime >= c.startSec && currentTime < c.startSec + c.duration
              ) ||
              videoClips[0];
            if (!targetClip) return null;
            const hasCurve = isClipSpeedCurveActive(targetClip);
            const currentSpeed = clampVideoSpeed(targetClip.speed);
            const isModified = hasCurve || Math.abs(currentSpeed - 1) > 0.01;
            const speedOptions = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 10];
            const hasExactOption =
              !hasCurve && speedOptions.some((s) => Math.abs(s - currentSpeed) < 0.01);
            return (
              <label
                className={`flex items-center gap-1 px-1.5 py-1 rounded border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                  hasCurve
                    ? 'bg-violet-500/15 border-violet-400/60 text-violet-200'
                    : isModified
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                    : 'bg-[#1c1f26] hover:bg-zinc-800 border-zinc-800 text-zinc-200'
                }`}
                title="Ubah kecepatan klip video aktif (0.1x – 10x) · Untuk slider halus & Speed Curve buka Inspector → Layout"
              >
                {hasCurve ? (
                  <Activity className="w-3 h-3 text-violet-300 shrink-0" />
                ) : (
                  <Gauge className="w-3 h-3 text-amber-400 shrink-0" />
                )}
                <select
                  value={hasCurve ? 'curve' : String(currentSpeed)}
                  onChange={(e) => {
                    if (e.target.value === 'curve') return;
                    const nextSpeed = parseFloat(e.target.value);
                    if (Number.isFinite(nextSpeed)) {
                      onUpdateClipSpeed(targetClip.id, {
                        speed: nextSpeed,
                        speedCurve: null,
                      });
                    }
                  }}
                  aria-label="Kecepatan klip video"
                  className="bg-transparent text-inherit outline-none cursor-pointer pr-0.5"
                >
                  {hasCurve && (
                    <option value="curve" className="bg-[#16181d] text-violet-200">
                      Kurva
                    </option>
                  )}
                  {!hasCurve && !hasExactOption && (
                    <option value={String(currentSpeed)} className="bg-[#16181d] text-amber-200">
                      {formatSpeedLabel(currentSpeed)}
                    </option>
                  )}
                  {speedOptions.map((s) => (
                    <option key={s} value={String(s)} className="bg-[#16181d] text-zinc-100">
                      {s}x
                    </option>
                  ))}
                </select>
              </label>
            );
          })()}
        </div>

        {/* Center: Play / Rewind / FastForward Controls + Timecode + Live Drag/Selection Info */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-300 hover:text-white cursor-pointer transition-colors"
            title="Ke awal (00:00)"
            aria-label="Ke awal"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, Number((currentTime - 5).toFixed(2))))}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-200 hover:text-cyan-300 cursor-pointer transition-colors"
            title="Mundur 5 detik"
            aria-label="Mundur 5 detik"
          >
            <Rewind className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-7 h-7 rounded bg-cyan-400 hover:bg-cyan-300 text-black flex items-center justify-center transition-colors cursor-pointer"
            title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-black" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-black translate-x-[0.5px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(totalDuration, Number((currentTime + 5).toFixed(2))))}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-200 hover:text-cyan-300 cursor-pointer transition-colors"
            title="Maju 5 detik"
            aria-label="Maju 5 detik"
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>
          <div className="font-mono tabular-nums text-xs flex items-center gap-1 ml-0.5">
            <span className="text-cyan-400 font-semibold">{formatTime(currentTime)}</span>
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-400">{formatTime(totalDuration)}</span>
          </div>
          {dropIndicatorSec !== null ? (
            <span className="hidden md:inline text-[11px] font-mono tabular-nums text-cyan-300 ml-1">
              Jatuhkan di {dropIndicatorSec.toFixed(1)}s
            </span>
          ) : dragTooltip ? (
            <span className="hidden md:inline text-[11px] font-mono tabular-nums text-amber-300 ml-1">
              {dragTooltip}
            </span>
          ) : wheelHint ? (
            <span className="hidden md:inline text-[11px] font-mono tabular-nums text-cyan-300 ml-1">
              {wheelHint}
            </span>
          ) : selectedSummary ? (
            <span className="hidden xl:inline text-[11px] text-zinc-400 truncate max-w-[200px] ml-1">
              · {selectedSummary}
            </span>
          ) : null}
        </div>

        {/* Right: Snap Magnet + Real Timeline Zoom */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSnapEnabled((s) => !s)}
            className={`px-2 py-1 rounded border flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
              snapEnabled
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Magnet Snap ke playhead & tepi klip"
          >
            <Magnet className="w-3 h-3" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div
            className="flex items-center gap-1.5 bg-[#1c1f26] px-2 py-0.5 rounded border border-zinc-800"
            title="Shortcut CapCut: Ctrl+Scroll atau Alt+Scroll = Zoom Timeline · Shift+Scroll = Geser Kiri/Kanan · +/- = Zoom · Shift+Z = Fit 100%"
          >
            <span className="hidden 2xl:inline text-[9.5px] font-mono text-zinc-500 pr-0.5">
              Ctrl/Alt+Scroll
            </span>
            <button
              type="button"
              onClick={() => applyZoomAnchored(zoomLevel / 1.28)}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perkecil Timeline (Ctrl/Alt + Scroll Bawah atau tombol -)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.1}
              value={zoomLevel}
              onChange={(e) => applyZoomAnchored(parseFloat(e.target.value))}
              aria-label="Zoom Timeline"
              title="Ctrl+Scroll atau Alt+Scroll untuk zoom horizontal, Shift+Scroll untuk geser kiri/kanan"
              className="hidden sm:block w-16 md:w-20 accent-cyan-400 cursor-pointer h-1"
            />
            <button
              type="button"
              onClick={() => applyZoomAnchored(1)}
              className="font-mono tabular-nums text-[10px] text-zinc-300 hover:text-cyan-400 w-10 text-center cursor-pointer"
              title="Reset zoom ke 100% / Fit Timeline (Shift + Z)"
            >
              {Math.round(zoomLevel * 100)}%
            </button>
            <button
              type="button"
              onClick={() => applyZoomAnchored(zoomLevel * 1.28)}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perbesar Timeline (Ctrl/Alt + Scroll Atas atau tombol +)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Hidden shared file input for uploading footage directly into any V2+ upper video track */}
      {onUploadOverlayTrackVideos && (
        <input
          ref={overlayFileInputRef}
          type="file"
          accept="video/*,.mp4,.mov,.webm,.mkv"
          multiple
          onChange={(e) => {
            const targetId = pendingUploadTrackIdRef.current;
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (targetId && files.length > 0) {
              onUploadOverlayTrackVideos(targetId, files, currentTime);
            }
            e.target.value = '';
          }}
          className="hidden"
        />
      )}

      {/* Contextual Multi-Track Video Control Strip (appears cleanly whenever V2+ track exists) */}
      {activeControlOverlayTrack && onUpdateOverlayVideoTrack && (
        <div className="px-2.5 sm:px-3 py-1 border-b border-zinc-800/80 bg-[#12151c] flex items-center justify-between gap-2 text-[11px] shrink-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 font-semibold text-violet-300">
              <Film className="w-3 h-3" />
              {activeControlOverlayTrack.name}
            </span>
            <div className="inline-flex items-center rounded bg-[#1b1f29] border border-zinc-800 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                    displayMode: 'split-top-bottom',
                  })
                }
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer ${
                  activeControlOverlayTrack.displayMode === 'split-top-bottom'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
                title="Bagi layar atas (track ini) & bawah (V1)"
              >
                <Rows2 className="w-3 h-3" />
                <span>Split Atas-Bawah</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                    displayMode: 'overlay',
                  })
                }
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer ${
                  activeControlOverlayTrack.displayMode === 'overlay'
                    ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
                title="Layer penuh menimpa V1 di bawahnya"
              >
                <Layers className="w-3 h-3" />
                <span>Overlay (Menimpa)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                    displayMode: 'pip',
                  })
                }
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer ${
                  activeControlOverlayTrack.displayMode === 'pip'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
                title="Kotak Picture-in-Picture di atas V1"
              >
                <PictureInPicture2 className="w-3 h-3" />
                <span>PiP</span>
              </button>
            </div>

            {activeControlOverlayTrack.displayMode === 'split-top-bottom' && (
              <>
                <div className="w-px h-3.5 bg-zinc-800 mx-0.5" />
                <label className="flex items-center gap-1 text-zinc-400">
                  <span>Rasio</span>
                  <input
                    type="range"
                    min={0.25}
                    max={0.75}
                    step={0.05}
                    value={activeControlOverlayTrack.splitRatio || 0.5}
                    onChange={(e) =>
                      onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                        splitRatio: parseFloat(e.target.value),
                      })
                    }
                    className="w-14 accent-cyan-400 cursor-pointer h-1"
                  />
                  <span className="font-mono text-[10px] text-cyan-300 tabular-nums w-8">
                    {Math.round((activeControlOverlayTrack.splitRatio || 0.5) * 100)}%
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                      swapSplit: !activeControlOverlayTrack.swapSplit,
                    })
                  }
                  className={`px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer transition-colors ${
                    activeControlOverlayTrack.swapSplit
                      ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                      : 'bg-[#1c1f26] border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                  title="Tukar posisi layar Atas & Bawah antara V1 dan track ini"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>{activeControlOverlayTrack.swapSplit ? 'V1 Atas' : 'V2 Atas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                      showDivider: activeControlOverlayTrack.showDivider === false,
                    })
                  }
                  className={`px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                    activeControlOverlayTrack.showDivider !== false
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200'
                      : 'bg-[#1c1f26] border-zinc-800 text-zinc-500'
                  }`}
                  title="Tampilkan/sembunyikan garis pemisah tengah"
                >
                  Garis
                </button>
              </>
            )}

            {activeControlOverlayTrack.displayMode === 'overlay' && (
              <>
                <div className="w-px h-3.5 bg-zinc-800 mx-0.5" />
                <label className="flex items-center gap-1 text-zinc-400">
                  <span>Opasitas</span>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={activeControlOverlayTrack.opacity ?? 1}
                    onChange={(e) =>
                      onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                        opacity: parseFloat(e.target.value),
                      })
                    }
                    className="w-16 accent-violet-400 cursor-pointer h-1"
                  />
                  <span className="font-mono text-[10px] text-violet-300 tabular-nums w-8">
                    {Math.round((activeControlOverlayTrack.opacity ?? 1) * 100)}%
                  </span>
                </label>
              </>
            )}

            {activeControlOverlayTrack.displayMode === 'pip' && (
              <>
                <div className="w-px h-3.5 bg-zinc-800 mx-0.5" />
                <label className="flex items-center gap-1 text-zinc-400">
                  <span>Ukuran</span>
                  <input
                    type="range"
                    min={0.22}
                    max={0.62}
                    step={0.02}
                    value={activeControlOverlayTrack.pipScale ?? 0.36}
                    onChange={(e) =>
                      onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                        pipScale: parseFloat(e.target.value),
                      })
                    }
                    className="w-14 accent-amber-400 cursor-pointer h-1"
                  />
                  <span className="font-mono text-[10px] text-amber-300 tabular-nums w-7">
                    {Math.round((activeControlOverlayTrack.pipScale ?? 0.36) * 100)}%
                  </span>
                </label>
                <select
                  value={activeControlOverlayTrack.pipPosition || 'top-right'}
                  onChange={(e) =>
                    onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                      pipPosition: e.target.value as PipPosition,
                    })
                  }
                  className="bg-[#1c1f26] border border-zinc-800 rounded px-1.5 py-0.5 text-[10.5px] text-zinc-200 outline-none cursor-pointer"
                  aria-label="Posisi PiP"
                >
                  <option value="top-right">Kanan Atas</option>
                  <option value="top-left">Kiri Atas</option>
                  <option value="bottom-right">Kanan Bawah</option>
                  <option value="bottom-left">Kiri Bawah</option>
                  <option value="center">Tengah</option>
                </select>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateOverlayVideoTrack(activeControlOverlayTrack.id, {
                  muted: !activeControlOverlayTrack.muted,
                })
              }
              className={`px-1.5 py-0.5 rounded border flex items-center gap-1 cursor-pointer transition-colors ${
                activeControlOverlayTrack.muted
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#1c1f26] border-zinc-800 text-zinc-300 hover:text-white'
              }`}
              title={activeControlOverlayTrack.muted ? 'Aktifkan suara track ini' : 'Bisukan suara track ini'}
            >
              {activeControlOverlayTrack.muted ? (
                <VolumeX className="w-3 h-3" />
              ) : (
                <Volume2 className="w-3 h-3 text-emerald-400" />
              )}
              <span className="hidden sm:inline">
                {activeControlOverlayTrack.muted ? 'Bisu' : 'Suara'}
              </span>
            </button>
            {selectedOverlayClip && onUpdateOverlayTrackClips && (
              <button
                type="button"
                onClick={() => {
                  const nextRot = (((selectedOverlayClip.rotation || 0) + 90) % 360) as
                    | 0
                    | 90
                    | 180
                    | 270;
                  onUpdateOverlayTrackClips(
                    activeControlOverlayTrack.id,
                    activeControlOverlayTrack.clips.map((c) =>
                      c.id === selectedOverlayClip.id ? { ...c, rotation: nextRot } : c
                    )
                  );
                }}
                className="px-1.5 py-0.5 rounded border bg-[#1c1f26] border-zinc-800 text-zinc-300 hover:text-cyan-300 flex items-center gap-1 cursor-pointer transition-colors"
                title="Putar klip terpilih 90°"
              >
                <RotateCw className="w-3 h-3" />
                <span className="hidden md:inline">Putar</span>
              </button>
            )}
            {onUploadOverlayTrackVideos && (
              <button
                type="button"
                onClick={() => triggerOverlayTrackUpload(activeControlOverlayTrack.id)}
                className="px-2 py-0.5 rounded bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/50 text-violet-200 flex items-center gap-1 cursor-pointer transition-colors"
                title={`Unggah footage video ke ${activeControlOverlayTrack.name} di posisi playhead`}
              >
                <Upload className="w-3 h-3" />
                <span>+ Video</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Multitrack Rows (Vertical Scroll syncs headers + tracks cleanly; Ctrl+Scroll zooms, Shift+Scroll pans horizontally) */}
      <div
        ref={timelineViewportRef}
        className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden"
      >
        <div className="flex min-h-full w-full">
          {/* Track Headers (with CapCut-style Eye/Mute visibility toggles & quick + add buttons) */}
          <div className="w-28 sm:w-32 shrink-0 bg-[#111318] border-r border-zinc-800/90 flex flex-col text-[11px] text-zinc-400">
            <div className="h-6 border-b border-zinc-800/70 px-2.5 flex items-center font-mono text-zinc-500 text-[10px]">
              Time
            </div>
            {/* Script Track Header */}
            <div
              className={`h-7 border-b border-zinc-800/60 px-1.5 sm:px-2 flex items-center justify-between gap-1 transition-colors ${
                dropHighlightTrack === 'script'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : trackVisibility.script
                  ? 'text-zinc-300'
                  : 'text-zinc-500 bg-zinc-950/50'
              }`}
            >
              <div className={`flex items-center gap-1.5 min-w-0 ${!trackVisibility.script ? 'opacity-50' : ''}`}>
                <FileText className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="truncate">Script</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onToggleTrackVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackVisibility('script')}
                    className={`p-0.5 rounded transition-colors cursor-pointer ${
                      trackVisibility.script
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                        : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                    }`}
                    title={trackVisibility.script ? 'Sembunyikan baris Script' : 'Tampilkan baris Script'}
                    aria-label={trackVisibility.script ? 'Sembunyikan baris Script' : 'Tampilkan baris Script'}
                  >
                    {trackVisibility.script ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                )}
                {onQuickAddScript && (
                  <button
                    type="button"
                    onClick={onQuickAddScript}
                    className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-purple-300 cursor-pointer shrink-0"
                    title="Tambah catatan script di posisi playhead"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            {/* Teks Track Header */}
            <div
              className={`h-7 border-b border-zinc-800/60 px-1.5 sm:px-2 flex items-center justify-between gap-1 transition-colors ${
                dropHighlightTrack === 'caption'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : trackVisibility.caption
                  ? 'text-zinc-300'
                  : 'text-zinc-500 bg-zinc-950/50'
              }`}
            >
              <div className={`flex items-center gap-1.5 min-w-0 ${!trackVisibility.caption ? 'opacity-50' : ''}`}>
                <Subtitles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Teks</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onToggleTrackVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackVisibility('caption')}
                    className={`p-0.5 rounded transition-colors cursor-pointer ${
                      trackVisibility.caption
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                        : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                    }`}
                    title={trackVisibility.caption ? 'Sembunyikan Teks di video' : 'Tampilkan Teks di video'}
                    aria-label={trackVisibility.caption ? 'Sembunyikan Teks di video' : 'Tampilkan Teks di video'}
                  >
                    {trackVisibility.caption ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                )}
                {onQuickAddCaption && (
                  <button
                    type="button"
                    onClick={onQuickAddCaption}
                    className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-amber-300 cursor-pointer shrink-0"
                    title="Tambah subtitle di posisi playhead"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            {/* B-Roll Track Header */}
            <div
              className={`h-8 border-b border-zinc-800/60 px-1.5 sm:px-2 flex items-center justify-between gap-1 transition-colors ${
                dropHighlightTrack === 'broll'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : trackVisibility.broll
                  ? 'text-zinc-300'
                  : 'text-zinc-500 bg-zinc-950/50'
              }`}
            >
              <div className={`flex items-center gap-1.5 min-w-0 ${!trackVisibility.broll ? 'opacity-50' : ''}`}>
                <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">B-Roll</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onToggleTrackVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackVisibility('broll')}
                    className={`p-0.5 rounded transition-colors cursor-pointer ${
                      trackVisibility.broll
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                        : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                    }`}
                    title={trackVisibility.broll ? 'Sembunyikan B-Roll di video' : 'Tampilkan B-Roll di video'}
                    aria-label={trackVisibility.broll ? 'Sembunyikan B-Roll di video' : 'Tampilkan B-Roll di video'}
                  >
                    {trackVisibility.broll ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                )}
                {onQuickAddBroll && (
                  <button
                    type="button"
                    onClick={onQuickAddBroll}
                    className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-amber-300 cursor-pointer shrink-0"
                    title="Tambah B-Roll Pro di posisi playhead"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            {/* Extra Upper Video Track Headers (V4 -> V3 -> V2, stacked visually above V1) */}
            {stackedOverlayTracks.map((track) => {
              const origIndex = overlayVideoTracks.findIndex((t) => t.id === track.id);
              const accent = OVERLAY_ACCENTS[origIndex % OVERLAY_ACCENTS.length];
              const isFocused = activeControlOverlayTrack?.id === track.id;
              const modeShortLabel =
                track.displayMode === 'split-top-bottom'
                  ? 'Split'
                  : track.displayMode === 'pip'
                  ? 'PiP'
                  : 'Layer';
              return (
                <div
                  key={track.id}
                  onClick={() => setFocusedOverlayTrackId(track.id)}
                  className={`h-9 border-b border-zinc-800/60 px-1.5 sm:px-2 flex items-center justify-between gap-1 font-medium transition-colors cursor-pointer ${
                    dropOverlayTrackId === track.id
                      ? 'bg-violet-500/20 text-violet-100'
                      : !track.visible
                      ? 'text-zinc-500 bg-zinc-950/50'
                      : isFocused
                      ? 'bg-violet-500/10 text-zinc-100'
                      : 'text-zinc-200 hover:bg-zinc-900/60'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1 min-w-0 ${
                      !track.visible ? 'opacity-50' : ''
                    }`}
                  >
                    <Film className={`w-3 h-3 shrink-0 ${accent.badge}`} />
                    <span className="truncate text-[10.5px]">{track.name.replace(' Video', '')}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleOverlayDisplayMode(track);
                      }}
                      className="px-1 py-0.5 rounded bg-zinc-800/90 hover:bg-violet-500/30 border border-zinc-700/80 text-[8.5px] font-semibold text-zinc-200 cursor-pointer shrink-0"
                      title="Klik untuk ganti mode: Split Atas-Bawah / Overlay Menimpa / PiP"
                    >
                      {modeShortLabel}
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onUpdateOverlayVideoTrack && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateOverlayVideoTrack(track.id, { visible: !track.visible });
                        }}
                        className={`p-0.5 rounded transition-colors cursor-pointer ${
                          track.visible
                            ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                            : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                        }`}
                        title={
                          track.visible
                            ? `Sembunyikan ${track.name}`
                            : `Tampilkan ${track.name}`
                        }
                      >
                        {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                    )}
                    {onUploadOverlayTrackVideos && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerOverlayTrackUpload(track.id);
                        }}
                        className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-violet-300 cursor-pointer shrink-0"
                        title={`Tambah footage video ke ${track.name} di posisi playhead`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                    {onRemoveOverlayVideoTrack && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveOverlayVideoTrack(track.id);
                        }}
                        className="p-0.5 rounded hover:bg-zinc-800 text-zinc-500 hover:text-rose-400 cursor-pointer shrink-0"
                        title={`Hapus track ${track.name}`}
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* V1 Video Track Header */}
            <div
              className={`h-9 border-b border-zinc-800/60 px-1.5 sm:px-2 flex items-center justify-between gap-1 font-medium transition-colors ${
                dropHighlightTrack === 'video'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : trackVisibility.video
                  ? 'text-zinc-200'
                  : 'text-zinc-500 bg-zinc-950/50'
              }`}
            >
              <div className={`flex items-center gap-1.5 min-w-0 ${!trackVisibility.video ? 'opacity-50' : ''}`}>
                <Film className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="truncate">V1 Video</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onToggleTrackVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackVisibility('video')}
                    className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                      trackVisibility.video
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                        : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                    }`}
                    title={trackVisibility.video ? 'Sembunyikan tampilan V1 Video' : 'Tampilkan V1 Video'}
                    aria-label={trackVisibility.video ? 'Sembunyikan tampilan V1 Video' : 'Tampilkan V1 Video'}
                  >
                    {trackVisibility.video ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                )}
                {onAddOverlayVideoTrack && (
                  <button
                    type="button"
                    onClick={() => onAddOverlayVideoTrack('split-top-bottom')}
                    disabled={overlayVideoTracks.length >= 4}
                    className="p-0.5 rounded hover:bg-zinc-800 disabled:opacity-30 text-zinc-400 hover:text-violet-300 cursor-pointer shrink-0"
                    title={`Tambah track footage di atas V1 (V${overlayVideoTracks.length + 2})`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            {/* A1 Audio Track Header */}
            <div
              className={`h-7 px-1.5 sm:px-2 flex items-center justify-between gap-1 transition-colors ${
                trackVisibility.audio ? 'text-zinc-300' : 'text-zinc-500 bg-zinc-950/50'
              }`}
            >
              <div className={`flex items-center gap-1.5 min-w-0 ${!trackVisibility.audio ? 'opacity-50' : ''}`}>
                <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">A1 Audio</span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onToggleTrackVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleTrackVisibility('audio')}
                    className={`p-0.5 rounded transition-colors cursor-pointer ${
                      trackVisibility.audio
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                        : 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                    }`}
                    title={trackVisibility.audio ? 'Bisukan / nonaktifkan A1 Audio' : 'Aktifkan A1 Audio'}
                    aria-label={trackVisibility.audio ? 'Bisukan A1 Audio' : 'Aktifkan A1 Audio'}
                  >
                    {trackVisibility.audio ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                  </button>
                )}
                {onUploadBgm && (
                  <>
                    <input
                      ref={bgmFileInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          onUploadBgm(f);
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bgmFileInputRef.current?.click()}
                      className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-emerald-300 cursor-pointer shrink-0"
                      title={bgmTrack ? 'Ganti musik latar BGM (MP3/WAV)' : 'Impor musik latar BGM (MP3/WAV)'}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Horizontally Scrollable Zoomed Tracks Canvas + Drag-and-Drop Drop Zone */}
          <div
            ref={scrollContainerRef}
            onDragOver={handleTrackDragOver}
            onDragLeave={handleTrackDragLeave}
            onDrop={handleTrackDrop}
            className="flex-1 bg-[#0d0f13] overflow-x-auto overflow-y-hidden"
          >
            <div
              ref={trackContentRef}
              onPointerDown={handleBackgroundPointerDown}
              className={`relative min-h-full min-w-full cursor-default ${
                zoomLevel <= 1 ? 'touch-none' : ''
              }`}
              style={{ width: `${zoomLevel * 100}%` }}
            >
              {/* Ruler (click/touch-drag to scrub playhead smoothly on mobile & desktop) */}
              <div
                onPointerDown={handlePlayheadPointerDown}
                className="h-6 w-full border-b border-zinc-800/80 bg-[#111318] relative cursor-ew-resize touch-none"
                title="Geser kiri/kanan untuk memindahkan garis waktu"
              >
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 bottom-0 border-l border-zinc-800 pl-1 text-[9px] font-mono tabular-nums text-zinc-500 pointer-events-none flex items-center"
                    style={{ left: `${(t / totalDuration) * 100}%` }}
                  >
                    {Number.isInteger(t) ? `${t}s` : `${t.toFixed(1)}s`}
                  </div>
                ))}
              </div>

              {/* TRACK 1: SCRIPT (Draggable + Trimmable + Double-click Detail Pop-up) */}
              <div
                className={`h-7 w-full border-b border-zinc-800/50 relative transition-all ${
                  dropHighlightTrack === 'script'
                    ? 'bg-cyan-500/12 ring-1 ring-inset ring-cyan-400/60'
                    : ''
                } ${!trackVisibility.script ? 'opacity-25 saturate-0' : ''}`}
              >
                {scripts.map((sc) => {
                  const scDur = Math.max(MIN_CLIP_DUR, sc.endSec - sc.startSec);
                  const leftPercent = (sc.startSec / totalDuration) * 100;
                  const widthPercent = (scDur / totalDuration) * 100;
                  const isSelected = isItemSelected('script', sc.id);

                  return (
                    <div
                      key={sc.id}
                      data-timeline-item="true"
                      data-track="script"
                      data-id={sc.id}
                      onPointerDown={(e) =>
                        startClipDrag(e, 'script', sc.id, 'move', sc.startSec, scDur)
                      }
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onEditScript?.(sc);
                      }}
                      className={`absolute top-0.5 bottom-0.5 rounded px-2 flex items-center justify-between overflow-hidden text-[10px] text-white group cursor-grab active:cursor-grabbing border transition-colors ${
                        isSelected ? 'ring-1 ring-white/90 z-20' : 'z-10'
                      }`}
                      style={{
                        left: `${leftPercent}%`,
                        width: `${Math.max(1.8, widthPercent)}%`,
                        backgroundColor: isSelected ? `${sc.color}55` : `${sc.color}2e`,
                        borderColor: isSelected ? '#ffffff' : `${sc.color}aa`,
                      }}
                      title={`Script: ${sc.title} (${sc.startSec.toFixed(1)}s–${sc.endSec.toFixed(1)}s) · Double-klik untuk edit detail · Geser / trim tepi`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'script', sc.id, 'trim-left', sc.startSec, scDur)
                        }
                        className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected ? 'bg-white/90' : 'bg-transparent group-hover:bg-white/50'
                        }`}
                        title="Tarik untuk trim awal script"
                      />

                      <span className="truncate font-medium px-1 pointer-events-none">
                        {sc.title}
                      </span>

                      <div className="flex items-center gap-0.5 mr-1 shrink-0 z-10">
                        {onEditScript && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditScript(sc);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-100 hover:text-cyan-300 cursor-pointer"
                            title="Edit detail script"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {onDeleteScript && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteScript(sc.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-200 hover:text-rose-400 cursor-pointer"
                            title="Hapus script"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>

                      {/* Right Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'script', sc.id, 'trim-right', sc.startSec, scDur)
                        }
                        className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected ? 'bg-white/90' : 'bg-transparent group-hover:bg-white/50'
                        }`}
                        title="Tarik untuk trim akhir script"
                      />
                    </div>
                  );
                })}
              </div>

              {/* TRACK 2: TEKS / SUBTITLES (Draggable + Trimmable + Double-click Detail Pop-up) */}
              <div
                className={`h-7 w-full border-b border-zinc-800/50 relative transition-colors ${
                  dropHighlightTrack === 'caption'
                    ? 'bg-cyan-500/12 ring-1 ring-inset ring-cyan-400/60'
                    : ''
                } ${!trackVisibility.caption ? 'opacity-25 saturate-0' : ''}`}
              >
                {captions.map((cap) => {
                  const capDur = Math.max(MIN_CLIP_DUR, cap.endSec - cap.startSec);
                  const leftPercent = (cap.startSec / totalDuration) * 100;
                  const widthPercent = (capDur / totalDuration) * 100;
                  const isSelected = isItemSelected('caption', cap.id);

                  return (
                    <div
                      key={cap.id}
                      data-timeline-item="true"
                      data-track="caption"
                      data-id={cap.id}
                      onPointerDown={(e) =>
                        startClipDrag(e, 'caption', cap.id, 'move', cap.startSec, capDur)
                      }
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onEditCaption?.(cap);
                      }}
                      className={`absolute top-0.5 bottom-0.5 rounded px-2 flex items-center justify-between overflow-hidden text-[10px] text-amber-100 group cursor-grab active:cursor-grabbing border transition-colors ${
                        isSelected
                          ? 'bg-amber-500/35 border-white ring-1 ring-white/80 z-20'
                          : 'bg-amber-500/20 border-amber-500/55 hover:border-amber-300 z-10'
                      }`}
                      style={{
                        left: `${leftPercent}%`,
                        width: `${Math.max(1.5, widthPercent)}%`,
                      }}
                      title={`Teks: ${cap.text} (${cap.startSec.toFixed(1)}s–${cap.endSec.toFixed(1)}s) · Double-klik untuk edit detail · Geser / trim tepi`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'caption', cap.id, 'trim-left', cap.startSec, capDur)
                        }
                        className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected
                            ? 'bg-white/90'
                            : 'bg-transparent group-hover:bg-amber-300/70'
                        }`}
                        title="Tarik untuk trim awal teks"
                      />

                      <span className="truncate font-medium px-1 pointer-events-none">
                        {cap.text}
                      </span>

                      <div className="flex items-center gap-0.5 mr-1 shrink-0 z-10">
                        {onEditCaption && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditCaption(cap);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-amber-100 hover:text-cyan-300 cursor-pointer"
                            title="Edit detail teks (atau double-klik)"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {onDeleteCaption && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCaption(cap.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-amber-200 hover:text-rose-400 cursor-pointer"
                            title="Hapus subtitle"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>

                      {/* Right Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'caption', cap.id, 'trim-right', cap.startSec, capDur)
                        }
                        className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected
                            ? 'bg-white/90'
                            : 'bg-transparent group-hover:bg-amber-300/70'
                        }`}
                        title="Tarik untuk trim akhir teks"
                      />
                    </div>
                  );
                })}
              </div>

              {/* TRACK 3: B-ROLL (Draggable + Trimmable + Double-click Detail Pop-up) */}
              <div
                className={`h-8 w-full border-b border-zinc-800/50 relative transition-all ${
                  dropHighlightTrack === 'broll'
                    ? 'bg-cyan-500/12 ring-1 ring-inset ring-cyan-400/60'
                    : ''
                } ${!trackVisibility.broll ? 'opacity-25 saturate-0' : ''}`}
              >
                {brolls.map((b) => {
                  const leftPercent = (b.startSec / totalDuration) * 100;
                  const widthPercent = (b.duration / totalDuration) * 100;
                  const isDoc = b.type === 'documentary';
                  const isSelected = isItemSelected('broll', b.id);

                  return (
                    <div
                      key={b.id}
                      data-timeline-item="true"
                      data-track="broll"
                      data-id={b.id}
                      onPointerDown={(e) =>
                        startClipDrag(e, 'broll', b.id, 'move', b.startSec, b.duration)
                      }
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onEditBroll?.(b);
                      }}
                      className={`absolute top-1 bottom-1 rounded px-2 flex items-center justify-between overflow-hidden text-[10px] group cursor-grab active:cursor-grabbing border transition-colors ${
                        isSelected
                          ? isDoc
                            ? 'bg-amber-400/35 border-white ring-1 ring-white/80 text-white z-20'
                            : 'bg-cyan-500/35 border-white ring-1 ring-white/80 text-white z-20'
                          : isDoc
                          ? 'bg-amber-400/18 border-amber-400/65 text-amber-200 hover:border-amber-300 z-10'
                          : 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200 hover:border-cyan-400 z-10'
                      }`}
                      style={{
                        left: `${leftPercent}%`,
                        width: `${Math.max(1.8, widthPercent)}%`,
                      }}
                      title={`B-Roll: ${b.title} (${b.startSec.toFixed(1)}s–${(
                        b.startSec + b.duration
                      ).toFixed(1)}s)${
                        b.transitionIn && b.transitionIn !== 'none'
                          ? ` · Transisi: ${getTransitionMeta(b.transitionIn).label}`
                          : ''
                      }${
                        b.sfxType && b.sfxType !== 'none'
                          ? ` · SFX: ${getSfxMeta(b.sfxType).label}`
                          : ''
                      } · Double-klik untuk edit teks · Geser / trim tepi`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'broll', b.id, 'trim-left', b.startSec, b.duration)
                        }
                        className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected
                            ? 'bg-white/95'
                            : 'bg-transparent group-hover:bg-amber-300/80'
                        }`}
                        title="Tarik tepi kiri untuk potong awal B-Roll"
                      />

                      <div className="flex items-center gap-1 min-w-0 px-1 pointer-events-none">
                        {((b.transitionIn && b.transitionIn !== 'none') ||
                          (b.sfxType && b.sfxType !== 'none')) && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/45 border border-cyan-400/45 text-[8px] font-bold text-cyan-300 shrink-0">
                            <Zap className="w-2 h-2" />
                            {b.transitionIn && b.transitionIn !== 'none'
                              ? getTransitionMeta(b.transitionIn).shortLabel
                              : getSfxMeta(b.sfxType).shortLabel}
                          </span>
                        )}
                        <span className="truncate font-medium">
                          {b.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 mr-1 shrink-0 z-10">
                        {onEditBroll && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditBroll(b);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-100 hover:text-cyan-300 cursor-pointer"
                            title="Edit teks & isi B-Roll (atau double-klik)"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {onDeleteBroll && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteBroll(b.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-200 hover:text-rose-400 cursor-pointer"
                            title="Hapus B-Roll"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>

                      {/* Right Trim Handle */}
                      <div
                        onPointerDown={(e) =>
                          startClipDrag(e, 'broll', b.id, 'trim-right', b.startSec, b.duration)
                        }
                        className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                          isSelected
                            ? 'bg-white/95'
                            : 'bg-transparent group-hover:bg-amber-300/80'
                        }`}
                        title="Tarik tepi kanan untuk ubah durasi B-Roll"
                      />
                    </div>
                  );
                })}
              </div>

              {/* EXTRA UPPER VIDEO TRACKS (V4 -> V3 -> V2, stacked visually above V1) */}
              {stackedOverlayTracks.map((track) => {
                const origIndex = overlayVideoTracks.findIndex((t) => t.id === track.id);
                const accent = OVERLAY_ACCENTS[origIndex % OVERLAY_ACCENTS.length];
                return (
                  <div
                    key={track.id}
                    onDragOver={(e) => {
                      const hasFiles = Array.from(e.dataTransfer.types || []).includes('Files');
                      if (hasFiles || activeDragKind === 'media') {
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'copy';
                        setDropOverlayTrackId(track.id);
                        const rawSec = clientXToTime(e.clientX);
                        const snappedSec = applySnap(rawSec, '__drop__', 'overlay-video');
                        setDropIndicatorSec(
                          Number(Math.max(0, Math.min(totalDuration, snappedSec)).toFixed(2))
                        );
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDropOverlayTrackId((prev) => (prev === track.id ? null : prev));
                      }
                    }}
                    onDrop={(e) => {
                      const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                        f.type.startsWith('video/')
                      );
                      const finalSec =
                        dropIndicatorSec !== null ? dropIndicatorSec : clientXToTime(e.clientX);
                      if (files.length > 0 && onUploadOverlayTrackVideos) {
                        e.preventDefault();
                        e.stopPropagation();
                        setDropOverlayTrackId(null);
                        setDropIndicatorSec(null);
                        onUploadOverlayTrackVideos(track.id, files, finalSec);
                        setFocusedOverlayTrackId(track.id);
                        return;
                      }
                      const raw =
                        e.dataTransfer.getData(LIBRARY_DRAG_MIME) ||
                        e.dataTransfer.getData('text/plain');
                      if (raw && onDropLibraryMediaToOverlayTrack) {
                        try {
                          const payload = JSON.parse(raw) as LibraryDragPayload;
                          if (payload && payload.kind === 'media') {
                            e.preventDefault();
                            e.stopPropagation();
                            setDropOverlayTrackId(null);
                            setDropIndicatorSec(null);
                            onLibraryDragEnd?.();
                            onDropLibraryMediaToOverlayTrack(track.id, payload, finalSec);
                            setFocusedOverlayTrackId(track.id);
                          }
                        } catch {
                          // ignore non-JSON
                        }
                      }
                    }}
                    className={`h-9 w-full border-b border-zinc-800/50 relative transition-all ${
                      dropOverlayTrackId === track.id
                        ? 'bg-violet-500/15 ring-1 ring-inset ring-violet-400/70'
                        : 'bg-[#13151c]/70'
                    } ${!track.visible ? 'opacity-25 saturate-0' : ''}`}
                  >
                    {track.clips.length > 0 ? (
                      track.clips.map((clip, idx) => {
                        const leftPercent = (clip.startSec / totalDuration) * 100;
                        const widthPercent = (clip.duration / totalDuration) * 100;
                        const isSelected = isItemSelected('overlay-video', clip.id);

                        return (
                          <div
                            key={clip.id}
                            data-timeline-item="true"
                            data-track="overlay-video"
                            data-track-id={track.id}
                            data-id={clip.id}
                            onPointerDown={(e) =>
                              startClipDrag(
                                e,
                                'overlay-video',
                                clip.id,
                                'move',
                                clip.startSec,
                                clip.duration,
                                clip.sourceStartSec,
                                clip.sourceDuration,
                                track.id
                              )
                            }
                            className={`absolute top-1 bottom-1 rounded border px-2.5 flex items-center justify-between overflow-hidden group cursor-grab active:cursor-grabbing transition-colors ${
                              isSelected ? `${accent.clipSelected} z-20` : `${accent.clip} z-10`
                            }`}
                            style={{
                              left: `${leftPercent}%`,
                              width: `${Math.max(1.5, widthPercent)}%`,
                            }}
                            title={`${track.name} · ${clip.title} (${clip.duration.toFixed(
                              1
                            )}s) · Geser kiri/kanan untuk pindah posisi, tarik tepi untuk trim, tekan S untuk Split`}
                          >
                            {/* Left Trim Handle */}
                            <div
                              onPointerDown={(e) =>
                                startClipDrag(
                                  e,
                                  'overlay-video',
                                  clip.id,
                                  'trim-left',
                                  clip.startSec,
                                  clip.duration,
                                  clip.sourceStartSec,
                                  clip.sourceDuration,
                                  track.id
                                )
                              }
                              className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                                isSelected
                                  ? 'bg-white/95'
                                  : 'bg-transparent group-hover:bg-violet-300/80'
                              }`}
                              title="Tarik tepi kiri untuk trim awal video"
                            />

                            <div className="flex items-center gap-1.5 truncate text-[11px] pointer-events-none">
                              <span className="font-mono text-[9.5px] opacity-80">
                                {track.name.replace(' Video', '')}#{idx + 1}
                              </span>
                              <span className="font-medium truncate">{clip.title}</span>
                              {Boolean(clip.rotation) && (
                                <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/55 border border-cyan-400/50 text-[8px] font-bold text-cyan-200 shrink-0">
                                  <RotateCw className="w-2 h-2 text-cyan-300" />
                                  {clip.rotation}°
                                </span>
                              )}
                              <span className="text-[10px] text-zinc-200/80 font-mono tabular-nums hidden md:inline">
                                {clip.duration.toFixed(1)}s
                              </span>
                            </div>

                            {onDeleteOverlayClip && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteOverlayClip(track.id, clip.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 mr-1 text-zinc-200 hover:text-rose-400 cursor-pointer shrink-0 z-10"
                                title="Hapus klip footage ini"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}

                            {/* Right Trim Handle */}
                            <div
                              onPointerDown={(e) =>
                                startClipDrag(
                                  e,
                                  'overlay-video',
                                  clip.id,
                                  'trim-right',
                                  clip.startSec,
                                  clip.duration,
                                  clip.sourceStartSec,
                                  clip.sourceDuration,
                                  track.id
                                )
                              }
                              className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                                isSelected
                                  ? 'bg-white/95'
                                  : 'bg-transparent group-hover:bg-violet-300/80'
                              }`}
                              title="Tarik tepi kanan untuk trim akhir video"
                            />
                          </div>
                        );
                      })
                    ) : (
                      <div className="h-full flex items-center px-3">
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerOverlayTrackUpload(track.id);
                          }}
                          className="text-[10.5px] text-zinc-400 hover:text-violet-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3 text-violet-400" />
                          <span>
                            Klik + atau seret footage video ke {track.name} (
                            {track.displayMode === 'split-top-bottom'
                              ? 'Split Atas-Bawah'
                              : track.displayMode === 'pip'
                              ? 'Picture-in-Picture'
                              : 'Overlay Menimpa V1'}
                            )
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* TRACK 4: V1 VIDEO (Selectable + Split + Left/Right Trim Handles) */}
              <div
                className={`h-9 w-full border-b border-zinc-800/50 relative transition-all ${
                  dropHighlightTrack === 'video'
                    ? 'bg-cyan-500/12 ring-1 ring-inset ring-cyan-400/60'
                    : ''
                } ${!trackVisibility.video ? 'opacity-25 saturate-0' : ''}`}
              >
                {videoClips.length > 0 ? (
                  videoClips.map((clip, idx) => {
                    const leftPercent = (clip.startSec / totalDuration) * 100;
                    const widthPercent = (clip.duration / totalDuration) * 100;
                    const isSelected = isItemSelected('video', clip.id);

                    return (
                      <div
                        key={clip.id}
                        data-timeline-item="true"
                        data-track="video"
                        data-id={clip.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (e.ctrlKey || e.metaKey || e.shiftKey) {
                            e.preventDefault();
                            toggleItemInSelection({ track: 'video', id: clip.id });
                            return;
                          }
                          applySelectionList([{ track: 'video', id: clip.id }]);
                          if (e.pointerType !== 'touch' || zoomLevel <= 1) {
                            startScrubAtPointer(e, { keepSelection: true });
                          } else {
                            onSeek(clientXToTime(e.clientX));
                          }
                        }}
                        className={`absolute top-1 bottom-1 rounded border px-2.5 flex items-center justify-between overflow-hidden group cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-teal-700/55 border-white ring-1 ring-white/80 text-white z-20'
                            : 'bg-teal-900/45 border-teal-500/60 hover:border-cyan-400 text-teal-50 z-10'
                        }`}
                        style={{
                          left: `${leftPercent}%`,
                          width: `${Math.max(1.5, widthPercent)}%`,
                        }}
                        title={`${clip.title} (${clip.duration.toFixed(1)}s)${
                          clip.cameraMotion && clip.cameraMotion.type !== 'none'
                            ? ` · Kamera: ${getCameraMotionMeta(clip.cameraMotion.type).label}`
                            : ''
                        }${
                          clip.transitionIn && clip.transitionIn !== 'none'
                            ? ` · Transisi: ${getTransitionMeta(clip.transitionIn).label}`
                            : ''
                        }${
                          clip.sfxType && clip.sfxType !== 'none'
                            ? ` · SFX: ${getSfxMeta(clip.sfxType).label}`
                            : ''
                        } · Klik untuk pilih, tekan Split (S) untuk memotong, tarik tepi untuk trim`}
                      >
                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) =>
                            startClipDrag(
                              e,
                              'video',
                              clip.id,
                              'trim-left',
                              clip.startSec,
                              clip.duration,
                              clip.sourceStartSec,
                              clip.sourceDuration
                            )
                          }
                          className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                            isSelected
                              ? 'bg-white/95'
                              : 'bg-transparent group-hover:bg-cyan-400/80'
                          }`}
                          title="Tarik tepi kiri untuk trim awal video"
                        />

                        <div className="flex items-center gap-1.5 truncate text-[11px] pointer-events-none">
                          {((clip.transitionIn && clip.transitionIn !== 'none') ||
                            (clip.sfxType && clip.sfxType !== 'none')) && (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/50 border border-cyan-400/50 text-[8px] font-bold text-cyan-300 shrink-0">
                              <Zap className="w-2 h-2" />
                              {clip.transitionIn && clip.transitionIn !== 'none'
                                ? getTransitionMeta(clip.transitionIn).shortLabel
                                : getSfxMeta(clip.sfxType).shortLabel}
                            </span>
                          )}
                          {clip.cameraMotion && clip.cameraMotion.type !== 'none' && (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/55 border border-rose-400/50 text-[8px] font-bold text-rose-200 shrink-0">
                              <Focus className="w-2 h-2 text-rose-300" />
                              {clip.cameraMotion.type === 'custom-keyframes'
                                ? `KF ${(clip.cameraMotion.keyframes || []).length}`
                                : getCameraMotionMeta(clip.cameraMotion.type).shortLabel}
                            </span>
                          )}
                          {Boolean(clip.rotation) && (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/55 border border-cyan-400/50 text-[8px] font-bold text-cyan-200 shrink-0">
                              <RotateCw className="w-2 h-2 text-cyan-300" />
                              {clip.rotation}°
                            </span>
                          )}
                          {isClipSpeedCurveActive(clip) ? (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/65 border border-violet-400/65 text-[8px] font-bold text-violet-200 font-mono tabular-nums shrink-0">
                              <Activity className="w-2 h-2 text-violet-300" />
                              {getSpeedCurvePresetMeta(clip.speedCurve?.preset)?.shortLabel || 'Kurva'}
                            </span>
                          ) : (
                            clip.speed !== undefined &&
                            Math.abs(clip.speed - 1) > 0.01 && (
                              <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/60 border border-amber-400/60 text-[8px] font-bold text-amber-200 font-mono tabular-nums shrink-0">
                                <Gauge className="w-2 h-2 text-amber-300" />
                                {formatSpeedLabel(clip.speed)}
                              </span>
                            )
                          )}
                          <span className="font-mono text-[10px] text-cyan-300">#{idx + 1}</span>
                          <span className="font-medium truncate">{clip.title}</span>
                          <span className="text-[10px] text-zinc-300 font-mono tabular-nums hidden md:inline">
                            {clip.duration.toFixed(1)}s
                          </span>
                        </div>

                        {/* Miniature CapCut-style Speed Curve Sparkline Overlay on V1 Clip */}
                        {isClipSpeedCurveActive(clip) && (() => {
                          const { linePath: miniCurveLine, areaPath: miniCurveArea } =
                            buildSpeedCurveSvgPaths(clip.speedCurve!.points, 120, 22, 1, 2, 24);
                          return (
                            <svg
                              viewBox="0 0 120 22"
                              preserveAspectRatio="none"
                              className="absolute inset-x-1 bottom-0.5 h-3.5 w-[calc(100%-8px)] pointer-events-none opacity-75"
                            >
                              <path d={miniCurveArea} fill="rgba(167,139,250,0.22)" />
                              <path
                                d={miniCurveLine}
                                fill="none"
                                stroke="#c4b5fd"
                                strokeWidth={1.4}
                                vectorEffect="non-scaling-stroke"
                              />
                            </svg>
                          );
                        })()}

                        {/* Miniature Keyframe Diamonds on V1 Clip Bottom Edge */}
                        {clip.cameraMotion?.type === 'custom-keyframes' &&
                          (clip.cameraMotion.keyframes?.length || 0) > 0 && (
                            <div className="absolute left-2 right-2 bottom-0.5 h-2 pointer-events-none">
                              {(clip.cameraMotion.keyframes || []).map((kf) => {
                                const kfPct = Math.max(
                                  0,
                                  Math.min(100, (kf.timeOffset / Math.max(0.1, clip.duration)) * 100)
                                );
                                return (
                                  <span
                                    key={kf.id}
                                    style={{ left: `${kfPct}%` }}
                                    className="absolute bottom-0 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-rose-400 border border-white/90 shadow-[0_0_5px_rgba(251,113,133,0.9)]"
                                  />
                                );
                              })}
                            </div>
                          )}

                        {videoClips.length > 1 && onDeleteClip && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteClip(clip.id);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 mr-1 text-zinc-200 hover:text-rose-400 cursor-pointer shrink-0 z-10"
                            title="Hapus segmen video ini"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}

                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) =>
                            startClipDrag(
                              e,
                              'video',
                              clip.id,
                              'trim-right',
                              clip.startSec,
                              clip.duration,
                              clip.sourceStartSec,
                              clip.sourceDuration
                            )
                          }
                          className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                            isSelected
                              ? 'bg-white/95'
                              : 'bg-transparent group-hover:bg-cyan-400/80'
                          }`}
                          title="Tarik tepi kanan untuk trim akhir video"
                        />
                      </div>
                    );
                  })
                ) : (
                  <div className="absolute inset-1 rounded bg-indigo-900/35 border border-indigo-600/50 flex items-center px-2.5 text-[11px] text-indigo-200">
                    Main Master Footage
                  </div>
                )}
              </div>

              {/* TRACK 5: A1 AUDIO (Real BGM Music Track) */}
              <div
                className={`h-7 w-full relative transition-all ${
                  !trackVisibility.audio ? 'opacity-30 saturate-0' : ''
                }`}
              >
                {bgmTrack ? (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute top-0.5 bottom-0.5 left-0 rounded border flex items-center justify-between gap-2 px-2 text-[10px] transition-colors ${
                      bgmTrack.muted
                        ? 'bg-zinc-900/70 border-zinc-700/60 text-zinc-400'
                        : 'bg-emerald-950/60 border-emerald-600/55 text-emerald-200'
                    }`}
                    style={{
                      width: bgmTrack.loop
                        ? '100%'
                        : `${Math.min(100, Math.max(8, (bgmTrack.duration / totalDuration) * 100))}%`,
                    }}
                    title={`BGM: ${bgmTrack.title} · Volume ${Math.round(bgmTrack.volume * 100)}%`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Music className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate font-medium">
                        {bgmTrack.title}
                      </span>
                      <span className="font-mono tabular-nums text-[9px] text-emerald-300/80 shrink-0">
                        {bgmTrack.muted ? 'MUTE' : `${Math.round(bgmTrack.volume * 100)}%`}
                      </span>
                      {bgmTrack.loop && (
                        <Repeat className="w-2.5 h-2.5 text-emerald-400/80 shrink-0" />
                      )}
                      {audioDucking && (
                        <span className="font-mono text-cyan-300 shrink-0 hidden sm:inline">
                          Ducking
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onUpdateBgm && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateBgm({ ...bgmTrack, muted: !bgmTrack.muted });
                          }}
                          className="p-0.5 rounded hover:bg-zinc-800/80 text-emerald-300 hover:text-white cursor-pointer"
                          title={bgmTrack.muted ? 'Nyalakan BGM' : 'Bisukan BGM'}
                        >
                          {bgmTrack.muted ? (
                            <VolumeX className="w-3 h-3 text-rose-400" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                        </button>
                      )}
                      {onRemoveBgm && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveBgm();
                          }}
                          className="p-0.5 rounded hover:bg-zinc-800/80 text-zinc-300 hover:text-rose-400 cursor-pointer"
                          title="Hapus musik BGM"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => bgmFileInputRef.current?.click()}
                    className="absolute inset-0.5 rounded bg-emerald-950/20 hover:bg-emerald-950/40 border border-dashed border-emerald-800/45 hover:border-emerald-500/60 flex items-center justify-between px-2.5 text-[10px] text-zinc-400 hover:text-emerald-300 transition-colors cursor-pointer"
                    title="Klik untuk mengimpor file musik latar MP3/WAV ke Track A1 Audio"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Music className="w-3 h-3 text-emerald-500/70 shrink-0" />
                      <span className="truncate">Klik + untuk impor musik latar BGM (MP3 / WAV)</span>
                    </span>
                    {audioDucking && (
                      <span className="font-mono text-cyan-300 shrink-0">Ducking aktif</span>
                    )}
                  </button>
                )}
              </div>

              {/* Live Drop-Zone Guide Line */}
              {dropIndicatorSec !== null && (
                <div
                  className="absolute top-0 bottom-0 w-[2px] bg-cyan-400 z-40 pointer-events-none shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                  style={{
                    left: `${Math.min(100, Math.max(0, (dropIndicatorSec / totalDuration) * 100))}%`,
                  }}
                >
                  <div className="absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-cyan-400 text-black font-mono tabular-nums text-[9px] font-bold whitespace-nowrap shadow">
                    {formatTime(dropIndicatorSec)}
                  </div>
                </div>
              )}

              {/* Marquee Multi-Selection Box Overlay */}
              {marqueeRect && (
                <div
                  className="absolute z-40 pointer-events-none bg-cyan-400/15 border border-cyan-400/90 rounded-sm shadow-[0_0_12px_rgba(34,211,238,0.28)]"
                  style={{
                    left: `${marqueeRect.left}px`,
                    top: `${marqueeRect.top}px`,
                    width: `${marqueeRect.width}px`,
                    height: `${marqueeRect.height}px`,
                  }}
                />
              )}

              {/* CapCut-style Draggable Vertical Playhead (Wide Touch Target for Mobile + Precision Line) */}
              <div
                onPointerDown={handlePlayheadPointerDown}
                className="absolute top-0 bottom-0 w-7 -ml-[14px] z-30 flex flex-col items-center cursor-ew-resize touch-none group"
                style={{ left: `${playheadPercent}%` }}
                title="Tarik kiri atau kanan untuk geser posisi video"
              >
                <div className="w-3.5 h-4 bg-white group-active:bg-cyan-300 rounded-b-md shadow-md border border-zinc-900/40 shrink-0 transition-colors" />
                <div className="w-[2px] flex-1 bg-white group-active:bg-cyan-300 shadow-[0_0_6px_rgba(255,255,255,0.6)] pointer-events-none" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
