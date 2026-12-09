import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Scissors,
  ZoomIn,
  ZoomOut,
  Volume2,
  Subtitles,
  Film,
  Layers,
  Trash2,
  Undo2,
  Redo2,
  Copy,
  Magnet,
  ArrowLeftToLine,
  ArrowRightToLine,
  Plus,
  Pencil,
} from 'lucide-react';
import { CaptionItem, BrollItem, VideoClip } from '../types/editor';

export interface TimelineSelection {
  track: 'broll' | 'caption' | 'video';
  id: string;
}

interface TimelineProps {
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  captions: CaptionItem[];
  brolls: BrollItem[];
  videoClips?: VideoClip[];
  audioDucking: boolean;
  selectedItem: TimelineSelection | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectItem: (item: TimelineSelection | null) => void;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCommitHistory: () => void;
  onSplitAtPlayhead: (selection: TimelineSelection | null) => void;
  onTrimToPlayhead: (side: 'left' | 'right', selection: TimelineSelection | null) => void;
  onDuplicateSelected: (selection: TimelineSelection | null) => void;
  onDeleteSelected: (selection: TimelineSelection | null) => void;
  onUpdateBrolls: (brolls: BrollItem[]) => void;
  onUpdateCaptions: (captions: CaptionItem[]) => void;
  onUpdateVideoClips: (clips: VideoClip[]) => void;
  onQuickAddCaption?: () => void;
  onQuickAddBroll?: () => void;
  onEditBroll?: (item: BrollItem) => void;
  onDeleteBroll?: (id: string) => void;
  onDeleteCaption?: (id: string) => void;
  onDeleteClip?: (id: string) => void;
}

