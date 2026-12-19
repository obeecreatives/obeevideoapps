import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Gauge,
  Activity,
  Plus,
  Trash2,
  RotateCcw,
  Minus,
} from 'lucide-react';
import {
  SpeedCurveConfig,
  SpeedCurvePoint,
  SpeedCurvePresetId,
  VideoClip,
} from '../types/editor';
import {
  MIN_VIDEO_SPEED,
  MAX_VIDEO_SPEED,
  SPEED_CURVE_PRESETS,
  buildSpeedCurveSvgPaths,
  clampVideoSpeed,
  createSpeedCurveFromPreset,
  evaluateCurveSpeedAt,
  formatSpeedLabel,
  getClipEffectiveSpeed,
  getClipInstantSpeedAt,
  getSpeedCurvePresetMeta,
  graphYToSpeed,
  isClipSpeedCurveActive,
  normalizeCurvePoints,
  sliderPosToSpeed,
  speedToGraphY,
  speedToSliderPos,
} from '../utils/speedCurve';

export interface ClipSpeedPatch {
  speed?: number;
  preservesPitch?: boolean;
  speedCurve?: SpeedCurveConfig | null;
}

interface SpeedControlPanelProps {
  clip: VideoClip;
  clipIndex: number;
  totalClips: number;
  currentTime: number;
  onUpdateClipSpeed: (target: string | 'all', patch: ClipSpeedPatch) => void;
  onSeek?: (timeSec: number) => void;
}

const NORMAL_SPEED_PRESETS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4, 8];

const GRAPH_W = 280;
const GRAPH_H = 132;
const GRAPH_PAD_X = 12;
const GRAPH_PAD_Y = 12;

