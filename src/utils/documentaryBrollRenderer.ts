import { BrollOverlayLayout, DocumentaryBrollConfig, ProjectThemePreset } from '../types/editor';
import { getThemePackConfig } from '../constants/themePacks';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  if (!text) return [];
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      if (cur) {
        lines.push(cur);
        cur = w;
      } else {
        lines.push(w);
        cur = '';
      }
      if (lines.length >= maxLines) {
        const last = lines.length - 1;
        if (i < words.length && !lines[last].endsWith('…')) {
          let trimmed = lines[last];
          while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
          }
          lines[last] = `${trimmed}…`;
        }
        return lines;
      }
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  unit: number,
  color: string,
  localTime: number,
  delay = 0.7
) {
  if (!text || localTime < delay) return;
  const t = clamp01((localTime - delay) / 0.24);
  const scale = 2.1 - 1.1 * easeOutBack(t);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp01(t * 1.4);

  const fs = Math.max(13, Math.round(unit * 0.036));
  ctx.font = `900 ${fs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const label = text.toUpperCase().slice(0, 18);
  const tw = ctx.measureText(label).width;
  const padX = Math.round(fs * 0.65);
  const padY = Math.round(fs * 0.32);
  const bw = tw + padX * 2;
  const bh = fs + padY * 2;

  ctx.fillStyle = 'rgba(10, 10, 14, 0.86)';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, unit * 0.0045);
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
  ctx.stroke();

  // Inner double border like an authentic editorial stamp
  ctx.lineWidth = 1;
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.roundRect(-bw / 2 + 4, -bh / 2 + 4, bw - 8, bh - 8, 3);
  ctx.stroke();

  ctx.globalAlpha = clamp01(t * 1.4);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function drawDocumentaryBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
  localTime: number,
  isOverlay: boolean,
  lightweightPreview = false,
  themePreset: ProjectThemePreset = 'viral-retention'
) {
  const theme = getThemePackConfig(themePreset);

  if (isOverlay) {
    // Subtle dark scrim so floating documentary graphic pops cleanly over talking-head video
    if (lightweightPreview) {
      ctx.fillStyle =
        themePreset === 'apple-clean'
          ? 'rgba(18, 24, 36, 0.3)'
          : themePreset === 'documentary-editorial'
          ? 'rgba(16, 12, 8, 0.42)'
          : 'rgba(6, 9, 16, 0.38)';
      ctx.fillRect(0, 0, width, height);
      return;
    }
    const scrim = ctx.createRadialGradient(
      width / 2,
      height * 0.45,
      Math.min(width, height) * 0.1,
      width / 2,
      height * 0.45,
      Math.max(width, height) * 0.72
    );
    scrim.addColorStop(
      0,
      themePreset === 'apple-clean'
        ? 'rgba(20, 26, 38, 0.38)'
        : themePreset === 'documentary-editorial'
        ? 'rgba(18, 13, 9, 0.52)'
        : 'rgba(6, 9, 16, 0.48)'
    );
    scrim.addColorStop(1, 'rgba(6, 9, 16, 0.22)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Theme-aware studio backdrop gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.backdropStops[0]);
  grad.addColorStop(0.55, theme.backdropStops[1]);
  grad.addColorStop(1, theme.backdropStops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (theme.gridStyle === 'dots') {
    const step = Math.max(
      lightweightPreview ? 44 : 26,
      Math.round(Math.min(width, height) * (lightweightPreview ? 0.08 : 0.048))
    );
    const driftX = (localTime * 8) % step;
    const driftY = (localTime * 4) % step;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let gx = driftX; gx < width; gx += step) {
      for (let gy = driftY; gy < height; gy += step) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }
  } else if (theme.gridStyle === 'clean-glass') {
    // Apple Clean: luminous frosted radial sheen without visual noise
    if (!lightweightPreview) {
      const topSheen = ctx.createRadialGradient(
        width * 0.22,
        height * 0.18,
        0,
        width * 0.22,
        height * 0.18,
        Math.max(width, height) * 0.6
      );
      topSheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
      topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = topSheen;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (theme.gridStyle === 'editorial-lines') {
    // Documentary Editorial: subtle archival horizontal rules + warm frame hairlines
    const rowStep = Math.max(24, Math.round(height * 0.055));
    ctx.fillStyle = 'rgba(253, 224, 71, 0.045)';
    for (let gy = rowStep; gy < height; gy += rowStep) {
      ctx.fillRect(0, gy, width, 1);
    }
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    const trim = Math.max(12, Math.round(height * 0.028));
    ctx.fillRect(trim, trim, width - trim * 2, 1);
    ctx.fillRect(trim, height - trim, width - trim * 2, 1);
  } else if (theme.gridStyle === 'saas-grid') {
    // SaaS Modern: crisp 1px indigo architectural dashboard grid
    const cell = Math.max(
      lightweightPreview ? 52 : 34,
      Math.round(Math.min(width, height) * 0.065)
    );
    const drift = (localTime * 6) % cell;
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = drift; gx < width; gx += cell) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
    }
    for (let gy = drift; gy < height; gy += cell) {
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
    }
    ctx.stroke();
  }

  // Focal spotlight behind card
  if (!lightweightPreview) {
    const spot = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      0,
      width * 0.5,
      height * 0.44,
      Math.max(width, height) * 0.55
    );
    spot.addColorStop(
      0,
      themePreset === 'saas-modern'
        ? 'rgba(99, 102, 241, 0.26)'
        : themePreset === 'documentary-editorial'
        ? 'rgba(234, 179, 8, 0.2)'
        : `${accentColor}26`
    );
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
  }
}

let _activeLightweightPreview = false;

function getSafeShadowBlur(px: number): number {
  return _activeLightweightPreview ? 0 : px;
}

export interface BrollRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Shared floating overlay geometry calculator used by Canvas playback, HD Export,
 * and the B-Roll Studio live preview player.
 */
export function computeBrollOverlayRect(
  width: number,
  height: number,
  layout: BrollOverlayLayout,
  mediaAspect?: number
): BrollRect {
  const isPortrait = height > width * 1.05;
  const clampedScale = Math.max(0.35, Math.min(0.88, Number(layout.scale) || (isPortrait ? 0.78 : 0.62)));

  const marginX = Math.round(width * 0.045);
  const topMargin = Math.round(height * (isPortrait ? 0.065 : 0.055));
  // Leave breathing room at bottom for subtitles
  const bottomMargin = Math.round(height * (isPortrait ? 0.14 : 0.095));

  const maxW = Math.max(120, width - marginX * 2);
  const maxH = Math.max(100, height - topMargin - bottomMargin);

  let boxW: number;
  let boxH: number;

  if (mediaAspect && Number.isFinite(mediaAspect) && mediaAspect > 0.2) {
    boxW = maxW * clampedScale;
    boxH = boxW / mediaAspect;
    if (boxH > maxH * clampedScale) {
      boxH = maxH * clampedScale;
      boxW = boxH * mediaAspect;
    }
    // Keep within safe bounds
    if (boxW > maxW) {
      boxW = maxW;
      boxH = boxW / mediaAspect;
    }
    if (boxH > maxH) {
      boxH = maxH;
      boxW = boxH * mediaAspect;
    }
  } else {
    // Documentary motion graphic card aspect
    boxW = maxW * clampedScale;
    const targetCardAspect = isPortrait ? 1.18 : 1.56;
    boxH = Math.min(maxH * Math.min(0.95, clampedScale + 0.12), boxW / targetCardAspect);
    boxH = Math.max(Math.min(maxH, isPortrait ? height * 0.24 : height * 0.34), boxH);
  }

  let x = (width - boxW) / 2;
  let y = topMargin + (maxH - boxH) * 0.44;

  switch (layout.position) {
    case 'top-left':
      x = marginX;
      y = topMargin;
      break;
    case 'top-center':
      x = (width - boxW) / 2;
      y = topMargin;
      break;
    case 'top-right':
      x = width - marginX - boxW;
      y = topMargin;
      break;
    case 'bottom-left':
      x = marginX;
      y = height - bottomMargin - boxH;
      break;
    case 'bottom-right':
      x = width - marginX - boxW;
      y = height - bottomMargin - boxH;
      break;
    case 'center':
    default:
      x = (width - boxW) / 2;
      y = topMargin + (maxH - boxH) * 0.44;
      break;
  }

  return { x, y, w: boxW, h: boxH };
}

/**
 * Renders a Raymond Chin / Documentary Motion Graphics B-Roll at 60 FPS.
 */
export function renderDocumentaryBroll(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  localTime: number,
  duration: number,
  width: number,
  height: number,
  customImage?: HTMLImageElement | null,
  lightweightPreview = false,
  overlayLayout?: BrollOverlayLayout,
  themePreset: ProjectThemePreset = 'viral-retention'
): void {
  _activeLightweightPreview = lightweightPreview;
  const theme = getThemePackConfig(themePreset);
  const safeDur = Math.max(1, duration);
  const progress = clamp01(localTime / safeDur);
  const isOverlay = overlayLayout ? overlayLayout.mode === 'overlay' : config.displayMode === 'overlay';
  const accent = config.accentColor || theme.brollAccentColor || '#facc15';
  const isPortrait = height > width * 1.05;

  // Theme-aware fade-in & fade-out pacing
  const fadeInDur = theme.motionFeel === 'gentle-slide' ? 0.36 : theme.motionFeel === 'editorial-calm' ? 0.34 : 0.24;
  const fadeIn = easeOutCubic(localTime / fadeInDur);
  const fadeOut = clamp01((safeDur - localTime) / 0.25);
  const overlayOpacity =
    isOverlay && overlayLayout ? Math.max(0.25, Math.min(1, Number(overlayLayout.opacity) || 1)) : 1;
  const masterAlpha = Math.min(fadeIn, fadeOut) * overlayOpacity;

  ctx.save();
  ctx.globalAlpha = masterAlpha;

  // When floating overlay uses explicit corner/PIP layout, keep talking-head background unobstructed
  const hasCustomFloatingLayout = Boolean(isOverlay && overlayLayout);
  if (!hasCustomFloatingLayout) {
    drawDocumentaryBackdrop(
      ctx,
      width,
      height,
      accent,
      localTime,
      isOverlay,
      lightweightPreview,
      themePreset
    );
  }

  // Safe zone geometry
  let cardX: number;
  let cardY: number;
  let safeW: number;
  let safeH: number;

  if (hasCustomFloatingLayout && overlayLayout) {
    const rect = computeBrollOverlayRect(width, height, overlayLayout);
    cardX = rect.x;
    cardY = rect.y;
    safeW = rect.w;
    safeH = rect.h;
  } else {
    // Theme-aware subtle camera motion
    const zoomRate =
      theme.motionFeel === 'gentle-slide'
        ? 0.014
        : theme.motionFeel === 'editorial-calm'
        ? 0.025
        : theme.motionFeel === 'spring-ui'
        ? 0.02
        : 0.038;
    const camScale = 1 + progress * zoomRate;
    const springBoost =
      theme.motionFeel === 'spring-ui' ? 0.96 + 0.04 * easeOutBack(localTime / 0.34) : 1;
    const totalScale = camScale * springBoost;
    ctx.translate(width / 2, height / 2);
    ctx.scale(totalScale, totalScale);
    ctx.translate(-width / 2, -height / 2);
    if (theme.motionFeel === 'gentle-slide') {
      ctx.translate(0, (1 - fadeIn) * 14);
    }

    safeW = width * (isOverlay ? (isPortrait ? 0.86 : 0.72) : isPortrait ? 0.88 : 0.8);
    safeH = height * (isOverlay ? (isPortrait ? 0.5 : 0.62) : isPortrait ? 0.64 : 0.68);
    cardX = (width - safeW) / 2;
    cardY = (height - safeH) * (isPortrait ? 0.36 : 0.4);
  }

  const unit = hasCustomFloatingLayout ? Math.min(safeW, safeH) * 1.12 : Math.min(width, height);

  switch (config.template) {
    case 'newspaper-highlight':
      renderNewspaperHighlight(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        customImage
      );
      break;
    case 'chart-trend':
      renderChartTrend(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'big-counter':
      renderBigCounter(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'timeline-vs':
      renderTimelineOrVs(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        isPortrait
      );
      break;
    case 'photo-cutout':
      renderPhotoCutout(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        customImage
      );
      break;
    case 'chat-bubble':
      renderChatBubble(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'quote-tweet':
      renderQuoteTweet(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        customImage
      );
      break;
    case 'search-bar':
      renderSearchBar(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'checklist-steps':
      renderChecklistSteps(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'dashboard-mockup':
      renderDashboardMockup(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'kinetic-quote':
      renderKineticQuote(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        isOverlay
      );
      break;
    case 'notification-pop':
      renderNotificationPop(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        isOverlay
      );
      break;
    case 'donut-progress':
      renderDonutProgress(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        isPortrait
      );
      break;
    case 'definition-card':
      renderDefinitionCard(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
    case 'step-progress':
      renderStepProgress(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur,
        isOverlay
      );
      break;
    case 'browser-scroll':
      renderBrowserScroll(
        ctx,
        config,
        cardX,
        cardY,
        safeW,
        safeH,
        unit,
        accent,
        localTime,
        safeDur
      );
      break;
  }

  // Theme Pack signature finishing rim accent (crisp & lightweight)
  if (!hasCustomFloatingLayout && config.template !== 'notification-pop' && config.template !== 'step-progress') {
    if (themePreset === 'apple-clean') {
      ctx.save();
      const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + safeH * 0.32);
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, safeW, safeH * 0.32, [18, 18, 0, 0]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, safeW, safeH, 18);
      ctx.stroke();
      ctx.restore();
    } else if (themePreset === 'saas-modern') {
      ctx.save();
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.5)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(cardX - 1, cardY - 1, safeW + 2, safeH + 2, 19);
      ctx.stroke();
      ctx.restore();
    } else if (themePreset === 'documentary-editorial') {
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 2;
      const br = Math.max(14, Math.round(Math.min(safeW, safeH) * 0.04));
      const padOut = 6;
      // Top-left & bottom-right editorial framing brackets
      ctx.beginPath();
      ctx.moveTo(cardX - padOut, cardY - padOut + br);
      ctx.lineTo(cardX - padOut, cardY - padOut);
      ctx.lineTo(cardX - padOut + br, cardY - padOut);
      ctx.moveTo(cardX + safeW + padOut - br, cardY + safeH + padOut);
      ctx.lineTo(cardX + safeW + padOut, cardY + safeH + padOut);
      ctx.lineTo(cardX + safeW + padOut, cardY + safeH + padOut - br);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * TEMPLATE 1: Newspaper / Article Cutout with animated Highlighter Marker Sweep
 */
function renderNewspaperHighlight(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  customImage?: HTMLImageElement | null
) {
  const enterT = easeOutBack(localTime / 0.45);
  const tilt = -0.022 + Math.sin(localTime * 0.7) * 0.005;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 40);
  ctx.rotate(tilt);
  ctx.scale(0.92 + 0.08 * enterT, 0.92 + 0.08 * enterT);

  // Realistic paper drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = getSafeShadowBlur(32);
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#f5f1e6';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.restore();

  // Warm paper grain lines
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 10);
  ctx.clip();

  const pad = Math.round(Math.min(w, h) * 0.075);
  const innerX = -w / 2 + pad;
  const innerY = -h / 2 + pad;
  const innerW = w - pad * 2;

  // Masthead bar (like Business Insider / CNBC / Forbes clipping)
  const mastFs = Math.max(10, Math.round(unit * 0.02));
  ctx.fillStyle = '#18181b';
  ctx.font = `800 ${mastFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    (config.sourceName || 'BUSINESS INSIGHT • LAPORAN KHUSUS').toUpperCase(),
    innerX,
    innerY
  );

  // Top editorial double rule
  const ruleY = innerY + mastFs + 8;
  ctx.fillStyle = '#18181b';
  ctx.fillRect(innerX, ruleY, innerW, 2.5);
  ctx.fillStyle = '#71717a';
  ctx.fillRect(innerX, ruleY + 5, innerW, 1);

  // Optional small thumbnail on right if user provided an image
  const hasImg = Boolean(customImage && customImage.complete && customImage.naturalWidth > 0);
  const textAreaW = hasImg ? innerW * 0.62 : innerW;

  // Editorial Serif/Bold Headline
  const headY = ruleY + 18;
  const headFs = Math.max(18, Math.round(Math.min(w * 0.048, h * 0.095)));
  ctx.font = `900 ${headFs}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = '#09090b';
  const headLines = wrapLines(ctx, config.headline, textAreaW, 3);
  const headLineH = headFs * 1.18;
  headLines.forEach((line, idx) => {
    ctx.fillText(line, innerX, headY + idx * headLineH);
  });

  // Body paragraph + Animated Highlighter Marker Sweep!
  const bodyY = headY + headLines.length * headLineH + 14;
  const bodyFs = Math.max(13, Math.round(Math.min(w * 0.03, h * 0.06)));
  const bodyLineH = bodyFs * 1.48;
  ctx.font = `600 ${bodyFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;

  const highlightText = (config.highlightPhrase || config.subheadline || '').trim();
  const fullBody = (config.bodyText || '').trim();

  let cursorY = bodyY;

  if (fullBody) {
    const bodyLines = wrapLines(ctx, fullBody, textAreaW, 2);
    ctx.fillStyle = '#3f3f46';
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, innerX, cursorY + idx * bodyLineH);
    });
    cursorY += bodyLines.length * bodyLineH + 10;
  }

  // Highlighted Key Quote with animated marker sweep (signature Raymond Chin look!)
  if (highlightText) {
    ctx.font = `800 ${Math.round(bodyFs * 1.08)}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    const hlLines = wrapLines(ctx, highlightText, textAreaW - 12, 3);
    const hlLineH = bodyFs * 1.56;
    const sweepStart = 0.42;
    const sweepPerLine = 0.42;

    hlLines.forEach((line, idx) => {
      const ly = cursorY + idx * hlLineH;
      const lineW = ctx.measureText(line).width + 14;
      const lineSweep = easeOutCubic((localTime - (sweepStart + idx * sweepPerLine)) / sweepPerLine);

      // Glowing marker stroke behind text
      if (lineSweep > 0.01) {
        ctx.save();
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.roundRect(innerX - 6, ly - 3, lineW * lineSweep, bodyFs * 1.32, 4);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#09090b';
      ctx.fillText(line, innerX, ly);
    });
  }

  // Draw optional uploaded screenshot/photo on the right column
  if (hasImg && customImage) {
    const imgX = innerX + textAreaW + 18;
    const imgW = innerW - textAreaW - 18;
    const imgH = h - (headY - (-h / 2)) - pad;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(imgX, headY, imgW, imgH, 6);
    ctx.clip();
    const r = Math.max(imgW / customImage.naturalWidth, imgH / customImage.naturalHeight);
    const dw = customImage.naturalWidth * r;
    const dh = customImage.naturalHeight * r;
    ctx.drawImage(customImage, imgX + (imgW - dw) / 2, headY + (imgH - dh) / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 2;
    ctx.strokeRect(imgX, headY, imgW, imgH);
  }

  ctx.restore(); // end paper clip

  // Masking tape strips on top corners
  ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
  ctx.save();
  ctx.translate(-w / 2 + 24, -h / 2 + 4);
  ctx.rotate(-0.45);
  ctx.fillRect(-32, -9, 64, 18);
  ctx.restore();

  ctx.save();
  ctx.translate(w / 2 - 24, -h / 2 + 4);
  ctx.rotate(0.45);
  ctx.fillRect(-32, -9, 64, 18);
  ctx.restore();

  // Slamming editorial rubber stamp
  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w / 2 - Math.min(w * 0.22, 130),
      -h / 2 + Math.min(h * 0.22, 74),
      unit,
      '#ef4444',
      localTime,
      0.85
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 2: Animated Business / Finance Line or Bar Chart
 */
function renderChartTrend(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number
) {
  const enterT = easeOutCubic(localTime / 0.35);
  const points =
    config.dataPoints && config.dataPoints.length >= 2
      ? config.dataPoints
      : [
          { label: '2021', value: 25 },
          { label: '2022', value: 42 },
          { label: '2023', value: 58 },
          { label: '2024', value: 94 },
          { label: '2025', value: 148 },
        ];

  const isPositive = config.isPositiveTrend !== false;
  const chartColor = config.accentColor || (isPositive ? '#4ade80' : '#f43f5e');

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 24);

  // Dark terminal slate card
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = getSafeShadowBlur(28);
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = 'rgba(12, 17, 29, 0.94)';
  ctx.strokeStyle = `${chartColor}66`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 16);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const pad = Math.round(Math.min(w, h) * 0.068);
  const titleFs = Math.max(15, Math.round(Math.min(w * 0.04, h * 0.075)));
  const subFs = Math.max(11, Math.round(titleFs * 0.62));

  // Header left: Headline & source
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(config.headline.slice(0, 38), pad, pad);

  if (config.subheadline || config.sourceName) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${subFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.fillText(
      (config.subheadline || config.sourceName || '').slice(0, 52),
      pad,
      pad + titleFs + 6
    );
  }

  // Header right: Animated Trend Pill (e.g., ▲ +245%)
  const trendText = config.trendLabel || (isPositive ? '+185%' : '-42%');
  const trendFs = Math.max(14, Math.round(titleFs * 0.95));
  ctx.font = `900 ${trendFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const arrow = isPositive ? '▲ ' : '▼ ';
  const badgeLabel = `${arrow}${trendText}`;
  const badgeW = ctx.measureText(badgeLabel).width + 24;
  const badgeH = trendFs + 14;
  const badgeX = w - pad - badgeW;
  const badgeY = pad;

  const badgePop = easeOutBack((localTime - 0.5) / 0.35);
  if (badgePop > 0.01) {
    ctx.save();
    ctx.translate(badgeX + badgeW / 2, badgeY + badgeH / 2);
    ctx.scale(badgePop, badgePop);
    ctx.fillStyle = `${chartColor}26`;
    ctx.strokeStyle = chartColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = chartColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 0, 1);
    ctx.restore();
  }

  // Plot area bounds
  const plotX = pad + 12;
  const plotY = pad + titleFs + subFs + 28;
  const plotW = w - pad * 2 - 24;
  const plotH = Math.max(80, h - plotY - pad - 24);

  // Horizontal dashed gridlines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  for (let g = 0; g <= 4; g++) {
    const gy = plotY + (plotH / 4) * g;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const values = points.map((p) => Number(p.value) || 0);
  const maxVal = Math.max(...values, 1) * 1.15;
  const minVal = Math.min(0, ...values);
  const valRange = Math.max(1, maxVal - minVal);
  const drawT = easeOutCubic((localTime - 0.2) / 1.15);

  const labelFs = Math.max(10, Math.round(unit * 0.022));

  if (config.chartStyle === 'bar') {
    const barGap = Math.max(10, plotW * 0.05);
    const barW = (plotW - barGap * (points.length - 1)) / points.length;

    points.forEach((pt, idx) => {
      const barDelay = 0.2 + idx * 0.14;
      const bt = easeOutCubic((localTime - barDelay) / 0.55);
      const norm = (pt.value - minVal) / valRange;
      const bh = Math.max(4, plotH * norm * bt);
      const bx = plotX + idx * (barW + barGap);
      const by = plotY + plotH - bh;

      const isLast = idx === points.length - 1;
      const barGrad = ctx.createLinearGradient(bx, by, bx, plotY + plotH);
      barGrad.addColorStop(0, isLast ? chartColor : `${chartColor}bb`);
      barGrad.addColorStop(1, `${chartColor}22`);

      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, bh, [8, 8, 2, 2]);
      ctx.fill();

      if (isLast) {
        ctx.strokeStyle = chartColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Value above bar
      if (bt > 0.3) {
        ctx.fillStyle = isLast ? '#ffffff' : '#cbd5e1';
        ctx.font = `800 ${labelFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          `${Math.round(pt.value * bt)}${config.chartUnit || ''}`,
          bx + barW / 2,
          by - 6
        );
      }

      // X axis label
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${labelFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(pt.label, bx + barW / 2, plotY + plotH + 8);
    });
  } else {
    // Animated glowing Line Chart
    const coords = points.map((pt, idx) => {
      const px = plotX + (idx / Math.max(1, points.length - 1)) * plotW;
      const py = plotY + plotH - ((pt.value - minVal) / valRange) * plotH;
      return { x: px, y: py, label: pt.label, value: pt.value };
    });

    // Clip horizontally by drawT to reveal the line smoothly left-to-right!
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX - 10, plotY - 24, (plotW + 20) * drawT, plotH + 34);
    ctx.clip();

    // Area fill gradient
    const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
    areaGrad.addColorStop(0, `${chartColor}55`);
    areaGrad.addColorStop(1, `${chartColor}00`);

    ctx.beginPath();
    ctx.moveTo(coords[0].x, plotY + plotH);
    coords.forEach((c) => ctx.lineTo(c.x, c.y));
    ctx.lineTo(coords[coords.length - 1].x, plotY + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Glowing line stroke
    ctx.beginPath();
    coords.forEach((c, idx) => {
      if (idx === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.strokeStyle = chartColor;
    ctx.lineWidth = Math.max(3.5, unit * 0.0065);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = chartColor;
    ctx.shadowBlur = getSafeShadowBlur(14);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Nodes + value tags
    coords.forEach((c, idx) => {
      const isLast = idx === coords.length - 1;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = chartColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, isLast ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isLast) {
        const pulse = 8 + Math.sin(localTime * 7) * 5;
        ctx.strokeStyle = `${chartColor}80`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, pulse + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isLast ? '#ffffff' : '#cbd5e1';
      ctx.font = `800 ${labelFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${c.value}${config.chartUnit || ''}`, c.x, c.y - 10);
    });

    ctx.restore();

    // X-axis labels always visible
    coords.forEach((c) => {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${labelFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.label, c.x, plotY + plotH + 8);
    });
  }

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w - pad - 76,
      h - pad - 44,
      unit,
      accent,
      localTime,
      0.95
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 3: Big Kinetic Counter & Impact Breakdown
 */
function renderBigCounter(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number
) {
  const enterT = easeOutBack(localTime / 0.42);
  const countT = easeOutExpo((localTime - 0.15) / 1.25);
  const target = Number(config.counterTarget) || 100;
  const currentVal = target * countT;
  const formattedVal =
    target % 1 !== 0
      ? currentVal.toFixed(1)
      : Math.round(currentVal).toLocaleString('id-ID');

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 26);

  // Dark impact frame
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = getSafeShadowBlur(32);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.92)';
  ctx.strokeStyle = `${accent}77`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  const pad = Math.round(Math.min(w, h) * 0.075);

  // Top label badge
  const topFs = Math.max(12, Math.round(unit * 0.025));
  ctx.font = `800 ${topFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const tagText = (config.sourceName || 'DATA & FAKTA').toUpperCase();
  const tagW = ctx.measureText(tagText).width + 22;
  ctx.fillStyle = `${accent}24`;
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-tagW / 2, -h / 2 + pad, tagW, topFs + 12, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagText, 0, -h / 2 + pad + (topFs + 12) / 2);

  // Giant Animated Counter Number
  const counterStr = `${config.counterPrefix || ''}${formattedVal}${config.counterSuffix || ''}`;
  const bigFs = Math.max(36, Math.round(Math.min(w * 0.13, h * 0.28)));
  ctx.font = `900 ${bigFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillStyle = accent;
  ctx.shadowColor = `${accent}66`;
  ctx.shadowBlur = getSafeShadowBlur(22);
  ctx.fillText(counterStr, 0, -h * 0.08);
  ctx.shadowBlur = 0;

  // Sweeping underline bar
  const barW = w * 0.45 * countT;
  ctx.fillStyle = accent;
  ctx.fillRect(-barW / 2, h * 0.07, barW, 4);

  // Headline below counter
  const headFs = Math.max(15, Math.round(Math.min(w * 0.04, h * 0.078)));
  ctx.font = `800 ${headFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'top';
  const headLines = wrapLines(ctx, config.headline, w - pad * 2, 2);
  headLines.forEach((line, idx) => {
    ctx.fillText(line, 0, h * 0.12 + idx * (headFs * 1.2));
  });

  // Breakdown pills at bottom
  const pills = (config.counterPoints || []).slice(0, 3);
  if (pills.length > 0) {
    const pillY = h / 2 - pad - 34;
    const gap = 10;
    const pillW = (w - pad * 2 - gap * (pills.length - 1)) / pills.length;
    const pillFs = Math.max(10, Math.round(Math.min(pillW * 0.085, 14)));
    pills.forEach((p, idx) => {
      const pt = easeOutCubic((localTime - (0.5 + idx * 0.18)) / 0.35);
      if (pt <= 0.01) return;
      const px = -w / 2 + pad + idx * (pillW + gap);
      ctx.save();
      ctx.globalAlpha = pt;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px, pillY + (1 - pt) * 10, pillW, 34, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${pillFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.slice(0, 22), px + pillW / 2, pillY + 17 + (1 - pt) * 10);
      ctx.restore();
    });
  }

  if (config.stampText) {
    drawStamp(ctx, config.stampText, w / 2 - 90, -h / 2 + 54, unit, '#f43f5e', localTime, 0.8);
  }

  ctx.restore();
}

/**
 * TEMPLATE 4: Documentary Timeline Milestones OR VS Breakdown Comparison
 */
function renderTimelineOrVs(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  isPortrait: boolean
) {
  const enterT = easeOutCubic(localTime / 0.35);

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 20);

  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = getSafeShadowBlur(26);
  ctx.fillStyle = 'rgba(12, 16, 26, 0.94)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  const pad = Math.round(Math.min(w, h) * 0.068);
  const titleFs = Math.max(15, Math.round(Math.min(w * 0.042, h * 0.075)));

  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(config.headline.slice(0, 42), pad, pad);

  const bodyY = pad + titleFs + 18;
  const bodyH = h - bodyY - pad;
  const bodyW = w - pad * 2;

  if (config.timelineMode === 'vs' || config.timelineMode === 'pros-cons') {
    const isProsCons = config.timelineMode === 'pros-cons';
    const leftTitle = config.vsLeftTitle || (isProsCons ? 'KELEBIHAN (PRO)' : 'CARA LAMA');
    const rightTitle = config.vsRightTitle || (isProsCons ? 'KEKURANGAN (KONTRA)' : 'STRATEGI BARU');
    const leftPts = (
      config.vsLeftPoints && config.vsLeftPoints.length > 0
        ? config.vsLeftPoints
        : isProsCons
        ? ['Eksekusi lebih cepat', 'Retensi penonton tinggi', 'Mudah direplikasi tim']
        : ['Biaya tinggi', 'Sulit diukur']
    ).slice(0, 3);
    const rightPts = (
      config.vsRightPoints && config.vsRightPoints.length > 0
        ? config.vsRightPoints
        : isProsCons
        ? ['Butuh riset di awal', 'Perlu konsistensi rutin', 'Harus uji variasi hook']
        : ['Efisien & cepat', 'Hasil terukur']
    ).slice(0, 3);

    const gap = isPortrait ? 18 : 24;
    const colW = isPortrait ? bodyW : (bodyW - gap) / 2;
    const colH = isPortrait ? (bodyH - gap) / 2 : bodyH;

    const drawSide = (
      sx: number,
      sy: number,
      title: string,
      pts: string[],
      colColor: string,
      iconKind: 'check' | 'cross',
      delay: number
    ) => {
      const t = easeOutCubic((localTime - delay) / 0.4);
      if (t <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = t;
      ctx.translate(sx, sy + (1 - t) * 14);
      ctx.fillStyle = `${colColor}14`;
      ctx.strokeStyle = `${colColor}77`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, colW, colH, 14);
      ctx.fill();
      ctx.stroke();

      const hFs = Math.max(12, Math.round(Math.min(colW * 0.062, colH * 0.135)));
      if (isProsCons) {
        // Header badge icon
        const badgeR = Math.max(9, Math.round(hFs * 0.62));
        ctx.fillStyle = colColor;
        ctx.beginPath();
        ctx.arc(16 + badgeR, 14 + hFs * 0.55, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090b10';
        ctx.font = `900 ${Math.max(10, Math.round(badgeR * 1.25))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(iconKind === 'check' ? '✓' : '✕', 16 + badgeR, 14 + hFs * 0.58);

        ctx.fillStyle = colColor;
        ctx.font = `900 ${hFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(title.toUpperCase().slice(0, 22), 24 + badgeR * 2, 14);
      } else {
        ctx.fillStyle = colColor;
        ctx.font = `900 ${hFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(title.toUpperCase().slice(0, 24), 16, 14);
      }

      const pFs = Math.max(11, Math.round(Math.min(colW * 0.05, colH * 0.112)));
      const rowStep = (colH - hFs - 34) / Math.max(1, pts.length);
      pts.forEach((pt, idx) => {
        const ptT = easeOutBack((localTime - (delay + 0.18 + idx * 0.16)) / 0.32);
        if (ptT <= 0.01) return;
        const py = hFs + 26 + idx * rowStep;
        ctx.save();
        ctx.globalAlpha = clamp01(ptT);

        if (isProsCons) {
          const ir = Math.max(8, Math.round(pFs * 0.64));
          const icx = 16 + ir;
          const icy = py + pFs * 0.58;
          ctx.save();
          ctx.translate(icx, icy);
          ctx.scale(ptT, ptT);
          ctx.fillStyle = `${colColor}26`;
          ctx.strokeStyle = colColor;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, ir, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = colColor;
          ctx.font = `900 ${Math.max(9, Math.round(ir * 1.15))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(iconKind === 'check' ? '✓' : '✕', 0, 0.5);
          ctx.restore();

          ctx.fillStyle = '#f1f5f9';
          ctx.font = `600 ${pFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const textLeft = 24 + ir * 2;
          const lines = wrapLines(ctx, pt, colW - textLeft - 14, 2);
          lines.forEach((l, li) => {
            ctx.fillText(l, textLeft, py + li * (pFs * 1.24));
          });
        } else {
          ctx.fillStyle = '#f1f5f9';
          ctx.font = `600 ${pFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
          const prefix = iconKind === 'check' ? '✓' : '✕';
          const lines = wrapLines(ctx, `${prefix} ${pt}`, colW - 32, 2);
          lines.forEach((l, li) => {
            ctx.fillText(l, 16, py + li * (pFs * 1.25));
          });
        }
        ctx.restore();
      });

      ctx.restore();
    };

    if (isProsCons) {
      drawSide(pad, bodyY, leftTitle, leftPts, '#4ade80', 'check', 0.12);
      drawSide(
        isPortrait ? pad : pad + colW + gap,
        isPortrait ? bodyY + colH + gap : bodyY,
        rightTitle,
        rightPts,
        '#f43f5e',
        'cross',
        0.42
      );
    } else {
      drawSide(pad, bodyY, leftTitle, leftPts, '#f43f5e', 'cross', 0.12);
      drawSide(
        isPortrait ? pad : pad + colW + gap,
        isPortrait ? bodyY + colH + gap : bodyY,
        rightTitle,
        rightPts,
        '#4ade80',
        'check',
        0.45
      );

      // Animated center VS badge
      const vsPop = easeOutBack((localTime - 0.38) / 0.32);
      if (vsPop > 0.01) {
        const vx = isPortrait ? pad + bodyW / 2 : pad + colW + gap / 2;
        const vy = isPortrait ? bodyY + colH + gap / 2 : bodyY + colH / 2;
        ctx.save();
        ctx.translate(vx, vy);
        ctx.scale(vsPop, vsPop);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(18, unit * 0.036), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.font = `900 ${Math.max(12, Math.round(unit * 0.028))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VS', 0, 1);
        ctx.restore();
      }
    }
  } else {
    // Animated Horizontal (or Vertical on 9:16) Milestone Timeline
    const items = (
      config.timelineItems && config.timelineItems.length > 0
        ? config.timelineItems
        : [
            { label: '2021', title: 'Fase Awal', desc: 'Validasi ide & pasar' },
            { label: '2023', title: 'Pertumbuhan', desc: 'Ekspansi cepat' },
            { label: '2026', title: 'Dominasi', desc: 'Skala industri' },
          ]
    ).slice(0, 4);

    const lineProgress = easeOutCubic((localTime - 0.18) / 0.9);

    if (isPortrait) {
      const lineX = pad + 20;
      const stepH = bodyH / items.length;
      const startY = bodyY + 24;
      const endY = bodyY + stepH * (items.length - 1) + 24;

      ctx.strokeStyle = 'rgba(148,163,184,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lineX, startY);
      ctx.lineTo(lineX, endY);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(lineX, startY);
      ctx.lineTo(lineX, startY + (endY - startY) * lineProgress);
      ctx.stroke();

      items.forEach((it, idx) => {
        const nt = easeOutBack((localTime - (0.2 + idx * 0.25)) / 0.35);
        if (nt <= 0.01) return;
        const ny = startY + idx * stepH;

        ctx.save();
        ctx.globalAlpha = clamp01(nt);
        ctx.fillStyle = '#090b10';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(lineX, ny, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const cx = lineX + 24;
        const cw = bodyW - 44;
        const ch = Math.max(54, stepH - 14);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx, ny - 18, cw, ch, 10);
        ctx.fill();
        ctx.stroke();

        const lFs = Math.max(11, Math.round(unit * 0.025));
        ctx.fillStyle = accent;
        ctx.font = `900 ${lFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.fillText(`${it.label} — ${it.title}`.slice(0, 32), cx + 12, ny - 10);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = `500 ${Math.max(10, lFs - 1)}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.fillText(it.desc.slice(0, 44), cx + 12, ny + lFs - 4);
        ctx.restore();
      });
    } else {
      const lineY = bodyY + 34;
      const marginX = Math.round(bodyW * 0.08);
      const startX = pad + marginX;
      const endX = pad + bodyW - marginX;

      // Track line
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(startX, lineY);
      ctx.lineTo(endX, lineY);
      ctx.stroke();

      // Active animated progress line
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.shadowColor = accent;
      ctx.shadowBlur = getSafeShadowBlur(12);
      ctx.beginPath();
      ctx.moveTo(startX, lineY);
      ctx.lineTo(startX + (endX - startX) * lineProgress, lineY);
      ctx.stroke();
      ctx.shadowBlur = 0;

      const cardGap = 14;
      const cardW = (bodyW - cardGap * (items.length - 1)) / items.length;
      const cardYPos = lineY + 26;
      const cardH = Math.max(76, bodyH - (cardYPos - bodyY));

      items.forEach((it, idx) => {
        const nt = easeOutBack((localTime - (0.2 + idx * 0.25)) / 0.36);
        if (nt <= 0.01) return;
        const cx = pad + idx * (cardW + cardGap);
        const nodeX = cx + cardW / 2;

        ctx.save();
        ctx.globalAlpha = clamp01(nt);

        // Node circle
        ctx.fillStyle = '#090b10';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(nodeX, lineY, 9 * nt, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Year/label above node
        const yrFs = Math.max(12, Math.round(unit * 0.026));
        ctx.fillStyle = accent;
        ctx.font = `900 ${yrFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(it.label, nodeX, lineY - 14);

        // Milestone card below node
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.strokeStyle = idx === items.length - 1 ? `${accent}88` : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx, cardYPos + (1 - nt) * 14, cardW, cardH, 12);
        ctx.fill();
        ctx.stroke();

        const tFs = Math.max(12, Math.round(Math.min(cardW * 0.085, 18)));
        const dFs = Math.max(10, Math.round(tFs * 0.78));
        ctx.fillStyle = '#f8fafc';
        ctx.font = `800 ${tFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tLines = wrapLines(ctx, it.title, cardW - 18, 2);
        tLines.forEach((l, li) => {
          ctx.fillText(l, nodeX, cardYPos + 14 + li * (tFs * 1.2));
        });

        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 ${dFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        const dLines = wrapLines(ctx, it.desc, cardW - 18, 2);
        dLines.forEach((l, li) => {
          ctx.fillText(l, nodeX, cardYPos + 18 + tLines.length * (tFs * 1.2) + li * (dFs * 1.25));
        });

        ctx.restore();
      });
    }
  }

  if (config.stampText) {
    drawStamp(ctx, config.stampText, w - pad - 74, pad + 18, unit, '#f43f5e', localTime, 0.9);
  }

  ctx.restore();
}

/**
 * TEMPLATE 5: Photo / Screenshot Paper Cutout with Ken Burns Zoom & Kinetic Ribbon
 */
function renderPhotoCutout(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  duration: number,
  customImage?: HTMLImageElement | null
) {
  const enterT = easeOutBack(localTime / 0.45);
  const tilt = 0.018 - Math.sin(localTime * 0.65) * 0.006;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 32);
  ctx.rotate(tilt);
  ctx.scale(0.92 + 0.08 * enterT, 0.92 + 0.08 * enterT);

  // Thick Polaroid / documentary cutout white paper frame
  const border = Math.max(10, Math.round(unit * 0.02));
  const bottomStrip = Math.max(46, Math.round(h * 0.18));

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = getSafeShadowBlur(32);
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.restore();

  const imgX = -w / 2 + border;
  const imgY = -h / 2 + border;
  const imgW = w - border * 2;
  const imgH = h - border - bottomStrip;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(imgX, imgY, imgW, imgH, 4);
  ctx.clip();

  if (customImage && customImage.complete && customImage.naturalWidth > 0) {
    const zoom = 1 + clamp01(localTime / Math.max(1, duration)) * 0.08;
    const baseRatio = Math.max(imgW / customImage.naturalWidth, imgH / customImage.naturalHeight);
    const dw = customImage.naturalWidth * baseRatio * zoom;
    const dh = customImage.naturalHeight * baseRatio * zoom;
    ctx.drawImage(
      customImage,
      imgX + (imgW - dw) / 2,
      imgY + (imgH - dh) / 2,
      dw,
      dh
    );
  } else {
    // Clean stylized placeholder if user hasn't picked a photo yet
    const phGrad = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
    phGrad.addColorStop(0, '#0f172a');
    phGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = phGrad;
    ctx.fillRect(imgX, imgY, imgW, imgH);

    ctx.fillStyle = accent;
    ctx.font = `900 ${Math.max(16, Math.round(unit * 0.045))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(config.headline.toUpperCase().slice(0, 30), 0, imgY + imgH / 2);
  }
  ctx.restore();

  // Bottom Polaroid kinetic caption with highlighter accent
  const capFs = Math.max(13, Math.round(Math.min(w * 0.034, bottomStrip * 0.36)));
  ctx.font = `900 ${capFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const capText = config.headline.slice(0, 48);
  const capW = Math.min(imgW, ctx.measureText(capText).width + 16);
  const sweepT = easeOutCubic((localTime - 0.35) / 0.45);
  const capCenterY = h / 2 - bottomStrip / 2;

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-capW / 2, capCenterY - capFs * 0.65, capW * sweepT, capFs * 1.3, 4);
  ctx.fill();

  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(capText, 0, capCenterY);

  // Corner masking tape
  ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.save();
  ctx.translate(0, -h / 2 + 2);
  ctx.rotate(-0.04);
  ctx.fillRect(-48, -11, 96, 22);
  ctx.restore();

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w / 2 - 84,
      -h / 2 + 54,
      unit,
      '#ef4444',
      localTime,
      0.75
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 6: Trending Chat Pop-Up (WA / iMessage Bubble with Animated Typing Indicator)
 */
function renderChatBubble(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  duration: number
) {
  const enterT = easeOutBack(localTime / 0.4);
  const messages = (
    config.chatMessages && config.chatMessages.length > 0
      ? config.chatMessages
      : [
          { sender: 'left' as const, text: 'Bro, omzet naik tapi kas malah menipis?', time: '09:41' },
          { sender: 'right' as const, text: 'Cek HPP & potongan promo, biasanya bocor di sana!', time: '09:42' },
          { sender: 'left' as const, text: 'Wah bener banget, baru sadar margin tipis...', time: '09:42' },
        ]
  ).slice(0, 4);

  const contactName = (config.chatContactName || config.headline || 'Founder Chat').slice(0, 28);
  const initials = contactName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] || '')
    .join('')
    .toUpperCase() || 'FC';

  // Constrain chat card to sleek phone/messenger width on landscape
  const cardW = Math.min(w, Math.max(w * 0.72, h * 1.05));
  const cardX = x + (w - cardW) / 2;

  ctx.save();
  ctx.translate(cardX + cardW / 2, y + h / 2 + (1 - enterT) * 28);
  ctx.scale(0.94 + 0.06 * enterT, 0.94 + 0.06 * enterT);

  // Frosted dark messenger glass frame
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = getSafeShadowBlur(32);
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = 'rgba(13, 18, 30, 0.96)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-cardW / 2, -h / 2, cardW, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Clip inside card
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-cardW / 2, -h / 2, cardW, h, 20);
  ctx.clip();

  const headerH = Math.max(44, Math.round(h * 0.16));
  const pad = Math.max(12, Math.round(Math.min(cardW, h) * 0.05));

  // Header bar
  ctx.fillStyle = 'rgba(24, 32, 48, 0.95)';
  ctx.fillRect(-cardW / 2, -h / 2, cardW, headerH);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.fillRect(-cardW / 2, -h / 2 + headerH - 1, cardW, 1);

  // Avatar circle
  const avR = Math.max(13, Math.round(headerH * 0.32));
  const avX = -cardW / 2 + pad + avR;
  const avY = -h / 2 + headerH / 2;
  const avGrad = ctx.createLinearGradient(avX - avR, avY - avR, avX + avR, avY + avR);
  avGrad.addColorStop(0, accent);
  avGrad.addColorStop(1, '#0ea5e9');
  ctx.fillStyle = avGrad;
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090b10';
  ctx.font = `900 ${Math.max(10, Math.round(avR * 0.85))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, avX, avY + 0.5);

  // Online green indicator dot
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#182030';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(avX + avR * 0.72, avY + avR * 0.72, Math.max(3.5, avR * 0.25), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Contact name & status
  const nameFs = Math.max(12, Math.round(headerH * 0.29));
  const statusFs = Math.max(9, Math.round(nameFs * 0.75));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${nameFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillText(contactName, avX + avR + 10, avY + 1);

  const stepInterval = Math.min(0.95, Math.max(0.55, (duration - 0.8) / Math.max(1, messages.length)));
  const isSomeoneTyping = messages.some(
    (m, i) => m.sender === 'left' && localTime >= 0.15 + i * stepInterval && localTime < 0.45 + i * stepInterval
  );
  ctx.textBaseline = 'top';
  ctx.fillStyle = isSomeoneTyping ? '#4ade80' : '#94a3b8';
  ctx.font = `600 ${statusFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillText(
    isSomeoneTyping ? 'sedang mengetik...' : (config.chatStatus || 'Online').slice(0, 26),
    avX + avR + 10,
    avY + 2
  );

  // Messages area
  const msgAreaTop = -h / 2 + headerH + pad * 0.85;
  const msgAreaH = h - headerH - pad * 1.5;
  const msgFs = Math.max(11, Math.round(Math.min(cardW * 0.032, msgAreaH * 0.082)));
  const lineH = msgFs * 1.32;
  const maxBubbleW = (cardW - pad * 2) * 0.78;
  const bubblePadX = Math.max(10, Math.round(msgFs * 0.85));
  const bubblePadY = Math.max(7, Math.round(msgFs * 0.55));
  const bubbleGap = Math.max(8, Math.round(msgAreaH * 0.045));

  let curY = msgAreaTop;

  messages.forEach((msg, idx) => {
    const typingStart = 0.12 + idx * stepInterval;
    const popAt = typingStart + (msg.sender === 'left' ? 0.32 : 0.14);

    // Show bouncing 3-dot typing indicator briefly before incoming message appears
    if (msg.sender === 'left' && localTime >= typingStart && localTime < popAt) {
      const tW = 54;
      const tH = Math.max(26, msgFs * 2);
      const bx = -cardW / 2 + pad;
      ctx.save();
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, curY, tW, tH, 12);
      ctx.fill();
      ctx.stroke();

      for (let d = 0; d < 3; d++) {
        const bounce = Math.sin(localTime * 14 + d * 1.2) * 3;
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(bx + 15 + d * 12, curY + tH / 2 + bounce, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (localTime < popAt) return;

    const bt = easeOutBack((localTime - popAt) / 0.34);
    ctx.font = `600 ${msgFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    const lines = wrapLines(ctx, msg.text, maxBubbleW - bubblePadX * 2, 3);
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 48);
    const timeStr = msg.time || `09:4${idx + 1}`;
    const metaH = Math.max(10, Math.round(msgFs * 0.72));
    const bw = Math.min(maxBubbleW, Math.max(maxLineW + bubblePadX * 2, 92));
    const bh = lines.length * lineH + bubblePadY * 2 + metaH * 0.75;

    const isRight = msg.sender === 'right';
    const bx = isRight ? cardW / 2 - pad - bw : -cardW / 2 + pad;

    if (curY + bh > h / 2 - 4) return;

    ctx.save();
    ctx.globalAlpha = clamp01(bt * 1.25);
    const pivotX = isRight ? bx + bw : bx;
    ctx.translate(pivotX, curY + bh / 2 + (1 - bt) * 12);
    ctx.scale(0.86 + 0.14 * bt, 0.86 + 0.14 * bt);
    ctx.translate(-pivotX, -(curY + bh / 2));

    ctx.fillStyle = isRight ? `${accent}26` : '#1e293b';
    ctx.strokeStyle = isRight ? `${accent}aa` : 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(
      bx,
      curY,
      bw,
      bh,
      isRight ? [14, 14, 4, 14] : [14, 14, 14, 4]
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `600 ${msgFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((line, li) => {
      ctx.fillText(line, bx + bubblePadX, curY + bubblePadY + li * lineH);
    });

    // Timestamp + double checkmark
    const metaFs = Math.max(8, Math.round(msgFs * 0.68));
    ctx.font = `600 ${metaFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = isRight ? accent : '#94a3b8';
    ctx.fillText(isRight ? `${timeStr} ✓✓` : timeStr, bx + bw - bubblePadX * 0.8, curY + bh - 4);

    ctx.restore();
    curY += bh + bubbleGap;
  });

  ctx.restore(); // end clip

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      cardW / 2 - Math.min(cardW * 0.2, 82),
      -h / 2 + Math.min(h * 0.18, 46),
      unit,
      accent,
      localTime,
      0.85
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 7: Trending Social Post / X Quote Card with Verified Badge & Highlighter Sweep
 */
function renderQuoteTweet(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  customImage?: HTMLImageElement | null
) {
  const enterT = easeOutBack(localTime / 0.42);
  const floatTilt = -0.012 + Math.sin(localTime * 0.85) * 0.005;

  const cardH = Math.min(h, Math.max(h * 0.78, w * 0.44));
  const cardY = y + (h - cardH) / 2;

  ctx.save();
  ctx.translate(x + w / 2, cardY + cardH / 2 + (1 - enterT) * 30);
  ctx.rotate(floatTilt);
  ctx.scale(0.92 + 0.08 * enterT, 0.92 + 0.08 * enterT);

  // Dark editorial social card
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = getSafeShadowBlur(34);
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = 'rgba(13, 17, 26, 0.96)';
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -cardH / 2, w, cardH, 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const pad = Math.max(16, Math.round(Math.min(w, cardH) * 0.085));
  const innerX = -w / 2 + pad;
  const innerY = -cardH / 2 + pad;
  const innerW = w - pad * 2;

  // Author row
  const author = (config.socialAuthor || 'Kreator Bisnis').slice(0, 26);
  const handle = (config.socialHandle || '@kreatorbisnis').slice(0, 26);
  const initials = author
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] || '')
    .join('')
    .toUpperCase() || 'KB';

  const avR = Math.max(18, Math.round(Math.min(w, cardH) * 0.085));
  const avX = innerX + avR;
  const avY = innerY + avR;

  if (customImage && customImage.complete && customImage.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.clip();
    const r = Math.max((avR * 2) / customImage.naturalWidth, (avR * 2) / customImage.naturalHeight);
    const dw = customImage.naturalWidth * r;
    const dh = customImage.naturalHeight * r;
    ctx.drawImage(customImage, avX - dw / 2, avY - dh / 2, dw, dh);
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(avX - avR, avY - avR, avX + avR, avY + avR);
    g.addColorStop(0, accent);
    g.addColorStop(1, '#6366f1');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090b10';
    ctx.font = `900 ${Math.max(12, Math.round(avR * 0.8))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, avX, avY + 1);
  }

  // Name + Verified Blue Checkmark
  const nameFs = Math.max(14, Math.round(avR * 0.72));
  const handleFs = Math.max(11, Math.round(nameFs * 0.76));
  const textX = avX + avR + 12;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${nameFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillText(author, textX, avY + 1);

  const nameW = ctx.measureText(author).width;
  const badgeR = Math.max(7, Math.round(nameFs * 0.42));
  const badgeX = textX + nameW + badgeR + 6;
  const badgeY = avY - nameFs * 0.42;

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, badgeR * 0.24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(badgeX - badgeR * 0.42, badgeY + 0.5);
  ctx.lineTo(badgeX - badgeR * 0.1, badgeY + badgeR * 0.36);
  ctx.lineTo(badgeX + badgeR * 0.45, badgeY - badgeR * 0.32);
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 ${handleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillText(handle, textX, avY + 3);

  // Subtle X emblem top-right
  ctx.fillStyle = 'rgba(248, 250, 252, 0.28)';
  ctx.font = `900 ${Math.max(16, Math.round(avR * 0.95))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('𝕏', w / 2 - pad, avY);

  // Quote body with animated highlighter sweep on highlightPhrase
  const quoteTop = avY + avR + Math.max(14, Math.round(cardH * 0.07));
  const footerH = Math.max(32, Math.round(cardH * 0.16));
  const quoteMaxH = cardH / 2 - pad - footerH - quoteTop;
  const quoteFs = Math.max(14, Math.round(Math.min(w * 0.038, quoteMaxH * 0.22)));
  const quoteLineH = quoteFs * 1.4;

  ctx.font = `700 ${quoteFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const quoteLines = wrapLines(ctx, config.headline, innerW, 4);
  const hlPhrase = (config.highlightPhrase || '').trim().toLowerCase();
  const sweepT = easeOutCubic((localTime - 0.45) / 0.55);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  quoteLines.forEach((line, idx) => {
    const ly = quoteTop + idx * quoteLineH;
    const lowerLine = line.toLowerCase();
    const matchIdx = hlPhrase ? lowerLine.indexOf(hlPhrase) : -1;

    if (matchIdx >= 0 && sweepT > 0.01) {
      const beforeText = line.slice(0, matchIdx);
      const matchedText = line.slice(matchIdx, matchIdx + hlPhrase.length);
      const startOffset = ctx.measureText(beforeText).width;
      const matchW = ctx.measureText(matchedText).width + 8;

      ctx.save();
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.roundRect(innerX + startOffset - 4, ly - 2, matchW * sweepT, quoteFs * 1.24, 4);
      ctx.fill();
      ctx.restore();

      // Draw split segments so highlighted text is crisp dark ink
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(beforeText, innerX, ly);
      ctx.fillStyle = sweepT > 0.35 ? '#09090b' : '#f8fafc';
      ctx.fillText(matchedText, innerX + startOffset, ly);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(line.slice(matchIdx + hlPhrase.length), innerX + startOffset + ctx.measureText(matchedText).width, ly);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(line, innerX, ly);
    }
  });

  // Footer divider + animated engagement metrics
  const footY = cardH / 2 - pad - footerH * 0.6;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.fillRect(innerX, footY - footerH * 0.45, innerW, 1);

  const metrics = [
    { icon: '💬', val: config.socialReplies || '892', color: '#94a3b8' },
    { icon: '🔁', val: config.socialReposts || '4,2K', color: '#4ade80' },
    { icon: '❤️', val: config.socialLikes || '24,8K', color: '#fb7185' },
  ];
  const mFs = Math.max(11, Math.round(Math.min(w * 0.026, footerH * 0.44)));
  const mGap = Math.min(innerW * 0.28, 120);

  metrics.forEach((m, idx) => {
    const mt = easeOutBack((localTime - (0.55 + idx * 0.15)) / 0.32);
    if (mt <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp01(mt);
    const mx = innerX + idx * mGap;
    ctx.translate(mx, footY);
    ctx.scale(0.85 + 0.15 * mt, 0.85 + 0.15 * mt);
    ctx.font = `700 ${mFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = m.color;
    ctx.fillText(`${m.icon} ${m.val}`, 0, 0);
    ctx.restore();
  });

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w / 2 - Math.min(w * 0.18, 92),
      cardH / 2 - Math.min(cardH * 0.2, 42),
      unit,
      accent,
      localTime,
      0.9
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 8: Trending Google Search Typing Animation + Autocomplete & Instant Answer
 */
function renderSearchBar(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number
) {
  const enterT = easeOutBack(localTime / 0.38);
  const query = (config.headline || 'kenapa bisnis baru gagal di tahun pertama?').trim();
  const suggestions = (
    config.searchSuggestions && config.searchSuggestions.length > 0
      ? config.searchSuggestions
      : [query, 'cara hitung margin bersih bisnis', 'strategi retensi pelanggan 2026']
  ).slice(0, 3);

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 24);
  ctx.scale(0.94 + 0.06 * enterT, 0.94 + 0.06 * enterT);

  const barW = w * 0.94;
  const barH = Math.max(42, Math.round(Math.min(h * 0.19, 64)));
  const startTop = -h * 0.4;

  // Stylized Search Brand Dots above bar
  const dotColors = ['#38bdf8', '#f43f5e', '#facc15', '#4ade80'];
  const dotY = startTop - Math.max(16, barH * 0.38);
  dotColors.forEach((dc, i) => {
    const dt = easeOutBack((localTime - i * 0.06) / 0.25);
    ctx.save();
    ctx.fillStyle = dc;
    ctx.beginPath();
    ctx.arc(-27 + i * 18, dotY, 4.5 * dt, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Crisp White Search Bar Pill with Soft Glow
  ctx.save();
  ctx.shadowColor = `${accent}55`;
  ctx.shadowBlur = getSafeShadowBlur(28);
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(-barW / 2, startTop, barW, barH, barH / 2);
  ctx.fill();
  ctx.restore();

  // Magnifying glass icon on left
  const iconCx = -barW / 2 + barH * 0.5;
  const iconCy = startTop + barH / 2;
  const iconR = Math.max(6, barH * 0.16);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(2, barH * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(iconCx - 2, iconCy - 2, iconR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(iconCx + iconR * 0.65 - 2, iconCy + iconR * 0.65 - 2);
  ctx.lineTo(iconCx + iconR * 1.4 - 2, iconCy + iconR * 1.4 - 2);
  ctx.stroke();

  // Typewriter text reveal
  const typeProgress = clamp01((localTime - 0.18) / 1.15);
  const charCount = Math.floor(query.length * typeProgress);
  const typedText = query.slice(0, charCount);

  const qFs = Math.max(12, Math.round(Math.min(barH * 0.34, barW * 0.032)));
  const textStartX = -barW / 2 + barH * 0.92;
  const maxTextW = barW - barH * 2.15;

  ctx.save();
  ctx.beginPath();
  ctx.rect(textStartX, startTop, maxTextW, barH);
  ctx.clip();

  ctx.font = `700 ${qFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const measuredW = ctx.measureText(typedText).width;
  const scrollOffset = measuredW > maxTextW - 10 ? measuredW - (maxTextW - 10) : 0;
  ctx.fillText(typedText, textStartX - scrollOffset, iconCy + 1);

  // Blinking typing caret
  const showCaret = Math.floor(localTime * 4) % 2 === 0 || typeProgress < 1;
  if (showCaret) {
    const caretX = textStartX + measuredW - scrollOffset + 2;
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(caretX, iconCy - qFs * 0.55, 2.2, qFs * 1.1);
  }
  ctx.restore();

  // Right Accent Search Button with Pulse Ripple when typing finishes
  const btnR = barH * 0.36;
  const btnX = barW / 2 - barH * 0.5;
  const btnY = iconCy;
  const clickPulse = localTime > 1.32 ? clamp01((localTime - 1.32) / 0.35) : 0;

  if (clickPulse > 0 && clickPulse < 1) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 1 - clickPulse;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(btnX, btnY, btnR + clickPulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(btnX, btnY, btnR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#09090b';
  ctx.font = `900 ${Math.max(10, Math.round(btnR * 0.95))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('→', btnX, btnY + 0.5);

  // Staggered Autocomplete Dropdown
  const dropT = easeOutCubic((localTime - 0.92) / 0.38);
  const dropTop = startTop + barH + 10;
  const rowH = Math.max(30, Math.round(Math.min(h * 0.13, 42)));
  const dropH = suggestions.length * rowH + 10;

  if (dropT > 0.01) {
    ctx.save();
    ctx.globalAlpha = dropT;
    ctx.translate(0, (1 - dropT) * -10);
    ctx.fillStyle = 'rgba(15, 21, 34, 0.96)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, dropTop, barW, dropH, 14);
    ctx.fill();
    ctx.stroke();

    const sFs = Math.max(11, Math.round(Math.min(rowH * 0.36, barW * 0.026)));
    suggestions.forEach((sug, idx) => {
      const rt = easeOutCubic((localTime - (1.0 + idx * 0.12)) / 0.28);
      if (rt <= 0.01) return;
      const ry = dropTop + 5 + idx * rowH;
      const isTop = idx === 0;

      ctx.save();
      ctx.globalAlpha = rt * dropT;
      if (isTop) {
        ctx.fillStyle = `${accent}24`;
        ctx.beginPath();
        ctx.roundRect(-barW / 2 + 6, ry + 2, barW - 12, rowH - 4, 8);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillRect(-barW / 2 + 6, ry + 6, 3.5, rowH - 12);
      }

      ctx.fillStyle = isTop ? '#ffffff' : '#cbd5e1';
      ctx.font = `${isTop ? '700' : '500'} ${sFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🔍  ${sug.slice(0, 56)}`, -barW / 2 + 18, ry + rowH / 2);
      ctx.restore();
    });
    ctx.restore();
  }

  // Optional Instant Insight Answer Card below dropdown
  const answerText = (config.subheadline || '').trim();
  const ansT = easeOutCubic((localTime - 1.55) / 0.38);
  if (answerText && ansT > 0.01) {
    const ansY = dropTop + dropH + 10;
    const availH = h / 2 - ansY;
    if (availH >= 38) {
      ctx.save();
      ctx.globalAlpha = ansT;
      ctx.translate(0, (1 - ansT) * 14);
      ctx.fillStyle = 'rgba(17, 24, 39, 0.94)';
      ctx.strokeStyle = `${accent}66`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-barW / 2, ansY, barW, availH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.fillRect(-barW / 2, ansY + 8, 4, availH - 16);

      const aFs = Math.max(11, Math.round(Math.min(availH * 0.26, barW * 0.025)));
      ctx.font = `600 ${aFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const aLines = wrapLines(ctx, answerText, barW - 30, 2);
      const startAY = ansY + Math.max(8, (availH - aLines.length * aFs * 1.32) / 2);
      aLines.forEach((l, li) => {
        ctx.fillText(l, -barW / 2 + 16, startAY + li * aFs * 1.32);
      });
      ctx.restore();
    }
  }

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      barW / 2 - 74,
      startTop - 8,
      unit,
      accent,
      localTime,
      1.35
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 9: Kinetic Checklist / Mistakes Breakdown with Animated Checkmarks & Progress Bar
 */
function renderChecklistSteps(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  duration: number
) {
  const enterT = easeOutCubic(localTime / 0.35);
  const isWarning = config.checklistMode === 'warning';
  const badgeColor = isWarning ? '#f43f5e' : accent;
  const items = (
    config.checklistItems && config.checklistItems.length > 0
      ? config.checklistItems
      : [
          'Margin bersih minimal 20% setelah biaya',
          'Dana darurat operasional aman 6 bulan',
          'Repeat order pelanggan di atas 40%',
        ]
  ).slice(0, 4);

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 20);

  // Dark editorial card
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = getSafeShadowBlur(30);
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = 'rgba(11, 15, 25, 0.95)';
  ctx.strokeStyle = `${badgeColor}55`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const pad = Math.max(14, Math.round(Math.min(w, h) * 0.068));
  const titleFs = Math.max(15, Math.round(Math.min(w * 0.04, h * 0.074)));
  const subFs = Math.max(10, Math.round(titleFs * 0.6));

  // Header title
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText((config.headline || 'Checklist Utama').slice(0, 38), pad, pad);

  // Dynamic counter pill on right (e.g. 3/4)
  const stepGap = Math.min(0.65, Math.max(0.38, (duration - 0.9) / Math.max(1, items.length)));
  let revealedCount = 0;
  items.forEach((_, idx) => {
    if (localTime >= 0.25 + idx * stepGap) revealedCount++;
  });

  const counterText = `${revealedCount}/${items.length}`;
  ctx.font = `800 ${Math.max(11, Math.round(titleFs * 0.72))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const cW = ctx.measureText(counterText).width + 18;
  const cH = titleFs + 6;
  ctx.fillStyle = `${badgeColor}24`;
  ctx.strokeStyle = `${badgeColor}88`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(w - pad - cW, pad - 2, cW, cH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = badgeColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(counterText, w - pad - cW / 2, pad - 2 + cH / 2);

  let cursorY = pad + titleFs + 6;
  if (config.subheadline) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 ${subFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(config.subheadline.slice(0, 56), pad, cursorY);
    cursorY += subFs + 10;
  } else {
    cursorY += 6;
  }

  // Animated progress bar across top
  const barW = w - pad * 2;
  const targetProg = items.length > 0 ? revealedCount / items.length : 1;
  const smoothProg = clamp01(
    easeOutCubic((localTime - 0.15) / Math.max(0.6, items.length * stepGap + 0.2))
  );
  const fillProg = Math.min(1, Math.max(smoothProg, targetProg * 0.85));

  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.beginPath();
  ctx.roundRect(pad, cursorY, barW, 5, 3);
  ctx.fill();

  ctx.fillStyle = badgeColor;
  ctx.beginPath();
  ctx.roundRect(pad, cursorY, barW * fillProg, 5, 3);
  ctx.fill();

  // Checklist rows
  const listTop = cursorY + 16;
  const listAvailH = Math.max(70, h - listTop - pad);
  const rowGap = Math.max(8, Math.round(listAvailH * 0.055));
  const rowH = (listAvailH - rowGap * (items.length - 1)) / items.length;
  const itemFs = Math.max(11, Math.round(Math.min(w * 0.029, rowH * 0.34)));

  items.forEach((itemText, idx) => {
    const startAt = 0.22 + idx * stepGap;
    const rt = easeOutCubic((localTime - startAt) / 0.34);
    if (rt <= 0.01) return;

    const ry = listTop + idx * (rowH + rowGap);
    const isLatest = idx === revealedCount - 1;
    const checkT = easeOutBack((localTime - (startAt + 0.16)) / 0.3);

    ctx.save();
    ctx.globalAlpha = rt;
    ctx.translate((1 - rt) * -22, 0);

    // Row card
    ctx.fillStyle = isLatest ? `${badgeColor}1a` : 'rgba(255, 255, 255, 0.045)';
    ctx.strokeStyle = isLatest ? `${badgeColor}99` : 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = isLatest ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(pad, ry, barW, rowH, 11);
    ctx.fill();
    ctx.stroke();

    // Animated Check / Warning Icon Box
    const boxSize = Math.max(20, Math.min(rowH * 0.56, 30));
    const boxX = pad + 12;
    const boxY = ry + (rowH - boxSize) / 2;

    ctx.save();
    ctx.translate(boxX + boxSize / 2, boxY + boxSize / 2);
    const boxScale = checkT > 0.01 ? 0.7 + 0.3 * checkT : 0.7;
    ctx.scale(boxScale, boxScale);
    ctx.fillStyle = checkT > 0.1 ? badgeColor : 'rgba(148, 163, 184, 0.2)';
    ctx.beginPath();
    ctx.roundRect(-boxSize / 2, -boxSize / 2, boxSize, boxSize, 7);
    ctx.fill();

    if (checkT > 0.15) {
      ctx.strokeStyle = isWarning ? '#ffffff' : '#090b10';
      ctx.lineWidth = Math.max(2.2, boxSize * 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (isWarning) {
        const d = boxSize * 0.22;
        ctx.moveTo(-d, -d);
        ctx.lineTo(d, d);
        ctx.moveTo(d, -d);
        ctx.lineTo(-d, d);
      } else {
        ctx.moveTo(-boxSize * 0.24, 0);
        ctx.lineTo(-boxSize * 0.04, boxSize * 0.2);
        ctx.lineTo(boxSize * 0.26, -boxSize * 0.18);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Row Text
    ctx.fillStyle = isLatest ? '#ffffff' : '#e2e8f0';
    ctx.font = `${isLatest ? '700' : '600'} ${itemFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textMaxW = barW - boxSize - 34;
    const rowLines = wrapLines(ctx, itemText, textMaxW, 2);
    if (rowLines.length === 1) {
      ctx.fillText(rowLines[0], boxX + boxSize + 12, ry + rowH / 2);
    } else {
      const lh = itemFs * 1.18;
      const topY = ry + rowH / 2 - lh / 2;
      rowLines.forEach((l, li) => {
        ctx.fillText(l, boxX + boxSize + 12, topY + li * lh);
      });
    }

    ctx.restore();
  });

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w - pad - 74,
      h - pad - 24,
      unit,
      badgeColor,
      localTime,
      0.95
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 10: Mockup Dashboard Analitik UI (SaaS browser chrome + Hero KPI + Live Sparkline + KPI Row)
 */
function renderDashboardMockup(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number
) {
  const enterT = easeOutBack(localTime / 0.42);
  const isPositive = config.isPositiveTrend !== false;
  const trendColor = isPositive ? '#4ade80' : '#f43f5e';
  const points =
    config.dataPoints && config.dataPoints.length >= 2
      ? config.dataPoints
      : [
          { label: 'W1', value: 40 },
          { label: 'W2', value: 58 },
          { label: 'W3', value: 74 },
          { label: 'W4', value: 110 },
          { label: 'W5', value: 148 },
        ];
  const kpis = (
    config.dashboardKpis && config.dashboardKpis.length > 0
      ? config.dashboardKpis
      : [
          { label: 'Conversion', value: '6.8%' },
          { label: 'Retention', value: '54%' },
          { label: 'Net Margin', value: '27.5%' },
        ]
  ).slice(0, 3);

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 26);
  ctx.scale(0.94 + 0.06 * enterT, 0.94 + 0.06 * enterT);

  // Outer SaaS dark glass window
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = getSafeShadowBlur(30);
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = 'rgba(10, 15, 28, 0.96)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Clip window contents
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 18);
  ctx.clip();

  const chromeH = Math.max(30, Math.round(h * 0.11));
  const pad = Math.max(12, Math.round(Math.min(w, h) * 0.055));

  // Browser / App Chrome Header
  ctx.fillStyle = 'rgba(19, 27, 45, 0.98)';
  ctx.fillRect(-w / 2, -h / 2, w, chromeH);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.fillRect(-w / 2, -h / 2 + chromeH - 1, w, 1);

  // Traffic light dots
  const dotR = Math.max(3.5, Math.min(5.5, chromeH * 0.14));
  const dotColors = ['#ef4444', '#f59e0b', '#22c55e'];
  dotColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(-w / 2 + pad + i * (dotR * 3.1), -h / 2 + chromeH / 2, dotR, 0, Math.PI * 2);
    ctx.fill();
  });

  // Domain pill in center of header
  const domainText = (config.dashboardDomain || 'app.analytics.io/revenue').slice(0, 34);
  const domFs = Math.max(9, Math.round(chromeH * 0.34));
  ctx.font = `600 ${domFs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const domW = Math.min(w * 0.48, ctx.measureText(domainText).width + 24);
  const domH = Math.max(18, chromeH * 0.62);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-domW / 2, -h / 2 + (chromeH - domH) / 2, domW, domH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(domainText, 0, -h / 2 + chromeH / 2 + 0.5);

  // Live indicator on right of header
  const pulseAlpha = 0.55 + 0.45 * Math.sin(localTime * 6);
  ctx.fillStyle = `rgba(74, 222, 128, ${pulseAlpha})`;
  ctx.beginPath();
  ctx.arc(w / 2 - pad - 4, -h / 2 + chromeH / 2, dotR * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Hero Metric Row
  const contentTop = -h / 2 + chromeH + pad * 0.85;
  const innerX = -w / 2 + pad;
  const innerW = w - pad * 2;

  const labelFs = Math.max(10, Math.round(Math.min(w * 0.028, h * 0.044)));
  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 ${labelFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    (config.dashboardMetricLabel || config.headline || 'Net Revenue Bulanan').slice(0, 38),
    innerX,
    contentTop
  );

  const metricFs = Math.max(20, Math.round(Math.min(w * 0.072, h * 0.13)));
  const metricY = contentTop + labelFs + 5;
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${metricFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const metricText = (config.dashboardMetricValue || 'Rp 1,42M').slice(0, 18);
  ctx.fillText(metricText, innerX, metricY);

  // Delta badge next to metric
  const deltaText = `${isPositive ? '▲' : '▼'} ${(config.dashboardDelta || '+38.4%').replace(/^[▲▼]\s*/, '')}`;
  const deltaFs = Math.max(10, Math.round(metricFs * 0.42));
  ctx.font = `800 ${deltaFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const deltaW = ctx.measureText(deltaText).width + 16;
  const deltaH = deltaFs + 10;
  const deltaPop = easeOutBack((localTime - 0.32) / 0.32);
  if (deltaPop > 0.01) {
    const dx = w / 2 - pad - deltaW;
    const dy = metricY + Math.max(0, (metricFs - deltaH) * 0.45);
    ctx.save();
    ctx.translate(dx + deltaW / 2, dy + deltaH / 2);
    ctx.scale(deltaPop, deltaPop);
    ctx.fillStyle = `${trendColor}24`;
    ctx.strokeStyle = `${trendColor}aa`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-deltaW / 2, -deltaH / 2, deltaW, deltaH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = trendColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(deltaText, 0, 0.5);
    ctx.restore();
  }

  // Bottom KPI row dimensions
  const kpiRowH = Math.max(44, Math.round(h * 0.2));
  const kpiRowY = h / 2 - pad - kpiRowH;

  // Sparkline / Area Chart Panel between metric and KPI cards
  const chartY = metricY + metricFs + Math.max(10, pad * 0.65);
  const chartH = Math.max(54, kpiRowY - chartY - Math.max(10, pad * 0.65));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(innerX, chartY, innerW, chartH, 12);
  ctx.fill();
  ctx.stroke();

  // Horizontal subtle gridlines inside sparkline box
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
  ctx.lineWidth = 1;
  for (let g = 1; g <= 3; g++) {
    const gy = chartY + (chartH / 4) * g;
    ctx.beginPath();
    ctx.moveTo(innerX + 10, gy);
    ctx.lineTo(innerX + innerW - 10, gy);
    ctx.stroke();
  }

  // Compute chart points
  const chartPadX = 16;
  const chartPadY = 14;
  const plotX = innerX + chartPadX;
  const plotY = chartY + chartPadY;
  const plotW = Math.max(40, innerW - chartPadX * 2);
  const plotH = Math.max(24, chartH - chartPadY * 2);

  const vals = points.map((p) => Number(p.value) || 0);
  const minV = Math.min(...vals) * 0.85;
  const maxV = Math.max(...vals, 1) * 1.1;
  const rng = Math.max(1, maxV - minV);
  const revealT = easeOutCubic((localTime - 0.18) / 1.05);

  const coords = points.map((pt, idx) => ({
    x: plotX + (idx / Math.max(1, points.length - 1)) * plotW,
    y: plotY + plotH - ((pt.value - minV) / rng) * plotH,
  }));

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX - 4, chartY, (plotW + 8) * revealT, chartH);
  ctx.clip();

  const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
  areaGrad.addColorStop(0, `${accent}52`);
  areaGrad.addColorStop(1, `${accent}00`);

  ctx.beginPath();
  ctx.moveTo(coords[0].x, plotY + plotH);
  coords.forEach((c) => ctx.lineTo(c.x, c.y));
  ctx.lineTo(coords[coords.length - 1].x, plotY + plotH);
  ctx.closePath();
  ctx.fillStyle = areaGrad;
  ctx.fill();

  ctx.beginPath();
  coords.forEach((c, i) => {
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2.5, unit * 0.0055);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = accent;
  ctx.shadowBlur = getSafeShadowBlur(12);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Pulsing live dot on last node
  const lastC = coords[coords.length - 1];
  ctx.fillStyle = '#090b10';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(lastC.x, lastC.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Bottom 3 KPI mini-cards
  const kpiGap = Math.max(8, Math.round(innerW * 0.025));
  const kpiW = (innerW - kpiGap * (kpis.length - 1)) / kpis.length;
  const kpiLblFs = Math.max(9, Math.round(Math.min(kpiW * 0.095, kpiRowH * 0.24)));
  const kpiValFs = Math.max(12, Math.round(Math.min(kpiW * 0.16, kpiRowH * 0.42)));

  kpis.forEach((kpi, idx) => {
    const kt = easeOutCubic((localTime - (0.35 + idx * 0.14)) / 0.35);
    if (kt <= 0.01) return;
    const kx = innerX + idx * (kpiW + kpiGap);
    ctx.save();
    ctx.globalAlpha = kt;
    ctx.translate(0, (1 - kt) * 10);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.strokeStyle = idx === kpis.length - 1 ? `${accent}66` : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(kx, kpiRowY, kpiW, kpiRowH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${kpiLblFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.fillText(kpi.label.slice(0, 18), kx + 10, kpiRowY + Math.max(6, kpiRowH * 0.14));

    ctx.fillStyle = idx === kpis.length - 1 ? accent : '#f8fafc';
    ctx.font = `800 ${kpiValFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.fillText(
      kpi.value.slice(0, 14),
      kx + 10,
      kpiRowY + Math.max(6, kpiRowH * 0.14) + kpiLblFs + 4
    );
    ctx.restore();
  });

  ctx.restore(); // end clip

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w / 2 - Math.min(w * 0.16, 74),
      -h / 2 + chromeH + 34,
      unit,
      accent,
      localTime,
      0.85
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 11: Tipografi Kinetik / Kutipan Editorial dengan Sapuan Stabilo Dinamis
 */
function renderKineticQuote(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  isOverlay: boolean
) {
  const enterT = easeOutCubic(localTime / 0.36);

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + (1 - enterT) * 22);
  ctx.scale(0.95 + 0.05 * enterT, 0.95 + 0.05 * enterT);

  const pad = Math.max(16, Math.round(Math.min(w, h) * 0.085));

  // Lightweight frosted dark editorial container so typography pops cleanly over any footage
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = getSafeShadowBlur(26);
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = isOverlay ? 'rgba(9, 12, 20, 0.84)' : 'rgba(13, 18, 30, 0.92)';
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Animated vertical accent spine on the left
  const spineH = (h - pad * 2) * easeOutCubic((localTime - 0.05) / 0.45);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-w / 2 + pad * 0.65, -h / 2 + pad, 5, Math.max(8, spineH), 3);
  ctx.fill();

  const textX = -w / 2 + pad * 0.65 + 22;
  const textMaxW = w - pad * 1.65 - 22;

  // Kicker label pill
  const kicker = (config.sourceName || 'INSIGHT UTAMA').toUpperCase().slice(0, 28);
  const kickFs = Math.max(10, Math.round(Math.min(w * 0.026, h * 0.048)));
  ctx.font = `800 ${kickFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const kickW = ctx.measureText(kicker).width + 18;
  const kickH = kickFs + 10;
  const kickY = -h / 2 + pad;

  ctx.fillStyle = `${accent}24`;
  ctx.beginPath();
  ctx.roundRect(textX, kickY, kickW, kickH, 6);
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(kicker, textX + 9, kickY + kickH / 2 + 0.5);

  // Main Kinetic Quote Typography with animated glowing highlighter block sweep
  const quoteText = (config.headline || 'Sistem yang rapi mengalahkan kerja keras tanpa arah.').trim();
  const quoteFs = Math.max(18, Math.round(Math.min(w * 0.056, h * 0.115)));
  const quoteLineH = quoteFs * 1.32;
  ctx.font = `900 ${quoteFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const lines = wrapLines(ctx, quoteText, textMaxW, 4);

  const highlightPhrase = (config.highlightPhrase || '').trim().toLowerCase();
  const quoteStartY = kickY + kickH + Math.max(14, h * 0.065);

  lines.forEach((line, idx) => {
    const lineT = easeOutCubic((localTime - (0.1 + idx * 0.12)) / 0.32);
    if (lineT <= 0.01) return;
    const ly = quoteStartY + idx * quoteLineH;

    ctx.save();
    ctx.globalAlpha = lineT;
    ctx.translate(0, (1 - lineT) * 14);

    // Check if highlightPhrase (or a meaningful word from it) appears in this line
    let hlStartIdx = -1;
    let hlLen = 0;
    const lowerLine = line.toLowerCase();
    if (highlightPhrase) {
      const exactPos = lowerLine.indexOf(highlightPhrase);
      if (exactPos >= 0) {
        hlStartIdx = exactPos;
        hlLen = highlightPhrase.length;
      } else {
        // Match contiguous words from highlightPhrase that exist on this line
        const hlWords = highlightPhrase.split(/\s+/).filter((w) => w.length >= 3);
        for (const hw of hlWords) {
          const pos = lowerLine.indexOf(hw);
          if (pos >= 0) {
            hlStartIdx = pos;
            hlLen = hw.length;
            break;
          }
        }
      }
    }

    const sweepT = easeOutCubic((localTime - (0.36 + idx * 0.18)) / 0.38);

    if (hlStartIdx >= 0 && hlLen > 0) {
      const beforeStr = line.slice(0, hlStartIdx);
      const matchStr = line.slice(hlStartIdx, hlStartIdx + hlLen);
      const afterStr = line.slice(hlStartIdx + hlLen);

      const beforeW = ctx.measureText(beforeStr).width;
      const matchW = ctx.measureText(matchStr).width;

      // Animated marker block behind highlighted phrase
      if (sweepT > 0.01) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.roundRect(
          textX + beforeW - 5,
          ly - 3,
          (matchW + 10) * sweepT,
          quoteFs * 1.18,
          6
        );
        ctx.fill();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8fafc';
      if (beforeStr) ctx.fillText(beforeStr, textX, ly);
      ctx.fillStyle = sweepT > 0.35 ? '#090b10' : accent;
      ctx.fillText(matchStr, textX + beforeW, ly);
      ctx.fillStyle = '#f8fafc';
      if (afterStr) ctx.fillText(afterStr, textX + beforeW + matchW, ly);
    } else {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(line, textX, ly);
    }

    ctx.restore();
  });

  // Optional subheadline footer note
  if (config.subheadline) {
    const subT = easeOutCubic((localTime - 0.55) / 0.35);
    if (subT > 0.01) {
      const subFs = Math.max(11, Math.round(quoteFs * 0.48));
      const subY = Math.min(h / 2 - pad - subFs, quoteStartY + lines.length * quoteLineH + 12);
      ctx.save();
      ctx.globalAlpha = subT;
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${subFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(config.subheadline.slice(0, 68), textX, subY);
      ctx.restore();
    }
  }

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w / 2 - Math.min(w * 0.18, 86),
      -h / 2 + Math.min(h * 0.2, 46),
      unit,
      accent,
      localTime,
      0.8
    );
  }

  ctx.restore();
}

/**
 * Shared helper: draw a line of text with animated marker highlight sweep
 */
function drawHighlightedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  fontSize: number,
  highlightPhrase: string,
  accent: string,
  sweepT: number,
  baseTextColor = '#f8fafc',
  highlightedTextColor = '#090b10'
) {
  let hlStartIdx = -1;
  let hlLen = 0;
  const lowerLine = line.toLowerCase();
  const normalizedPhrase = highlightPhrase.trim().toLowerCase();

  if (normalizedPhrase) {
    const exactPos = lowerLine.indexOf(normalizedPhrase);
    if (exactPos >= 0) {
      hlStartIdx = exactPos;
      hlLen = normalizedPhrase.length;
    } else {
      const hlWords = normalizedPhrase.split(/\s+/).filter((w) => w.length >= 3);
      for (const hw of hlWords) {
        const pos = lowerLine.indexOf(hw);
        if (pos >= 0) {
          hlStartIdx = pos;
          hlLen = hw.length;
          break;
        }
      }
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (hlStartIdx >= 0 && hlLen > 0) {
    const beforeStr = line.slice(0, hlStartIdx);
    const matchStr = line.slice(hlStartIdx, hlStartIdx + hlLen);
    const afterStr = line.slice(hlStartIdx + hlLen);

    const beforeW = ctx.measureText(beforeStr).width;
    const matchW = ctx.measureText(matchStr).width;

    if (sweepT > 0.01) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(x + beforeW - 4, y - 2, (matchW + 8) * sweepT, fontSize * 1.18, 5);
      ctx.fill();
    }

    ctx.fillStyle = baseTextColor;
    if (beforeStr) ctx.fillText(beforeStr, x, y);
    ctx.fillStyle = sweepT > 0.35 ? highlightedTextColor : accent;
    ctx.fillText(matchStr, x + beforeW, y);
    ctx.fillStyle = baseTextColor;
    if (afterStr) ctx.fillText(afterStr, x + beforeW + matchW, y);
  } else {
    ctx.fillStyle = baseTextColor;
    ctx.fillText(line, x, y);
  }
}

/**
 * TEMPLATE 12: Notification Pop-Up (iOS / macOS Glass Banner)
 */
function renderNotificationPop(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  _unit: number,
  accent: string,
  localTime: number,
  duration: number,
  isOverlay: boolean
) {
  const enterT = easeOutBack(localTime / 0.38);
  const bannerW = w;
  const maxBannerH = Math.min(h, Math.max(112, bannerW * 0.34));
  const bannerH = isOverlay ? Math.min(h, Math.max(96, bannerW * 0.3)) : maxBannerH;
  const bx = x;
  const by = isOverlay ? y : y + (h - bannerH) * 0.38;

  ctx.save();
  ctx.translate(bx + bannerW / 2, by + bannerH / 2 - (1 - enterT) * 44);
  ctx.scale(0.92 + 0.08 * clamp01(enterT), 0.92 + 0.08 * clamp01(enterT));
  ctx.globalAlpha = clamp01(localTime / 0.16);

  // Outer glass card with macOS / iOS frosted feel
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = getSafeShadowBlur(28);
  ctx.shadowOffsetY = 12;

  const bgGrad = ctx.createLinearGradient(0, -bannerH / 2, 0, bannerH / 2);
  bgGrad.addColorStop(0, 'rgba(26, 32, 46, 0.94)');
  bgGrad.addColorStop(1, 'rgba(13, 17, 26, 0.94)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH, 22);
  ctx.fill();
  ctx.restore();

  // Crisp subtle glass border + top inner sheen
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH, 22);
  ctx.stroke();

  const pad = Math.max(14, Math.round(bannerH * 0.16));
  const iconSize = Math.max(40, Math.min(Math.round(bannerH * 0.58), Math.round(bannerW * 0.16)));
  const iconX = -bannerW / 2 + pad;
  const iconY = -iconSize / 2;

  // Animated notification pulse ring around icon
  if (localTime > 0.2 && localTime < 1.8) {
    const pulsePhase = ((localTime - 0.2) % 0.8) / 0.8;
    ctx.save();
    ctx.globalAlpha = (1 - pulsePhase) * 0.55;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    const expand = pulsePhase * 10;
    ctx.beginPath();
    ctx.roundRect(
      iconX - expand,
      iconY - expand,
      iconSize + expand * 2,
      iconSize + expand * 2,
      14 + expand * 0.4
    );
    ctx.stroke();
    ctx.restore();
  }

  // App Icon Tile
  const iconGrad = ctx.createLinearGradient(iconX, iconY, iconX + iconSize, iconY + iconSize);
  iconGrad.addColorStop(0, accent);
  iconGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = iconGrad;
  ctx.beginPath();
  ctx.roundRect(iconX, iconY, iconSize, iconSize, Math.round(iconSize * 0.26));
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const badgeGlyph = (config.notifBadgeText || (config.notifAppName || 'N').slice(0, 2)).slice(0, 3);
  ctx.fillStyle = '#090b10';
  ctx.font = `900 ${Math.max(14, Math.round(iconSize * 0.42))}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeGlyph, iconX + iconSize / 2, iconY + iconSize / 2 + 1);

  // Notification text content
  const textLeft = iconX + iconSize + Math.max(12, Math.round(pad * 0.85));
  const textRight = bannerW / 2 - pad;
  const textW = Math.max(80, textRight - textLeft);

  const metaFs = Math.max(9, Math.round(bannerH * 0.1));
  const appName = (config.notifAppName || 'PAYMENT ALERT').toUpperCase().slice(0, 26);
  const timeLabel = (config.notifTimeLabel || 'Baru saja').slice(0, 16);

  // Header row: App Name + Time
  const metaY = -bannerH / 2 + pad;
  ctx.fillStyle = accent;
  ctx.font = `800 ${metaFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(appName, textLeft, metaY);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${metaFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(timeLabel, textRight, metaY);

  // Bold Notification Title
  const titleFs = Math.max(13, Math.round(Math.min(bannerH * 0.175, textW * 0.068)));
  const titleY = metaY + metaFs + Math.max(4, bannerH * 0.04);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLines = wrapLines(ctx, config.headline || 'Notifikasi Baru Masuk', textW, 1);
  if (titleLines[0]) {
    ctx.fillText(titleLines[0], textLeft, titleY);
  }

  // Message Body
  const bodyCopy = (config.bodyText || config.subheadline || '').trim();
  if (bodyCopy) {
    const bodyFs = Math.max(11, Math.round(titleFs * 0.78));
    const bodyY = titleY + titleFs + Math.max(4, bannerH * 0.035);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 ${bodyFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    const bodyLines = wrapLines(ctx, bodyCopy, textW, 2);
    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, textLeft, bodyY + idx * (bodyFs * 1.28));
    });
  }

  // Bottom progress accent bar showing banner duration
  const progressRatio = clamp01(localTime / Math.max(0.5, duration));
  const barW = (bannerW - 44) * progressRatio;
  ctx.fillStyle = `${accent}aa`;
  ctx.beginPath();
  ctx.roundRect(-bannerW / 2 + 22, bannerH / 2 - 4, Math.max(6, barW), 3, 2);
  ctx.fill();

  ctx.restore();
}

/**
 * TEMPLATE 13: Donut Progress Metric (Animated Circular Ring Gauge + Breakdown Pills)
 */
function renderDonutProgress(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  isPortrait: boolean
) {
  const enterT = easeOutCubic(localTime / 0.35);

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 20);

  // Dark sleek metric container
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = getSafeShadowBlur(26);
  ctx.fillStyle = 'rgba(11, 15, 24, 0.94)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const pad = Math.max(16, Math.round(Math.min(w, h) * 0.072));
  const titleFs = Math.max(14, Math.round(Math.min(w * 0.044, h * 0.076)));

  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText((config.headline || 'Metrik Persentase').slice(0, 40), pad, pad);

  let contentTop = pad + titleFs + 6;
  if (config.subheadline) {
    const subFs = Math.max(10, Math.round(titleFs * 0.56));
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 ${subFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.fillText(config.subheadline.slice(0, 58), pad, contentTop);
    contentTop += subFs + 12;
  } else {
    contentTop += 8;
  }

  const bodyW = w - pad * 2;
  const bodyH = Math.max(100, h - contentTop - pad);
  const targetPct = Math.max(0, Math.min(100, Number(config.donutPercent ?? 78)));
  const fillT = easeOutExpo((localTime - 0.16) / 1.15);
  const currentPct = targetPct * fillT;

  const legendItems = (
    config.donutLegendItems && config.donutLegendItems.length > 0
      ? config.donutLegendItems
      : [
          { label: config.donutCenterLabel || 'Utama', value: `${Math.round(targetPct)}%` },
          { label: 'Lainnya', value: `${Math.max(0, 100 - Math.round(targetPct))}%` },
        ]
  ).slice(0, 3);

  const stackVertical = isPortrait || w < h * 1.12;
  const ringAreaW = stackVertical ? bodyW : bodyW * 0.52;
  const ringAreaH = stackVertical ? bodyH * 0.62 : bodyH;
  const ringCx = pad + ringAreaW / 2;
  const ringCy = contentTop + ringAreaH / 2;
  const radius = Math.max(36, Math.min(ringAreaW, ringAreaH) * 0.39);
  const strokeW = Math.max(10, Math.round(radius * 0.24));

  // Background track ring
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Animated progress arc
  if (currentPct > 0.2) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (Math.PI * 2 * currentPct) / 100;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, radius, startAngle, endAngle);
    ctx.strokeStyle = accent;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'round';
    ctx.shadowColor = accent;
    ctx.shadowBlur = getSafeShadowBlur(18);
    ctx.stroke();
    ctx.restore();
  }

  // Rolling Percentage Center Text
  const numFs = Math.max(20, Math.round(radius * 0.56));
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${numFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(currentPct)}%`, ringCx, ringCy - numFs * 0.12);

  const centerLbl = (config.donutCenterLabel || 'SCORE').toUpperCase().slice(0, 16);
  const lblFs = Math.max(9, Math.round(radius * 0.17));
  ctx.fillStyle = accent;
  ctx.font = `800 ${lblFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.fillText(centerLbl, ringCx, ringCy + numFs * 0.48);

  // Legend / Breakdown Cards
  const legendStartX = stackVertical ? pad : pad + ringAreaW + 14;
  const legendStartY = stackVertical ? contentTop + ringAreaH + 10 : contentTop + 8;
  const legendW = stackVertical ? bodyW : bodyW - ringAreaW - 14;
  const legendH = stackVertical ? bodyH - ringAreaH - 10 : bodyH - 16;

  const itemGap = 8;
  const itemH = Math.max(
    32,
    Math.min(54, (legendH - itemGap * (legendItems.length - 1)) / Math.max(1, legendItems.length))
  );

  legendItems.forEach((item, idx) => {
    const itT = easeOutCubic((localTime - (0.35 + idx * 0.16)) / 0.34);
    if (itT <= 0.01) return;
    const iy = legendStartY + idx * (itemH + itemGap);

    ctx.save();
    ctx.globalAlpha = itT;
    ctx.translate(0, (1 - itT) * 10);

    ctx.fillStyle = idx === 0 ? `${accent}18` : 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = idx === 0 ? `${accent}66` : 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(legendStartX, iy, legendW, itemH, 10);
    ctx.fill();
    ctx.stroke();

    // Color dot
    ctx.fillStyle = idx === 0 ? accent : idx === 1 ? '#94a3b8' : '#64748b';
    ctx.beginPath();
    ctx.arc(legendStartX + 14, iy + itemH / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const lf = Math.max(10, Math.round(Math.min(legendW * 0.06, itemH * 0.34)));
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 ${lf}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label.slice(0, 22), legendStartX + 26, iy + itemH / 2);

    ctx.fillStyle = idx === 0 ? accent : '#f8fafc';
    ctx.font = `800 ${lf}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(item.value.slice(0, 12), legendStartX + legendW - 12, iy + itemH / 2);
    ctx.restore();
  });

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w - Math.min(w * 0.16, 82),
      Math.min(h * 0.16, 42),
      unit,
      accent,
      localTime,
      0.85
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 14: Definition / Glossary Card (Term, Phonetic, Category, Highlighted Meaning & Example)
 */
function renderDefinitionCard(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  _duration: number
) {
  const enterT = easeOutCubic(localTime / 0.36);

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 20);

  // Editorial dictionary dark card
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.62)';
  ctx.shadowBlur = getSafeShadowBlur(28);
  ctx.fillStyle = 'rgba(13, 17, 27, 0.95)';
  ctx.strokeStyle = `${accent}55`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 20);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Top decorative accent strip
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 5, [20, 20, 0, 0]);
  ctx.fill();

  const pad = Math.max(18, Math.round(Math.min(w, h) * 0.08));
  const contentW = w - pad * 2;

  // Category pill (e.g. KATA BENDA · BISNIS)
  const catText = (config.defCategory || 'KATA BENDA · GLOSARIUM').toUpperCase().slice(0, 32);
  const catFs = Math.max(10, Math.round(Math.min(w * 0.025, h * 0.044)));
  ctx.font = `800 ${catFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const catW = ctx.measureText(catText).width + 18;
  const catH = catFs + 10;
  ctx.fillStyle = `${accent}20`;
  ctx.beginPath();
  ctx.roundRect(pad, pad, catW, catH, 6);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(catText, pad + 9, pad + catH / 2 + 0.5);

  // Main Term / Word
  const term = (config.headline || 'Leverage').trim();
  const termFs = Math.max(24, Math.round(Math.min(w * 0.085, h * 0.145)));
  const termY = pad + catH + Math.max(10, h * 0.035);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${termFs}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(term.slice(0, 26), pad, termY);

  // Phonetic pronunciation
  let cursorY = termY + termFs + 6;
  const phonetic = (config.defPhonetic || '').trim();
  if (phonetic) {
    const phFs = Math.max(12, Math.round(termFs * 0.42));
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${phFs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(phonetic.slice(0, 34), pad, cursorY);
    cursorY += phFs + 10;
  } else {
    cursorY += 6;
  }

  // Animated divider rule
  const ruleT = easeOutCubic((localTime - 0.12) / 0.4);
  ctx.fillStyle = `${accent}aa`;
  ctx.fillRect(pad, cursorY, contentW * ruleT, 2.5);
  cursorY += 16;

  // Definition body text with highlight phrase sweep
  const defBody = (
    config.bodyText ||
    config.subheadline ||
    'Penjelasan ringkas mengenai konsep utama yang mudah dipahami penonton.'
  ).trim();
  const bodyFs = Math.max(13, Math.round(Math.min(w * 0.036, h * 0.068)));
  const bodyLineH = bodyFs * 1.4;
  ctx.font = `600 ${bodyFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const defLines = wrapLines(ctx, defBody, contentW, 4);

  defLines.forEach((line, idx) => {
    const lineT = easeOutCubic((localTime - (0.2 + idx * 0.1)) / 0.28);
    if (lineT <= 0.01) return;
    const sweepT = easeOutCubic((localTime - (0.45 + idx * 0.14)) / 0.36);
    ctx.save();
    ctx.globalAlpha = lineT;
    drawHighlightedLine(
      ctx,
      line,
      pad,
      cursorY + idx * bodyLineH,
      bodyFs,
      config.highlightPhrase || '',
      accent,
      sweepT,
      '#e2e8f0',
      '#090b10'
    );
    ctx.restore();
  });

  cursorY += defLines.length * bodyLineH + Math.max(12, h * 0.04);

  // Optional Example Quote Box
  const exampleText = (config.defExample || '').trim();
  if (exampleText && cursorY < h - pad - 24) {
    const exT = easeOutCubic((localTime - 0.58) / 0.35);
    if (exT > 0.01) {
      const exFs = Math.max(11, Math.round(bodyFs * 0.82));
      ctx.save();
      ctx.globalAlpha = exT;
      ctx.font = `italic 500 ${exFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      const exLines = wrapLines(ctx, exampleText, contentW - 22, 2);
      const boxH = exLines.length * (exFs * 1.35) + 14;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.beginPath();
      ctx.roundRect(pad, cursorY, contentW, boxH, 10);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(pad, cursorY + 4, 3.5, boxH - 8, 2);
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      exLines.forEach((l, li) => {
        ctx.fillText(l, pad + 14, cursorY + 7 + li * (exFs * 1.35));
      });
      ctx.restore();
    }
  }

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w - Math.min(w * 0.16, 84),
      Math.min(h * 0.16, 44),
      unit,
      accent,
      localTime,
      0.85
    );
  }

  ctx.restore();
}

/**
 * TEMPLATE 15: Step Progress Bar (Dynamic "Langkah X dari Y" Indicator)
 */
function renderStepProgress(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  _unit: number,
  accent: string,
  localTime: number,
  _duration: number,
  isOverlay: boolean
) {
  const enterT = easeOutCubic(localTime / 0.32);
  const cardH = isOverlay ? Math.min(h, Math.max(140, w * 0.42)) : Math.min(h, Math.max(190, h * 0.72));
  const cy = isOverlay ? y : y + (h - cardH) * 0.45;

  ctx.save();
  ctx.translate(x, cy + (1 - enterT) * 18);
  ctx.globalAlpha = clamp01(enterT);

  // Dark sleek progress card
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = getSafeShadowBlur(24);
  ctx.fillStyle = isOverlay ? 'rgba(11, 15, 24, 0.9)' : 'rgba(12, 16, 26, 0.95)';
  ctx.strokeStyle = `${accent}60`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, cardH, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const pad = Math.max(16, Math.round(Math.min(w, cardH) * 0.095));
  const contentW = w - pad * 2;
  const totalSteps = Math.max(2, Math.min(8, Math.round(Number(config.stepTotal ?? 4))));
  const currentStep = Math.max(1, Math.min(totalSteps, Math.round(Number(config.stepCurrent ?? 2))));

  const prevRatio = Math.max(0, (currentStep - 1) / totalSteps);
  const targetRatio = currentStep / totalSteps;
  const animT = easeOutExpo((localTime - 0.14) / 0.75);
  const fillRatio = prevRatio + (targetRatio - prevRatio) * animT;

  // Top Header Row: "LANGKAH 2 DARI 4" + percentage
  const badgeFs = Math.max(10, Math.round(Math.min(w * 0.027, cardH * 0.075)));
  const stepText = `LANGKAH ${currentStep} DARI ${totalSteps}`;
  ctx.font = `900 ${badgeFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const badgeW = ctx.measureText(stepText).width + 20;
  const badgeH = badgeFs + 10;

  ctx.fillStyle = `${accent}24`;
  ctx.beginPath();
  ctx.roundRect(pad, pad, badgeW, badgeH, 8);
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(stepText, pad + 10, pad + badgeH / 2 + 0.5);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `800 ${badgeFs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(fillRatio * 100)}%`, w - pad, pad + badgeH / 2 + 0.5);

  // Horizontal Progress Bar + Step Nodes
  const barY = pad + badgeH + Math.max(14, cardH * 0.08);
  const barH = Math.max(8, Math.round(cardH * 0.05));

  ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.beginPath();
  ctx.roundRect(pad, barY, contentW, barH, barH / 2);
  ctx.fill();

  ctx.save();
  ctx.fillStyle = accent;
  ctx.shadowColor = accent;
  ctx.shadowBlur = getSafeShadowBlur(14);
  ctx.beginPath();
  ctx.roundRect(pad, barY, Math.max(barH, contentW * fillRatio), barH, barH / 2);
  ctx.fill();
  ctx.restore();

  // Step dots & optional short labels
  const labels = config.stepLabels || [];
  const nodeY = barY + barH / 2;
  const lblFs = Math.max(9, Math.round(badgeFs * 0.85));
  for (let i = 1; i <= totalSteps; i++) {
    const frac = totalSteps === 1 ? 1 : (i - 1) / (totalSteps - 1);
    const nx = pad + contentW * frac;
    const isCompleted = i < currentStep;
    const isActive = i === currentStep;
    const nr = isActive ? Math.max(8, barH * 0.85) : Math.max(5.5, barH * 0.58);

    ctx.save();
    if (isActive) {
      ctx.fillStyle = '#090b10';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.shadowColor = accent;
      ctx.shadowBlur = getSafeShadowBlur(12);
    } else if (isCompleted) {
      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.5;
    }
    ctx.beginPath();
    ctx.arc(nx, nodeY, nr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (labels[i - 1]) {
      ctx.fillStyle = isActive ? '#ffffff' : isCompleted ? '#cbd5e1' : '#64748b';
      ctx.font = `${isActive ? '800' : '600'} ${lblFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = i === 1 ? 'left' : i === totalSteps ? 'right' : 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(labels[i - 1].slice(0, 12), nx, nodeY + nr + 6);
    }
  }

  // Active Step Headline & Subheadline
  const hasLabels = labels.length > 0;
  const textTop = barY + barH + (hasLabels ? lblFs + 22 : 18);
  const titleFs = Math.max(15, Math.round(Math.min(w * 0.046, cardH * 0.135)));
  const textT = easeOutCubic((localTime - 0.22) / 0.32);

  ctx.save();
  ctx.globalAlpha = textT;
  ctx.translate(0, (1 - textT) * 10);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLines = wrapLines(ctx, config.headline || 'Langkah Utama', contentW, 2);
  titleLines.forEach((l, li) => {
    ctx.fillText(l, pad, textTop + li * (titleFs * 1.24));
  });

  if (config.subheadline) {
    const subY = textTop + titleLines.length * (titleFs * 1.24) + 6;
    if (subY < cardH - pad - 12) {
      const subFs = Math.max(11, Math.round(titleFs * 0.62));
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 ${subFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      const subLines = wrapLines(ctx, config.subheadline, contentW, 2);
      subLines.forEach((l, li) => {
        ctx.fillText(l, pad, subY + li * (subFs * 1.3));
      });
    }
  }
  ctx.restore();

  ctx.restore();
}

/**
 * TEMPLATE 16: Browser Frame Scroll (Minimalist Web Window with Smooth Scrolling & Highlight)
 */
function renderBrowserScroll(
  ctx: CanvasRenderingContext2D,
  config: DocumentaryBrollConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
  accent: string,
  localTime: number,
  duration: number
) {
  const enterT = easeOutCubic(localTime / 0.35);

  ctx.save();
  ctx.translate(x, y + (1 - enterT) * 20);

  // Outer browser window shell
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = getSafeShadowBlur(28);
  ctx.fillStyle = '#0f131c';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 16);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Top Browser Chrome Bar
  const topBarH = Math.max(36, Math.round(h * 0.115));
  ctx.fillStyle = '#181e2c';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, topBarH, [16, 16, 0, 0]);
  ctx.fill();

  // Traffic light dots
  const dotY = topBarH / 2;
  const dotR = Math.max(4, Math.round(topBarH * 0.13));
  ['#f43f5e', '#facc15', '#4ade80'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(16 + i * (dotR * 3.1), dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
  });

  // URL Address Pill
  const urlX = 16 + dotR * 10.5;
  const urlW = Math.max(80, w - urlX - 18);
  const urlH = Math.max(20, Math.round(topBarH * 0.58));
  const urlY = (topBarH - urlH) / 2;
  ctx.fillStyle = '#0b0e15';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(urlX, urlY, urlW, urlH, 8);
  ctx.fill();
  ctx.stroke();

  const urlFs = Math.max(9, Math.round(urlH * 0.46));
  const displayUrl = (config.browserUrl || 'https://riset.bisnis.id/laporan-2026').slice(0, 48);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${urlFs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`🔒 ${displayUrl}`, urlX + 10, urlY + urlH / 2 + 0.5);

  // Thin loading bar under chrome
  const loadT = easeOutExpo(localTime / 0.55);
  ctx.fillStyle = accent;
  ctx.fillRect(0, topBarH - 2, w * loadT, 2);

  // Clipped Web Page Viewport with Smooth Vertical Auto-Scroll
  const viewY = topBarH;
  const viewH = h - topBarH;
  const pad = Math.max(16, Math.round(Math.min(w, viewH) * 0.075));
  const textW = w - pad * 2 - 10; // leave room for scrollbar

  const sections = (
    config.browserSections && config.browserSections.length > 0
      ? config.browserSections
      : [
          config.bodyText ||
            'Analisis mendalam terhadap tren industri 2026 menunjukkan percepatan adopsi konten edukatif berbasis bukti data.',
          'Konten yang menggabungkan narasi kuat dan visual dinamis berhasil meningkatkan retensi penonton secara signifikan.',
        ]
  ).slice(0, 4);

  const badgeFs = Math.max(9, Math.round(Math.min(w * 0.022, viewH * 0.04)));
  const h1Fs = Math.max(16, Math.round(Math.min(w * 0.048, viewH * 0.088)));
  const pFs = Math.max(12, Math.round(Math.min(w * 0.032, viewH * 0.062)));
  const pLineH = pFs * 1.44;

  // Pre-wrap lines to measure full virtual page height
  ctx.font = `900 ${h1Fs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const h1Lines = wrapLines(ctx, config.headline || 'Laporan Studi Kasus', textW, 2);

  ctx.font = `500 ${pFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const wrappedSections = sections.map((sec) => wrapLines(ctx, sec, textW, 4));

  let totalContentH = pad + badgeFs + 18 + h1Lines.length * (h1Fs * 1.24) + 18;
  wrappedSections.forEach((lines) => {
    totalContentH += lines.length * pLineH + 22;
  });
  totalContentH += pad;

  const maxScroll = Math.max(0, totalContentH - viewH);
  // Smooth scroll starting at 0.35s, finishing smoothly near end
  const scrollPhase = clamp01((localTime - 0.35) / Math.max(0.8, duration - 0.7));
  const smoothScroll = scrollPhase * scrollPhase * (3 - 2 * scrollPhase);
  const scrollY = maxScroll > 0 ? maxScroll * smoothScroll : Math.min(18, 18 * smoothScroll);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(1, viewY, w - 2, viewH - 1, [0, 0, 15, 15]);
  ctx.clip();

  // Light-tinted dark editorial web canvas inside viewport
  ctx.fillStyle = '#0d111a';
  ctx.fillRect(0, viewY, w, viewH);

  let curY = viewY + pad - scrollY;

  // Site Kicker Badge
  const kicker = (config.sourceName || 'WEB ARTICLE').toUpperCase().slice(0, 28);
  ctx.font = `800 ${badgeFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  const kw = ctx.measureText(kicker).width + 16;
  ctx.fillStyle = `${accent}22`;
  ctx.beginPath();
  ctx.roundRect(pad, curY, kw, badgeFs + 8, 5);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(kicker, pad + 8, curY + (badgeFs + 8) / 2);
  curY += badgeFs + 18;

  // Article Headline
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${h1Fs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  h1Lines.forEach((l, li) => {
    ctx.fillText(l, pad, curY + li * (h1Fs * 1.24));
  });
  curY += h1Lines.length * (h1Fs * 1.24) + 10;

  // Subtle horizontal divider
  ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.fillRect(pad, curY, textW, 1.5);
  curY += 14;

  // Paragraph cards with highlight sweep
  const sweepT = easeOutCubic((localTime - 0.65) / 0.55);
  ctx.font = `500 ${pFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  wrappedSections.forEach((lines, sIdx) => {
    const blockH = lines.length * pLineH + 14;
    if (sIdx === 1) {
      // Subtle callout box around key paragraph
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.strokeStyle = `${accent}44`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(pad - 6, curY - 5, textW + 12, blockH, 8);
      ctx.fill();
      ctx.stroke();
    }
    lines.forEach((line, li) => {
      drawHighlightedLine(
        ctx,
        line,
        pad,
        curY + li * pLineH,
        pFs,
        config.highlightPhrase || '',
        accent,
        sweepT,
        '#cbd5e1',
        '#090b10'
      );
    });
    curY += blockH + 10;
  });

  // Animated Scrollbar Thumb on right edge
  const trackH = viewH - 20;
  const thumbH = Math.max(28, trackH * Math.min(0.65, viewH / Math.max(viewH, totalContentH)));
  const thumbY = viewY + 10 + (trackH - thumbH) * smoothScroll;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.beginPath();
  ctx.roundRect(w - 9, viewY + 10, 4, trackH, 2);
  ctx.fill();
  ctx.fillStyle = `${accent}cc`;
  ctx.beginPath();
  ctx.roundRect(w - 9, thumbY, 4, thumbH, 2);
  ctx.fill();

  // Bottom fade gradient inside viewport for polished scroll edge
  const fadeGrad = ctx.createLinearGradient(0, h - 34, 0, h);
  fadeGrad.addColorStop(0, 'rgba(13, 17, 26, 0)');
  fadeGrad.addColorStop(1, 'rgba(13, 17, 26, 0.92)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, h - 34, w, 34);

  ctx.restore();

  if (config.stampText) {
    drawStamp(
      ctx,
      config.stampText,
      w - Math.min(w * 0.16, 84),
      topBarH + Math.min(viewH * 0.16, 40),
      unit,
      accent,
      localTime,
      0.85
    );
  }

  ctx.restore();
}



