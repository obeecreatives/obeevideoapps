import {
  CameraKeyframe,
  CameraMotionConfig,
  CameraMotionEasing,
  CameraMotionType,
} from '../types/editor';

export interface CameraMotionMeta {
  id: CameraMotionType;
  label: string;
  shortLabel: string;
  desc: string;
  accentHex: string;
  defaultIntensity: number;
  defaultEasing: CameraMotionEasing;
}

export const CAMERA_MOTION_PRESETS: CameraMotionMeta[] = [
  {
    id: 'none',
    label: 'Statis',
    shortLabel: 'Statis',
    desc: 'Framing asli tanpa gerak kamera otomatis',
    accentHex: '#71717a',
    defaultIntensity: 0.55,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'slow-zoom-in',
    label: 'Slow Zoom In',
    shortLabel: 'Zoom+',
    desc: 'Push-in halus mendekati subjek (gaya dokumenter & podcast)',
    accentHex: '#22d3ee',
    defaultIntensity: 0.55,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'slow-zoom-out',
    label: 'Slow Zoom Out',
    shortLabel: 'Zoom-',
    desc: 'Pull-back perlahan untuk membuka komposisi frame',
    accentHex: '#38bdf8',
    defaultIntensity: 0.55,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'punch-in',
    label: 'Punch-In',
    shortLabel: 'Punch',
    desc: 'Zoom cepat penuh energi di awal klip untuk retensi tinggi',
    accentHex: '#facc15',
    defaultIntensity: 0.6,
    defaultEasing: 'spring',
  },
  {
    id: 'pan-left',
    label: 'Pan Kiri',
    shortLabel: 'Pan←',
    desc: 'Geser kamera halus ke kiri dengan auto-overscan aman',
    accentHex: '#a78bfa',
    defaultIntensity: 0.55,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'pan-right',
    label: 'Pan Kanan',
    shortLabel: 'Pan→',
    desc: 'Geser kamera halus ke kanan dengan auto-overscan aman',
    accentHex: '#c084fc',
    defaultIntensity: 0.55,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'handheld-drift',
    label: 'Handheld',
    shortLabel: 'Drift',
    desc: 'Mikro-gerak organik halus agar talking head terasa hidup',
    accentHex: '#34d399',
    defaultIntensity: 0.45,
    defaultEasing: 'ease-in-out',
  },
  {
    id: 'custom-keyframes',
    label: 'Keyframe',
    shortLabel: 'KF',
    desc: 'Atur titik keyframe Zoom & Pan X/Y manual di detik mana saja',
    accentHex: '#fb7185',
    defaultIntensity: 0.6,
    defaultEasing: 'ease-in-out',
  },
];

export interface CameraEasingMeta {
  id: CameraMotionEasing;
  label: string;
  desc: string;
}

export const CAMERA_EASING_OPTIONS: CameraEasingMeta[] = [
  { id: 'ease-in-out', label: 'Smooth', desc: 'Akselerasi & deselerasi lembut' },
  { id: 'ease-out', label: 'Snappy', desc: 'Cepat di awal lalu mendarat halus' },
  { id: 'linear', label: 'Linear', desc: 'Kecepatan konstan stabil' },
  { id: 'spring', label: 'Spring', desc: 'Sedikit mantul organik khas motion graphic' },
];

export interface CameraFocusPreset {
  id: string;
  label: string;
  focusX: number;
  focusY: number;
}

export const CAMERA_FOCUS_PRESETS: CameraFocusPreset[] = [
  { id: 'face', label: 'Wajah / Atas', focusX: 0.5, focusY: 0.34 },
  { id: 'center', label: 'Tengah', focusX: 0.5, focusY: 0.5 },
  { id: 'left', label: 'Kiri', focusX: 0.35, focusY: 0.45 },
  { id: 'right', label: 'Kanan', focusX: 0.65, focusY: 0.45 },
];

export const DEFAULT_CAMERA_MOTION: CameraMotionConfig = {
  type: 'none',
  intensity: 0.55,
  focusX: 0.5,
  focusY: 0.4,
  easing: 'ease-in-out',
  keyframes: [],
};

export function getCameraMotionMeta(type?: CameraMotionType): CameraMotionMeta {
  return CAMERA_MOTION_PRESETS.find((m) => m.id === type) || CAMERA_MOTION_PRESETS[0];
}

/**
 * Generates clean starter keyframes for a clip when user enters Custom Keyframes mode.
 */
export function buildStarterKeyframes(
  clipDuration: number,
  pattern: 'zoom-in' | 'zoom-out' | 'punch-hold' | 'pan-sweep' = 'zoom-in'
): CameraKeyframe[] {
  const safeDur = Math.max(0.5, Number(clipDuration.toFixed(2)));
  const uid = () => `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (pattern === 'zoom-out') {
    return [
      { id: uid(), timeOffset: 0, scale: 1.24, panX: 0, panY: -0.03, easing: 'ease-in-out' },
      { id: uid(), timeOffset: safeDur, scale: 1.0, panX: 0, panY: 0, easing: 'ease-in-out' },
    ];
  }
  if (pattern === 'punch-hold') {
    const punchAt = Number(Math.min(0.45, safeDur * 0.28).toFixed(2));
    return [
      { id: uid(), timeOffset: 0, scale: 1.0, panX: 0, panY: 0, easing: 'ease-out' },
      { id: uid(), timeOffset: punchAt, scale: 1.28, panX: 0, panY: -0.04, easing: 'spring' },
      { id: uid(), timeOffset: safeDur, scale: 1.18, panX: 0, panY: -0.02, easing: 'ease-in-out' },
    ];
  }
  if (pattern === 'pan-sweep') {
    return [
      { id: uid(), timeOffset: 0, scale: 1.18, panX: -0.07, panY: 0, easing: 'ease-in-out' },
      { id: uid(), timeOffset: safeDur, scale: 1.18, panX: 0.07, panY: 0, easing: 'ease-in-out' },
    ];
  }
  // default: smooth zoom-in
  return [
    { id: uid(), timeOffset: 0, scale: 1.0, panX: 0, panY: 0, easing: 'ease-in-out' },
    { id: uid(), timeOffset: safeDur, scale: 1.22, panX: 0, panY: -0.03, easing: 'ease-in-out' },
  ];
}

/**
 * High-retention rhythmic camera motion cycle for 1-click Auto Camera across all V1 segments.
 */
export const AUTO_CAMERA_RHYTHM: Array<{
  type: CameraMotionType;
  intensity: number;
  easing: CameraMotionEasing;
}> = [
  { type: 'slow-zoom-in', intensity: 0.55, easing: 'ease-in-out' },
  { type: 'punch-in', intensity: 0.58, easing: 'spring' },
  { type: 'slow-zoom-out', intensity: 0.52, easing: 'ease-in-out' },
  { type: 'pan-right', intensity: 0.5, easing: 'ease-in-out' },
  { type: 'slow-zoom-in', intensity: 0.62, easing: 'ease-out' },
  { type: 'handheld-drift', intensity: 0.45, easing: 'ease-in-out' },
  { type: 'pan-left', intensity: 0.5, easing: 'ease-in-out' },
];
