import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Header, WorkspaceLayoutMode } from './components/Header';
import { VideoCanvas } from './components/VideoCanvas';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { InsertedStockBrollPayload } from './components/StockBrollPanel';
import { Timeline, TimelineSelection } from './components/Timeline';
import { InspectorPanel, TransitionPatch } from './components/InspectorPanel';
import { MarketeamQcRevisionPayload } from './components/MarketeamSupervisorQcCard';
import { ClipSpeedPatch } from './components/SpeedControlPanel';
import { ExportModal, BrandWatermarkSettings } from './components/ExportModal';
import { ArchitectureModal } from './components/ArchitectureModal';
import { CameraRecorderModal } from './components/CameraRecorderModal';
import { UserGuideModal } from './components/UserGuideModal';
import { ExplainerGeneratorModal } from './components/ExplainerGeneratorModal';
import { DocumentaryBrollModal } from './components/DocumentaryBrollModal';
import { CharacterSceneStudioModal } from './components/CharacterSceneStudioModal';
import { CaptionEditModal } from './components/CaptionEditModal';
import { ScriptEditModal } from './components/ScriptEditModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CloudProjectsModal, CloudConflictInfo } from './components/CloudProjectsModal';
import { ProjectsHubModal } from './components/ProjectsHubModal';
import { MarketeamImportBanner } from './components/MarketeamImportBanner';
import {
  MarketeamPayload,
  parseMarketeamDeepLink,
  clearMarketeamUrlQuery,
  loadMarketeamSession,
  saveMarketeamSession,
  clearMarketeamSession,
  parseMarketeamJsonFile,
  buildMarketeamExplainerPrompt,
  buildMarketeamBrollInput,
  buildMarketeamProjectTitle,
  inferAspectRatioFromMarketeam,
  buildMarketeamTimelineClips,
  alignMarketeamScriptsToDuration,
  getMarketeamPayloadKey,
  deriveBrandWatermarkHandle,
} from './lib/marketeamBridge';
import { SAMPLE_PROJECTS, FILTER_PRESETS, DEFAULT_LAYOUT_SETTINGS } from './constants/presets';
import { getThemePackConfig } from './constants/themePacks';
import { getTransitionMeta } from './constants/transitions';
import {
  AUTO_CAMERA_RHYTHM,
  DEFAULT_CAMERA_MOTION,
  getCameraMotionMeta,
} from './constants/cameraMotion';
import {
  createDocumentaryBrollFromTemplate,
  createScriptItemFromPreset,
  SCRIPT_PRESET_CARDS,
} from './constants/libraryPresets';
import {
  SampleProject,
  AspectRatio,
  VideoFilterSettings,
  CaptionItem,
  CaptionTextCase,
  BrollItem,
  ScriptItem,
  LibraryDragPayload,
  StickerOverlay,
  ZoomKeyframe,
  CameraMotionConfig,
  DirectorActionLog,
  VideoClip,
  OverlayVideoTrack,
  OverlayVideoDisplayMode,
  LayoutSettings,
  PreviewQuality,
  ProjectThemePreset,
  ExplainerProject,
  BgmTrack,
  NarratorTrack,
  NarratorVoiceId,
  TrackVisibility,
} from './types/editor';
import {
  NARRATOR_PERSONAS,
  alignCaptionsToNarratorDuration,
  buildCleanNarrationFromCaptions,
  cleanCaptionForSpeech,
  deduplicateCaptionItems,
  getNarratorPersona,
} from './constants/narratorVoices';
import { computeEffectiveTimelineDuration } from './utils/exportTimeline';
import { requestCaptionVoiceover } from './services/captionVoiceover';
import { sendCommandToDirector, requestAutoCaptionFromAudio } from './services/aiDirector';
import { useWorkspacePanelSizes } from './hooks/useWorkspacePanelSizes';
import {
  saveMediaBlob,
  getMediaBlob,
  saveProjectShadowSync,
  formatSavedTime,
  requestPersistentStorage,
  PersistedProjectData,
  LocalProjectSummary,
  createLocalProjectId,
  listLocalProjects,
  getLocalProject,
  saveLocalProject,
  renameLocalProject,
  duplicateLocalProject,
  moveLocalProjectToTrash,
  restoreLocalProjectFromTrash,
  permanentlyDeleteLocalProject,
  emptyLocalProjectsTrash,
  pruneUnreferencedMediaBlobsAcrossAllProjects,
  migrateLegacyAutosaveIfNeeded,
  captureVideoThumbnailDataUrl,
  collectProjectMediaIds,
  getWorkspaceStorageSummary,
  setActiveLocalProjectId,
} from './utils/projectStorage';
import { extractVideoAudioWavBase64 } from './utils/audioExtractor';
import { buildCaptionsFromRawTranscript } from './utils/captionBuilder';
import {
  clampVideoSpeed,
  formatSpeedLabel,
  getClipEffectiveSpeed,
  getSpeedCurvePresetMeta,
  isClipSpeedCurveActive,
  splitSpeedCurve,
  timelineToClipSourceTime,
} from './utils/speedCurve';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  parseFirebaseAuthError,
  signInWithGoogle,
  signOutUser,
  type ParsedAuthError,
} from './firebase';
import {
  CloudProjectRecord,
  createCloudProject,
  deleteCloudProject,
  getCloudProjectById,
  listUserCloudProjects,
  prepareCloudPayload,
  renameCloudProject,
  saveCloudProject,
  upsertUserProfile,
} from './services/cloudProjects';
import {
  FolderOpen,
  Sparkles,
  Layers,
  Loader2,
  AlertCircle,
  RotateCcw,
  CheckCircle2,
  X,
} from 'lucide-react';

