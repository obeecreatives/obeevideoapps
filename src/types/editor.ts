export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type FilterType =
  | 'none'
  | 'cinematic-teal'
  | 'cyberpunk'
  | 'vintage'
  | 'noir'
  | 'warm'
  | 'clean'
  | 'hdr';

export interface VideoFilterSettings {
  filter: FilterType;
  contrast: number; // 0.5 - 2.0 (default 1)
  saturation: number; // 0 - 2.5 (default 1)
  brightness: number; // 0.5 - 1.5 (default 1)
  vignette: number; // 0 - 1 (default 0)
  warmth: number; // -50 to 50 (default 0)
}

export type TransitionType =
  | 'none'
  | 'fade-flash'
  | 'whip-pan-left'
  | 'zoom-blur'
  | 'slide-up'
  | 'glitch-cut';

export type SfxType = 'none' | 'whoosh' | 'pop' | 'riser' | 'bass-drop';

export type CameraMotionType =
  | 'none'
  | 'slow-zoom-in'
  | 'slow-zoom-out'
  | 'punch-in'
  | 'pan-left'
  | 'pan-right'
  | 'handheld-drift'
  | 'custom-keyframes';

export type CameraMotionEasing = 'linear' | 'ease-in-out' | 'ease-out' | 'spring';

export interface CameraKeyframe {
  id: string;
  /** Time offset in seconds relative to the start of the V1 clip */
  timeOffset: number;
  /** Scale multiplier (1.0 = 100%, up to 2.2 = 220%) */
  scale: number;
  /** Horizontal pan offset as fraction of frame width (-0.35 to 0.35) */
  panX: number;
  /** Vertical pan offset as fraction of frame height (-0.35 to 0.35) */
  panY: number;
  easing?: CameraMotionEasing;
}

export interface CameraMotionConfig {
  type: CameraMotionType;
  /** Intensity 0.1 - 1.0 (default 0.55) */
  intensity: number;
  /** Focal point X (0..1, default 0.5) */
  focusX?: number;
  /** Focal point Y (0..1, default 0.4) */
  focusY?: number;
  easing?: CameraMotionEasing;
  /** Custom keyframes used when type === 'custom-keyframes' */
  keyframes?: CameraKeyframe[];
}

export type SpeedCurvePresetId =
  | 'none'
  | 'custom'
  | 'montage'
  | 'hero'
  | 'bullet'
  | 'jump-cut'
  | 'flash-in'
  | 'flash-out';

export interface SpeedCurvePoint {
  id: string;
  /** Normalized position along the clip timeline: 0 (start) to 1 (end) */
  t: number;
  /** Playback speed multiplier at this beat: 0.1x to 10x */
  speed: number;
}

export interface SpeedCurveConfig {
  enabled: boolean;
  preset: SpeedCurvePresetId;
  points: SpeedCurvePoint[];
}

export interface VideoClip {
  id: string;
  mediaId?: string;
  sourceUrl: string;
  title: string;
  startSec: number;
  duration: number; // in project timeline
  sourceStartSec: number;
  sourceDuration: number;
  speed: number;
  preservesPitch?: boolean;
  speedCurve?: SpeedCurveConfig;
  volume: number;
  muted: boolean;
  transitionIn?: TransitionType;
  transitionDuration?: number; // seconds, default 0.38
  sfxType?: SfxType;
  sfxAutoSync?: boolean;
  sfxVolume?: number; // 0 - 1, default 0.75
  cameraMotion?: CameraMotionConfig;
  rotation?: 0 | 90 | 180 | 270;
}

export type OverlayVideoDisplayMode = 'overlay' | 'split-top-bottom' | 'pip';

export interface OverlayVideoTrack {
  id: string;
  name: string;
  displayMode: OverlayVideoDisplayMode;
  visible: boolean;
  muted: boolean;
  splitRatio: number; // 0.25 - 0.75 (default 0.5)
  swapSplit?: boolean; // false = track atas di atas & V1 di bawah; true = sebaliknya
  showDivider?: boolean;
  pipScale?: number; // 0.22 - 0.65 (default 0.36)
  pipPosition?: PipPosition;
  opacity?: number; // 0.1 - 1.0 (default 1.0)
  clips: VideoClip[];
}

export type DocumentaryBrollTemplate =
  | 'newspaper-highlight'
  | 'chart-trend'
  | 'big-counter'
  | 'timeline-vs'
  | 'photo-cutout'
  | 'chat-bubble'
  | 'quote-tweet'
  | 'search-bar'
  | 'checklist-steps'
  | 'dashboard-mockup'
  | 'kinetic-quote'
  | 'notification-pop'
  | 'donut-progress'
  | 'definition-card'
  | 'step-progress'
  | 'browser-scroll';

export type BrollOverlayPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-right';