type DragAction = {
  track: 'broll' | 'caption' | 'video';
  id: string;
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
  captions,
  brolls,
  videoClips = [],
  audioDucking,
  selectedItem,
  canUndo,
  canRedo,
  onSelectItem,
  onSeek,
  onTogglePlay,
  onUndo,
  onRedo,
  onCommitHistory,
  onSplitAtPlayhead,
  onTrimToPlayhead,
  onDuplicateSelected,
  onDeleteSelected,
  onUpdateBrolls,
  onUpdateCaptions,
  onUpdateVideoClips,
  onQuickAddCaption,
  onQuickAddBroll,
  onEditBroll,
  onDeleteBroll,
  onDeleteCaption,
  onDeleteClip,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const trackContentRef = useRef<HTMLDivElement>(null);
  const dragCommittedRef = useRef<boolean>(false);

  const [zoomLevel, setZoomLevel] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [dragState, setDragState] = useState<DragAction | null>(null);
  const [dragTooltip, setDragTooltip] = useState<string | null>(null);
  const [editingCaptionId, setEditingCaptionId] = useState<string | null>(null);
  const [editingCaptionText, setEditingCaptionText] = useState<string>('');

  const totalDuration = Math.max(5, duration || 15);
  const MIN_CLIP_DUR = 0.5;

  const formatTime = (secs: number) => {
    const safe = Math.max(0, secs || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.floor((safe % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  // Snap helper: magnetically snaps to playhead, 0, totalDuration, and other clip edges
  const applySnap = useCallback(
    (rawTime: number, excludeId: string, track: 'broll' | 'caption' | 'video') => {
      if (!snapEnabled) return rawTime;
      const threshold = Math.max(0.18, (totalDuration / zoomLevel) * 0.012);
      const targets: number[] = [0, currentTime, totalDuration];

      if (track === 'broll') {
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
    [snapEnabled, totalDuration, zoomLevel, currentTime, brolls, captions]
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

  // Start scrubbing playhead (clicking ruler or empty track background)
  const handleBackgroundMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    onSelectItem(null);
    setIsScrubbing(true);
    onSeek(clientXToTime(e.clientX));
  };

  // Start moving or edge-trimming a clip
  const startClipDrag = (
    e: React.MouseEvent,
    track: 'broll' | 'caption' | 'video',
    id: string,
    mode: 'move' | 'trim-left' | 'trim-right',
    origStartSec: number,
    origDuration: number,
    origSourceStartSec = 0,
    origSourceDuration = origDuration
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0) return;

    onSelectItem({ track, id });
    dragCommittedRef.current = false;
    setDragState({
      track,
      id,
      mode,
      startClientX: e.clientX,
      origStartSec,
      origDuration,
      origSourceStartSec,
      origSourceDuration,
    });
  };

  const commitInlineCaptionEdit = useCallback(() => {
    if (!editingCaptionId) return;
    const trimmed = editingCaptionText.trim();
    if (trimmed) {
      onCommitHistory();
      onUpdateCaptions(
        captions.map((c) => (c.id === editingCaptionId ? { ...c, text: trimmed } : c))
      );
    }
    setEditingCaptionId(null);
    setEditingCaptionText('');
  }, [editingCaptionId, editingCaptionText, captions, onCommitHistory, onUpdateCaptions]);

  // Global mousemove / mouseup listeners for smooth scrubbing, dragging, and trimming
  useEffect(() => {
    if (!isScrubbing && !dragState) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (isScrubbing) {
        onSeek(clientXToTime(e.clientX));
        return;
      }

      if (dragState && trackContentRef.current) {
        const deltaPx = e.clientX - dragState.startClientX;
        // Require a small 4px drag threshold so single/double clicks never jitter clips or pollute undo stack
        if (!dragCommittedRef.current) {
          if (Math.abs(deltaPx) < 4) return;
          dragCommittedRef.current = true;
          onCommitHistory();
        }
        const rect = trackContentRef.current.getBoundingClientRect();
        const deltaSec = (deltaPx / Math.max(1, rect.width)) * totalDuration;

        if (dragState.track === 'broll') {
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
          // Edge trim on V1 Video clip (recalculates contiguous startSec sequence)
          const updated = videoClips.map((clip) => {
            if (clip.id !== dragState.id) return clip;
            if (dragState.mode === 'trim-left') {
              const maxTrimIn = dragState.origDuration - MIN_CLIP_DUR;
              const minTrimIn = -dragState.origSourceStartSec;
              const clampedDelta = Math.max(minTrimIn, Math.min(maxTrimIn, deltaSec));
              const newSourceStart = Number((dragState.origSourceStartSec + clampedDelta).toFixed(2));
              const newDur = Number((dragState.origDuration - clampedDelta).toFixed(2));
              setDragTooltip(`Trim V1 In: durasi ${newDur.toFixed(1)}s`);
              return { ...clip, sourceStartSec: newSourceStart, duration: newDur };
            } else {
              const maxAvailableDur = Math.max(
                MIN_CLIP_DUR,
                dragState.origSourceDuration - dragState.origSourceStartSec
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
        }
      }
    };

    const handleMouseUp = () => {
      setIsScrubbing(false);
      setDragState(null);
      setDragTooltip(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [
    isScrubbing,
    dragState,
    clientXToTime,
    totalDuration,
    brolls,
    captions,
    videoClips,
    applySnap,
    onSeek,
    onCommitHistory,
    onUpdateBrolls,
    onUpdateCaptions,
    onUpdateVideoClips,
  ]);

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
      : 1;
  const ticks: number[] = [];
  for (let i = 0; i <= totalDuration; i += tickStep) {
    ticks.push(i);
  }

  // Selected item summary for toolbar feedback
  const selectedSummary = (() => {
    if (!selectedItem) return null;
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
    return null;
  })();

  const canDeleteCurrent = Boolean(
    selectedItem &&
      (selectedItem.track !== 'video' || videoClips.length > 1)
  );

  return (
    <div className="w-full h-full bg-[#16181d] flex flex-col overflow-hidden select-none">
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

          {/* Edit Selected B-Roll or Caption Text */}
          <button
            type="button"
            onClick={() => {
              if (!selectedItem) return;
              if (selectedItem.track === 'broll') {
                const target = brolls.find((x) => x.id === selectedItem.id);
                if (target) onEditBroll?.(target);
              } else if (selectedItem.track === 'caption') {
                const target = captions.find((x) => x.id === selectedItem.id);
                if (target) {
                  setEditingCaptionId(target.id);
                  setEditingCaptionText(target.text);
                }
              }
            }}
            disabled={!selectedItem || selectedItem.track === 'video'}
            className={`px-2 py-1 rounded border flex items-center gap-1 transition-colors whitespace-nowrap ${
              selectedItem && selectedItem.track !== 'video'
                ? 'bg-amber-400/15 hover:bg-amber-400/25 border-amber-400/50 text-amber-200 cursor-pointer'
                : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 opacity-35 cursor-not-allowed'
            }`}
            title="Edit teks & isi klip terpilih (atau double-klik klip di timeline)"
          >
            <Pencil className="w-3 h-3" />
            <span className="hidden sm:inline">Edit Teks</span>
          </button>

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

          {/* Delete Selected */}
          <button
            type="button"
            onClick={() => onDeleteSelected(selectedItem)}
            disabled={!canDeleteCurrent}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-rose-600/80 disabled:opacity-35 disabled:cursor-not-allowed text-zinc-200 hover:text-white border border-zinc-800 transition-colors cursor-pointer"
            title="Hapus klip terpilih (Del / Backspace)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Play Controls + Timecode + Live Drag/Selection Info */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="p-1 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
            title="Ke awal (00:00)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-7 h-7 rounded bg-cyan-400 hover:bg-cyan-300 text-black flex items-center justify-center transition-colors cursor-pointer"
            title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-black" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-black translate-x-[0.5px]" />
            )}
          </button>
          <div className="font-mono tabular-nums text-xs flex items-center gap-1">
            <span className="text-cyan-400 font-semibold">{formatTime(currentTime)}</span>
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-400">{formatTime(totalDuration)}</span>
          </div>
          {dragTooltip ? (
            <span className="hidden md:inline text-[11px] font-mono tabular-nums text-amber-300 ml-1">
              {dragTooltip}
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

          <div className="flex items-center gap-1.5 bg-[#1c1f26] px-2 py-0.5 rounded border border-zinc-800">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perkecil Timeline"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={4}
              step={0.1}
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseFloat(e.target.value))}
              aria-label="Zoom Timeline"
              className="hidden sm:block w-16 md:w-20 accent-cyan-400 cursor-pointer h-1"
            />
            <button
              type="button"
              onClick={() => setZoomLevel(1)}
              className="font-mono tabular-nums text-[10px] text-zinc-300 hover:text-cyan-400 w-8 text-center cursor-pointer"
              title="Reset zoom ke 100%"
            >
              {Math.round(zoomLevel * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perbesar Timeline (untuk potong presisi)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multitrack Rows */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* Track Headers (with quick + add buttons) */}
        <div className="w-24 sm:w-28 shrink-0 bg-[#111318] border-r border-zinc-800/90 flex flex-col text-[11px] text-zinc-400">
          <div className="h-5 border-b border-zinc-800/70 px-2.5 flex items-center font-mono text-zinc-500 text-[10px]">
            Time
          </div>
          <div className="h-8 border-b border-zinc-800/60 px-2 flex items-center justify-between text-zinc-300">
            <div className="flex items-center gap-1.5 min-w-0">
              <Subtitles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Teks</span>
            </div>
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
          <div className="h-9 border-b border-zinc-800/60 px-2 flex items-center justify-between text-zinc-300">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">B-Roll</span>
            </div>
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
          <div className="h-10 border-b border-zinc-800/60 px-2 flex items-center gap-1.5 text-zinc-200 font-medium">
            <Film className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">V1 Video</span>
          </div>
          <div className="h-8 px-2 flex items-center gap-1.5 text-zinc-300">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">A1 Audio</span>
          </div>
        </div>

        {/* Horizontally Scrollable Zoomed Tracks Canvas */}
        <div
          ref={scrollContainerRef}
          className="flex-1 bg-[#0d0f13] overflow-x-auto overflow-y-hidden"
        >
          <div
            ref={trackContentRef}
            onMouseDown={handleBackgroundMouseDown}
            className="relative h-full min-w-full cursor-default"
            style={{ width: `${zoomLevel * 100}%` }}
          >
            {/* Ruler (click/drag to scrub playhead) */}
            <div className="h-5 w-full border-b border-zinc-800/80 bg-[#111318] relative cursor-pointer">
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-zinc-800 pl-1 text-[9px] font-mono tabular-nums text-zinc-500 pointer-events-none flex items-center"
                  style={{ left: `${(t / totalDuration) * 100}%` }}
                >
                  {t}s
                </div>
              ))}
            </div>

            {/* TRACK 1: TEKS / SUBTITLES (Draggable + Left/Right Trim Handles) */}
            <div className="h-8 w-full border-b border-zinc-800/50 relative">
              {captions.map((cap) => {
                const capDur = Math.max(MIN_CLIP_DUR, cap.endSec - cap.startSec);
                const leftPercent = (cap.startSec / totalDuration) * 100;
                const widthPercent = (capDur / totalDuration) * 100;
                const isSelected =
                  selectedItem?.track === 'caption' && selectedItem.id === cap.id;

                const isEditingCap = editingCaptionId === cap.id;

                return (
                  <div
                    key={cap.id}
                    onMouseDown={(e) => {
                      if (isEditingCap) {
                        e.stopPropagation();
                        return;
                      }
                      startClipDrag(e, 'caption', cap.id, 'move', cap.startSec, capDur);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingCaptionId(cap.id);
                      setEditingCaptionText(cap.text);
                    }}
                    className={`absolute top-1 bottom-1 rounded px-2 flex items-center justify-between overflow-hidden text-[10px] text-amber-100 group cursor-grab active:cursor-grabbing border transition-colors ${
                      isSelected || isEditingCap
                        ? 'bg-amber-500/35 border-white ring-1 ring-white/80 z-20'
                        : 'bg-amber-500/20 border-amber-500/55 hover:border-amber-300 z-10'
                    }`}
                    style={{
                      left: `${leftPercent}%`,
                      width: `${Math.max(1.5, widthPercent)}%`,
                    }}
                    title={`Teks: ${cap.text} (${cap.startSec.toFixed(1)}s–${cap.endSec.toFixed(1)}s) · Double-klik untuk edit teks · Geser untuk pindah · Tarik tepi untuk potong`}
                  >
                    {/* Left Trim Handle */}
                    <div
                      onMouseDown={(e) =>
                        startClipDrag(e, 'caption', cap.id, 'trim-left', cap.startSec, capDur)
                      }
                      className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-white/90'
                          : 'bg-transparent group-hover:bg-amber-300/70'
                      }`}
                      title="Tarik untuk trim awal teks"
                    />

                    {isEditingCap ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingCaptionText}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingCaptionText(e.target.value)}
                        onBlur={commitInlineCaptionEdit}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') commitInlineCaptionEdit();
                          if (e.key === 'Escape') {
                            setEditingCaptionId(null);
                            setEditingCaptionText('');
                          }
                        }}
                        className="w-full mx-1 bg-zinc-950/90 text-white text-[10px] px-1.5 py-0.5 rounded border border-cyan-400 outline-none z-20"
                      />
                    ) : (
                      <span className="truncate font-medium px-1 pointer-events-none">
                        {cap.text}
                      </span>
                    )}

                    {!isEditingCap && onDeleteCaption && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCaption(cap.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 mr-1 text-amber-200 hover:text-rose-400 cursor-pointer shrink-0 z-10"
                        title="Hapus subtitle"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}

                    {/* Right Trim Handle */}
                    <div
                      onMouseDown={(e) =>
                        startClipDrag(e, 'caption', cap.id, 'trim-right', cap.startSec, capDur)
                      }
                      className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center transition-colors ${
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

            {/* TRACK 2: B-ROLL (Draggable + Left/Right Trim Handles) */}
            <div className="h-9 w-full border-b border-zinc-800/50 relative">
              {brolls.map((b) => {
                const leftPercent = (b.startSec / totalDuration) * 100;
                const widthPercent = (b.duration / totalDuration) * 100;
                const isDoc = b.type === 'documentary';
                const isSelected =
                  selectedItem?.track === 'broll' && selectedItem.id === b.id;

                return (
                  <div
                    key={b.id}
                    onMouseDown={(e) =>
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
                    ).toFixed(1)}s) · Double-klik untuk edit teks · Geser untuk pindah · Tarik tepi untuk trim`}
                  >
                    {/* Left Trim Handle */}
                    <div
                      onMouseDown={(e) =>
                        startClipDrag(e, 'broll', b.id, 'trim-left', b.startSec, b.duration)
                      }
                      className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize transition-colors ${
                        isSelected
                          ? 'bg-white/95'
                          : 'bg-transparent group-hover:bg-amber-300/80'
                      }`}
                      title="Tarik tepi kiri untuk potong awal B-Roll"
                    />

                    <span className="truncate font-medium px-1 pointer-events-none">
                      {b.title}
                    </span>

                    <div className="flex items-center gap-0.5 mr-1 shrink-0 z-10">
                      {onEditBroll && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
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
                          onMouseDown={(e) => e.stopPropagation()}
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
                      onMouseDown={(e) =>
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

            {/* TRACK 3: V1 VIDEO (Selectable + Split + Left/Right Trim Handles) */}
            <div className="h-10 w-full border-b border-zinc-800/50 relative">
              {videoClips.length > 0 ? (
                videoClips.map((clip, idx) => {
                  const leftPercent = (clip.startSec / totalDuration) * 100;
                  const widthPercent = (clip.duration / totalDuration) * 100;
                  const isSelected =
                    selectedItem?.track === 'video' && selectedItem.id === clip.id;

                  return (
                    <div
                      key={clip.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        onSelectItem({ track: 'video', id: clip.id });
                        onSeek(clientXToTime(e.clientX));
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
                      title={`${clip.title} (${clip.duration.toFixed(1)}s) · Klik untuk pilih, tekan Split (S) untuk memotong, tarik tepi untuk trim`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onMouseDown={(e) =>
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
                        <span className="font-mono text-[10px] text-cyan-300">#{idx + 1}</span>
                        <span className="font-medium truncate">{clip.title}</span>
                        <span className="text-[10px] text-zinc-300 font-mono tabular-nums hidden md:inline">
                          {clip.duration.toFixed(1)}s
                        </span>
                      </div>

                      {videoClips.length > 1 && onDeleteClip && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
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
                        onMouseDown={(e) =>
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

            {/* TRACK 4: A1 AUDIO */}
            <div className="h-8 w-full relative">
              <div className="absolute inset-1 rounded bg-emerald-950/50 border border-emerald-700/45 flex items-center justify-between px-2.5 text-[10px] text-emerald-300 pointer-events-none">
                <span className="truncate">BGM: Synthwave Cyber Pulse</span>
                {audioDucking && (
                  <span className="font-mono text-cyan-300 shrink-0">Ducking -14dB</span>
                )}
              </div>
            </div>

            {/* CapCut-style Vertical Playhead */}
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-white z-30 pointer-events-none"
              style={{ left: `${playheadPercent}%` }}
            >
              <div className="w-2.5 h-3 -ml-[4px] bg-white rounded-b-sm shadow" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
