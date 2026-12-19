import { TransitionType } from '../types/editor';

export interface TransitionTransformState {
  tx: number;
  ty: number;
  scale: number;
  alpha: number;
  active: boolean;
  progress: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Computes geometry transform values for an entrance transition at localTime within [0, duration].
 */
export function computeTransitionTransform(
  type: TransitionType | undefined,
  localTime: number,
  duration = 0.38,
  width = 1280,
  height = 720
): TransitionTransformState {
  const safeDur = Math.max(0.12, duration || 0.38);
  if (!type || type === 'none' || localTime < 0 || localTime >= safeDur) {
    return { tx: 0, ty: 0, scale: 1, alpha: 1, active: false, progress: 1 };
  }

  const p = clamp01(localTime / safeDur);
  const eased = easeOutCubic(p);

  switch (type) {
    case 'fade-flash':
      return {
        tx: 0,
        ty: 0,
        scale: 1 + (1 - eased) * 0.035,
        alpha: 0.48 + 0.52 * easeOutCubic(Math.min(1, p / 0.38)),
        active: true,
        progress: p,
      };

    case 'whip-pan-left':
      return {
        tx: width * 0.38 * (1 - eased),
        ty: 0,
        scale: 1 + 0.08 * Math.sin(p * Math.PI),
        alpha: 1,
        active: true,
        progress: p,
      };

    case 'zoom-blur':
      return {
        tx: 0,
        ty: 0,
        scale: 1.36 - 0.36 * eased,
        alpha: 0.52 + 0.48 * easeOutCubic(Math.min(1, p / 0.34)),
        active: true,
        progress: p,
      };

    case 'slide-up':
      return {
        tx: 0,
        ty: height * 0.28 * (1 - eased),
        scale: 1,
        alpha: 0.68 + 0.32 * easeOutCubic(Math.min(1, p / 0.26)),
        active: true,
        progress: p,
      };

    case 'glitch-cut': {
      const decay = 1 - p;
      const step = Math.floor(p * 14);
      const pseudo = Math.sin(step * 43.7) * Math.cos(step * 17.3);
      return {
        tx: pseudo * width * 0.045 * decay,
        ty: Math.cos(step * 29.1) * height * 0.014 * decay,
        scale: 1 + 0.05 * decay,
        alpha: 1,
        active: true,
        progress: p,
      };
    }

    default:
      return { tx: 0, ty: 0, scale: 1, alpha: 1, active: false, progress: 1 };
  }
}

/**
 * Draws the visual accent overlay (flash burst, whip streaks, radial speed-lines, glitch RGB tears)
 * on top of the frame during the entrance transition window.
 */
export function drawTransitionOverlay(
  ctx: CanvasRenderingContext2D,
  type: TransitionType | undefined,
  localTime: number,
  duration: number,
  width: number,
  height: number
): void {
  const safeDur = Math.max(0.12, duration || 0.38);
  if (!type || type === 'none' || localTime < 0 || localTime >= safeDur) return;

  const p = clamp01(localTime / safeDur);
  const decay = 1 - easeOutCubic(p);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  if (type === 'fade-flash') {
    // Warm-white cinematic exposure flash peaking immediately at the cut (never dipping to black first)
    const flashPeak =
      p < 0.14 ? 0.68 + 0.32 * (p / 0.14) : Math.max(0, 1 - (p - 0.14) / 0.86);
    const alpha = Math.pow(flashPeak, 1.35) * 0.85;
    if (alpha > 0.01) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      grad.addColorStop(0, `rgba(255, 253, 240, ${alpha})`);
      grad.addColorStop(1, `rgba(255, 240, 210, ${alpha * 0.65})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (type === 'whip-pan-left') {
    // Directional horizontal motion-blur streaks sweeping across the frame
    const streakAlpha = Math.sin(p * Math.PI) * 0.42;
    if (streakAlpha > 0.01) {
      const streakCount = 12;
      for (let i = 0; i < streakCount; i++) {
        const y = ((i + 0.5) / streakCount) * height;
        const h = Math.max(4, height * (0.015 + (i % 3) * 0.012));
        const xShift = width * (0.5 - p) * (0.6 + (i % 4) * 0.18);
        const grad = ctx.createLinearGradient(xShift - width * 0.3, y, xShift + width * 0.8, y);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.45, `rgba(226, 232, 240, ${streakAlpha * (0.45 + (i % 3) * 0.2)})`);
        grad.addColorStop(0.55, `rgba(56, 189, 248, ${streakAlpha * 0.35})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y - h / 2, width, h);
      }
    }
  } else if (type === 'zoom-blur') {
    // Radial vignette pulse + subtle center speed-lines radiating outward
    const intensity = decay * 0.55;
    if (intensity > 0.01) {
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxR = Math.hypot(cx, cy);
      const radGrad = ctx.createRadialGradient(cx, cy, maxR * 0.28, cx, cy, maxR);
      radGrad.addColorStop(0, 'rgba(0,0,0,0)');
      radGrad.addColorStop(0.75, `rgba(15, 23, 42, ${intensity * 0.35})`);
      radGrad.addColorStop(1, `rgba(2, 6, 23, ${intensity * 0.85})`);
      ctx.fillStyle = radGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.38})`;
      ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.0025);
      const rays = 18;
      for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2 + p * 0.35;
        const rStart = maxR * (0.42 + (i % 3) * 0.08);
        const rEnd = maxR * 0.98;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
        ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
        ctx.stroke();
      }
    }
  } else if (type === 'slide-up') {
    // Subtle luminous leading edge rising from bottom
    const edgeY = height * (1 - easeOutCubic(p));
    const edgeAlpha = Math.sin(p * Math.PI) * 0.45;
    if (edgeAlpha > 0.01) {
      const bandH = Math.max(16, height * 0.08);
      const grad = ctx.createLinearGradient(0, edgeY - bandH, 0, edgeY + bandH);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, `rgba(255, 255, 255, ${edgeAlpha})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, edgeY - bandH, width, bandH * 2);
    }
  } else if (type === 'glitch-cut') {
    // Chromatic RGB tear bands + digital scanline flash
    const step = Math.floor(p * 16);
    const bandCount = 7;
    for (let i = 0; i < bandCount; i++) {
      const seed = Math.sin((step + 1) * (i + 3) * 19.7);
      const y = ((seed * 0.5 + 0.5) * 0.88 + 0.05) * height;
      const h = Math.max(5, height * (0.018 + Math.abs(Math.cos(step + i)) * 0.045) * decay);
      const xOff = Math.sin(step * 11 + i * 7) * width * 0.14;
      const bandW = width * (0.45 + Math.abs(seed) * 0.55);

      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(34, 211, 238, ${0.42 * decay})`
          : i % 3 === 1
          ? `rgba(244, 63, 94, ${0.42 * decay})`
          : `rgba(255, 255, 255, ${0.32 * decay})`;
      ctx.fillRect(xOff, y, bandW, h);
    }

    // Subtle dark scanline flicker
    ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * decay})`;
    for (let y = 0; y < height; y += Math.max(6, Math.round(height * 0.014))) {
      ctx.fillRect(0, y, width, 2);
    }
  }

  ctx.restore();
}
