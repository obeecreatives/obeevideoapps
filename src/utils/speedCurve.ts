import {
  SpeedCurveConfig,
  SpeedCurvePoint,
  SpeedCurvePresetId,
  VideoClip,
} from '../types/editor';

export const MIN_VIDEO_SPEED = 0.1;
export const MAX_VIDEO_SPEED = 10;

export function clampVideoSpeed(speed: number | undefined | null): number {
  const num = Number(speed);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Number(Math.max(MIN_VIDEO_SPEED, Math.min(MAX_VIDEO_SPEED, num)).toFixed(2));
}

export function formatSpeedLabel(speed: number): string {
  const clamped = clampVideoSpeed(speed);
  if (clamped >= 10) return '10x';
  if (Math.abs(clamped - Math.round(clamped)) < 0.005) {
    return `${Math.round(clamped)}x`;
  }
  const oneDec = Number(clamped.toFixed(1));
  if (Math.abs(clamped - oneDec) < 0.005) {
    return `${oneDec.toFixed(1)}x`;
  }
  return `${clamped.toFixed(2)}x`;
}

/**
 * CapCut-style non-linear logarithmic slider mapping:
 * - pos 0..40  maps smoothly from 0.1x to 1.0x (fine slow-motion control)
 * - pos 40..100 maps smoothly from 1.0x to 10.0x (wide fast-forward control)
 */
export function speedToSliderPos(speed: number): number {
  const s = clampVideoSpeed(speed);
  if (s <= 1) {
    // log10(0.1) = -1, log10(1) = 0  => (log10(s) + 1) in [0, 1]
    return Math.max(0, Math.min(40, (Math.log10(s) + 1) * 40));
  }
  // log10(1) = 0, log10(10) = 1 => 40 + log10(s) * 60
  return Math.max(40, Math.min(100, 40 + Math.log10(s) * 60));
}

export function sliderPosToSpeed(pos: number): number {
  const p = Math.max(0, Math.min(100, pos));
  // Subtle magnetic snap to exact 1.0x when right near the 40% notch
  if (Math.abs(p - 40) < 0.8) return 1;
  let raw: number;
  if (p <= 40) {
    raw = Math.pow(10, p / 40 - 1);
  } else {
    raw = Math.pow(10, (p - 40) / 60);
  }
  // Adaptive precision like CapCut: 0.01x below 2x, 0.05x up to 5x, 0.1x above 5x
  if (raw < 2) return clampVideoSpeed(Math.round(raw * 100) / 100);
  if (raw < 5) return clampVideoSpeed(Math.round(raw * 20) / 20);
  return clampVideoSpeed(Math.round(raw * 10) / 10);
}

/**
 * Logarithmic Y mapping for the Speed Curve SVG graph:
 * 10x -> top (padY), 1x -> middle (50%), 0.1x -> bottom (height - padY)
 */
export function speedToGraphY(
  speed: number,
  height: number,
  padY: number
): number {
  const s = clampVideoSpeed(speed);
  // log10(s) in [-1, 1] -> norm in [0, 1] where 1 is top (10x), 0 is bottom (0.1x)
  const norm = (Math.log10(s) + 1) / 2;
  const usable = Math.max(1, height - padY * 2);
  return padY + (1 - norm) * usable;
}

export function graphYToSpeed(
  y: number,
  height: number,
  padY: number
): number {
  const usable = Math.max(1, height - padY * 2);
  const norm = Math.max(0, Math.min(1, 1 - (y - padY) / usable));
  const raw = Math.pow(10, norm * 2 - 1);
  if (Math.abs(raw - 1) < 0.04) return 1;
  if (raw < 2) return clampVideoSpeed(Math.round(raw * 20) / 20);
  return clampVideoSpeed(Math.round(raw * 10) / 10);
}

export interface SpeedCurvePresetMeta {
  id: Exclude<SpeedCurvePresetId, 'custom'>;
  name: string;
  shortLabel: string;
  description: string;
  points: Array<{ t: number; speed: number }>;
}

