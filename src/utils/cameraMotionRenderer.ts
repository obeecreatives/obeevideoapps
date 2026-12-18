import {
  CameraKeyframe,
  CameraMotionConfig,
  CameraMotionEasing,
} from '../types/editor';

export interface CameraTransformState {
  scale: number;
  /** Horizontal translation in pixels (applied around frame center) */
  tx: number;
  /** Vertical translation in pixels (applied around frame center) */
  ty: number;
  active: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function applyCameraEasing(t: number, easing: CameraMotionEasing = 'ease-in-out'): number {
  const c = clamp(t, 0, 1);
  switch (easing) {
    case 'linear':
      return c;
    case 'ease-out':
      return 1 - Math.pow(1 - c, 3);
    case 'spring': {
      // Gentle cinematic overshoot settling cleanly at 1.0
      const c1 = 1.18;
      const c3 = c1 + 1;
      return clamp(1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2), 0, 1.06);
    }
    case 'ease-in-out':
    default:
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
}

/**
 * Guarantees panning never exposes black frame edges by clamping (tx, ty)
 * within the overscan margin provided by the current scale.
 */
function clampPanToSafeOverscan(
  scale: number,
  tx: number,
  ty: number,
  width: number,
  height: number
): { tx: number; ty: number } {
  const safeScale = Math.max(1, scale);
  const maxTx = Math.max(0, ((safeScale - 1) * width) / 2);
  const maxTy = Math.max(0, ((safeScale - 1) * height) / 2);
  return {
    tx: clamp(tx, -maxTx, maxTx),
    ty: clamp(ty, -maxTy, maxTy),
  };
}

/**
 * Evaluates custom keyframes at localTime (seconds from clip start).
 */
export function evaluateCustomKeyframes(
  keyframes: CameraKeyframe[] | undefined,
  localTime: number,
  width: number,
  height: number
): CameraTransformState {
  if (!keyframes || keyframes.length === 0) {
    return { scale: 1, tx: 0, ty: 0, active: false };
  }

  const sorted = [...keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
  const t = Math.max(0, localTime);

  const toState = (scale: number, panX: number, panY: number): CameraTransformState => {
    const safeScale = clamp(scale, 1, 2.5);
    const rawTx = panX * width;
    const rawTy = panY * height;
    const clamped = clampPanToSafeOverscan(safeScale, rawTx, rawTy, width, height);
    return {
      scale: safeScale,
      tx: clamped.tx,
      ty: clamped.ty,
      active: safeScale !== 1 || Math.abs(clamped.tx) > 0.25 || Math.abs(clamped.ty) > 0.25,
    };
  };

  if (sorted.length === 1 || t <= sorted[0].timeOffset) {
    const k = sorted[0];
    return toState(k.scale, k.panX, k.panY);
  }

  const last = sorted[sorted.length - 1];
  if (t >= last.timeOffset) {
    return toState(last.scale, last.panX, last.panY);
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.timeOffset && t <= b.timeOffset) {
      const span = Math.max(0.001, b.timeOffset - a.timeOffset);
      const rawP = (t - a.timeOffset) / span;
      const eased = applyCameraEasing(rawP, b.easing || a.easing || 'ease-in-out');
      const scale = a.scale + (b.scale - a.scale) * eased;
      const panX = a.panX + (b.panX - a.panX) * eased;
      const panY = a.panY + (b.panY - a.panY) * eased;
      return toState(scale, panX, panY);
    }
  }

  return toState(last.scale, last.panX, last.panY);
}

/**
 * Computes normalized (scale, panX, panY) at any localTime so UI "+ Tambah Keyframe"
 * can seed a new keyframe seamlessly from the live camera position.
 */
export function sampleCameraNormalizedAt(
  config: CameraMotionConfig | undefined,
  localTime: number,
  clipDuration: number
): { scale: number; panX: number; panY: number } {
  const res = computeCameraMotionTransform(config, localTime, clipDuration, 1000, 1000);
  return {
    scale: Number(res.scale.toFixed(3)),
    panX: Number((res.tx / 1000).toFixed(3)),
    panY: Number((res.ty / 1000).toFixed(3)),
  };
}

/**
 * Computes smooth per-frame camera scale & pan translation for a V1 video segment.
 * Works identically for both GPU hardware preview (CSS transform) and Canvas export.
 */
export function computeCameraMotionTransform(
  config: CameraMotionConfig | undefined,
  localTime: number,
  clipDuration: number,
  width = 1280,
  height = 720
): CameraTransformState {
  if (!config || config.type === 'none') {
    return { scale: 1, tx: 0, ty: 0, active: false };
  }

  if (config.type === 'custom-keyframes') {
    return evaluateCustomKeyframes(config.keyframes, localTime, width, height);
  }

  const safeDur = Math.max(0.25, clipDuration || 1);
  const clampedTime = clamp(localTime, 0, safeDur);
  const p = clampedTime / safeDur;
  const intensity = clamp(config.intensity ?? 0.55, 0.1, 1);
  const easing = config.easing || 'ease-in-out';
  const focusX = clamp(config.focusX ?? 0.5, 0.2, 0.8);
  const focusY = clamp(config.focusY ?? 0.4, 0.2, 0.8);

  // Focal shift toward (focusX, focusY) when zooming in
  const focalOffsetForScale = (scale: number) => {
    const rawTx = (0.5 - focusX) * width * (scale - 1) * 1.15;
    const rawTy = (0.5 - focusY) * height * (scale - 1) * 1.15;
    return clampPanToSafeOverscan(scale, rawTx, rawTy, width, height);
  };

  switch (config.type) {
    case 'slow-zoom-in': {
      const eased = applyCameraEasing(p, easing);
      const maxZoom = 1 + 0.08 + intensity * 0.22; // 1.10x .. 1.30x
      const scale = 1 + (maxZoom - 1) * eased;
      const { tx, ty } = focalOffsetForScale(scale);
      return { scale, tx, ty, active: true };
    }

    case 'slow-zoom-out': {
      const eased = applyCameraEasing(p, easing);
      const startZoom = 1 + 0.08 + intensity * 0.22;
      const scale = startZoom - (startZoom - 1) * eased;
      const { tx, ty } = focalOffsetForScale(scale);
      return { scale, tx, ty, active: true };
    }

    case 'punch-in': {
      // Rapid punch-in over first ~0.38s (or 25% of short clips), then subtle breathing creep
      const punchWindow = Math.min(0.42, safeDur * 0.28);
      const targetZoom = 1 + 0.12 + intensity * 0.24; // 1.14x .. 1.36x
      let scale: number;
      if (clampedTime < punchWindow) {
        const punchP = clampedTime / Math.max(0.05, punchWindow);
        const eased = applyCameraEasing(punchP, easing === 'linear' ? 'ease-out' : easing);
        scale = 1 + (targetZoom - 1) * eased;
      } else {
        const holdP = (clampedTime - punchWindow) / Math.max(0.1, safeDur - punchWindow);
        scale = targetZoom + holdP * (0.025 * intensity);
      }
      const { tx, ty } = focalOffsetForScale(scale);
      return { scale, tx, ty, active: true };
    }

    case 'pan-left':
    case 'pan-right': {
      const eased = applyCameraEasing(p, easing);
      const scale = 1.1 + intensity * 0.16; // Guaranteed overscan margin so no black edge appears
      const maxPanX = ((scale - 1) * width) / 2;
      const dir = config.type === 'pan-left' ? -1 : 1;
      // Sweep cleanly from -0.82*maxPan to +0.82*maxPan
      const rawTx = dir * (eased * 2 - 1) * maxPanX * 0.85;
      const rawTy = (0.5 - focusY) * height * (scale - 1) * 0.9;
      const clamped = clampPanToSafeOverscan(scale, rawTx, rawTy, width, height);
      return { scale, tx: clamped.tx, ty: clamped.ty, active: true };
    }

    case 'handheld-drift': {
      // Organic low-frequency breathing handheld camera motion (zero jittery sickness)
      const scale = 1.07 + intensity * 0.08 + Math.sin(clampedTime * 1.15) * 0.012 * intensity;
      const ampX = width * 0.022 * intensity;
      const ampY = height * 0.016 * intensity;
      const rawTx =
        (Math.sin(clampedTime * 1.35) * 0.65 + Math.cos(clampedTime * 0.72) * 0.35) * ampX;
      const rawTy =
        (Math.cos(clampedTime * 1.08) * 0.65 + Math.sin(clampedTime * 0.58) * 0.35) * ampY +
        (0.5 - focusY) * height * (scale - 1) * 0.6;
      const clamped = clampPanToSafeOverscan(scale, rawTx, rawTy, width, height);
      return { scale, tx: clamped.tx, ty: clamped.ty, active: true };
    }

    default:
      return { scale: 1, tx: 0, ty: 0, active: false };
  }
}
