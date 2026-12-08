import React, { useRef, useState, useEffect } from 'react';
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
} from 'lucide-react';
import { CaptionItem, BrollItem, VideoClip } from '../types/editor';

interface TimelineProps {
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  captions: CaptionItem[];
  brolls: BrollItem[];
  videoClips?: VideoClip[];
  audioDucking: boolean;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onSplitClip: (time: number) => void;
  onDeleteBroll?: (id: string) => void;
  onDeleteCaption?: (id: string) => void;
  onDeleteClip?: (id: string) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  currentTime,
  isPlaying,
  captions,
  brolls,
  videoClips,
  audioDucking,
  onSeek,
  onTogglePlay,
  onSplitClip,
  onDeleteBroll,
  onDeleteCaption,
  onDeleteClip,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isDraggingPlayhead, setIsDraggingPlayhead] = useState(false);
  const [splitPoints, setSplitPoints] = useState<number[]>([]);

  const totalDuration = Math.max(5, duration || 15);

  const formatTime = (secs: number) => {
    const safe = Math.max(0, secs || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const ms = Math.floor((safe % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  const handleSeekFromPointer = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const targetTime = ratio * totalDuration;
    onSeek(targetTime);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDraggingPlayhead(true);
    handleSeekFromPointer(e.clientX);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingPlayhead) {
        handleSeekFromPointer(e.clientX);
      }
    };
    const handleMouseUp = () => {
      setIsDraggingPlayhead(false);
    };

    if (isDraggingPlayhead) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingPlayhead, totalDuration]);

  const handleSplit = () => {
    setSplitPoints((prev) => [...prev, currentTime].sort((a, b) => a - b));
    onSplitClip(currentTime);
  };

  const playheadPercent = Math.min(100, Math.max(0, (currentTime / totalDuration) * 100));

  const ticks: number[] = [];
  const tickStep = totalDuration > 60 ? 5 : totalDuration > 30 ? 2 : 1;
  for (let i = 0; i <= totalDuration; i += tickStep) {
    ticks.push(i);
  }

  return (
    <div className="w-full h-full bg-[#14161b] flex flex-col overflow-hidden select-none">
      {/* Slim CapCut Timeline Toolbar */}
      <div className="h-9 px-3 border-b border-zinc-800/90 bg-[#111318] flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="p-1.5 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            title="Kembali ke 00:00"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-black font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title={isPlaying ? 'Jeda' : 'Putar'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-black" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-black" />
            )}
            <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={handleSplit}
            className="px-2.5 py-1 rounded bg-[#1c1f26] hover:bg-zinc-700 text-zinc-200 border border-zinc-800 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Potong klip pada posisi playhead"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span>Split</span>
          </button>
        </div>

        <div className="font-mono tabular-nums text-xs flex items-center gap-1.5">
          <span className="text-cyan-400 font-semibold">{formatTime(currentTime)}</span>
          <span className="text-zinc-600">/</span>
          <span className="text-zinc-400">{formatTime(totalDuration)}</span>
        </div>

        <div className="flex items-center gap-2">
          {videoClips && videoClips.length > 1 && (
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-zinc-400">
              {videoClips.length} klip
            </span>
          )}
          <div className="flex items-center gap-1 bg-[#1c1f26] px-1.5 py-0.5 rounded border border-zinc-800">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(0.8, Number((z - 0.2).toFixed(1))))}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perkecil"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="font-mono tabular-nums text-[10px] text-zinc-400 w-8 text-center">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(2.0, Number((z + 0.2).toFixed(1))))}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              title="Perbesar"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Multitrack Rows */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* Track Headers */}
        <div className="w-24 sm:w-28 shrink-0 bg-[#111318] border-r border-zinc-800/90 flex flex-col text-[11px] text-zinc-400">
          <div className="h-5 border-b border-zinc-800/70 px-2.5 flex items-center font-mono text-zinc-500 text-[10px]">
            Time
          </div>
          <div className="h-8 border-b border-zinc-800/60 px-2.5 flex items-center gap-1.5 text-zinc-300">
            <Subtitles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">Teks</span>
          </div>
          <div className="h-8 border-b border-zinc-800/60 px-2.5 flex items-center gap-1.5 text-zinc-300">
            <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">B-Roll</span>
          </div>
          <div className="h-10 border-b border-zinc-800/60 px-2.5 flex items-center gap-1.5 text-zinc-200 font-medium">
            <Film className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">V1 Video</span>
          </div>
          <div className="h-8 px-2.5 flex items-center gap-1.5 text-zinc-300">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">A1 Audio</span>
          </div>
        </div>

        {/* Tracks Canvas */}
        <div
          ref={containerRef}
          onMouseDown={handleMouseDown}
          className="relative flex-1 bg-[#0d0f13] overflow-x-auto overflow-y-hidden cursor-crosshair"
        >
          {/* Ruler */}
          <div className="h-5 w-full border-b border-zinc-800/80 bg-[#111318] relative">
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

          {/* Track 1: Teks */}
          <div className="h-8 w-full border-b border-zinc-800/50 relative">
            {captions.map((cap) => {
              const leftPercent = (cap.startSec / totalDuration) * 100;
              const widthPercent = ((cap.endSec - cap.startSec) / totalDuration) * 100;
              return (
                <div
                  key={cap.id}
                  className="absolute top-1 bottom-1 rounded bg-amber-500/20 border border-amber-500/50 px-1.5 flex items-center justify-between overflow-hidden text-[10px] text-amber-200 group hover:border-amber-400"
                  style={{ left: `${leftPercent}%`, width: `${Math.max(3, widthPercent)}%` }}
                  title={`${cap.text} (${cap.startSec.toFixed(1)}s–${cap.endSec.toFixed(1)}s)`}
                >
                  <span className="truncate font-medium">{cap.text}</span>
                  {onDeleteCaption && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCaption(cap.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-amber-300 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Track 2: B-Roll */}
          <div className="h-8 w-full border-b border-zinc-800/50 relative">
            {brolls.map((b) => {
              const leftPercent = (b.startSec / totalDuration) * 100;
              const widthPercent = (b.duration / totalDuration) * 100;
              const isDoc = b.type === 'documentary';
              return (
                <div
                  key={b.id}
                  className={`absolute top-1 bottom-1 rounded px-1.5 flex items-center justify-between overflow-hidden text-[10px] group border ${
                    isDoc
                      ? 'bg-amber-400/15 border-amber-400/60 text-amber-200 hover:border-amber-300'
                      : 'bg-cyan-500/20 border-cyan-500/60 text-cyan-200 hover:border-cyan-400'
                  }`}
                  style={{ left: `${leftPercent}%`, width: `${Math.max(3, widthPercent)}%` }}
                  title={`B-Roll: ${b.title} (${b.startSec.toFixed(1)}s–${(b.startSec + b.duration).toFixed(1)}s)`}
                >
                  <span className="truncate font-medium">{b.title}</span>
                  {onDeleteBroll && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBroll(b.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-300 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Track 3: V1 Video */}
          <div className="h-10 w-full border-b border-zinc-800/50 relative">
            {videoClips && videoClips.length > 0 ? (
              videoClips.map((clip, idx) => {
                const leftPercent = (clip.startSec / totalDuration) * 100;
                const widthPercent = (clip.duration / totalDuration) * 100;
                const isSelected =
                  currentTime >= clip.startSec && currentTime < clip.startSec + clip.duration;
                return (
                  <div
                    key={clip.id}
                    className={`absolute top-1 bottom-1 rounded border px-2 flex items-center justify-between overflow-hidden group ${
                      isSelected
                        ? 'bg-indigo-600/35 border-cyan-400 text-white'
                        : 'bg-indigo-900/40 border-indigo-500/50 text-indigo-200'
                    }`}
                    style={{ left: `${leftPercent}%`, width: `${Math.max(2, widthPercent)}%` }}
                    title={`${clip.title} (${clip.duration.toFixed(1)}s)`}
                  >
                    <div className="flex items-center gap-1.5 truncate text-[11px]">
                      <span className="font-mono text-[10px] text-cyan-300">#{idx + 1}</span>
                      <span className="font-medium truncate">{clip.title}</span>
                      <span className="text-[10px] text-zinc-400 font-mono tabular-nums hidden md:inline">
                        {clip.duration.toFixed(1)}s
                      </span>
                    </div>
                    {videoClips.length > 1 && onDeleteClip && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteClip(clip.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-300 hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="absolute inset-1 rounded bg-indigo-900/35 border border-indigo-600/50 flex items-center px-2.5 text-[11px] text-indigo-200">
                Main Master Footage
              </div>
            )}

            {splitPoints.map((pt, i) => (
              <div
                key={i}
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-10 pointer-events-none"
                style={{ left: `${(pt / totalDuration) * 100}%` }}
              />
            ))}
          </div>

          {/* Track 4: A1 Audio */}
          <div className="h-8 w-full relative">
            <div className="absolute inset-1 rounded bg-emerald-950/50 border border-emerald-700/45 flex items-center justify-between px-2.5 text-[10px] text-emerald-300">
              <span className="truncate">BGM: Synthwave Cyber Pulse</span>
              {audioDucking && (
                <span className="font-mono text-cyan-300 shrink-0">Ducking -14dB</span>
              )}
            </div>
          </div>

          {/* CapCut-style Crisp Vertical Playhead */}
          <div
            className="absolute top-0 bottom-0 w-[2px] bg-white z-30 pointer-events-none"
            style={{ left: `${playheadPercent}%` }}
          >
            <div className="w-2.5 h-3 -ml-[4px] bg-white rounded-b-sm shadow" />
          </div>
        </div>
      </div>
    </div>
  );
};