export const SpeedControlPanel: React.FC<SpeedControlPanelProps> = ({
  clip,
  clipIndex,
  totalClips,
  currentTime,
  onUpdateClipSpeed,
  onSeek,
}) => {
  const curveActive = isClipSpeedCurveActive(clip);
  const [mode, setMode] = useState<'normal' | 'curve'>(curveActive ? 'curve' : 'normal');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [draggingPointId, setDraggingPointId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const currentNormalSpeed = clampVideoSpeed(clip.speed);
  const effectiveSpeed = getClipEffectiveSpeed(clip);
  const keepPitch = clip.preservesPitch !== false;

  const [customSpeedInput, setCustomSpeedInput] = useState<string>(
    currentNormalSpeed.toFixed(2).replace(/\.?0+$/, '')
  );

  // Sync mode & custom numeric input when switching clips or external updates happen
  useEffect(() => {
    setMode(isClipSpeedCurveActive(clip) ? 'curve' : 'normal');
  }, [clip.id, clip.speedCurve?.enabled]);

  useEffect(() => {
    setCustomSpeedInput(currentNormalSpeed.toFixed(2).replace(/\.?0+$/, ''));
  }, [clip.id, currentNormalSpeed]);

  const activeCurve: SpeedCurveConfig = useMemo(() => {
    if (clip.speedCurve && clip.speedCurve.points && clip.speedCurve.points.length >= 2) {
      return {
        ...clip.speedCurve,
        points: normalizeCurvePoints(clip.speedCurve.points),
      };
    }
    return createSpeedCurveFromPreset('montage');
  }, [clip.speedCurve]);

  const curvePoints = activeCurve.points;
  const selectedPoint: SpeedCurvePoint =
    curvePoints.find((p) => p.id === selectedPointId) ||
    curvePoints[Math.floor(curvePoints.length / 2)] ||
    curvePoints[0];

  const [pointSpeedInput, setPointSpeedInput] = useState<string>(
    selectedPoint ? selectedPoint.speed.toFixed(2).replace(/\.?0+$/, '') : '1'
  );

  useEffect(() => {
    if (selectedPoint) {
      setPointSpeedInput(selectedPoint.speed.toFixed(2).replace(/\.?0+$/, ''));
    }
  }, [selectedPoint?.id, selectedPoint?.speed]);

  // Normalized playhead position inside this clip (0..1) if currently over this clip
  const localTime = currentTime - clip.startSec;
  const isPlayheadInside = localTime >= 0 && localTime <= clip.duration;
  const playheadU = isPlayheadInside
    ? Math.max(0, Math.min(1, localTime / Math.max(0.05, clip.duration)))
    : null;
  const liveInstantSpeed =
    playheadU !== null ? getClipInstantSpeedAt(clip, localTime) : effectiveSpeed;

  const { linePath, areaPath } = useMemo(
    () =>
      buildSpeedCurveSvgPaths(
        curvePoints,
        GRAPH_W,
        GRAPH_H,
        GRAPH_PAD_X,
        GRAPH_PAD_Y,
        56
      ),
    [curvePoints]
  );

  const commitNormalSpeed = (rawVal: number) => {
    const clamped = clampVideoSpeed(rawVal);
    onUpdateClipSpeed(clip.id, {
      speed: clamped,
      speedCurve: null,
    });
  };

  const commitCustomSpeedText = () => {
    const parsed = parseFloat(customSpeedInput.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      commitNormalSpeed(parsed);
    } else {
      setCustomSpeedInput(currentNormalSpeed.toFixed(2).replace(/\.?0+$/, ''));
    }
  };

  const handleSelectMode = (nextMode: 'normal' | 'curve') => {
    setMode(nextMode);
    if (nextMode === 'normal') {
      if (curveActive) {
        onUpdateClipSpeed(clip.id, {
          speed: currentNormalSpeed,
          speedCurve: null,
        });
      }
    } else if (!curveActive) {
      const starter =
        clip.speedCurve && clip.speedCurve.points.length >= 2
          ? { ...clip.speedCurve, enabled: true }
          : createSpeedCurveFromPreset('montage');
      onUpdateClipSpeed(clip.id, { speedCurve: starter });
      setSelectedPointId(starter.points[Math.floor(starter.points.length / 2)]?.id || null);
    }
  };

  const handleApplyCurvePreset = (presetId: Exclude<SpeedCurvePresetId, 'custom'>) => {
    const nextCurve = createSpeedCurveFromPreset(presetId);
    setMode('curve');
    setSelectedPointId(nextCurve.points[Math.floor(nextCurve.points.length / 2)]?.id || null);
    onUpdateClipSpeed(clip.id, { speedCurve: nextCurve });
  };

  const updateCurvePoints = (nextPoints: SpeedCurvePoint[], markCustom = true) => {
    const normalized = normalizeCurvePoints(nextPoints);
    onUpdateClipSpeed(clip.id, {
      speedCurve: {
        enabled: true,
        preset: markCustom ? 'custom' : activeCurve.preset,
        points: normalized,
      },
    });
  };

  const handleAddCurvePoint = (customU?: number, customSpeed?: number) => {
    if (curvePoints.length >= 10) return;
    let targetU = customU;
    if (targetU === undefined) {
      if (playheadU !== null && playheadU > 0.04 && playheadU < 0.96) {
        targetU = playheadU;
      } else {
        // Find widest gap between consecutive points
        let bestGap = 0;
        let midU = 0.5;
        for (let i = 0; i < curvePoints.length - 1; i++) {
          const gap = curvePoints[i + 1].t - curvePoints[i].t;
          if (gap > bestGap) {
            bestGap = gap;
            midU = (curvePoints[i].t + curvePoints[i + 1].t) * 0.5;
          }
        }
        targetU = midU;
      }
    }
    const clampedU = Number(Math.max(0.03, Math.min(0.97, targetU)).toFixed(3));
    const speedAtU =
      customSpeed !== undefined
        ? clampVideoSpeed(customSpeed)
        : evaluateCurveSpeedAt(curvePoints, clampedU);

    const newPt: SpeedCurvePoint = {
      id: `sc-pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      t: clampedU,
      speed: speedAtU,
    };
    setSelectedPointId(newPt.id);
    updateCurvePoints([...curvePoints, newPt], true);
  };

  const handleDeleteSelectedPoint = () => {
    if (!selectedPoint || curvePoints.length <= 2) return;
    const idx = curvePoints.findIndex((p) => p.id === selectedPoint.id);
    if (idx <= 0 || idx >= curvePoints.length - 1) return; // keep endpoints
    const next = curvePoints.filter((p) => p.id !== selectedPoint.id);
    setSelectedPointId(next[Math.max(0, idx - 1)]?.id || null);
    updateCurvePoints(next, true);
  };

  const pointerToSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * GRAPH_W;
    const y = ((clientY - rect.top) / rect.height) * GRAPH_H;
    const usableW = GRAPH_W - GRAPH_PAD_X * 2;
    const u = Math.max(0, Math.min(1, (x - GRAPH_PAD_X) / usableW));
    const speed = graphYToSpeed(y, GRAPH_H, GRAPH_PAD_Y);
    return { x, y, u, speed };
  };

  const handlePointPointerDown = (
    e: React.PointerEvent<SVGCircleElement>,
    pt: SpeedCurvePoint
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedPointId(pt.id);
    setDraggingPointId(pt.id);
  };

  const handlePointPointerMove = (
    e: React.PointerEvent<SVGCircleElement>,
    ptIndex: number
  ) => {
    if (!draggingPointId) return;
    const coords = pointerToSvgCoords(e.clientX, e.clientY);
    if (!coords) return;

    const isFirst = ptIndex === 0;
    const isLast = ptIndex === curvePoints.length - 1;
    const minT = isFirst ? 0 : curvePoints[ptIndex - 1].t + 0.03;
    const maxT = isLast ? 1 : curvePoints[ptIndex + 1].t - 0.03;
    const nextT = isFirst ? 0 : isLast ? 1 : Number(Math.max(minT, Math.min(maxT, coords.u)).toFixed(3));

    const nextPts = curvePoints.map((p) =>
      p.id === draggingPointId ? { ...p, t: nextT, speed: coords.speed } : p
    );
    updateCurvePoints(nextPts, true);
    if (onSeek) {
      onSeek(Number((clip.startSec + nextT * clip.duration).toFixed(2)));
    }
  };

  const handlePointPointerUp = (e: React.PointerEvent<SVGCircleElement>) => {
    if (draggingPointId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setDraggingPointId(null);
    }
  };

  const handleGraphDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const coords = pointerToSvgCoords(e.clientX, e.clientY);
    if (!coords) return;
    handleAddCurvePoint(coords.u, coords.speed);
  };

  const isSelectedEndpoint =
    selectedPoint &&
    (curvePoints[0]?.id === selectedPoint.id ||
      curvePoints[curvePoints.length - 1]?.id === selectedPoint.id);

  const presetMeta = getSpeedCurvePresetMeta(activeCurve.preset);
  const isModified = curveActive || Math.abs(currentNormalSpeed - 1) > 0.01;
  const speedTag = curveActive
    ? presetMeta
      ? `Kurva · ${presetMeta.shortLabel}`
      : 'Kurva Kustom'
    : currentNormalSpeed < 0.99
    ? 'Slow-Mo'
    : currentNormalSpeed > 1.01
    ? 'Cepat'
    : 'Normal';

  const baselineY = speedToGraphY(1, GRAPH_H, GRAPH_PAD_Y);
  const gridSpeeds = [10, 4, 2, 1, 0.5, 0.1];

  return (
    <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
          {curveActive ? (
            <Activity className="w-3.5 h-3.5 text-violet-400" />
          ) : (
            <Gauge className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span>Kecepatan Video</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`font-mono text-[11px] px-1.5 py-0.5 rounded border font-semibold tabular-nums ${
              curveActive
                ? 'bg-violet-500/15 border-violet-400/55 text-violet-200'
                : Math.abs(currentNormalSpeed - 1) > 0.01
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : 'bg-zinc-800/80 border-zinc-700 text-zinc-300'
            }`}
          >
            {curveActive
              ? `~${formatSpeedLabel(effectiveSpeed)}`
              : formatSpeedLabel(currentNormalSpeed)}
          </span>
          {isModified && (
            <button
              type="button"
              onClick={() => {
                setMode('normal');
                onUpdateClipSpeed(clip.id, { speed: 1, speedCurve: null });
              }}
              className="text-[10px] px-1.5 py-0.5 rounded bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer transition-colors flex items-center gap-0.5"
              title="Kembalikan kecepatan klip ke 1x normal"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>1x</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Clip Info */}
      <div className="flex items-center justify-between text-[10px] text-zinc-400 bg-[#1a1d24] border border-zinc-800/90 rounded-md px-2 py-1">
        <span className="truncate">
          <strong className="text-zinc-200 font-mono">
            V1 #{clipIndex >= 0 ? clipIndex + 1 : 1}
          </strong>{' '}
          · {speedTag}
        </span>
        <span className="font-mono tabular-nums text-cyan-300 shrink-0 ml-2">
          Durasi {clip.duration.toFixed(1)}s
        </span>
      </div>

      {/* CapCut 2-Mode Switcher: Normal | Kurva */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#111318] border border-zinc-800">
        <button
          type="button"
          onClick={() => handleSelectMode('normal')}
          className={`py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'normal'
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Gauge className="w-3 h-3" />
          <span>Normal</span>
        </button>
        <button
          type="button"
          onClick={() => handleSelectMode('curve')}
          className={`py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'curve'
              ? 'bg-violet-500/20 text-violet-200 border border-violet-400/50'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Activity className="w-3 h-3" />
          <span>Kurva (Ramp)</span>
        </button>
      </div>

      {/* MODE 1: NORMAL SPEED (0.1x – 10x Smooth Slider + Custom Number Input + Presets) */}
      {mode === 'normal' && (
        <div className="space-y-2.5">
          {/* Custom Numeric Speed Input + Fine Nudge */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const step = currentNormalSpeed <= 1 ? 0.05 : currentNormalSpeed < 3 ? 0.1 : 0.5;
                commitNormalSpeed(currentNormalSpeed - step);
              }}
              className="p-1.5 rounded-md bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-zinc-300 cursor-pointer transition-colors"
              title="Kurangi kecepatan"
              aria-label="Kurangi kecepatan"
            >
              <Minus className="w-3 h-3" />
            </button>
            <div className="flex-1 flex items-center bg-[#12141a] border border-zinc-700 focus-within:border-amber-400 rounded-md px-2 py-1">
              <span className="text-[10px] text-zinc-500 mr-1.5 select-none">Kustom</span>
              <input
                type="number"
                min={MIN_VIDEO_SPEED}
                max={MAX_VIDEO_SPEED}
                step={0.05}
                value={customSpeedInput}
                onChange={(e) => setCustomSpeedInput(e.target.value)}
                onBlur={commitCustomSpeedText}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="w-full bg-transparent text-right font-mono text-xs text-amber-200 font-semibold outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                aria-label="Input angka kecepatan kustom"
              />
              <span className="font-mono text-xs text-zinc-400 ml-0.5 select-none">x</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const step = currentNormalSpeed < 1 ? 0.05 : currentNormalSpeed < 3 ? 0.1 : 0.5;
                commitNormalSpeed(currentNormalSpeed + step);
              }}
              className="p-1.5 rounded-md bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-zinc-300 cursor-pointer transition-colors"
              title="Tambah kecepatan"
              aria-label="Tambah kecepatan"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Smooth Logarithmic CapCut Range Slider (0.1x – 10x) */}
          <div className="space-y-1">
            <div className="relative flex items-center">
              {/* Center 1x notch indicator at 40% */}
              <span
                style={{ left: '40%' }}
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-0.5 h-3 bg-cyan-400/70 rounded-full"
              />
              <input
                type="range"
                min={0}
                max={100}
                step={0.25}
                value={speedToSliderPos(currentNormalSpeed)}
                onChange={(e) => {
                  const nextSpeed = sliderPosToSpeed(parseFloat(e.target.value));
                  commitNormalSpeed(nextSpeed);
                }}
                className="w-full accent-amber-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer relative z-10"
                aria-label="Slider kecepatan halus 0.1x hingga 10x"
              />
            </div>
            <div className="flex items-center justify-between text-[9px] font-mono text-zinc-500">
              <span>0.1x</span>
              <span>0.5x</span>
              <span className="text-cyan-400/90 font-semibold">1x</span>
              <span>2x</span>
              <span>5x</span>
              <span>10x</span>
            </div>
          </div>

          {/* 10 Quick Speed Presets (0.1x – 8x) */}
          <div className="grid grid-cols-5 gap-1">
            {NORMAL_SPEED_PRESETS.map((val) => {
              const isActive = Math.abs(currentNormalSpeed - val) < 0.015;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => commitNormalSpeed(val)}
                  className={`py-1 px-0.5 rounded-md border font-mono text-[10px] tabular-nums cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                      : 'bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 hover:border-zinc-600 text-zinc-300'
                  }`}
                >
                  {val}x
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MODE 2: SPEED CURVE (CapCut Presets + Interactive Draggable SVG Ramp Editor) */}
      {mode === 'curve' && (
        <div className="space-y-2.5">
          {/* CapCut Curve Presets with Mini Sparkline Preview */}
          <div className="grid grid-cols-3 gap-1">
            {SPEED_CURVE_PRESETS.filter((p) => p.id !== 'none').map((preset) => {
              const isActive = curveActive && activeCurve.preset === preset.id;
              const miniPts: SpeedCurvePoint[] = preset.points.map((pt, i) => ({
                id: `${preset.id}-${i}`,
                t: pt.t,
                speed: pt.speed,
              }));
              const { linePath: miniLine } = buildSpeedCurveSvgPaths(miniPts, 64, 22, 3, 3, 20);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyCurvePreset(preset.id)}
                  title={preset.description}
                  className={`p-1.5 rounded-md border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-violet-500/20 border-violet-400 text-violet-100'
                      : 'bg-[#1a1d24] hover:bg-zinc-800 border-zinc-800 hover:border-zinc-600 text-zinc-300'
                  }`}
                >
                  <svg viewBox="0 0 64 22" className="w-full h-5 overflow-visible">
                    <line
                      x1={3}
                      y1={11}
                      x2={61}
                      y2={11}
                      stroke="rgba(161,161,170,0.25)"
                      strokeDasharray="2 2"
                      strokeWidth={0.8}
                    />
                    <path
                      d={miniLine}
                      fill="none"
                      stroke={isActive ? '#c4b5fd' : '#f59e0b'}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="text-[10px] font-medium leading-none">{preset.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive SVG Speed Curve Graph */}
          <div className="rounded-lg bg-[#101218] border border-zinc-800 p-1.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] px-0.5">
              <span className="text-zinc-400">
                Seret titik · klik 2x tambah beat
              </span>
              <span className="font-mono tabular-nums text-violet-300 font-semibold">
                {playheadU !== null
                  ? `Live ${formatSpeedLabel(liveInstantSpeed)}`
                  : `Rata-rata ${formatSpeedLabel(effectiveSpeed)}`}
              </span>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
              onDoubleClick={handleGraphDoubleClick}
              className="w-full h-[132px] select-none touch-none rounded bg-[#0c0e13] border border-zinc-800/80 cursor-crosshair"
            >
              <defs>
                <linearGradient id="obeeSpeedCurveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.4" />
                  <stop offset="55%" stopColor="#22d3ee" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.04" />
                </linearGradient>
              </defs>

              {/* Horizontal Speed Reference Lines */}
              {gridSpeeds.map((sp) => {
                const gy = speedToGraphY(sp, GRAPH_H, GRAPH_PAD_Y);
                const isOneX = sp === 1;
                return (
                  <g key={sp}>
                    <line
                      x1={GRAPH_PAD_X}
                      y1={gy}
                      x2={GRAPH_W - GRAPH_PAD_X}
                      y2={gy}
                      stroke={isOneX ? 'rgba(34,211,238,0.45)' : 'rgba(113,113,122,0.2)'}
                      strokeDasharray={isOneX ? '4 3' : '2 3'}
                      strokeWidth={isOneX ? 1 : 0.75}
                    />
                    <text
                      x={GRAPH_PAD_X + 2}
                      y={gy - 2}
                      fontSize={7.5}
                      fontFamily="monospace"
                      fill={isOneX ? 'rgba(34,211,238,0.85)' : 'rgba(161,161,170,0.55)'}
                    >
                      {sp}x
                    </text>
                  </g>
                );
              })}

              {/* Filled Area & Smooth Ramp Curve */}
              <path d={areaPath} fill="url(#obeeSpeedCurveFill)" />
              <path
                d={linePath}
                fill="none"
                stroke="#c4b5fd"
                strokeWidth={2}
                strokeLinecap="round"
              />

              {/* Live Playhead Indicator */}
              {playheadU !== null && (() => {
                const px = GRAPH_PAD_X + playheadU * (GRAPH_W - GRAPH_PAD_X * 2);
                const py = speedToGraphY(liveInstantSpeed, GRAPH_H, GRAPH_PAD_Y);
                return (
                  <g className="pointer-events-none">
                    <line
                      x1={px}
                      y1={GRAPH_PAD_Y}
                      x2={px}
                      y2={GRAPH_H - GRAPH_PAD_Y}
                      stroke="#22d3ee"
                      strokeWidth={1.2}
                    />
                    <circle cx={px} cy={py} r={3.5} fill="#22d3ee" stroke="#090b10" strokeWidth={1.2} />
                  </g>
                );
              })()}

              {/* Draggable Beat Control Points */}
              {curvePoints.map((pt, idx) => {
                const cx = GRAPH_PAD_X + pt.t * (GRAPH_W - GRAPH_PAD_X * 2);
                const cy = speedToGraphY(pt.speed, GRAPH_H, GRAPH_PAD_Y);
                const isSelected = selectedPoint?.id === pt.id;
                const isDragging = draggingPointId === pt.id;
                return (
                  <g key={pt.id}>
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={8}
                        fill="rgba(167,139,250,0.22)"
                        className="pointer-events-none"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected || isDragging ? 5.5 : 4.5}
                      fill={isSelected ? '#fbbf24' : '#a78bfa'}
                      stroke="#090b10"
                      strokeWidth={1.6}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => handlePointPointerDown(e, pt)}
                      onPointerMove={(e) => handlePointPointerMove(e, idx)}
                      onPointerUp={handlePointPointerUp}
                    />
                  </g>
                );
              })}

              {/* Highlight 1x baseline label on right */}
              <text
                x={GRAPH_W - GRAPH_PAD_X - 24}
                y={baselineY - 2}
                fontSize={7}
                fontFamily="monospace"
                fill="rgba(34,211,238,0.6)"
              >
                Normal
              </text>
            </svg>

            {/* Point Actions Bar */}
            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => handleAddCurvePoint()}
                disabled={curvePoints.length >= 10}
                className="flex-1 py-1 px-2 rounded bg-[#1a1d24] hover:bg-violet-500/20 border border-zinc-700 hover:border-violet-400/60 text-zinc-200 hover:text-violet-200 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Tambah Titik</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteSelectedPoint}
                disabled={isSelectedEndpoint || curvePoints.length <= 2}
                className="py-1 px-2 rounded bg-[#1a1d24] hover:bg-rose-500/20 border border-zinc-700 hover:border-rose-400/60 text-zinc-300 hover:text-rose-200 text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                title={
                  isSelectedEndpoint
                    ? 'Titik awal & akhir tidak dapat dihapus'
                    : 'Hapus titik beat terpilih'
                }
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus</span>
              </button>
              <button
                type="button"
                onClick={() => handleApplyCurvePreset('none')}
                className="py-1 px-2 rounded bg-[#1a1d24] hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-zinc-200 text-[10px] font-medium cursor-pointer transition-colors"
                title="Ratakan kurva ke 1x"
              >
                Flat
              </button>
            </div>
          </div>

          {/* Selected Curve Point Precision Editor */}
          {selectedPoint && (
            <div className="rounded-lg bg-[#161920] border border-zinc-800 px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-zinc-400">
                  Titik terpilih · posisi{' '}
                  <strong className="font-mono text-zinc-200">
                    {Math.round(selectedPoint.t * 100)}%
                  </strong>
                </span>
                <div className="flex items-center bg-[#0f1116] border border-zinc-700 focus-within:border-violet-400 rounded px-1.5 py-0.5 w-20">
                  <input
                    type="number"
                    min={MIN_VIDEO_SPEED}
                    max={MAX_VIDEO_SPEED}
                    step={0.05}
                    value={pointSpeedInput}
                    onChange={(e) => setPointSpeedInput(e.target.value)}
                    onBlur={() => {
                      const parsed = parseFloat(pointSpeedInput.replace(',', '.'));
                      if (Number.isFinite(parsed) && parsed > 0) {
                        const clamped = clampVideoSpeed(parsed);
                        updateCurvePoints(
                          curvePoints.map((p) =>
                            p.id === selectedPoint.id ? { ...p, speed: clamped } : p
                          ),
                          true
                        );
                      } else {
                        setPointSpeedInput(
                          selectedPoint.speed.toFixed(2).replace(/\.?0+$/, '')
                        );
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="w-full bg-transparent text-right font-mono text-[11px] text-amber-200 font-semibold outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    aria-label="Kecepatan titik kurva terpilih"
                  />
                  <span className="font-mono text-[10px] text-zinc-400 ml-0.5">x</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={speedToSliderPos(selectedPoint.speed)}
                onChange={(e) => {
                  const nextSp = sliderPosToSpeed(parseFloat(e.target.value));
                  updateCurvePoints(
                    curvePoints.map((p) =>
                      p.id === selectedPoint.id ? { ...p, speed: nextSp } : p
                    ),
                    true
                  );
                }}
                className="w-full accent-violet-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
                aria-label="Slider kecepatan titik kurva"
              />
            </div>
          )}
        </div>
      )}

      {/* Keep Pitch Toggle */}
      <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={keepPitch}
          onChange={(e) =>
            onUpdateClipSpeed(clip.id, {
              preservesPitch: e.target.checked,
            })
          }
          className="accent-amber-400 rounded cursor-pointer"
        />
        <span>Pertahankan nada suara (Keep Pitch)</span>
      </label>

      {/* Apply to All V1 Clips */}
      {totalClips > 1 && (
        <button
          type="button"
          onClick={() =>
            onUpdateClipSpeed(
              'all',
              curveActive
                ? { speedCurve: activeCurve, preservesPitch: keepPitch }
                : { speed: currentNormalSpeed, speedCurve: null, preservesPitch: keepPitch }
            )
          }
          className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a1d24] hover:bg-amber-500/15 border border-zinc-700 hover:border-amber-400/60 text-zinc-200 hover:text-amber-200 text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-between"
        >
          <span>
            {curveActive
              ? `Terapkan Kurva ke Semua Klip V1`
              : `Terapkan ${formatSpeedLabel(currentNormalSpeed)} ke Semua Klip V1`}
          </span>
          <span className="font-mono text-[10px] text-zinc-400">{totalClips} klip</span>
        </button>
      )}
    </div>
  );
};