export default function App() {
  // Active Project & Media State
  const [currentProject, setCurrentProject] = useState<SampleProject>(SAMPLE_PROJECTS[0]);
  const [videoUrl, setVideoUrl] = useState<string>(SAMPLE_PROJECTS[0].videoUrl);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(SAMPLE_PROJECTS[0].aspectRatio);

  // Multi-clip video sequence state
  const [videoClips, setVideoClips] = useState<VideoClip[]>([
    {
      id: 'clip-master-1',
      sourceUrl: SAMPLE_PROJECTS[0].videoUrl,
      title: SAMPLE_PROJECTS[0].title,
      startSec: 0,
      duration: SAMPLE_PROJECTS[0].duration,
      sourceStartSec: 0,
      sourceDuration: SAMPLE_PROJECTS[0].duration,
      speed: 1,
      volume: 1,
      muted: false,
    },
  ]);
  // Additional upper video tracks (V2, V3, ...) stacked above V1 for Overlay / Split Atas-Bawah / PiP
  const [overlayVideoTracks, setOverlayVideoTracks] = useState<OverlayVideoTrack[]>([]);

  // Playback & Preview Quality State (Default: Draft / Ringan for smooth playback)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(SAMPLE_PROJECTS[0].duration || 15);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>(() => {
    try {
      const saved = localStorage.getItem('obee_preview_quality');
      if (saved === 'draft' || saved === 'normal' || saved === 'high') return saved;
    } catch {
      // ignore storage errors
    }
    return 'draft';
  });

  const handlePreviewQualityChange = useCallback((quality: PreviewQuality) => {
    setPreviewQuality(quality);
    try {
      localStorage.setItem('obee_preview_quality', quality);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Auto-save & Manual Save State (IndexedDB local persistence for footage + edits)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const explainerAudioMediaIdRef = useRef<string | undefined>(undefined);

  // Video Layout Template State (Solo, Split-Vertical, Split-Horizontal, PIP)
  const [layoutSettings, setLayoutSettings] = useState<LayoutSettings>(DEFAULT_LAYOUT_SETTINGS);

  // Video Shaders & Filter State
  const [filterSettings, setFilterSettings] = useState<VideoFilterSettings>(
    SAMPLE_PROJECTS[0].defaultFilter || FILTER_PRESETS['cinematic-teal']
  );
  // Global 1-Click Theme Pack State
  const [projectTheme, setProjectTheme] = useState<ProjectThemePreset>('viral-retention');

  // Timeline Tracks State
  const [captions, setCaptions] = useState<CaptionItem[]>(
    SAMPLE_PROJECTS[0].defaultCaptions || []
  );
  const [brolls, setBrolls] = useState<BrollItem[]>(
    SAMPLE_PROJECTS[0].defaultBroll || []
  );
  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [stickers, setStickers] = useState<StickerOverlay[]>([]);
  const [zoomKeyframes, setZoomKeyframes] = useState<ZoomKeyframe[]>([]);
  const [audioDucking, setAudioDucking] = useState<boolean>(false);
  const [bgmTrack, setBgmTrack] = useState<BgmTrack | null>(null);
  const [narratorTrack, setNarratorTrack] = useState<NarratorTrack | null>(null);
  const [narratorVoiceId, setNarratorVoiceIdState] = useState<NarratorVoiceId>(() => {
    try {
      const saved = localStorage.getItem('obeemotion_narrator_voice_id');
      if (saved && NARRATOR_PERSONAS.some((p) => p.id === saved)) {
        return saved as NarratorVoiceId;
      }
    } catch {
      // ignore storage errors
    }
    return 'nadia';
  });
  const setNarratorVoiceId = useCallback((voiceId: NarratorVoiceId) => {
    setNarratorVoiceIdState(voiceId);
    try {
      localStorage.setItem('obeemotion_narrator_voice_id', voiceId);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [marketeamAutoVoEnabled, setMarketeamAutoVoEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('obeemotion_marketeam_auto_vo');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const handleToggleMarketeamAutoVo = useCallback((enabled: boolean) => {
    setMarketeamAutoVoEnabled(enabled);
    try {
      localStorage.setItem('obeemotion_marketeam_auto_vo', enabled ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, []);
  const [isGeneratingNarrator, setIsGeneratingNarrator] = useState<boolean>(false);
  const [narratorError, setNarratorError] = useState<string | null>(null);
  const [marketeamAutoVoState, setMarketeamAutoVoState] = useState<{
    status: 'idle' | 'generating' | 'error' | 'fallback';
    targetProjectId: string | null;
    targetLocalProjectId: string | null;
    voiceId?: NarratorVoiceId;
    voiceName?: string;
    message?: string;
    retryPayload?: {
      targetProjectId: string;
      targetLocalProjectId: string;
      scriptText: string;
      captions: CaptionItem[];
      scripts: ScriptItem[];
      voiceId: NarratorVoiceId;
      title: string;
    };
  }>({
    status: 'idle',
    targetProjectId: null,
    targetLocalProjectId: null,
  });
  const marketeamAutoVoAbortRef = useRef<AbortController | null>(null);
  const marketeamAutoVoActiveJobRef = useRef<{
    projectId: string;
    localProjectId: string;
    packageKey?: string;
  } | null>(null);
  const lastMarketeamAutoVoKeyRef = useRef<{
    packageKey: string;
    projectId: string;
    localProjectId: string;
  } | null>(null);
  const isCreatingMarketeamProjectRef = useRef<boolean>(false);
  const fallbackNoticeTimerRef = useRef<number | null>(null);

  // Live refs so background non-blocking async tasks (auto-VO) never read stale closures
  const currentProjectIdRef = useRef<string>(currentProject.id);
  currentProjectIdRef.current = currentProject.id;
  const narratorTrackRef = useRef<NarratorTrack | null>(narratorTrack);
  narratorTrackRef.current = narratorTrack;
  const videoUrlRef = useRef<string>(videoUrl);
  videoUrlRef.current = videoUrl;
  const videoClipsRef = useRef<VideoClip[]>(videoClips);
  videoClipsRef.current = videoClips;
  const captionsRef = useRef<CaptionItem[]>(captions);
  captionsRef.current = captions;
  const scriptsRef = useRef<ScriptItem[]>(scripts);
  scriptsRef.current = scripts;
  const durationRef = useRef<number>(duration);
  durationRef.current = duration;
  const [trackVisibility, setTrackVisibility] = useState<TrackVisibility>({
    script: true,
    caption: true,
    broll: true,
    video: true,
    audio: true,
  });

  const handleToggleTrackVisibility = useCallback((track: keyof TrackVisibility) => {
    setTrackVisibility((prev) => ({
      ...prev,
      [track]: !prev[track],
    }));
  }, []);

  const visibleCaptions = useMemo(
    () => (trackVisibility.caption ? captions : []),
    [trackVisibility.caption, captions]
  );
  const visibleBrolls = useMemo(
    () => (trackVisibility.broll ? brolls : []),
    [trackVisibility.broll, brolls]
  );
  const effectiveBgmTrack = useMemo(
    () =>
      bgmTrack
        ? trackVisibility.audio
          ? bgmTrack
          : { ...bgmTrack, muted: true }
        : null,
    [bgmTrack, trackVisibility.audio]
  );
  const effectiveNarratorTrack = useMemo(
    () =>
      narratorTrack
        ? trackVisibility.audio
          ? narratorTrack
          : { ...narratorTrack, muted: true }
        : null,
    [narratorTrack, trackVisibility.audio]
  );

  // NLE Timeline Selection & Undo/Redo History
  type TimelineSnapshot = {
    scripts: ScriptItem[];
    brolls: BrollItem[];
    captions: CaptionItem[];
    videoClips: VideoClip[];
    overlayVideoTracks: OverlayVideoTrack[];
    duration: number;
  };
  const [selectedTimelineItems, setSelectedTimelineItems] = useState<TimelineSelection[]>([]);
  const selectedTimelineItem =
    selectedTimelineItems.length > 0
      ? selectedTimelineItems[selectedTimelineItems.length - 1]
      : null;
  const setSelectedTimelineItem = useCallback((item: TimelineSelection | null) => {
    setSelectedTimelineItems(item ? [item] : []);
  }, []);
  const [activeLibraryDragKind, setActiveLibraryDragKind] = useState<LibraryDragPayload['kind'] | null>(null);
  const [undoStack, setUndoStack] = useState<TimelineSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<TimelineSnapshot[]>([]);
  const latestPersistedDataRef = useRef<PersistedProjectData | null>(null);


  // AI Director Logs State
  const [actionLogs, setActionLogs] = useState<DirectorActionLog[]>([
    {
      id: 'init-log',
      timestamp: 'Baru saja',
      command: 'Inisialisasi Project AI Director',
      actionSummary: 'Proyek dimuat dengan preset sinematik Teal & Orange dan subtitle dinamis.',
      directorTip: 'Gunakan suara untuk perintah seperti "Potong hening", "Ubah ke 9:16", atau "Beri B-roll cyber".',
      source: 'text',
    },
  ]);

  // Command Processing States
  const [isProcessingCommand, setIsProcessingCommand] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Mobile Workspace Active Tab ('director' | 'studio' | 'timeline')
  const [mobileTab, setMobileTab] = useState<'director' | 'studio' | 'timeline'>('director');

  // Desktop CapCut Workspace Mode ('default' | 'vertical') persisted in localStorage
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayoutMode>(() => {
    try {
      const saved = localStorage.getItem('obee_workspace_layout');
      if (saved === 'vertical' || saved === 'default') return saved;
    } catch {
      // ignore storage errors
    }
    return 'default';
  });

  const handleChangeWorkspaceLayout = useCallback((mode: WorkspaceLayoutMode) => {
    setWorkspaceLayout(mode);
    try {
      localStorage.setItem('obee_workspace_layout', mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  // AI Motion Explainer Project State (Free-tier Prompt-to-Explainer)
  const [explainerProject, setExplainerProject] = useState<ExplainerProject | null>(null);

  // Modals
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isArchitectureOpen, setIsArchitectureOpen] = useState(false);
  const [isRecorderOpen, setIsRecorderOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isExplainerOpen, setIsExplainerOpen] = useState(false);
  const [isDocBrollOpen, setIsDocBrollOpen] = useState(false);
  const [isCharacterStudioOpen, setIsCharacterStudioOpen] = useState(false);
  const [characterStudioInitialTab, setCharacterStudioInitialTab] = useState<'scene' | 'character'>('scene');
  const [activeStudioBrand, setActiveStudioBrand] = useState<string>('Kaidah Kerja');
  const [brollModalInitialScript, setBrollModalInitialScript] = useState<string>('');
  const [brollModalInitialAccent, setBrollModalInitialAccent] = useState<string>('');
  const [explainerInitialPrompt, setExplainerInitialPrompt] = useState<string>('');
  const [explainerInitialRatio, setExplainerInitialRatio] = useState<AspectRatio | undefined>(
    undefined
  );
  const [marketeamItems, setMarketeamItems] = useState<MarketeamPayload[]>([]);
  const [marketeamActiveIndex, setMarketeamActiveIndex] = useState<number>(0);

  // Sync studio brand automatically whenever MARKETEAM payload provides a brand
  useEffect(() => {
    const incomingBrand = (marketeamItems[marketeamActiveIndex]?.brand || '').trim();
    if (incomingBrand) {
      setActiveStudioBrand(incomingBrand);
    }
  }, [marketeamItems, marketeamActiveIndex]);

  const handleOpenCharacterStudio = useCallback((tab: 'scene' | 'character' = 'scene') => {
    setCharacterStudioInitialTab(tab);
    setIsCharacterStudioOpen(true);
  }, []);
  const [showSafeZone916, setShowSafeZone916] = useState<boolean>(false);
  const [editingBroll, setEditingBroll] = useState<BrollItem | null>(null);
  const [editingCaption, setEditingCaption] = useState<CaptionItem | null>(null);
  const [editingScript, setEditingScript] = useState<ScriptItem | null>(null);

  // Firebase Auth & Isolated Multi-Project Cloud Sync State
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectRecord[]>([]);
  const [activeCloudProjectId, setActiveCloudProjectId] = useState<string | null>(null);
  const [activeCloudProjectVersion, setActiveCloudProjectVersion] = useState<number>(1);
  const [isLoadingCloudProjects, setIsLoadingCloudProjects] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'conflict' | 'error'
  >('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [authErrorDetail, setAuthErrorDetail] = useState<ParsedAuthError | null>(null);
  const [cloudConflictInfo, setCloudConflictInfo] = useState<CloudConflictInfo | null>(null);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const lastSyncedCloudFingerprintRef = useRef<string>('');
  const isCloudSyncInFlightRef = useRef<boolean>(false);

  // CapCut-Style Local Multi-Project Library State
  const [isProjectsHubOpen, setIsProjectsHubOpen] = useState(false);
  const [activeLocalProjectId, setActiveLocalProjectIdState] = useState<string | null>(null);
  const activeLocalProjectIdRef = useRef<string | null>(null);
  const [localProjects, setLocalProjects] = useState<LocalProjectSummary[]>([]);
  const [localStorageTotalBytes, setLocalStorageTotalBytes] = useState<number>(0);

  const setActiveLocalProject = useCallback((id: string | null) => {
    activeLocalProjectIdRef.current = id;
    setActiveLocalProjectIdState(id);
    setActiveLocalProjectId(id);
  }, []);

  const refreshLocalProjectsList = useCallback(async () => {
    const [list, summary] = await Promise.all([
      listLocalProjects(),
      getWorkspaceStorageSummary(),
    ]);
    setLocalProjects(list);
    setLocalStorageTotalBytes(summary.totalBytes);
  }, []);

  const ensureActiveLocalProjectId = useCallback((): string => {
    if (activeLocalProjectIdRef.current) return activeLocalProjectIdRef.current;
    const freshId = createLocalProjectId();
    setActiveLocalProject(freshId);
    return freshId;
  }, [setActiveLocalProject]);

  // Editable Raw Transcript State (extracted from all V1 timeline video clips)
  const [rawTranscript, setRawTranscript] = useState<string>('');
  const [transcriptSpan, setTranscriptSpan] = useState<{
    startOffsetSec: number;
    durationSec: number;
    clipCount: number;
  } | null>(null);

  // Shared Canvas, Video & Audio Refs for Export
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const getExportVideoElementsRef = useRef<(() => HTMLVideoElement[]) | null>(null);
  const onExportFrameRenderedRef = useRef<((elapsedSec: number) => void) | null>(null);
  const workspaceGridRef = useRef<HTMLDivElement>(null);

  // Active Brand Accent & Optional Safe-Zone Brand Watermark
  const activeMarketeamItem = marketeamItems[marketeamActiveIndex] || null;
  const activeBrandAccentColor = activeMarketeamItem?.brandColor || undefined;
  const [brandWatermark, setBrandWatermark] = useState<BrandWatermarkSettings>({
    enabled: false,
    text: '@kaidahkerja',
    position: 'top',
  });
  const lastAutoWatermarkHandleRef = useRef<string>('@kaidahkerja');

  useEffect(() => {
    const nextHandle = deriveBrandWatermarkHandle(activeMarketeamItem?.brand);
    if (!nextHandle) return;
    setBrandWatermark((prev) => {
      const shouldAutoSync =
        !prev.text.trim() || prev.text.trim() === lastAutoWatermarkHandleRef.current;
      lastAutoWatermarkHandleRef.current = nextHandle;
      if (!shouldAutoSync) return prev;
      return { ...prev, text: nextHandle };
    });
  }, [activeMarketeamItem?.brand]);

  // Effective timeline duration always guarantees full narration (+0.5s buffer) so audio is never cut off
  const effectiveDuration = useMemo(
    () =>
      computeEffectiveTimelineDuration({
        duration,
        videoClips,
        overlayVideoTracks,
        narratorTrack: effectiveNarratorTrack,
        explainerProject,
        captions: visibleCaptions,
        brolls: visibleBrolls,
      }),
    [
      duration,
      videoClips,
      overlayVideoTracks,
      effectiveNarratorTrack,
      explainerProject,
      visibleCaptions,
      visibleBrolls,
    ]
  );

  useEffect(() => {
    if (narratorTrack?.url && !narratorTrack.muted && narratorTrack.duration > 0) {
      const minNeeded = Number(
        ((narratorTrack.startSec || 0) + narratorTrack.duration + 0.5).toFixed(2)
      );
      if (minNeeded > duration + 0.05) {
        setDuration(minNeeded);
      }
    }
  }, [
    narratorTrack?.url,
    narratorTrack?.muted,
    narratorTrack?.startSec,
    narratorTrack?.duration,
    duration,
  ]);

  const handleVideoDurationChange = useCallback(
    (newDur: number) => {
      if (!Number.isFinite(newDur) || newDur <= 0) return;
      const narratorMin =
        narratorTrack?.url && !narratorTrack.muted && narratorTrack.duration > 0
          ? (narratorTrack.startSec || 0) + narratorTrack.duration + 0.5
          : 0;
      const captionsMax = captions.reduce((acc, c) => Math.max(acc, c.endSec || 0), 0);
      const safeDur = Number(Math.max(newDur, narratorMin, captionsMax).toFixed(2));
      setDuration(safeDur);
    },
    [narratorTrack, captions]
  );

  // Active Export Mode State (upgrades canvas resolution + bakes color filters + unmutes audio during render)
  const [exportQualityOverride, setExportQualityOverride] = useState<PreviewQuality | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportEndedSignal, setExportEndedSignal] = useState<number>(0);

  const handleStartExportMode = useCallback((quality: PreviewQuality) => {
    setExportQualityOverride(quality);
    setIsExportingVideo(true);
  }, []);

  const handleEndExportMode = useCallback(() => {
    setExportQualityOverride(null);
    setIsExportingVideo(false);
  }, []);

  const handleExportPlaybackEnded = useCallback(() => {
    setExportEndedSignal((n) => n + 1);
  }, []);

  const handlePanelResetNotice = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 2500);
  }, []);

  const { panelSizes, activeResizeHandle, startResize, resetHandle } = useWorkspacePanelSizes(
    workspaceGridRef,
    handlePanelResetNotice
  );

  // Helper: build balanced, synced captions from explainer slides (no orphan single words)
  const buildExplainerCaptions = useCallback((project: ExplainerProject): CaptionItem[] => {
    const items: CaptionItem[] = [];
    project.slides.forEach((slide, sIdx) => {
      const text = slide.narration.trim();
      if (!text) return;
      const words = text.split(/\s+/);
      const slideDur = Math.max(0.8, slide.endSec - slide.startSec);

      // Distribute words evenly across N balanced chunks (max ~7 words per chunk)
      const chunkCount = Math.max(1, Math.ceil(words.length / 7));
      const baseSize = Math.floor(words.length / chunkCount);
      const remainder = words.length % chunkCount;
      const chunks: string[] = [];
      let idx = 0;
      for (let c = 0; c < chunkCount; c++) {
        const size = baseSize + (c < remainder ? 1 : 0);
        chunks.push(words.slice(idx, idx + size).join(' '));
        idx += size;
      }

      // Weight each chunk by spoken character + punctuation length
      const weights = chunks.map((ch) => {
        const pauses = (ch.match(/[.,!?;:]/g) || []).length * 6;
        return Math.max(6, ch.length + pauses);
      });
      const totalWeight = weights.reduce((a, b) => a + b, 0);

      let cursor = slide.startSec;
      chunks.forEach((chunk, cIdx) => {
        const segDur = (weights[cIdx] / totalWeight) * slideDur;
        const startSec = Number(cursor.toFixed(2));
        cursor += segDur;
        const endSec =
          cIdx === chunks.length - 1 ? slide.endSec : Number(cursor.toFixed(2));
        items.push({
          id: `exp-cap-${sIdx}-${cIdx}-${Date.now()}`,
          text: chunk,
          startSec,
          endSec,
          style: 'clean-minimal',
          color: slide.accentColor || '#38bdf8',
        });
      });
    });
    return items;
  }, []);

  // Apply generated AI Motion Explainer directly to the editor timeline
  const handleApplyExplainer = useCallback(
    (
      project: ExplainerProject,
      options: {
        aspectRatio: AspectRatio;
        compositionMode: 'fullscreen' | 'split-presenter';
        audioWarning?: string | null;
      }
    ) => {
      setExplainerProject(project);
      setAspectRatio(options.aspectRatio);
      setDuration(project.totalDuration);
      setCurrentTime(0);
      setIsPlaying(false);
      setBrolls([]);
      setStickers([]);
      setZoomKeyframes([]);
      setCaptions(buildExplainerCaptions(project));

      // Persist AI Explainer voiceover WAV blob in IndexedDB if available
      if (project.audioUrl && project.audioUrl.startsWith('blob:')) {
        const audioId = `explainer-audio-${Date.now()}`;
        explainerAudioMediaIdRef.current = audioId;
        fetch(project.audioUrl)
          .then((res) => res.blob())
          .then((blob) => saveMediaBlob(audioId, blob, `${project.title}.wav`))
          .catch(() => {});
      } else {
        explainerAudioMediaIdRef.current = undefined;
      }

      if (options.compositionMode === 'split-presenter') {
        setLayoutSettings((prev) => ({
          ...prev,
          type: options.aspectRatio === '9:16' ? 'split-vertical' : 'split-horizontal',
          splitRatio: 0.42,
          swapSlots: false,
        }));
      } else {
        setLayoutSettings((prev) => ({
          ...prev,
          type: 'solo',
          swapSlots: false,
        }));
      }

      setActionLogs((prev) => [
        {
          id: `explainer-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          command: `AI Motion Explainer: ${project.title}`,
          actionSummary: options.audioWarning
            ? `Berhasil membuat ${project.slides.length} slide animasi (${options.audioWarning})`
            : `Berhasil membuat ${project.slides.length} slide animasi + suara narator AI (${project.voiceName}) dan subtitle otomatis.`,
          directorTip:
            'Klik Play untuk melihat animasi & mendengar suara AI. Anda juga bisa menggabungkannya dengan rekaman presenter di tab Template Layout.',
          source: 'text',
        },
        ...prev,
      ]);
    },
    [buildExplainerCaptions]
  );

  // Rescale explainer slides & captions tightly to actual spoken WAV duration (weighted by syllables/characters + punctuation)
  const handleExplainerAudioDuration = useCallback(
    (actualAudioSec: number) => {
      if (!actualAudioSec || !Number.isFinite(actualAudioSec) || actualAudioSec < 1) return;
      setExplainerProject((prev) => {
        if (!prev || !prev.active || prev.slides.length === 0) return prev;
        if (Math.abs(prev.totalDuration - actualAudioSec) < 0.15) return prev;

        const targetTotal = Number(actualAudioSec.toFixed(2));
        const spokenWeights = prev.slides.map((s) => {
          const txt = s.narration.trim();
          const commaPauses = (txt.match(/[,;:]/g) || []).length * 5;
          const sentencePauses = (txt.match(/[.!?]/g) || []).length * 9;
          return Math.max(12, txt.length + commaPauses + sentencePauses);
        });
        const totalWeight = spokenWeights.reduce((acc, n) => acc + n, 0);

        let cursor = 0;
        const rescaledSlides = prev.slides.map((slide, idx) => {
          const share = (spokenWeights[idx] / totalWeight) * targetTotal;
          const startSec = Number(cursor.toFixed(2));
          cursor += share;
          const endSec =
            idx === prev.slides.length - 1 ? targetTotal : Number(cursor.toFixed(2));
          return { ...slide, startSec, endSec };
        });

        const updated: ExplainerProject = {
          ...prev,
          slides: rescaledSlides,
          totalDuration: targetTotal,
        };
        setDuration(targetTotal);
        setCaptions(buildExplainerCaptions(updated));
        return updated;
      });
    },
    [buildExplainerCaptions]
  );

  const handleUpdateExplainer = useCallback(
    (updated: ExplainerProject | null) => {
      setExplainerProject(updated);
      if (updated) {
        setCaptions(buildExplainerCaptions(updated));
      } else {
        setLayoutSettings((prev) => ({ ...prev, type: 'solo' }));
      }
    },
    [buildExplainerCaptions]
  );

  // Switch Project
  const handleSelectProject = (project: SampleProject) => {
    if (marketeamAutoVoAbortRef.current) {
      marketeamAutoVoAbortRef.current.abort();
      marketeamAutoVoAbortRef.current = null;
      marketeamAutoVoActiveJobRef.current = null;
      setMarketeamAutoVoState({
        status: 'idle',
        targetProjectId: null,
        targetLocalProjectId: null,
      });
    }
    setExplainerProject(null);
    setCurrentProject(project);
    setVideoUrl(project.videoUrl);
    setAspectRatio(project.aspectRatio);
    setFilterSettings(project.defaultFilter || FILTER_PRESETS.none);
    setCaptions(project.defaultCaptions || []);
    setBrolls(project.defaultBroll || []);
    setScripts([]);
    setOverlayVideoTracks([]);
    setDuration(project.duration || 15);
    setVideoClips([
      {
        id: `clip-${project.id}`,
        sourceUrl: project.videoUrl,
        title: project.title,
        startSec: 0,
        duration: project.duration || 15,
        sourceStartSec: 0,
        sourceDuration: project.duration || 15,
        speed: 1,
        volume: 1,
        muted: false,
      },
    ]);
    setCurrentTime(0);
    setIsPlaying(false);
    setActionLogs((prev) => [
      {
        id: `switch-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        command: `Buka template: ${project.title}`,
        actionSummary: `Memuat media dan komposisi ${project.category}.`,
        directorTip: 'Sesuaikan subtitle dan rasio aspek sesuai platform tujuan.',
        source: 'text',
      },
      ...prev,
    ]);
  };

  // Upload Multiple Custom User Videos at once (and persist raw files in IndexedDB)
  const handleUploadCustomVideos = async (
    files: File[],
    options?: { targetLocalProjectId?: string; freshProject?: boolean }
  ) => {
    if (!files || files.length === 0) return;

    setStatusMessage(`Memproses & menyimpan ${files.length} video terpilih...`);
    setIsProcessingCommand(true);

    try {
      const newClips: VideoClip[] = [];
      let cumulativeTime = 0;
      let detectedAspectRatio: AspectRatio | null = null;

      let mediaSaveFailures = 0;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const url = URL.createObjectURL(file);
        const mediaId = `media-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;

        // Save owned binary copy into browser IndexedDB so it survives hard refresh (Ctrl+Shift+R)
        const savedMediaOk = await saveMediaBlob(mediaId, file, file.name);
        if (!savedMediaOk) {
          mediaSaveFailures += 1;
        }

        // Calculate actual duration & natural aspect ratio via hidden video element
        const meta = await new Promise<{ dur: number; width: number; height: number }>((resolve) => {
          const tempVid = document.createElement('video');
          tempVid.preload = 'metadata';
          tempVid.src = url;
          tempVid.onloadedmetadata = () => {
            resolve({
              dur: tempVid.duration > 0 && Number.isFinite(tempVid.duration) ? tempVid.duration : 10,
              width: tempVid.videoWidth || 0,
              height: tempVid.videoHeight || 0,
            });
          };
          tempVid.onerror = () => {
            resolve({ dur: 10, width: 0, height: 0 });
          };
        });

        if (i === 0 && meta.width > 0 && meta.height > 0) {
          if (meta.height > meta.width * 1.15) {
            detectedAspectRatio = '9:16';
          } else if (Math.abs(meta.width - meta.height) <= meta.width * 0.1) {
            detectedAspectRatio = '1:1';
          } else {
            detectedAspectRatio = '16:9';
          }
        }

        newClips.push({
          id: `clip-${Date.now()}-${i}`,
          mediaId,
          sourceUrl: url,
          title: file.name.replace(/\.[^/.]+$/, '').slice(0, 28),
          startSec: cumulativeTime,
          duration: meta.dur,
          sourceStartSec: 0,
          sourceDuration: meta.dur,
          speed: 1,
          volume: 1,
          muted: false,
        });

        cumulativeTime += meta.dur;
      }

      const totalDuration = cumulativeTime;
      const keepExplainerSplit = Boolean(
        !options?.freshProject && explainerProject?.active && layoutSettings.type !== 'solo'
      );
      const keepScriptAndCaptions = Boolean(
        !options?.freshProject &&
          videoClips.length === 0 &&
          (scripts.length > 0 || captions.length > 0)
      );
      const narratorMinDuration =
        !options?.freshProject &&
        narratorTrack?.url &&
        !narratorTrack.muted &&
        narratorTrack.duration > 0
          ? (narratorTrack.startSec || 0) + narratorTrack.duration + 0.5
          : 0;
      const existingCaptionsEnd = keepScriptAndCaptions
        ? captions.reduce((acc, c) => Math.max(acc, c.endSec || 0), 0)
        : 0;
      const effectiveUploadDuration = Number(
        Math.max(totalDuration, narratorMinDuration, existingCaptionsEnd).toFixed(2)
      );
      const nextRatio = detectedAspectRatio || aspectRatio;
      const projectTitle =
        files.length === 1
          ? newClips[0].title
          : `${files.length} Video (${newClips[0].title.slice(0, 14)})`;

      setVideoClips(newClips);
      setVideoUrl(newClips[0].sourceUrl);
      if (detectedAspectRatio) {
        setAspectRatio(detectedAspectRatio);
      }
      if (!keepExplainerSplit) {
        setExplainerProject(null);
        explainerAudioMediaIdRef.current = undefined;
        setDuration(effectiveUploadDuration);
        if (!keepScriptAndCaptions) {
          setCaptions([]);
        }
      }
      if (options?.freshProject) {
        setScripts([]);
        setOverlayVideoTracks([]);
        setStickers([]);
        setBgmTrack(null);
        setNarratorTrack(null);
        setAudioDucking(false);
        setRawTranscript('');
        setTranscriptSpan(null);
      }
      setCurrentTime(0);
      setIsPlaying(false);
      setBrolls([]);
      setZoomKeyframes([]);

      const nextProject: SampleProject = {
        id:
          !options?.freshProject && currentProject.id.startsWith('proj-mt-')
            ? currentProject.id
            : `custom-multi-${Date.now()}`,
        title: projectTitle,
        category: 'Proyek Lokal',
        aspectRatio: nextRatio,
        videoUrl: newClips[0].sourceUrl,
        duration: effectiveUploadDuration,
        thumbnail: '',
        defaultFilter: options?.freshProject ? FILTER_PRESETS.none : filterSettings,
        defaultCaptions: [],
        defaultBroll: [],
      };
      setCurrentProject(nextProject);

      const targetLocalId = options?.targetLocalProjectId || ensureActiveLocalProjectId();
      if (options?.targetLocalProjectId) {
        setActiveLocalProject(options.targetLocalProjectId);
      }

      // Capture compact JPEG thumbnail from the first video clip for the Projects Hub card
      const thumbDataUrl = await captureVideoThumbnailDataUrl(newClips[0].sourceUrl);

      // Immediately commit snapshot to Multi-Project IndexedDB + sync localStorage shadow
      const snapshotPayload: PersistedProjectData = {
        currentProject: nextProject,
        aspectRatio: nextRatio,
        duration: keepExplainerSplit ? duration : effectiveUploadDuration,
        previewQuality,
        layoutSettings: options?.freshProject ? DEFAULT_LAYOUT_SETTINGS : layoutSettings,
        filterSettings: options?.freshProject ? FILTER_PRESETS.none : filterSettings,
        projectTheme,
        videoClips: newClips,
        overlayVideoTracks: options?.freshProject ? [] : overlayVideoTracks,
        captions: keepExplainerSplit || keepScriptAndCaptions ? captions : [],
        brolls: [],
        scripts: options?.freshProject ? [] : scripts,
        stickers: options?.freshProject ? [] : stickers,
        zoomKeyframes: [],
        audioDucking: options?.freshProject ? false : audioDucking,
        bgmTrack: options?.freshProject ? null : bgmTrack,
        narratorTrack: options?.freshProject ? null : narratorTrack,
        explainerProject: keepExplainerSplit ? explainerProject : null,
        explainerAudioMediaId: explainerAudioMediaIdRef.current,
        rawTranscript: options?.freshProject ? '' : rawTranscript,
        transcriptSpan: options?.freshProject ? null : transcriptSpan,
        trackVisibility,
      };
      saveProjectShadowSync(snapshotPayload);
      const immediateSave = await saveLocalProject(targetLocalId, snapshotPayload, {
        title: nextProject.title,
        thumbnailDataUrl: thumbDataUrl,
        cloudProjectId: options?.freshProject ? null : activeCloudProjectId,
      });
      if (immediateSave.ok) {
        setLastSavedAt(immediateSave.savedAt);
        setSaveStatus('saved');
      }
      if (mediaSaveFailures > 0) {
        setStatusMessage(
          `Peringatan: ${mediaSaveFailures} file video terlalu besar untuk cache browser, tapi tetap siap diedit di sesi ini.`
        );
      }

      // Reference-counted cleanup: ONLY remove blobs unreferenced across ALL saved local projects (active + Trash)
      const activeIds = collectProjectMediaIds(snapshotPayload);
      await pruneUnreferencedMediaBlobsAcrossAllProjects(activeIds).catch(() => {});
      await refreshLocalProjectsList();

      setActionLogs((prev) => [
        {
          id: `upload-multi-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          command: `Unggah ${files.length} Video Sekaligus`,
          actionSummary: `Berhasil memuat & menyimpan ${files.length} klip video (${totalDuration.toFixed(1)} dtk) ke penyimpanan lokal browser.`,
          directorTip: 'Footage otomatis tersimpan di browser agar tidak hilang saat halaman di-refresh.',
          source: 'text',
        },
        ...prev,
      ]);
    } catch (err) {
      console.error('Error processing multi-video upload:', err);
    } finally {
      setIsProcessingCommand(false);
      setStatusMessage('');
    }
  };

  // Upload Single Custom User Video fallback
  const handleUploadCustomVideo = (file: File) => {
    handleUploadCustomVideos([file]);
  };

  // Commit current timeline state to Undo history
  const commitTimelineHistory = useCallback(() => {
    const snap: TimelineSnapshot = {
      scripts: scripts.map((s) => ({ ...s })),
      brolls: brolls.map((b) => ({ ...b })),
      captions: captions.map((c) => ({ ...c })),
      videoClips: videoClips.map((v) => ({ ...v })),
      overlayVideoTracks: overlayVideoTracks.map((tr) => ({
        ...tr,
        clips: (tr.clips || []).map((c) => ({ ...c })),
      })),
      duration,
    };
    setUndoStack((prev) => [...prev.slice(-29), snap]);
    setRedoStack([]);
  }, [scripts, brolls, captions, videoClips, overlayVideoTracks, duration]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r.slice(-29),
        {
          scripts: scripts.map((s) => ({ ...s })),
          brolls: brolls.map((b) => ({ ...b })),
          captions: captions.map((c) => ({ ...c })),
          videoClips: videoClips.map((v) => ({ ...v })),
          overlayVideoTracks: overlayVideoTracks.map((tr) => ({
            ...tr,
            clips: (tr.clips || []).map((c) => ({ ...c })),
          })),
          duration,
        },
      ]);
      setScripts(last.scripts);
      setBrolls(last.brolls);
      setCaptions(last.captions);
      setVideoClips(last.videoClips);
      setOverlayVideoTracks(last.overlayVideoTracks || []);
      setDuration(last.duration);
      setSelectedTimelineItem(null);
      return prev.slice(0, -1);
    });
  }, [scripts, brolls, captions, videoClips, overlayVideoTracks, duration]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u.slice(-29),
        {
          scripts: scripts.map((s) => ({ ...s })),
          brolls: brolls.map((b) => ({ ...b })),
          captions: captions.map((c) => ({ ...c })),
          videoClips: videoClips.map((v) => ({ ...v })),
          overlayVideoTracks: overlayVideoTracks.map((tr) => ({
            ...tr,
            clips: (tr.clips || []).map((c) => ({ ...c })),
          })),
          duration,
        },
      ]);
      setScripts(next.scripts);
      setBrolls(next.brolls);
      setCaptions(next.captions);
      setVideoClips(next.videoClips);
      setOverlayVideoTracks(next.overlayVideoTracks || []);
      setDuration(next.duration);
      setSelectedTimelineItem(null);
      return prev.slice(0, -1);
    });
  }, [scripts, brolls, captions, videoClips, overlayVideoTracks, duration]);

  // Multi-Track Upper Video (V2, V3, ...) Management Handlers
  const handleAddOverlayVideoTrack = useCallback(
    (initialMode: OverlayVideoDisplayMode = 'split-top-bottom') => {
      if (overlayVideoTracks.length >= 4) {
        setStatusMessage('Maksimal 4 track video tambahan (V2–V5) agar performa tetap lancar.');
        setTimeout(() => setStatusMessage(''), 3200);
        return;
      }
      commitTimelineHistory();
      const nextNum = overlayVideoTracks.length + 2;
      const newTrack: OverlayVideoTrack = {
        id: `vtrack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `V${nextNum} Video`,
        displayMode: initialMode,
        visible: true,
        muted: false,
        splitRatio: 0.5,
        swapSplit: false,
        showDivider: true,
        pipScale: 0.36,
        pipPosition: 'top-right',
        opacity: 1,
        clips: [],
      };
      setOverlayVideoTracks((prev) => [...prev, newTrack]);
      setStatusMessage(
        `Track ${newTrack.name} ditambahkan di atas V1. Klik + pada ${newTrack.name} untuk unggah footage (Split Atas-Bawah / Overlay / PiP).`
      );
      setTimeout(() => setStatusMessage(''), 4200);
    },
    [overlayVideoTracks.length, commitTimelineHistory]
  );

  const handleRemoveOverlayVideoTrack = useCallback(
    (trackId: string) => {
      commitTimelineHistory();
      setOverlayVideoTracks((prev) =>
        prev
          .filter((tr) => tr.id !== trackId)
          .map((tr, idx) => ({ ...tr, name: `V${idx + 2} Video` }))
      );
      setSelectedTimelineItems((prev) =>
        prev.filter((item) => !(item.track === 'overlay-video' && item.trackId === trackId))
      );
      setStatusMessage('Track video tambahan dihapus (Ctrl+Z untuk batal).');
      setTimeout(() => setStatusMessage(''), 2800);
    },
    [commitTimelineHistory]
  );

  const handleUpdateOverlayVideoTrack = useCallback(
    (trackId: string, patch: Partial<OverlayVideoTrack>) => {
      setOverlayVideoTracks((prev) =>
        prev.map((tr) => (tr.id === trackId ? { ...tr, ...patch } : tr))
      );
    },
    []
  );

  const handleUpdateOverlayTrackClips = useCallback(
    (trackId: string, nextClips: VideoClip[]) => {
      setOverlayVideoTracks((prev) =>
        prev.map((tr) => (tr.id === trackId ? { ...tr, clips: nextClips } : tr))
      );
      const maxEnd = nextClips.reduce((acc, c) => Math.max(acc, c.startSec + c.duration), 0);
      if (maxEnd > duration) {
        setDuration(Number(maxEnd.toFixed(2)));
      }
    },
    [duration]
  );

  const handleDeleteOverlayClip = useCallback(
    (trackId: string, clipId: string) => {
      commitTimelineHistory();
      setOverlayVideoTracks((prev) =>
        prev.map((tr) =>
          tr.id === trackId
            ? { ...tr, clips: tr.clips.filter((c) => c.id !== clipId) }
            : tr
        )
      );
      setSelectedTimelineItems((prev) =>
        prev.filter((item) => !(item.track === 'overlay-video' && item.id === clipId))
      );
    },
    [commitTimelineHistory]
  );

  const handleUploadOverlayTrackVideos = useCallback(
    async (trackId: string, files: File[], insertAtSec?: number) => {
      if (!files || files.length === 0) return;
      const targetTrack = overlayVideoTracks.find((tr) => tr.id === trackId);
      if (!targetTrack) return;

      setStatusMessage(`Memuat ${files.length} footage ke ${targetTrack.name}...`);
      setIsProcessingCommand(true);
      try {
        const addedClips: VideoClip[] = [];
        let cursor = Number(Math.max(0, insertAtSec ?? currentTime).toFixed(2));

        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const url = URL.createObjectURL(file);
          const mediaId = `media-ov-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;
          await saveMediaBlob(mediaId, file, file.name);

          const metaDur = await new Promise<number>((resolve) => {
            const tempVid = document.createElement('video');
            tempVid.preload = 'metadata';
            tempVid.src = url;
            tempVid.onloadedmetadata = () => {
              resolve(tempVid.duration > 0 && Number.isFinite(tempVid.duration) ? tempVid.duration : 8);
            };
            tempVid.onerror = () => resolve(8);
          });

          const clipDur = Number(Math.max(0.5, metaDur).toFixed(2));
          addedClips.push({
            id: `ov-clip-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            mediaId,
            sourceUrl: url,
            title: file.name.replace(/\.[^/.]+$/, '').slice(0, 28),
            startSec: cursor,
            duration: clipDur,
            sourceStartSec: 0,
            sourceDuration: clipDur,
            speed: 1,
            volume: 1,
            muted: false,
          });
          cursor = Number((cursor + clipDur).toFixed(2));
        }

        commitTimelineHistory();
        setOverlayVideoTracks((prev) =>
          prev.map((tr) =>
            tr.id === trackId ? { ...tr, clips: [...tr.clips, ...addedClips] } : tr
          )
        );
        if (cursor > duration) {
          setDuration(cursor);
        }
        if (addedClips[0]) {
          setSelectedTimelineItem({
            track: 'overlay-video',
            id: addedClips[0].id,
            trackId,
          });
        }
        setStatusMessage(
          `${addedClips.length} footage ditambahkan ke ${targetTrack.name} (${
            targetTrack.displayMode === 'split-top-bottom'
              ? 'Split Atas-Bawah'
              : targetTrack.displayMode === 'pip'
              ? 'PiP'
              : 'Overlay'
          }).`
        );
        setTimeout(() => setStatusMessage(''), 3800);
      } catch (err) {
        console.error('[App] Failed to upload overlay track video:', err);
      } finally {
        setIsProcessingCommand(false);
      }
    },
    [overlayVideoTracks, currentTime, duration, commitTimelineHistory, setSelectedTimelineItem]
  );

  const handleDropLibraryMediaToOverlayTrack = useCallback(
    (
      trackId: string,
      payload: Extract<LibraryDragPayload, { kind: 'media' }>,
      dropTimeSec: number
    ) => {
      const targetTrack = overlayVideoTracks.find((tr) => tr.id === trackId);
      if (!targetTrack) return;
      const sourceMatch = videoClips.find((c) => c.id === payload.clipId);
      const clipDur = Number(Math.max(1, payload.sourceDuration || sourceMatch?.duration || 8).toFixed(2));
      const startAt = Number(Math.max(0, dropTimeSec).toFixed(2));
      const newClip: VideoClip = {
        id: `ov-drop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        mediaId: sourceMatch?.mediaId,
        sourceUrl: payload.sourceUrl,
        title: payload.title,
        startSec: startAt,
        duration: clipDur,
        sourceStartSec: 0,
        sourceDuration: clipDur,
        speed: 1,
        volume: 1,
        muted: false,
      };
      commitTimelineHistory();
      setOverlayVideoTracks((prev) =>
        prev.map((tr) =>
          tr.id === trackId ? { ...tr, clips: [...tr.clips, newClip] } : tr
        )
      );
      if (startAt + clipDur > duration) {
        setDuration(Number((startAt + clipDur).toFixed(2)));
      }
      setSelectedTimelineItem({ track: 'overlay-video', id: newClip.id, trackId });
      setStatusMessage(`"${payload.title}" diletakkan di ${targetTrack.name} (${startAt.toFixed(1)}s).`);
      setTimeout(() => setStatusMessage(''), 3200);
    },
    [overlayVideoTracks, videoClips, duration, commitTimelineHistory, setSelectedTimelineItem]
  );

  // Recalculate contiguous videoClips sequence after trim or split
  const handleUpdateVideoClips = useCallback(
    (nextClips: VideoClip[]) => {
      let cum = 0;
      const recalculated = nextClips.map((c) => {
        const updated = { ...c, startSec: Number(cum.toFixed(2)) };
        cum += c.duration;
        return updated;
      });
      const narratorMin =
        narratorTrack?.url && !narratorTrack.muted && narratorTrack.duration > 0
          ? (narratorTrack.startSec || 0) + narratorTrack.duration + 0.5
          : 0;
      const total = Number(Math.max(1, cum, narratorMin).toFixed(2));
      setVideoClips(recalculated);
      setDuration(total);
      if (currentTime > total) {
        setCurrentTime(Math.max(0, total - 0.1));
      }
    },
    [currentTime, narratorTrack]
  );

  // Delete a clip from multi-clip sequence
  const handleDeleteClip = (clipId: string) => {
    if (videoClips.length <= 1) return;
    commitTimelineHistory();
    const filtered = videoClips.filter((c) => c.id !== clipId);
    handleUpdateVideoClips(filtered);
    if (selectedTimelineItem?.track === 'video' && selectedTimelineItem.id === clipId) {
      setSelectedTimelineItem(null);
    }
  };

  // Toggle Play
  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  // REAL Split at Playhead (splits selected clip, or whichever B-Roll / Caption / Video clip spans currentTime)
  const handleSplitAtPlayhead = useCallback(
    (selection: TimelineSelection | null) => {
      const t = Number(currentTime.toFixed(2));
      const MIN_PART = 0.35;

      // Helper to split a specific B-Roll
      const trySplitBroll = (targetId?: string): boolean => {
        const target = targetId
          ? brolls.find((b) => b.id === targetId)
          : brolls.find((b) => t > b.startSec + MIN_PART && t < b.startSec + b.duration - MIN_PART);
        if (!target) return false;
        const leftDur = Number((t - target.startSec).toFixed(2));
        const rightDur = Number((target.startSec + target.duration - t).toFixed(2));
        if (leftDur < MIN_PART || rightDur < MIN_PART) return false;

        commitTimelineHistory();
        const partA: BrollItem = { ...target, duration: leftDur };
        const partB: BrollItem = {
          ...target,
          id: `${target.id}-split-${Date.now()}`,
          startSec: t,
          duration: rightDur,
        };
        setBrolls((prev) => prev.flatMap((b) => (b.id === target.id ? [partA, partB] : [b])));
        setSelectedTimelineItem({ track: 'broll', id: partB.id });
        setStatusMessage(`B-Roll "${target.title}" dipotong pada ${t.toFixed(1)}s`);
        setTimeout(() => setStatusMessage(''), 3000);
        return true;
      };

      // Helper to split a specific Caption
      const trySplitCaption = (targetId?: string): boolean => {
        const target = targetId
          ? captions.find((c) => c.id === targetId)
          : captions.find((c) => t > c.startSec + MIN_PART && t < c.endSec - MIN_PART);
        if (!target) return false;
        if (t - target.startSec < MIN_PART || target.endSec - t < MIN_PART) return false;

        commitTimelineHistory();
        const partA: CaptionItem = { ...target, endSec: t };
        const partB: CaptionItem = {
          ...target,
          id: `${target.id}-split-${Date.now()}`,
          startSec: t,
        };
        setCaptions((prev) => prev.flatMap((c) => (c.id === target.id ? [partA, partB] : [c])));
        setSelectedTimelineItem({ track: 'caption', id: partB.id });
        setStatusMessage(`Subtitle dipotong pada ${t.toFixed(1)}s`);
        setTimeout(() => setStatusMessage(''), 3000);
        return true;
      };

      // Helper to split a V1 Video clip
      const trySplitVideo = (targetId?: string): boolean => {
        const target = targetId
          ? videoClips.find((v) => v.id === targetId)
          : videoClips.find((v) => t > v.startSec + MIN_PART && t < v.startSec + v.duration - MIN_PART);
        if (!target) return false;
        const leftDur = Number((t - target.startSec).toFixed(2));
        const rightDur = Number((target.startSec + target.duration - t).toFixed(2));
        if (leftDur < MIN_PART || rightDur < MIN_PART) return false;

        commitTimelineHistory();
        const splitSourceTime = Number(timelineToClipSourceTime(target, t).toFixed(2));
        const splitCurveResult = isClipSpeedCurveActive(target)
          ? splitSpeedCurve(target.speedCurve!, leftDur / Math.max(0.05, target.duration))
          : null;
        const partA: VideoClip = {
          ...target,
          duration: leftDur,
          ...(splitCurveResult ? { speedCurve: splitCurveResult.left } : {}),
        };
        const partB: VideoClip = {
          ...target,
          id: `${target.id}-split-${Date.now()}`,
          startSec: t,
          duration: rightDur,
          sourceStartSec: splitSourceTime,
          ...(splitCurveResult ? { speedCurve: splitCurveResult.right } : {}),
        };
        const nextClips = videoClips.flatMap((v) => (v.id === target.id ? [partA, partB] : [v]));
        handleUpdateVideoClips(nextClips);
        setSelectedTimelineItem({ track: 'video', id: partB.id });
        setStatusMessage(`Video "${target.title}" dipotong pada ${t.toFixed(1)}s`);
        setTimeout(() => setStatusMessage(''), 3000);
        return true;
      };

      // Helper to split a specific Script clip
      const trySplitScript = (targetId?: string): boolean => {
        const target = targetId
          ? scripts.find((s) => s.id === targetId)
          : scripts.find((s) => t > s.startSec + MIN_PART && t < s.endSec - MIN_PART);
        if (!target) return false;
        if (t - target.startSec < MIN_PART || target.endSec - t < MIN_PART) return false;

        commitTimelineHistory();
        const partA: ScriptItem = { ...target, endSec: t };
        const partB: ScriptItem = {
          ...target,
          id: `${target.id}-split-${Date.now()}`,
          title: `${target.title} (2)`,
          startSec: t,
        };
        setScripts((prev) => prev.flatMap((s) => (s.id === target.id ? [partA, partB] : [s])));
        setSelectedTimelineItem({ track: 'script', id: partB.id });
        setStatusMessage(`Script "${target.title}" dipotong pada ${t.toFixed(1)}s`);
        setTimeout(() => setStatusMessage(''), 3000);
        return true;
      };

      // Helper to split an upper Overlay Video track clip (V2, V3, ...)
      const trySplitOverlayVideo = (targetId?: string, targetTrackId?: string): boolean => {
        for (const tr of overlayVideoTracks) {
          if (targetTrackId && tr.id !== targetTrackId) continue;
          const target = targetId
            ? tr.clips.find((c) => c.id === targetId)
            : tr.clips.find((c) => t > c.startSec + MIN_PART && t < c.startSec + c.duration - MIN_PART);
          if (!target) continue;
          const leftDur = Number((t - target.startSec).toFixed(2));
          const rightDur = Number((target.startSec + target.duration - t).toFixed(2));
          if (leftDur < MIN_PART || rightDur < MIN_PART) continue;

          commitTimelineHistory();
          const splitSourceTime = Number(timelineToClipSourceTime(target, t).toFixed(2));
          const partA: VideoClip = { ...target, duration: leftDur };
          const partB: VideoClip = {
            ...target,
            id: `${target.id}-split-${Date.now()}`,
            startSec: t,
            duration: rightDur,
            sourceStartSec: splitSourceTime,
          };
          setOverlayVideoTracks((prev) =>
            prev.map((track) =>
              track.id === tr.id
                ? {
                    ...track,
                    clips: track.clips.flatMap((c) => (c.id === target.id ? [partA, partB] : [c])),
                  }
                : track
            )
          );
          setSelectedTimelineItem({ track: 'overlay-video', id: partB.id, trackId: tr.id });
          setStatusMessage(`${tr.name} "${target.title}" dipotong pada ${t.toFixed(1)}s`);
          setTimeout(() => setStatusMessage(''), 3000);
          return true;
        }
        return false;
      };

      let didSplit = false;
      if (selection?.track === 'script') {
        didSplit = trySplitScript(selection.id);
      } else if (selection?.track === 'broll') {
        didSplit = trySplitBroll(selection.id);
      } else if (selection?.track === 'caption') {
        didSplit = trySplitCaption(selection.id);
      } else if (selection?.track === 'overlay-video') {
        didSplit = trySplitOverlayVideo(selection.id, selection.trackId);
      } else if (selection?.track === 'video') {
        didSplit = trySplitVideo(selection.id);
      }

      if (!didSplit) {
        didSplit =
          trySplitScript() ||
          trySplitBroll() ||
          trySplitCaption() ||
          trySplitOverlayVideo() ||
          trySplitVideo();
      }

      if (!didSplit) {
        setStatusMessage('Geser playhead ke tengah klip (Script, B-Roll, Teks, atau Video) lalu klik Split.');
        setTimeout(() => setStatusMessage(''), 3500);
      }
    },
    [
      currentTime,
      scripts,
      brolls,
      captions,
      videoClips,
      overlayVideoTracks,
      commitTimelineHistory,
      handleUpdateVideoClips,
    ]
  );

  // Legacy helper for AI Director CUT_SILENCE action
  const handleSplitClip = (time: number) => {
    setCurrentTime(time);
    handleSplitAtPlayhead(selectedTimelineItem);
  };

  // Trim Left / Right to Playhead (Classic CapCut Cut-to-Playhead)
  const handleTrimToPlayhead = useCallback(
    (side: 'left' | 'right', selection: TimelineSelection | null) => {
      if (!selection) return;
      const t = Number(currentTime.toFixed(2));
      const MIN_DUR = 0.5;

      if (selection.track === 'script') {
        const s = scripts.find((x) => x.id === selection.id);
        if (!s) return;
        if (side === 'left' && t > s.startSec && t <= s.endSec - MIN_DUR) {
          commitTimelineHistory();
          setScripts((prev) => prev.map((x) => (x.id === s.id ? { ...x, startSec: t } : x)));
        } else if (side === 'right' && t < s.endSec && t >= s.startSec + MIN_DUR) {
          commitTimelineHistory();
          setScripts((prev) => prev.map((x) => (x.id === s.id ? { ...x, endSec: t } : x)));
        }
      } else if (selection.track === 'broll') {
        const b = brolls.find((x) => x.id === selection.id);
        if (!b) return;
        const end = b.startSec + b.duration;
        if (side === 'left' && t > b.startSec && t <= end - MIN_DUR) {
          commitTimelineHistory();
          setBrolls((prev) =>
            prev.map((x) =>
              x.id === b.id ? { ...x, startSec: t, duration: Number((end - t).toFixed(2)) } : x
            )
          );
        } else if (side === 'right' && t < end && t >= b.startSec + MIN_DUR) {
          commitTimelineHistory();
          setBrolls((prev) =>
            prev.map((x) =>
              x.id === b.id ? { ...x, duration: Number((t - b.startSec).toFixed(2)) } : x
            )
          );
        }
      } else if (selection.track === 'caption') {
        const c = captions.find((x) => x.id === selection.id);
        if (!c) return;
        if (side === 'left' && t > c.startSec && t <= c.endSec - MIN_DUR) {
          commitTimelineHistory();
          setCaptions((prev) => prev.map((x) => (x.id === c.id ? { ...x, startSec: t } : x)));
        } else if (side === 'right' && t < c.endSec && t >= c.startSec + MIN_DUR) {
          commitTimelineHistory();
          setCaptions((prev) => prev.map((x) => (x.id === c.id ? { ...x, endSec: t } : x)));
        }
      } else if (selection.track === 'video') {
        const v = videoClips.find((x) => x.id === selection.id);
        if (!v) return;
        const end = v.startSec + v.duration;
        if (side === 'left' && t > v.startSec && t <= end - MIN_DUR) {
          commitTimelineHistory();
          const cutAmt = Number((t - v.startSec).toFixed(2));
          const updated = videoClips.map((x) =>
            x.id === v.id
              ? {
                  ...x,
                  sourceStartSec: Number((x.sourceStartSec + cutAmt).toFixed(2)),
                  duration: Number((x.duration - cutAmt).toFixed(2)),
                }
              : x
          );
          handleUpdateVideoClips(updated);
        } else if (side === 'right' && t < end && t >= v.startSec + MIN_DUR) {
          commitTimelineHistory();
          const updated = videoClips.map((x) =>
            x.id === v.id ? { ...x, duration: Number((t - v.startSec).toFixed(2)) } : x
          );
          handleUpdateVideoClips(updated);
        }
      } else if (selection.track === 'overlay-video') {
        const targetTrack = overlayVideoTracks.find(
          (tr) => tr.id === selection.trackId || tr.clips.some((c) => c.id === selection.id)
        );
        const ov = targetTrack?.clips.find((c) => c.id === selection.id);
        if (!targetTrack || !ov) return;
        const end = ov.startSec + ov.duration;
        if (side === 'left' && t > ov.startSec && t <= end - MIN_DUR) {
          commitTimelineHistory();
          const cutAmt = Number((t - ov.startSec).toFixed(2));
          const updated = targetTrack.clips.map((x) =>
            x.id === ov.id
              ? {
                  ...x,
                  startSec: t,
                  sourceStartSec: Number((x.sourceStartSec + cutAmt).toFixed(2)),
                  duration: Number((end - t).toFixed(2)),
                }
              : x
          );
          handleUpdateOverlayTrackClips(targetTrack.id, updated);
        } else if (side === 'right' && t < end && t >= ov.startSec + MIN_DUR) {
          commitTimelineHistory();
          const updated = targetTrack.clips.map((x) =>
            x.id === ov.id ? { ...x, duration: Number((t - ov.startSec).toFixed(2)) } : x
          );
          handleUpdateOverlayTrackClips(targetTrack.id, updated);
        }
      }
    },
    [
      currentTime,
      scripts,
      brolls,
      captions,
      videoClips,
      overlayVideoTracks,
      commitTimelineHistory,
      handleUpdateVideoClips,
      handleUpdateOverlayTrackClips,
    ]
  );

  // Duplicate Selected Script, B-Roll, Caption, or Upper Video Clip right after it
  const handleDuplicateSelected = useCallback(
    (selection: TimelineSelection | null) => {
      if (!selection) return;
      if (selection.track === 'script') {
        const s = scripts.find((x) => x.id === selection.id);
        if (!s) return;
        commitTimelineHistory();
        const dur = Math.max(0.5, s.endSec - s.startSec);
        const nextStart = Number(Math.min(Math.max(0, duration - dur), s.endSec + 0.2).toFixed(2));
        const clone: ScriptItem = {
          ...s,
          id: `script-dup-${Date.now()}`,
          startSec: nextStart,
          endSec: Number(Math.min(duration, nextStart + dur).toFixed(2)),
        };
        setScripts((prev) => [...prev, clone]);
        setSelectedTimelineItem({ track: 'script', id: clone.id });
      } else if (selection.track === 'broll') {
        const b = brolls.find((x) => x.id === selection.id);
        if (!b) return;
        commitTimelineHistory();
        const nextStart = Number(
          Math.min(Math.max(0, duration - b.duration), b.startSec + b.duration + 0.2).toFixed(2)
        );
        const clone: BrollItem = {
          ...b,
          id: `broll-dup-${Date.now()}`,
          startSec: nextStart,
          motionGraphic: b.motionGraphic ? { ...b.motionGraphic } : undefined,
        };
        setBrolls((prev) => [...prev, clone]);
        setSelectedTimelineItem({ track: 'broll', id: clone.id });
      } else if (selection.track === 'caption') {
        const c = captions.find((x) => x.id === selection.id);
        if (!c) return;
        commitTimelineHistory();
        const dur = Math.max(0.5, c.endSec - c.startSec);
        const nextStart = Number(Math.min(Math.max(0, duration - dur), c.endSec + 0.2).toFixed(2));
        const clone: CaptionItem = {
          ...c,
          id: `cap-dup-${Date.now()}`,
          startSec: nextStart,
          endSec: Number(Math.min(duration, nextStart + dur).toFixed(2)),
        };
        setCaptions((prev) => [...prev, clone]);
        setSelectedTimelineItem({ track: 'caption', id: clone.id });
      } else if (selection.track === 'overlay-video') {
        const targetTrack = overlayVideoTracks.find(
          (tr) => tr.id === selection.trackId || tr.clips.some((c) => c.id === selection.id)
        );
        const ov = targetTrack?.clips.find((c) => c.id === selection.id);
        if (!targetTrack || !ov) return;
        commitTimelineHistory();
        const nextStart = Number((ov.startSec + ov.duration + 0.2).toFixed(2));
        const clone: VideoClip = {
          ...ov,
          id: `ov-dup-${Date.now()}`,
          startSec: nextStart,
        };
        handleUpdateOverlayTrackClips(targetTrack.id, [...targetTrack.clips, clone]);
        setSelectedTimelineItem({ track: 'overlay-video', id: clone.id, trackId: targetTrack.id });
      }
    },
    [
      scripts,
      brolls,
      captions,
      overlayVideoTracks,
      duration,
      commitTimelineHistory,
      handleUpdateOverlayTrackClips,
    ]
  );

  // Delete B-Roll item
  const handleDeleteBroll = (id: string) => {
    commitTimelineHistory();
    setBrolls((prev) => prev.filter((b) => b.id !== id));
    if (selectedTimelineItem?.track === 'broll' && selectedTimelineItem.id === id) {
      setSelectedTimelineItem(null);
    }
  };

  // Delete Script item
  const handleDeleteScript = useCallback(
    (id: string) => {
      commitTimelineHistory();
      setScripts((prev) => prev.filter((s) => s.id !== id));
      if (selectedTimelineItem?.track === 'script' && selectedTimelineItem.id === id) {
        setSelectedTimelineItem(null);
      }
    },
    [commitTimelineHistory, selectedTimelineItem]
  );

  // Delete Selected Timeline Item (single)
  const handleDeleteSelected = useCallback(
    (selection: TimelineSelection | null) => {
      if (!selection) return;
      if (selection.track === 'script') {
        handleDeleteScript(selection.id);
      } else if (selection.track === 'broll') {
        handleDeleteBroll(selection.id);
      } else if (selection.track === 'caption') {
        commitTimelineHistory();
        setCaptions((prev) => prev.filter((c) => c.id !== selection.id));
        setSelectedTimelineItem(null);
      } else if (selection.track === 'overlay-video') {
        const targetTrack = overlayVideoTracks.find(
          (tr) => tr.id === selection.trackId || tr.clips.some((c) => c.id === selection.id)
        );
        if (targetTrack) {
          handleDeleteOverlayClip(targetTrack.id, selection.id);
        }
      } else if (selection.track === 'video' && videoClips.length > 1) {
        handleDeleteClip(selection.id);
      }
    },
    [
      videoClips.length,
      overlayVideoTracks,
      commitTimelineHistory,
      handleDeleteScript,
      handleDeleteOverlayClip,
      setSelectedTimelineItem,
    ]
  );

  // Bulk Delete Multiple / All Selected Timeline Items at once (single Undo step)
  const handleDeleteSelectedItems = useCallback(
    (items: TimelineSelection[]) => {
      if (!items || items.length === 0) return;

      const scriptIds = new Set<string>();
      const captionIds = new Set<string>();
      const brollIds = new Set<string>();
      const videoIds = new Set<string>();
      const overlayClipIds = new Set<string>();

      items.forEach((it) => {
        if (it.track === 'script') scriptIds.add(it.id);
        else if (it.track === 'caption') captionIds.add(it.id);
        else if (it.track === 'broll') brollIds.add(it.id);
        else if (it.track === 'overlay-video') overlayClipIds.add(it.id);
        else if (it.track === 'video') videoIds.add(it.id);
      });

      // Keep at least 1 base V1 clip if user selected all V1 clips
      let keptBaseClip = false;
      let removableVideoIds = new Set<string>(videoIds);
      if (videoIds.size > 0 && videoClips.length > 0) {
        const remainingVideos = videoClips.filter((v) => !videoIds.has(v.id));
        if (remainingVideos.length === 0) {
          keptBaseClip = true;
          removableVideoIds = new Set(
            videoClips.slice(1).map((v) => v.id).filter((id) => videoIds.has(id))
          );
        }
      }

      const deletedCount =
        scriptIds.size +
        captionIds.size +
        brollIds.size +
        overlayClipIds.size +
        removableVideoIds.size;

      if (deletedCount === 0) {
        if (keptBaseClip) {
          setStatusMessage('Minimal 1 klip video utama V1 harus tersisa di timeline.');
          setTimeout(() => setStatusMessage(''), 3000);
        }
        return;
      }

      commitTimelineHistory();
      if (scriptIds.size > 0) {
        setScripts((prev) => prev.filter((s) => !scriptIds.has(s.id)));
      }
      if (captionIds.size > 0) {
        setCaptions((prev) => prev.filter((c) => !captionIds.has(c.id)));
      }
      if (brollIds.size > 0) {
        setBrolls((prev) => prev.filter((b) => !brollIds.has(b.id)));
      }
      if (overlayClipIds.size > 0) {
        setOverlayVideoTracks((prev) =>
          prev.map((tr) => ({
            ...tr,
            clips: tr.clips.filter((c) => !overlayClipIds.has(c.id)),
          }))
        );
      }
      if (removableVideoIds.size > 0) {
        const nextVideos = videoClips.filter((v) => !removableVideoIds.has(v.id));
        handleUpdateVideoClips(nextVideos);
      }

      setSelectedTimelineItems([]);
      setStatusMessage(
        keptBaseClip
          ? `${deletedCount} elemen dihapus (1 klip utama V1 tetap dipertahankan · Ctrl+Z untuk batal).`
          : `${deletedCount} elemen timeline berhasil dihapus (Ctrl+Z untuk batal).`
      );
      setTimeout(() => setStatusMessage(''), 3400);
    },
    [videoClips, commitTimelineHistory, handleUpdateVideoClips]
  );

  // Rotate Video (0°/90°/180°/270°) with optional automatic 16:9 ⇄ 9:16 aspect ratio swap
  const handleRotateVideo = useCallback(
    (
      target: string | 'all',
      deltaDeg: 90 | -90 | 180 | 0,
      autoSwapAspectRatio = true
    ) => {
      if (videoClips.length === 0) return;
      commitTimelineHistory();

      let appliedAngle: 0 | 90 | 180 | 270 = 0;
      setVideoClips((prev) =>
        prev.map((clip, idx) => {
          const shouldRotate =
            target === 'all' || clip.id === target || (prev.length === 1 && idx === 0);
          if (!shouldRotate) return clip;
          const nextAngle = (
            deltaDeg === 0 ? 0 : (((clip.rotation || 0) + deltaDeg) % 360 + 360) % 360
          ) as 0 | 90 | 180 | 270;
          appliedAngle = nextAngle;
          return { ...clip, rotation: nextAngle };
        })
      );

      let ratioNote = '';
      if (autoSwapAspectRatio && (deltaDeg === 90 || deltaDeg === -90)) {
        if (aspectRatio === '16:9') {
          setAspectRatio('9:16');
          ratioNote = ' · Rasio diubah ke 9:16';
        } else if (aspectRatio === '9:16') {
          setAspectRatio('16:9');
          ratioNote = ' · Rasio diubah ke 16:9';
        }
      }

      setStatusMessage(`Video diputar ke ${appliedAngle}°${ratioNote}`);
      setTimeout(() => setStatusMessage(''), 3000);
    },
    [videoClips.length, aspectRatio, commitTimelineHistory]
  );

  const handleQuickRotateActiveVideo = useCallback(() => {
    handleRotateVideo('all', 90, true);
  }, [handleRotateVideo]);

  // CapCut-style per-clip or all-clips speed & Speed Curve adjustment (0.1x–10x) with automatic timeline reflow & keyframe scaling
  const handleUpdateClipSpeed = useCallback(
    (target: string | 'all', patch: ClipSpeedPatch) => {
      if (videoClips.length === 0) return;
      commitTimelineHistory();

      let statusLabel: string | null = null;
      const nextClips = videoClips.map((clip, idx) => {
        const shouldUpdate =
          target === 'all' || clip.id === target || (videoClips.length === 1 && idx === 0);
        if (!shouldUpdate) return clip;

        const oldEffectiveSpeed = getClipEffectiveSpeed(clip);
        const nextNormalSpeed =
          patch.speed !== undefined
            ? clampVideoSpeed(patch.speed)
            : clampVideoSpeed(clip.speed);
        const nextPreservesPitch =
          patch.preservesPitch !== undefined
            ? patch.preservesPitch
            : clip.preservesPitch ?? true;

        // Determine updated speedCurve state
        let nextCurve = clip.speedCurve;
        if (patch.speedCurve === null) {
          nextCurve = undefined;
        } else if (patch.speedCurve !== undefined) {
          nextCurve = {
            ...patch.speedCurve,
            points: patch.speedCurve.points.map((pt) => ({ ...pt })),
          };
        }

        const candidateClip: VideoClip = {
          ...clip,
          speed: nextNormalSpeed,
          preservesPitch: nextPreservesPitch,
          speedCurve: nextCurve,
        };
        const nextEffectiveSpeed = getClipEffectiveSpeed(candidateClip);

        if (patch.speedCurve && patch.speedCurve.enabled) {
          const presetMeta = getSpeedCurvePresetMeta(patch.speedCurve.preset);
          statusLabel = presetMeta
            ? `Speed Curve "${presetMeta.name}" (~${formatSpeedLabel(nextEffectiveSpeed)})`
            : `Speed Curve Kustom (~${formatSpeedLabel(nextEffectiveSpeed)})`;
        } else if (patch.speed !== undefined) {
          statusLabel = formatSpeedLabel(nextNormalSpeed);
        }

        if (Math.abs(nextEffectiveSpeed - oldEffectiveSpeed) < 0.002) {
          return candidateClip;
        }

        const sourceSpan = Math.max(0.2, clip.duration * oldEffectiveSpeed);
        const nextDuration = Math.max(
          0.3,
          Number((sourceSpan / nextEffectiveSpeed).toFixed(2))
        );
        const durationRatio = nextDuration / Math.max(0.1, clip.duration);

        const scaledCamera =
          clip.cameraMotion?.keyframes && clip.cameraMotion.keyframes.length > 0
            ? {
                ...clip.cameraMotion,
                keyframes: clip.cameraMotion.keyframes.map((kf) => ({
                  ...kf,
                  timeOffset: Number(
                    Math.max(0, Math.min(nextDuration, kf.timeOffset * durationRatio)).toFixed(2)
                  ),
                })),
              }
            : clip.cameraMotion;

        return {
          ...candidateClip,
          duration: nextDuration,
          cameraMotion: scaledCamera,
        };
      });

      handleUpdateVideoClips(nextClips);
      if (statusLabel) {
        setStatusMessage(
          target === 'all'
            ? `Kecepatan semua klip V1: ${statusLabel}`
            : `Kecepatan klip: ${statusLabel}`
        );
        setTimeout(() => setStatusMessage(''), 2600);
      }
    },
    [videoClips, commitTimelineHistory, handleUpdateVideoClips]
  );

  // Quick add subtitle at playhead from Timeline track '+' button
  const handleQuickAddCaption = useCallback(() => {
    commitTimelineHistory();
    const newCap: CaptionItem = {
      id: `cap-${Date.now()}`,
      text: 'Teks Baru di Sini',
      startSec: Number(Math.max(0, currentTime).toFixed(2)),
      endSec: Number(Math.min(duration, currentTime + 2.5).toFixed(2)),
      style: 'alex-hormozi',
      color: '#FACC15',
    };
    setCaptions((prev) => [...prev, newCap]);
    setSelectedTimelineItem({ track: 'caption', id: newCap.id });
  }, [currentTime, duration, commitTimelineHistory]);

  // Quick add script block at playhead from Timeline Script track '+' button
  const handleQuickAddScript = useCallback(() => {
    commitTimelineHistory();
    const preset = SCRIPT_PRESET_CARDS[scripts.length % SCRIPT_PRESET_CARDS.length];
    const newScript = createScriptItemFromPreset(preset, currentTime, duration);
    setScripts((prev) => [...prev, newScript]);
    setSelectedTimelineItem({ track: 'script', id: newScript.id });
  }, [scripts.length, currentTime, duration, commitTimelineHistory]);

  // Insert preset or media card via Drag & Drop or quick '+' button
  const handleInsertLibraryItem = useCallback(
    (payload: LibraryDragPayload, targetStartSec?: number) => {
      const insertAt = targetStartSec !== undefined ? targetStartSec : currentTime;
      commitTimelineHistory();

      if (payload.kind === 'broll') {
        const baseBroll = createDocumentaryBrollFromTemplate(payload.template, insertAt, duration);
        const themeCfg = getThemePackConfig(projectTheme);
        const newBroll: BrollItem =
          projectTheme !== 'viral-retention' && baseBroll.motionGraphic
            ? {
                ...baseBroll,
                motionGraphic: {
                  ...baseBroll.motionGraphic,
                  accentColor: themeCfg.brollAccentColor,
                },
              }
            : baseBroll;
        setBrolls((prev) => [...prev, newBroll]);
        setSelectedTimelineItem({ track: 'broll', id: newBroll.id });
        const previewTime = Number(
          Math.min(duration, newBroll.startSec + Math.min(1.0, newBroll.duration * 0.45)).toFixed(2)
        );
        setCurrentTime(previewTime);
        setStatusMessage(`B-Roll "${newBroll.title}" ditambahkan di ${newBroll.startSec.toFixed(1)}s. Double-klik untuk edit!`);
        setTimeout(() => setStatusMessage(''), 3500);
      } else if (payload.kind === 'caption') {
        const safeStart = Number(Math.max(0, Math.min(Math.max(0, duration - 0.8), insertAt)).toFixed(2));
        const safeEnd = Number(Math.min(duration, Math.max(safeStart + 0.8, safeStart + 3.0)).toFixed(2));
        const newCap: CaptionItem = {
          id: `cap-preset-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          text: payload.sampleText,
          startSec: safeStart,
          endSec: safeEnd,
          style: payload.style,
          color: payload.color,
          highlightWord: payload.highlightWord,
          emoji: payload.emoji,
        };
        setCaptions((prev) => [...prev, newCap]);
        setSelectedTimelineItem({ track: 'caption', id: newCap.id });
        setCurrentTime(Number(Math.min(duration, safeStart + 0.5).toFixed(2)));
        setStatusMessage(`Teks "${payload.presetLabel}" ditambahkan di ${safeStart.toFixed(1)}s. Double-klik untuk edit!`);
        setTimeout(() => setStatusMessage(''), 3500);
      } else if (payload.kind === 'script') {
        const newScript = createScriptItemFromPreset(payload, insertAt, duration);
        setScripts((prev) => [...prev, newScript]);
        setSelectedTimelineItem({ track: 'script', id: newScript.id });
        setCurrentTime(newScript.startSec);
        setStatusMessage(`Script "${newScript.title}" ditambahkan di ${newScript.startSec.toFixed(1)}s. Double-klik untuk edit!`);
        setTimeout(() => setStatusMessage(''), 3500);
      } else if (payload.kind === 'media') {
        const baseClip = videoClips.find((v) => v.id === payload.clipId);
        const clipDur = baseClip ? baseClip.duration : Math.max(2, payload.sourceDuration || 5);
        const newClip: VideoClip = {
          id: `clip-drop-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          mediaId: baseClip?.mediaId,
          sourceUrl: payload.sourceUrl,
          title: payload.title,
          startSec: duration,
          duration: clipDur,
          sourceStartSec: baseClip ? baseClip.sourceStartSec : 0,
          sourceDuration: payload.sourceDuration || clipDur,
          speed: 1,
          volume: 1,
          muted: false,
        };
        handleUpdateVideoClips([...videoClips, newClip]);
        setSelectedTimelineItem({ track: 'video', id: newClip.id });
        setStatusMessage(`Klip video "${newClip.title}" ditambahkan ke track V1.`);
        setTimeout(() => setStatusMessage(''), 3000);
      }
    },
    [currentTime, duration, videoClips, projectTheme, commitTimelineHistory, handleUpdateVideoClips]
  );

  // Insert downloaded Stock B-Roll (Pexels / Pixabay / Wikimedia) directly onto the B-Roll timeline track
  const handleInsertStockBroll = useCallback(
    async ({ item, blob, fileName, placementMode }: InsertedStockBrollPayload) => {
      const mediaId = `broll-stock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveMediaBlob(mediaId, blob, fileName);
      const objectUrl = URL.createObjectURL(blob);

      // Determine optimal clip duration (probe actual video length if available, capped cleanly to 2.5–6s)
      let detectedVideoDur = item.durationSec || 0;
      if (item.type === 'video' && (!detectedVideoDur || detectedVideoDur <= 0)) {
        detectedVideoDur = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.muted = true;
          v.src = objectUrl;
          const done = (val: number) => {
            v.onloadedmetadata = null;
            v.onerror = null;
            resolve(val);
          };
          v.onloadedmetadata = () =>
            done(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 4.5);
          v.onerror = () => done(4.5);
          setTimeout(() => done(4.5), 2500);
        });
      }

      const defaultDur = item.type === 'video' ? Math.max(2.2, Math.min(6, detectedVideoDur || 4.5)) : 4.0;
      const safeStart = Number(
        Math.max(0, Math.min(Math.max(0, duration - 1.5), currentTime)).toFixed(2)
      );
      const remainingDur = Math.max(1.5, duration - safeStart);
      const clipDuration = Number(Math.max(1.5, Math.min(defaultDur, remainingDur)).toFixed(2));

      const overlayLayout =
        placementMode === 'overlay'
          ? {
              mode: 'overlay' as const,
              position: 'top-right' as const,
              scale: 0.54,
              opacity: 1,
            }
          : {
              mode: 'cutaway' as const,
              position: 'center' as const,
              scale: 0.72,
              opacity: 1,
            };

      const newBroll: BrollItem = {
        id: `stock-broll-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mediaId,
        mediaFileName: fileName,
        title: (item.title || fileName).slice(0, 48),
        type: item.type,
        url: objectUrl,
        startSec: safeStart,
        duration: clipDuration,
        category: item.source,
        opacity: 1,
        blendMode: 'source-over',
        overlayLayout,
        transitionIn: 'fade-flash',
        transitionDuration: 0.36,
      };

      commitTimelineHistory();
      setBrolls((prev) => [...prev, newBroll]);
      setSelectedTimelineItem({ track: 'broll', id: newBroll.id });
      const previewTime = Number(
        Math.min(duration, safeStart + Math.min(0.8, clipDuration * 0.4)).toFixed(2)
      );
      setCurrentTime(previewTime);
      setStatusMessage(
        `Stok B-Roll "${newBroll.title}" (${placementMode === 'overlay' ? 'Overlay' : 'Penuh'}) dipasang di ${safeStart.toFixed(1)}s.`
      );
      setTimeout(() => setStatusMessage(''), 3800);
    },
    [currentTime, duration, commitTimelineHistory]
  );

  // Add Documentary B-Rolls (Raymond Chin-style motion graphics)
  const handleAddDocumentaryBrolls = useCallback(
    (items: BrollItem[], replaceExisting: boolean, summary?: string) => {
      if (!items || items.length === 0) return;
      commitTimelineHistory();
      setBrolls((prev) => (replaceExisting ? items : [...prev, ...items]));

      // Jump playhead into the first generated B-Roll so the user immediately sees the animation
      const first = items[0];
      const previewTime = Number(
        Math.min(duration, first.startSec + Math.min(1.0, first.duration * 0.45)).toFixed(2)
      );
      setCurrentTime(previewTime);
      setSelectedTimelineItem({ track: 'broll', id: first.id });

      const actionSummary =
        summary || `Menambahkan ${items.length} klip B-Roll dokumenter bergaya Raymond Chin ke timeline.`;
      setActionLogs((prev) => [
        {
          id: `doc-broll-log-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          command: 'B-Roll Studio (Gaya Raymond Chin)',
          actionSummary,
          directorTip:
            'Geser B-Roll di timeline untuk ubah waktu, tarik tepi kiri/kanan untuk trim durasi, atau tekan S untuk Split.',
          source: 'text',
        },
        ...prev,
      ]);
      setStatusMessage(actionSummary);
      setTimeout(() => setStatusMessage(''), 4500);
    },
    [duration, commitTimelineHistory]
  );

  // Open B-Roll Studio in Create Mode
  const handleOpenNewDocumentaryBroll = useCallback(() => {
    setEditingBroll(null);
    setIsDocBrollOpen(true);
  }, []);

  // Open B-Roll Studio in Edit Mode (triggered by double-clicking B-Roll clip or clicking Edit)
  const handleOpenEditBroll = useCallback(
    (item: BrollItem) => {
      setIsPlaying(false);
      setSelectedTimelineItem({ track: 'broll', id: item.id });
      const previewTime = Number(
        Math.min(duration, item.startSec + Math.min(1.0, item.duration * 0.45)).toFixed(2)
      );
      setCurrentTime(previewTime);
      setEditingBroll(item);
      setIsDocBrollOpen(true);
    },
    [duration]
  );

  // Save edited B-Roll back into timeline
  const handleUpdateSingleBroll = useCallback(
    (updated: BrollItem) => {
      commitTimelineHistory();
      setBrolls((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setSelectedTimelineItem({ track: 'broll', id: updated.id });
      const previewTime = Number(
        Math.min(duration, updated.startSec + Math.min(1.0, updated.duration * 0.45)).toFixed(2)
      );
      setCurrentTime(previewTime);
      setStatusMessage(`B-Roll "${updated.title}" berhasil diperbarui!`);
      setTimeout(() => setStatusMessage(''), 3000);
    },
    [duration, commitTimelineHistory]
  );

  // Delete Caption item
  const handleDeleteCaption = (id: string) => {
    commitTimelineHistory();
    setCaptions((prev) => prev.filter((c) => c.id !== id));
    if (selectedTimelineItem?.track === 'caption' && selectedTimelineItem.id === id) {
      setSelectedTimelineItem(null);
    }
  };

  // Open Caption Detail Edit Modal (double-click on Timeline or LeftLibraryPanel)
  const handleOpenEditCaption = useCallback(
    (item: CaptionItem) => {
      setIsPlaying(false);
      setSelectedTimelineItem({ track: 'caption', id: item.id });
      const previewTime = Number(
        Math.min(duration, item.startSec + Math.min(0.6, (item.endSec - item.startSec) * 0.4)).toFixed(2)
      );
      setCurrentTime(previewTime);
      setEditingCaption(item);
    },
    [duration]
  );

  const handleUpdateSingleCaption = useCallback(
    (updated: CaptionItem, applyStyleToAll = false) => {
      commitTimelineHistory();
      setCaptions((prev) =>
        prev.map((c) => {
          if (c.id === updated.id) return updated;
          if (applyStyleToAll) {
            return {
              ...c,
              style: updated.style,
              color: updated.color,
              ...(updated.textCase ? { textCase: updated.textCase } : {}),
            };
          }
          return c;
        })
      );
      setSelectedTimelineItem({ track: 'caption', id: updated.id });
      setCurrentTime(Number(Math.min(duration, updated.startSec + 0.4).toFixed(2)));
      setStatusMessage(
        applyStyleToAll
          ? `Gaya & warna diterapkan ke semua ${captions.length} subtitle!`
          : 'Detail teks subtitle berhasil diperbarui!'
      );
      setTimeout(() => setStatusMessage(''), 3000);
    },
    [duration, captions.length, commitTimelineHistory]
  );

  const handleApplyCaptionStyleToAll = useCallback(
    (patch: {
      style?: CaptionItem['style'];
      color?: string;
      textCase?: CaptionTextCase;
    }) => {
      if (captions.length === 0) return;
      commitTimelineHistory();
      setCaptions((prev) =>
        prev.map((c) => ({
          ...c,
          ...(patch.style ? { style: patch.style } : {}),
          ...(patch.color ? { color: patch.color } : {}),
          ...(patch.textCase ? { textCase: patch.textCase } : {}),
        }))
      );
      const styleNames: Record<CaptionItem['style'], string> = {
        'alex-hormozi': 'Hormozi Pop',
        'neon-glow': 'Neon Glow',
        'clean-minimal': 'Clean Minimal',
        karaoke: 'Karaoke Pop',
      };
      const caseNames: Record<CaptionTextCase, string> = {
        'as-typed': 'Sesuai ketikan',
        uppercase: 'UPPERCASE',
        sentence: 'Sentence case',
        capitalize: 'Capitalize',
      };
      const label = patch.style
        ? `Gaya "${styleNames[patch.style]}"`
        : patch.textCase
        ? `Kapitalisasi "${caseNames[patch.textCase]}"`
        : 'Warna aksen';
      setStatusMessage(`${label} diterapkan ke semua ${captions.length} subtitle!`);
      setTimeout(() => setStatusMessage(''), 3000);
    },
    [captions.length, commitTimelineHistory]
  );

  // Timeline Caption -> AI Narrator TTS (Gemini 2.5 Flash TTS / ElevenLabs / Azure)
  const handleGenerateAllCaptionNarrator = useCallback(
    async (options: { voiceId: NarratorVoiceId; alignTiming: boolean }) => {
      if (isGeneratingNarrator) return;
      // Stop any preview/audition playback so no duplicate audio ever overlaps
      setIsPlaying(false);
      window.dispatchEvent(new CustomEvent('obeemotion:stop-audition'));

      // Deduplicate captions before TTS synthesis so opening sentences are never read twice
      const dedupedCaptions = deduplicateCaptionItems(captions);
      const scriptText = buildCleanNarrationFromCaptions(dedupedCaptions);
      if (!scriptText) {
        setNarratorError('Belum ada teks caption yang bisa dibacakan di timeline.');
        return;
      }

      setNarratorVoiceId(options.voiceId);
      setIsGeneratingNarrator(true);
      setNarratorError(null);
      const persona = getNarratorPersona(options.voiceId);
      setStatusMessage(
        `Membuat suara narator ${persona.shortName} untuk ${dedupedCaptions.length} caption unik...`
      );

      try {
        const res = await requestCaptionVoiceover({
          text: scriptText,
          voiceId: options.voiceId,
          styleHint: persona.styleHint,
          enableRetry: true,
          enableEdgeFallback: true,
        });

        if (!res.ok || !res.audioUrl || !res.blob) {
          const errMsg = res.error || 'Gagal menghasilkan suara narator AI.';
          setNarratorError(errMsg);
          setStatusMessage('');
          return;
        }

        const actualPersona = res.voiceId ? getNarratorPersona(res.voiceId) : persona;
        const audioDur = Number(Math.max(0.5, res.durationSec || 3).toFixed(2));
        const mediaId = `narrator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveMediaBlob(mediaId, res.blob, `narator-${actualPersona.id}.${actualPersona.audioExtension}`);

        // Revoke old object URL safely
        if (narratorTrack?.url && narratorTrack.url.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(narratorTrack.url);
          } catch {
            // ignore
          }
        }

        const nextTrack: NarratorTrack = {
          id: `narrator-track-${Date.now()}`,
          mediaId,
          url: res.audioUrl,
          title: `Narator AI (${actualPersona.shortName})`,
          voiceId: actualPersona.id,
          voiceLabel: actualPersona.label,
          provider: res.provider || actualPersona.provider,
          startSec: 0,
          duration: audioDur,
          volume: narratorTrack?.volume ?? 1.0,
          muted: false,
          sourceText: scriptText,
          mode: 'all',
        };
        setNarratorTrack(nextTrack);

        const requiredDur = Number(Math.max(1, audioDur + 0.5).toFixed(2));
        const hasActiveMainVideo =
          Boolean(videoUrlRef.current?.trim()) ||
          videoClipsRef.current.some((c) => Boolean(c.sourceUrl?.trim()));
        if (options.alignTiming && dedupedCaptions.length > 0) {
          commitTimelineHistory();
          const alignedCaptions = alignCaptionsToNarratorDuration(dedupedCaptions, audioDur, 0);
          setCaptions(alignedCaptions);
          if (!hasActiveMainVideo) {
            setDuration(requiredDur);
          } else if (requiredDur > duration) {
            setDuration(requiredDur);
          }
        } else {
          if (dedupedCaptions.length < captions.length) {
            commitTimelineHistory();
            setCaptions(dedupedCaptions);
          }
          if (requiredDur > duration) {
            setDuration(requiredDur);
          }
        }

        setCurrentTime(0);
        setStatusMessage(
          res.usedFallback && res.fallbackNotice
            ? `${res.fallbackNotice} (${audioDur.toFixed(1)}d)`
            : options.alignTiming
            ? `Suara narator ${actualPersona.shortName} (${audioDur.toFixed(1)}d) siap & timing ${dedupedCaptions.length} caption otomatis diselaraskan!`
            : `Suara narator ${actualPersona.shortName} (${audioDur.toFixed(1)}d) siap diputar & di-export!`
        );
        setTimeout(() => setStatusMessage(''), res.usedFallback ? 6500 : 4200);
      } finally {
        setIsGeneratingNarrator(false);
      }
    },
    [captions, duration, isGeneratingNarrator, narratorTrack, commitTimelineHistory, setNarratorVoiceId]
  );

  const handleGenerateSingleCaptionNarrator = useCallback(
    async (options: { voiceId: NarratorVoiceId; caption: CaptionItem }) => {
      if (isGeneratingNarrator) return;
      setIsPlaying(false);
      window.dispatchEvent(new CustomEvent('obeemotion:stop-audition'));

      const cleaned = cleanCaptionForSpeech(options.caption.text);
      if (!cleaned) {
        setNarratorError('Teks blok caption terpilih masih kosong.');
        return;
      }

      setNarratorVoiceId(options.voiceId);
      setIsGeneratingNarrator(true);
      setNarratorError(null);
      const persona = getNarratorPersona(options.voiceId);
      setStatusMessage(`Membuat suara narator ${persona.shortName} untuk blok terpilih...`);

      try {
        const res = await requestCaptionVoiceover({
          text: cleaned,
          voiceId: options.voiceId,
          styleHint: persona.styleHint,
          enableRetry: true,
          enableEdgeFallback: true,
        });

        if (!res.ok || !res.audioUrl || !res.blob) {
          const errMsg = res.error || 'Gagal menghasilkan suara narator AI.';
          setNarratorError(errMsg);
          setStatusMessage('');
          return;
        }

        const actualPersona = res.voiceId ? getNarratorPersona(res.voiceId) : persona;
        const audioDur = Number(Math.max(0.4, res.durationSec || 2).toFixed(2));
        const mediaId = `narrator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveMediaBlob(mediaId, res.blob, `narator-${actualPersona.id}-single.${actualPersona.audioExtension}`);

        if (narratorTrack?.url && narratorTrack.url.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(narratorTrack.url);
          } catch {
            // ignore
          }
        }

        const startAt = Number(Math.max(0, options.caption.startSec || 0).toFixed(2));
        const nextTrack: NarratorTrack = {
          id: `narrator-track-${Date.now()}`,
          mediaId,
          url: res.audioUrl,
          title: `Narator ${actualPersona.shortName} (1 Blok)`,
          voiceId: actualPersona.id,
          voiceLabel: actualPersona.label,
          provider: res.provider || actualPersona.provider,
          startSec: startAt,
          duration: audioDur,
          volume: narratorTrack?.volume ?? 1.0,
          muted: false,
          sourceText: cleaned,
          mode: 'single',
        };
        setNarratorTrack(nextTrack);
        const requiredDur = Number((startAt + audioDur + 0.5).toFixed(2));
        if (requiredDur > duration) {
          setDuration(requiredDur);
        }
        setCurrentTime(startAt);
        setStatusMessage(
          res.usedFallback && res.fallbackNotice
            ? `${res.fallbackNotice} (${audioDur.toFixed(1)}d)`
            : `Suara blok terpilih oleh ${actualPersona.shortName} (${audioDur.toFixed(1)}d) siap di ${startAt.toFixed(1)}d!`
        );
        setTimeout(() => setStatusMessage(''), res.usedFallback ? 6000 : 3800);
      } finally {
        setIsGeneratingNarrator(false);
      }
    },
    [duration, isGeneratingNarrator, narratorTrack, setNarratorVoiceId]
  );

  const handleUpdateNarratorTrack = useCallback((updates: Partial<NarratorTrack>) => {
    setNarratorTrack((prev) => (prev ? { ...prev, ...updates } : prev));
  }, []);

  const handleRemoveNarratorTrack = useCallback(() => {
    setNarratorTrack((prev) => {
      if (prev?.url && prev.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev.url);
        } catch {
          // ignore
        }
      }
      return null;
    });
    setNarratorError(null);
    setStatusMessage('Track audio narator AI dihapus.');
    setTimeout(() => setStatusMessage(''), 2500);
  }, []);

  const handleApplyThemePack = useCallback(
    (
      nextTheme: ProjectThemePreset,
      options: { syncCaptionsAndBroll: boolean; syncVideoFilter: boolean }
    ) => {
      const pack = getThemePackConfig(nextTheme);
      commitTimelineHistory();
      setProjectTheme(nextTheme);

      if (options.syncCaptionsAndBroll) {
        setCaptions((prev) =>
          prev.map((c) => ({
            ...c,
            style: pack.captionStyle,
            color: pack.captionColor,
          }))
        );
        setBrolls((prev) =>
          prev.map((b) =>
            b.type === 'documentary' && b.motionGraphic
              ? {
                  ...b,
                  motionGraphic: {
                    ...b.motionGraphic,
                    accentColor: pack.brollAccentColor,
                  },
                }
              : b
          )
        );
      }

      if (options.syncVideoFilter) {
        setFilterSettings(FILTER_PRESETS[pack.filterPreset] || FILTER_PRESETS.none);
      }

      const appliedParts = ['Tema visual B-Roll'];
      if (options.syncCaptionsAndBroll) appliedParts.push('Subtitle & aksen');
      if (options.syncVideoFilter) appliedParts.push('Filter warna');
      setStatusMessage(`Theme Pack "${pack.name}" aktif (${appliedParts.join(' + ')})!`);
      setTimeout(() => setStatusMessage(''), 3200);
    },
    [commitTimelineHistory]
  );

  // Open Script Detail Edit Modal (double-click on Timeline or LeftLibraryPanel)
  const handleOpenEditScript = useCallback(
    (item: ScriptItem) => {
      setIsPlaying(false);
      setSelectedTimelineItem({ track: 'script', id: item.id });
      setCurrentTime(item.startSec);
      setEditingScript(item);
    },
    []
  );

  const handleUpdateSingleScript = useCallback(
    (updated: ScriptItem) => {
      commitTimelineHistory();
      setScripts((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedTimelineItem({ track: 'script', id: updated.id });
      setStatusMessage(`Script "${updated.title}" berhasil diperbarui!`);
      setTimeout(() => setStatusMessage(''), 3000);
    },
    [commitTimelineHistory]
  );

  // Convert a Script clip's narration directly into a Teks/Subtitle clip on the Timeline
  const handleConvertScriptToCaption = useCallback(
    (scriptItem: ScriptItem) => {
      if (!scriptItem.narration.trim()) return;
      commitTimelineHistory();
      const newCap: CaptionItem = {
        id: `cap-from-script-${Date.now()}`,
        text: scriptItem.narration.trim(),
        startSec: scriptItem.startSec,
        endSec: scriptItem.endSec,
        style: 'clean-minimal',
        color: scriptItem.color || '#38BDF8',
      };
      setCaptions((prev) => [...prev, newCap]);
      setSelectedTimelineItem({ track: 'caption', id: newCap.id });
      setStatusMessage(`Naskah "${scriptItem.title}" disalin ke track Teks!`);
      setTimeout(() => setStatusMessage(''), 3200);
    },
    [commitTimelineHistory]
  );

  // Core Multimodal AI Dispatcher
  const handleExecuteCommand = async (command: string, imageRef?: string) => {
    setIsProcessingCommand(true);
    setStatusMessage(`AI Director menganalisis: "${command}"...`);

    try {
      const currentContext = {
        duration,
        currentTime,
        aspectRatio,
        activeFilter: filterSettings.filter,
        captionsCount: captions.length,
        brollCount: brolls.length,
      };

      const result = await sendCommandToDirector(command, currentContext, imageRef);

      if (result.success && result.actions) {
        result.actions.forEach((act) => {
          const { type, payload } = act as any;

          switch (type) {
            case 'SET_COLOR_FILTER':
              if (payload?.filter && FILTER_PRESETS[payload.filter as keyof typeof FILTER_PRESETS]) {
                const basePreset = FILTER_PRESETS[payload.filter as keyof typeof FILTER_PRESETS];
                setFilterSettings({
                  ...basePreset,
                  contrast: payload.contrast ?? basePreset.contrast,
                  saturation: payload.saturation ?? basePreset.saturation,
                  brightness: payload.brightness ?? basePreset.brightness,
                  vignette: payload.vignette ?? basePreset.vignette,
                });
              } else if (payload) {
                setFilterSettings((prev) => ({
                  ...prev,
                  contrast: payload.contrast ?? prev.contrast,
                  saturation: payload.saturation ?? prev.saturation,
                  brightness: payload.brightness ?? prev.brightness,
                  vignette: payload.vignette ?? prev.vignette,
                }));
              }
              break;

            case 'ADD_CAPTIONS':
              if (payload?.captions && Array.isArray(payload.captions)) {
                const mapped: CaptionItem[] = payload.captions.map((c: any, i: number) => ({
                  id: `ai-cap-${Date.now()}-${i}`,
                  text: c.text,
                  startSec: Number(c.startSec) || 0,
                  endSec: Number(c.endSec) || Math.min(duration, 3.5),
                  style: c.style || 'alex-hormozi',
                  color: c.color || '#FACC15',
                  emoji: c.emoji,
                  highlightWord: c.highlightWord,
                }));
                setCaptions(mapped);
              }
              break;

            case 'GENERATE_BROLL':
              if (payload) {
                const newBroll: BrollItem = {
                  id: `ai-broll-${Date.now()}`,
                  title: payload.title || payload.prompt?.slice(0, 20) || 'AI B-Roll',
                  type: 'image',
                  url:
                    payload.visualCategory === 'tech'
                      ? 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?auto=format&fit=crop&w=800&q=80'
                      : payload.visualCategory === 'city'
                      ? 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=800&q=80'
                      : 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80',
                  startSec: Number(payload.startSec) || Math.max(0, currentTime),
                  duration: Number(payload.endSec ? payload.endSec - payload.startSec : 3.5),
                  category: payload.visualCategory || 'tech',
                  opacity: 0.88,
                  blendMode: 'screen',
                };
                setBrolls((prev) => [...prev, newBroll]);
              }
              break;

            case 'SET_ASPECT_RATIO':
              if (payload?.ratio) {
                setAspectRatio(payload.ratio as AspectRatio);
              }
              break;

            case 'ADD_STICKER':
              if (payload) {
                const newSticker: StickerOverlay = {
                  id: `ai-stick-${Date.now()}`,
                  text: payload.text || '🔥 HIGHLIGHT',
                  type: payload.type || 'badge',
                  startSec: Number(payload.startSec) || currentTime,
                  endSec: Number(payload.endSec) || currentTime + 3,
                  xPercent: Number(payload.xPercent) || 50,
                  yPercent: Number(payload.yPercent) || 75,
                };
                setStickers((prev) => [...prev, newSticker]);
              }
              break;

            case 'ZOOM_PUNCH':
              if (payload) {
                const newZoom: ZoomKeyframe = {
                  id: `ai-zoom-${Date.now()}`,
                  startSec: Number(payload.startSec) || currentTime,
                  endSec: Number(payload.endSec) || currentTime + 2,
                  scale: Number(payload.scale) || 1.25,
                  target: payload.target || 'center',
                };
                setZoomKeyframes((prev) => [...prev, newZoom]);
              }
              break;

            case 'AUDIO_DUCKING':
              setAudioDucking(Boolean(payload?.enabled));
              break;

            case 'CUT_SILENCE':
              handleSplitClip(currentTime);
              break;

            case 'SPEED_RAMP': {
              const targetSpeed = Number(payload?.speed);
              if (Number.isFinite(targetSpeed) && targetSpeed > 0) {
                const targetId =
                  selectedTimelineItem?.track === 'video'
                    ? selectedTimelineItem.id
                    : 'all';
                handleUpdateClipSpeed(targetId, { speed: targetSpeed });
              }
              break;
            }

            case 'SET_LAYOUT':
              if (payload?.type) {
                setLayoutSettings((prev) => ({
                  ...prev,
                  type: payload.type,
                  splitRatio: payload.splitRatio !== undefined ? Number(payload.splitRatio) : prev.splitRatio,
                  pipScale: payload.pipScale !== undefined ? Number(payload.pipScale) : prev.pipScale,
                  pipPosition: payload.pipPosition || prev.pipPosition,
                  swapSlots: payload.swapSlots !== undefined ? Boolean(payload.swapSlots) : prev.swapSlots,
                }));
              }
              break;

            case 'SWAP_LAYOUT_SLOTS':
              setLayoutSettings((prev) => ({
                ...prev,
                swapSlots: !prev.swapSlots,
              }));
              break;

            case 'RESIZE_LAYOUT':
              setLayoutSettings((prev) => ({
                ...prev,
                splitRatio: payload?.splitRatio !== undefined ? Number(payload.splitRatio) : prev.splitRatio,
                pipScale: payload?.pipScale !== undefined ? Number(payload.pipScale) : prev.pipScale,
              }));
              break;

            default:
              break;
          }

        });

        // Record AI Director Action Log
        const newLog: DirectorActionLog = {
          id: `log-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          command: command.length > 40 ? `${command.slice(0, 40)}...` : command,
          actionSummary: result.actionSummary || 'AI Director menerapkan penyesuaian pada timeline.',
          directorTip: result.directorTip,
          source: imageRef ? 'image' : 'voice',
        };

        setActionLogs((prev) => [newLog, ...prev]);
        setStatusMessage(result.actionSummary || 'Aksi berhasil dieksekusi!');
      } else {
        setStatusMessage('AI Director tidak dapat mengeksekusi instruksi ini.');
      }
    } catch (error) {
      console.error('Command execution failed:', error);
      setStatusMessage('Gagal memproses instruksi dengan AI Director.');
    } finally {
      setIsProcessingCommand(false);
      setTimeout(() => setStatusMessage(''), 4000);
    }
  };

  // Hydrate previously saved workspace & local uploaded footage from IndexedDB + localStorage shadow on startup
  // Reusable helper to hydrate any saved PersistedProjectData into the editor & restore local IndexedDB media blobs
  const hydratePersistedProject = useCallback(
    async (
      saved: PersistedProjectData,
      savedAt: number,
      overrideTitle?: string
    ): Promise<{ missingLocalFootageCount: number }> => {
      const urlByMediaId = new Map<string, string>();
      let missingLocalFootageCount = 0;

      const restoredClips: VideoClip[] = [];
      for (const clip of saved.videoClips || []) {
        if (clip.mediaId) {
          let restoredUrl = urlByMediaId.get(clip.mediaId);
          if (!restoredUrl) {
            const storedMedia = await getMediaBlob(clip.mediaId);
            if (storedMedia?.blob) {
              restoredUrl = URL.createObjectURL(storedMedia.blob);
              urlByMediaId.set(clip.mediaId, restoredUrl);
            }
          }
          if (restoredUrl) {
            restoredClips.push({ ...clip, sourceUrl: restoredUrl });
          } else {
            missingLocalFootageCount += 1;
          }
        } else if (clip.sourceUrl && !clip.sourceUrl.startsWith('blob:')) {
          restoredClips.push(clip);
        }
      }

      let restoredExplainer = saved.explainerProject || null;
      if (restoredExplainer && saved.explainerAudioMediaId) {
        const audioRecord = await getMediaBlob(saved.explainerAudioMediaId);
        if (audioRecord?.blob) {
          explainerAudioMediaIdRef.current = saved.explainerAudioMediaId;
          restoredExplainer = {
            ...restoredExplainer,
            audioUrl: URL.createObjectURL(audioRecord.blob),
          };
        }
      } else {
        explainerAudioMediaIdRef.current = undefined;
      }

      let restoredBgm: BgmTrack | null = null;
      if (saved.bgmTrack) {
        if (saved.bgmTrack.mediaId) {
          const bgmRecord = await getMediaBlob(saved.bgmTrack.mediaId);
          if (bgmRecord?.blob) {
            restoredBgm = {
              ...saved.bgmTrack,
              url: URL.createObjectURL(bgmRecord.blob),
            };
          }
        } else if (saved.bgmTrack.url && !saved.bgmTrack.url.startsWith('blob:')) {
          restoredBgm = saved.bgmTrack;
        }
      }

      let restoredNarrator: NarratorTrack | null = null;
      if (saved.narratorTrack) {
        if (saved.narratorTrack.mediaId) {
          const narRecord = await getMediaBlob(saved.narratorTrack.mediaId);
          if (narRecord?.blob) {
            restoredNarrator = {
              ...saved.narratorTrack,
              url: URL.createObjectURL(narRecord.blob),
            };
          }
        } else if (saved.narratorTrack.url && !saved.narratorTrack.url.startsWith('blob:')) {
          restoredNarrator = saved.narratorTrack;
        }
      }

      const restoredBrolls: BrollItem[] = [];
      for (const b of saved.brolls || []) {
        if (b.mediaId) {
          let restoredBrollUrl = urlByMediaId.get(b.mediaId);
          if (!restoredBrollUrl) {
            const mediaRec = await getMediaBlob(b.mediaId);
            if (mediaRec?.blob) {
              restoredBrollUrl = URL.createObjectURL(mediaRec.blob);
              urlByMediaId.set(b.mediaId, restoredBrollUrl);
            }
          }
          restoredBrolls.push(restoredBrollUrl ? { ...b, url: restoredBrollUrl } : b);
        } else {
          restoredBrolls.push(b);
        }
      }

      const wasIntentionallyEmptyV1 =
        Array.isArray(saved.videoClips) &&
        saved.videoClips.length === 0 &&
        !saved.currentProject?.videoUrl;

      const primaryUrl = wasIntentionallyEmptyV1
        ? ''
        : restoredClips[0]?.sourceUrl ||
          (saved.currentProject?.videoUrl && !saved.currentProject.videoUrl.startsWith('blob:')
            ? saved.currentProject.videoUrl
            : SAMPLE_PROJECTS[0].videoUrl);

      if (wasIntentionallyEmptyV1) {
        setVideoClips([]);
      } else if (restoredClips.length > 0) {
        setVideoClips(restoredClips);
      } else {
        setVideoClips([
          {
            id: `clip-restored-${Date.now()}`,
            sourceUrl: primaryUrl,
            title: overrideTitle || saved.currentProject?.title || SAMPLE_PROJECTS[0].title,
            startSec: 0,
            duration: saved.duration > 0 ? saved.duration : 15,
            sourceStartSec: 0,
            sourceDuration: saved.duration > 0 ? saved.duration : 15,
            speed: 1,
            volume: 1,
            muted: false,
          },
        ]);
      }

      const restoredOverlayTracks: OverlayVideoTrack[] = [];
      for (const tr of saved.overlayVideoTracks || []) {
        const restoredTrackClips: VideoClip[] = [];
        for (const clip of tr.clips || []) {
          if (clip.mediaId) {
            let restoredUrl = urlByMediaId.get(clip.mediaId);
            if (!restoredUrl) {
              const mediaRec = await getMediaBlob(clip.mediaId);
              if (mediaRec?.blob) {
                restoredUrl = URL.createObjectURL(mediaRec.blob);
                urlByMediaId.set(clip.mediaId, restoredUrl);
              }
            }
            if (restoredUrl) {
              restoredTrackClips.push({ ...clip, sourceUrl: restoredUrl });
            } else {
              missingLocalFootageCount += 1;
            }
          } else if (clip.sourceUrl && !clip.sourceUrl.startsWith('blob:')) {
            restoredTrackClips.push(clip);
          }
        }
        restoredOverlayTracks.push({ ...tr, clips: restoredTrackClips });
      }

      setVideoUrl(primaryUrl);
      setCurrentProject({
        ...(saved.currentProject || SAMPLE_PROJECTS[0]),
        title: overrideTitle || saved.currentProject?.title || SAMPLE_PROJECTS[0].title,
        videoUrl: primaryUrl,
      });
      setAspectRatio(saved.aspectRatio || '16:9');
      setDuration(saved.duration > 0 ? saved.duration : 15);
      setCurrentTime(0);
      setLayoutSettings(saved.layoutSettings || DEFAULT_LAYOUT_SETTINGS);
      setFilterSettings(saved.filterSettings || FILTER_PRESETS.none);
      setProjectTheme(saved.projectTheme || 'viral-retention');
      setOverlayVideoTracks(restoredOverlayTracks);
      setCaptions(Array.isArray(saved.captions) ? saved.captions : []);
      setBrolls(restoredBrolls);
      setScripts(Array.isArray(saved.scripts) ? saved.scripts : []);
      setStickers(Array.isArray(saved.stickers) ? saved.stickers : []);
      setZoomKeyframes(Array.isArray(saved.zoomKeyframes) ? saved.zoomKeyframes : []);
      setRawTranscript(typeof saved.rawTranscript === 'string' ? saved.rawTranscript : '');
      setTranscriptSpan(saved.transcriptSpan || null);
      setTrackVisibility(
        saved.trackVisibility || {
          script: true,
          caption: true,
          broll: true,
          video: true,
          audio: true,
        }
      );
      setAudioDucking(Boolean(saved.audioDucking));
      setBgmTrack(restoredBgm);
      setNarratorTrack(restoredNarrator);
      setExplainerProject(restoredExplainer);
      setSelectedTimelineItem(null);
      setUndoStack([]);
      setRedoStack([]);
      setLastSavedAt(savedAt);
      setSaveStatus('saved');

      return { missingLocalFootageCount };
    },
    []
  );

  // Hydrate Multi-Project Local Library on initial app launch (auto-migrates legacy single-slot autosave with zero data loss!)
  useEffect(() => {
    let cancelled = false;
    requestPersistentStorage();

    const hydrateWorkspace = async () => {
      try {
        const { activeProject, allProjects } = await migrateLegacyAutosaveIfNeeded();
        if (cancelled) return;

        setLocalProjects(allProjects);
        const summary = await getWorkspaceStorageSummary();
        if (!cancelled) {
          setLocalStorageTotalBytes(summary.totalBytes);
        }

        if (!activeProject?.data) {
          // Brand-new workspace: register initial project with its own unique ID
          const initialId = createLocalProjectId();
          setActiveLocalProject(initialId);
          return;
        }

        setActiveLocalProject(activeProject.id);
        const { missingLocalFootageCount } = await hydratePersistedProject(
          activeProject.data,
          activeProject.updatedAt,
          activeProject.title
        );
        if (cancelled) return;

        if (missingLocalFootageCount > 0) {
          setStatusMessage(
            `${missingLocalFootageCount} footage lokal sebelumnya terhapus oleh kuota browser. Edit timeline tetap dipulihkan.`
          );
          setTimeout(() => setStatusMessage(''), 4500);
        }
      } catch (err) {
        console.warn('[App] Could not hydrate workspace from IndexedDB:', err);
      } finally {
        if (!cancelled) {
          window.requestAnimationFrame(() => {
            if (!cancelled) {
              hasHydratedRef.current = true;
            }
          });
        }
      }
    };

    hydrateWorkspace();
    return () => {
      cancelled = true;
    };
  }, [hydratePersistedProject, setActiveLocalProject]);

  const currentPersistedData: PersistedProjectData = useMemo(
    () => ({
      currentProject,
      aspectRatio,
      duration,
      previewQuality,
      layoutSettings,
      filterSettings,
      projectTheme,
      videoClips,
      overlayVideoTracks,
      captions,
      brolls,
      scripts,
      stickers,
      zoomKeyframes,
      audioDucking,
      bgmTrack,
      narratorTrack,
      explainerProject,
      explainerAudioMediaId: explainerAudioMediaIdRef.current,
      rawTranscript,
      transcriptSpan,
      trackVisibility,
    }),
    [
      currentProject,
      aspectRatio,
      duration,
      previewQuality,
      layoutSettings,
      filterSettings,
      projectTheme,
      videoClips,
      overlayVideoTracks,
      captions,
      brolls,
      scripts,
      stickers,
      zoomKeyframes,
      audioDucking,
      bgmTrack,
      narratorTrack,
      explainerProject,
      rawTranscript,
      transcriptSpan,
      trackVisibility,
    ]
  );

  // Keep synchronous ref updated for instant flush on hard refresh / tab close
  latestPersistedDataRef.current = currentPersistedData;

  // Flush edits synchronously to localStorage shadow on pagehide / beforeunload / tab hide (survives Ctrl+Shift+R!)
  useEffect(() => {
    const flushShadowNow = () => {
      if (!hasHydratedRef.current || !latestPersistedDataRef.current) return;
      saveProjectShadowSync(latestPersistedDataRef.current);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushShadowNow();
      }
    };
    window.addEventListener('pagehide', flushShadowNow);
    window.addEventListener('beforeunload', flushShadowNow);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushShadowNow);
      window.removeEventListener('beforeunload', flushShadowNow);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Core save routine (used by both debounced auto-save and manual Save button / Ctrl+S)
  const persistWorkspaceNow = useCallback(
    async (isManual = false, captureThumb = false) => {
      if (!hasHydratedRef.current && !isManual) return;
      setSaveStatus('saving');
      saveProjectShadowSync(currentPersistedData);
      const localId = ensureActiveLocalProjectId();

      let thumbDataUrl: string | undefined;
      if (captureThumb || isManual) {
        const firstUrl = currentPersistedData.videoClips[0]?.sourceUrl || videoUrl;
        thumbDataUrl = await captureVideoThumbnailDataUrl(firstUrl);
      }

      const result = await saveLocalProject(localId, currentPersistedData, {
        title: currentPersistedData.currentProject.title,
        thumbnailDataUrl: thumbDataUrl,
        cloudProjectId: activeCloudProjectId,
      });

      if (result.ok) {
        setLastSavedAt(result.savedAt);
        setSaveStatus('saved');
        setLocalProjects((prev) => {
          const summary: LocalProjectSummary = {
            id: result.record.id,
            title: result.record.title,
            createdAt: result.record.createdAt,
            updatedAt: result.record.updatedAt,
            deletedAt: result.record.deletedAt ?? null,
            thumbnailDataUrl: result.record.thumbnailDataUrl,
            duration: result.record.duration,
            aspectRatio: result.record.aspectRatio,
            clipsCount: result.record.clipsCount,
            estimatedBytes: result.record.estimatedBytes,
            cloudProjectId: result.record.cloudProjectId ?? null,
          };
          return [summary, ...prev.filter((p) => p.id !== summary.id)];
        });
        if (isManual) {
          setStatusMessage('Proyek & file footage berhasil disimpan di browser.');
          setTimeout(() => setStatusMessage(''), 2800);
        }
      } else {
        setSaveStatus('error');
        if (isManual) {
          setStatusMessage('Gagal menyimpan proyek ke penyimpanan browser.');
          setTimeout(() => setStatusMessage(''), 3200);
        }
      }
    },
    [currentPersistedData, ensureActiveLocalProjectId, activeCloudProjectId, videoUrl]
  );

  // Automatic debounced auto-save whenever project edits or media clips change
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    // Immediately write synchronous shadow so even an instant Ctrl+Shift+R right after an edit keeps it
    saveProjectShadowSync(currentPersistedData);
    const timer = window.setTimeout(() => {
      persistWorkspaceNow(false);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [currentPersistedData, persistWorkspaceNow]);

  // Firebase Auth listener & initial user cloud projects load
  const loadCloudProjectsForUser = useCallback(async (user: User) => {
    setIsLoadingCloudProjects(true);
    setCloudError(null);
    try {
      const list = await listUserCloudProjects(user.uid);
      setCloudProjects(list);

      // Re-link active cloud project if this device was editing one previously
      try {
        const storedLinkRaw = localStorage.getItem(`obee_active_cloud_project_${user.uid}`);
        if (storedLinkRaw) {
          const storedLink = JSON.parse(storedLinkRaw) as { id?: string; version?: number };
          if (storedLink?.id) {
            const match = list.find((p) => p.id === storedLink.id);
            if (match) {
              setActiveCloudProjectId(match.id);
              setActiveCloudProjectVersion(storedLink.version || match.version);
            }
          }
        }
      } catch {
        // ignore storage parse error
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar proyek cloud.';
      if (msg.includes('Quota exceeded')) {
        setCloudError('Kuota harian Firestore sedang tercapai. Proyek lokal tetap aman.');
      } else {
        setCloudError('Gagal mengambil daftar proyek dari cloud. Coba muat ulang.');
      }
    } finally {
      setIsLoadingCloudProjects(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      setCloudError(null);
      setCloudConflictInfo(null);

      if (user) {
        try {
          await upsertUserProfile(user);
        } catch {
          // profile sync error logged in handleFirestoreError
        }
        await loadCloudProjectsForUser(user);
      } else {
        setCloudProjects([]);
        setActiveCloudProjectId(null);
        setActiveCloudProjectVersion(1);
        setCloudSyncStatus('idle');
        lastSyncedCloudFingerprintRef.current = '';
      }
    });
    return unsubscribe;
  }, [loadCloudProjectsForUser]);

  const rememberActiveCloudLink = useCallback((uid: string, projectId: string | null, version: number) => {
    try {
      const key = `obee_active_cloud_project_${uid}`;
      if (projectId) {
        localStorage.setItem(key, JSON.stringify({ id: projectId, version }));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudError(null);
    setAuthErrorDetail(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('[Auth] Google sign-in error:', err);
      const parsed = parseFirebaseAuthError(err);
      if (!parsed.ignored) {
        setAuthErrorDetail(parsed);
        setCloudError(parsed.message);
      }
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setCloudError(null);
    setAuthErrorDetail(null);
    await signOutUser();
    setStatusMessage('Berhasil keluar dari akun Google. Edit lokal tetap tersimpan di perangkat ini.');
    setTimeout(() => setStatusMessage(''), 3200);
  }, []);

  // Save current workspace to Cloud (create new or update existing with version conflict detection)
  const handleSaveCurrentToCloud = useCallback(
    async (
      customTitle?: string,
      asNewCopy = false,
      forceOverwrite = false,
      silent = false
    ) => {
      if (!cloudUser) return;
      if (isCloudSyncInFlightRef.current) return;
      isCloudSyncInFlightRef.current = true;
      setCloudSyncStatus('syncing');
      setCloudError(null);

      const resolvedTitle = (customTitle || currentPersistedData.currentProject.title || 'Proyek Tanpa Judul').trim();
      const { payload } = prepareCloudPayload({
        ...currentPersistedData,
        currentProject: {
          ...currentPersistedData.currentProject,
          title: resolvedTitle,
        },
      });
      const nextFingerprint = JSON.stringify({ title: resolvedTitle, payload });

      try {
        if (!activeCloudProjectId || asNewCopy) {
          const created = await createCloudProject(cloudUser, resolvedTitle, currentPersistedData);
          setActiveCloudProjectId(created.id);
          setActiveCloudProjectVersion(created.version);
          rememberActiveCloudLink(cloudUser.uid, created.id, created.version);
          setCurrentProject((prev) => ({ ...prev, title: created.title }));
          setCloudProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
          setCloudConflictInfo(null);
          setCloudSyncStatus('synced');
          lastSyncedCloudFingerprintRef.current = nextFingerprint;
          if (!silent) {
            setStatusMessage(`Proyek "${created.title}" berhasil disimpan ke Cloud!`);
            setTimeout(() => setStatusMessage(''), 3200);
          }
        } else {
          const result = await saveCloudProject(
            cloudUser,
            activeCloudProjectId,
            activeCloudProjectVersion,
            resolvedTitle,
            currentPersistedData,
            forceOverwrite
          );

          if (result.status === 'conflict') {
            setCloudSyncStatus('conflict');
            setCloudConflictInfo({
              projectId: activeCloudProjectId,
              remoteVersion: result.remoteVersion,
              remoteDevice: result.remoteDevice,
              remoteUpdatedAtMs: result.remoteUpdatedAtMs,
            });
            setStatusMessage(
              `Konflik versi terdeteksi (v${result.remoteVersion} dari ${result.remoteDevice}). Buka menu Cloud untuk memilih versi.`
            );
            setTimeout(() => setStatusMessage(''), 5500);
          } else {
            const savedProj = result.project;
            setActiveCloudProjectVersion(savedProj.version);
            rememberActiveCloudLink(cloudUser.uid, savedProj.id, savedProj.version);
            if (currentProject.title !== savedProj.title) {
              setCurrentProject((prev) => ({ ...prev, title: savedProj.title }));
            }
            setCloudProjects((prev) => {
              const others = prev.filter((p) => p.id !== savedProj.id);
              return [savedProj, ...others];
            });
            setCloudConflictInfo(null);
            setCloudSyncStatus('synced');
            lastSyncedCloudFingerprintRef.current = nextFingerprint;
            if (!silent) {
              setStatusMessage(`Proyek "${savedProj.title}" tersinkronisasi ke Cloud (v${savedProj.version}).`);
              setTimeout(() => setStatusMessage(''), 3000);
            }
          }
        }
      } catch (err) {
        setCloudSyncStatus('error');
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Quota exceeded')) {
          setCloudError('Kuota harian penyimpanan cloud sedang penuh. Coba lagi besok atau simpan lokal.');
        } else {
          setCloudError('Gagal menyinkronkan ke Cloud. Pastikan koneksi internet aktif.');
        }
      } finally {
        isCloudSyncInFlightRef.current = false;
      }
    },
    [
      cloudUser,
      activeCloudProjectId,
      activeCloudProjectVersion,
      currentPersistedData,
      currentProject.title,
      rememberActiveCloudLink,
    ]
  );

  // Hydrate an isolated Cloud project into the editor (saves current local project first so it is never overwritten!)
  const handleOpenCloudProject = useCallback(
    async (projectId: string) => {
      if (!cloudUser) return;
      setCloudError(null);
      setIsPlaying(false);
      // Save current local project before switching to the cloud project
      if (hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      hasHydratedRef.current = false;

      try {
        const record = await getCloudProjectById(projectId);
        if (!record || !record.payload) {
          setCloudError('Proyek cloud tidak ditemukan atau sudah dihapus.');
          hasHydratedRef.current = true;
          return;
        }
        // Attach to matching local project slot (or create a dedicated local slot so other local projects stay untouched!)
        const existingLocalForCloud = localProjects.find(
          (p) => p.cloudProjectId === record.id && !p.deletedAt
        );
        const targetLocalId = existingLocalForCloud
          ? existingLocalForCloud.id
          : createLocalProjectId();
        setActiveLocalProject(targetLocalId);

        const saved = record.payload;
        const urlByMediaId = new Map<string, string>();
        let missingLocalFootageCount = 0;

        const restoredClips: VideoClip[] = [];
        for (const clip of saved.videoClips || []) {
          if (clip.mediaId) {
            let restoredUrl = urlByMediaId.get(clip.mediaId);
            if (!restoredUrl) {
              const storedMedia = await getMediaBlob(clip.mediaId);
              if (storedMedia?.blob) {
                restoredUrl = URL.createObjectURL(storedMedia.blob);
                urlByMediaId.set(clip.mediaId, restoredUrl);
              }
            }
            if (restoredUrl) {
              restoredClips.push({ ...clip, sourceUrl: restoredUrl });
            } else {
              missingLocalFootageCount += 1;
              restoredClips.push({
                ...clip,
                sourceUrl: clip.sourceUrl || SAMPLE_PROJECTS[0].videoUrl,
              });
            }
          } else {
            restoredClips.push({
              ...clip,
              sourceUrl: clip.sourceUrl || SAMPLE_PROJECTS[0].videoUrl,
            });
          }
        }

        let restoredExplainer = saved.explainerProject || null;
        if (restoredExplainer && saved.explainerAudioMediaId) {
          const audioRecord = await getMediaBlob(saved.explainerAudioMediaId);
          if (audioRecord?.blob) {
            explainerAudioMediaIdRef.current = saved.explainerAudioMediaId;
            restoredExplainer = {
              ...restoredExplainer,
              audioUrl: URL.createObjectURL(audioRecord.blob),
            };
          }
        } else {
          explainerAudioMediaIdRef.current = undefined;
        }

        let restoredBgm: BgmTrack | null = null;
        if (saved.bgmTrack) {
          if (saved.bgmTrack.mediaId) {
            const bgmRecord = await getMediaBlob(saved.bgmTrack.mediaId);
            if (bgmRecord?.blob) {
              restoredBgm = {
                ...saved.bgmTrack,
                url: URL.createObjectURL(bgmRecord.blob),
              };
            }
          } else if (saved.bgmTrack.url && !saved.bgmTrack.url.startsWith('blob:')) {
            restoredBgm = saved.bgmTrack;
          }
        }

        let restoredNarrator: NarratorTrack | null = null;
        if (saved.narratorTrack) {
          if (saved.narratorTrack.mediaId) {
            const narRecord = await getMediaBlob(saved.narratorTrack.mediaId);
            if (narRecord?.blob) {
              restoredNarrator = {
                ...saved.narratorTrack,
                url: URL.createObjectURL(narRecord.blob),
              };
            }
          } else if (saved.narratorTrack.url && !saved.narratorTrack.url.startsWith('blob:')) {
            restoredNarrator = saved.narratorTrack;
          }
        }

        const restoredBrolls: BrollItem[] = [];
        for (const b of saved.brolls || []) {
          if (b.mediaId) {
            let restoredBrollUrl = urlByMediaId.get(b.mediaId);
            if (!restoredBrollUrl) {
              const mediaRec = await getMediaBlob(b.mediaId);
              if (mediaRec?.blob) {
                restoredBrollUrl = URL.createObjectURL(mediaRec.blob);
                urlByMediaId.set(b.mediaId, restoredBrollUrl);
              }
            }
            restoredBrolls.push(restoredBrollUrl ? { ...b, url: restoredBrollUrl } : b);
          } else {
            restoredBrolls.push(b);
          }
        }

        const wasIntentionallyEmptyV1 =
          Array.isArray(saved.videoClips) &&
          saved.videoClips.length === 0 &&
          !saved.currentProject?.videoUrl;

        const primaryUrl = wasIntentionallyEmptyV1
          ? ''
          : restoredClips[0]?.sourceUrl ||
            (saved.currentProject?.videoUrl && !saved.currentProject.videoUrl.startsWith('blob:')
              ? saved.currentProject.videoUrl
              : SAMPLE_PROJECTS[0].videoUrl);

        if (wasIntentionallyEmptyV1) {
          setVideoClips([]);
        } else if (restoredClips.length > 0) {
          setVideoClips(restoredClips);
        } else {
          setVideoClips([
            {
              id: `clip-cloud-${Date.now()}`,
              sourceUrl: primaryUrl,
              title: record.title,
              startSec: 0,
              duration: record.duration || 15,
              sourceStartSec: 0,
              sourceDuration: record.duration || 15,
              speed: 1,
              volume: 1,
              muted: false,
            },
          ]);
        }

        const restoredOverlayTracks: OverlayVideoTrack[] = [];
        for (const tr of saved.overlayVideoTracks || []) {
          const restoredTrackClips: VideoClip[] = [];
          for (const clip of tr.clips || []) {
            if (clip.mediaId) {
              let restoredUrl = urlByMediaId.get(clip.mediaId);
              if (!restoredUrl) {
                const mediaRec = await getMediaBlob(clip.mediaId);
                if (mediaRec?.blob) {
                  restoredUrl = URL.createObjectURL(mediaRec.blob);
                  urlByMediaId.set(clip.mediaId, restoredUrl);
                }
              }
              if (restoredUrl) {
                restoredTrackClips.push({ ...clip, sourceUrl: restoredUrl });
              }
            } else if (clip.sourceUrl && !clip.sourceUrl.startsWith('blob:')) {
              restoredTrackClips.push(clip);
            }
          }
          restoredOverlayTracks.push({ ...tr, clips: restoredTrackClips });
        }

        setVideoUrl(primaryUrl);
        setCurrentProject({
          ...(saved.currentProject || SAMPLE_PROJECTS[0]),
          title: record.title,
          videoUrl: primaryUrl,
        });
        setAspectRatio(record.aspectRatio);
        setDuration(record.duration > 0 ? record.duration : 15);
        setCurrentTime(0);
        if (saved.layoutSettings) setLayoutSettings(saved.layoutSettings);
        if (saved.filterSettings) setFilterSettings(saved.filterSettings);
        setProjectTheme(record.projectTheme || 'viral-retention');
        setOverlayVideoTracks(restoredOverlayTracks);
        setCaptions(Array.isArray(saved.captions) ? saved.captions : []);
        setBrolls(restoredBrolls);
        setScripts(Array.isArray(saved.scripts) ? saved.scripts : []);
        setStickers(Array.isArray(saved.stickers) ? saved.stickers : []);
        setZoomKeyframes(Array.isArray(saved.zoomKeyframes) ? saved.zoomKeyframes : []);
        setRawTranscript(typeof saved.rawTranscript === 'string' ? saved.rawTranscript : '');
        setTranscriptSpan(saved.transcriptSpan || null);
        if (saved.trackVisibility) setTrackVisibility(saved.trackVisibility);
        setAudioDucking(Boolean(saved.audioDucking));
        setBgmTrack(restoredBgm);
        setNarratorTrack(restoredNarrator);
        setExplainerProject(restoredExplainer);
        setSelectedTimelineItem(null);
        setUndoStack([]);
        setRedoStack([]);

        setActiveCloudProjectId(record.id);
        setActiveCloudProjectVersion(record.version);
        rememberActiveCloudLink(cloudUser.uid, record.id, record.version);
        setCloudConflictInfo(null);
        setCloudSyncStatus('synced');
        setCloudProjects((prev) => [record, ...prev.filter((p) => p.id !== record.id)]);

        const { payload: syncedPayload } = prepareCloudPayload(saved);
        lastSyncedCloudFingerprintRef.current = JSON.stringify({
          title: record.title,
          payload: syncedPayload,
        });

        if (missingLocalFootageCount > 0) {
          setStatusMessage(
            `Proyek "${record.title}" dimuat dari Cloud! ${missingLocalFootageCount} footage video lokal belum ada di perangkat ini — silakan unggah file videonya untuk pratinjau penuh.`
          );
          setTimeout(() => setStatusMessage(''), 6500);
        } else {
          setStatusMessage(`Proyek Cloud "${record.title}" (v${record.version}) berhasil dibuka!`);
          setTimeout(() => setStatusMessage(''), 3200);
        }
      } catch {
        setCloudError('Gagal membuka proyek dari cloud.');
      } finally {
        window.requestAnimationFrame(() => {
          hasHydratedRef.current = true;
        });
      }
    },
    [
      cloudUser,
      rememberActiveCloudLink,
      setSelectedTimelineItem,
      persistWorkspaceNow,
      localProjects,
      setActiveLocalProject,
    ]
  );

  const handleRenameCloudProject = useCallback(
    async (projectId: string, newTitle: string) => {
      if (!cloudUser) return;
      try {
        const res = await renameCloudProject(projectId, newTitle);
        setCloudProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? { ...p, title: res.title, version: res.version, updatedAtMs: Date.now() }
              : p
          )
        );
        if (activeCloudProjectId === projectId) {
          setActiveCloudProjectVersion(res.version);
          rememberActiveCloudLink(cloudUser.uid, projectId, res.version);
          setCurrentProject((prev) => ({ ...prev, title: res.title }));
        }
      } catch {
        setCloudError('Gagal mengganti nama proyek di cloud.');
      }
    },
    [cloudUser, activeCloudProjectId, rememberActiveCloudLink]
  );

  const handleDeleteCloudProject = useCallback(
    async (projectId: string) => {
      if (!cloudUser) return;
      try {
        await deleteCloudProject(projectId);
        setCloudProjects((prev) => prev.filter((p) => p.id !== projectId));
        if (activeCloudProjectId === projectId) {
          setActiveCloudProjectId(null);
          setActiveCloudProjectVersion(1);
          rememberActiveCloudLink(cloudUser.uid, null, 1);
          setCloudConflictInfo(null);
          setCloudSyncStatus('idle');
        }
        setStatusMessage('Proyek berhasil dihapus dari Cloud.');
        setTimeout(() => setStatusMessage(''), 2800);
      } catch {
        setCloudError('Gagal menghapus proyek dari cloud.');
      }
    },
    [cloudUser, activeCloudProjectId, rememberActiveCloudLink]
  );

  // Quota-efficient debounced Cloud Auto-Sync (3s delay, strictly skipping no-op writes!)
  useEffect(() => {
    if (
      !authReady ||
      !cloudUser ||
      !activeCloudProjectId ||
      !hasHydratedRef.current ||
      cloudSyncStatus === 'conflict'
    ) {
      return;
    }

    const { payload } = prepareCloudPayload(currentPersistedData);
    const nextFingerprint = JSON.stringify({
      title: currentPersistedData.currentProject.title,
      payload,
    });
    if (nextFingerprint === lastSyncedCloudFingerprintRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      handleSaveCurrentToCloud(undefined, false, false, true);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    cloudUser,
    activeCloudProjectId,
    cloudSyncStatus,
    currentPersistedData,
    handleSaveCurrentToCloud,
  ]);

  const activeCloudProjectTitle = useMemo(() => {
    if (!activeCloudProjectId) return null;
    return cloudProjects.find((p) => p.id === activeCloudProjectId)?.title || currentProject.title;
  }, [activeCloudProjectId, cloudProjects, currentProject.title]);

  const handleManualSave = useCallback(() => {
    persistWorkspaceNow(true);
    if (cloudUser && activeCloudProjectId) {
      handleSaveCurrentToCloud(undefined, false, false, false);
    }
  }, [persistWorkspaceNow, cloudUser, activeCloudProjectId, handleSaveCurrentToCloud]);

  // Upload Real Background Music (BGM) Audio File & persist in IndexedDB
  const handleUploadBgm = useCallback(async (file: File) => {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const mediaId = `bgm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveMediaBlob(mediaId, file, file.name);

      const audioDur = await new Promise<number>((resolve) => {
        const tempAudio = new Audio();
        tempAudio.preload = 'metadata';
        tempAudio.src = url;
        tempAudio.onloadedmetadata = () => {
          resolve(
            tempAudio.duration && Number.isFinite(tempAudio.duration) && tempAudio.duration > 0
              ? tempAudio.duration
              : 30
          );
        };
        tempAudio.onerror = () => resolve(30);
      });

      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 34) || 'Musik Latar';
      setBgmTrack((prev) => {
        if (prev?.url?.startsWith('blob:')) {
          URL.revokeObjectURL(prev.url);
        }
        return {
          id: `bgm-track-${Date.now()}`,
          mediaId,
          title: cleanTitle,
          url,
          duration: Number(audioDur.toFixed(2)),
          volume: 0.35,
          muted: false,
          loop: true,
        };
      });

      setStatusMessage(`Musik BGM "${cleanTitle}" siap diputar & ikut dirender saat ekspor.`);
      setTimeout(() => setStatusMessage(''), 3400);
      setActionLogs((prev) => [
        {
          id: `bgm-log-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          command: `Impor BGM: ${cleanTitle}`,
          actionSummary: `Musik latar (${audioDur.toFixed(1)} dtk) ditambahkan ke track A1 Audio (volume 35%, loop aktif).`,
          directorTip: 'Atur volume BGM di panel Media atau aktifkan Audio Ducking agar suara pembicara tetap jelas.',
          source: 'text',
        },
        ...prev,
      ]);
    } catch (err) {
      console.error('[App] Failed to import BGM:', err);
      setStatusMessage('Gagal memuat file audio BGM. Coba format MP3 atau WAV.');
      setTimeout(() => setStatusMessage(''), 3500);
    }
  }, []);

  const handleUpdateBgm = useCallback((updated: BgmTrack) => {
    setBgmTrack(updated);
  }, []);

  const handleRemoveBgm = useCallback(() => {
    setBgmTrack((prev) => {
      if (prev?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(prev.url);
      }
      return null;
    });
    setStatusMessage('Musik latar BGM dihapus dari track A1 Audio.');
    setTimeout(() => setStatusMessage(''), 2400);
  }, []);

  // Real AI Auto-Caption / Raw Transcript Extraction across ALL audible V1 video clips
  // (Never modifies B-Roll, motion graphics, color, layout, or video clip cuts)
  const handleAutoCaptionFromAudio = useCallback(
    async (
      style: CaptionItem['style'],
      options?: { applyImmediately?: boolean }
    ): Promise<{
      ok: boolean;
      count?: number;
      transcript?: string;
      clipCount?: number;
      error?: string;
      wasTrimmed?: boolean;
    }> => {
      const applyImmediately = options?.applyImmediately ?? true;
      try {
        setIsPlaying(false);
        setStatusMessage(
          videoClips.length > 1
            ? `Mengekstrak audio ringan dari ${videoClips.length} klip V1 di timeline...`
            : 'Mengekstrak audio ringan dari footage video...'
        );
        const extracted = await extractVideoAudioWavBase64(videoClips, videoUrl);

        setStatusMessage('Mentranskripsi ucapan suara dengan Gemini AI...');
        const result = await requestAutoCaptionFromAudio({
          audioBase64: extracted.audioBase64,
          mimeType: extracted.mimeType,
          durationSec: extracted.durationSec,
          style,
        });

        const transcriptText = (result.transcript || '').trim();
        if (!transcriptText && (!result.captions || result.captions.length === 0)) {
          throw new Error('Tidak ada kalimat ucapan yang terdeteksi pada audio video.');
        }

        const resolvedTranscript =
          transcriptText ||
          (result.captions || [])
            .map((c) => c.text)
            .join(' ')
            .trim();

        setRawTranscript(resolvedTranscript);
        setTranscriptSpan({
          startOffsetSec: extracted.startOffsetSec,
          durationSec: extracted.durationSec,
          clipCount: extracted.clipCount,
        });

        if (!applyImmediately) {
          setStatusMessage(
            `Transkrip mentah berhasil diekstrak dari ${extracted.clipCount} klip! Silakan cek/edit dulu lalu klik Pasang Subtitle.`
          );
          setTimeout(() => setStatusMessage(''), 4500);
          return {
            ok: true,
            count: 0,
            transcript: resolvedTranscript,
            clipCount: extracted.clipCount,
            wasTrimmed: extracted.wasTrimmed,
          };
        }

        const startOffset = extracted.startOffsetSec;
        const mappedCaptions: CaptionItem[] =
          result.captions && result.captions.length > 0
            ? result.captions.map((c, idx) => ({
                id: c.id || `auto-cap-${Date.now()}-${idx}`,
                text: c.text,
                startSec: Number((c.startSec + startOffset).toFixed(2)),
                endSec: Number((c.endSec + startOffset).toFixed(2)),
                style: c.style || style,
                color: c.color || '#FACC15',
                highlightWord: c.highlightWord,
              }))
            : buildCaptionsFromRawTranscript({
                transcript: resolvedTranscript,
                startOffsetSec: startOffset,
                durationSec: extracted.durationSec,
                style,
              });

        if (mappedCaptions.length === 0) {
          throw new Error('Tidak ada kalimat ucapan yang terdeteksi pada audio video.');
        }

        commitTimelineHistory();
        setCaptions(mappedCaptions);
        setCurrentTime(mappedCaptions[0].startSec);
        setSelectedTimelineItem({ track: 'caption', id: mappedCaptions[0].id });

        setActionLogs((prev) => [
          {
            id: `autocap-log-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            command: `Ekstrak Caption (${extracted.clipCount} klip V1)`,
            actionSummary: `Berhasil mentranskripsi suara dari ${extracted.clipCount} klip video menjadi ${mappedCaptions.length} subtitle tanpa mengubah B-Roll atau potongan.`,
            directorTip:
              'Kamu bisa koreksi ejaan langsung di kotak Transkrip Mentah lalu klik Perbarui Subtitle tanpa perlu transkripsi ulang.',
            source: 'voice',
          },
          ...prev,
        ]);

        setStatusMessage(
          `Auto-Caption selesai! ${mappedCaptions.length} subtitle dipasang dari ${extracted.clipCount} klip video.`
        );
        setTimeout(() => setStatusMessage(''), 4000);

        return {
          ok: true,
          count: mappedCaptions.length,
          transcript: resolvedTranscript,
          clipCount: extracted.clipCount,
          wasTrimmed: extracted.wasTrimmed,
        };
      } catch (err: any) {
        const msg = err?.message || 'Gagal mentranskripsi suara video.';
        setStatusMessage(msg);
        setTimeout(() => setStatusMessage(''), 4500);
        return { ok: false, error: msg };
      }
    },
    [videoClips, videoUrl, commitTimelineHistory]
  );

  // Instant 0ms rebuild of timeline subtitles from the user-edited Raw Transcript
  // (Never touches B-Rolls, motion graphics, color, layout, or V1 video cuts)
  const handleApplyRawTranscriptToTimeline = useCallback(
    (transcriptText: string, style: CaptionItem['style']) => {
      const cleaned = transcriptText.trim();
      if (!cleaned) return 0;

      const sortedClips = [...videoClips].sort((a, b) => a.startSec - b.startSec);
      const fallbackStart = sortedClips[0]?.startSec ?? 0;
      const fallbackEnd =
        sortedClips.length > 0
          ? sortedClips.reduce((max, c) => Math.max(max, c.startSec + c.duration), duration)
          : duration;

      const startOffsetSec = transcriptSpan?.startOffsetSec ?? fallbackStart;
      const durationSec = transcriptSpan?.durationSec ?? Math.max(2, fallbackEnd - fallbackStart);

      const built = buildCaptionsFromRawTranscript({
        transcript: cleaned,
        startOffsetSec,
        durationSec,
        style,
      });

      if (built.length === 0) return 0;

      setRawTranscript(transcriptText);
      commitTimelineHistory();
      setCaptions(built);
      setCurrentTime(built[0].startSec);
      setSelectedTimelineItem({ track: 'caption', id: built[0].id });
      setStatusMessage(
        `${built.length} subtitle diperbarui dari transkrip mentah (B-Roll & potongan tetap aman).`
      );
      setTimeout(() => setStatusMessage(''), 3500);
      return built.length;
    },
    [videoClips, duration, transcriptSpan, commitTimelineHistory]
  );

  // Update Transition & Auto-Sync SFX on a single V1 Video clip or B-Roll clip
  const handleUpdateClipTransition = useCallback(
    (target: { track: 'video' | 'broll'; id: string }, patch: TransitionPatch) => {
      commitTimelineHistory();
      if (target.track === 'video') {
        setVideoClips((prev) =>
          prev.map((c) => (c.id === target.id ? { ...c, ...patch } : c))
        );
      } else {
        setBrolls((prev) =>
          prev.map((b) => (b.id === target.id ? { ...b, ...patch } : b))
        );
      }
    },
    [commitTimelineHistory]
  );

  // 1-Click Apply Transition & Auto-Sync SFX to all V1 cuts or all B-Roll clips
  const handleApplyTransitionToAll = useCallback(
    (track: 'video' | 'broll', patch: TransitionPatch) => {
      commitTimelineHistory();
      const meta = getTransitionMeta(patch.transitionIn);
      if (track === 'video') {
        setVideoClips((prev) =>
          prev.map((c, idx) =>
            prev.length > 1 && idx === 0 ? c : { ...c, ...patch }
          )
        );
        const appliedCount = videoClips.length > 1 ? videoClips.length - 1 : videoClips.length;
        setStatusMessage(
          `Transisi "${meta.label}"${
            patch.sfxType !== 'none' ? ` + SFX ${patch.sfxType}` : ''
          } diterapkan ke ${appliedCount} potongan V1.`
        );
      } else {
        setBrolls((prev) => prev.map((b) => ({ ...b, ...patch })));
        setStatusMessage(
          `Transisi "${meta.label}"${
            patch.sfxType !== 'none' ? ` + SFX ${patch.sfxType}` : ''
          } diterapkan ke seluruh ${brolls.length} klip B-Roll.`
        );
      }
      setTimeout(() => setStatusMessage(''), 3200);
    },
    [commitTimelineHistory, videoClips.length, brolls.length]
  );

  // Jump playhead right before a clip's transition point and play immediately
  const handlePreviewTransitionAt = useCallback((startSec: number) => {
    const preRoll = startSec > 0.45 ? Number((startSec - 0.35).toFixed(2)) : 0;
    setCurrentTime(preRoll);
    setIsPlaying(true);
  }, []);

  // Update Camera Motion / Keyframes on a single V1 Video segment
  const handleUpdateClipCameraMotion = useCallback(
    (clipId: string, config: CameraMotionConfig) => {
      commitTimelineHistory();
      setVideoClips((prev) =>
        prev.map((c) => (c.id === clipId ? { ...c, cameraMotion: config } : c))
      );
    },
    [commitTimelineHistory]
  );

  // 1-Click Global Camera Motion (Auto Dynamic Rhythm / Apply Same / Reset Static)
  const handleApplyCameraMotionToAll = useCallback(
    (mode: 'same' | 'auto-rhythm' | 'reset', config?: CameraMotionConfig) => {
      commitTimelineHistory();
      if (mode === 'reset') {
        setVideoClips((prev) =>
          prev.map((c) => ({ ...c, cameraMotion: { ...DEFAULT_CAMERA_MOTION } }))
        );
        setStatusMessage('Seluruh segmen V1 dikembalikan ke kamera statis.');
      } else if (mode === 'auto-rhythm') {
        setVideoClips((prev) =>
          prev.map((c, idx) => {
            const preset = AUTO_CAMERA_RHYTHM[idx % AUTO_CAMERA_RHYTHM.length];
            return {
              ...c,
              cameraMotion: {
                type: preset.type,
                intensity: preset.intensity,
                easing: preset.easing,
                focusX: 0.5,
                focusY: 0.38,
              },
            };
          })
        );
        setStatusMessage(
          `Auto Kamera Dinamis diterapkan bergantian ke ${videoClips.length} segmen V1.`
        );
      } else if (config) {
        const meta = getCameraMotionMeta(config.type);
        setVideoClips((prev) => {
          const refClip = prev.find((c) => c.cameraMotion === config) || prev[0];
          const refDur = Math.max(0.5, refClip?.duration || 1);
          return prev.map((c) => {
            if (config.type === 'custom-keyframes' && config.keyframes?.length) {
              const scaledKeyframes = config.keyframes.map((kf, kIdx) => ({
                ...kf,
                id: `kf-${Date.now()}-${c.id}-${kIdx}`,
                timeOffset: Number(
                  Math.max(0, Math.min(c.duration, (kf.timeOffset / refDur) * c.duration)).toFixed(2)
                ),
              }));
              return {
                ...c,
                cameraMotion: { ...config, keyframes: scaledKeyframes },
              };
            }
            return { ...c, cameraMotion: { ...config } };
          });
        });
        setStatusMessage(
          `Gerak kamera "${meta.label}" disamakan ke seluruh ${videoClips.length} segmen V1.`
        );
      }
      setTimeout(() => setStatusMessage(''), 3200);
    },
    [commitTimelineHistory, videoClips.length]
  );

  // Jump playhead to start of V1 clip and play immediately to inspect camera motion
  const handlePreviewCameraClip = useCallback((startSec: number) => {
    setCurrentTime(Math.max(0, Number(startSec.toFixed(2))));
    setIsPlaying(true);
  }, []);

  // Send the verified raw transcript straight into the AI B-Roll Studio generator
  const handleSendTranscriptToBrollAI = useCallback((transcriptText: string) => {
    setBrollModalInitialScript(transcriptText.trim());
    setEditingBroll(null);
    setIsDocBrollOpen(true);
  }, []);

  // CapCut-Style Safe New Project: ALWAYS saves the current project first so previous work is NEVER overwritten!
  const handleCreateNewProject = useCallback(
    async (customTitle?: string, template?: SampleProject) => {
      setIsPlaying(false);
      if (hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      hasHydratedRef.current = false;

      const now = new Date();
      const stamp = `${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const starter = template || SAMPLE_PROJECTS[0];
      const nextTitle = customTitle?.trim() || `Proyek ${stamp}`;
      const freshLocalId = createLocalProjectId();
      setActiveLocalProject(freshLocalId);

      // Detach Cloud link so edits in this brand-new project never overwrite the previous cloud project
      setActiveCloudProjectId(null);
      setActiveCloudProjectVersion(1);
      setCloudConflictInfo(null);
      setCloudSyncStatus('idle');
      lastSyncedCloudFingerprintRef.current = '';
      if (cloudUser) {
        rememberActiveCloudLink(cloudUser.uid, null, 1);
      }

      const freshProject: SampleProject = {
        ...starter,
        id: `proj-${Date.now()}`,
        title: nextTitle,
      };
      const freshClip: VideoClip = {
        id: `clip-fresh-${Date.now()}`,
        sourceUrl: starter.videoUrl,
        title: nextTitle,
        startSec: 0,
        duration: starter.duration || 15,
        sourceStartSec: 0,
        sourceDuration: starter.duration || 15,
        speed: 1,
        volume: 1,
        muted: false,
      };

      explainerAudioMediaIdRef.current = undefined;
      setCurrentProject(freshProject);
      setVideoUrl(starter.videoUrl);
      setAspectRatio(starter.aspectRatio);
      setDuration(starter.duration || 15);
      setCurrentTime(0);
      setLayoutSettings(DEFAULT_LAYOUT_SETTINGS);
      setFilterSettings(starter.defaultFilter || FILTER_PRESETS['cinematic-teal']);
      setVideoClips([freshClip]);
      setOverlayVideoTracks([]);
      setCaptions(template?.defaultCaptions || []);
      setBrolls(template?.defaultBroll || []);
      setScripts([]);
      setStickers([]);
      setZoomKeyframes([]);
      setAudioDucking(false);
      setBgmTrack(null);
      setNarratorTrack(null);
      setNarratorError(null);
      setExplainerProject(null);
      setRawTranscript('');
      setTranscriptSpan(null);
      setBrollModalInitialScript('');
      setTrackVisibility({
        script: true,
        caption: true,
        broll: true,
        video: true,
        audio: true,
      });
      setSelectedTimelineItem(null);
      setUndoStack([]);
      setRedoStack([]);

      const initialPayload: PersistedProjectData = {
        currentProject: freshProject,
        aspectRatio: starter.aspectRatio,
        duration: starter.duration || 15,
        previewQuality,
        layoutSettings: DEFAULT_LAYOUT_SETTINGS,
        filterSettings: starter.defaultFilter || FILTER_PRESETS['cinematic-teal'],
        projectTheme,
        videoClips: [freshClip],
        captions: template?.defaultCaptions || [],
        brolls: template?.defaultBroll || [],
        scripts: [],
        stickers: [],
        zoomKeyframes: [],
        audioDucking: false,
        bgmTrack: null,
        narratorTrack: null,
        explainerProject: null,
        rawTranscript: '',
        transcriptSpan: null,
        trackVisibility: {
          script: true,
          caption: true,
          broll: true,
          video: true,
          audio: true,
        },
      };

      const savedNew = await saveLocalProject(freshLocalId, initialPayload, {
        title: nextTitle,
        cloudProjectId: null,
      });
      if (savedNew.ok) {
        setLastSavedAt(savedNew.savedAt);
        setSaveStatus('saved');
      }
      await refreshLocalProjectsList();
      setStatusMessage(
        `Proyek baru "${nextTitle}" dibuat · Proyek sebelumnya tetap tersimpan aman di Projects Hub.`
      );
      setTimeout(() => setStatusMessage(''), 3400);

      window.requestAnimationFrame(() => {
        hasHydratedRef.current = true;
      });
    },
    [
      persistWorkspaceNow,
      setActiveLocalProject,
      cloudUser,
      rememberActiveCloudLink,
      previewQuality,
      projectTheme,
      refreshLocalProjectsList,
    ]
  );

  // MARKETEAM Bridge: Receive URL Deep-Link (`?source=marketeam`) on first mount without overwriting active project
  useEffect(() => {
    const deepLinked = parseMarketeamDeepLink(window.location.search);
    if (deepLinked) {
      const nextState = { items: [deepLinked], activeIndex: 0 };
      setMarketeamItems(nextState.items);
      setMarketeamActiveIndex(0);
      saveMarketeamSession(nextState);
      clearMarketeamUrlQuery();
      setStatusMessage(
        `Paket naskah MARKETEAM "${deepLinked.title}" dimuat (proyek aktif tetap aman).`
      );
      setTimeout(() => setStatusMessage(''), 4200);
      return;
    }

    const restored = loadMarketeamSession();
    if (restored && restored.items.length > 0) {
      setMarketeamItems(restored.items);
      setMarketeamActiveIndex(restored.activeIndex);
    }
  }, []);

  const handleImportMarketeamJson = useCallback(async (file: File) => {
    const { items, error } = await parseMarketeamJsonFile(file);
    if (error || items.length === 0) {
      setStatusMessage(error || 'Gagal membaca file MARKETEAM (.json).');
      setTimeout(() => setStatusMessage(''), 4500);
      return;
    }
    const nextState = { items, activeIndex: 0 };
    setMarketeamItems(items);
    setMarketeamActiveIndex(0);
    saveMarketeamSession(nextState);
    setStatusMessage(
      items.length > 1
        ? `${items.length} naskah MARKETEAM dimuat di banner atas. Pilih 1 konten untuk dikerjakan!`
        : `Naskah MARKETEAM "${items[0].title}" dimuat di banner atas (proyek aktif tetap aman).`
    );
    setTimeout(() => setStatusMessage(''), 4200);
  }, []);

  const handleSelectMarketeamIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(Math.max(0, marketeamItems.length - 1), index));
      setMarketeamActiveIndex(clamped);
      saveMarketeamSession({ items: marketeamItems, activeIndex: clamped });
    },
    [marketeamItems]
  );

  const handleDismissMarketeam = useCallback(() => {
    setMarketeamItems([]);
    setMarketeamActiveIndex(0);
    clearMarketeamSession();
  }, []);

  const handleUseMarketeamInExplainer = useCallback((item: MarketeamPayload) => {
    setExplainerInitialPrompt(buildMarketeamExplainerPrompt(item));
    setExplainerInitialRatio(inferAspectRatioFromMarketeam(item));
    setIsExplainerOpen(true);
  }, []);

  const handleUseMarketeamInBrollStudio = useCallback((item: MarketeamPayload) => {
    setEditingBroll(null);
    setBrollModalInitialScript(buildMarketeamBrollInput(item));
    setBrollModalInitialAccent(item.brandColor || '');
    setIsDocBrollOpen(true);
  }, []);

  // Non-destructive 1-click apply from MARKETEAM Supervisor QC rewritten suggestions
  const handleApplyMarketeamQcRevision = useCallback(
    (revision: MarketeamQcRevisionPayload) => {
      const cleanText = (revision.text || '').trim();
      if (!cleanText) return;
      commitTimelineHistory();

      const activeBrand =
        marketeamItems[marketeamActiveIndex]?.brand || 'MARKETEAM';

      if (revision.target === 'hook') {
        setScripts((prev) => {
          const sorted = [...prev].sort((a, b) => a.startSec - b.startSec);
          const target = sorted.find((s) => s.phase === 'hook') || sorted[0];
          if (!target) {
            return [
              {
                id: `qc-hook-${Date.now()}`,
                title: '[Script: HOOK]',
                phase: 'hook',
                narration: cleanText,
                visualCue: 'Visual pembuka hasil revisi QC MARKETEAM',
                audioCue: 'Whoosh pembuka',
                startSec: 0,
                endSec: Math.min(duration || 15, 3.5),
                color: '#F59E0B',
              },
            ];
          }
          return prev.map((s) => (s.id === target.id ? { ...s, narration: cleanText } : s));
        });
        setCaptions((prev) => {
          const sorted = [...prev].sort((a, b) => a.startSec - b.startSec);
          const first = sorted[0];
          if (!first) {
            return [
              {
                id: `qc-cap-hook-${Date.now()}`,
                text: cleanText.slice(0, 140),
                startSec: 0,
                endSec: Math.min(duration || 15, 3.5),
                style: 'alex-hormozi',
                color: '#FACC15',
              },
            ];
          }
          return prev.map((c) =>
            c.id === first.id ? { ...c, text: cleanText.slice(0, 140) } : c
          );
        });
      } else if (revision.target === 'cta') {
        setScripts((prev) => {
          const sorted = [...prev].sort((a, b) => a.startSec - b.startSec);
          const target =
            [...sorted].reverse().find((s) => s.phase === 'cta') ||
            sorted[sorted.length - 1];
          if (!target) {
            const endAt = Math.max(4, duration || 15);
            return [
              {
                id: `qc-cta-${Date.now()}`,
                title: '[Script: CTA]',
                phase: 'cta',
                narration: cleanText,
                visualCue: 'Tampilkan ajakan CTA hasil revisi QC MARKETEAM',
                audioCue: 'Pop penutup',
                startSec: Math.max(0, endAt - 3.5),
                endSec: endAt,
                color: '#22C55E',
              },
            ];
          }
          return prev.map((s) => (s.id === target.id ? { ...s, narration: cleanText } : s));
        });
        setCaptions((prev) => {
          const sorted = [...prev].sort((a, b) => a.startSec - b.startSec);
          const last = sorted[sorted.length - 1];
          if (!last) {
            const endAt = Math.max(4, duration || 15);
            return [
              {
                id: `qc-cap-cta-${Date.now()}`,
                text: cleanText.slice(0, 140),
                startSec: Math.max(0, endAt - 3.5),
                endSec: endAt,
                style: 'neon-glow',
                color: '#4ADE80',
              },
            ];
          }
          return prev.map((c) =>
            c.id === last.id ? { ...c, text: cleanText.slice(0, 140) } : c
          );
        });
      } else {
        const { scripts: nextScripts, captions: nextCaptions, totalDuration } =
          buildMarketeamTimelineClips({
            brand: activeBrand,
            title: currentProject.title,
            script: cleanText,
          });
        setScripts(nextScripts);
        setCaptions(nextCaptions);
        if (totalDuration > duration) {
          setDuration(totalDuration);
        }
      }

      setStatusMessage(
        `${revision.label} berhasil diterapkan ke Script & Teks (tekan Ctrl+Z untuk batal).`
      );
      setTimeout(() => setStatusMessage(''), 4200);
    },
    [
      commitTimelineHistory,
      currentProject.title,
      duration,
      marketeamActiveIndex,
      marketeamItems,
    ]
  );

  // Cancel any in-flight MARKETEAM background auto-VO safely
  const cancelMarketeamAutoVo = useCallback((reason: 'user' | 'switch' = 'user') => {
    if (fallbackNoticeTimerRef.current) {
      window.clearTimeout(fallbackNoticeTimerRef.current);
      fallbackNoticeTimerRef.current = null;
    }
    if (marketeamAutoVoAbortRef.current) {
      marketeamAutoVoAbortRef.current.abort();
      marketeamAutoVoAbortRef.current = null;
    }
    marketeamAutoVoActiveJobRef.current = null;
    setMarketeamAutoVoState({
      status: 'idle',
      targetProjectId: null,
      targetLocalProjectId: null,
    });
    if (reason === 'user') {
      setStatusMessage('Pembuatan suara narator otomatis dibatalkan.');
      setTimeout(() => setStatusMessage(''), 3200);
    }
  }, []);

  // Automatically isolate & cancel auto-VO if user switches away to another project
  useEffect(() => {
    const activeJob = marketeamAutoVoActiveJobRef.current;
    const stateSyncedWithRefs =
      activeLocalProjectIdRef.current === activeLocalProjectId &&
      currentProjectIdRef.current === currentProject.id;
    if (
      activeJob &&
      stateSyncedWithRefs &&
      (activeJob.localProjectId !== activeLocalProjectId ||
        activeJob.projectId !== currentProject.id)
    ) {
      cancelMarketeamAutoVo('switch');
      return;
    }
    if (
      stateSyncedWithRefs &&
      marketeamAutoVoState.status !== 'idle' &&
      marketeamAutoVoState.targetLocalProjectId &&
      marketeamAutoVoState.targetLocalProjectId !== activeLocalProjectId
    ) {
      setMarketeamAutoVoState({
        status: 'idle',
        targetProjectId: null,
        targetLocalProjectId: null,
      });
    }
  }, [activeLocalProjectId, currentProject.id, cancelMarketeamAutoVo, marketeamAutoVoState.status, marketeamAutoVoState.targetLocalProjectId]);

  // Abort any background auto-VO on unmount
  useEffect(() => {
    return () => {
      if (fallbackNoticeTimerRef.current) {
        window.clearTimeout(fallbackNoticeTimerRef.current);
      }
      if (marketeamAutoVoAbortRef.current) {
        marketeamAutoVoAbortRef.current.abort();
      }
    };
  }, []);

  // Non-blocking background auto-VO generator for newly created MARKETEAM draft projects
  const runMarketeamAutoVoiceover = useCallback(
    async (params: {
      targetProjectId: string;
      targetLocalProjectId: string;
      scriptText: string;
      captions: CaptionItem[];
      scripts: ScriptItem[];
      voiceId: NarratorVoiceId;
      title: string;
      packageKey?: string;
      forceOverwrite?: boolean;
    }) => {
      const cleanScript = (params.scriptText || '').trim();
      if (!cleanScript) return;

      // Non-destructive guard: never automatically overwrite an existing narrator track
      if (!params.forceOverwrite && narratorTrackRef.current?.url) {
        return;
      }

      // Prevent duplicate concurrent auto-VO for the exact same target project
      if (
        marketeamAutoVoActiveJobRef.current &&
        marketeamAutoVoActiveJobRef.current.projectId === params.targetProjectId &&
        marketeamAutoVoActiveJobRef.current.localProjectId === params.targetLocalProjectId &&
        !params.forceOverwrite
      ) {
        return;
      }

      if (fallbackNoticeTimerRef.current) {
        window.clearTimeout(fallbackNoticeTimerRef.current);
        fallbackNoticeTimerRef.current = null;
      }
      if (marketeamAutoVoAbortRef.current) {
        marketeamAutoVoAbortRef.current.abort();
      }

      const controller = new AbortController();
      marketeamAutoVoAbortRef.current = controller;
      marketeamAutoVoActiveJobRef.current = {
        projectId: params.targetProjectId,
        localProjectId: params.targetLocalProjectId,
        packageKey: params.packageKey,
      };

      const requestedPersona = getNarratorPersona(params.voiceId);
      setMarketeamAutoVoState({
        status: 'generating',
        targetProjectId: params.targetProjectId,
        targetLocalProjectId: params.targetLocalProjectId,
        voiceId: requestedPersona.id,
        voiceName: requestedPersona.shortName,
        message: `AI sedang membuat suara narator (${requestedPersona.shortName})...`,
      });

      const res = await requestCaptionVoiceover({
        text: cleanScript,
        voiceId: requestedPersona.id,
        styleHint: requestedPersona.styleHint,
        signal: controller.signal,
        enableRetry: true,
        enableEdgeFallback: true,
      });

      const isStillTargetProject =
        activeLocalProjectIdRef.current === params.targetLocalProjectId &&
        currentProjectIdRef.current === params.targetProjectId;

      if (marketeamAutoVoAbortRef.current === controller) {
        marketeamAutoVoAbortRef.current = null;
        marketeamAutoVoActiveJobRef.current = null;
      }

      // Abort or project switch guard: discard audio safely without touching current workspace
      if (controller.signal.aborted || res.aborted || !isStillTargetProject) {
        if (res.audioUrl && res.audioUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(res.audioUrl);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (!res.ok || !res.audioUrl || !res.blob) {
        const errMsg = res.error || 'Gagal membuat suara narator AI secara otomatis.';
        setMarketeamAutoVoState({
          status: 'error',
          targetProjectId: params.targetProjectId,
          targetLocalProjectId: params.targetLocalProjectId,
          voiceId: requestedPersona.id,
          voiceName: requestedPersona.shortName,
          message: errMsg,
          retryPayload: {
            targetProjectId: params.targetProjectId,
            targetLocalProjectId: params.targetLocalProjectId,
            scriptText: cleanScript,
            captions: params.captions,
            scripts: params.scripts,
            voiceId: requestedPersona.id,
            title: params.title,
          },
        });
        return;
      }

      // Re-check non-destructive guard in case user manually added a narrator track while auto-VO was running
      if (!params.forceOverwrite && narratorTrackRef.current?.url) {
        if (res.audioUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(res.audioUrl);
          } catch {
            // ignore
          }
        }
        setMarketeamAutoVoState({
          status: 'idle',
          targetProjectId: null,
          targetLocalProjectId: null,
        });
        return;
      }

      const actualPersona = res.voiceId ? getNarratorPersona(res.voiceId) : requestedPersona;
      const audioDur = Number(Math.max(0.5, res.durationSec || 3).toFixed(2));
      const mediaId = `narrator_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      try {
        await saveMediaBlob(
          mediaId,
          res.blob,
          `narator-${actualPersona.id}.${actualPersona.audioExtension}`
        );
      } catch (storageErr) {
        console.warn('Gagal menyimpan blob auto-VO ke IndexedDB:', storageErr);
      }

      // Re-verify project isolation after async IndexedDB write
      const stillSameAfterSave =
        !controller.signal.aborted &&
        activeLocalProjectIdRef.current === params.targetLocalProjectId &&
        currentProjectIdRef.current === params.targetProjectId;
      if (!stillSameAfterSave) {
        if (res.audioUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(res.audioUrl);
          } catch {
            // ignore
          }
        }
        return;
      }

      // Safely revoke previous narrator blob URL before replacing
      if (narratorTrackRef.current?.url && narratorTrackRef.current.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(narratorTrackRef.current.url);
        } catch {
          // ignore
        }
      }

      const nextTrack: NarratorTrack = {
        id: `narrator-track-${Date.now()}`,
        mediaId,
        url: res.audioUrl,
        title: `Narator AI (${actualPersona.shortName})`,
        voiceId: actualPersona.id,
        voiceLabel: actualPersona.label,
        provider: res.provider || actualPersona.provider,
        startSec: 0,
        duration: audioDur,
        volume: narratorTrackRef.current?.volume ?? 1.0,
        muted: false,
        sourceText: cleanScript,
        mode: 'all',
      };

      // Strict sync: align all captions (and scripts) to actual measured VO audio duration
      const liveCaptions =
        captionsRef.current.length > 0
          ? deduplicateCaptionItems(captionsRef.current)
          : deduplicateCaptionItems(params.captions);
      const alignedCaptions = alignCaptionsToNarratorDuration(liveCaptions, audioDur, 0);

      const liveScripts = scriptsRef.current.length > 0 ? scriptsRef.current : params.scripts;
      const alignedScripts = alignMarketeamScriptsToDuration(liveScripts, audioDur, 0);

      // Tighten project duration to `audioDuration + 0.5s` ONLY when project has no active main video
      const hasActiveMainVideo =
        Boolean(videoUrlRef.current?.trim()) ||
        videoClipsRef.current.some((c) => Boolean(c.sourceUrl?.trim()));
      const tightenedDur = Number(Math.max(1, audioDur + 0.5).toFixed(2));
      const nextDuration = hasActiveMainVideo
        ? Math.max(durationRef.current, tightenedDur)
        : tightenedDur;

      setNarratorTrack(nextTrack);
      setNarratorError(null);
      if (alignedCaptions.length > 0) {
        setCaptions(alignedCaptions);
      }
      if (alignedScripts.length > 0) {
        setScripts(alignedScripts);
      }
      setDuration(nextDuration);
      if (!hasActiveMainVideo) {
        setCurrentProject((prev) =>
          prev.id === params.targetProjectId ? { ...prev, duration: nextDuration } : prev
        );
      }

      // Immediately persist updated snapshot to IndexedDB so refresh keeps audio without re-triggering
      const baseSnapshot = latestPersistedDataRef.current;
      if (baseSnapshot) {
        const updatedSnapshot: PersistedProjectData = {
          ...baseSnapshot,
          currentProject: !hasActiveMainVideo
            ? { ...baseSnapshot.currentProject, duration: nextDuration }
            : baseSnapshot.currentProject,
          duration: nextDuration,
          captions: alignedCaptions.length > 0 ? alignedCaptions : baseSnapshot.captions,
          scripts: alignedScripts.length > 0 ? alignedScripts : baseSnapshot.scripts,
          narratorTrack: nextTrack,
        };
        saveProjectShadowSync(updatedSnapshot);
        const saved = await saveLocalProject(params.targetLocalProjectId, updatedSnapshot, {
          title: params.title,
          cloudProjectId: null,
        });
        if (saved.ok) {
          setLastSavedAt(saved.savedAt);
          setSaveStatus('saved');
          refreshLocalProjectsList().catch(() => {});
        }
      }

      if (res.usedFallback && res.fallbackNotice) {
        setMarketeamAutoVoState({
          status: 'fallback',
          targetProjectId: params.targetProjectId,
          targetLocalProjectId: params.targetLocalProjectId,
          voiceId: actualPersona.id,
          voiceName: actualPersona.shortName,
          message: `${res.fallbackNotice} Durasi disinkronkan ke ${audioDur.toFixed(1)}d.`,
        });
        fallbackNoticeTimerRef.current = window.setTimeout(() => {
          setMarketeamAutoVoState((prev) =>
            prev.status === 'fallback' && prev.targetProjectId === params.targetProjectId
              ? { status: 'idle', targetProjectId: null, targetLocalProjectId: null }
              : prev
          );
        }, 8000);
      } else {
        setMarketeamAutoVoState({
          status: 'idle',
          targetProjectId: null,
          targetLocalProjectId: null,
        });
        setStatusMessage(
          `Suara narator ${actualPersona.shortName} (${audioDur.toFixed(1)}d) siap & durasi proyek tersinkron!`
        );
        setTimeout(() => setStatusMessage(''), 4400);
      }
    },
    [refreshLocalProjectsList]
  );

  const handleRetryMarketeamAutoVo = useCallback(() => {
    const retry = marketeamAutoVoState.retryPayload;
    if (!retry) return;
    void runMarketeamAutoVoiceover({
      ...retry,
      voiceId: narratorVoiceId,
      forceOverwrite: true,
    });
  }, [marketeamAutoVoState.retryPayload, narratorVoiceId, runMarketeamAutoVoiceover]);

  // Safe 1-click MARKETEAM Action C: Saves current project first, creates a SEPARATE new project with HOOK/BODY/CTA clips
  const handleCreateProjectFromMarketeam = useCallback(
    async (item: MarketeamPayload) => {
      if (isCreatingMarketeamProjectRef.current) return;
      isCreatingMarketeamProjectRef.current = true;

      try {
        // Prevent duplicate auto-VO trigger if the exact same MARKETEAM package is already open & active
        const packageKey = getMarketeamPayloadKey(item);
        const existingForKey = lastMarketeamAutoVoKeyRef.current;
        if (
          existingForKey &&
          existingForKey.packageKey === packageKey &&
          activeLocalProjectIdRef.current === existingForKey.localProjectId &&
          currentProjectIdRef.current === existingForKey.projectId &&
          (marketeamAutoVoActiveJobRef.current?.projectId === existingForKey.projectId ||
            Boolean(narratorTrackRef.current?.url))
        ) {
          setStatusMessage(
            'Proyek untuk paket MARKETEAM ini sudah aktif (gunakan panel Narator AI jika ingin buat ulang suara).'
          );
          setTimeout(() => setStatusMessage(''), 3800);
          return;
        }

        setIsPlaying(false);
        window.dispatchEvent(new CustomEvent('obeemotion:stop-audition'));
        cancelMarketeamAutoVo('switch');

        if (hasHydratedRef.current) {
          await persistWorkspaceNow(false, true);
        }
        hasHydratedRef.current = false;

        const starter = SAMPLE_PROJECTS[0];
        const nextTitle = buildMarketeamProjectTitle(item);
        const nextRatio = inferAspectRatioFromMarketeam(item);
        const {
          scripts: mtScripts,
          captions: mtCaptions,
          totalDuration,
          cleanNarrationText,
        } = buildMarketeamTimelineClips(item);
        const freshLocalId = createLocalProjectId();
        setActiveLocalProject(freshLocalId);

        // Detach Cloud link so edits never overwrite previous cloud project
        setActiveCloudProjectId(null);
        setActiveCloudProjectVersion(1);
        setCloudConflictInfo(null);
        setCloudSyncStatus('idle');
        lastSyncedCloudFingerprintRef.current = '';
        if (cloudUser) {
          rememberActiveCloudLink(cloudUser.uid, null, 1);
        }

        const freshProject: SampleProject = {
          ...starter,
          id: `proj-mt-${Date.now()}`,
          title: nextTitle,
          videoUrl: '',
          aspectRatio: nextRatio,
          duration: totalDuration,
        };

        // Sync live refs immediately so non-blocking auto-VO sees exact target project right away
        currentProjectIdRef.current = freshProject.id;
        activeLocalProjectIdRef.current = freshLocalId;
        narratorTrackRef.current = null;
        videoUrlRef.current = '';
        videoClipsRef.current = [];
        captionsRef.current = mtCaptions;
        scriptsRef.current = mtScripts;
        durationRef.current = totalDuration;

        explainerAudioMediaIdRef.current = undefined;
        setCurrentProject(freshProject);
        setVideoUrl('');
        setAspectRatio(nextRatio);
        setDuration(totalDuration);
        setCurrentTime(0);
        setLayoutSettings(DEFAULT_LAYOUT_SETTINGS);
        setFilterSettings(starter.defaultFilter || FILTER_PRESETS['cinematic-teal']);
        setVideoClips([]);
        setOverlayVideoTracks([]);
        setCaptions(mtCaptions);
        setBrolls([]);
        setScripts(mtScripts);
        setStickers([]);
        setZoomKeyframes([]);
        setAudioDucking(false);
        setBgmTrack(null);
        setNarratorTrack(null);
        setNarratorError(null);
        setExplainerProject(null);
        // Use the exact same clean narration text for rawTranscript, captions, scripts & TTS sourceText
        setRawTranscript(cleanNarrationText);
        setTranscriptSpan(null);
        setBrollModalInitialScript(buildMarketeamBrollInput(item));
        setBrollModalInitialAccent(item.brandColor || '');
        setTrackVisibility({
          script: true,
          caption: true,
          broll: true,
          video: true,
          audio: true,
        });
        setSelectedTimelineItem(
          mtScripts[0] ? { track: 'script', id: mtScripts[0].id } : null
        );
        setUndoStack([]);
        setRedoStack([]);

        const initialPayload: PersistedProjectData = {
          currentProject: freshProject,
          aspectRatio: nextRatio,
          duration: totalDuration,
          previewQuality,
          layoutSettings: DEFAULT_LAYOUT_SETTINGS,
          filterSettings: starter.defaultFilter || FILTER_PRESETS['cinematic-teal'],
          projectTheme,
          videoClips: [],
          overlayVideoTracks: [],
          captions: mtCaptions,
          brolls: [],
          scripts: mtScripts,
          stickers: [],
          zoomKeyframes: [],
          audioDucking: false,
          bgmTrack: null,
          narratorTrack: null,
          explainerProject: null,
          rawTranscript: cleanNarrationText,
          transcriptSpan: null,
          trackVisibility: {
            script: true,
            caption: true,
            broll: true,
            video: true,
            audio: true,
          },
        };

        latestPersistedDataRef.current = initialPayload;
        const savedNew = await saveLocalProject(freshLocalId, initialPayload, {
          title: nextTitle,
          cloudProjectId: null,
        });
        if (savedNew.ok) {
          setLastSavedAt(savedNew.savedAt);
          setSaveStatus('saved');
        }
        await refreshLocalProjectsList();
        lastMarketeamAutoVoKeyRef.current = {
          packageKey,
          projectId: freshProject.id,
          localProjectId: freshLocalId,
        };

        const shouldAutoGenerateVo = marketeamAutoVoEnabled && Boolean(cleanNarrationText);
        setStatusMessage(
          shouldAutoGenerateVo
            ? `Proyek baru "${nextTitle}" dibuat (${mtScripts.length} blok). AI sedang membuat suara narator di latar belakang...`
            : `Proyek baru "${nextTitle}" dibuat (${mtScripts.length} blok HOOK/BODY/CTA). Proyek lama tetap aman di Projects Hub.`
        );
        setTimeout(() => setStatusMessage(''), 4400);

        window.requestAnimationFrame(() => {
          hasHydratedRef.current = true;
        });

        // Fire non-blocking background auto-VO immediately so user can keep editing/uploading B-Roll
        if (shouldAutoGenerateVo) {
          void runMarketeamAutoVoiceover({
            targetProjectId: freshProject.id,
            targetLocalProjectId: freshLocalId,
            scriptText: cleanNarrationText,
            captions: mtCaptions,
            scripts: mtScripts,
            voiceId: narratorVoiceId,
            title: nextTitle,
            packageKey,
            forceOverwrite: false,
          });
        }
      } finally {
        isCreatingMarketeamProjectRef.current = false;
      }
    },
    [
      cancelMarketeamAutoVo,
      persistWorkspaceNow,
      setActiveLocalProject,
      cloudUser,
      rememberActiveCloudLink,
      previewQuality,
      projectTheme,
      refreshLocalProjectsList,
      marketeamAutoVoEnabled,
      narratorVoiceId,
      runMarketeamAutoVoiceover,
    ]
  );

  // Create a brand-new project directly from uploaded video files without touching any existing project
  const handleCreateNewProjectFromVideos = useCallback(
    async (files: File[]) => {
      if (!files || files.length === 0) return;
      setIsPlaying(false);
      if (hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      const freshLocalId = createLocalProjectId();
      setActiveLocalProject(freshLocalId);
      setActiveCloudProjectId(null);
      setActiveCloudProjectVersion(1);
      setCloudConflictInfo(null);
      setCloudSyncStatus('idle');
      lastSyncedCloudFingerprintRef.current = '';
      if (cloudUser) {
        rememberActiveCloudLink(cloudUser.uid, null, 1);
      }
      await handleUploadCustomVideos(files, {
        targetLocalProjectId: freshLocalId,
        freshProject: true,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [persistWorkspaceNow, setActiveLocalProject, cloudUser, rememberActiveCloudLink]
  );

  // Switch cleanly to another saved local project from Projects Hub (saves current project first!)
  const handleOpenLocalProject = useCallback(
    async (projectId: string) => {
      if (projectId === activeLocalProjectIdRef.current) return;
      setIsPlaying(false);
      if (hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      hasHydratedRef.current = false;

      try {
        const record = await getLocalProject(projectId);
        if (!record) {
          setStatusMessage('Proyek tidak ditemukan di penyimpanan lokal.');
          setTimeout(() => setStatusMessage(''), 3000);
          return;
        }
        setActiveLocalProject(record.id);

        // Sync Cloud link if this local project was previously synced to a Cloud project
        if (record.cloudProjectId && cloudUser) {
          const cloudMatch = cloudProjects.find((c) => c.id === record.cloudProjectId);
          setActiveCloudProjectId(record.cloudProjectId);
          setActiveCloudProjectVersion(cloudMatch?.version || 1);
          rememberActiveCloudLink(cloudUser.uid, record.cloudProjectId, cloudMatch?.version || 1);
        } else {
          setActiveCloudProjectId(null);
          setActiveCloudProjectVersion(1);
          setCloudConflictInfo(null);
        }

        const { missingLocalFootageCount } = await hydratePersistedProject(
          record.data,
          record.updatedAt,
          record.title
        );
        await refreshLocalProjectsList();
        if (missingLocalFootageCount > 0) {
          setStatusMessage(
            `Proyek "${record.title}" dibuka (${missingLocalFootageCount} file video tidak ditemukan di cache browser).`
          );
        } else {
          setStatusMessage(`Proyek "${record.title}" berhasil dibuka.`);
        }
        setTimeout(() => setStatusMessage(''), 3000);
      } finally {
        window.requestAnimationFrame(() => {
          hasHydratedRef.current = true;
        });
      }
    },
    [
      persistWorkspaceNow,
      setActiveLocalProject,
      cloudUser,
      cloudProjects,
      rememberActiveCloudLink,
      hydratePersistedProject,
      refreshLocalProjectsList,
    ]
  );

  const handleDuplicateLocalProject = useCallback(
    async (projectId: string) => {
      if (projectId === activeLocalProjectIdRef.current && hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      const copy = await duplicateLocalProject(projectId);
      if (copy) {
        await refreshLocalProjectsList();
        setStatusMessage(`Proyek diduplikasi menjadi "${copy.title}".`);
        setTimeout(() => setStatusMessage(''), 2600);
      }
    },
    [persistWorkspaceNow, refreshLocalProjectsList]
  );

  const handleRenameLocalProject = useCallback(
    async (projectId: string, newTitle: string) => {
      const updated = await renameLocalProject(projectId, newTitle);
      if (updated) {
        if (projectId === activeLocalProjectIdRef.current) {
          setCurrentProject((prev) => ({ ...prev, title: updated.title }));
        }
        await refreshLocalProjectsList();
      }
    },
    [refreshLocalProjectsList]
  );

  const handleMoveLocalProjectToTrash = useCallback(
    async (projectId: string) => {
      if (projectId === activeLocalProjectIdRef.current && hasHydratedRef.current) {
        await persistWorkspaceNow(false, true);
      }
      const ok = await moveLocalProjectToTrash(projectId);
      if (!ok) return;

      const updatedList = await listLocalProjects();
      setLocalProjects(updatedList);

      // If user trashed the currently open project, switch to another active project (or start a clean one)
      if (projectId === activeLocalProjectIdRef.current) {
        const nextActive = updatedList.find((p) => !p.deletedAt);
        if (nextActive) {
          await handleOpenLocalProject(nextActive.id);
        } else {
          await handleCreateNewProject();
        }
      }
      setStatusMessage('Proyek dipindahkan ke Trash (masih bisa dipulihkan kapan saja).');
      setTimeout(() => setStatusMessage(''), 2800);
    },
    [persistWorkspaceNow, handleOpenLocalProject, handleCreateNewProject]
  );

  const handleRestoreLocalProject = useCallback(
    async (projectId: string) => {
      const ok = await restoreLocalProjectFromTrash(projectId);
      if (ok) {
        await refreshLocalProjectsList();
        setStatusMessage('Proyek berhasil dipulihkan dari Trash.');
        setTimeout(() => setStatusMessage(''), 2600);
      }
    },
    [refreshLocalProjectsList]
  );

  const handlePermanentDeleteLocalProject = useCallback(
    async (projectId: string) => {
      const activeIds = collectProjectMediaIds(currentPersistedData);
      const ok = await permanentlyDeleteLocalProject(projectId, activeIds);
      if (ok) {
        await refreshLocalProjectsList();
        setStatusMessage('Proyek dihapus permanen & ruang penyimpanan yang tidak terpakai dibersihkan.');
        setTimeout(() => setStatusMessage(''), 3000);
      }
    },
    [currentPersistedData, refreshLocalProjectsList]
  );

  const handleEmptyLocalTrash = useCallback(async () => {
    const activeIds = collectProjectMediaIds(currentPersistedData);
    const removed = await emptyLocalProjectsTrash(activeIds);
    await refreshLocalProjectsList();
    if (removed > 0) {
      setStatusMessage(`${removed} proyek di Trash dihapus permanen & penyimpanan dibersihkan.`);
      setTimeout(() => setStatusMessage(''), 3000);
    }
  }, [currentPersistedData, refreshLocalProjectsList]);

  // Keyboard Shortcuts: Ctrl+S (Save), Space (Play/Pause), Arrows (Seek), Ctrl+Z/Y (Undo/Redo), S/Ctrl+B (Split), Del/Backspace (Delete)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      // Allow Ctrl+S / Cmd+S even when focused inside inputs
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
        return;
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if ((mod && e.key.toLowerCase() === 'b') || (!mod && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        handleSplitAtPlayhead(selectedTimelineItem);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedTimelineItems.length > 0
      ) {
        e.preventDefault();
        handleDeleteSelectedItems(selectedTimelineItems);
      } else if (e.key === 'Escape') {
        setSelectedTimelineItems([]);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(duration, t + 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleManualSave,
    handleTogglePlay,
    handleUndo,
    handleRedo,
    handleSplitAtPlayhead,
    handleDeleteSelectedItems,
    selectedTimelineItem,
    selectedTimelineItems,
    duration,
  ]);

  const isVerticalWorkspace = workspaceLayout === 'vertical';

  const desktopGridStyle: React.CSSProperties = isVerticalWorkspace
    ? {
        gridTemplateColumns: `minmax(180px, ${panelSizes.verticalMediaRatio}fr) 8px minmax(180px, ${Number(
          (1 - panelSizes.verticalMediaRatio).toFixed(4)
        )}fr) 8px ${panelSizes.verticalPlayerPct}%`,
        gridTemplateRows: `minmax(180px, 1fr) 8px ${panelSizes.timelineHeightPct}%`,
      }
    : {
        gridTemplateColumns: `${panelSizes.defaultLeftPct}% 8px minmax(220px, 1fr) 8px ${panelSizes.defaultRightPct}%`,
        gridTemplateRows: `minmax(180px, 1fr) 8px ${panelSizes.timelineHeightPct}%`,
      };

  const primaryVerticalHandle = isVerticalWorkspace ? 'vertical-media' : 'default-left';
  const secondaryVerticalHandle = isVerticalWorkspace ? 'vertical-player' : 'default-right';

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0a0b0e] text-zinc-100 overflow-hidden font-sans">
      {/* 1. Slim CapCut-style Top Bar */}
      <Header
        currentProject={currentProject}
        aspectRatio={aspectRatio}
        workspaceLayout={workspaceLayout}
        onChangeWorkspaceLayout={handleChangeWorkspaceLayout}
        onSelectProject={handleSelectProject}
        onSelectAspectRatio={setAspectRatio}
        onUploadCustomVideo={handleUploadCustomVideo}
        onUploadCustomVideos={handleUploadCustomVideos}
        videoClipsCount={videoClips.length}
        hasActiveExplainer={Boolean(explainerProject?.active)}
        saveStatus={saveStatus}
        lastSavedLabel={lastSavedAt ? formatSavedTime(lastSavedAt) : ''}
        onManualSave={handleManualSave}
        onCreateNewProject={() => handleCreateNewProject()}
        onOpenProjectsHub={async () => {
          if (hasHydratedRef.current) {
            await persistWorkspaceNow(false, true);
          }
          await refreshLocalProjectsList();
          setIsProjectsHubOpen(true);
        }}
        localProjectsCount={localProjects.filter((p) => !p.deletedAt).length}
        trashedProjectsCount={localProjects.filter((p) => Boolean(p.deletedAt)).length}
        onOpenExplainer={() => setIsExplainerOpen(true)}
        onOpenDocumentaryBroll={handleOpenNewDocumentaryBroll}
        onOpenRecorder={() => setIsRecorderOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenArchitecture={() => setIsArchitectureOpen(true)}
        onOpenGuide={() => setIsGuideOpen(true)}
        cloudUser={cloudUser}
        cloudSyncStatus={cloudSyncStatus}
        activeCloudProjectTitle={activeCloudProjectTitle}
        onOpenCloudProjects={() => setIsCloudModalOpen(true)}
        onImportMarketeamJson={handleImportMarketeamJson}
      />

      {/* Non-intrusive MARKETEAM Bridge Banner (hidden unless deep-link or JSON queue is loaded) */}
      <MarketeamImportBanner
        items={marketeamItems}
        activeIndex={marketeamActiveIndex}
        onSelectIndex={handleSelectMarketeamIndex}
        onUseInExplainer={handleUseMarketeamInExplainer}
        onUseInBrollStudio={handleUseMarketeamInBrollStudio}
        onCreateNewProjectWithScript={handleCreateProjectFromMarketeam}
        autoGenerateVo={marketeamAutoVoEnabled}
        onToggleAutoGenerateVo={handleToggleMarketeamAutoVo}
        narratorVoiceId={narratorVoiceId}
        onChangeNarratorVoiceId={setNarratorVoiceId}
        onEnableSafeZone={() => {
          setAspectRatio('9:16');
          setShowSafeZone916(true);
        }}
        onDismiss={handleDismissMarketeam}
      />

      {/* Compact Non-Blocking Auto-VO Status Strip (visible while generating / on error / on fallback for active project) */}
      {marketeamAutoVoState.status !== 'idle' &&
        marketeamAutoVoState.targetLocalProjectId === activeLocalProjectId && (
          <div
            className={`w-full border-b px-3 py-1.5 flex items-center justify-between gap-2 text-xs shrink-0 z-20 ${
              marketeamAutoVoState.status === 'error'
                ? 'bg-rose-950/75 border-rose-500/40 text-rose-100'
                : marketeamAutoVoState.status === 'fallback'
                ? 'bg-amber-950/65 border-amber-500/40 text-amber-100'
                : 'bg-[#121828] border-indigo-500/40 text-indigo-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {marketeamAutoVoState.status === 'generating' && (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
              )}
              {marketeamAutoVoState.status === 'error' && (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              {marketeamAutoVoState.status === 'fallback' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span className="truncate font-medium text-[11px]">
                {marketeamAutoVoState.message ||
                  `AI sedang membuat suara narator (${marketeamAutoVoState.voiceName || 'Narator'})...`}
              </span>
              {marketeamAutoVoState.status === 'generating' && (
                <span className="hidden md:inline text-[10px] text-indigo-300/80 shrink-0">
                  (Anda tetap bisa mengedit visual / unggah B-Roll)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {marketeamAutoVoState.status === 'generating' && (
                <button
                  type="button"
                  onClick={() => cancelMarketeamAutoVo('user')}
                  className="px-2 py-0.5 rounded bg-zinc-900/90 hover:bg-rose-950 border border-zinc-700 hover:border-rose-500/50 text-[11px] font-semibold text-zinc-200 hover:text-rose-200 transition-colors cursor-pointer"
                >
                  Batal
                </button>
              )}
              {marketeamAutoVoState.status === 'error' && marketeamAutoVoState.retryPayload && (
                <button
                  type="button"
                  onClick={handleRetryMarketeamAutoVo}
                  className="px-2.5 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/50 text-[11px] font-semibold text-rose-100 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Coba Lagi</span>
                </button>
              )}
              {marketeamAutoVoState.status !== 'generating' && (
                <button
                  type="button"
                  onClick={() =>
                    setMarketeamAutoVoState({
                      status: 'idle',
                      targetProjectId: null,
                      targetLocalProjectId: null,
                    })
                  }
                  className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Tutup notifikasi suara narator"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

      {/* 2. CapCut Floating-Card Resizable Workspace Grid (Default & Vertical share one unified VideoCanvas) */}
      <div
        ref={workspaceGridRef}
        style={desktopGridStyle}
        className="flex-1 min-h-0 flex flex-col lg:grid lg:p-1.5 overflow-hidden"
      >
        {/* Pane 1 (Desktop >= lg): Media, B-Roll, Teks & Script Library Card */}
        <aside className="hidden lg:flex lg:col-start-1 lg:row-start-1 min-w-0 min-h-0 rounded-xl border border-zinc-800/80 bg-[#16181d] overflow-hidden">
          <LeftLibraryPanel
            videoClips={videoClips}
            captions={captions}
            brolls={brolls}
            scripts={scripts}
            duration={duration}
            currentTime={currentTime}
            hasActiveExplainer={Boolean(explainerProject?.active)}
            bgmTrack={bgmTrack}
            audioDucking={audioDucking}
            onUploadCustomVideos={handleUploadCustomVideos}
            onUploadBgm={handleUploadBgm}
            onUpdateBgm={handleUpdateBgm}
            onRemoveBgm={handleRemoveBgm}
            onAutoCaptionFromAudio={handleAutoCaptionFromAudio}
            rawTranscript={rawTranscript}
            transcriptSpan={transcriptSpan}
            onChangeRawTranscript={setRawTranscript}
            onApplyRawTranscript={handleApplyRawTranscriptToTimeline}
            onSendTranscriptToBrollAI={handleSendTranscriptToBrollAI}
            onOpenRecorder={() => setIsRecorderOpen(true)}
            onOpenExplainer={() => setIsExplainerOpen(true)}
            onOpenDocumentaryBroll={handleOpenNewDocumentaryBroll}
            onOpenCharacterStudio={handleOpenCharacterStudio}
            onUpdateCaptions={setCaptions}
            onApplyCaptionStyleToAll={handleApplyCaptionStyleToAll}
            narratorTrack={narratorTrack}
            narratorVoiceId={narratorVoiceId}
            isGeneratingNarrator={isGeneratingNarrator}
            narratorError={narratorError}
            onChangeNarratorVoiceId={setNarratorVoiceId}
            onGenerateAllNarrator={handleGenerateAllCaptionNarrator}
            onGenerateSingleNarrator={handleGenerateSingleCaptionNarrator}
            onUpdateNarratorTrack={handleUpdateNarratorTrack}
            onRemoveNarratorTrack={handleRemoveNarratorTrack}
            onEditCaption={handleOpenEditCaption}
            onDeleteCaption={handleDeleteCaption}
            onEditBroll={handleOpenEditBroll}
            onDeleteBroll={handleDeleteBroll}
            onEditScript={handleOpenEditScript}
            onDeleteScript={handleDeleteScript}
            onDeleteClip={handleDeleteClip}
            aspectRatio={aspectRatio}
            onInsertStockBroll={handleInsertStockBroll}
            onInsertLibraryItem={handleInsertLibraryItem}
            onLibraryDragStart={setActiveLibraryDragKind}
            onLibraryDragEnd={() => setActiveLibraryDragKind(null)}
            onSeek={setCurrentTime}
          />
        </aside>

        {/* Resizable Vertical Divider 1 (Media | Pemutar in Default; Media | Detail in Vertical) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={isVerticalWorkspace ? 'Ubah lebar Media dan Detail' : 'Ubah lebar panel Media'}
          onPointerDown={(e) => {
            e.preventDefault();
            startResize(primaryVerticalHandle);
          }}
          onDoubleClick={() => resetHandle(primaryVerticalHandle)}
          title={
            isVerticalWorkspace
              ? 'Geser untuk ubah lebar Media & Detail · Klik ganda untuk reset'
              : 'Geser untuk ubah lebar panel Media · Klik ganda untuk reset'
          }
          className="hidden lg:flex lg:col-start-2 lg:row-start-1 items-center justify-center cursor-col-resize group select-none z-20"
        >
          <div
            className={`w-[2px] rounded-full transition-all ${
              activeResizeHandle === primaryVerticalHandle
                ? 'h-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                : 'h-12 bg-zinc-700/50 group-hover:h-full group-hover:bg-cyan-400/75'
            }`}
          />
        </div>

        {/* Pane 2 (HERO): Video Preview Player Card (Center in Default; Full-Height Right in Vertical!) */}
        <main
          className={`w-full h-[40vh] sm:h-[44vh] shrink-0 lg:w-auto lg:h-full lg:shrink min-w-0 min-h-0 lg:rounded-xl lg:border lg:border-zinc-800/80 bg-[#16181d] overflow-hidden ${
            isVerticalWorkspace
              ? 'lg:col-start-5 lg:row-start-1 lg:row-span-3'
              : 'lg:col-start-3 lg:row-start-1'
          }`}
        >
          <VideoCanvas
            videoUrl={videoUrl}
            videoClips={videoClips}
            overlayVideoTracks={overlayVideoTracks}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={effectiveDuration}
            aspectRatio={aspectRatio}
            workspaceLayout={workspaceLayout}
            onChangeWorkspaceLayout={handleChangeWorkspaceLayout}
            filterSettings={filterSettings}
            projectTheme={projectTheme}
            captions={visibleCaptions}
            brolls={visibleBrolls}
            stickers={stickers}
            zoomKeyframes={zoomKeyframes}
            audioDucking={audioDucking}
            bgmTrack={effectiveBgmTrack}
            narratorTrack={effectiveNarratorTrack}
            layoutSettings={layoutSettings}
            previewQuality={previewQuality}
            exportQualityOverride={exportQualityOverride}
            isExporting={isExportingVideo}
            isVideoTrackHidden={!trackVisibility.video}
            onExportPlaybackEnded={handleExportPlaybackEnded}
            getExportVideoElementsRef={getExportVideoElementsRef}
            onExportFrameRenderedRef={onExportFrameRenderedRef}
            brandAccentColor={activeBrandAccentColor}
            brandWatermark={brandWatermark}
            explainerProject={explainerProject}
            onExplainerAudioDuration={handleExplainerAudioDuration}
            onSelectAspectRatio={setAspectRatio}
            onRotateActiveVideo={handleQuickRotateActiveVideo}
            onPreviewQualityChange={handlePreviewQualityChange}
            onUpdateLayoutSettings={setLayoutSettings}
            onTimeUpdate={setCurrentTime}
            onDurationChange={handleVideoDurationChange}
            onTogglePlay={handleTogglePlay}
            canvasRefOut={canvasRef}
            videoRefOut={videoRef}
            audioRefOut={audioRef}
            showSafeZone916={showSafeZone916}
            onToggleSafeZone916={() => setShowSafeZone916((prev) => !prev)}
          />
        </main>

        {/* Resizable Vertical Divider 2 (Pemutar | Detail in Default; Left Workspace | Pratinjau Vertikal in Vertical) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={isVerticalWorkspace ? 'Ubah lebar Pratinjau Vertikal' : 'Ubah lebar panel Detail'}
          onPointerDown={(e) => {
            e.preventDefault();
            startResize(secondaryVerticalHandle);
          }}
          onDoubleClick={() => resetHandle(secondaryVerticalHandle)}
          title={
            isVerticalWorkspace
              ? 'Geser untuk ubah lebar Pratinjau Vertikal · Klik ganda untuk reset'
              : 'Geser untuk ubah lebar panel Detail · Klik ganda untuk reset'
          }
          className={`hidden lg:flex lg:col-start-4 lg:row-start-1 items-center justify-center cursor-col-resize group select-none z-20 ${
            isVerticalWorkspace ? 'lg:row-span-3' : ''
          }`}
        >
          <div
            className={`w-[2px] rounded-full transition-all ${
              activeResizeHandle === secondaryVerticalHandle
                ? 'h-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                : 'h-12 bg-zinc-700/50 group-hover:h-full group-hover:bg-cyan-400/75'
            }`}
          />
        </div>

        {/* Pane 3 (Desktop >= lg): Detail, AI Edit, Warna & Layout Inspector Card */}
        <aside
          className={`hidden lg:flex min-w-0 min-h-0 rounded-xl border border-zinc-800/80 bg-[#16181d] overflow-hidden ${
            isVerticalWorkspace
              ? 'lg:col-start-3 lg:row-start-1'
              : 'lg:col-start-5 lg:row-start-1'
          }`}
        >
          <InspectorPanel
            projectTitle={currentProject.title}
            duration={duration}
            currentTime={currentTime}
            aspectRatio={aspectRatio}
            videoClips={videoClips}
            brolls={brolls}
            selectedItem={selectedTimelineItem}
            onSelectItem={setSelectedTimelineItem}
            onSeek={setCurrentTime}
            onUpdateClipTransition={handleUpdateClipTransition}
            onApplyTransitionToAll={handleApplyTransitionToAll}
            onPreviewTransitionAt={handlePreviewTransitionAt}
            onUpdateClipCameraMotion={handleUpdateClipCameraMotion}
            onApplyCameraMotionToAll={handleApplyCameraMotionToAll}
            onPreviewCameraClip={handlePreviewCameraClip}
            videoClipsCount={videoClips.length}
            brollsCount={brolls.length}
            captionsCount={captions.length}
            scriptsCount={scripts.length}
            filterSettings={filterSettings}
            projectTheme={projectTheme}
            onApplyThemePack={handleApplyThemePack}
            actionLogs={actionLogs}
            layoutSettings={layoutSettings}
            previewQuality={previewQuality}
            isProcessingCommand={isProcessingCommand}
            statusMessage={statusMessage}
            onExecuteCommand={handleExecuteCommand}
            onUpdateLayoutSettings={setLayoutSettings}
            onPreviewQualityChange={handlePreviewQualityChange}
            onUpdateFilter={setFilterSettings}
            onSelectAspectRatio={setAspectRatio}
            onRotateVideo={handleRotateVideo}
            onUpdateClipSpeed={handleUpdateClipSpeed}
            scripts={scripts}
            captions={captions}
            workspaceLayout={workspaceLayout}
            defaultMarketeamBrand={activeStudioBrand}
            onActiveMarketeamBrandChange={setActiveStudioBrand}
            onApplyQcRevision={handleApplyMarketeamQcRevision}
          />
        </aside>

        {/* Resizable Horizontal Divider (Adjusts Timeline Height in both Default & Vertical) */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Ubah tinggi Timeline"
          onPointerDown={(e) => {
            e.preventDefault();
            startResize('timeline-height');
          }}
          onDoubleClick={() => resetHandle('timeline-height')}
          title="Geser untuk ubah tinggi Timeline · Klik ganda untuk reset"
          className={`hidden lg:flex lg:col-start-1 lg:row-start-2 items-center justify-center cursor-row-resize group select-none z-20 ${
            isVerticalWorkspace ? 'lg:col-span-3' : 'lg:col-span-5'
          }`}
        >
          <div
            className={`h-[2px] rounded-full transition-all ${
              activeResizeHandle === 'timeline-height'
                ? 'w-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                : 'w-16 bg-zinc-700/50 group-hover:w-full group-hover:bg-cyan-400/75'
            }`}
          />
        </div>

        {/* Pane 4 (Desktop >= lg): Multitrack Timeline Card (Full-width in Default; Left-column in Vertical) */}
        <section
          className={`hidden lg:flex min-w-0 min-h-0 rounded-xl border border-zinc-800/80 bg-[#16181d] overflow-hidden ${
            isVerticalWorkspace
              ? 'lg:col-start-1 lg:col-span-3 lg:row-start-3'
              : 'lg:col-start-1 lg:col-span-5 lg:row-start-3'
          }`}
        >
          <Timeline
            duration={effectiveDuration}
            currentTime={currentTime}
            isPlaying={isPlaying}
            scripts={scripts}
            captions={captions}
            brolls={brolls}
            videoClips={videoClips}
            overlayVideoTracks={overlayVideoTracks}
            bgmTrack={bgmTrack}
            audioDucking={audioDucking}
            trackVisibility={trackVisibility}
            onToggleTrackVisibility={handleToggleTrackVisibility}
            selectedItem={selectedTimelineItem}
            selectedItems={selectedTimelineItems}
            activeDragKind={activeLibraryDragKind}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onSelectItem={setSelectedTimelineItem}
            onSelectItems={setSelectedTimelineItems}
            onSeek={setCurrentTime}
            onTogglePlay={handleTogglePlay}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onCommitHistory={commitTimelineHistory}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onTrimToPlayhead={handleTrimToPlayhead}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onDeleteSelectedItems={handleDeleteSelectedItems}
            onUpdateScripts={setScripts}
            onUpdateBrolls={setBrolls}
            onUpdateCaptions={setCaptions}
            onUpdateVideoClips={handleUpdateVideoClips}
            onAddOverlayVideoTrack={handleAddOverlayVideoTrack}
            onRemoveOverlayVideoTrack={handleRemoveOverlayVideoTrack}
            onUpdateOverlayVideoTrack={handleUpdateOverlayVideoTrack}
            onUploadOverlayTrackVideos={handleUploadOverlayTrackVideos}
            onUpdateOverlayTrackClips={handleUpdateOverlayTrackClips}
            onDeleteOverlayClip={handleDeleteOverlayClip}
            onDropLibraryMediaToOverlayTrack={handleDropLibraryMediaToOverlayTrack}
            onUpdateClipSpeed={handleUpdateClipSpeed}
            onQuickAddScript={handleQuickAddScript}
            onQuickAddCaption={handleQuickAddCaption}
            onQuickAddBroll={handleOpenNewDocumentaryBroll}
            onEditScript={handleOpenEditScript}
            onEditCaption={handleOpenEditCaption}
            onEditBroll={handleOpenEditBroll}
            onDeleteScript={handleDeleteScript}
            onDeleteBroll={handleDeleteBroll}
            onDeleteCaption={handleDeleteCaption}
            onDeleteClip={handleDeleteClip}
            onUploadBgm={handleUploadBgm}
            onUpdateBgm={handleUpdateBgm}
            onRemoveBgm={handleRemoveBgm}
            onDropLibraryItem={handleInsertLibraryItem}
            onLibraryDragEnd={() => setActiveLibraryDragKind(null)}
          />
        </section>

        {/* Mobile Control Dock (< lg only): 3 Clean Tabs */}
        <div className="lg:hidden flex-1 min-h-0 flex flex-col border-t border-zinc-800/90 bg-[#16181d] overflow-hidden">
          <div className="grid grid-cols-3 border-b border-zinc-800/90 bg-[#14161b] shrink-0 text-xs">
            <button
              type="button"
              onClick={() => setMobileTab('studio')}
              className={`py-2 px-2 font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'studio'
                  ? 'border-cyan-400 text-cyan-400 bg-[#181b22]'
                  : 'border-transparent text-zinc-400'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="truncate">Media & B-Roll</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('director')}
              className={`py-2 px-2 font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'director'
                  ? 'border-cyan-400 text-cyan-400 bg-[#181b22]'
                  : 'border-transparent text-zinc-400'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="truncate">AI & Warna</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('timeline')}
              className={`py-2 px-2 font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'timeline'
                  ? 'border-cyan-400 text-cyan-400 bg-[#181b22]'
                  : 'border-transparent text-zinc-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="truncate">Timeline</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {mobileTab === 'studio' && (
              <LeftLibraryPanel
                videoClips={videoClips}
                captions={captions}
                brolls={brolls}
                scripts={scripts}
                duration={duration}
                currentTime={currentTime}
                hasActiveExplainer={Boolean(explainerProject?.active)}
                bgmTrack={bgmTrack}
                audioDucking={audioDucking}
                onUploadCustomVideos={handleUploadCustomVideos}
                onUploadBgm={handleUploadBgm}
                onUpdateBgm={handleUpdateBgm}
                onRemoveBgm={handleRemoveBgm}
                onAutoCaptionFromAudio={handleAutoCaptionFromAudio}
                rawTranscript={rawTranscript}
                transcriptSpan={transcriptSpan}
                onChangeRawTranscript={setRawTranscript}
                onApplyRawTranscript={handleApplyRawTranscriptToTimeline}
                onSendTranscriptToBrollAI={handleSendTranscriptToBrollAI}
                onOpenRecorder={() => setIsRecorderOpen(true)}
                onOpenExplainer={() => setIsExplainerOpen(true)}
                onOpenDocumentaryBroll={handleOpenNewDocumentaryBroll}
                onOpenCharacterStudio={handleOpenCharacterStudio}
                onUpdateCaptions={setCaptions}
                onApplyCaptionStyleToAll={handleApplyCaptionStyleToAll}
                narratorTrack={narratorTrack}
                narratorVoiceId={narratorVoiceId}
                isGeneratingNarrator={isGeneratingNarrator}
                narratorError={narratorError}
                onChangeNarratorVoiceId={setNarratorVoiceId}
                onGenerateAllNarrator={handleGenerateAllCaptionNarrator}
                onGenerateSingleNarrator={handleGenerateSingleCaptionNarrator}
                onUpdateNarratorTrack={handleUpdateNarratorTrack}
                onRemoveNarratorTrack={handleRemoveNarratorTrack}
                onEditCaption={handleOpenEditCaption}
                onDeleteCaption={handleDeleteCaption}
                onEditBroll={handleOpenEditBroll}
                onDeleteBroll={handleDeleteBroll}
                onEditScript={handleOpenEditScript}
                onDeleteScript={handleDeleteScript}
                onDeleteClip={handleDeleteClip}
                aspectRatio={aspectRatio}
                onInsertStockBroll={handleInsertStockBroll}
                onInsertLibraryItem={handleInsertLibraryItem}
                onLibraryDragStart={setActiveLibraryDragKind}
                onLibraryDragEnd={() => setActiveLibraryDragKind(null)}
                onSeek={setCurrentTime}
              />
            )}

            {mobileTab === 'director' && (
              <InspectorPanel
                projectTitle={currentProject.title}
                duration={duration}
                currentTime={currentTime}
                aspectRatio={aspectRatio}
                videoClips={videoClips}
                brolls={brolls}
                selectedItem={selectedTimelineItem}
                onSelectItem={setSelectedTimelineItem}
                onSeek={setCurrentTime}
                onUpdateClipTransition={handleUpdateClipTransition}
                onApplyTransitionToAll={handleApplyTransitionToAll}
                onPreviewTransitionAt={handlePreviewTransitionAt}
                onUpdateClipCameraMotion={handleUpdateClipCameraMotion}
                onApplyCameraMotionToAll={handleApplyCameraMotionToAll}
                onPreviewCameraClip={handlePreviewCameraClip}
                videoClipsCount={videoClips.length}
                brollsCount={brolls.length}
                captionsCount={captions.length}
                scriptsCount={scripts.length}
                filterSettings={filterSettings}
                projectTheme={projectTheme}
                onApplyThemePack={handleApplyThemePack}
                actionLogs={actionLogs}
                layoutSettings={layoutSettings}
                previewQuality={previewQuality}
                isProcessingCommand={isProcessingCommand}
                statusMessage={statusMessage}
                onExecuteCommand={handleExecuteCommand}
                onUpdateLayoutSettings={setLayoutSettings}
                onPreviewQualityChange={handlePreviewQualityChange}
                onUpdateFilter={setFilterSettings}
                onSelectAspectRatio={setAspectRatio}
                onRotateVideo={handleRotateVideo}
                onUpdateClipSpeed={handleUpdateClipSpeed}
                scripts={scripts}
                captions={captions}
                workspaceLayout={workspaceLayout}
                defaultMarketeamBrand={activeStudioBrand}
                onActiveMarketeamBrandChange={setActiveStudioBrand}
                onApplyQcRevision={handleApplyMarketeamQcRevision}
              />
            )}

            {mobileTab === 'timeline' && (
              <Timeline
                duration={effectiveDuration}
                currentTime={currentTime}
                isPlaying={isPlaying}
                scripts={scripts}
                captions={captions}
                brolls={brolls}
                videoClips={videoClips}
                overlayVideoTracks={overlayVideoTracks}
                bgmTrack={bgmTrack}
                audioDucking={audioDucking}
                trackVisibility={trackVisibility}
                onToggleTrackVisibility={handleToggleTrackVisibility}
                selectedItem={selectedTimelineItem}
                selectedItems={selectedTimelineItems}
                activeDragKind={activeLibraryDragKind}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                onSelectItem={setSelectedTimelineItem}
                onSelectItems={setSelectedTimelineItems}
                onSeek={setCurrentTime}
                onTogglePlay={handleTogglePlay}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onCommitHistory={commitTimelineHistory}
                onSplitAtPlayhead={handleSplitAtPlayhead}
                onTrimToPlayhead={handleTrimToPlayhead}
                onDuplicateSelected={handleDuplicateSelected}
                onDeleteSelected={handleDeleteSelected}
                onDeleteSelectedItems={handleDeleteSelectedItems}
                onUpdateScripts={setScripts}
                onUpdateBrolls={setBrolls}
                onUpdateCaptions={setCaptions}
                onUpdateVideoClips={handleUpdateVideoClips}
                onAddOverlayVideoTrack={handleAddOverlayVideoTrack}
                onRemoveOverlayVideoTrack={handleRemoveOverlayVideoTrack}
                onUpdateOverlayVideoTrack={handleUpdateOverlayVideoTrack}
                onUploadOverlayTrackVideos={handleUploadOverlayTrackVideos}
                onUpdateOverlayTrackClips={handleUpdateOverlayTrackClips}
                onDeleteOverlayClip={handleDeleteOverlayClip}
                onDropLibraryMediaToOverlayTrack={handleDropLibraryMediaToOverlayTrack}
                onUpdateClipSpeed={handleUpdateClipSpeed}
                onQuickAddScript={handleQuickAddScript}
                onQuickAddCaption={handleQuickAddCaption}
                onQuickAddBroll={handleOpenNewDocumentaryBroll}
                onEditScript={handleOpenEditScript}
                onEditCaption={handleOpenEditCaption}
                onEditBroll={handleOpenEditBroll}
                onDeleteScript={handleDeleteScript}
                onDeleteBroll={handleDeleteBroll}
                onDeleteCaption={handleDeleteCaption}
                onDeleteClip={handleDeleteClip}
                onUploadBgm={handleUploadBgm}
                onUpdateBgm={handleUpdateBgm}
                onRemoveBgm={handleRemoveBgm}
                onDropLibraryItem={handleInsertLibraryItem}
                onLibraryDragEnd={() => setActiveLibraryDragKind(null)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        projectTitle={currentProject.title}
        canvasRef={canvasRef}
        videoRef={videoRef}
        getExportVideoElementsRef={getExportVideoElementsRef}
        onExportFrameRenderedRef={onExportFrameRenderedRef}
        brandWatermark={brandWatermark}
        onChangeBrandWatermark={setBrandWatermark}
        aspectRatio={aspectRatio}
        duration={effectiveDuration}
        currentTime={currentTime}
        filterSettings={filterSettings}
        projectTheme={projectTheme}
        videoClips={videoClips}
        overlayVideoTracks={overlayVideoTracks}
        brolls={visibleBrolls}
        captions={visibleCaptions}
        scripts={trackVisibility.script ? scripts : []}
        bgmTrack={effectiveBgmTrack}
        narratorTrack={effectiveNarratorTrack}
        audioDucking={audioDucking}
        explainerProject={explainerProject}
        exportEndedSignal={exportEndedSignal}
        onStartExportMode={handleStartExportMode}
        onEndExportMode={handleEndExportMode}
        onSeek={setCurrentTime}
        onSetPlaying={setIsPlaying}
      />

      <ExplainerGeneratorModal
        isOpen={isExplainerOpen}
        onClose={() => {
          setIsExplainerOpen(false);
          setExplainerInitialPrompt('');
          setExplainerInitialRatio(undefined);
        }}
        currentAspectRatio={aspectRatio}
        activeExplainer={explainerProject}
        initialPrompt={explainerInitialPrompt}
        initialAspectRatio={explainerInitialRatio}
        onApplyExplainer={handleApplyExplainer}
        onUpdateExplainer={handleUpdateExplainer}
      />

      <DocumentaryBrollModal
        isOpen={isDocBrollOpen}
        onClose={() => {
          setIsDocBrollOpen(false);
          setEditingBroll(null);
          setBrollModalInitialScript('');
          setBrollModalInitialAccent('');
        }}
        duration={duration}
        currentTime={currentTime}
        aspectRatio={aspectRatio}
        projectTheme={projectTheme}
        editingBroll={editingBroll}
        initialTranscript={brollModalInitialScript}
        initialAccentColor={brollModalInitialAccent}
        onAddBrolls={handleAddDocumentaryBrolls}
        onUpdateBroll={handleUpdateSingleBroll}
      />

      <CharacterSceneStudioModal
        isOpen={isCharacterStudioOpen}
        onClose={() => setIsCharacterStudioOpen(false)}
        initialTab={characterStudioInitialTab}
        activeBrandName={activeStudioBrand}
        onChangeActiveBrand={setActiveStudioBrand}
        projectTitle={currentProject.title}
        aspectRatio={aspectRatio}
        scripts={scripts}
        captions={captions}
      />

      <CaptionEditModal
        isOpen={Boolean(editingCaption)}
        caption={editingCaption}
        duration={duration}
        totalCaptionsCount={captions.length}
        narratorVoiceId={narratorVoiceId}
        isGeneratingNarrator={isGeneratingNarrator}
        onSpeakSingleCaption={handleGenerateSingleCaptionNarrator}
        onClose={() => setEditingCaption(null)}
        onSave={handleUpdateSingleCaption}
        onDelete={handleDeleteCaption}
      />

      <ScriptEditModal
        isOpen={Boolean(editingScript)}
        script={editingScript}
        duration={duration}
        onClose={() => setEditingScript(null)}
        onSave={handleUpdateSingleScript}
        onDelete={handleDeleteScript}
        onConvertToCaption={handleConvertScriptToCaption}
      />

      <ArchitectureModal
        isOpen={isArchitectureOpen}
        onClose={() => setIsArchitectureOpen(false)}
      />

      <CameraRecorderModal
        isOpen={isRecorderOpen}
        onClose={() => setIsRecorderOpen(false)}
        onRecordingComplete={handleUploadCustomVideo}
      />

      <UserGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        shareUrl="https://ais-pre-uywl2uudm2r3yigxejum7f-421277974915.asia-southeast1.run.app"
      />

      <CloudProjectsModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        user={cloudUser}
        authReady={authReady}
        currentProjectTitle={currentProject.title}
        activeCloudProjectId={activeCloudProjectId}
        activeCloudProjectVersion={activeCloudProjectVersion}
        cloudProjects={cloudProjects}
        isLoadingProjects={isLoadingCloudProjects}
        isSyncing={cloudSyncStatus === 'syncing'}
        cloudError={cloudError}
        authErrorDetail={authErrorDetail}
        conflictInfo={cloudConflictInfo}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        onRefreshProjects={async () => {
          if (cloudUser) await loadCloudProjectsForUser(cloudUser);
        }}
        onSaveCurrentToCloud={async (title, asNewCopy, forceOverwrite) => {
          await handleSaveCurrentToCloud(title, asNewCopy, forceOverwrite, false);
        }}
        onOpenCloudProject={handleOpenCloudProject}
        onRenameCloudProject={handleRenameCloudProject}
        onDeleteCloudProject={handleDeleteCloudProject}
        onResolveConflictLoadRemote={async () => {
          if (cloudConflictInfo) {
            await handleOpenCloudProject(cloudConflictInfo.projectId);
          }
        }}
        onResolveConflictSaveAsCopy={async () => {
          await handleSaveCurrentToCloud(
            `${currentProject.title.slice(0, 108)} (Salinan)`,
            true,
            false,
            false
          );
        }}
        onResolveConflictOverwrite={async () => {
          await handleSaveCurrentToCloud(currentProject.title, false, true, false);
        }}
      />

      <ProjectsHubModal
        isOpen={isProjectsHubOpen}
        onClose={() => setIsProjectsHubOpen(false)}
        projects={localProjects}
        activeLocalProjectId={activeLocalProjectId}
        totalStorageBytes={localStorageTotalBytes}
        cloudUserEmail={cloudUser?.email || null}
        onOpenProject={handleOpenLocalProject}
        onCreateNewProject={handleCreateNewProject}
        onCreateNewProjectFromVideos={handleCreateNewProjectFromVideos}
        onDuplicateProject={handleDuplicateLocalProject}
        onRenameProject={handleRenameLocalProject}
        onMoveToTrash={handleMoveLocalProjectToTrash}
        onRestoreFromTrash={handleRestoreLocalProject}
        onPermanentDelete={handlePermanentDeleteLocalProject}
        onEmptyTrash={handleEmptyLocalTrash}
        onOpenCloudModal={() => setIsCloudModalOpen(true)}
        onImportMarketeamJson={handleImportMarketeamJson}
      />

      <OfflineIndicator />
    </div>
  );
}