export const SPEED_CURVE_PRESETS: SpeedCurvePresetMeta[] = [
  {
    id: 'montage',
    name: 'Montage',
    shortLabel: 'Montage',
    description: 'Lambat → lonjakan cepat → melambat dramatis',
    points: [
      { t: 0, speed: 0.7 },
      { t: 0.25, speed: 2.8 },
      { t: 0.55, speed: 0.45 },
      { t: 0.8, speed: 2.2 },
      { t: 1, speed: 0.85 },
    ],
  },
  {
    id: 'hero',
    name: 'Hero',
    shortLabel: 'Hero',
    description: 'Masuk cepat lalu ultra slow-mo di klimaks',
    points: [
      { t: 0, speed: 3.0 },
      { t: 0.25, speed: 2.6 },
      { t: 0.42, speed: 0.35 },
      { t: 0.72, speed: 0.35 },
      { t: 0.88, speed: 2.5 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'bullet',
    name: 'Bullet',
    shortLabel: 'Bullet',
    description: 'Hentakan sangat cepat lalu tahan lambat',
    points: [
      { t: 0, speed: 4.5 },
      { t: 0.2, speed: 4.0 },
      { t: 0.4, speed: 0.4 },
      { t: 0.75, speed: 0.55 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'jump-cut',
    name: 'Jump Cut',
    shortLabel: 'Jump Cut',
    description: 'Ritme cepat-lambat berulang energik',
    points: [
      { t: 0, speed: 2.4 },
      { t: 0.22, speed: 0.55 },
      { t: 0.48, speed: 2.8 },
      { t: 0.72, speed: 0.55 },
      { t: 1, speed: 2.2 },
    ],
  },
  {
    id: 'flash-in',
    name: 'Flash In',
    shortLabel: 'Flash In',
    description: 'Pembuka super cepat lalu melandai normal',
    points: [
      { t: 0, speed: 5.0 },
      { t: 0.28, speed: 1.6 },
      { t: 0.55, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'flash-out',
    name: 'Flash Out',
    shortLabel: 'Flash Out',
    description: 'Normal lalu melejit cepat di akhir klip',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.5, speed: 1.0 },
      { t: 0.75, speed: 1.8 },
      { t: 1, speed: 5.0 },
    ],
  },
  {
    id: 'none',
    name: 'Flat 1x',
    shortLabel: 'Flat',
    description: 'Kecepatan datar 1x siap diubah manual',
    points: [
      { t: 0, speed: 1 },
      { t: 0.25, speed: 1 },
      { t: 0.5, speed: 1 },
      { t: 0.75, speed: 1 },
      { t: 1, speed: 1 },
    ],
  },
];

export function getSpeedCurvePresetMeta(
  presetId: SpeedCurvePresetId | undefined
): SpeedCurvePresetMeta | null {
  if (!presetId || presetId === 'custom') return null;
  return SPEED_CURVE_PRESETS.find((p) => p.id === presetId) || null;
}

export function createSpeedCurveFromPreset(
  presetId: Exclude<SpeedCurvePresetId, 'custom'>
): SpeedCurveConfig {
  const preset =
    SPEED_CURVE_PRESETS.find((p) => p.id === presetId) || SPEED_CURVE_PRESETS[0];
  return {
    enabled: true,
    preset: preset.id,
    points: preset.points.map((pt, idx) => ({
      id: `sc-${preset.id}-${idx}-${Date.now().toString(36)}`,
      t: pt.t,
      speed: clampVideoSpeed(pt.speed),
    })),
  };
}

export function normalizeCurvePoints(points: SpeedCurvePoint[]): SpeedCurvePoint[] {
  if (!points || points.length === 0) {
    return [
      { id: 'sc-start', t: 0, speed: 1 },
      { id: 'sc-end', t: 1, speed: 1 },
    ];
  }
  const sorted = [...points]
    .map((p) => ({
      id: p.id,
      t: Math.max(0, Math.min(1, Number(p.t) || 0)),
      speed: clampVideoSpeed(p.speed),
    }))
    .sort((a, b) => a.t - b.t);

  if (sorted.length === 1) {
    return [
      { ...sorted[0], t: 0 },
      { id: `${sorted[0].id}-end`, t: 1, speed: sorted[0].speed },
    ];
  }

  sorted[0] = { ...sorted[0], t: 0 };
  sorted[sorted.length - 1] = { ...sorted[sorted.length - 1], t: 1 };
  return sorted;
}

/**
 * Evaluates smooth instantaneous playback speed s(u) at normalized clip progress u in [0, 1]
 * using C1-continuous cosine interpolation (monotonic between adjacent control points, zero overshoot).
 */
export function evaluateCurveSpeedAt(
  points: SpeedCurvePoint[],
  uInput: number
): number {
  const pts = normalizeCurvePoints(points);
  const u = Math.max(0, Math.min(1, uInput));
  if (u <= pts[0].t) return pts[0].speed;
  const last = pts[pts.length - 1];
  if (u >= last.t) return last.speed;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (u >= a.t && u <= b.t) {
      const span = b.t - a.t;
      if (span <= 1e-6) return b.speed;
      const local = (u - a.t) / span;
      // Cosine ease-in-out gives smooth CapCut-like speed ramps without ringing
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * local);
      return clampVideoSpeed(a.speed + (b.speed - a.speed) * eased);
    }
  }
  return last.speed;
}

const INTEGRATION_STEPS = 64;

/**
 * Integrates s(x) from 0 to u using high-accuracy composite trapezoidal rule.
 * Returns normalized source-time consumed per 1 second of clip timeline duration.
 */
export function integrateCurveSpeed(
  points: SpeedCurvePoint[],
  uEndInput: number
): number {
  const uEnd = Math.max(0, Math.min(1, uEndInput));
  if (uEnd <= 0) return 0;
  const steps = Math.max(4, Math.ceil(INTEGRATION_STEPS * uEnd));
  const dx = uEnd / steps;
  let sum = 0.5 * (evaluateCurveSpeedAt(points, 0) + evaluateCurveSpeedAt(points, uEnd));
  for (let i = 1; i < steps; i++) {
    sum += evaluateCurveSpeedAt(points, i * dx);
  }
  return sum * dx;
}

export function isClipSpeedCurveActive(clip: VideoClip | undefined | null): boolean {
  return Boolean(
    clip?.speedCurve?.enabled &&
      Array.isArray(clip.speedCurve.points) &&
      clip.speedCurve.points.length >= 2
  );
}

/**
 * Returns the clip's effective average playback speed:
 * - For normal speed: clip.speed
 * - For active Speed Curve: integral of s(u) over [0, 1]
 */
export function getClipEffectiveSpeed(clip: VideoClip | undefined | null): number {
  if (!clip) return 1;
  if (isClipSpeedCurveActive(clip)) {
    const avg = integrateCurveSpeed(clip.speedCurve!.points, 1);
    return Math.max(MIN_VIDEO_SPEED, Math.min(MAX_VIDEO_SPEED, avg));
  }
  return clampVideoSpeed(clip.speed);
}

/**
 * Returns instantaneous playbackRate at a given local timeline time inside the clip.
 */
export function getClipInstantSpeedAt(
  clip: VideoClip | undefined | null,
  localTimelineSec: number
): number {
  if (!clip) return 1;
  if (isClipSpeedCurveActive(clip)) {
    const dur = Math.max(0.05, clip.duration);
    const u = Math.max(0, Math.min(1, localTimelineSec / dur));
    return evaluateCurveSpeedAt(clip.speedCurve!.points, u);
  }
  return clampVideoSpeed(clip.speed);
}

/**
 * Maps a project timeline timestamp (in seconds) to the exact <video> media timestamp (in seconds)
 * inside the given clip, accounting for both constant speed and Speed Curves.
 */
export function timelineToClipSourceTime(
  clip: VideoClip,
  projectTimelineSec: number
): number {
  const sourceStart = clip.sourceStartSec || 0;
  const localSec = Math.max(0, projectTimelineSec - clip.startSec);
  const dur = Math.max(0.05, clip.duration);

  if (!isClipSpeedCurveActive(clip)) {
    return Math.max(0, sourceStart + localSec * clampVideoSpeed(clip.speed));
  }

  const u = Math.max(0, Math.min(1, localSec / dur));
  const extraAfterEnd = Math.max(0, localSec - dur);
  const consumed = dur * integrateCurveSpeed(clip.speedCurve!.points, u);
  const endSpeed = evaluateCurveSpeedAt(clip.speedCurve!.points, 1);
  return Math.max(0, sourceStart + consumed + extraAfterEnd * endSpeed);
}

/**
 * Inverse mapping: converts a hardware-decoded <video> media timestamp back to project timeline time.
 * Uses 14-iteration monotonic binary search for Speed Curves (accurate to < 0.0001s).
 */
export function clipSourceToTimelineTime(
  clip: VideoClip,
  mediaTimeSec: number
): number {
  const sourceStart = clip.sourceStartSec || 0;
  const deltaMedia = mediaTimeSec - sourceStart;

  if (!isClipSpeedCurveActive(clip)) {
    return clip.startSec + deltaMedia / clampVideoSpeed(clip.speed);
  }

  const dur = Math.max(0.05, clip.duration);
  const pts = clip.speedCurve!.points;
  const totalMediaSpan = dur * integrateCurveSpeed(pts, 1);
  if (deltaMedia <= 0) {
    const startSpeed = evaluateCurveSpeedAt(pts, 0);
    return clip.startSec + deltaMedia / Math.max(MIN_VIDEO_SPEED, startSpeed);
  }
  if (deltaMedia >= totalMediaSpan) {
    const endSpeed = evaluateCurveSpeedAt(pts, 1);
    return clip.startSec + dur + (deltaMedia - totalMediaSpan) / Math.max(MIN_VIDEO_SPEED, endSpeed);
  }

  const targetIntegral = deltaMedia / dur;
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 14; iter++) {
    const mid = (lo + hi) * 0.5;
    if (integrateCurveSpeed(pts, mid) < targetIntegral) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const u = (lo + hi) * 0.5;
  return clip.startSec + u * dur;
}

/**
 * Splits a SpeedCurveConfig cleanly at normalized timeline ratio splitU in (0, 1).
 */
export function splitSpeedCurve(
  curve: SpeedCurveConfig,
  splitU: number
): { left: SpeedCurveConfig; right: SpeedCurveConfig } {
  const u = Math.max(0.02, Math.min(0.98, splitU));
  const pts = normalizeCurvePoints(curve.points);
  const splitSpeed = evaluateCurveSpeedAt(pts, u);
  const ts = Date.now().toString(36);

  const leftRaw: SpeedCurvePoint[] = pts
    .filter((p) => p.t < u - 0.005)
    .map((p) => ({
      ...p,
      t: Number((p.t / u).toFixed(4)),
    }));
  leftRaw.push({ id: `sc-spl-l-${ts}`, t: 1, speed: splitSpeed });

  const rightRaw: SpeedCurvePoint[] = [
    { id: `sc-spl-r-${ts}`, t: 0, speed: splitSpeed },
    ...pts
      .filter((p) => p.t > u + 0.005)
      .map((p) => ({
        ...p,
        id: `${p.id}-r`,
        t: Number(((p.t - u) / (1 - u)).toFixed(4)),
      })),
  ];

  return {
    left: {
      enabled: true,
      preset: 'custom',
      points: normalizeCurvePoints(leftRaw),
    },
    right: {
      enabled: true,
      preset: 'custom',
      points: normalizeCurvePoints(rightRaw),
    },
  };
}

/**
 * Builds SVG line path and filled area path for a Speed Curve graph or miniature timeline sparkline.
 */
export function buildSpeedCurveSvgPaths(
  points: SpeedCurvePoint[],
  width: number,
  height: number,
  padX = 8,
  padY = 8,
  samples = 48
): { linePath: string; areaPath: string } {
  const usableW = Math.max(1, width - padX * 2);
  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const speed = evaluateCurveSpeedAt(points, u);
    const x = padX + u * usableW;
    const y = speedToGraphY(speed, height, padY);
    coords.push({ x, y });
  }
  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const bottomY = height - padY;
  const areaPath = `${linePath} L ${(padX + usableW).toFixed(1)} ${bottomY.toFixed(1)} L ${padX.toFixed(1)} ${bottomY.toFixed(1)} Z`;
  return { linePath, areaPath };
}