export interface BrollOverlayLayout {
  mode: 'cutaway' | 'overlay';
  position: BrollOverlayPosition;
  scale: number; // 0.35 - 0.88
  opacity: number; // 0.25 - 1.0
}

export interface DocumentaryChartPoint {
  label: string;
  value: number;
}

export interface DocumentaryTimelineItem {
  label: string;
  title: string;
  desc: string;
}

export interface DocumentaryChatMessage {
  sender: 'left' | 'right';
  text: string;
  time?: string;
}

export interface DocumentaryBrollConfig {
  template: DocumentaryBrollTemplate;
  displayMode: 'cutaway' | 'overlay';
  accentColor: string; // e.g. '#facc15', '#4ade80', '#f43f5e', '#38bdf8'
  headline: string;
  subheadline?: string;
  sourceName?: string; // e.g. "BUSINESS INSIGHT • 2026"
  bodyText?: string;
  highlightPhrase?: string; // phrase swept by glowing highlighter marker
  stampText?: string; // e.g. "FAKTA", "BOOM!", "RUGI BESAR"
  // Chart fields
  chartStyle?: 'line' | 'bar';
  chartUnit?: string;
  trendLabel?: string; // e.g. "+245%" or "-42%"
  isPositiveTrend?: boolean;
  dataPoints?: DocumentaryChartPoint[];
  // Big counter fields
  counterPrefix?: string; // e.g. "Rp "
  counterTarget?: number; // e.g. 150
  counterSuffix?: string; // e.g. " Miliar" or "%"
  counterPoints?: string[];
  // Timeline / VS / Pros-Cons fields
  timelineMode?: 'timeline' | 'vs' | 'pros-cons';
  timelineItems?: DocumentaryTimelineItem[];
  vsLeftTitle?: string;
  vsLeftPoints?: string[];
  vsRightTitle?: string;
  vsRightPoints?: string[];
  // Custom uploaded screenshot / photo cutout
  imageUrl?: string;
  // Chat Bubble (WA / iMessage Pop-Up) fields
  chatContactName?: string;
  chatStatus?: string;
  chatMessages?: DocumentaryChatMessage[];
  // Social Post / Quote Tweet Card fields
  socialAuthor?: string;
  socialHandle?: string;
  socialLikes?: string;
  socialReposts?: string;
  socialReplies?: string;
  // Search Bar Typing Animation fields
  searchSuggestions?: string[];
  // Checklist / Key Points fields
  checklistMode?: 'check' | 'warning';
  checklistItems?: string[];
  // Dashboard Mockup UI fields
  dashboardDomain?: string;
  dashboardMetricValue?: string;
  dashboardMetricLabel?: string;
  dashboardDelta?: string;
  dashboardKpis?: Array<{ label: string; value: string }>;
  // Notification Pop-Up (iOS / macOS banner) fields
  notifAppName?: string;
  notifTimeLabel?: string;
  notifBadgeText?: string;
  // Donut Progress Metric fields
  donutPercent?: number;
  donutCenterLabel?: string;
  donutLegendItems?: Array<{ label: string; value: string }>;
  // Definition / Glossary Card fields
  defPhonetic?: string;
  defCategory?: string;
  defExample?: string;
  // Step Progress Bar fields
  stepCurrent?: number;
  stepTotal?: number;
  stepLabels?: string[];
  // Browser Frame Scroll fields
  browserUrl?: string;
  browserSections?: string[];
}

export interface BrollItem {
  id: string;
  mediaId?: string;
  mediaFileName?: string;
  title: string;
  type: 'video' | 'image' | 'procedural' | 'documentary';
  url: string;
  startSec: number;
  duration: number;
  category: string;
  opacity: number;
  blendMode: 'source-over' | 'screen' | 'multiply' | 'overlay';
  overlayLayout?: BrollOverlayLayout;
  stockSearchQueryEn?: string;
  motionGraphic?: DocumentaryBrollConfig;
  transitionIn?: TransitionType;
  transitionDuration?: number; // seconds, default 0.36
  sfxType?: SfxType;
  sfxAutoSync?: boolean;
  sfxVolume?: number; // 0 - 1, default 0.75
}

export type CaptionTextCase = 'as-typed' | 'uppercase' | 'sentence' | 'capitalize';

export interface CaptionItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  style: 'alex-hormozi' | 'neon-glow' | 'clean-minimal' | 'karaoke';
  color: string;
  highlightWord?: string;
  emoji?: string;
  textCase?: CaptionTextCase;
}

export type ScriptPhase = 'hook' | 'problem' | 'data' | 'cta' | 'custom';

export interface ScriptItem {
  id: string;
  title: string;
  phase: ScriptPhase;
  narration: string;
  visualCue: string;
  audioCue: string;
  startSec: number;
  endSec: number;
  color: string;
}

