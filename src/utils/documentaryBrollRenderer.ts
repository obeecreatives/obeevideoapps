import { DocumentaryBrollConfig } from '../types/editor';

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
  isOverlay: boolean
) {
  if (isOverlay) {
    // Subtle dark scrim so floating documentary graphic pops cleanly over talking-head video
    const scrim = ctx.createRadialGradient(
      width / 2,
      height * 0.45,
      Math.min(width, height) * 0.1,
      width / 2,
      height * 0.45,
      Math.max(width, height) * 0.72
    );
    scrim.addColorStop(0, 'rgba(6, 9, 16, 0.48)');
    scrim.addColorStop(1, 'rgba(6, 9, 16, 0.25)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Full Raymond Chin / Vox dark studio documentary slate + subtle grid + glow
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#090b10');
  grad.addColorStop(0.55, '#111520');
  grad.addColorStop(1, '#080a0f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle moving dot-grid
  const step = Math.max(26, Math.round(Math.min(width, height) * 0.048));
  const driftX = (localTime * 8) % step;
  const driftY = (localTime * 4) % step;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let gx = driftX; gx < width; gx += step) {
    for (let gy = driftY; gy < height; gy += step) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  // Warm/accent spotlight behind focal card
  const spot = ctx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    0,
    width * 0.5,
    height * 0.44,
    Math.max(width, height) * 0.52
  );
  spot.addColorStop(0, `${accentColor}26`);
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, width, height);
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
  customImage?: HTMLImageElement | null
): void {
  const safeDur = Math.max(1, duration);
  const progress = clamp01(localTime / safeDur);
  const isOverlay = config.displayMode === 'overlay';
  const accent = config.accentColor || '#facc15';
  const unit = Math.min(width, height);
  const isPortrait = height > width * 1.05;

  // Smooth fade-in and subtle fade-out
  const fadeIn = easeOutCubic(localTime / 0.28);
  const fadeOut = clamp01((safeDur - localTime) / 0.25);
  const masterAlpha = Math.min(fadeIn, fadeOut);

  ctx.save();
  ctx.globalAlpha = masterAlpha;

  drawDocumentaryBackdrop(ctx, width, height, accent, localTime, isOverlay);

  // Subtle slow documentary camera zoom (Ken Burns feel)
  const camScale = 1 + progress * 0.035;
  ctx.translate(width / 2, height / 2);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  // Safe vertical zone (leaves room at bottom for subtitles)
  const safeW = width * (isOverlay ? (isPortrait ? 0.86 : 0.72) : isPortrait ? 0.88 : 0.8);
  const safeH = height * (isOverlay ? (isPortrait ? 0.5 : 0.62) : isPortrait ? 0.64 : 0.68);
  const cardX = (width - safeW) / 2;
  const cardY = (height - safeH) * (isPortrait ? 0.36 : 0.4);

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
  ctx.shadowBlur = 32;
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
  ctx.shadowBlur = 28;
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
    ctx.shadowBlur = 14;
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
  ctx.shadowBlur = 32;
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
  ctx.shadowBlur = 22;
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
  ctx.shadowBlur = 26;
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

  if (config.timelineMode === 'vs') {
    const leftTitle = config.vsLeftTitle || 'CARA LAMA';
    const rightTitle = config.vsRightTitle || 'STRATEGI BARU';
    const leftPts = (config.vsLeftPoints || ['Biaya tinggi', 'Sulit diukur']).slice(0, 3);
    const rightPts = (config.vsRightPoints || ['Efisien & cepat', 'Hasil terukur']).slice(0, 3);

    const gap = isPortrait ? 18 : 26;
    const colW = isPortrait ? bodyW : (bodyW - gap) / 2;
    const colH = isPortrait ? (bodyH - gap) / 2 : bodyH;

    const drawSide = (
      sx: number,
      sy: number,
      title: string,
      pts: string[],
      colColor: string,
      prefix: string,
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

      const hFs = Math.max(13, Math.round(Math.min(colW * 0.065, colH * 0.14)));
      ctx.fillStyle = colColor;
      ctx.font = `900 ${hFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title.toUpperCase().slice(0, 24), 16, 14);

      const pFs = Math.max(11, Math.round(Math.min(colW * 0.052, colH * 0.115)));
      const rowStep = (colH - hFs - 32) / Math.max(1, pts.length);
      pts.forEach((pt, idx) => {
        const ptT = easeOutCubic((localTime - (delay + 0.18 + idx * 0.15)) / 0.3);
        ctx.save();
        ctx.globalAlpha = ptT;
        ctx.fillStyle = '#f1f5f9';
        ctx.font = `600 ${pFs}px 'Plus Jakarta Sans', system-ui, sans-serif`;
        const lines = wrapLines(ctx, `${prefix} ${pt}`, colW - 32, 2);
        lines.forEach((l, li) => {
          ctx.fillText(l, 16, hFs + 24 + idx * rowStep + li * (pFs * 1.25));
        });
        ctx.restore();
      });

      ctx.restore();
    };

    drawSide(pad, bodyY, leftTitle, leftPts, '#f43f5e', '✕', 0.12);
    drawSide(
      isPortrait ? pad : pad + colW + gap,
      isPortrait ? bodyY + colH + gap : bodyY,
      rightTitle,
      rightPts,
      '#4ade80',
      '✓',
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
      ctx.shadowBlur = 12;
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
  ctx.shadowBlur = 32;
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
