import {
  AspectRatio,
  BrollItem,
  CaptionItem,
  ProjectThemePreset,
  ScriptItem,
  VideoClip,
} from '../types/editor';
import { getTransitionMeta } from '../constants/transitions';
import { getCameraMotionMeta } from '../constants/cameraMotion';

export interface NleExportBundle {
  projectTitle: string;
  aspectRatio: AspectRatio;
  duration: number;
  projectTheme?: ProjectThemePreset;
  videoClips: VideoClip[];
  brolls: BrollItem[];
  captions: CaptionItem[];
  scripts: ScriptItem[];
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeExportSlug(raw: string): string {
  const clean = (raw || 'obeemotion-project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return clean || 'obeemotion-project';
}

function formatSrtTimestamp(sec: number): string {
  const clamped = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalMs = Math.round(clamped * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Generates standard UTF-8 SubRip (.srt) subtitle content compatible with
 * CapCut, Adobe Premiere Pro, DaVinci Resolve, and YouTube.
 */
export function buildSrtContent(captions: CaptionItem[]): string {
  const sorted = [...captions]
    .filter((c) => (c.text || '').trim().length > 0)
    .sort((a, b) => a.startSec - b.startSec);

  return sorted
    .map((cap, index) => {
      const start = Math.max(0, cap.startSec);
      const end = Math.max(start + 0.15, cap.endSec);
      const line = `${cap.text.trim()}${cap.emoji?.trim() ? ` ${cap.emoji.trim()}` : ''}`;
      return `${index + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${line}\n`;
    })
    .join('\n');
}

// 30fps rational time format required by FCPXML 1.9 (DaVinci Resolve / Final Cut Pro / Premiere)
const FPS = 30;
const FRAME_NUM = 100;
const TIMEBASE = FPS * FRAME_NUM; // 3000

function toRationalTime(sec: number, minFrames = 0): string {
  const frames = Math.max(minFrames, Math.round(Math.max(0, sec || 0) * FPS));
  if (frames === 0) return '0s';
  return `${frames * FRAME_NUM}/${TIMEBASE}s`;
}

function getDimensionsForAspectRatio(aspectRatio: AspectRatio): {
  width: number;
  height: number;
  formatName: string;
} {
  switch (aspectRatio) {
    case '9:16':
      return { width: 1080, height: 1920, formatName: 'FFVideoFormat1080x1920p30' };
    case '1:1':
      return { width: 1080, height: 1080, formatName: 'FFVideoFormat1080x1080p30' };
    case '4:5':
      return { width: 1080, height: 1350, formatName: 'FFVideoFormat1080x1350p30' };
    case '16:9':
    default:
      return { width: 1920, height: 1080, formatName: 'FFVideoFormat1080p30' };
  }
}

/**
 * Generates FCPXML v1.9 timeline file carrying V1 clips, B-Roll & Script markers,
 * transition/SFX notes, and connected subtitle title clips for DaVinci Resolve / Premiere Pro / FCP.
 */
export function buildFcpxmlContent(bundle: NleExportBundle): string {
  const { width, height, formatName } = getDimensionsForAspectRatio(bundle.aspectRatio);
  const safeTitle = bundle.projectTitle?.trim() || 'obeeMotion Project';
  const totalSec = Math.max(1, bundle.duration || 15);

  // Deduplicate V1 media assets
  const assetIdBySource = new Map<string, string>();
  const assetXmlLines: string[] = [];

  bundle.videoClips.forEach((clip, idx) => {
    const key = clip.sourceUrl || `clip-${idx}`;
    if (!assetIdBySource.has(key)) {
      const assetId = `r_asset_${assetIdBySource.size + 1}`;
      assetIdBySource.set(key, assetId);
      const srcHref =
        clip.sourceUrl && /^https?:\/\//i.test(clip.sourceUrl)
          ? clip.sourceUrl
          : `file:///media/${sanitizeExportSlug(clip.title || `clip-${idx + 1}`)}.mp4`;
      const assetDur = Math.max(clip.sourceDuration || clip.duration || 5, clip.duration || 1);
      assetXmlLines.push(
        `    <asset id="${assetId}" name="${escapeXml(
          clip.title || `Clip ${idx + 1}`
        )}" start="0s" duration="${toRationalTime(assetDur, 1)}" hasVideo="1" hasAudio="1" format="r1">\n` +
          `      <media-rep kind="original-media" src="${escapeXml(srcHref)}"/>\n` +
          `    </asset>`
      );
    }
  });

  const sortedBrolls = [...bundle.brolls].sort((a, b) => a.startSec - b.startSec);
  const sortedScripts = [...bundle.scripts].sort((a, b) => a.startSec - b.startSec);
  const sortedCaptions = [...bundle.captions]
    .filter((c) => (c.text || '').trim().length > 0)
    .sort((a, b) => a.startSec - b.startSec);

  const buildAttachmentsForSpan = (
    clipStartTimeline: number,
    clipEndTimeline: number,
    clipSourceStart: number,
    isLastClip: boolean
  ): string => {
    const lines: string[] = [];

    const inSpan = (t: number) =>
      t >= clipStartTimeline - 0.001 && (isLastClip ? t <= clipEndTimeline + 0.05 : t < clipEndTimeline - 0.001);

    // Connected Subtitle Titles (Lane 1)
    sortedCaptions.forEach((cap, capIdx) => {
      if (!inSpan(cap.startSec)) return;
      const localOffset = clipSourceStart + Math.max(0, cap.startSec - clipStartTimeline);
      const capDur = Math.max(0.2, cap.endSec - cap.startSec);
      const textBody = `${cap.text.trim()}${cap.emoji?.trim() ? ` ${cap.emoji.trim()}` : ''}`;
      const styleId = `ts_${capIdx + 1}`;
      lines.push(
        `            <title ref="r_title" lane="1" offset="${toRationalTime(
          localOffset
        )}" name="${escapeXml(textBody.slice(0, 40))}" start="0s" duration="${toRationalTime(
          capDur,
          1
        )}">\n` +
          `              <text>\n` +
          `                <text-style ref="${styleId}">${escapeXml(textBody)}</text-style>\n` +
          `              </text>\n` +
          `              <text-style-def id="${styleId}">\n` +
          `                <text-style font="Helvetica" fontSize="64" fontFace="Bold" alignment="center"/>\n` +
          `              </text-style-def>\n` +
          `            </title>`
      );
    });

    // B-Roll Markers
    sortedBrolls.forEach((br) => {
      if (!inSpan(br.startSec)) return;
      const localStart = clipSourceStart + Math.max(0, br.startSec - clipStartTimeline);
      const templateLabel = br.motionGraphic?.template || br.type;
      const transNote =
        br.transitionIn && br.transitionIn !== 'none'
          ? ` | Transisi: ${getTransitionMeta(br.transitionIn).label}`
          : '';
      const sfxNote = br.sfxType && br.sfxType !== 'none' ? ` | SFX: ${br.sfxType}` : '';
      const note = `Template: ${templateLabel} (${br.duration.toFixed(1)}s)${transNote}${sfxNote}`;
      lines.push(
        `            <marker start="${toRationalTime(localStart)}" duration="${toRationalTime(
          Math.max(0.1, br.duration),
          1
        )}" value="${escapeXml(`[B-Roll] ${br.title}`)}" note="${escapeXml(note)}"/>`
      );
    });

    // Script Segment Markers
    sortedScripts.forEach((sc) => {
      if (!inSpan(sc.startSec)) return;
      const localStart = clipSourceStart + Math.max(0, sc.startSec - clipStartTimeline);
      const note = [sc.narration, sc.visualCue ? `Visual: ${sc.visualCue}` : '']
        .filter(Boolean)
        .join(' | ');
      lines.push(
        `            <marker start="${toRationalTime(localStart)}" duration="${toRationalTime(
          Math.max(0.1, sc.endSec - sc.startSec),
          1
        )}" value="${escapeXml(`[Script: ${sc.phase.toUpperCase()}] ${sc.title}`)}" note="${escapeXml(
          note
        )}"/>`
      );
    });

    return lines.join('\n');
  };

  let spineXml = '';
  if (bundle.videoClips.length > 0) {
    spineXml = bundle.videoClips
      .map((clip, idx) => {
        const key = clip.sourceUrl || `clip-${idx}`;
        const assetRef = assetIdBySource.get(key) || 'r_asset_1';
        const clipStart = Math.max(0, clip.startSec);
        const clipDur = Math.max(0.2, clip.duration);
        const srcStart = Math.max(0, clip.sourceStartSec || 0);
        const isLast = idx === bundle.videoClips.length - 1;
        const innerLines: string[] = [];

        if (
          (clip.transitionIn && clip.transitionIn !== 'none') ||
          (clip.sfxType && clip.sfxType !== 'none')
        ) {
          const transLabel =
            clip.transitionIn && clip.transitionIn !== 'none'
              ? getTransitionMeta(clip.transitionIn).label
              : 'None';
          const sfxLabel = clip.sfxType && clip.sfxType !== 'none' ? clip.sfxType : 'None';
          innerLines.push(
            `            <marker start="${toRationalTime(
              srcStart
            )}" duration="100/3000s" value="${escapeXml(
              `[Transisi] ${transLabel}${sfxLabel !== 'None' ? ` + SFX ${sfxLabel}` : ''}`
            )}"/>`
          );
        }

        if (clip.cameraMotion && clip.cameraMotion.type !== 'none') {
          const cm = clip.cameraMotion;
          const camLabel = getCameraMotionMeta(cm.type).label;
          const camNote =
            cm.type === 'custom-keyframes'
              ? `${(cm.keyframes || []).length} keyframe manual`
              : `Intensitas ${Math.round((cm.intensity ?? 0.55) * 100)}% · Easing ${cm.easing || 'ease-in-out'}`;
          innerLines.push(
            `            <marker start="${toRationalTime(
              srcStart
            )}" duration="${toRationalTime(clipDur, 1)}" value="${escapeXml(
              `[Kamera] ${camLabel}`
            )}" note="${escapeXml(camNote)}"/>`
          );
        }

        const attached = buildAttachmentsForSpan(
          clipStart,
          clipStart + clipDur,
          srcStart,
          isLast
        );
        if (attached) innerLines.push(attached);

        const openTag = `          <asset-clip name="${escapeXml(
          clip.title || `Clip ${idx + 1}`
        )}" ref="${assetRef}" offset="${toRationalTime(clipStart)}" start="${toRationalTime(
          srcStart
        )}" duration="${toRationalTime(clipDur, 1)}">`;
        return innerLines.length > 0
          ? `${openTag}\n${innerLines.join('\n')}\n          </asset-clip>`
          : `${openTag}</asset-clip>`;
      })
      .join('\n');
  } else {
    const attached = buildAttachmentsForSpan(0, totalSec, 0, true);
    spineXml = attached
      ? `          <gap name="Timeline Base" offset="0s" start="0s" duration="${toRationalTime(
          totalSec,
          1
        )}">\n${attached}\n          </gap>`
      : `          <gap name="Timeline Base" offset="0s" start="0s" duration="${toRationalTime(
          totalSec,
          1
        )}"/>`;
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE fcpxml>\n` +
    `<fcpxml version="1.9">\n` +
    `  <resources>\n` +
    `    <format id="r1" name="${formatName}" frameDuration="${FRAME_NUM}/${TIMEBASE}s" width="${width}" height="${height}" colorSpace="1-1-1 (Rec. 709)"/>\n` +
    `    <effect id="r_title" name="Basic Title" uid=".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti"/>\n` +
    `${assetXmlLines.join('\n')}${assetXmlLines.length > 0 ? '\n' : ''}` +
    `  </resources>\n` +
    `  <library>\n` +
    `    <event name="obeeMotion Export">\n` +
    `      <project name="${escapeXml(safeTitle)}">\n` +
    `        <sequence format="r1" duration="${toRationalTime(
      totalSec,
      1
    )}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">\n` +
    `          <spine>\n` +
    `${spineXml}\n` +
    `          </spine>\n` +
    `        </sequence>\n` +
    `      </project>\n` +
    `    </event>\n` +
    `  </library>\n` +
    `</fcpxml>\n`
  );
}

/**
 * Generates clean, portable Marker & Timeline JSON fallback (useful for CapCut workflows & automation).
 */
export function buildMarkerJsonContent(bundle: NleExportBundle): string {
  const payload = {
    exporter: 'obeeMotion',
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    project: {
      title: bundle.projectTitle || 'obeeMotion Project',
      aspectRatio: bundle.aspectRatio,
      durationSec: Number((bundle.duration || 0).toFixed(2)),
      themePreset: bundle.projectTheme || 'viral-retention',
    },
    videoClips: bundle.videoClips.map((c, idx) => ({
      index: idx + 1,
      title: c.title,
      startSec: Number(c.startSec.toFixed(2)),
      endSec: Number((c.startSec + c.duration).toFixed(2)),
      durationSec: Number(c.duration.toFixed(2)),
      sourceStartSec: Number((c.sourceStartSec || 0).toFixed(2)),
      speed: c.speed || 1,
      transitionIn: c.transitionIn || 'none',
      transitionDurationSec: c.transitionDuration ?? 0.38,
      sfxType: c.sfxType || 'none',
      cameraMotion: c.cameraMotion || { type: 'none', intensity: 0.55 },
    })),
    brollMarkers: [...bundle.brolls]
      .sort((a, b) => a.startSec - b.startSec)
      .map((b) => ({
        title: b.title,
        type: b.type,
        template: b.motionGraphic?.template || b.type,
        displayMode: b.overlayLayout?.mode || b.motionGraphic?.displayMode || 'cutaway',
        startSec: Number(b.startSec.toFixed(2)),
        endSec: Number((b.startSec + b.duration).toFixed(2)),
        durationSec: Number(b.duration.toFixed(2)),
        transitionIn: b.transitionIn || 'none',
        sfxType: b.sfxType || 'none',
      })),
    scriptMarkers: [...bundle.scripts]
      .sort((a, b) => a.startSec - b.startSec)
      .map((s) => ({
        phase: s.phase,
        title: s.title,
        startSec: Number(s.startSec.toFixed(2)),
        endSec: Number(s.endSec.toFixed(2)),
        narration: s.narration,
        visualCue: s.visualCue,
        audioCue: s.audioCue,
      })),
    captions: [...bundle.captions]
      .sort((a, b) => a.startSec - b.startSec)
      .map((c, idx) => ({
        index: idx + 1,
        startSec: Number(c.startSec.toFixed(2)),
        endSec: Number(c.endSec.toFixed(2)),
        text: c.text,
        style: c.style,
        color: c.color,
        highlightWord: c.highlightWord || undefined,
        emoji: c.emoji || undefined,
      })),
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Triggers a clean browser file download without using window.open.
 */
export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