export type LibraryDragPayload =
  | {
      kind: 'broll';
      template: DocumentaryBrollTemplate;
    }
  | {
      kind: 'caption';
      style: CaptionItem['style'];
      presetLabel: string;
      sampleText: string;
      color: string;
      highlightWord?: string;
      emoji?: string;
    }
  | {
      kind: 'script';
      phase: ScriptPhase;
      title: string;
      narration: string;
      visualCue: string;
      audioCue: string;
      color: string;
      duration?: number;
    }
  | {
      kind: 'media';
      clipId: string;
      title: string;
      sourceUrl: string;
      sourceDuration: number;
    };

export interface StickerOverlay {
  id: string;
  text: string;
  type: 'badge' | 'callout' | 'subscribe' | 'highlight';
  startSec: number;
  endSec: number;
  xPercent: number;
  yPercent: number;
}

export interface ZoomKeyframe {
  id: string;
  startSec: number;
  endSec: number;
  scale: number;
  target: 'center' | 'top';
}

export interface StoryboardScene {
  scene: number;
  title: string;
  narration: string;
  visualBroll: string;
  audioCue: string;
  cutTiming: string;
}

export interface DirectorActionLog {
  id: string;
  timestamp: string;
  command: string;
  actionSummary: string;
  directorTip?: string;
  source: 'voice' | 'text' | 'image';
}

export interface SampleProject {
  id: string;
  title: string;
  category: string;
  aspectRatio: AspectRatio;
  videoUrl: string;
  duration: number;
  thumbnail: string;
  defaultCaptions: CaptionItem[];
  defaultBroll: BrollItem[];
  defaultFilter: VideoFilterSettings;
}

export type PreviewQuality = 'draft' | 'normal' | 'high';

export type TemplateLayoutType =
  | 'solo'
  | 'split-vertical'
  | 'split-horizontal'
  | 'pip'
  | 'reaction-frame';

export type PipPosition =
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left'
  | 'center';

export interface LayoutSettings {
  type: TemplateLayoutType;
  swapSlots: boolean;
  splitRatio: number; // 0.25 to 0.75, default 0.5
  pipScale: number; // 0.20 to 0.60, default 0.35 (35% scale)
  pipPosition: PipPosition;
  slot1ClipId?: string;
  slot2ClipId?: string;
  showDivider: boolean;
  dividerColor: string;
}

export type ExplainerTheme =
  | 'smartboard-dark'
  | 'corporate-clean'
  | 'editorial-warm'
  | 'cyber-neon';

export type ExplainerSlideLayout =
  | 'hero-hook'
  | 'bullet-steps'
  | 'comparison-flow'
  | 'big-stat'
  | 'cta-finale';

export type ExplainerVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface ExplainerSlideItem {
  icon: string;
  title: string;
  desc: string;
  color?: string;
}

export interface ExplainerSlide {
  id: string;
  badge: string;
  title: string;
  subtitle?: string;
  layout: ExplainerSlideLayout;
  narration: string;
  startSec: number;
  endSec: number;
  accentColor: string;
  items: ExplainerSlideItem[];
  leftColumnTitle?: string;
  rightColumnTitle?: string;
  rightItems?: ExplainerSlideItem[];
  highlightStat?: string;
  highlightLabel?: string;
}

export interface ExplainerProject {
  id: string;
  title: string;
  subtitle: string;
  videoType: 'tutorial' | 'iklan' | 'editorial';
  theme: ExplainerTheme;
  voiceName: ExplainerVoiceName;
  fullNarration: string;
  audioUrl?: string;
  slides: ExplainerSlide[];
  totalDuration: number;
  active: boolean;
}

export interface BgmTrack {
  id: string;
  mediaId?: string;
  title: string;
  url: string;
  duration: number;
  volume: number; // 0 - 1 (default 0.35)
  muted: boolean;
  loop: boolean;
}

export type NarratorProvider = 'edge' | 'elevenlabs' | 'gemini';

export type NarratorVoiceId =
  | 'arya'
  | 'nadia'
  | 'bima'
  | 'siti'
  | 'raka'
  | 'laras'
  | 'edge_gadis'
  | 'edge_ardi'
  | 'edge_gadis_ceria'
  | 'edge_ardi_berat'
  | 'el_sarah'
  | 'el_roger'
  | 'el_adam'
  | 'el_rachel';

export interface NarratorTrack {
  id: string;
  mediaId?: string;
  url: string;
  title: string;
  voiceId: NarratorVoiceId;
  voiceLabel: string;
  provider?: NarratorProvider;
  startSec: number;
  duration: number;
  volume: number; // 0 - 1.5 (0% - 150%, default 1.0)
  muted: boolean;
  sourceText: string;
  mode: 'all' | 'single';
}

export interface TrackVisibility {
  script: boolean;
  caption: boolean;
  broll: boolean;
  video: boolean;
  audio: boolean;
}

export type ProjectThemePreset =
  | 'viral-retention'
  | 'apple-clean'
  | 'documentary-editorial'
  | 'saas-modern';





